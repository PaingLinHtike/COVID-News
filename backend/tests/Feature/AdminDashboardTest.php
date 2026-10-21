<?php

namespace Tests\Feature;

use App\Jobs\{FetchNewsSource, NewsTask};
use App\Models\{Article, Category, NewsCandidate, NewsSource, TelegramAdmin, User};
use App\Services\News\{ArticleApproval, FeedParser, NewsImporter, SafeFeedClient, TelegramClient};
use Database\Seeders\NewsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\{Cache, DB, Hash, Http};
use Illuminate\Support\Str;
use Tests\TestCase;

class AdminDashboardTest extends TestCase
{
    use RefreshDatabase;

    private $admin;
    private $source;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.key'=>'base64:'.base64_encode(str_repeat('t', 32)), 'news.telegram_enabled'=>false]);
        $this->seed(NewsSeeder::class);
        $this->admin = User::factory()->create(['email'=>'editor@example.org','password'=>Hash::make('DashboardTest123')]);
        $this->admin->is_admin = true;
        $this->admin->save();
        $this->source = NewsSource::create([
            'name'=>'Example Health', 'slug'=>'example-health', 'domain'=>'example.org',
            'website_url'=>'https://example.org/', 'feed_url'=>'https://example.org/feed',
            'feed_format'=>'api', 'source_type'=>'health_agency', 'is_active'=>true,
        ]);
    }

    private function candidate(string $suffix = 'one'): NewsCandidate
    {
        $data = app(FeedParser::class)->normalize([
            'title'=>'COVID research '.$suffix, 'summary'=>'A fictional COVID news fixture.',
            'content'=>'Full text for this fictional review candidate.', 'url'=>'https://example.org/'.$suffix,
            'published_at'=>'2025-01-01T12:00:00Z',
        ]);
        return NewsCandidate::create($data + ['id'=>(string)Str::uuid(), 'source_id'=>$this->source->id, 'fetched_at'=>now()]);
    }

    private function article(): Article
    {
        $candidate = app(ArticleApproval::class)->decide($this->candidate()->id, 'approved', $this->admin);
        return Article::findOrFail($candidate->published_article_id);
    }

    public function test_guests_and_regular_users_cannot_view_or_mutate_admin_data(): void
    {
        $candidate = $this->candidate();
        foreach (['/admin','/admin/sources','/admin/candidates','/admin/articles','/admin/activity'] as $path) {
            $this->get($path)->assertRedirect('/admin/login');
        }
        $this->post('/admin/candidates/'.$candidate->id.'/review', ['decision'=>'approved'])->assertRedirect('/admin/login');
        $this->actingAs(User::factory()->create(), 'web');
        foreach (['/admin','/admin/sources','/admin/candidates','/admin/articles','/admin/activity'] as $path) $this->get($path)->assertForbidden();
        $this->post('/admin/candidates/'.$candidate->id.'/review', ['decision'=>'approved'])->assertForbidden();
        $this->post('/admin/fetch')->assertForbidden();
        $this->post('/admin/sources', [])->assertForbidden();
        $this->assertDatabaseCount('articles', 0);
    }

    public function test_login_is_real_and_logout_ends_the_web_session(): void
    {
        $this->get('/admin/login')->assertOk()->assertSee('Welcome back');
        $this->post('/admin/login', ['email'=>$this->admin->email, 'password'=>'wrong'])->assertSessionHasErrors('email');
        $this->post('/admin/login', ['email'=>'EDITOR@example.org', 'password'=>'DashboardTest123'])->assertRedirect('/admin');
        $this->assertAuthenticatedAs($this->admin, 'web');
        $this->get('/admin')->assertOk()->assertSee('Your newsroom at a glance')->assertHeader('X-Frame-Options','DENY');
        $this->get('/admin/login?fresh=1')->assertOk()->assertSee('Welcome back');
        $this->assertGuest('web');
        $this->post('/admin/login', ['email'=>$this->admin->email, 'password'=>'DashboardTest123'])->assertRedirect('/admin');
        $this->post('/admin/logout')->assertRedirect('/admin/login');
        $this->assertGuest('web');
    }

    public function test_dark_theme_cookie_is_rendered_on_every_dashboard_page(): void
    {
        $this->actingAs($this->admin, 'web');
        foreach (['/admin', '/admin/candidates', '/admin/articles', '/admin/sources'] as $path) {
            $this->withCookie('covid_admin_theme', 'dark')->get($path)
                ->assertOk()
                ->assertSee('<html lang="en" data-theme="dark">', false);
        }
        $this->withCookie('covid_admin_theme', 'invalid')->get('/admin')
            ->assertOk()
            ->assertSee('<html lang="en" data-theme="light">', false);
    }

    public function test_non_admin_credentials_and_login_bruteforce_are_rejected(): void
    {
        $user = User::factory()->create(['password'=>Hash::make('DashboardTest123')]);
        for ($i = 0; $i < 5; $i++) $this->post('/admin/login', ['email'=>$user->email,'password'=>'DashboardTest123'])->assertSessionHasErrors('email');
        $this->post('/admin/login', ['email'=>$user->email,'password'=>'DashboardTest123'])->assertStatus(429);
        $this->assertGuest('web');
    }

    public function test_admin_permission_cannot_be_mass_assigned_through_registration_or_profile(): void
    {
        $response = $this->postJson('/api/auth/register', [
            'name'=>'Reader', 'email'=>'reader@example.org', 'password'=>'ReaderTest123',
            'password_confirmation'=>'ReaderTest123','is_admin'=>true,
        ])->assertCreated();
        $this->assertFalse(User::where('email','reader@example.org')->first()->is_admin);
        $this->withToken($response->json('token'))->patchJson('/api/auth/profile', [
            'name'=>'Reader', 'email'=>'reader@example.org', 'is_admin'=>true,
        ])->assertOk();
        $this->assertFalse(User::where('email','reader@example.org')->first()->is_admin);
    }

    public function test_local_grant_and_revocation_do_not_require_telegram(): void
    {
        $reader = User::factory()->create();
        $this->artisan('admin:grant', ['email'=>$reader->email])->assertExitCode(0);
        $this->assertTrue($reader->fresh()->is_admin);
        $this->assertDatabaseCount('telegram_admins', 0);
        $this->artisan('admin:grant', ['email'=>$reader->email,'--revoke'=>true])->assertExitCode(0);
        $this->actingAs($reader->fresh(), 'web')->get('/admin')->assertForbidden();
        $this->artisan('admin:grant', ['email'=>'missing@example.org'])->assertExitCode(1);
        $this->artisan('admin:grant', [
            'email'=>'new-admin@example.org',
            '--password'=>'NewAdminPass123',
            '--name'=>'New Administrator',
        ])->assertExitCode(0);
        $created = User::where('email','new-admin@example.org')->firstOrFail();
        $this->assertTrue($created->is_admin);
        $this->assertTrue(Hash::check('NewAdminPass123', $created->password));
    }

    public function test_web_approval_publishes_once_and_queues_index_without_telegram(): void
    {
        $candidate = $this->candidate();
        $this->actingAs($this->admin, 'web');
        $url = '/admin/candidates/'.$candidate->id.'/review';
        $this->post($url, ['decision'=>'approved'])->assertRedirect();
        $this->post($url, ['decision'=>'approved'])->assertRedirect();
        $this->post($url, ['decision'=>'rejected'])->assertRedirect();
        $this->assertEquals('approved', $candidate->fresh()->status);
        $this->assertDatabaseCount('articles', 1);
        $this->assertDatabaseCount('jobs', 1);
        $this->assertDatabaseCount('article_reviews', 0);
        $this->assertDatabaseHas('admin_activity_logs', ['user_id'=>$this->admin->id,'action'=>'candidate.approved']);
        $reader = User::factory()->create();
        $this->withToken($reader->createToken('mobile-session')->plainTextToken)->getJson('/api/articles')->assertOk()->assertSee('COVID research one');
    }

    public function test_rejection_does_not_publish_or_index(): void
    {
        $candidate = $this->candidate();
        $this->actingAs($this->admin, 'web')->post('/admin/candidates/'.$candidate->id.'/review', ['decision'=>'rejected'])->assertRedirect();
        $this->assertDatabaseCount('articles', 0);
        $this->assertDatabaseCount('jobs', 0);
        $this->assertDatabaseHas('news_candidates', ['id'=>$candidate->id, 'status'=>'rejected']);
    }

    public function test_telegram_and_dashboard_share_duplicate_review_protection(): void
    {
        config(['news.telegram_enabled'=>true]);
        $botAdmin = TelegramAdmin::create(['telegram_user_id'=>42, 'is_active'=>true]);
        $candidate = $this->candidate();
        app(ArticleApproval::class)->decide($candidate->id, 'approved', $botAdmin, 999);
        $this->actingAs($this->admin, 'web')->post('/admin/candidates/'.$candidate->id.'/review', ['decision'=>'rejected'])->assertRedirect();
        $this->assertDatabaseCount('articles', 1);
        $this->assertDatabaseCount('article_reviews', 1);
        $this->assertDatabaseCount('admin_activity_logs', 0);
        $this->assertEquals('approved', $candidate->fresh()->status);
    }

    public function test_disabled_telegram_does_not_send_notifications_or_accept_callbacks(): void
    {
        Http::fake();
        NewsTask::enqueue('preview', $this->candidate()->id);
        (new NewsTask('message', '123', ['text'=>'test']))->handle(app(TelegramClient::class));
        $this->assertDatabaseCount('jobs', 0);
        Http::assertNothingSent();
        $this->postJson('/api/telegram/webhook', [])->assertNotFound();
    }

    public function test_sources_can_be_added_edited_disabled_and_fetched(): void
    {
        $this->actingAs($this->admin, 'web');
        $data = ['name'=>'Another publisher','website_url'=>'https://publisher.example.org/','feed_url'=>'https://publisher.example.org/rss',
            'feed_format'=>'rss','source_type'=>'publisher','is_active'=>1,'fetch_full_content'=>1];
        $this->post('/admin/sources', $data)->assertRedirect();
        $source = NewsSource::where('name','Another publisher')->firstOrFail();
        $this->assertTrue($source->is_active);
        $this->assertTrue($source->fetch_full_content);
        $this->assertNotEmpty($source->slug);
        $this->put('/admin/sources/'.$source->id, array_merge($data, ['name'=>'Updated publisher']))->assertRedirect();
        $this->assertEquals('Updated publisher',$source->fresh()->name);
        $this->post('/admin/fetch',['source_id'=>$source->id])->assertRedirect('/admin/activity');
        $this->assertDatabaseCount('jobs',1);
        $this->post('/admin/sources/'.$source->id.'/toggle',['is_active'=>0])->assertRedirect();
        $this->assertFalse($source->fresh()->is_active);
        $this->post('/admin/fetch',['source_id'=>$source->id])->assertSessionHas('notice');
        $this->assertDatabaseCount('jobs',1);
    }

    public function test_unsafe_feed_url_is_rejected(): void
    {
        $this->actingAs($this->admin, 'web')->post('/admin/sources', [
            'name'=>'Unsafe','website_url'=>'https://example.net','feed_url'=>'http://localhost/internal',
            'feed_format'=>'rss','source_type'=>'publisher','is_active'=>1,
        ])->assertSessionHasErrors('feed_url');
        $this->assertDatabaseMissing('news_sources', ['name'=>'Unsafe']);
    }

    public function test_fetch_job_uses_existing_importer_and_skips_disabled_sources(): void
    {
        $client = $this->mock(SafeFeedClient::class);
        $client->shouldReceive('get')->once()->andReturn(json_encode(['articles'=>[
            ['title'=>'COVID test story','url'=>'https://example.org/imported','summary'=>'Fictional COVID test content.'],
        ]]));
        (new FetchNewsSource($this->source->id))->handle(app(NewsImporter::class));
        $this->assertDatabaseCount('news_candidates',1);
        $this->assertDatabaseCount('jobs',0);
        $this->source->update(['is_active'=>false]);
        (new FetchNewsSource($this->source->id))->handle(app(NewsImporter::class));
        $this->assertDatabaseCount('ingestion_runs',1);
    }

    public function test_article_edit_archive_and_retry_queue_index_synchronization(): void
    {
        $article = $this->article();
        $this->actingAs($this->admin, 'web');
        $this->put('/admin/articles/'.$article->id, [
            'title'=>'Corrected COVID title', 'summary'=>'Corrected summary', 'content'=>'Corrected full text',
            'status'=>'archived', 'category_ids'=>[Category::first()->id], 'section'=>'',
            'published_at'=>'2025-01-01T12:00:00',
        ])->assertRedirect();
        $this->assertEquals('archived', $article->fresh()->status);
        $this->assertEquals('Corrected COVID title', $article->fresh()->title);
        $this->assertNull($article->fresh()->rag_indexed_at);
        $this->assertDatabaseCount('jobs',2);
        $this->post('/admin/articles/'.$article->id.'/reindex')->assertRedirect();
        $this->assertDatabaseCount('jobs',3);
        $this->assertDatabaseHas('admin_activity_logs',['action'=>'article.updated']);
    }

    public function test_all_dashboard_views_render_with_empty_and_real_data(): void
    {
        $this->actingAs($this->admin, 'web');
        foreach (['/admin','/admin/candidates','/admin/sources','/admin/sources/create','/admin/articles','/admin/activity'] as $path) {
            $this->get($path)->assertOk();
        }
        $candidate = $this->candidate('malicious');
        $candidate->update(['title'=>'<script>alert(1)</script>']);
        $this->get('/admin/candidates/'.$candidate->id)->assertOk()->assertDontSee('<script>alert(1)</script>', false)->assertSee('&lt;script&gt;', false);
        $this->get('/admin/sources/'.$this->source->id.'/edit')->assertOk();
        $article = $this->article();
        $this->get('/admin/articles/'.$article->id.'/edit')->assertOk();
        $this->get('/admin/articles?index=pending')->assertOk();
        $this->get('/admin/candidates?q=nonexistent')->assertOk()->assertSee('No matching candidates');
        $this->get('/admin/activity')->assertOk()->assertSee('Candidate Approved');
    }

    public function test_admin_posts_require_csrf_tokens(): void
    {
        $this->app->instance(\App\Http\Middleware\VerifyCsrfToken::class,
            new class($this->app, $this->app['encrypter']) extends \App\Http\Middleware\VerifyCsrfToken {
                protected function runningUnitTests() { return false; }
            });
        $this->actingAs($this->admin, 'web')->post('/admin/fetch')->assertStatus(419);
        $this->assertDatabaseCount('jobs',0);
    }

    public function test_unapproved_article_cannot_bypass_review_using_edit_form(): void
    {
        $article = $this->article();
        $article->update(['status'=>'draft','approved_at'=>null]);
        $this->actingAs($this->admin, 'web')->put('/admin/articles/'.$article->id, [
            'title'=>$article->title,'summary'=>'Text to publish','status'=>'published',
            'category_ids'=>[Category::first()->id],
        ])->assertStatus(409);
        $this->assertEquals('draft', $article->fresh()->status);
        $this->assertDatabaseCount('jobs',1);
    }
}

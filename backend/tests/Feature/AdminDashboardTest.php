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
        $this->admin->role = User::ROLE_ADMIN;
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
        foreach (['/admin','/admin/sources','/admin/candidates','/admin/articles','/admin/users','/admin/activity'] as $path) {
            $this->get($path)->assertRedirect('/admin/login');
        }
        $this->post('/admin/candidates/'.$candidate->id.'/review', ['decision'=>'approved'])->assertRedirect('/admin/login');
        $this->actingAs(User::factory()->create(), 'web');
        foreach (['/admin','/admin/sources','/admin/candidates','/admin/articles','/admin/users','/admin/activity'] as $path) $this->get($path)->assertForbidden();
        $this->post('/admin/candidates/'.$candidate->id.'/review', ['decision'=>'approved'])->assertForbidden();
        $this->post('/admin/fetch')->assertForbidden();
        $this->post('/admin/sources', [])->assertForbidden();
        $this->assertDatabaseCount('articles', 0);
    }

    public function test_login_is_real_and_logout_ends_the_web_session(): void
    {
        $this->get('/admin/login')->assertOk()->assertSee('Welcome back');
        $this->post('/admin/login', ['email'=>$this->admin->email, 'password'=>'wrong'])
            ->assertSessionHasErrors(['password'=>'Password does not match this administrator account.']);
        $this->post('/admin/login', ['email'=>'missing@example.org', 'password'=>'DashboardTest123'])
            ->assertSessionHasErrors(['email'=>'Email does not match an active administrator account.']);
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
        foreach (['/admin', '/admin/candidates', '/admin/articles', '/admin/sources', '/admin/users'] as $path) {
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
            'password_confirmation'=>'ReaderTest123','role'=>'admin','is_admin'=>true,
        ])->assertCreated();
        $reader = User::where('email','reader@example.org')->first();
        $this->assertTrue($reader->isUser());
        $this->assertFalse($reader->is_admin);
        $this->withToken($response->json('token'))->patchJson('/api/auth/profile', [
            'name'=>'Reader', 'email'=>'reader@example.org', 'role'=>'admin', 'is_admin'=>true,
        ])->assertOk();
        $reader = User::where('email','reader@example.org')->first();
        $this->assertTrue($reader->isUser());
        $this->assertFalse($reader->is_admin);
    }

    public function test_local_grant_and_revocation_do_not_require_telegram(): void
    {
        $reader = User::factory()->create();
        $this->artisan('admin:grant', ['email'=>$reader->email])->assertExitCode(0);
        $this->assertTrue($reader->fresh()->isAdmin());
        $this->assertDatabaseMissing('personal_access_tokens', ['tokenable_id'=>$reader->id]);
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
        $this->assertTrue($created->isAdmin());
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

    public function test_fetch_all_only_queues_enabled_sources_with_feed_addresses(): void
    {
        foreach ([['off',false,'https://off.example/feed'],['empty',true,''],['missing',true,null]] as [$slug,$enabled,$feed]) {
            NewsSource::create(['name'=>$slug,'slug'=>$slug,'domain'=>$slug.'.example','website_url'=>'https://'.$slug.'.example',
                'feed_url'=>$feed,'feed_format'=>'rss','source_type'=>'publisher','is_active'=>$enabled]);
        }
        $this->actingAs($this->admin, 'web')->post('/admin/fetch')->assertRedirect('/admin/activity');
        $this->assertDatabaseCount('jobs',1);
        $this->assertDatabaseHas('admin_activity_logs',['action'=>'source.fetch_queued','subject_id'=>(string)$this->source->id]);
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

    public function test_delete_endpoints_require_admin_access_and_csrf(): void
    {
        $article = $this->article();
        foreach (['/admin/sources/'.$this->source->id, '/admin/articles/'.$article->id] as $url) {
            $this->delete($url)->assertRedirect('/admin/login');
        }
        $this->actingAs(User::factory()->create(), 'web');
        $this->delete('/admin/sources/'.$this->source->id)->assertForbidden();
        $this->delete('/admin/articles/'.$article->id)->assertForbidden();
        $this->app->instance(\App\Http\Middleware\VerifyCsrfToken::class,
            new class($this->app, $this->app['encrypter']) extends \App\Http\Middleware\VerifyCsrfToken {
                protected function runningUnitTests() { return false; }
            });
        $this->actingAs($this->admin, 'web');
        $this->delete('/admin/sources/'.$this->source->id)->assertStatus(419);
        $this->delete('/admin/articles/'.$article->id)->assertStatus(419);
        $this->assertNotNull(Article::find($article->id));
        $this->assertNotNull(NewsSource::find($this->source->id));
    }

    public function test_removing_source_keeps_articles_provenance_and_reviews_but_stops_fetching(): void
    {
        $article = $this->article();
        $pending = $this->candidate('pending-after-removal');
        $this->actingAs($this->admin, 'web')->delete('/admin/sources/'.$this->source->id)->assertRedirect('/admin/sources');
        $this->assertNull(NewsSource::find($this->source->id));
        $removed = NewsSource::withTrashed()->findOrFail($this->source->id);
        $this->assertTrue($removed->trashed());
        $this->assertFalse($removed->is_active);
        $this->assertEquals('Example Health', $article->fresh()->source->name);
        $this->get('/admin/articles/'.$article->id.'/edit')->assertOk();
        $this->get('/admin/candidates/'.$pending->id)->assertOk();
        $this->get('/admin/activity')->assertOk()->assertSee('Source Deleted');
        $this->get('/admin/sources')->assertOk()->assertDontSee('Example Health');
        $importer = $this->mock(NewsImporter::class);
        $importer->shouldNotReceive('run');
        (new FetchNewsSource($removed->id))->handle($importer);
        $this->post('/admin/fetch', ['source_id'=>$removed->id])->assertSessionHas('notice');
        // Removing a source does not retroactively reject items already received.
        $this->post('/admin/candidates/'.$pending->id.'/review', ['decision'=>'approved'])->assertRedirect();
        $this->withToken($this->admin->createToken('test')->plainTextToken)
            ->getJson('/api/articles/'.$article->id)->assertOk()->assertJsonPath('data.source.name', 'Example Health');
    }

    public function test_adding_removed_website_restores_source_without_duplicating_it(): void
    {
        $this->actingAs($this->admin, 'web')->delete('/admin/sources/'.$this->source->id)->assertRedirect();
        $count = NewsSource::withTrashed()->count();
        $this->post('/admin/sources', [
            'name'=>'Example restored', 'website_url'=>'https://example.org/', 'feed_url'=>'https://example.org/new-feed',
            'feed_format'=>'rss', 'source_type'=>'health_agency', 'is_active'=>1,
        ])->assertRedirect('/admin/sources/'.$this->source->id.'/edit');
        $restored = NewsSource::findOrFail($this->source->id);
        $this->assertSame($count, NewsSource::withTrashed()->count());
        $this->assertEquals('Example restored', $restored->name);
        $this->assertTrue($restored->is_active);
    }

    public function test_article_delete_hides_from_expo_and_removes_only_its_vectors(): void
    {
        $article = $this->article();
        $article->update(['published_at'=>now()->subDay(), 'rag_indexed_at'=>now()]);
        DB::table('featured_articles')->insert(['article_id'=>$article->id, 'section'=>'trending', 'rank'=>1, 'starts_at'=>now(), 'created_at'=>now(), 'updated_at'=>now()]);
        $this->actingAs($this->admin, 'web')->delete('/admin/articles/'.$article->id)->assertRedirect('/admin/articles');
        $this->assertNull(Article::find($article->id));
        $removed = Article::withTrashed()->findOrFail($article->id);
        $this->assertTrue($removed->trashed());
        $this->assertDatabaseMissing('featured_articles', ['article_id'=>$article->id]);
        $this->assertDatabaseHas('admin_activity_logs', ['action'=>'article.deleted','subject_id'=>$article->id]);
        $this->assertDatabaseCount('jobs', 2);
        $this->delete('/admin/articles/'.$article->id)->assertNotFound();
        $this->assertDatabaseCount('jobs', 2);
        $candidate = NewsCandidate::where('published_article_id', $article->id)->firstOrFail();
        $this->get('/admin/candidates/'.$candidate->id)->assertOk()->assertSee('The published article was removed.')->assertDontSee('Manage published article');
        $this->withToken($this->admin->createToken('reader-test')->plainTextToken);
        foreach (['', '?section=latest', '?section=trending', '?scope=historical', '?ids='.$article->id] as $query) {
            $this->getJson('/api/articles'.$query)->assertOk()->assertJsonCount(0, 'data');
        }
        $this->getJson('/api/articles/'.$article->id)->assertNotFound();
        config(['services.rag.url'=>'http://rag.test', 'services.rag.ingest_token'=>'test-only-token']);
        Http::fake(['rag.test/*'=>Http::response(['status'=>'ok'])]);
        // Even a stale pre-delete index job now removes instead of re-publishing.
        (new NewsTask('index', $article->id))->handle(app(TelegramClient::class));
        Http::assertSent(fn ($request) => $request->method() === 'DELETE' && $request->url() === 'http://rag.test/api/articles/'.$article->id);
        Http::assertNotSent(fn ($request) => $request->method() === 'PUT');
    }

    public function test_review_filters_hide_replaced_copies_without_removing_revision_history(): void
    {
        $old = $this->candidate('obsolete-copy');
        $old->update(['status'=>'superseded']);
        $current = $this->candidate('latest-copy');
        $this->actingAs($this->admin, 'web');
        foreach (['all','superseded'] as $status) {
            $this->get('/admin/candidates?status='.$status)->assertOk()
                ->assertSee($current->title)->assertDontSee($old->title)
                ->assertDontSee('Apply filters')->assertDontSee('value="superseded"', false);
        }
        $this->assertDatabaseHas('news_candidates', ['id'=>$old->id, 'status'=>'superseded']);
        $this->post('/admin/candidates/'.$old->id.'/review', ['decision'=>'approved'])->assertRedirect();
        $this->assertDatabaseCount('articles', 0);
    }

    public function test_admin_edits_are_returned_by_expo_api_and_archiving_hides_article(): void
    {
        $article = $this->article();
        $category = Category::where('slug','vaccines')->firstOrFail();
        $data = ['title'=>'Updated COVID vaccine story', 'summary'=>'Updated summary for Expo', 'content'=>'Updated full text',
            'published_at'=>now()->subDay()->toDateTimeString(), 'status'=>'published', 'content_status'=>'current',
            'category_ids'=>[$category->id], 'section'=>'trending', 'rank'=>1];
        $this->actingAs($this->admin, 'web')->put('/admin/articles/'.$article->id, $data)->assertRedirect();
        $this->withToken($this->admin->createToken('reader-edits')->plainTextToken);
        $this->getJson('/api/articles/'.$article->id)->assertOk()
            ->assertJsonPath('data.title', $data['title'])->assertJsonPath('data.content', $data['content'])
            ->assertJsonPath('data.categories.0.slug', 'vaccines')->assertJsonPath('data.content_status','current');
        $this->getJson('/api/articles?section=trending&category=vaccines')->assertOk()->assertJsonPath('data.0.id', $article->id);
        $this->put('/admin/articles/'.$article->id, array_merge($data, ['status'=>'archived']))->assertRedirect();
        $this->getJson('/api/articles/'.$article->id)->assertNotFound();
        $this->getJson('/api/articles?section=trending')->assertOk()->assertJsonCount(0, 'data');
    }
}


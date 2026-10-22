<?php
namespace Tests\Feature;

use App\Models\{Article, NewsCandidate, NewsSource, TelegramAdmin, User};
use App\Services\News\{ArticleApproval, ArticleContentExtractor, FeedParser, NewsImporter, SafeFeedClient};
use Database\Seeders\NewsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class NewsApiTest extends TestCase
{
    use RefreshDatabase;
    private $source;
    private $admin;
    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(NewsSeeder::class);
        config(['news.telegram_enabled'=>true,'news.webhook_secret'=>str_repeat('s',40),'news.admin_chat_id'=>'123']);
        $this->source=NewsSource::create(['name'=>'Test publisher','slug'=>'test','domain'=>'example.org','website_url'=>'https://example.org/','feed_url'=>'https://example.org/feed','feed_format'=>'api','source_type'=>'publisher','is_active'=>true]);
        $this->admin=TelegramAdmin::create(['telegram_user_id'=>123,'is_active'=>true]);
    }
    private function candidate(string $suffix='one'): NewsCandidate
    {
        $data=app(FeedParser::class)->normalize(['title'=>'COVID vaccine study '.$suffix,'url'=>'https://example.org/'.$suffix,'summary'=>'Fictional COVID-19 vaccine research fixture.','published_at'=>now()->subDay()->toIso8601String()]);
        return NewsCandidate::create($data+['id'=>(string)Str::uuid(),'source_id'=>$this->source->id,'fetched_at'=>now(),'status'=>'pending']);
    }
    private function login(): void
    {
        $user=User::factory()->create();
        $this->withToken($user->createToken('mobile-session')->plainTextToken);
    }
    private function telegramCallback(NewsCandidate $c, int $update, int $sender=123, string $decision='approve'): array
    {
        return ['update_id'=>$update,'callback_query'=>['id'=>'cb'.$update,'from'=>['id'=>$sender],'message'=>['chat'=>['id'=>123]],'data'=>$decision.':'.$c->id]];
    }
    private function botMessage(int $update, string $text): array
    {
        return ['update_id'=>$update,'message'=>['from'=>['id'=>123],'chat'=>['id'=>123],'text'=>$text]];
    }
    private function botChoice(int $update, string $data): array
    {
        return ['update_id'=>$update,'callback_query'=>['id'=>'choice'.$update,'from'=>['id'=>123],'message'=>['chat'=>['id'=>123]],'data'=>$data]];
    }
    public function test_guest_and_non_admin_access_is_blocked(): void
    {
        $this->getJson('/api/articles')->assertUnauthorized();
        $this->login();
        $this->getJson('/api/admin/news/sources')->assertForbidden();
        $this->postJson('/api/admin/news/sources',[])->assertForbidden();
    }
    public function test_import_is_repeatable_and_revisions_supersede_pending_items(): void
    {
        $body=['articles'=>[['title'=>'COVID vaccine study','url'=>'https://example.org/story?utm_source=test','summary'=>'Fictional COVID vaccine findings.']]];
        $client=$this->mock(SafeFeedClient::class);
        $client->shouldReceive('get')->twice()->andReturn(json_encode($body));
        $importer=app(NewsImporter::class);
        $this->assertEquals(1,$importer->run($this->source)['items_created']);
        $this->assertEquals(1,$importer->run($this->source)['items_skipped']);
        $first=NewsCandidate::first();
        $body['articles'][0]['summary']='Updated fictional COVID vaccine results.';
        $client->shouldReceive('get')->once()->andReturn(json_encode($body));
        $this->assertEquals(1,$importer->run($this->source)['items_created']);
        $this->assertEquals('superseded',$first->fresh()->status);
        $this->assertDatabaseCount('articles',0);
        $this->assertDatabaseCount('news_candidates',2);
        $this->assertDatabaseCount('jobs',2);
    }
    public function test_opt_in_full_article_content_is_stored_without_blocking_feed_imports(): void
    {
        $this->source->update(['fetch_full_content'=>true]);
        $body=['articles'=>[['title'=>'COVID vaccine update','url'=>'https://example.org/full-story','summary'=>'Short COVID vaccine summary.']]];
        $client=$this->mock(SafeFeedClient::class);
        $client->shouldReceive('get')->once()->andReturn(json_encode($body));
        $extractor=\Mockery::mock(ArticleContentExtractor::class);
        $full='Complete source article paragraph. '.str_repeat('This is verified source text about the COVID vaccine update. ',12);
        $extractor->shouldReceive('extract')->once()->with(\Mockery::type(NewsSource::class),'https://example.org/full-story')->andReturn($full);

        $result=app(NewsImporter::class)->run($this->source,$extractor);

        $this->assertEquals(1,$result['items_created']);
        $candidate=NewsCandidate::first();
        $this->assertEquals($full,$candidate->content);
        $this->assertNotNull($candidate->content_fetched_at);
        $this->assertNull($candidate->content_fetch_error);
    }
    public function test_full_article_failure_keeps_the_valid_feed_summary(): void
    {
        $this->source->update(['fetch_full_content'=>true]);
        $body=['articles'=>[['title'=>'COVID treatment update','url'=>'https://example.org/summary-only','summary'=>'Usable COVID treatment summary.']]];
        $client=$this->mock(SafeFeedClient::class);
        $client->shouldReceive('get')->once()->andReturn(json_encode($body));
        $extractor=\Mockery::mock(ArticleContentExtractor::class);
        $extractor->shouldReceive('extract')->once()->andThrow(new \RuntimeException('No readable article body.'));

        $result=app(NewsImporter::class)->run($this->source,$extractor);

        $this->assertEquals(1,$result['items_created']);
        $candidate=NewsCandidate::first();
        $this->assertEquals('Usable COVID treatment summary.',$candidate->summary);
        $this->assertNull($candidate->content);
        $this->assertEquals('No readable article body.',$candidate->content_fetch_error);
    }
    public function test_webhook_verifies_secret_sender_and_duplicate_callbacks(): void
    {
        $c=$this->candidate();
        $this->postJson('/api/telegram/webhook',$this->telegramCallback($c,1))->assertForbidden();
        $this->withHeader('X-Telegram-Bot-Api-Secret-Token',str_repeat('s',40));
        $this->postJson('/api/telegram/webhook',$this->telegramCallback($c,2,999))->assertOk();
        $this->assertDatabaseCount('articles',0);
        $this->postJson('/api/telegram/webhook',$this->telegramCallback($c,3))->assertOk();
        $this->postJson('/api/telegram/webhook',$this->telegramCallback($c,3))->assertOk();
        $this->postJson('/api/telegram/webhook',$this->telegramCallback($c,4))->assertOk();
        $this->assertDatabaseCount('articles',1);
        $this->assertDatabaseCount('article_reviews',1);
        $this->assertEquals('approved',$c->fresh()->status);
        $this->assertDatabaseHas('jobs',['queue'=>'news']);
    }
    public function test_rejected_pending_and_archived_articles_stay_out_of_news(): void
    {
        $pending=$this->candidate('pending'); $rejected=$this->candidate('rejected');
        app(ArticleApproval::class)->decide($rejected->id,'rejected',$this->admin);
        $live=$this->candidate('live'); $archived=$this->candidate('archived');
        foreach ([$live,$archived] as $c) app(ArticleApproval::class)->decide($c->id,'approved',$this->admin);
        Article::where('id',$archived->fresh()->published_article_id)->update(['status'=>'archived']);
        $this->login();
        $this->getJson('/api/articles')->assertOk()->assertJsonPath('meta.total',1)->assertJsonPath('data.0.title',$live->title);
        $this->getJson('/api/articles/'.$pending->id)->assertNotFound();
        $this->getJson('/api/articles/'.$archived->fresh()->published_article_id)->assertNotFound();
        $this->getJson('/api/articles/'.$live->fresh()->published_article_id)->assertOk()->assertJsonPath('data.source.name','Test publisher');
    }
    public function test_search_category_pagination_and_feature_windows(): void
    {
        foreach (['alpha','beta','gamma'] as $s) app(ArticleApproval::class)->decide($this->candidate($s)->id,'approved',$this->admin);
        $this->login();
        $this->getJson('/api/articles?per_page=2')->assertOk()->assertJsonCount(2,'data')->assertJsonPath('meta.last_page',2);
        $this->getJson('/api/articles?per_page=2')->assertJsonPath('meta.per_page',2)->assertJsonStructure(['data'=>[['fetched_at','updated_at']]]);
        $this->getJson('/api/articles?per_page=2&page=2')->assertOk()->assertJsonCount(1,'data');
        $this->getJson('/api/articles?search=alpha')->assertOk()->assertJsonPath('meta.total',1);
        $this->getJson('/api/articles?source='.$this->source->id)->assertOk()->assertJsonPath('meta.total',3);
        $this->getJson('/api/articles?published_after=2027-01-01')->assertOk()->assertJsonPath('meta.total',0);
        $this->getJson('/api/categories/vaccines/articles')->assertOk()->assertJsonPath('meta.total',3);
        $this->getJson('/api/articles?category=unknown')->assertNotFound();
        $this->getJson('/api/articles?per_page=999')->assertStatus(422);
        DB::table('featured_articles')->insert(['article_id'=>Article::first()->id,'section'=>'trending','rank'=>1,'starts_at'=>now()->addDay(),'created_at'=>now(),'updated_at'=>now()]);
        $this->getJson('/api/articles?section=trending')->assertOk()->assertJsonPath('meta.total',0);
        DB::table('featured_articles')->update(['starts_at'=>now()->subMinute()]);
        $this->getJson('/api/articles?section=trending')->assertOk()->assertJsonPath('meta.total',1);
    }
    public function test_disabled_source_and_invalid_items_do_not_publish(): void
    {
        $this->source->update(['is_active'=>false]);
        $this->artisan('news:fetch')->assertExitCode(0);
        $this->assertDatabaseCount('ingestion_runs',0);
        $client=$this->mock(SafeFeedClient::class);
        $client->shouldReceive('get')->once()->andReturn('{"articles":[{"title":"COVID","url":"http://localhost/private","summary":"COVID"}]}');
        $this->source->update(['is_active'=>true]);
        $this->assertEquals(1,app(NewsImporter::class)->run($this->source)['items_failed']);
        $this->assertDatabaseCount('news_candidates',0);
    }
    public function test_source_admin_can_edit_disable_and_audit_sources(): void
    {
        $user=User::factory()->create();
        $this->admin->update(['laravel_user_id'=>$user->id]);
        $this->withToken($user->createToken('mobile-session')->plainTextToken);
        $this->patchJson('/api/admin/news/sources/'.$this->source->id,['is_active'=>false,'fetch_full_content'=>true])->assertOk();
        $this->assertFalse($this->source->fresh()->is_active);
        $this->assertTrue($this->source->fresh()->fetch_full_content);
        $this->assertDatabaseCount('news_source_changes',1);
        $this->patchJson('/api/admin/news/sources/'.$this->source->id,['feed_url'=>'http://localhost/private','is_active'=>true])->assertStatus(422);
        $this->assertFalse($this->source->fresh()->is_active);
        $this->assertDatabaseCount('news_source_changes',1);
    }
    public function test_telegram_addsource_is_a_guided_setup(): void
    {
        $this->withHeader('X-Telegram-Bot-Api-Secret-Token',str_repeat('s',40));
        $this->postJson('/api/telegram/webhook',$this->botMessage(20,'/addsource'))->assertOk();
        $this->assertEquals('name',$this->admin->fresh()->source_setup_step);

        $this->postJson('/api/telegram/webhook',$this->botMessage(21,'Example Health Agency'))->assertOk();
        $this->assertEquals('website_url',$this->admin->fresh()->source_setup_step);
        $this->postJson('/api/telegram/webhook',$this->botMessage(22,'https://health.example.org'))->assertOk();
        $this->assertEquals('feed_url',$this->admin->fresh()->source_setup_step);
        $this->postJson('/api/telegram/webhook',$this->botMessage(23,'https://health.example.org/news.xml'))->assertOk();
        $this->assertEquals('feed_format',$this->admin->fresh()->source_setup_step);

        $this->postJson('/api/telegram/webhook',$this->botChoice(24,'source_setup:feed_format:rss'))->assertOk();
        $this->assertEquals('source_type',$this->admin->fresh()->source_setup_step);
        $this->postJson('/api/telegram/webhook',$this->botChoice(25,'source_setup:source_type:health_agency'))->assertOk();
        $this->postJson('/api/telegram/webhook',$this->botChoice(26,'source_setup:fetch_full_content:yes'))->assertOk();
        $this->postJson('/api/telegram/webhook',$this->botChoice(27,'source_setup:is_active:yes'))->assertOk();

        $source=NewsSource::where('slug','example-health-agency')->firstOrFail();
        $this->assertEquals('rss',$source->feed_format);
        $this->assertEquals('health_agency',$source->source_type);
        $this->assertTrue($source->fetch_full_content);
        $this->assertTrue($source->is_active);
        $this->assertNull($this->admin->fresh()->source_setup_step);
        $this->assertDatabaseHas('news_source_changes',['source_id'=>$source->id,'admin_id'=>$this->admin->id]);
    }
    public function test_queue_failure_rolls_back_publication_and_review(): void
    {
        $c=$this->candidate();
        $connection=\Mockery::mock();
        $connection->shouldReceive('push')->once()->andThrow(new \RuntimeException('Queue insert failed'));
        $queue=\Mockery::mock(); $queue->shouldReceive('connection')->with('database')->andReturn($connection);
        $this->app->instance('queue',$queue);
        try { app(ArticleApproval::class)->decide($c->id,'approved',$this->admin); $this->fail('Approval should fail when its queue insert fails.'); }
        catch (\RuntimeException $e) { $this->assertEquals('Queue insert failed',$e->getMessage()); }
        $this->assertDatabaseCount('articles',0);
        $this->assertDatabaseCount('article_reviews',0);
        $this->assertEquals('pending',$c->fresh()->status);
    }
}

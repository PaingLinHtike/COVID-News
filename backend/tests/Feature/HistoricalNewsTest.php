<?php
namespace Tests\Feature;

use App\Models\{Article, NewsSource, User};
use App\Services\News\HistoricalNewsImporter;
use Carbon\Carbon;
use Database\Seeders\NewsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class HistoricalNewsTest extends TestCase
{
    use RefreshDatabase;
    private $files = [];
    protected function setUp(): void
    {
        parent::setUp();
        Carbon::setTestNow(Carbon::parse('2026-10-20T12:00:00Z'));
        config(['news.telegram_enabled'=>false, 'app.key'=>'base64:'.base64_encode(str_repeat('t',32))]);
        $this->seed(NewsSeeder::class);
    }
    protected function tearDown(): void
    {
        Carbon::setTestNow();
        foreach ($this->files as $file) if (is_file($file)) unlink($file);
        parent::tearDown();
    }
    private function csv(array $overrides): string
    {
        $file = tempnam(sys_get_temp_dir(), 'news-history-test-'); $this->files[]=$file;
        $base=['title'=>'Fictional COVID study','summary'=>'Fictional test data only.','content'=>'Full text.','author'=>'Test author',
            'source_name'=>'Example journal','category_name'=>'Research','published_at'=>'2021-03-15','url'=>'https://example.org/paper',
            'source_type'=>'example','external_id'=>'test-1'];
        $handle=fopen($file,'wb'); fputcsv($handle,array_keys($base),',','"','');
        foreach ($overrides as $row) fputcsv($handle,array_values(array_replace($base,$row)),',','"','');
        fclose($handle); return $file;
    }
    public function test_preview_is_read_only_and_reports_future_invalid_and_duplicate_rows(): void
    {
        $file=$this->csv([[],[],['url'=>'https://example.org/future','published_at'=>'2027-01-01'],['published_at'=>'2026-02-30'],['category_name'=>'Unknown']]);
        $r=app(HistoricalNewsImporter::class)->run($file,true);
        $this->assertEquals(1,$r['ready']); $this->assertEquals(1,$r['duplicates']);
        $this->assertEquals(1,$r['future']); $this->assertEquals(2,$r['invalid']);
        foreach (['news_candidates','news_sources','articles','jobs'] as $table) $this->assertDatabaseCount($table,0);
    }
    public function test_setup_publishes_for_expo_without_review_or_index_jobs_and_is_repeatable(): void
    {
        $content=str_repeat('Full paragraph. ',9000);
        $file=$this->csv([['content'=>$content]]);
        $importer=app(HistoricalNewsImporter::class);
        $r=$importer->run($file,false);
        $this->assertEquals(1,$r['created']);
        $article=Article::firstOrFail();
        $this->assertSame(trim($content),$article->content);
        $this->assertSame('published',$article->status);
        $this->assertNotNull($article->approved_at);
        $this->assertFalse($article->source->is_active);
        $this->assertSame('historical',$article->effective_content_status);
        $this->assertSame('Example journal',$article->publisher_name);
        $this->assertSame('research',$article->categories->first()->slug);
        $this->assertEquals(1,$importer->run($file,false)['duplicates']);
        $this->assertDatabaseCount('articles',1);
        $this->assertDatabaseCount('news_candidates',0); $this->assertDatabaseCount('jobs',0);
        $user=User::factory()->create(); $this->withToken($user->createToken('mobile-session')->plainTextToken);
        $this->getJson('/api/articles?scope=historical')->assertOk()->assertJsonPath('data.0.id',$article->id);
        $this->getJson('/api/articles?section=latest')->assertJsonPath('meta.total',0);
    }
    public function test_same_pmc_paper_from_two_providers_is_not_imported_twice(): void
    {
        $file=$this->csv([
            ['source_type'=>'pmc','external_id'=>'PMC12345','url'=>'https://pmc.ncbi.nlm.nih.gov/articles/PMC12345/'],
            ['source_type'=>'europe_pmc','external_id'=>'PMC12345','url'=>'https://europepmc.org/articles/PMC12345'],
        ]);
        $r=app(HistoricalNewsImporter::class)->run($file,false);
        $this->assertEquals(1,$r['created']); $this->assertEquals(1,$r['duplicates']);
    }
    public function test_home_filters_dates_while_search_details_and_saved_allow_historical(): void
    {
        $source=NewsSource::create(['name'=>'Example','slug'=>'example','domain'=>'example.org','website_url'=>'https://example.org']);
        $make=function ($date,$status='current') use($source) {
            $id=(string)Str::uuid();
            return Article::create(['id'=>$id,'source_id'=>$source->id,'slug'=>$id,'title'=>'COVID test', 'summary'=>'Fictional test',
                'canonical_url'=>'https://example.org/'.$id,'url_hash'=>hash('sha256',$id),'content_hash'=>str_repeat('a',64),
                'published_at'=>$date,'fetched_at'=>now(),'approved_at'=>now(),'status'=>'published','content_status'=>$status]);
        };
        $recent=$make(now()->subDay()); $old=$make('2021-03-15');
        $boundary=$make(Article::recentCutoff());
        $make(Article::recentCutoff()->subSecond()); $future=$make(now()->addDay());
        $make(null); $make(now()->subDay(),'superseded');
        $user=User::factory()->create(); $this->withToken($user->createToken('mobile-session')->plainTextToken);
        $this->getJson('/api/articles?section=latest')->assertOk()->assertJsonPath('meta.total',2)->assertJsonPath('data.0.content_status','current');
        $this->getJson('/api/articles?section=latest&scope=historical')->assertJsonPath('meta.total',2);
        $this->getJson('/api/articles?scope=historical')->assertJsonPath('meta.total',3);
        $this->getJson('/api/articles?scope=all&year=2021')->assertJsonPath('meta.total',1);
        $this->getJson('/api/articles?ids='.$old->id)->assertJsonPath('data.0.id',$old->id);
        $this->getJson('/api/articles/'.$old->id)->assertJsonPath('data.content_status','historical');
        $this->getJson('/api/articles/'.$future->id)->assertNotFound();
        foreach ([$recent,$old] as $a) DB::table('featured_articles')->insert(['article_id'=>$a->id,'section'=>'trending','rank'=>1,'starts_at'=>now()->subDay(),'created_at'=>now(),'updated_at'=>now()]);
        $this->getJson('/api/articles?section=trending')->assertJsonPath('meta.total',1);
        Carbon::setTestNow(now()->addDay());
        $this->assertSame('historical',$boundary->fresh()->effective_content_status);
    }
    public function test_no_csv_dashboard_or_import_batch_schema_is_exposed(): void
    {
        $this->assertFalse(\Illuminate\Support\Facades\Schema::hasTable('news_import_batches'));
        $this->get('/admin/imports')->assertNotFound();
        $this->postJson('/api/articles',[])->assertStatus(405);
    }
    public function test_developer_setup_command_supports_a_read_only_preview(): void
    {
        $file=$this->csv([[]]);
        $this->artisan('news:seed-history',['file'=>$file,'--preview'=>true])->assertExitCode(0);
        $this->assertDatabaseCount('articles',0);
        $this->artisan('news:seed-history',['file'=>$file])->assertExitCode(0);
        $this->assertDatabaseCount('articles',1);
    }
}

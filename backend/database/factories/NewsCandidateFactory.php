<?php
namespace Database\Factories;
use App\Models\{NewsCandidate, NewsSource};
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;
class NewsCandidateFactory extends Factory
{
    protected $model=NewsCandidate::class;
    public function definition()
    {
        $id=(string)Str::uuid(); $url='https://example.org/fictional-news/'.$id;
        return ['id'=>$id,'source_id'=>function() {
            return NewsSource::firstOrCreate(['slug'=>'fictional-development'],['name'=>'Fictional development source','domain'=>'example.org','website_url'=>'https://example.org/','feed_format'=>'rss','source_type'=>'publisher','is_active'=>false])->id;
        },'title'=>'[DEMO] Fictional COVID-19 vaccine research update','summary'=>'Fictional fixture for testing review buttons. This is not a real news report.',
            'canonical_url'=>$url,'url_hash'=>hash('sha256',$url),'content_hash'=>hash('sha256',$id),
            'fetched_at'=>now(),'status'=>'pending'];
    }
}

<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\{Article, NewsSource, NewsCandidate};
use App\Services\News\{SourceManager, ArticleApproval};
use App\Jobs\NewsTask;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class NewsAdminController extends Controller
{
    public function sources() { return response()->json(['data'=>NewsSource::orderBy('id')->get()]); }
    public function saveSource(Request $r, SourceManager $manager, ?int $id=null) {
        $source=$id ? NewsSource::findOrFail($id) : null;
        $input=$source ? array_merge($source->toArray(),$r->all()) : $r->all();
        return response()->json(['data'=>$manager->save($input,$r->attributes->get('news_admin'),$source)],$id ? 200 : 201);
    }
    public function pending() { return response()->json(['data'=>NewsCandidate::with('source')->where('status','pending')->orderByDesc('created_at')->paginate(20)]); }
    public function review(Request $r, string $id, ArticleApproval $service) {
        $data=$r->validate(['decision'=>'required|in:approved,rejected']);
        return response()->json(['data'=>$service->decide($id,$data['decision'],$r->attributes->get('news_admin'))]);
    }
    public function stats() {
        return response()->json(['pending'=>NewsCandidate::where('status','pending')->count(),'published'=>Article::published()->count(),
            'runs'=>DB::table('ingestion_runs')->orderByDesc('created_at')->limit(20)->get()]);
    }
    public function editArticle(Request $r, string $id) {
        $data=$r->validate(['status'=>'sometimes|in:archived,published','category_ids'=>'sometimes|array|min:1',
            'category_ids.*'=>'integer|exists:categories,id','section'=>'nullable|in:trending,editor_pick','rank'=>'required_with:section|integer|min:1|max:100']);
        return DB::transaction(function() use($id,$data) {
            $article=Article::lockForUpdate()->findOrFail($id);
            abort_if(($data['status'] ?? null)==='published' && !$article->approved_at, 409, 'Approve the candidate before publishing.');
            if (isset($data['status'])) { $article->update(['status'=>$data['status'],'rag_indexed_at'=>null]); NewsTask::enqueue('index',$id); }
            if (isset($data['category_ids'])) { $pivot=[]; foreach(array_values(array_unique($data['category_ids'])) as $i=>$c) $pivot[$c]=['is_primary'=>$i===0,'created_at'=>now()]; $article->categories()->sync($pivot); }
            if (array_key_exists('section',$data)) {
                DB::table('featured_articles')->where('article_id',$id)->delete();
                if ($data['section']) DB::table('featured_articles')->insert(['article_id'=>$id,'section'=>$data['section'],'rank'=>$data['rank'],'starts_at'=>now(),'created_at'=>now(),'updated_at'=>now()]);
            }
            return response()->json(['data'=>NewsController::article($article->load(['source','categories']),true)]);
        });
    }
}

<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\{Article, Category};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class NewsController extends Controller
{
    public static function article(Article $a, bool $detail=false): array
    {
        $result=['id'=>$a->id,'slug'=>$a->slug,'title'=>$a->title,'summary'=>$a->summary,
            'canonical_url'=>$a->canonical_url,'image_url'=>$a->image_url,'author'=>$a->author,
            'published_at'=>$a->published_at ? $a->published_at->toIso8601String() : null,
            'approved_at'=>$a->approved_at ? $a->approved_at->toIso8601String() : null,
            'source_updated_at'=>$a->source_updated_at ? $a->source_updated_at->toIso8601String() : null,
            'fetched_at'=>$a->fetched_at ? $a->fetched_at->toIso8601String() : null,
            'updated_at'=>$a->updated_at ? $a->updated_at->toIso8601String() : null,
            'content_status'=>$a->effective_content_status,
            'is_latest'=>$a->effective_content_status === 'current',
            'publisher_name'=>$a->publisher_name ?: $a->source->name,
            'provider'=>$a->provider,'external_id'=>$a->external_id,
            'superseded_by_article_id'=>$a->superseded_by_article_id && Article::published()->whereKey($a->superseded_by_article_id)->exists() ? $a->superseded_by_article_id : null,
            'source'=>['id'=>$a->source->id,'name'=>$a->source->name,'website_url'=>$a->source->website_url],
            'categories'=>$a->categories->map(fn ($c)=>['id'=>$c->id,'name'=>$c->name,'slug'=>$c->slug,'primary'=>(bool)$c->pivot->is_primary])->values()];
        if ($detail) $result['content']=$a->content;
        return $result;
    }
    public function index(Request $r, ?string $category=null)
    {
        $v=$r->validate(['search'=>'nullable|string|max:200','category'=>'nullable|string|max:110',
            'source'=>'nullable|integer','section'=>['nullable',Rule::in(['latest','trending','editor_pick'])],
            'scope'=>'nullable|in:all,latest,historical','year'=>'nullable|integer|min:1900|max:2100',
            'page'=>'nullable|integer|min:1','per_page'=>'nullable|integer|min:1|max:30',
            'published_after'=>'nullable|date','ids'=>'nullable|string|max:4000']);
        $q=Article::published()->with(['source','categories']);
        // Home never displays old stories, even if a conflicting scope is supplied.
        $scope = !empty($v['section']) ? 'latest' : ($v['scope'] ?? 'all');
        if ($scope === 'latest') $q->recent();
        if ($scope === 'historical') $q->historical();
        if (!empty($v['year'])) $q->whereYear('articles.published_at', $v['year']);
        if ($slug=$category ?: ($v['category'] ?? null)) {
            abort_unless(Category::where('slug',$slug)->where('is_active',true)->exists(),404);
            $q->whereHas('categories',fn ($c)=>$c->where('slug',$slug)->where('is_active',true));
        }
        if (!empty($v['source'])) $q->where('articles.source_id',$v['source']);
        if (!empty($v['published_after'])) $q->where('articles.published_at','>=',$v['published_after']);
        if (isset($v['ids'])) $q->whereIn('articles.id',array_slice(array_filter(explode(',',$v['ids']),fn($x)=>\Illuminate\Support\Str::isUuid($x)),0,100));
        if ($search=trim($v['search'] ?? '')) {
            if (DB::getDriverName()==='pgsql') $q->whereRaw("to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(summary, '') || ' ' || coalesce(content, '')) @@ plainto_tsquery('simple', ?)",[$search]);
            else $q->where(function($q) use($search) { $s='%'.$search.'%'; $q->where('title','like',$s)->orWhere('summary','like',$s)->orWhere('content','like',$s); });
        }
        if (in_array($v['section'] ?? '',['trending','editor_pick'],true)) {
            $q->join('featured_articles as f','f.article_id','=','articles.id')->where('f.section',$v['section'])
                ->where('f.starts_at','<=',now())->where(fn($b)=>$b->whereNull('f.ends_at')->orWhere('f.ends_at','>',now()))
                ->orderBy('f.rank')->select('articles.*');
        }
        $page=$q->orderByRaw('COALESCE(articles.published_at, articles.approved_at) DESC')->orderBy('articles.id')->paginate($v['per_page'] ?? 20);
        return response()->json(['data'=>$page->getCollection()->map(fn($a)=>self::article($a)),
            'meta'=>['page'=>$page->currentPage(),'per_page'=>$page->perPage(),'last_page'=>$page->lastPage(),'total'=>$page->total()]]);
    }
    public function show(string $id)
    {
        $q=Article::published()->with(['source','categories']);
        $a=\Illuminate\Support\Str::isUuid($id) ? $q->where('id',$id)->firstOrFail() : $q->where('slug',$id)->firstOrFail();
        return response()->json(['data'=>self::article($a,true)]);
    }
    public function categories()
    {
        return response()->json(['data'=>Category::where('is_active',true)->orderBy('sort_order')->get(['id','name','slug','description','icon_key'])]);
    }
}

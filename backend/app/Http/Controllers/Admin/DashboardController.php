<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Jobs\{FetchNewsSource, NewsTask};
use App\Models\{Article, Category, NewsCandidate, NewsSource};
use App\Services\News\{AdminAudit, ArticleApproval, FeedParser, SourceManager};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class DashboardController extends Controller
{
    public function overview()
    {
        $stats = [
            'pending'=>NewsCandidate::where('status', 'pending')->count(),
            'published'=>Article::published()->count(),
            'sources'=>NewsSource::where('is_active', true)->count(),
            'indexing'=>Article::published()->whereNull('rag_indexed_at')->whereNull('index_error')->count(),
        ];
        $candidates = NewsCandidate::with('source')->where('status', 'pending')->latest()->limit(5)->get();
        $runs = DB::table('ingestion_runs')->join('news_sources', 'news_sources.id', '=', 'ingestion_runs.source_id')
            ->select('ingestion_runs.*', 'news_sources.name as source_name')->orderByDesc('ingestion_runs.created_at')->limit(5)->get();
        $lastFetch = NewsSource::max('last_fetched_at');
        return view('admin.overview', compact('stats', 'candidates', 'runs', 'lastFetch'));
    }

    public function candidates(Request $request)
    {
        $filters = $request->validate(['q'=>'nullable|string|max:150', 'status'=>'nullable|in:pending,approved,rejected,superseded,all']);
        $status = $filters['status'] ?? 'pending';
        // Keep revision bookkeeping internally, but do not offer obsolete copies
        // for review. Old bookmarked filters fall back to the visible list.
        if ($status === 'superseded') $status = 'all';
        $query = NewsCandidate::with('source')->where('status', '!=', 'superseded')->latest();
        if ($status !== 'all') $query->where('status', $status);
        $this->search($query, $filters['q'] ?? '');
        $candidates = $query->paginate(15)->withQueryString();
        return view('admin.candidates', compact('candidates', 'status'));
    }

    public function candidate(NewsCandidate $candidate)
    {
        $candidate->load('source');
        $publishedArticle = $candidate->published_article_id ? Article::find($candidate->published_article_id) : null;
        return view('admin.candidate', compact('candidate', 'publishedArticle'));
    }

    public function review(Request $request, NewsCandidate $candidate, ArticleApproval $approval)
    {
        $data = $request->validate(['decision'=>'required|in:approved,rejected']);
        $result = $approval->decide($candidate->id, $data['decision'], $request->user('web'));
        $message = $result->status === 'approved'
            ? 'Article approved and published. RAG indexing is queued; Expo will show it on its next refresh.'
            : ($result->status === 'rejected' ? 'Article rejected. It will not appear in Expo or RAG search.' : 'This version has been superseded. Review the latest candidate instead.');
        return redirect()->route('admin.candidate', $candidate)->with('success', $message);
    }

    public function sources(Request $request)
    {
        $filters = $request->validate(['q'=>'nullable|string|max:150']);
        $query = NewsSource::orderBy('name');
        if (!empty($filters['q'])) $query->whereRaw('LOWER(name) LIKE ?', ['%'.mb_strtolower($filters['q']).'%']);
        $sources = $query->paginate(12)->withQueryString();
        return view('admin.sources', compact('sources'));
    }

    public function sourceForm(?NewsSource $source = null)
    {
        return view('admin.source-form', ['source'=>$source ?: new NewsSource(['feed_format'=>'rss','source_type'=>'publisher','is_active'=>false])]);
    }

    public function saveSource(Request $request, SourceManager $manager, ?NewsSource $source = null)
    {
        $input = $request->only(['name','website_url','feed_url','feed_format','source_type','license_notes']);
        $input['slug'] = $source ? $source->slug : Str::limit(Str::slug((string)$request->input('name')), 130, '').'-'.Str::lower(Str::random(8));
        $input['is_active'] = $request->boolean('is_active');
        $input['fetch_full_content'] = $request->boolean('fetch_full_content');
        $saved = $manager->save($input, $request->user('web'), $source);
        return redirect()->route('admin.source.edit', $saved)->with('success', 'News source saved. Enabled sources are checked by the running scheduler every 30 minutes.');
    }

    public function toggleSource(Request $request, NewsSource $source, SourceManager $manager)
    {
        $data = $request->validate(['is_active'=>'required|boolean']);
        $manager->save(array_merge($source->toArray(), $data), $request->user('web'), $source);
        return redirect()->route('admin.sources')->with('success', $data['is_active'] ? 'Source enabled.' : 'Source disabled. Existing articles are unchanged.');
    }

    public function fetch(Request $request)
    {
        $data = $request->validate(['source_id'=>'nullable|integer|exists:news_sources,id']);
        $query = NewsSource::where('is_active', true)->whereNotNull('feed_url')->where('feed_url', '<>', '');
        if (!empty($data['source_id'])) $query->where('id', $data['source_id']);
        $ids = $query->pluck('id');
        if ($ids->isEmpty()) return back()->with('notice', 'Enable a source with a feed address before fetching news.');
        DB::transaction(function () use ($ids, $request) {
            foreach ($ids as $id) {
                app('queue')->connection(config('news.queue_connection'))->push(new FetchNewsSource($id), '', 'news');
                AdminAudit::record($request->user('web'), 'source.fetch_queued', 'source', (string)$id);
            }
        });
        return redirect()->route('admin.activity')->with('success', $ids->count().' source(s) queued. Keep the News queue terminal running, then refresh this page to see import results.');
    }

    public function deleteSource(Request $request, NewsSource $source)
    {
        DB::transaction(function () use ($source, $request) {
            $locked = NewsSource::lockForUpdate()->findOrFail($source->id);
            $locked->update(['is_active'=>false]);
            $locked->delete();
            AdminAudit::record($request->user('web'), 'source.deleted', 'source', (string)$locked->id);
        });
        return redirect()->route('admin.sources')->with('success', 'Source removed. Future collection stops. Existing articles, review items and history are kept. Add the same website again to restore the source.');
    }

    public function articles(Request $request)
    {
        $filters = $request->validate(['q'=>'nullable|string|max:150', 'status'=>'nullable|in:all,published,archived', 'index'=>'nullable|in:all,pending,failed,indexed']);
        $query = Article::with(['source','categories'])->orderByDesc('published_at')->orderByDesc('created_at');
        if (!empty($filters['status']) && $filters['status'] !== 'all') $query->where('status', $filters['status']);
        if (($filters['index'] ?? '') === 'pending') $query->published()->whereNull('rag_indexed_at')->whereNull('index_error');
        if (($filters['index'] ?? '') === 'failed') $query->whereNotNull('index_error');
        if (($filters['index'] ?? '') === 'indexed') $query->whereNotNull('rag_indexed_at');
        $this->search($query, $filters['q'] ?? '');
        $articles = $query->paginate(15)->withQueryString();
        return view('admin.articles', compact('articles'));
    }

    public function articleForm(Article $article)
    {
        $article->load(['source','categories']);
        $categories = Category::where('is_active', true)->orderBy('sort_order')->get();
        $featured = DB::table('featured_articles')->where('article_id', $article->id)->first();
        return view('admin.article-form', compact('article','categories','featured'));
    }

    public function saveArticle(Request $request, Article $article, FeedParser $parser)
    {
        $data = $request->validate([
            'title'=>'required|string|max:500', 'summary'=>'nullable|string|max:10000',
            'content'=>'nullable|string|max:500000', 'author'=>'nullable|string|max:255',
            'published_at'=>'nullable|date|before_or_equal:now', 'status'=>'required|in:published,archived',
            'content_status'=>'nullable|in:current,historical',
            'category_ids'=>'required|array|min:1', 'category_ids.*'=>'integer|exists:categories,id',
            'section'=>'nullable|in:trending,editor_pick', 'rank'=>'nullable|required_with:section|integer|min:1|max:100',
        ]);
        if (trim((string)($data['summary'] ?? '')) === '' && trim((string)($data['content'] ?? '')) === '') {
            return back()->withErrors(['content'=>'Provide a summary or full article text.'])->withInput();
        }
        DB::transaction(function () use ($article, $data, $parser, $request) {
            $locked = Article::lockForUpdate()->findOrFail($article->id);
            abort_if($data['status'] === 'published' && !$locked->approved_at, 409, 'Approve this article in the review queue first.');
            $normalized = $parser->normalize($data + ['url'=>$locked->canonical_url,'image_url'=>$locked->image_url]);
            $locked->fill([
                'title'=>$normalized['title'], 'summary'=>$normalized['summary'], 'content'=>$normalized['content'],
                'author'=>$normalized['author'], 'published_at'=>$normalized['source_published_at'],
                'content_hash'=>$normalized['content_hash'], 'status'=>$data['status'], 'rag_indexed_at'=>null, 'index_error'=>null,
                'content_status'=>$data['content_status'] ?? $locked->content_status,
                // The simplified editor only offers current/historical. Keep legacy
                // metadata when classification is omitted; clear it when changed.
                'superseded_by_article_id'=>isset($data['content_status']) ? null : $locked->superseded_by_article_id,
            ])->save();
            $pivot = [];
            foreach (array_values(array_unique($data['category_ids'])) as $i=>$id) $pivot[$id] = ['is_primary'=>$i === 0, 'created_at'=>now()];
            $locked->categories()->sync($pivot);
            DB::table('featured_articles')->where('article_id', $locked->id)->delete();
            if (!empty($data['section'])) DB::table('featured_articles')->insert([
                'article_id'=>$locked->id, 'section'=>$data['section'], 'rank'=>$data['rank'],
                'starts_at'=>now(), 'created_at'=>now(), 'updated_at'=>now(),
            ]);
            NewsTask::enqueue('index', $locked->id);
            AdminAudit::record($request->user('web'), 'article.updated', 'article', $locked->id, ['status'=>$data['status']]);
        });
        return back()->with('success', 'Article saved. Search-index synchronization is queued. Archived content is removed from RAG when the queue completes.');
    }

    public function retryIndex(Request $request, Article $article)
    {
        DB::transaction(function () use ($article, $request) {
            $locked = Article::lockForUpdate()->findOrFail($article->id);
            $locked->update(['rag_indexed_at'=>null, 'index_error'=>null]);
            NewsTask::enqueue('index', $locked->id);
            AdminAudit::record($request->user('web'), 'article.index_queued', 'article', $locked->id);
        });
        return back()->with('success', 'RAG synchronization queued. Keep FastAPI and the News queue running.');
    }

    public function deleteArticle(Request $request, Article $article)
    {
        DB::transaction(function () use ($article, $request) {
            $locked = Article::lockForUpdate()->findOrFail($article->id);
            $locked->update(['status'=>'archived', 'rag_indexed_at'=>null, 'index_error'=>null]);
            $locked->delete();
            DB::table('featured_articles')->where('article_id', $locked->id)->delete();
            // Retain the row so an offline FastAPI service can retry vector removal.
            NewsTask::enqueue('index', $locked->id);
            AdminAudit::record($request->user('web'), 'article.deleted', 'article', $locked->id);
        });
        return redirect()->route('admin.articles')->with('success', 'Article removed from the news API. Refresh Expo to see the change. Removal from AI search is queued; keep FastAPI and the News queue running. A recoverable database copy is kept.');
    }

    public function activity()
    {
        $runs = DB::table('ingestion_runs')->join('news_sources', 'news_sources.id', '=', 'ingestion_runs.source_id')
            ->select('ingestion_runs.*','news_sources.name as source_name')->orderByDesc('ingestion_runs.created_at')->paginate(15, ['*'], 'imports')->withQueryString();
        $actions = DB::table('admin_activity_logs')->leftJoin('users', 'users.id', '=', 'admin_activity_logs.user_id')
            ->select('admin_activity_logs.*','users.name as actor')->orderByDesc('admin_activity_logs.id')->paginate(15, ['*'], 'actions')->withQueryString();
        $queued = DB::table('jobs')->where('queue', 'news')->count();
        $failed = DB::table('failed_jobs')->where('queue', 'news')->count();
        return view('admin.activity', compact('runs','actions','queued','failed'));
    }

    private function search($query, string $text): void
    {
        if ($text !== '') $query->where(function ($q) use ($text) {
            $needle = '%'.mb_strtolower($text).'%';
            $q->whereRaw('LOWER(title) LIKE ?', [$needle])->orWhereRaw('LOWER(summary) LIKE ?', [$needle]);
        });
    }
}

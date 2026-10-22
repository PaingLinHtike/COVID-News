<?php
namespace App\Services\News;
use App\Models\{Article, Category, NewsCandidate, NewsSource, TelegramAdmin, User};
use App\Jobs\NewsTask;
use App\Services\AppNotificationService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ArticleApproval
{
    /** @param TelegramAdmin|User $admin */
    public function decide(string $id, string $decision, $admin, ?int $updateId = null): NewsCandidate
    {
        abort_unless(($admin instanceof TelegramAdmin && $admin->is_active) || ($admin instanceof User && $admin->isAdmin()), 403);
        abort_unless(in_array($decision, ['approved','rejected'], true), 422);
        return DB::transaction(function () use ($id, $decision, $admin, $updateId) {
            $sourceId = NewsCandidate::findOrFail($id)->source_id;
            // Removing a collection source does not erase already collected review items.
            NewsSource::withTrashed()->lockForUpdate()->findOrFail($sourceId);
            $candidate = NewsCandidate::lockForUpdate()->findOrFail($id);
            if ($candidate->status !== 'pending') return $candidate;
            if ($decision === 'approved') {
                abort_if($candidate->source_published_at && $candidate->source_published_at->isFuture(), 422, 'Future-dated articles cannot be published. Verify the source date first.');
                $article = Article::withTrashed()->where('url_hash', $candidate->url_hash)->lockForUpdate()->first();
                if ($article && $article->deleted_at) abort(409, 'Restore the deleted article before approving a revision.');
                $article = $article ?: new Article(['id'=>(string)Str::uuid()]);
                $article->fill([
                    'source_id'=>$candidate->source_id, 'title'=>$candidate->title,
                    'slug'=>$article->slug ?: Str::limit(Str::slug($candidate->title), 150, '').'-'.$article->id,
                    'summary'=>$candidate->summary,'content'=>$candidate->content,'canonical_url'=>$candidate->canonical_url,
                    'url_hash'=>$candidate->url_hash,'author'=>$candidate->author,'image_url'=>$candidate->image_url,
                    'published_at'=>$candidate->source_published_at,'fetched_at'=>$candidate->fetched_at,
                    'content_hash'=>$candidate->content_hash,'status'=>'published','approved_at'=>now(),
                    'rag_indexed_at'=>null,'index_error'=>null,
                ])->save();
                // Deterministic initial categorization, editable through the admin API.
                $text = mb_strtolower($article->title.' '.$article->summary);
                $rules = ['vaccines'=>'vaccin|booster','variants'=>'variant|sublineage','treatments'=>'treatment|antiviral','research'=>'research|study|trial','long-covid'=>'long covid|long-covid','prevention'=>'mask|ventilat|prevent'];
                $slugs = [];
                foreach ($rules as $slug=>$pattern) if (preg_match('/'.$pattern.'/', $text)) $slugs[]=$slug;
                $ids = Category::where('is_active',true)->whereIn('slug',$slugs ?: ['public-health'])->pluck('id');
                $pivot=[];
                foreach ($ids as $i=>$categoryId) $pivot[$categoryId]=['is_primary'=>$i===0,'created_at'=>now()];
                $article->categories()->sync($pivot);
                $candidate->published_article_id=$article->id;
                app(AppNotificationService::class)->articlePublished($article);
                // Insert into the database queue inside this transaction: workers only see it after commit.
                NewsTask::enqueue('index', $article->id);
            }
            $candidate->status=$decision; $candidate->save();
            if ($admin instanceof TelegramAdmin) {
                DB::table('article_reviews')->insert(['candidate_id'=>$candidate->id,'telegram_admin_id'=>$admin->id,'decision'=>$decision,'telegram_update_id'=>$updateId,'reviewed_at'=>now()]);
            } else {
                AdminAudit::record($admin, 'candidate.'.$decision, 'candidate', $candidate->id, ['title'=>$candidate->title]);
            }
            NewsTask::enqueue('preview', $candidate->id);
            return $candidate;
        });
    }
}

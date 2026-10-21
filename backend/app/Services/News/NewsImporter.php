<?php
namespace App\Services\News;
use App\Models\NewsSource;
use App\Models\NewsCandidate;
use App\Jobs\NewsTask;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class NewsImporter
{
    public function run(NewsSource $source, ?ArticleContentExtractor $extractor = null): array
    {
        $id = (string)Str::uuid();
        $counts = ['items_seen'=>0,'items_created'=>0,'items_skipped'=>0,'items_failed'=>0];
        DB::table('ingestion_runs')->insert(['id'=>$id,'source_id'=>$source->id,'status'=>'running','started_at'=>now(),'created_at'=>now(),'updated_at'=>now()]);
        $error = null;
        try {
            $parser = app(FeedParser::class);
            $items = $parser->parse(app(SafeFeedClient::class)->get($source->feed_url), $source->feed_format);
            foreach ($items as $item) {
                $counts['items_seen']++;
                try {
                    if (!is_array($item)) throw new \RuntimeException('Invalid feed item.');
                    $data = $parser->normalize($item);
                    $text = mb_strtolower($data['title'].' '.$data['summary'].' '.$data['content']);
                    if (!collect(config('news.keywords'))->contains(fn ($word) => str_contains($text, $word))) { $counts['items_skipped']++; continue; }
                    $contentFetchedAt = null;
                    $contentFetchError = null;
                    if ($source->fetch_full_content) {
                        try {
                            $fullContent = ($extractor ?: app(ArticleContentExtractor::class))->extract($source, $data['canonical_url']);
                            if (mb_strlen($fullContent) > mb_strlen((string) $data['content'])) {
                                $item['content'] = $fullContent;
                                $data = $parser->normalize($item);
                            }
                            $contentFetchedAt = now();
                        } catch (\Throwable $e) {
                            // A page extraction failure must not discard an otherwise valid feed candidate.
                            $contentFetchError = mb_substr($e->getMessage(), 0, 1000);
                        }
                    }
                    $created = DB::transaction(function () use ($source, $data, $id, $contentFetchedAt, $contentFetchError) {
                        $locked = NewsSource::lockForUpdate()->find($source->id);
                        if (!$locked || !$locked->is_active || $locked->feed_url !== $source->feed_url || $locked->feed_format !== $source->feed_format) return false;
                        // Serialize URL revisions across sources too; unique DB key is the final race guard.
                        if (NewsCandidate::where('url_hash',$data['url_hash'])->where('content_hash',$data['content_hash'])->exists()) return false;
                        NewsCandidate::where('url_hash',$data['url_hash'])->where('status','pending')->update(['status'=>'superseded','updated_at'=>now()]);
                        $candidate = NewsCandidate::create($data + ['id'=>(string)Str::uuid(),'source_id'=>$source->id,'ingestion_run_id'=>$id,
                            'fetched_at'=>now(),'content_fetched_at'=>$contentFetchedAt,'content_fetch_error'=>$contentFetchError,'status'=>'pending']);
                        NewsTask::enqueue('preview', $candidate->id);
                        return true;
                    });
                    $counts[$created ? 'items_created' : 'items_skipped']++;
                } catch (\Throwable $e) { $counts['items_failed']++; }
            }
        } catch (\Throwable $e) {
            $error = 'Feed could not be fetched or parsed. Check its URL, format, DNS, TLS, and PHP curl/XML extensions.';
        }
        $source->update(['last_fetched_at'=>now()]);
        DB::table('ingestion_runs')->where('id',$id)->update($counts + ['status'=>$error ? 'failed' : ($counts['items_failed'] ? 'partial' : 'completed'),'error_summary'=>$error,'completed_at'=>now(),'updated_at'=>now()]);
        return $counts + ['error'=>$error];
    }
}

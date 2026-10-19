<?php

namespace App\Jobs;

use App\Models\KnowledgeEntry;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class KnowledgeIndexTask implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public $tries = 4;
    public $timeout = 180;
    public $backoff = [30, 120, 600];
    public $entryId;

    public function __construct(string $entryId)
    {
        $this->entryId = $entryId;
    }

    public static function enqueue(string $entryId): void
    {
        app('queue')->connection(config('news.queue_connection'))->push(new self($entryId), '', 'news');
    }

    public function handle(): void
    {
        DB::transaction(function () {
            $entry = KnowledgeEntry::with(['sourceDocument.source', 'reviews'])
                ->lockForUpdate()->find($this->entryId);
            if (!$entry) return;

            $secret = (string) config('services.rag.ingest_token');
            if (!$secret) throw new \RuntimeException('RAG_INGEST_TOKEN is not configured.');
            $client = Http::withHeaders(['X-RAG-Token' => $secret])->timeout(150);
            $url = rtrim(config('services.rag.url'), '/').'/api/knowledge/'.$entry->id;
            $eligible = $entry->review_status === 'approved'
                && (!$entry->valid_until || $entry->valid_until->isFuture());
            $document = $entry->sourceDocument;
            $latestReview = $entry->reviews->sortByDesc('reviewed_at')->first();
            $response = $eligible
                ? $client->put($url, [
                    'question' => $entry->original_question,
                    'answer' => $entry->answer,
                    'source_id' => $document->source_id,
                    'source_document_id' => $document->id,
                    'source_title' => $document->title ?: $document->source->name,
                    'source_url' => $document->url,
                    'published_at' => $document->published_at ? $document->published_at->toIso8601String() : null,
                    'reviewed_at' => $latestReview && $latestReview->reviewed_at ? $latestReview->reviewed_at->toIso8601String() : null,
                    'valid_until' => $entry->valid_until ? $entry->valid_until->toIso8601String() : null,
                    'historical' => (bool) $entry->historical,
                    'content_hash' => $entry->row_hash,
                ])
                : $client->delete($url);
            if (!$response->successful() || $response->json('status') !== 'ok') {
                throw new \RuntimeException('RAG knowledge indexing failed. Check the internal service and retry.');
            }
            $entry->update([
                'rag_indexed_at' => $eligible ? now() : null,
                'index_error' => null,
            ]);
        });
    }

    public function failed(\Throwable $error): void
    {
        KnowledgeEntry::where('id', $this->entryId)->update([
            'index_error' => 'Indexing failed; run knowledge:retry-index after fixing the service.',
        ]);
    }
}

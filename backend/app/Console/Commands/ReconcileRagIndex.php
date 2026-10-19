<?php

namespace App\Console\Commands;

use App\Jobs\KnowledgeIndexTask;
use App\Jobs\NewsTask;
use App\Models\Article;
use App\Models\KnowledgeEntry;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Http;

class ReconcileRagIndex extends Command
{
    protected $signature = 'rag:reconcile
        {--all : Reindex every eligible canonical record and remove known ineligible records}
        {--prune : Remove indexed records that no longer have an eligible PostgreSQL record}
        {--dry-run : Report work without queueing or deleting anything}';
    protected $description = 'Reconcile canonical PostgreSQL records with the internal Chroma index';

    public function handle()
    {
        $articleIds = Article::withTrashed()
            ->where(function ($query) {
                $query->whereNull('rag_indexed_at')->orWhereNotNull('index_error')
                    ->orWhereColumn('rag_indexed_at', '<', 'updated_at');
            })->pluck('id');
        $knowledgeIds = KnowledgeEntry::query()
            ->where(function ($query) {
                $query->whereNotNull('index_error')
                    ->orWhere(function ($eligible) {
                        $eligible->where('review_status', 'approved')
                            ->where(function ($valid) {
                                $valid->whereNull('valid_until')->orWhere('valid_until', '>', now());
                            })
                            ->where(function ($stale) {
                                $stale->whereNull('rag_indexed_at')->orWhereColumn('rag_indexed_at', '<', 'updated_at');
                            });
                    })
                    ->orWhere(function ($ineligible) {
                        $ineligible->whereNotNull('rag_indexed_at')
                            ->where(function ($status) {
                                $status->where('review_status', '!=', 'approved')
                                    ->orWhere('valid_until', '<=', now());
                            });
                    });
            })->pluck('id');

        if ($this->option('all')) {
            $articleIds = Article::withTrashed()->pluck('id');
            $knowledgeIds = KnowledgeEntry::query()
                ->where(function ($query) {
                    $query->where(function ($eligible) {
                        $eligible->where('review_status', 'approved')
                            ->where(function ($valid) {
                                $valid->whereNull('valid_until')->orWhere('valid_until', '>', now());
                            });
                    })->orWhereNotNull('rag_indexed_at');
                })->pluck('id');
        }

        $this->line('Articles requiring synchronization: '.$articleIds->count());
        $this->line('Knowledge entries requiring synchronization: '.$knowledgeIds->count());
        if (!$this->option('dry-run')) {
            foreach ($articleIds as $id) NewsTask::enqueue('index', $id);
            foreach ($knowledgeIds as $id) KnowledgeIndexTask::enqueue($id);
        }

        $pruned = 0;
        if ($this->option('prune')) {
            $pruned = $this->pruneOrphans((bool) $this->option('dry-run'));
            $this->line(($this->option('dry-run') ? 'Orphans found: ' : 'Orphans removed: ').$pruned);
        }
        if ($this->option('dry-run')) $this->warn('Dry run only: no jobs were queued and no vectors were deleted.');
        else $this->info('RAG reconciliation work was queued successfully.');
        return 0;
    }

    private function pruneOrphans(bool $dryRun): int
    {
        $secret = (string) config('services.rag.ingest_token');
        if (!$secret) throw new \RuntimeException('RAG_INGEST_TOKEN is not configured.');
        $base = rtrim(config('services.rag.url'), '/');
        $client = Http::withHeaders(['X-RAG-Token' => $secret])->timeout(150);
        $response = $client->get($base.'/api/index/records');
        $response->throw();
        $records = $response->json('records');
        if (!is_array($records)) throw new \RuntimeException('The RAG index returned an invalid inventory.');

        $count = 0;
        foreach ($records as $record) {
            if (!is_array($record) || empty($record['record_id']) || empty($record['record_type'])) continue;
            $id = (string) $record['record_id'];
            if ($record['record_type'] === 'article') {
                $model = Article::published()->where('id', $id)->first();
                $eligible = $model && !$model->deleted_at;
                $path = '/api/articles/'.rawurlencode($id);
            } elseif ($record['record_type'] === 'knowledge_entry') {
                $model = KnowledgeEntry::retrievable()->where('id', $id)->first();
                $eligible = (bool) $model;
                $path = '/api/knowledge/'.rawurlencode($id);
            } else continue;
            if ($eligible) continue;
            $count++;
            if (!$dryRun) {
                $delete = $client->delete($base.$path);
                if (!$delete->successful() || $delete->json('status') !== 'ok') {
                    throw new \RuntimeException('An orphan vector could not be removed: '.$record['record_type'].' '.$id);
                }
            }
        }
        return $count;
    }
}

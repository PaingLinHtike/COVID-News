<?php

namespace App\Console\Commands;

use App\Jobs\KnowledgeIndexTask;
use App\Models\KnowledgeEntry;
use Illuminate\Console\Command;

class RetryKnowledgeIndex extends Command
{
    protected $signature = 'knowledge:retry-index {--all : Reconcile every knowledge entry, including removal-ineligible records}';
    protected $description = 'Retry stale or failed historical knowledge vector synchronization';

    public function handle()
    {
        $query = KnowledgeEntry::query()->where(function ($builder) {
            $builder->whereNotNull('index_error')
                ->orWhere(function ($eligible) {
                    $eligible->where('review_status', 'approved')
                        ->where(function ($fresh) {
                            $fresh->whereNull('valid_until')->orWhere('valid_until', '>', now());
                        })
                        ->where(function ($stale) {
                            $stale->whereNull('rag_indexed_at')->orWhereColumn('rag_indexed_at', '<', 'updated_at');
                        });
                });
        });
        if ($this->option('all')) {
            $query = KnowledgeEntry::query();
        }
        $count = 0;
        $query->select('id')->orderBy('id')->chunk(100, function ($entries) use (&$count) {
            foreach ($entries as $entry) { KnowledgeIndexTask::enqueue($entry->id); $count++; }
        });
        $this->info("Queued {$count} knowledge records for RAG synchronization.");
        return 0;
    }
}

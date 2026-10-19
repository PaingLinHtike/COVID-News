<?php

namespace App\Console\Commands;

use App\Models\KnowledgeEntry;
use App\Models\User;
use App\Services\Knowledge\KnowledgeReviewService;
use Illuminate\Console\Command;

class ReviewKnowledge extends Command
{
    protected $signature = 'knowledge:review
        {decision : approved, rejected, or expired}
        {--entry=* : One or more knowledge entry UUIDs}
        {--import= : Review every currently unreviewed entry in one dataset import}
        {--all : Review every currently unreviewed entry}
        {--notes= : Review reason or evidence}
        {--user= : Optional reviewer email}
        {--force : Skip the bulk confirmation}';
    protected $description = 'Record knowledge review decisions and synchronize RAG eligibility';

    public function handle(KnowledgeReviewService $reviews)
    {
        $decision = strtolower(trim($this->argument('decision')));
        if (!in_array($decision, ['approved', 'rejected', 'expired'], true)) {
            $this->error('Decision must be approved, rejected, or expired.');
            return 1;
        }
        $user = null;
        if ($this->option('user')) {
            $user = User::where('email', strtolower(trim($this->option('user'))))->first();
            if (!$user) { $this->error('The reviewer email was not found.'); return 1; }
        }

        $entries = array_values(array_filter($this->option('entry')));
        $importId = trim((string) $this->option('import'));
        if (!$entries && !$importId && !$this->option('all')) {
            $this->error('Choose --entry, --import, or --all.');
            return 1;
        }
        $query = KnowledgeEntry::query()->where('review_status', '!=', $decision);
        if ($entries) $query->whereIn('id', $entries);
        elseif ($importId) $query->whereHas('sourceDocument', function ($builder) use ($importId) {
            $builder->where('dataset_import_id', $importId);
        });

        $count = $query->count();
        if (!$count) { $this->info('No matching entries need this decision.'); return 0; }
        if ($count > 1 && !$this->option('force') && !$this->confirm("Apply '{$decision}' to {$count} knowledge entries?")) {
            $this->warn('No records were changed.');
            return 0;
        }

        $changed = 0;
        $ids = $query->orderBy('id')->pluck('id');
        foreach ($ids->chunk(100) as $batch) {
            foreach ($batch as $entryId) {
                $reviews->decide($entryId, $decision, $user, $this->option('notes'));
                $changed++;
            }
        }
        $this->info("Recorded {$changed} '{$decision}' review decisions.");
        if ($decision === 'approved') $this->line('Approved entries were queued for RAG indexing.');
        return 0;
    }
}

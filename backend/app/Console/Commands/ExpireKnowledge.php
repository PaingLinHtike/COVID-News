<?php

namespace App\Console\Commands;

use App\Models\KnowledgeEntry;
use App\Services\Knowledge\KnowledgeReviewService;
use Illuminate\Console\Command;

class ExpireKnowledge extends Command
{
    protected $signature = 'knowledge:expire';
    protected $description = 'Expire approved knowledge that has passed its validity date and remove it from RAG';

    public function handle(KnowledgeReviewService $reviews)
    {
        $ids = KnowledgeEntry::where('review_status', 'approved')
            ->whereNotNull('valid_until')->where('valid_until', '<=', now())->pluck('id');
        foreach ($ids as $id) {
            $reviews->decide($id, 'expired', null, 'Automatically expired after valid_until.');
        }
        $this->info('Expired '.$ids->count().' knowledge entries.');
        return 0;
    }
}

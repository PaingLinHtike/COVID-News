<?php

namespace App\Services\Knowledge;

use App\Jobs\KnowledgeIndexTask;
use App\Models\KnowledgeEntry;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class KnowledgeReviewService
{
    public function decide(string $id, string $decision, ?User $reviewer = null, ?string $notes = null): KnowledgeEntry
    {
        abort_unless(in_array($decision, ['approved', 'rejected', 'expired'], true), 422);

        return DB::transaction(function () use ($id, $decision, $reviewer, $notes) {
            $entry = KnowledgeEntry::lockForUpdate()->findOrFail($id);
            if ($entry->review_status === $decision) return $entry;
            $wasIndexed = $entry->rag_indexed_at !== null;
            $entry->update([
                'review_status' => $decision,
                // Keep the timestamp until a removal succeeds so reconciliation can detect it.
                'rag_indexed_at' => $decision === 'approved' ? null : $entry->rag_indexed_at,
                'index_error' => null,
            ]);
            DB::table('knowledge_reviews')->insert([
                'id' => (string) Str::uuid(),
                'knowledge_entry_id' => $entry->id,
                'reviewer_id' => $reviewer ? $reviewer->id : null,
                'decision' => $decision,
                'notes' => $notes,
                'reviewed_at' => now(),
                'created_at' => now(),
            ]);
            $statuses = KnowledgeEntry::where('source_document_id', $entry->source_document_id)
                ->distinct()->pluck('review_status');
            $entry->sourceDocument()->update([
                'review_status' => $statuses->count() === 1 ? $statuses->first() : 'unreviewed',
            ]);
            if ($decision === 'approved' || $wasIndexed) {
                KnowledgeIndexTask::enqueue($entry->id);
            }
            return $entry->fresh();
        });
    }
}

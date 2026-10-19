<?php

namespace Tests\Feature;

use App\Models\KnowledgeEntry;
use App\Models\User;
use App\Services\Knowledge\KnowledgeCsvImporter;
use App\Services\Knowledge\KnowledgeReviewService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class KnowledgePipelineTest extends TestCase
{
    use RefreshDatabase;

    private $csvPath;

    protected function setUp(): void
    {
        parent::setUp();
        $this->csvPath = tempnam(sys_get_temp_dir(), 'covid-knowledge-').'.csv';
        file_put_contents($this->csvPath,
            "source,url,question,answer\n".
            "Example Agency,https://example.org/faq,What are symptoms?,Historical symptoms answer.\n".
            "Example Agency,https://example.org/faq,How is it tested?,Historical testing answer.\n".
            "Second Agency,https://second.example.net/covid,What are symptoms?,A different historical answer.\n"
        );
    }

    protected function tearDown(): void
    {
        if ($this->csvPath && file_exists($this->csvPath)) unlink($this->csvPath);
        parent::tearDown();
    }

    public function test_csv_import_is_traceable_repeatable_and_excluded_from_rag_by_default(): void
    {
        $user = User::factory()->create();
        $import = app(KnowledgeCsvImporter::class)->import($this->csvPath, 'Historical fixture', 'v1', $user);

        $this->assertEquals('completed', $import->status);
        $this->assertEquals(3, $import->row_count);
        $this->assertDatabaseCount('dataset_imports', 1);
        $this->assertDatabaseCount('source_documents', 2);
        $this->assertDatabaseCount('knowledge_entries', 3);
        $this->assertDatabaseCount('news_sources', 2);
        $this->assertDatabaseMissing('knowledge_entries', ['review_status' => 'approved']);
        $this->assertEquals(0, KnowledgeEntry::retrievable()->count());

        $this->expectException(ValidationException::class);
        app(KnowledgeCsvImporter::class)->import($this->csvPath, 'Duplicate fixture', 'v2', $user);
    }

    public function test_review_is_audited_and_queues_index_or_removal(): void
    {
        $user = User::factory()->create();
        app(KnowledgeCsvImporter::class)->import($this->csvPath, 'Historical fixture', 'v1', $user);
        $entry = KnowledgeEntry::first();

        app(KnowledgeReviewService::class)->decide($entry->id, 'approved', $user, 'Reviewed fixture');
        $this->assertEquals('approved', $entry->fresh()->review_status);
        $this->assertDatabaseHas('knowledge_reviews', ['knowledge_entry_id' => $entry->id, 'decision' => 'approved']);
        $this->assertDatabaseCount('jobs', 1);

        $entry->update(['rag_indexed_at' => now()]);
        app(KnowledgeReviewService::class)->decide($entry->id, 'expired', $user, 'No longer current enough');
        $this->assertEquals('expired', $entry->fresh()->review_status);
        $this->assertNotNull($entry->fresh()->rag_indexed_at);
        $this->assertDatabaseHas('knowledge_reviews', ['knowledge_entry_id' => $entry->id, 'decision' => 'expired']);
        $this->assertDatabaseCount('jobs', 2);
    }

    public function test_invalid_headers_and_insecure_urls_are_rejected_without_partial_records(): void
    {
        file_put_contents($this->csvPath, "source,url,question\nExample,https://example.org,Question\n");
        try {
            app(KnowledgeCsvImporter::class)->import($this->csvPath, 'Bad fixture', 'v1');
            $this->fail('Invalid headers should fail.');
        } catch (ValidationException $error) {
            $this->assertDatabaseCount('dataset_imports', 0);
        }

        file_put_contents($this->csvPath, "source,url,question,answer\nExample,http://localhost/private,Question,Answer\n");
        try {
            app(KnowledgeCsvImporter::class)->import($this->csvPath, 'Bad URL fixture', 'v1');
            $this->fail('Private HTTP URLs should fail.');
        } catch (ValidationException $error) {
            $this->assertDatabaseCount('dataset_imports', 0);
        }
    }
}

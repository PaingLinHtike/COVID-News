<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class CreateKnowledgeTables extends Migration
{
    public function up()
    {
        Schema::create('dataset_imports', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name', 255);
            $table->string('version', 50);
            $table->string('original_filename', 255);
            $table->char('file_checksum', 64)->unique();
            $table->integer('row_count')->default(0);
            $table->string('status', 20)->default('pending');
            $table->foreignId('imported_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('started_at')->nullable();
            $table->timestampTz('completed_at')->nullable();
            $table->text('error_summary')->nullable();
            $table->timestampsTz();
        });

        Schema::create('source_documents', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('dataset_import_id')->constrained('dataset_imports')->cascadeOnDelete();
            $table->foreignId('source_id')->constrained('news_sources');
            $table->text('url');
            $table->char('url_hash', 64);
            $table->string('title', 500)->nullable();
            $table->timestampTz('published_at')->nullable();
            $table->timestampTz('retrieved_at')->nullable();
            $table->char('document_checksum', 64);
            $table->string('review_status', 20)->default('unreviewed');
            $table->timestampsTz();
            $table->unique(['dataset_import_id', 'url_hash']);
            $table->index(['source_id', 'review_status']);
        });

        Schema::create('knowledge_entries', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('source_document_id')->constrained('source_documents')->cascadeOnDelete();
            $table->integer('source_row_number');
            $table->text('original_question');
            $table->text('normalized_question');
            $table->text('answer');
            $table->string('language', 10)->default('en');
            $table->boolean('historical')->default(true);
            $table->string('review_status', 20)->default('unreviewed');
            $table->timestampTz('valid_from')->nullable();
            $table->timestampTz('valid_until')->nullable();
            $table->char('row_hash', 64)->unique();
            $table->timestampTz('rag_indexed_at')->nullable();
            $table->text('index_error')->nullable();
            $table->timestampsTz();
            $table->index(['review_status', 'rag_indexed_at']);
            $table->index('source_document_id');
        });

        Schema::create('knowledge_reviews', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('knowledge_entry_id')->constrained('knowledge_entries')->cascadeOnDelete();
            $table->foreignId('reviewer_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('decision', 20);
            $table->text('notes')->nullable();
            $table->timestampTz('reviewed_at');
            $table->timestampTz('created_at');
            $table->index(['knowledge_entry_id', 'reviewed_at']);
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement("ALTER TABLE dataset_imports ADD CONSTRAINT dataset_import_status CHECK (status IN ('pending','processing','completed','failed'))");
            DB::statement("ALTER TABLE source_documents ADD CONSTRAINT source_document_review_status CHECK (review_status IN ('unreviewed','approved','rejected','expired'))");
            DB::statement("ALTER TABLE knowledge_entries ADD CONSTRAINT knowledge_entry_review_status CHECK (review_status IN ('unreviewed','approved','rejected','expired'))");
            DB::statement("ALTER TABLE knowledge_reviews ADD CONSTRAINT knowledge_review_decision CHECK (decision IN ('approved','rejected','expired'))");
            DB::statement("CREATE INDEX knowledge_question_search_idx ON knowledge_entries USING GIN (to_tsvector('simple', coalesce(normalized_question, '') || ' ' || coalesce(answer, '')))");
        }
    }

    public function down()
    {
        Schema::dropIfExists('knowledge_reviews');
        Schema::dropIfExists('knowledge_entries');
        Schema::dropIfExists('source_documents');
        Schema::dropIfExists('dataset_imports');
    }
}

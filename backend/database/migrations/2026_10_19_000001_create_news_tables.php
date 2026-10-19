<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class CreateNewsTables extends Migration
{
    public function up()
    {
        Schema::create('news_sources', function (Blueprint $t) {
            $t->id();
            $t->string('name', 150);
            $t->string('slug', 160)->unique();
            $t->string('domain')->unique();
            $t->text('website_url');
            $t->text('feed_url')->nullable();
            $t->string('feed_format', 20)->default('rss');
            $t->string('source_type', 30)->default('publisher');
            $t->text('license_notes')->nullable();
            $t->boolean('is_active')->default(false);
            $t->timestampTz('last_fetched_at')->nullable();
            $t->timestampsTz();
        });
        Schema::create('categories', function (Blueprint $t) {
            $t->id(); $t->string('name', 100); $t->string('slug', 110)->unique();
            $t->text('description')->nullable(); $t->string('icon_key', 50)->nullable();
            $t->smallInteger('sort_order')->default(0); $t->boolean('is_active')->default(true);
            $t->timestampsTz();
        });
        Schema::create('telegram_admins', function (Blueprint $t) {
            $t->id(); $t->bigInteger('telegram_user_id')->unique();
            $t->foreignId('laravel_user_id')->nullable()->constrained('users')->nullOnDelete();
            $t->string('display_name', 150)->nullable(); $t->boolean('is_active')->default(true);
            $t->timestampsTz();
        });
        Schema::create('ingestion_runs', function (Blueprint $t) {
            $t->uuid('id')->primary(); $t->foreignId('source_id')->constrained('news_sources');
            $t->string('status', 20); $t->timestampTz('started_at'); $t->timestampTz('completed_at')->nullable();
            foreach (['items_seen', 'items_created', 'items_skipped', 'items_failed'] as $c) $t->integer($c)->default(0);
            $t->text('error_summary')->nullable(); $t->timestampsTz();
        });
        Schema::create('articles', function (Blueprint $t) {
            $t->uuid('id')->primary(); $t->foreignId('source_id')->constrained('news_sources');
            $t->string('slug', 220)->unique(); $t->string('title', 500); $t->text('summary')->nullable();
            $t->text('content')->nullable(); $t->text('canonical_url'); $t->char('url_hash', 64)->unique();
            $t->string('author')->nullable(); $t->text('image_url')->nullable();
            $t->timestampTz('published_at')->nullable(); $t->timestampTz('source_updated_at')->nullable();
            $t->timestampTz('fetched_at'); $t->timestampTz('approved_at')->nullable();
            $t->string('language', 10)->default('en'); $t->string('region', 100)->nullable();
            $t->string('status', 20)->default('draft'); $t->char('content_hash', 64);
            $t->timestampTz('rag_indexed_at')->nullable(); $t->text('index_error')->nullable();
            $t->timestampsTz(); $t->softDeletesTz(); $t->index(['status', 'published_at']);
        });
        Schema::create('article_category', function (Blueprint $t) {
            $t->foreignUuid('article_id')->constrained('articles')->cascadeOnDelete();
            $t->foreignId('category_id')->constrained('categories')->cascadeOnDelete();
            $t->boolean('is_primary')->default(false); $t->timestampTz('created_at');
            $t->primary(['article_id', 'category_id']); $t->index('category_id');
        });
        Schema::create('featured_articles', function (Blueprint $t) {
            $t->id(); $t->foreignUuid('article_id')->constrained('articles')->cascadeOnDelete();
            $t->string('section', 30); $t->smallInteger('rank'); $t->timestampTz('starts_at');
            $t->timestampTz('ends_at')->nullable(); $t->timestampsTz();
            $t->unique(['section', 'article_id']); $t->index(['section', 'rank']);
        });
        Schema::create('news_candidates', function (Blueprint $t) {
            $t->uuid('id')->primary(); $t->foreignId('source_id')->constrained('news_sources');
            $t->foreignUuid('ingestion_run_id')->nullable()->constrained('ingestion_runs');
            $t->text('canonical_url'); $t->char('url_hash', 64); $t->char('content_hash', 64);
            $t->string('title', 500); $t->text('summary')->nullable(); $t->text('content')->nullable();
            $t->string('author')->nullable(); $t->text('image_url')->nullable();
            $t->timestampTz('source_published_at')->nullable(); $t->timestampTz('fetched_at');
            $t->string('status', 20)->default('pending');
            $t->foreignUuid('published_article_id')->nullable()->constrained('articles');
            $t->bigInteger('telegram_chat_id')->nullable(); $t->bigInteger('telegram_message_id')->nullable();
            $t->text('delivery_error')->nullable(); $t->timestampsTz();
            $t->unique(['url_hash', 'content_hash']); $t->index(['status', 'created_at']);
        });
        Schema::create('article_reviews', function (Blueprint $t) {
            $t->id(); $t->foreignUuid('candidate_id')->unique()->constrained('news_candidates');
            $t->foreignId('telegram_admin_id')->constrained('telegram_admins');
            $t->string('decision', 20); $t->text('notes')->nullable();
            $t->bigInteger('telegram_update_id')->nullable()->unique(); $t->timestampTz('reviewed_at');
        });
        Schema::create('telegram_updates', function (Blueprint $t) {
            $t->bigInteger('update_id')->primary(); $t->timestampTz('created_at');
        });
        Schema::create('news_source_changes', function (Blueprint $t) {
            $t->id(); $t->foreignId('source_id')->constrained('news_sources');
            $t->foreignId('admin_id')->constrained('telegram_admins');
            $t->json('changes'); $t->timestampTz('created_at');
        });
        // Phase 1 already needs durable bot and indexing work; do not defer this to chat persistence.
        Schema::create('jobs', function (Blueprint $t) {
            $t->bigIncrements('id'); $t->string('queue')->index(); $t->longText('payload');
            $t->unsignedTinyInteger('attempts'); $t->unsignedInteger('reserved_at')->nullable();
            $t->unsignedInteger('available_at'); $t->unsignedInteger('created_at');
        });
        if (DB::getDriverName() === 'pgsql') {
            DB::statement("CREATE INDEX articles_search_idx ON articles USING GIN (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(summary, '') || ' ' || coalesce(content, '')))");
            DB::statement("ALTER TABLE news_candidates ADD CONSTRAINT candidate_status CHECK (status IN ('pending','approved','rejected','superseded'))");
            DB::statement("ALTER TABLE articles ADD CONSTRAINT article_status CHECK (status IN ('draft','published','archived'))");
        }
    }

    public function down()
    {
        foreach (['jobs', 'news_source_changes', 'telegram_updates', 'article_reviews', 'news_candidates', 'featured_articles', 'article_category', 'articles', 'ingestion_runs', 'telegram_admins', 'categories', 'news_sources'] as $table) Schema::dropIfExists($table);
    }
}

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class AddFullContentSettingsToNewsTables extends Migration
{
    public function up()
    {
        Schema::table('news_sources', function (Blueprint $table) {
            $table->boolean('fetch_full_content')->default(false)->after('is_active');
        });

        Schema::table('news_candidates', function (Blueprint $table) {
            $table->timestampTz('content_fetched_at')->nullable()->after('fetched_at');
            $table->text('content_fetch_error')->nullable()->after('content_fetched_at');
        });
    }

    public function down()
    {
        Schema::table('news_candidates', function (Blueprint $table) {
            $table->dropColumn(['content_fetched_at', 'content_fetch_error']);
        });

        Schema::table('news_sources', function (Blueprint $table) {
            $table->dropColumn('fetch_full_content');
        });
    }
}

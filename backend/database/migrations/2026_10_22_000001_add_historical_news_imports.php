<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class AddHistoricalNewsImports extends Migration
{
    public function up()
    {
        Schema::table('articles', function (Blueprint $t) {
            $t->string('publisher_name', 500)->nullable();
            $t->string('provider', 50)->nullable();
            $t->string('external_id', 500)->nullable();
            $t->char('import_identity', 64)->nullable()->unique();
            // Age is calculated on every read. This field is an editorial override.
            $t->string('content_status', 20)->default('current')->index();
            $t->foreignUuid('superseded_by_article_id')->nullable()->constrained('articles')->nullOnDelete();
        });
    }

    public function down()
    {
        Schema::table('articles', function (Blueprint $t) {
            $t->dropForeign(['superseded_by_article_id']);
            $t->dropUnique(['import_identity']);
            $t->dropColumn(['content_status', 'superseded_by_article_id', 'publisher_name', 'provider', 'external_id', 'import_identity']);
        });
    }
}

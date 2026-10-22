<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class CreateAppNotifications extends Migration
{
    public function up()
    {
        Schema::create('app_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('article_id')->nullable()->constrained('articles')->cascadeOnDelete();
            $table->string('type', 50);
            $table->string('title', 180);
            $table->text('message');
            $table->timestampTz('read_at')->nullable();
            $table->timestampsTz();

            $table->unique(['user_id', 'article_id', 'type']);
            $table->index(['user_id', 'read_at', 'created_at']);
        });
    }

    public function down()
    {
        Schema::dropIfExists('app_notifications');
    }
}

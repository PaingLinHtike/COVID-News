<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class CreateChatTables extends Migration
{
    public function up()
    {
        Schema::create('chat_conversations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('session_id', 120);
            $table->string('title', 60)->default('New chat');
            $table->text('preview')->nullable();
            $table->timestampsTz();
            $table->unique(['user_id', 'session_id']);
            $table->index(['user_id', 'updated_at']);
        });

        Schema::create('chat_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->constrained('chat_conversations')->cascadeOnDelete();
            $table->string('request_id', 100)->nullable();
            $table->string('role', 20);
            $table->text('content');
            $table->json('sources')->nullable();
            $table->text('retrieval_query')->nullable();
            $table->timestampsTz();
            $table->unique(['conversation_id', 'request_id', 'role']);
            $table->index(['conversation_id', 'created_at']);
        });
    }

    public function down()
    {
        Schema::dropIfExists('chat_messages');
        Schema::dropIfExists('chat_conversations');
    }
}

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class AddSourceSetupToTelegramAdmins extends Migration
{
    public function up()
    {
        Schema::table('telegram_admins', function (Blueprint $table) {
            $table->string('source_setup_step', 40)->nullable();
            $table->json('source_setup_data')->nullable();
        });
    }

    public function down()
    {
        Schema::table('telegram_admins', function (Blueprint $table) {
            $table->dropColumn(['source_setup_step', 'source_setup_data']);
        });
    }
}

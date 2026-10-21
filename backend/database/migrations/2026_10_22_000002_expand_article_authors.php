<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

class ExpandArticleAuthors extends Migration
{
    public function up()
    {
        // Laravel 8 column change() requires DBAL, which this project does not install.
        if (DB::getDriverName() === 'pgsql') DB::statement('ALTER TABLE articles ALTER COLUMN author TYPE TEXT');
        if (DB::getDriverName() === 'mysql') DB::statement('ALTER TABLE articles MODIFY author TEXT NULL');
        // SQLite already stores unbounded text in VARCHAR columns (used by tests).
    }

    public function down()
    {
        if (DB::getDriverName() === 'sqlite') return;
        if (DB::table('articles')->whereRaw('CHAR_LENGTH(author) > 255')->exists()) {
            throw new \RuntimeException('Rollback refused: long author lists would be truncated. Keep the expanded author column.');
        }
        if (DB::getDriverName() === 'pgsql') DB::statement('ALTER TABLE articles ALTER COLUMN author TYPE VARCHAR(255)');
        if (DB::getDriverName() === 'mysql') DB::statement('ALTER TABLE articles MODIFY author VARCHAR(255) NULL');
    }
}

<?php
namespace App\Console\Commands;
use App\Services\News\HistoricalNewsImporter;
use Illuminate\Console\Command;

class SeedHistoricalNews extends Command
{
    protected $signature = 'news:seed-history {file : Local path to the existing project news CSV} {--preview : Validate without writing anything}';
    protected $description = 'Developer setup: seed existing historical news directly for Expo (no upload or review workflow)';
    public function handle(HistoricalNewsImporter $importer)
    {
        try {
            $result = $importer->run($this->argument('file'), (bool)$this->option('preview'));
            $this->table(['Result','Count'], array_map(fn ($key)=>[$key,$result[$key]], ['seen','ready','created','duplicates','future','invalid','historical','recent']));
            foreach ($result['issues'] as $issue) $this->warn('CSV record '.$issue['row'].': '.$issue['message']);
            $this->info($result['preview'] ? 'Preview only: no database changes.' : 'Historical news setup completed. Refresh Expo to see the articles. No approval step or RAG indexing was queued.');
            return 0;
        } catch (\Throwable $e) { $this->error($e->getMessage()); return 1; }
    }
}

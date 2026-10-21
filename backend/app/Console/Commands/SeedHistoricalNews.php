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
            foreach ($result['warnings'] as $warning) $this->warn($warning);
            $this->table(['Result','Count'], array_map(fn ($key)=>[$key,$result[$key]], ['seen','ready','created','duplicates','future','invalid','historical','recent']));
            if ($result['groups']) {
                $this->info($result['preview'] ? 'New eligible articles by category and year:' : 'Newly imported articles by category and year:');
                $this->table(['Category','Year','Historical','Recent'], array_map('array_values', $result['groups']));
            }
            foreach ($result['issues'] as $issue) $this->warn('CSV record '.$issue['row'].': '.$issue['message']);
            $this->info($result['preview'] ? 'Preview only: no database changes. Run again without --preview to load articles into Expo.' : 'Import finished: '.$result['created'].' new articles published. Refresh Expo, select category/year, and use Load more. No approval step or RAG indexing was queued.');
            if ($result['invalid']) $this->error('Some records were rejected. Fix the listed issues and retry; existing records are preserved.');
            if ($result['future']) $this->warn('Future-dated records were not imported. Check their original publication dates.');
            return $result['invalid'] ? 1 : 0;
        } catch (\Throwable $e) { $this->error($e->getMessage()); return 1; }
    }
}

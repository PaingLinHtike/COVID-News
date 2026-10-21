<?php
namespace App\Console\Commands;
use App\Models\Article;
use App\Jobs\NewsTask;
use Illuminate\Console\Command;
class RetryNewsIndex extends Command
{
    protected $signature='news:retry-index {--all : Refresh metadata for existing indexed articles too}';
    protected $description='Retry pending article indexing and failed archived-article removal';
    public function handle()
    {
        Article::withTrashed()->when(!$this->option('all'), fn ($q) => $q->where(function($q) { $q->whereNull('rag_indexed_at')->orWhereNotNull('index_error'); }))->select('id')->chunkById(100,function($articles) {
            foreach($articles as $a) NewsTask::enqueue('index',$a->id);
        });
        $this->info($this->option('all') ? 'Queued article metadata refresh. Existing Q&A vectors are preserved.' : 'Queued articles awaiting indexing.'); return 0;
    }
}

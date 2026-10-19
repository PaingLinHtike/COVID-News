<?php
namespace App\Console\Commands;
use App\Models\NewsSource;
use App\Services\News\NewsImporter;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
class FetchNews extends Command
{
    protected $signature='news:fetch {--source= : Fetch one enabled source ID}';
    protected $description='Import COVID-19 feed items as pending review candidates';
    public function handle(NewsImporter $importer)
    {
        $lock=Cache::lock('news:fetch',1800);
        if (!$lock->get()) { $this->info('An import is already running.'); return 0; }
        try {
            $q=NewsSource::where('is_active',true)->whereNotNull('feed_url');
            if ($this->option('source')) $q->where('id',$this->option('source'));
            $failed=false;
            foreach ($q->get() as $source) {
                $r=$importer->run($source); $failed=$failed || $r['error']!==null;
                $this->line($source->name.': '.$r['items_created'].' pending, '.$r['items_skipped'].' skipped, '.$r['items_failed'].' invalid');
                if ($r['error']) $this->error($r['error']);
            }
            return $failed ? 1 : 0;
        } finally { $lock->release(); }
    }
}

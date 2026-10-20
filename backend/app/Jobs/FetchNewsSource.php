<?php

namespace App\Jobs;

use App\Models\NewsSource;
use App\Services\News\NewsImporter;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Cache;

class FetchNewsSource implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public $sourceId;
    public $tries = 30;
    public $timeout = 180;
    public $backoff = 60;

    public function __construct(int $sourceId) { $this->sourceId = $sourceId; }

    public function handle(NewsImporter $importer): void
    {
        // Share the scheduler's lock, so manual and scheduled imports cannot overlap.
        $lock = Cache::lock('news:fetch', 1800);
        if (!$lock->get()) { $this->release(60); return; }
        try {
            $source = NewsSource::find($this->sourceId);
            if ($source && $source->is_active && $source->feed_url) $importer->run($source);
        } finally { $lock->release(); }
    }
}

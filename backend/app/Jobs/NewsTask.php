<?php
namespace App\Jobs;
use App\Models\{Article, NewsCandidate};
use App\Services\AppNotificationService;
use App\Services\News\TelegramClient;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\{DB, Http};

class NewsTask implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;
    public $tries = 4;
    public $timeout = 180;
    public $backoff = [30, 120, 600];
    public $action;
    public $target;
    public $payload;
    public function __construct(string $action, string $target, array $payload = [])
    { $this->action=$action; $this->target=$target; $this->payload=$payload; }

    public static function enqueue(string $action, string $target, array $payload = []): void
    {
        if (in_array($action, ['preview','message','callback'], true) && !config('news.telegram_enabled')) return;
        // All callers use the same default PostgreSQL connection as the database queue.
        app('queue')->connection(config('news.queue_connection'))->push(new self($action,$target,$payload), '', 'news');
    }

    public function handle(TelegramClient $telegram, AppNotificationService $notifications): void
    {
        // Also skip old notification jobs when the dashboard-only mode is enabled.
        if (in_array($this->action, ['preview','message','callback'], true) && !config('news.telegram_enabled')) return;
        if ($this->action === 'message') {
            $data=['chat_id'=>$this->target,'text'=>mb_substr($this->payload['text'],0,3500)];
            if (!empty($this->payload['reply_markup'])) $data['reply_markup']=$this->payload['reply_markup'];
            $telegram->call('sendMessage',$data);
            return;
        }
        if ($this->action === 'callback') {
            $telegram->call('answerCallbackQuery',['callback_query_id'=>$this->target,'text'=>$this->payload['text']]);
            return;
        }
        if ($this->action === 'preview') {
            $candidate=NewsCandidate::with('source')->find($this->target);
            if (!$candidate || !config('news.admin_chat_id')) return;
            $buttons=$candidate->status==='pending' ? [[
                ['text'=>'✅ Approve','callback_data'=>'approve:'.$candidate->id],
                ['text'=>'❌ Reject','callback_data'=>'reject:'.$candidate->id],
            ]] : [];
            $status=['pending'=>'🕒 Waiting for review','approved'=>'✅ Approved','rejected'=>'❌ Rejected','superseded'=>'🔁 Superseded'][$candidate->status] ?? ucfirst($candidate->status);
            $data=['chat_id'=>$candidate->telegram_chat_id ?: config('news.admin_chat_id'),
                'text'=>"📰 COVID-19 ARTICLE REVIEW\n━━━━━━━━━━━━━━━━━━\n\n".
                    mb_substr($candidate->title,0,500).
                    "\n\n🏢 Source: ".$candidate->source->name.
                    "\n📅 Published: ".($candidate->source_published_at ? $candidate->source_published_at->toDateString() : 'Date unavailable').
                    "\n\n📝 PREVIEW\n".mb_substr($candidate->content_fetched_at ? $candidate->content : ($candidate->summary ?: $candidate->content),0,1600).
                    ($candidate->content_fetched_at ? "\n\n📄 Full article text captured." : '').
                    ($candidate->content_fetch_error ? "\n\n⚠️ Full text unavailable. The feed summary will be published." : '').
                    "\n\n🔗 Read original:\n".$candidate->canonical_url.
                    "\n\n🔘 Status: ".$status,
                'reply_markup'=>['inline_keyboard'=>$buttons], 'disable_web_page_preview'=>true];
            if ($candidate->telegram_message_id) $data['message_id']=$candidate->telegram_message_id;
            try {
                $reply=$telegram->call($candidate->telegram_message_id ? 'editMessageText' : 'sendMessage',$data);
                $candidate->update(['telegram_chat_id'=>$data['chat_id'],'telegram_message_id'=>$reply['result']['message_id'] ?? $candidate->telegram_message_id,'delivery_error'=>null]);
            } catch (\Throwable $e) { $candidate->update(['delivery_error'=>'Preview delivery failed; use /pending to request it again.']); throw $e; }
            return;
        }
        if ($this->action === 'index') {
            // Serialize indexing with article changes; avoid a late job indexing an archived version.
            $indexedArticle = DB::transaction(function () {
                $article=Article::withTrashed()->with('source')->lockForUpdate()->find($this->target);
                if (!$article) return null;
                $secret=(string)config('services.rag.ingest_token');
                if (!$secret) throw new \RuntimeException('RAG_INGEST_TOKEN is not configured.');
                $client=Http::withHeaders(['X-RAG-Token'=>$secret])->timeout(150);
                $url=rtrim(config('services.rag.url'),'/').'/api/articles/'.$article->id;
                $publishable=$article->status==='published' && $article->approved_at && !$article->deleted_at
                    && (!$article->published_at || !$article->published_at->isFuture());
                $response=$publishable
                    ? $client->put($url, [
                        'title'=>$article->title,'content'=>$article->content ?: $article->summary,
                        'url'=>$article->canonical_url,'source'=>$article->publisher_name ?: $article->source->name,
                        'content_status'=>$article->effective_content_status,
                        'source_id'=>$article->source_id,
                        'published_at'=>$article->published_at ? $article->published_at->toIso8601String() : null,
                        'content_hash'=>$article->content_hash,
                    ]) : $client->delete($url);
                if (!$response->successful() || $response->json('status')!=='ok') throw new \RuntimeException('RAG indexing failed. Check the internal service and retry.');
                $article->update(['rag_indexed_at'=>$publishable ? now() : null,'index_error'=>null]);
                return $publishable ? $article : null;
            });
            if ($indexedArticle) $notifications->articleIndexed($indexedArticle);
        }
    }

    public function failed(\Throwable $e): void
    {
        if ($this->action==='index') Article::withTrashed()->where('id',$this->target)->update(['index_error'=>'Indexing failed; run news:retry-index after fixing the service.']);
    }
}

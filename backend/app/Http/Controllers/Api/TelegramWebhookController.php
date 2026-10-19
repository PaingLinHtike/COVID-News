<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\{TelegramAdmin, NewsCandidate, NewsSource, Article};
use App\Services\News\{ArticleApproval, SourceManager};
use App\Jobs\NewsTask;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class TelegramWebhookController extends Controller
{
    public function __invoke(Request $r)
    {
        $secret=(string)config('news.webhook_secret');
        abort_unless(strlen($secret)>=32 && hash_equals($secret,(string)$r->header('X-Telegram-Bot-Api-Secret-Token')),403);
        $data=$r->validate(['update_id'=>'required|integer|min:0','message'=>'sometimes|array','callback_query'=>'sometimes|array']);
        $callback=$data['callback_query'] ?? null;
        $message=$callback['message'] ?? $data['message'] ?? [];
        $from=$callback['from']['id'] ?? $message['from']['id'] ?? null;
        $chat=$message['chat']['id'] ?? null;
        $admin=TelegramAdmin::where('telegram_user_id',(string)$from)->where('is_active',true)->first();
        // A valid webhook secret authenticates transport, not the Telegram sender.
        if (!$admin || (string)$chat !== (string)config('news.admin_chat_id')) return response()->json(['ok'=>true]);
        DB::transaction(function() use($data,$callback,$message,$admin,$chat) {
            if (!DB::table('telegram_updates')->insertOrIgnore(['update_id'=>$data['update_id'],'created_at'=>now()])) return;
            try {
                if ($callback) {
                    $parts=explode(':',(string)($callback['data'] ?? ''),2);
                    if (count($parts)!==2 || !in_array($parts[0],['approve','reject'],true) || !Str::isUuid($parts[1])) return;
                    if (!NewsCandidate::find($parts[1])) { $reply='This candidate no longer exists.'; }
                    else {
                        $candidate=app(ArticleApproval::class)->decide($parts[1],$parts[0]==='approve' ? 'approved' : 'rejected',$admin,$data['update_id']);
                        $reply='Status: '.$candidate->status;
                    }
                    if (isset($callback['id'])) NewsTask::enqueue('callback',(string)$callback['id'],['text'=>$reply]);
                } else {
                    $reply=$this->command((string)($message['text'] ?? ''),$admin);
                    if ($reply!==null) NewsTask::enqueue('message',(string)$chat,['text'=>$reply]);
                }
            } catch (ValidationException $e) {
                NewsTask::enqueue('message',(string)$chat,['text'=>'Please check the command: '.implode(' ',array_merge(...array_values($e->errors())))]);
            } catch (\JsonException $e) {
                NewsTask::enqueue('message',(string)$chat,['text'=>'Invalid JSON. Use /help for source command examples.']);
            }
        });
        return response()->json(['ok'=>true]);
    }

    private function command(string $text, TelegramAdmin $admin): ?string
    {
        $parts=preg_split('/\s+/',trim($text),2); $command=explode('@',$parts[0])[0]; $args=$parts[1] ?? '';
        if (in_array($command,['/start','/help'],true)) return
            "/sources [page]\n/addsource {JSON source}\n/editsource ID {JSON changes}\n/enablesource ID\n/disablesource ID\n/pending [page]\n/stats\n\nSource JSON: name, slug, website_url, feed_url, feed_format (rss/atom/api), source_type, is_active, fetch_full_content. Full content is opt-in and only works for article URLs on the configured source domain.";
        if ($command==='/sources') {
            $page=max(1,(int)$args);
            $sources=NewsSource::orderBy('id')->skip(($page-1)*10)->take(10)->get();
            return "Sources, page $page\n".$sources->map(fn($s)=>$s->id.' '.$s->name.' ('.($s->is_active ? 'enabled' : 'disabled').', '.($s->fetch_full_content ? 'full text' : 'feed summary').')')->implode("\n");
        }
        if (in_array($command,['/addsource','/editsource','/enablesource','/disablesource'],true)) {
            $source=null;
            if ($command==='/addsource') {
                $input=json_decode($args,true,512,JSON_THROW_ON_ERROR);
            } else {
                $bits=preg_split('/\s+/',trim($args),2); $source=ctype_digit($bits[0]) ? NewsSource::find($bits[0]) : null;
                if (!$source) return 'Source not found. Use /sources.';
                $change=$command==='/editsource' ? json_decode($bits[1] ?? '',true,512,JSON_THROW_ON_ERROR) : ['is_active'=>$command==='/enablesource'];
                if (!is_array($change)) return 'Source changes must be a JSON object.';
                $input=array_merge($source->toArray(),$change);
            }
            if (!is_array($input)) return 'Source must be a JSON object.';
            $saved=app(SourceManager::class)->save($input,$admin,$source);
            return 'Saved source '.$saved->id.': '.$saved->name.' ('.($saved->is_active ? 'enabled' : 'disabled').', '.($saved->fetch_full_content ? 'full text' : 'feed summary').').';
        }
        if ($command==='/pending') {
            $page=max(1,(int)$args);
            $items=NewsCandidate::where('status','pending')->orderBy('created_at')->skip(($page-1)*5)->take(5)->get();
            foreach($items as $item) NewsTask::enqueue('preview',$item->id);
            return $items->isEmpty() ? 'No pending articles on this page.' : 'Sending '.count($items).' previews. Use /pending '.($page+1).' for more.';
        }
        if ($command==='/stats') return 'Pending: '.NewsCandidate::where('status','pending')->count().
            "\nPublished: ".Article::published()->count()."\nFailed imports (24h): ".DB::table('ingestion_runs')->where('status','failed')->where('started_at','>=',now()->subDay())->count();
        return 'Unknown command. Use /help.';
    }
}

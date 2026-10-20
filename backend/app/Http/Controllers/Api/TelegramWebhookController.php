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
        abort_unless(config('news.telegram_enabled'), 404);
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
                    $callbackData=(string)($callback['data'] ?? '');
                    if (Str::startsWith($callbackData,'source_setup:')) {
                        $response=$this->sourceSetupChoice($callbackData,$admin);
                        if (isset($callback['id'])) NewsTask::enqueue('callback',(string)$callback['id'],['text'=>'✅ Selected']);
                        NewsTask::enqueue('message',(string)$chat,$response);
                    } else {
                        $parts=explode(':',$callbackData,2);
                        if (count($parts)!==2 || !in_array($parts[0],['approve','reject'],true) || !Str::isUuid($parts[1])) return;
                        if (!NewsCandidate::find($parts[1])) { $reply='This candidate no longer exists.'; }
                        else {
                            $candidate=app(ArticleApproval::class)->decide($parts[1],$parts[0]==='approve' ? 'approved' : 'rejected',$admin,$data['update_id']);
                            $reply=$candidate->status==='approved' ? '✅ Article approved' : '❌ Article rejected';
                        }
                        if (isset($callback['id'])) NewsTask::enqueue('callback',(string)$callback['id'],['text'=>$reply]);
                    }
                } else {
                    $response=$this->command((string)($message['text'] ?? ''),$admin);
                    if ($response!==null) NewsTask::enqueue('message',(string)$chat,$response);
                }
            } catch (ValidationException $e) {
                NewsTask::enqueue('message',(string)$chat,['text'=>'⚠️ Please check your information: '.implode(' ',array_merge(...array_values($e->errors())))]);
            } catch (\JsonException $e) {
                NewsTask::enqueue('message',(string)$chat,['text'=>'⚠️ The advanced edit data is invalid. Use /help to see the available commands.']);
            }
        });
        return response()->json(['ok'=>true]);
    }

    private function command(string $text, TelegramAdmin $admin): ?array
    {
        $parts=preg_split('/\s+/',trim($text),2); $command=explode('@',$parts[0])[0]; $args=$parts[1] ?? '';
        if ($command==='/cancel') {
            $admin->update(['source_setup_step'=>null,'source_setup_data'=>null]);
            return $this->message("🛑 SOURCE SETUP CANCELLED\n\nNo source was added.");
        }
        if ($admin->source_setup_step && !Str::startsWith($command,'/')) return $this->sourceSetupText(trim($text),$admin);
        if (in_array($command,['/start','/help'],true)) return $this->message(
            "🦠 COVID NEWS ADMIN\n".
            "━━━━━━━━━━━━━━━━━━\n\n".
            "📡 /sources\nView configured news sources\n\n".
            "➕ /addsource\nAdd a source with guided questions\n\n".
            "✅ /enablesource ID\nStart collecting from a source\n\n".
            "⏸ /disablesource ID\nStop collecting from a source\n\n".
            "🕒 /pending\nReview articles waiting for approval\n\n".
            "📊 /stats\nView news collection statistics\n\n".
            "🛑 /cancel\nCancel source setup"
        );
        if ($command==='/sources') {
            $page=max(1,(int)$args);
            $sources=NewsSource::orderBy('id')->skip(($page-1)*10)->take(10)->get();
            if ($sources->isEmpty()) return $this->message("📡 NEWS SOURCES · PAGE $page\n━━━━━━━━━━━━━━━━━━\n\nNo sources found on this page.");
            return $this->message("📡 NEWS SOURCES · PAGE $page\n━━━━━━━━━━━━━━━━━━\n\n".$sources->map(fn($s)=>(
                ($s->is_active ? '🟢' : '⚪').' #'.$s->id.'  '.$s->name."\n   ".
                ($s->fetch_full_content ? '📄 Full article text' : '📝 Feed summary')
            ))->implode("\n\n")."\n\nUse /addsource to add another source.");
        }
        if ($command==='/addsource') {
            $admin->update(['source_setup_step'=>'name','source_setup_data'=>[]]);
            return $this->message("➕ ADD NEWS SOURCE · 1 OF 7\n━━━━━━━━━━━━━━━━━━\n\nWhat is the source name?\n\nExample: World Health Organization\n\nSend /cancel at any time to stop.");
        }
        if (in_array($command,['/addsource','/editsource','/enablesource','/disablesource'],true)) {
            $source=null;
            $bits=preg_split('/\s+/',trim($args),2); $source=ctype_digit($bits[0]) ? NewsSource::find($bits[0]) : null;
            if (!$source) return $this->message("⚠️ SOURCE NOT FOUND\n\nUse /sources to see the correct source ID.");
            $change=$command==='/editsource' ? json_decode($bits[1] ?? '',true,512,JSON_THROW_ON_ERROR) : ['is_active'=>$command==='/enablesource'];
            if (!is_array($change)) return $this->message('Source changes must be a JSON object.');
            $input=array_merge($source->toArray(),$change);
            $saved=app(SourceManager::class)->save($input,$admin,$source);
            return $this->message("✅ SOURCE UPDATED\n━━━━━━━━━━━━━━━━━━\n\n#{$saved->id}  {$saved->name}\n".($saved->is_active ? '🟢 Enabled' : '⚪ Disabled')."\n".($saved->fetch_full_content ? '📄 Full article text' : '📝 Feed summary'));
        }
        if ($command==='/pending') {
            $page=max(1,(int)$args);
            $items=NewsCandidate::where('status','pending')->orderBy('created_at')->skip(($page-1)*5)->take(5)->get();
            foreach($items as $item) NewsTask::enqueue('preview',$item->id);
            return $this->message($items->isEmpty()
                ? "✅ REVIEW QUEUE CLEAR\n\nNo pending articles on this page."
                : "🕒 REVIEW QUEUE\n━━━━━━━━━━━━━━━━━━\n\nSending ".count($items)." article preview(s).\nUse /pending ".($page+1).' for the next page.');
        }
        if ($command==='/stats') return $this->message("📊 NEWS STATISTICS\n━━━━━━━━━━━━━━━━━━\n\n".
            '🕒 Pending review: '.NewsCandidate::where('status','pending')->count().
            "\n✅ Published: ".Article::published()->count().
            "\n⚠️ Failed imports (24h): ".DB::table('ingestion_runs')->where('status','failed')->where('started_at','>=',now()->subDay())->count());
        return $this->message("❓ UNKNOWN COMMAND\n\nSend /help to open the command menu.");
    }

    private function sourceSetupText(string $text, TelegramAdmin $admin): array
    {
        $data=$admin->source_setup_data ?: [];
        if ($admin->source_setup_step==='name') {
            if (mb_strlen($text)<2 || mb_strlen($text)>150) return $this->message("⚠️ Please send a source name between 2 and 150 characters.");
            $data['name']=$text; return $this->nextSourceStep($admin,'website_url',$data,"➕ ADD NEWS SOURCE · 2 OF 7\n━━━━━━━━━━━━━━━━━━\n\nWhat is the main website address?\n\nExample: https://www.who.int");
        }
        if ($admin->source_setup_step==='website_url') {
            if (!$this->isHttpsUrl($text)) return $this->message("⚠️ Please send a complete HTTPS website address.\n\nExample: https://www.who.int");
            $data['website_url']=$text; return $this->nextSourceStep($admin,'feed_url',$data,"➕ ADD NEWS SOURCE · 3 OF 7\n━━━━━━━━━━━━━━━━━━\n\nWhat is the RSS, Atom, or API feed address?\n\nExample: https://example.org/feed.xml");
        }
        if ($admin->source_setup_step==='feed_url') {
            if (!$this->isHttpsUrl($text)) return $this->message("⚠️ Please send a complete HTTPS feed address.");
            $data['feed_url']=$text;
            return $this->nextSourceStep($admin,'feed_format',$data,"➕ ADD NEWS SOURCE · 4 OF 7\n━━━━━━━━━━━━━━━━━━\n\nWhat kind of feed is it?",$this->choiceButtons('feed_format',[['📡 RSS','rss'],['🔄 Atom','atom'],['🔌 API','api']],3));
        }
        return $this->message("👆 Please use the buttons shown above.\n\nSend /cancel to stop and start again.");
    }

    private function sourceSetupChoice(string $callbackData, TelegramAdmin $admin): array
    {
        $parts=explode(':',$callbackData,3);
        if (count($parts)!==3 || $admin->source_setup_step!==$parts[1]) return $this->message("⌛ That choice has expired.\n\nContinue with the newest question or send /cancel.");
        [$prefix,$field,$value]=$parts; $data=$admin->source_setup_data ?: [];
        if ($field==='feed_format' && in_array($value,['rss','atom','api'],true)) {
            $data[$field]=$value;
            return $this->nextSourceStep($admin,'source_type',$data,"➕ ADD NEWS SOURCE · 5 OF 7\n━━━━━━━━━━━━━━━━━━\n\nWhat type of source is this?",$this->choiceButtons('source_type',[['🏥 Health agency','health_agency'],['📰 News publisher','publisher'],['🔬 Research','research'],['🗂 Dataset','dataset']],2));
        }
        if ($field==='source_type' && in_array($value,['health_agency','publisher','research','dataset'],true)) {
            $data[$field]=$value;
            return $this->nextSourceStep($admin,'fetch_full_content',$data,"➕ ADD NEWS SOURCE · 6 OF 7\n━━━━━━━━━━━━━━━━━━\n\nCollect the full article text when available?",$this->choiceButtons('fetch_full_content',[['✅ Yes','yes'],['❌ No','no']],2));
        }
        if ($field==='fetch_full_content' && in_array($value,['yes','no'],true)) {
            $data[$field]=$value==='yes';
            return $this->nextSourceStep($admin,'is_active',$data,"➕ ADD NEWS SOURCE · 7 OF 7\n━━━━━━━━━━━━━━━━━━\n\nEnable this source now?",$this->choiceButtons('is_active',[['🟢 Enable','yes'],['⚪ Save disabled','no']],2));
        }
        if ($field==='is_active' && in_array($value,['yes','no'],true)) {
            $data[$field]=$value==='yes';
            $data['slug']=$this->uniqueSlug($data['name']);
            $saved=app(SourceManager::class)->save($data,$admin);
            $admin->update(['source_setup_step'=>null,'source_setup_data'=>null]);
            return $this->message(
                "✅ SOURCE ADDED SUCCESSFULLY\n━━━━━━━━━━━━━━━━━━\n\n".
                "🆔 ID: {$saved->id}\n📰 Name: {$saved->name}\n📡 Feed: {$saved->feed_url}\n".
                '🔘 Status: '.($saved->is_active ? 'Enabled' : 'Disabled')."\n📄 Content: ".($saved->fetch_full_content ? 'Full article text' : 'Feed summary').
                "\n\nUse /sources to view all sources."
            );
        }
        return $this->message("⚠️ Invalid choice.\n\nContinue with the newest question or send /cancel.");
    }

    private function nextSourceStep(TelegramAdmin $admin, string $step, array $data, string $text, ?array $buttons=null): array
    {
        $admin->update(['source_setup_step'=>$step,'source_setup_data'=>$data]);
        return $this->message($text,$buttons);
    }

    private function message(string $text, ?array $buttons=null): array
    {
        $payload=['text'=>$text];
        if ($buttons) $payload['reply_markup']=['inline_keyboard'=>$buttons];
        return $payload;
    }

    private function choiceButtons(string $field, array $choices, int $columns=1): array
    {
        $buttons=array_map(fn($choice)=>['text'=>$choice[0],'callback_data'=>'source_setup:'.$field.':'.$choice[1]],$choices);
        return array_chunk($buttons,max(1,$columns));
    }

    private function isHttpsUrl(string $value): bool
    {
        return filter_var($value,FILTER_VALIDATE_URL)!==false && strtolower((string)parse_url($value,PHP_URL_SCHEME))==='https';
    }

    private function uniqueSlug(string $name): string
    {
        $base=Str::slug($name) ?: 'news-source'; $slug=$base; $number=2;
        while (NewsSource::where('slug',$slug)->exists()) $slug=$base.'-'.$number++;
        return $slug;
    }
}

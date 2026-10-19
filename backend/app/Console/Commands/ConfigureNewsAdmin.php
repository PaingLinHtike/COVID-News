<?php
namespace App\Console\Commands;
use App\Models\{TelegramAdmin,User};
use Illuminate\Console\Command;
class ConfigureNewsAdmin extends Command
{
    protected $signature='news:configure-admins {--email= : Link these admins to an existing app account for the admin API}';
    protected $description='Explicitly create or reactivate Telegram admins from local environment configuration';
    public function handle()
    {
        $ids=config('news.admin_ids');
        if (!$ids) { $this->error('Set TELEGRAM_ADMIN_IDS locally first.'); return 1; }
        $user=null;
        if ($email=$this->option('email')) {
            $user=User::where('email',strtolower($email))->first();
            if (!$user) { $this->error('App account not found.'); return 1; }
        }
        foreach ($ids as $id) {
            if (!ctype_digit($id) || (int)$id<=0) { $this->error('Admin IDs must be positive numeric Telegram user IDs.'); return 1; }
        }
        foreach($ids as $id) {
            $data=['is_active'=>true]; if ($user) $data['laravel_user_id']=$user->id;
            TelegramAdmin::updateOrCreate(['telegram_user_id'=>$id],$data);
        }
        $this->info('Configured '.count($ids).' Telegram admins.'); return 0;
    }
}

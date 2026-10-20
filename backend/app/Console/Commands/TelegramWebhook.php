<?php
namespace App\Console\Commands;
use App\Services\News\TelegramClient;
use Illuminate\Console\Command;
class TelegramWebhook extends Command
{
    protected $signature='telegram:webhook {url : Public HTTPS URL ending in /api/telegram/webhook}';
    protected $description='Register the news bot webhook using server environment credentials';
    public function handle(TelegramClient $client)
    {
        if (!config('news.telegram_enabled')) {
            $this->error('Telegram is disabled. Set TELEGRAM_ENABLED=true and clear the config cache before registering a webhook.'); return 1;
        }
        $url=$this->argument('url'); $secret=(string)config('news.webhook_secret');
        if (!filter_var($url,FILTER_VALIDATE_URL) || parse_url($url,PHP_URL_SCHEME)!=='https' ||
            !preg_match('/^[A-Za-z0-9_-]{32,256}$/',$secret)) {
            $this->error('Use a public HTTPS URL and a 32–256 character webhook secret containing letters, digits, underscores or hyphens.'); return 1;
        }
        try {
            $client->call('setWebhook',['url'=>$url,'secret_token'=>$secret,'allowed_updates'=>['message','callback_query']]);
            $this->info('Webhook registered.'); return 0;
        } catch (\Throwable $e) { $this->error('Registration failed. Check the token and endpoint.'); return 1; }
    }
}

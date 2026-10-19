<?php
namespace App\Services\News;
use Illuminate\Support\Facades\Http;

class TelegramClient
{
    public function call(string $method, array $payload): array
    {
        $token = (string) config('news.bot_token');
        if (!$token) throw new \RuntimeException('Telegram is not configured.');
        try {
            $response = Http::timeout(15)->post('https://api.telegram.org/bot'.$token.'/'.$method, $payload);
            $body = $response->json();
            if ($method === 'editMessageText' && $response->status() === 400 && str_contains((string)($body['description'] ?? ''), 'message is not modified')) return ['ok'=>true];
            if (!$response->successful() || !is_array($body) || ($body['ok'] ?? false) !== true) throw new \RuntimeException();
            return $body;
        } catch (\Throwable $e) {
            // Never log a Guzzle exception: the request URL includes the bot token.
            throw new \RuntimeException('Telegram delivery failed. Verify configuration and retry.');
        }
    }
}

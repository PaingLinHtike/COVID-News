<?php

namespace App\Services;

use App\Models\Article;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class AppNotificationService
{
    public function articlePublished(Article $article): void
    {
        $this->notifyActiveUsers(
            $article,
            'article_published',
            'New COVID-19 article',
            $article->title.' is now available to read.'
        );
    }

    public function articleIndexed(Article $article): void
    {
        $this->notifyActiveUsers(
            $article,
            'article_indexed',
            'Article added to Ask COVID AI',
            $article->title.' can now be found and used by the AI chatbot.'
        );
    }

    private function notifyActiveUsers(Article $article, string $type, string $title, string $message): void
    {
        User::query()
            ->where('role', User::ROLE_USER)
            ->where('account_status', 'active')
            ->select('id')
            ->orderBy('id')
            ->chunkById(500, function ($users) use ($article, $type, $title, $message) {
                $now = now();
                $rows = $users->map(function ($user) use ($article, $type, $title, $message, $now) {
                    return [
                        'user_id' => $user->id,
                        'article_id' => $article->id,
                        'type' => $type,
                        'title' => $title,
                        'message' => $message,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                })->all();

                if ($rows) {
                    DB::table('app_notifications')->insertOrIgnore($rows);
                }
            });
    }
}

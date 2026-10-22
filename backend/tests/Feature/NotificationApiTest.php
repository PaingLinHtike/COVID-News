<?php

namespace Tests\Feature;

use App\Models\Article;
use App\Models\NewsSource;
use App\Models\User;
use App\Services\AppNotificationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class NotificationApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_article_events_create_one_private_notification_per_active_user(): void
    {
        $user = User::factory()->create(['role' => User::ROLE_USER, 'account_status' => 'active']);
        $other = User::factory()->create(['role' => User::ROLE_USER, 'account_status' => 'active']);
        User::factory()->create(['role' => User::ROLE_USER, 'account_status' => 'suspended']);
        User::factory()->create(['role' => User::ROLE_ADMIN, 'account_status' => 'active']);
        $article = $this->article();

        $notifications = app(AppNotificationService::class);
        $notifications->articlePublished($article);
        $notifications->articlePublished($article);
        $notifications->articleIndexed($article);

        $this->assertDatabaseCount('app_notifications', 4);
        $this->assertDatabaseHas('app_notifications', ['user_id' => $user->id, 'article_id' => $article->id, 'type' => 'article_published']);
        $this->assertDatabaseHas('app_notifications', ['user_id' => $other->id, 'article_id' => $article->id, 'type' => 'article_indexed']);

        $this->withToken($user->createToken('mobile-session')->plainTextToken);
        $response = $this->getJson('/api/notifications')->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.unread_count', 2);

        $notificationId = $response->json('data.0.id');
        $this->patchJson('/api/notifications/'.$notificationId.'/read')->assertOk();
        $this->getJson('/api/notifications')->assertJsonPath('meta.unread_count', 1);
        $this->patchJson('/api/notifications/read-all')->assertOk();
        $this->getJson('/api/notifications')->assertJsonPath('meta.unread_count', 0);

        $otherNotification = $other->appNotifications()->firstOrFail();
        $this->patchJson('/api/notifications/'.$otherNotification->id.'/read')->assertNotFound();
    }

    public function test_notification_routes_require_authentication(): void
    {
        $this->getJson('/api/notifications')->assertUnauthorized();
        $this->patchJson('/api/notifications/read-all')->assertUnauthorized();
    }

    private function article(): Article
    {
        $source = NewsSource::create([
            'name' => 'Test Health Source',
            'slug' => 'test-health-source',
            'domain' => 'example.org',
            'website_url' => 'https://example.org',
            'feed_url' => 'https://example.org/feed',
            'feed_format' => 'rss',
            'source_type' => 'health_agency',
            'is_active' => true,
        ]);

        return Article::create([
            'id' => (string) Str::uuid(),
            'source_id' => $source->id,
            'slug' => 'test-covid-article',
            'title' => 'Test COVID-19 article',
            'summary' => 'A test article summary.',
            'content' => 'A test article body.',
            'canonical_url' => 'https://example.org/test-covid-article',
            'url_hash' => hash('sha256', 'https://example.org/test-covid-article'),
            'content_hash' => hash('sha256', 'A test article body.'),
            'fetched_at' => now(),
            'published_at' => now()->subHour(),
            'approved_at' => now(),
            'status' => 'published',
            'content_status' => 'current',
        ]);
    }
}

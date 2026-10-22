<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class AdminChatTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        $user = User::factory()->create();
        $user->role = User::ROLE_ADMIN;
        $user->is_admin = true;
        $user->save();
        return $user;
    }

    public function test_chat_requires_an_admin_web_session(): void
    {
        $this->get('/admin/chat')->assertRedirect('/admin/login');
        $this->getJson('/admin/chat/conversations')->assertUnauthorized();
        $this->postJson('/admin/chat/messages', [])->assertUnauthorized();
        $this->actingAs(User::factory()->create(), 'web');
        $this->get('/admin/chat')->assertForbidden();
        $this->getJson('/admin/chat/conversations')->assertForbidden();
        $this->postJson('/admin/chat/messages', [])->assertForbidden();
        $this->patchJson('/admin/chat/conversations/other', ['title'=>'Changed'])->assertForbidden();
        $this->deleteJson('/admin/chat/conversations/other')->assertForbidden();
    }

    public function test_admin_chat_reuses_rag_and_keeps_history_private_and_persistent(): void
    {
        config(['services.rag.url'=>'http://rag.test']);
        Http::fake(['*'=>Http::response([
            'answer'=>'An answer from the indexed articles.', 'sources'=>[['title'=>'Example source','url'=>'https://example.org/article']],
            'session_id'=>'internal', 'retrieval_query'=>'COVID research',
        ])]);
        $admin = $this->admin();
        $this->actingAs($admin, 'web');
        $this->get('/admin/chat')->assertOk()->assertSee('Ask COVID AI');
        $payload = ['message'=>'What does the research say?', 'session_id'=>'admin-test', 'request_id'=>'one', 'title'=>'Research'];
        $this->postJson('/admin/chat/messages', $payload)->assertOk()->assertJsonPath('answer','An answer from the indexed articles.');
        $this->postJson('/admin/chat/messages', $payload)->assertOk();
        Http::assertSentCount(1);
        $this->getJson('/admin/chat/conversations')->assertOk()->assertJsonCount(2,'conversations.0.messages');
        $this->patchJson('/admin/chat/conversations/admin-test', ['title'=>'My research'])->assertOk();
        $this->getJson('/admin/chat/conversations')->assertJsonPath('conversations.0.title','My research');
        $this->actingAs($this->admin(), 'web');
        $this->getJson('/admin/chat/conversations')->assertJsonCount(0,'conversations');
        $this->deleteJson('/admin/chat/conversations/admin-test')->assertOk();
        $this->assertDatabaseHas('chat_conversations',['user_id'=>$admin->id,'session_id'=>'admin-test']);
        $this->actingAs($admin,'web');
        $this->deleteJson('/admin/chat/conversations/admin-test')->assertOk();
        $this->getJson('/admin/chat/conversations')->assertJsonCount(0,'conversations');
    }

    public function test_web_chat_mutations_require_csrf(): void
    {
        $this->app->instance(\App\Http\Middleware\VerifyCsrfToken::class,
            new class($this->app, $this->app['encrypter']) extends \App\Http\Middleware\VerifyCsrfToken {
                protected function runningUnitTests() { return false; }
            });
        $this->actingAs($this->admin(),'web');
        $this->postJson('/admin/chat/messages', ['message'=>'Hello','session_id'=>'one'])->assertStatus(419);
        $this->patchJson('/admin/chat/conversations/one',['title'=>'Name'])->assertStatus(419);
        $this->deleteJson('/admin/chat/conversations/one')->assertStatus(419);
    }
}

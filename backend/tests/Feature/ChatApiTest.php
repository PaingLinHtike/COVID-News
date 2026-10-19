<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Http;
use Illuminate\Foundation\Testing\RefreshDatabase;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ChatApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Sanctum::actingAs(User::factory()->create());
    }
    public function test_chat_endpoint_requires_a_message_and_session(): void
    {
        $this->postJson('/api/chat', [])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['message', 'session_id']);
    }

    public function test_chat_endpoint_returns_the_rag_response(): void
    {
        config(['services.rag.url' => 'http://rag.test']);

        Http::fake([
            'http://rag.test/api/chat' => Http::response([
                'answer' => 'People at higher clinical risk may be prioritised.',
                'session_id' => 'chat-123',
                'retrieval_query' => 'autumn booster eligibility',
                'sources' => [
                    ['title' => 'Public health guidance', 'url' => 'https://example.com'],
                ],
            ]),
        ]);

        $this->postJson('/api/chat', [
            'message' => 'Who should get the autumn booster?',
            'session_id' => 'chat-123',
            'title' => 'Autumn booster',
            'request_id' => 'request-1',
        ])
            ->assertOk()
            ->assertJsonPath('session_id', 'chat-123')
            ->assertJsonPath('sources.0.title', 'Public health guidance');

        $this->assertDatabaseHas('chat_conversations', ['session_id' => 'chat-123', 'title' => 'Autumn booster']);
        $this->assertDatabaseHas('chat_messages', ['request_id' => 'request-1', 'role' => 'user']);
        $this->assertDatabaseHas('chat_messages', ['request_id' => 'request-1', 'role' => 'assistant']);

        Http::assertSent(function ($request) {
            return $request->url() === 'http://rag.test/api/chat'
                && $request['session_id'] !== 'chat-123'
                && strlen($request['session_id']) === 64;
        });
    }

    public function test_same_public_session_id_is_isolated_between_users(): void
    {
        config(['services.rag.url' => 'http://rag.test']);
        Http::fake(['*' => Http::response(['answer' => 'OK', 'sources' => [], 'retrieval_query' => 'q', 'session_id' => 'internal'])]);
        $this->postJson('/api/chat', ['message' => 'Hello', 'session_id' => 'same'])->assertOk();
        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/chat', ['message' => 'Hello', 'session_id' => 'same'])->assertOk();
        $records = Http::recorded();
        $this->assertNotEquals($records[0][0]['session_id'], $records[1][0]['session_id']);
    }

    public function test_bad_upstream_json_becomes_a_service_error(): void
    {
        Http::fake(['*' => Http::response('null', 200, ['Content-Type' => 'application/json'])]);
        $this->postJson('/api/chat', ['message' => 'Hello', 'session_id' => 'same'])->assertStatus(503)->assertJsonStructure(['message']);
    }

    public function test_conversation_history_is_user_owned_and_can_be_renamed(): void
    {
        config(['services.rag.url' => 'http://rag.test']);
        Http::fake(['*' => Http::response([
            'answer' => 'Fever and cough are common symptoms.',
            'sources' => [],
            'retrieval_query' => 'COVID symptoms',
            'session_id' => 'internal',
        ])]);

        $this->postJson('/api/chat', [
            'message' => 'What are the symptoms?',
            'session_id' => 'history-1',
            'request_id' => 'history-request-1',
        ])->assertOk();
        $this->postJson('/api/chat', [
            'message' => 'What about fatigue?',
            'session_id' => 'history-1',
            'request_id' => 'history-request-2',
        ])->assertOk();

        $ragRequests = Http::recorded();
        $this->assertCount(2, $ragRequests[1][0]['history']);
        $this->assertSame('What are the symptoms?', $ragRequests[1][0]['history'][0]['content']);

        $this->getJson('/api/chat/conversations')
            ->assertOk()
            ->assertJsonPath('conversations.0.id', 'history-1')
            ->assertJsonPath('conversations.0.messages.0.role', 'user')
            ->assertJsonPath('conversations.0.messages.1.role', 'assistant');

        $this->patchJson('/api/chat/conversations/history-1', ['title' => 'Symptoms'])
            ->assertOk()
            ->assertJsonPath('title', 'Symptoms');

        $otherUser = User::factory()->create();
        Sanctum::actingAs($otherUser);
        $this->getJson('/api/chat/conversations')->assertOk()->assertJsonCount(0, 'conversations');
    }

    public function test_duplicate_request_returns_stored_answer_without_calling_rag_twice(): void
    {
        config(['services.rag.url' => 'http://rag.test']);
        Http::fake(['*' => Http::response([
            'answer' => 'Stored answer', 'sources' => [], 'retrieval_query' => 'query', 'session_id' => 'internal',
        ])]);
        $payload = ['message' => 'Question', 'session_id' => 'same', 'request_id' => 'same-request'];
        $this->postJson('/api/chat', $payload)->assertOk();
        $this->postJson('/api/chat', $payload)->assertOk()->assertJsonPath('answer', 'Stored answer');
        Http::assertSentCount(1);
    }
}


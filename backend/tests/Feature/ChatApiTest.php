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
        ])
            ->assertOk()
            ->assertJsonPath('session_id', 'chat-123')
            ->assertJsonPath('sources.0.title', 'Public health guidance');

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
}


<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ChatApiTest extends TestCase
{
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
                && $request['session_id'] === 'chat-123';
        });
    }
}

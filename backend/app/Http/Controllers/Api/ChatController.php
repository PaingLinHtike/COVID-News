<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Services\RagService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

class ChatController extends Controller
{
    public function send(Request $request, RagService $ragService): JsonResponse
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:2000'],
            'session_id' => ['required', 'string', 'max:120'],
            'title' => ['nullable', 'string', 'max:60'],
            'request_id' => ['nullable', 'string', 'max:100'],
        ]);

        $sessionId = trim($validated['session_id']);
        $requestId = isset($validated['request_id']) ? trim($validated['request_id']) : null;
        if ($requestId !== null && $requestId !== '') {
            $existing = ChatMessage::query()
                ->whereHas('conversation', function ($query) use ($request, $sessionId) {
                    $query->where('user_id', $request->user()->id)->where('session_id', $sessionId);
                })
                ->where('request_id', $requestId)
                ->where('role', 'assistant')
                ->first();
            if ($existing) {
                return response()->json([
                    'answer' => $existing->content,
                    'session_id' => $sessionId,
                    'retrieval_query' => $existing->retrieval_query ?: trim($validated['message']),
                    'sources' => $existing->sources ?: [],
                ]);
            }
        }
        if ($requestId === null || $requestId === '') $requestId = (string) Str::uuid();

        try {
            $conversation = ChatConversation::query()
                ->where('user_id', $request->user()->id)
                ->where('session_id', $sessionId)
                ->first();
            $history = $conversation
                ? $conversation->messages()->latest('id')->limit(20)->get()->reverse()->values()->map(function (ChatMessage $message) {
                    return ['role' => $message->role, 'content' => $message->content];
                })->all()
                : [];
            $result = $ragService->chat(
                trim($validated['message']),
                $this->sessionKey($request, $sessionId),
                $history
            );
            DB::transaction(function () use ($request, $validated, $result, $sessionId, $requestId) {
                $fallbackTitle = implode(' ', array_slice(preg_split('/\s+/', trim($validated['message'])), 0, 6));
                $conversation = ChatConversation::updateOrCreate(
                    ['user_id' => $request->user()->id, 'session_id' => $sessionId],
                    [
                        'title' => trim($validated['title'] ?? '') ?: $fallbackTitle,
                        'preview' => $result['answer'],
                    ]
                );

                ChatMessage::firstOrCreate(
                    ['conversation_id' => $conversation->id, 'request_id' => $requestId, 'role' => 'user'],
                    ['content' => trim($validated['message'])]
                );
                ChatMessage::firstOrCreate(
                    ['conversation_id' => $conversation->id, 'request_id' => $requestId, 'role' => 'assistant'],
                    [
                        'content' => $result['answer'],
                        'sources' => $result['sources'],
                        'retrieval_query' => $result['retrieval_query'] ?? trim($validated['message']),
                    ]
                );
                $conversation->touch();
            });

            // Keep the public ID stable while isolating Python history by user.
            $result['session_id'] = $sessionId;
            return response()->json($result);
        } catch (Throwable $error) {
            report($error);

            return response()->json([
                'message' => 'The AI service is temporarily unavailable. Please try again.',
            ], 503);
        }
    }

    public function clearSession(Request $request, string $sessionId, RagService $ragService): JsonResponse
    {
        if (trim($sessionId) === '' || strlen($sessionId) > 120) {
            return response()->json([
                'message' => 'The session ID is invalid.',
            ], 422);
        }

        $conversation = ChatConversation::query()
            ->where('user_id', $request->user()->id)
            ->where('session_id', $sessionId)
            ->first();
        if ($conversation) $conversation->delete();

        try {
            $ragService->clearSession($this->sessionKey($request, $sessionId));
        } catch (Throwable $error) {
            report($error);
        }

        return response()->json(['deleted' => true]);
    }

    public function conversations(Request $request): JsonResponse
    {
        $conversations = ChatConversation::query()
            ->where('user_id', $request->user()->id)
            ->with('messages')
            ->latest('updated_at')
            ->get()
            ->map(function (ChatConversation $conversation) {
                return [
                    'id' => $conversation->session_id,
                    'title' => $conversation->title,
                    'preview' => $conversation->preview ?: 'Start a conversation with Ask COVID AI',
                    'updated_at' => optional($conversation->updated_at)->toIso8601String(),
                    'messages' => $conversation->messages->map(function (ChatMessage $message) {
                        return [
                            'id' => 'stored-'.$message->id,
                            'role' => $message->role,
                            'text' => $message->content,
                            'sources' => $message->sources ?: [],
                        ];
                    })->values(),
                ];
            })->values();

        return response()->json(['conversations' => $conversations]);
    }

    public function renameConversation(Request $request, string $sessionId): JsonResponse
    {
        $validated = $request->validate(['title' => ['required', 'string', 'max:60']]);
        $conversation = ChatConversation::query()->updateOrCreate(
            ['user_id' => $request->user()->id, 'session_id' => $sessionId],
            ['title' => trim($validated['title']), 'preview' => 'Start a conversation with Ask COVID AI']
        );

        return response()->json([
            'id' => $conversation->session_id,
            'title' => $conversation->title,
        ]);
    }

    private function sessionKey(Request $request, string $sessionId): string
    {
        return hash_hmac('sha256', $request->user()->id.':'.$sessionId, (string) config('app.key'));
    }

    public function health(RagService $ragService): JsonResponse
    {
        try {
            return response()->json([
                'status' => 'ok',
                'service' => 'laravel-api',
                'rag' => $ragService->health(),
            ]);
        } catch (Throwable $error) {
            report($error);

            return response()->json([
                'status' => 'unavailable',
                'service' => 'laravel-api',
                'message' => 'The RAG service is unavailable.',
            ], 503);
        }
    }
}


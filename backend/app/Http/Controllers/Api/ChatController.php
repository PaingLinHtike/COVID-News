<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\RagService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

class ChatController extends Controller
{
    public function send(Request $request, RagService $ragService): JsonResponse
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:2000'],
            'session_id' => ['required', 'string', 'max:120'],
        ]);

        try {
            return response()->json($ragService->chat(
                trim($validated['message']),
                trim($validated['session_id'])
            ));
        } catch (Throwable $error) {
            report($error);

            return response()->json([
                'message' => 'The AI service is temporarily unavailable. Please try again.',
            ], 503);
        }
    }

    public function clearSession(string $sessionId, RagService $ragService): JsonResponse
    {
        if (trim($sessionId) === '' || strlen($sessionId) > 120) {
            return response()->json([
                'message' => 'The session ID is invalid.',
            ], 422);
        }

        try {
            return response()->json($ragService->clearSession($sessionId));
        } catch (Throwable $error) {
            report($error);

            return response()->json([
                'message' => 'The conversation could not be cleared.',
            ], 503);
        }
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

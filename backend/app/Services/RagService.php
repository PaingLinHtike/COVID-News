<?php

namespace App\Services;

use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

class RagService
{
    /** @var string */
    private $baseUrl;

    /** @var int */
    private $timeout;

    public function __construct()
    {
        $this->baseUrl = rtrim((string) config('services.rag.url'), '/');
        $this->timeout = (int) config('services.rag.timeout', 120);
    }

    public function chat(string $message, string $sessionId, array $history = []): array
    {
        $response = Http::acceptJson()
            ->timeout($this->timeout)
            ->post($this->url('/api/chat'), [
                'message' => $message,
                'session_id' => $sessionId,
                'history' => $history,
            ]);

        $payload = $this->json($response);
        if (!isset($payload['answer']) || !is_string($payload['answer']) || trim($payload['answer']) === '' || !isset($payload['sources']) || !is_array($payload['sources'])) {
            throw new \UnexpectedValueException('The RAG service returned an invalid chat response.');
        }
        return $payload;
    }

    public function clearSession(string $sessionId): array
    {
        $response = Http::acceptJson()
            ->timeout($this->timeout)
            ->delete($this->url('/api/chat/sessions/'.rawurlencode($sessionId)));

        return $this->json($response);
    }

    public function health(): array
    {
        $response = Http::acceptJson()
            ->timeout(5)
            ->get($this->url('/api/health'));

        return $this->json($response);
    }

    private function url(string $path): string
    {
        return $this->baseUrl.$path;
    }

    private function json(Response $response): array
    {
        $response->throw();

        $payload = $response->json();
        if (!is_array($payload)) throw new \UnexpectedValueException('The RAG service did not return JSON.');
        return $payload;
    }
}


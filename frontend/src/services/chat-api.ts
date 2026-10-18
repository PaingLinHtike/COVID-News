import { Platform } from 'react-native';

export type ChatSource = {
  title: string;
  url?: string | null;
  relevance_score?: number | null;
};

export type ChatResponse = {
  answer: string;
  session_id: string;
  retrieval_query: string;
  sources: ChatSource[];
};

const localApiUrl = Platform.OS === 'android'
  ? 'http://10.0.2.2:9000/api'
  : 'http://127.0.0.1:9000/api';

const apiUrl = (process.env.EXPO_PUBLIC_API_URL || localApiUrl).replace(/\/$/, '');

async function request<T>(path: string, options: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);

  try {
    const response = await fetch(`${apiUrl}${path}`, {
      ...options,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...options.headers,
      },
      signal: controller.signal,
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message = payload && typeof payload.message === 'string'
        ? payload.message
        : 'The AI service could not complete the request.';
      throw new Error(message);
    }

    return payload as T;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('The AI service took too long to respond. Please try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function sendChatMessage(message: string, sessionId: string) {
  return request<ChatResponse>('/chat', {
    method: 'POST',
    body: JSON.stringify({ message, session_id: sessionId }),
  });
}

export function clearChatSession(sessionId: string) {
  return request<{ message: string }>(`/chat/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
  });
}

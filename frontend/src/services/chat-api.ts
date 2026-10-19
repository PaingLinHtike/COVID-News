import { api } from './api';
import { ApiError, isRecord } from './http-client';

export type ChatSource = { title: string; url?: string | null; relevance_score?: number | null };
export type ChatResponse = { answer: string; session_id: string; retrieval_query: string; sources: ChatSource[] };

export function parseChatResponse(value: unknown): ChatResponse {
  if (!isRecord(value) || typeof value.answer !== 'string' || !value.answer.trim() ||
      typeof value.session_id !== 'string' || typeof value.retrieval_query !== 'string' || !Array.isArray(value.sources)) {
    throw new ApiError('The AI service returned an incomplete answer. Please retry.');
  }
  const sources = value.sources.filter(isRecord).filter((source) => typeof source.title === 'string').map((source) => ({
    title: source.title as string,
    url: typeof source.url === 'string' && /^https?:\/\//i.test(source.url) ? source.url : null,
    relevance_score: typeof source.relevance_score === 'number' ? source.relevance_score : null,
  }));
  return { answer: value.answer, session_id: value.session_id, retrieval_query: value.retrieval_query, sources };
}
export async function sendChatMessage(message: string, sessionId: string, signal?: AbortSignal) {
  return parseChatResponse(await api.request('/chat', { method: 'POST', signal, body: JSON.stringify({ message, session_id: sessionId }) }, 120_000));
}
export async function clearChatSession(sessionId: string) {
  return api.request(`/chat/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
}


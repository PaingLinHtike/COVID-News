import { api } from './api';
import { ApiError, isRecord } from './http-client';

export type ChatSource = {
  title: string; url?: string | null; relevance_score?: number | null;
  record_type?: 'article' | 'knowledge_entry' | 'csv_qa' | null; record_id?: string | null;
  published_at?: string | null; historical?: boolean;
};
export type ChatResponse = { answer: string; session_id: string; retrieval_query: string; sources: ChatSource[] };
export type StoredChatMessage = { id: string; role: 'assistant' | 'user'; text: string; sources?: ChatSource[] };
export type StoredConversation = { id: string; title: string; preview: string; updatedAt: string; messages: StoredChatMessage[] };

function parseSources(value: unknown): ChatSource[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).filter((source) => typeof source.title === 'string').map((source) => ({
    title: source.title as string,
    url: typeof source.url === 'string' && /^https?:\/\//i.test(source.url) ? source.url : null,
    relevance_score: typeof source.relevance_score === 'number' ? source.relevance_score : null,
    record_type: source.record_type === 'article' || source.record_type === 'knowledge_entry' || source.record_type === 'csv_qa' ? source.record_type : null,
    record_id: typeof source.record_id === 'string' ? source.record_id : null,
    published_at: typeof source.published_at === 'string' ? source.published_at : null,
    historical: source.historical === true,
  }));
}

export function parseChatResponse(value: unknown): ChatResponse {
  if (!isRecord(value) || typeof value.answer !== 'string' || !value.answer.trim() ||
      typeof value.session_id !== 'string' || typeof value.retrieval_query !== 'string' || !Array.isArray(value.sources)) {
    throw new ApiError('The AI service returned an incomplete answer. Please retry.');
  }
  const sources = parseSources(value.sources);
  return { answer: value.answer, session_id: value.session_id, retrieval_query: value.retrieval_query, sources };
}
export async function sendChatMessage(message: string, sessionId: string, title: string, requestId: string, signal?: AbortSignal) {
  return parseChatResponse(await api.request('/chat', {
    method: 'POST', signal, body: JSON.stringify({ message, session_id: sessionId, title, request_id: requestId }),
  }, 120_000));
}
export async function clearChatSession(sessionId: string) {
  return api.request(`/chat/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
}

export async function renameChatConversation(sessionId: string, title: string) {
  return api.request(`/chat/conversations/${encodeURIComponent(sessionId)}`, {
    method: 'PATCH', body: JSON.stringify({ title }),
  });
}

export async function listChatConversations(): Promise<StoredConversation[]> {
  const value = await api.request('/chat/conversations');
  if (!isRecord(value) || !Array.isArray(value.conversations)) {
    throw new ApiError('Conversation history could not be read. Please retry.');
  }
  return value.conversations.filter(isRecord).map((conversation) => {
    if (typeof conversation.id !== 'string' || typeof conversation.title !== 'string' || !Array.isArray(conversation.messages)) {
      throw new ApiError('Conversation history contains invalid data. Please retry.');
    }
    const messages: StoredChatMessage[] = conversation.messages.filter(isRecord).map((message) => {
      if (typeof message.id !== 'string' || (message.role !== 'assistant' && message.role !== 'user') || typeof message.text !== 'string') {
        throw new ApiError('Conversation history contains an invalid message. Please retry.');
      }
      return { id: message.id, role: message.role, text: message.text, sources: parseSources(message.sources) };
    });
    const updated = typeof conversation.updated_at === 'string' ? new Date(conversation.updated_at) : null;
    return {
      id: conversation.id,
      title: conversation.title,
      preview: typeof conversation.preview === 'string' ? conversation.preview : 'Start a conversation with Ask COVID AI',
      updatedAt: updated && !Number.isNaN(updated.getTime()) ? updated.toLocaleString() : 'Previously',
      messages,
    };
  });
}


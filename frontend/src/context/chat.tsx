import { createContext, useCallback, useContext, useEffect, useRef, useState, type Dispatch, type SetStateAction, type PropsWithChildren } from 'react';
import * as Crypto from 'expo-crypto';
import { useAuth } from './auth';
import { listChatConversations, sendChatMessage, type ChatSource } from '@/services/chat-api';

export type ChatMessage = { id: string; role: 'assistant' | 'user'; text: string; sources?: ChatSource[]; retryMessage?: string };
export type Conversation = { id: string; title: string; preview: string; updatedAt: string; messages: ChatMessage[] };
export const newConversationId = () => Crypto.randomUUID();
const Context = createContext<{
  conversations: Conversation[]; setConversations: Dispatch<SetStateAction<Conversation[]>>;
  activeId: string; setActiveId: Dispatch<SetStateAction<string>>;
  sendingConversationId: string | null;
  historyLoading: boolean; historyError: string | null; reloadHistory: () => Promise<void>;
  sendMessage: (conversationId: string, message: string, retryId?: string) => Promise<void>;
} | null>(null);

function localConversation(name?: string): Conversation {
  const id = newConversationId();
  return {
    id, title: 'New chat', preview: 'Start a conversation with Ask COVID AI', updatedAt: 'Now',
    messages: [{ id: `greeting-${id}`, role: 'assistant', text: `Hi ${name?.trim().split(/\s+/)[0] || 'there'}! How can I help you with COVID-19 today?` }],
  };
}

// Chat text is stored by Laravel/PostgreSQL and reloaded for the authenticated user.
export function ChatProvider({ children }: PropsWithChildren) {
  const { user } = useAuth();
  const userName = user?.name;
  const [conversations, setConversations] = useState<Conversation[]>(() => [localConversation(user?.name)]);
  const [activeId, setActiveId] = useState(conversations[0].id);
  const [sendingConversationId, setSendingConversationId] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const requestRef = useRef<Promise<void> | null>(null);

  const reloadHistory = useCallback(async () => {
    setHistoryLoading(true); setHistoryError(null);
    try {
      const stored = await listChatConversations();
      if (stored.length > 0) {
        const firstName = userName?.trim().split(/\s+/)[0] || 'there';
        const loaded: Conversation[] = stored.map((conversation) => ({
          ...conversation,
          messages: [
            { id: `greeting-${conversation.id}`, role: 'assistant', text: `Hi ${firstName}! How can I help you with COVID-19 today?` },
            ...conversation.messages,
          ],
        }));
        setConversations(loaded);
        setActiveId((current) => loaded.some((conversation) => conversation.id === current) ? current : loaded[0].id);
      }
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : 'Conversation history could not be loaded.');
    } finally {
      setHistoryLoading(false);
    }
  }, [userName]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) return reloadHistory(); });
    return () => { active = false; };
  }, [reloadHistory]);

  async function sendMessage(conversationId: string, rawMessage: string, retryId?: string) {
    const message = rawMessage.trim();
    if (!message || requestRef.current) return;
    if (message.length > 2000) throw new Error('Please keep messages under 2,000 characters.');
    const timestamp = Date.now();
    const userMessage: ChatMessage = { id: `user-${timestamp}`, role: 'user', text: message };
    const currentConversation = conversations.find((conversation) => conversation.id === conversationId);
    const nextTitle = currentConversation?.title === 'New chat'
      ? message.split(/\s+/).slice(0, 6).join(' ')
      : currentConversation?.title || message.split(/\s+/).slice(0, 6).join(' ');
    setConversations((current) => current.map((conversation) => {
      if (conversation.id !== conversationId) return conversation;
      return {
        ...conversation,
        title: nextTitle,
        preview: message,
        updatedAt: 'Now',
        messages: retryId ? conversation.messages.filter((item) => item.id !== retryId) : [...conversation.messages, userMessage],
      };
    }));
    setSendingConversationId(conversationId);

    const request = (async () => {
      try {
        const response = await sendChatMessage(message, conversationId, nextTitle, userMessage.id);
        const assistantMessage: ChatMessage = {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: response.answer,
          sources: response.sources,
        };
        setConversations((current) => current.map((conversation) => conversation.id === conversationId
          ? { ...conversation, preview: response.answer, updatedAt: 'Now', messages: [...conversation.messages, assistantMessage] }
          : conversation));
      } catch (error) {
        const text = error instanceof Error ? error.message : 'The AI service is unavailable. Please try again.';
        setConversations((current) => current.map((conversation) => conversation.id === conversationId
          ? { ...conversation, messages: [...conversation.messages, { id: `assistant-error-${Date.now()}`, role: 'assistant', text, retryMessage: message }] }
          : conversation));
      } finally {
        requestRef.current = null;
        setSendingConversationId(null);
      }
    })();
    requestRef.current = request;
    await request;
  }

  return <Context.Provider value={{ conversations, setConversations, activeId, setActiveId, sendingConversationId, historyLoading, historyError, reloadHistory, sendMessage }}>{children}</Context.Provider>;
}

export function useChat() {
  const value = useContext(Context);
  if (!value) throw new Error('ChatProvider is required');
  return value;
}

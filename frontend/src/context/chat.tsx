import { createContext, useContext, useState, type Dispatch, type SetStateAction, type PropsWithChildren } from 'react';
import * as Crypto from 'expo-crypto';
import { useAuth } from './auth';
import type { ChatSource } from '@/services/chat-api';

export type ChatMessage = { id: string; role: 'assistant' | 'user'; text: string; sources?: ChatSource[]; retryMessage?: string };
export type Conversation = { id: string; title: string; preview: string; updatedAt: string; messages: ChatMessage[] };
export const newConversationId = () => Crypto.randomUUID();
const Context = createContext<{
  conversations: Conversation[]; setConversations: Dispatch<SetStateAction<Conversation[]>>;
  activeId: string; setActiveId: Dispatch<SetStateAction<string>>;
} | null>(null);

// Chat text stays in memory and is discarded on logout; never persisted unencrypted.
export function ChatProvider({ children }: PropsWithChildren) {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>(() => [{
    id: newConversationId(), title: 'New chat', preview: 'Start a conversation with Ask COVID AI', updatedAt: 'Now',
    messages: [{ id: 'greeting', role: 'assistant', text: `Hi ${user?.name.trim().split(/\s+/)[0] || 'there'}! How can I help you with COVID-19 today?` }],
  }]);
  const [activeId, setActiveId] = useState(conversations[0].id);
  return <Context.Provider value={{ conversations, setConversations, activeId, setActiveId }}>{children}</Context.Provider>;
}

export function useChat() {
  const value = useContext(Context);
  if (!value) throw new Error('ChatProvider is required');
  return value;
}

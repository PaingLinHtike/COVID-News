const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const { loadSource } = require('./load-source.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;

test('AI request remains owned by ChatProvider while screen content changes', async () => {
  let resolveRequest;
  let latest;
  const response = new Promise((resolve) => { resolveRequest = resolve; });
  const { ChatProvider, useChat } = loadSource('src/context/chat.tsx', {
    'expo-crypto': { randomUUID: () => 'conversation-1' },
    './auth': { useAuth: () => ({ user: { id: 1, name: 'Tester' } }) },
    '@/services/chat-api': { sendChatMessage: () => response, listChatConversations: async () => [] },
  });
  function Probe({ screen }) { latest = useChat(); return React.createElement('Screen', { name: screen }); }
  let renderer;
  await act(async () => { renderer = create(React.createElement(ChatProvider, null, React.createElement(Probe, { screen: 'ask' }))); });
  let pending;
  act(() => { pending = latest.sendMessage('conversation-1', 'What are the symptoms?'); });
  assert.equal(latest.sendingConversationId, 'conversation-1');

  // Simulate navigating away while keeping the authenticated provider mounted.
  act(() => renderer.update(React.createElement(ChatProvider, null, React.createElement(Probe, { screen: 'home' }))));
  assert.equal(latest.sendingConversationId, 'conversation-1');
  await act(async () => { resolveRequest({ answer: 'Fever and cough.', sources: [] }); await pending; });
  assert.equal(latest.sendingConversationId, null);
  assert.equal(latest.conversations[0].messages.at(-1).text, 'Fever and cough.');
  act(() => renderer.unmount());
});

test('stored conversation history is restored for the signed-in user', async () => {
  let latest;
  const { ChatProvider, useChat } = loadSource('src/context/chat.tsx', {
    'expo-crypto': { randomUUID: () => 'new-conversation' },
    './auth': { useAuth: () => ({ user: { id: 7, name: 'Paing Lin' } }) },
    '@/services/chat-api': {
      listChatConversations: async () => [{
        id: 'stored-conversation', title: 'Symptoms', preview: 'Fever and cough.', updatedAt: 'Previously',
        messages: [
          { id: 'stored-1', role: 'user', text: 'What are the symptoms?' },
          { id: 'stored-2', role: 'assistant', text: 'Fever and cough.', sources: [] },
        ],
      }],
      sendChatMessage: async () => { throw new Error('not used'); },
    },
  });
  function Probe() { latest = useChat(); return React.createElement('Screen'); }
  let renderer;
  await act(async () => { renderer = create(React.createElement(ChatProvider, null, React.createElement(Probe))); });
  assert.equal(latest.historyLoading, false);
  assert.equal(latest.conversations[0].id, 'stored-conversation');
  assert.equal(latest.conversations[0].messages[0].text, 'Hi Paing! How can I help you with COVID-19 today?');
  assert.equal(latest.conversations[0].messages.at(-1).text, 'Fever and cough.');
  act(() => renderer.unmount());
});

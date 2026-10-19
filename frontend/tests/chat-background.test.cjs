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
    './auth': { useAuth: () => ({ user: { name: 'Tester' } }) },
    '@/services/chat-api': { sendChatMessage: () => response },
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

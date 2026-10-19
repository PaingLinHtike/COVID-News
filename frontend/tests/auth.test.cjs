const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const { loadSource } = require('./load-source.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;
const { ApiError } = loadSource('src/services/http-client.ts');
const account = { id: 1, name: 'Tester', email: 'test@example.com', email_verified_at: null };

async function fixture({ token = null, restoreFailure, loginFailure } = {}) {
  let stored = token, cleared = 0, latest;
  const api = { token: null, setSession(value) { this.token = value; }, request: async () => ({ message: 'Signed out' }) };
  const sessionStorage = { read: async () => stored, save: async (value) => { stored = value; }, clear: async () => { stored = null; cleared++; } };
  const authApi = { currentUser: async () => { if (restoreFailure) throw restoreFailure; return account; }, authenticate: async () => { if (loginFailure) throw loginFailure; return { token: 'new-token', user: account }; } };
  const { AuthProvider, useAuth } = loadSource('src/context/auth.tsx', {
    '@/services/api': { api }, '@/services/auth-api': authApi,
    '@/services/http-client': { ApiError }, '@/services/session-storage': { sessionStorage },
  });
  function Probe() { latest = useAuth(); return null; }
  let renderer;
  await act(async () => { renderer = create(React.createElement(AuthProvider, null, React.createElement(Probe))); });
  return { get auth() { return latest; }, get stored() { return stored; }, get cleared() { return cleared; }, api, sessionStorage, dispose: () => act(() => renderer.unmount()) };
}

test('invalid credentials never create a frontend session', async () => {
  const f = await fixture({ loginFailure: new ApiError('Wrong credentials', 422) });
  await act(async () => { await assert.rejects(f.auth.login('test@example.com', 'bad', true)); });
  assert.equal(f.auth.user, null); assert.equal(f.stored, null);
  f.dispose();
});
test('remembered login saves token, logout revokes and clears it', async () => {
  const f = await fixture();
  await act(async () => { await f.auth.login('test@example.com', 'Password1', true); });
  assert.equal(f.auth.user.id, 1); assert.equal(f.stored, 'new-token');
  await act(async () => { await f.auth.signOut(); });
  assert.equal(f.auth.user, null); assert.equal(f.stored, null); assert.equal(f.api.token, null);
  // A late profile-save response must never reopen protected routes after logout.
  act(() => f.auth.updateUser(account));
  assert.equal(f.auth.user, null);
  f.dispose();
});
test('unchecked remember me uses memory only', async () => {
  const f = await fixture();
  await act(async () => { await f.auth.login('test@example.com', 'Password1', false); });
  assert.equal(f.auth.user.id, 1); assert.equal(f.stored, null);
  f.dispose();
});
test('restart validates a saved token before restoring user', async () => {
  const f = await fixture({ token: 'saved' });
  assert.equal(f.auth.loading, false); assert.equal(f.auth.user.id, 1);
  f.dispose();
});
test('expired token is cleared; offline restore preserves it and blocks access with retry', async () => {
  const expired = await fixture({ token: 'saved', restoreFailure: new ApiError('Expired', 401) });
  assert.equal(expired.auth.user, null); assert.equal(expired.stored, null);
  expired.dispose();
  const offline = await fixture({ token: 'saved', restoreFailure: new ApiError('Offline') });
  assert.equal(offline.auth.user, null); assert.equal(offline.stored, 'saved'); assert.equal(offline.auth.restoreError, 'Offline');
  offline.dispose();
});
test('storage failure never silently claims remembered sign-in succeeded', async () => {
  const f = await fixture();
  f.sessionStorage.save = async () => { throw new Error('Disk full'); };
  await act(async () => { await assert.rejects(f.auth.login('test@example.com', 'Password1', true), /securely/); });
  assert.equal(f.auth.user, null); assert.equal(f.api.token, null);
  f.dispose();
});

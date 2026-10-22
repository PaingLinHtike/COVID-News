const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./load-source.cjs');
const { createHttpClient, ApiError } = loadSource('src/services/http-client.ts');
const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });

test('authenticated requests send a token and JSON headers', async () => {
  const api = createHttpClient('http://localhost/api/');
  api.setSession('token');
  global.fetch = async (url, options) => {
    assert.equal(url, 'http://localhost/api/chat');
    assert.equal(options.headers.Authorization, 'Bearer token');
    assert.equal(options.headers.Accept, 'application/json');
    return new Response('{"answer":"ok"}');
  };
  assert.deepEqual(await api.request('/chat'), { answer: 'ok' });
});

for (const body of ['null', '', '<br>Deprecated</br>{"answer":"ok"}', '[]']) {
  test(`invalid JSON/envelope is rejected before callers read answer: ${body}`, async () => {
    global.fetch = async () => new Response(body);
    await assert.rejects(createHttpClient('http://localhost').request('/chat'), ApiError);
  });
}

test('401 invalidates the active session, but late old-token errors do not sign out a new user', async () => {
  let resolve;
  let expired = 0;
  const api = createHttpClient('http://localhost');
  api.setSession('old', () => expired++);
  global.fetch = () => new Promise((done) => { resolve = done; });
  const pending = api.request('/auth/me');
  api.setSession('new', () => expired++);
  resolve(new Response('{"message":"Expired"}', { status: 401 }));
  await assert.rejects(pending);
  assert.equal(expired, 0);
  global.fetch = async () => new Response('{"message":"Expired"}', { status: 401 });
  await assert.rejects(api.request('/auth/me'));
  assert.equal(expired, 1);
});

test('a suspended-account response signs out with the server message', async () => {
  let notice = null;
  const api = createHttpClient('http://localhost');
  api.setSession('token', (message) => { notice = message; });
  global.fetch = async () => new Response('{"message":"Your account has been suspended.","code":"ACCOUNT_SUSPENDED"}', { status: 401 });
  await assert.rejects(api.request('/auth/me'), /suspended/);
  assert.equal(notice, 'Your account has been suspended.');
});

test('validation, offline and timeout failures have actionable messages', async () => {
  const api = createHttpClient('http://localhost');
  global.fetch = async () => new Response('{"errors":{"email":["Wrong credentials"]}}', { status: 422 });
  await assert.rejects(api.request('/auth/login'), (error) => {
    assert.match(error.message, /Wrong credentials/);
    assert.equal(error.field, 'email');
    return true;
  });
  global.fetch = async () => { throw new TypeError('Network request failed'); };
  await assert.rejects(api.request('/chat'), /Check your connection/);
  global.fetch = (_, options) => new Promise((_, reject) => { options.signal.addEventListener('abort', () => reject(new Error('abort'))); });
  await assert.rejects(api.request('/chat', {}, 5), /took too long/);
});

test('chat parser rejects null/missing answers and removes unsafe source URLs', () => {
  const { parseChatResponse } = loadSource('src/services/chat-api.ts', { './api': { api: {} } });
  for (const value of [null, {}, { answer: '' }]) assert.throws(() => parseChatResponse(value));
  const result = parseChatResponse({ answer: 'OK', session_id: 'a', retrieval_query: 'q', sources: [{ title: 'Bad', url: 'javascript:alert(1)' }, { title: 'Good', url: 'https://example.com' }] });
  assert.equal(result.sources[0].url, null);
  assert.equal(result.sources[1].url, 'https://example.com');
});

test('sample search filters categories and handles zero results; invalid article IDs are not substituted', () => {
  const { searchArticles, resolveArticle } = loadSource('src/constants/articles.ts');
  assert.ok(searchArticles('booster').length > 0);
  assert.equal(searchArticles('xyz-no-match').length, 0);
  assert.ok(searchArticles('', 'Research').every((item) => item.category === 'Research'));
  assert.equal(resolveArticle('missing'), undefined);
});

test('statistics periods use distinct chart samples', () => {
  const { periodSamples } = loadSource('src/constants/statistics.ts');
  assert.equal(Object.keys(periodSamples).length, 4);
  assert.equal(new Set(Object.values(periodSamples).map((sample) => JSON.stringify(sample.values))).size, 4);
});


const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./load-source.cjs');
const React = require('react');
const { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
const article = { id: '22222222-2222-4222-8222-222222222222', slug: 'test', title: 'Fictional study', canonical_url: 'https://example.org/a', approved_at: '2026-01-02T00:00:00Z', source: { id: 1, name: 'Example' }, categories: [] };

test('news parser rejects broken responses and excludes unsafe image URLs', () => {
  const news = loadSource('src/services/news-api.ts', { './api': { api: {} } });
  for (const value of [null, {}, { ...article, canonical_url: 'javascript:alert(1)' }]) assert.throws(() => news.parseArticle(value));
  assert.equal(news.parseArticle({ ...article, image_url: 'file:///private' }).image_url, null);
  assert.equal(news.parseArticle(article).published_at, null);
  assert.throws(() => news.parseArticlePage({ data: [article], meta: null }));
});

test('old sample bookmark IDs never cause an unfiltered news request', async () => {
  const paths = [];
  const news = loadSource('src/services/news-api.ts', { './api': { api: { request: async (path) => { paths.push(path); return { data: [article], meta: { page: 1, last_page: 1, total: 1 } }; } } } });
  assert.deepEqual(await news.fetchSavedArticles(['sample-vaccine']), []);
  assert.equal(paths.length, 0);
  assert.equal((await news.fetchSavedArticles([article.id])).length, 1);
  assert.match(paths[0], /ids=22222222/);
});

test('changing a news query cancels stale results and pagination keeps unique articles', async () => {
  const pending = [];
  const hooks = loadSource('src/hooks/use-news.ts', {
    'expo-router': { useFocusEffect: (effect) => React.useEffect(effect, [effect]) },
    '@/services/news-api': { fetchArticles: (query, page, signal) => new Promise((resolve) => pending.push({ query, page, signal, resolve })) },
  });
  let state;
  function Harness({ query }) { state = hooks.useArticleFeed(query); return null; }
  let renderer;
  await act(async () => { renderer = create(React.createElement(Harness, { query: 'old' })); });
  await act(async () => renderer.update(React.createElement(Harness, { query: 'new' })));
  assert.equal(pending[0].signal.aborted, true);
  await act(async () => pending[1].resolve({ data: [article], meta: { page: 1, last_page: 2, total: 2 } }));
  await act(async () => pending[0].resolve({ data: [{ ...article, id: 'stale' }], meta: { page: 1, last_page: 1, total: 1 } }));
  assert.equal(state.page.data[0].id, article.id);
  await act(async () => state.loadMore());
  assert.equal(pending[2].page, 2);
  await act(async () => pending[2].resolve({ data: [article, { ...article, id: 'newer' }], meta: { page: 2, last_page: 2, total: 2 } }));
  assert.equal(state.page.data.length, 2);
  act(() => renderer.unmount());
  assert.equal(pending[2].signal.aborted, true);
});

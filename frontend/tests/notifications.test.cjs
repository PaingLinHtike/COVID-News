const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./load-source.cjs');

const payload = {
  data: [{
    id: 7,
    type: 'article_indexed',
    title: 'Article added to Ask COVID AI',
    message: 'A test article can now be used by the chatbot.',
    article_id: '22222222-2222-4222-8222-222222222222',
    read_at: null,
    created_at: '2026-10-22T00:00:00Z',
  }],
  meta: { page: 1, last_page: 1, total: 1, unread_count: 1 },
};

test('notification parser accepts the API response and rejects broken data', () => {
  const service = loadSource('src/services/notification-api.ts', { './api': { api: {} } });
  const page = service.parseNotificationPage(payload);
  assert.equal(page.data[0].articleId, payload.data[0].article_id);
  assert.equal(page.meta.unreadCount, 1);
  assert.throws(() => service.parseNotificationPage({ data: [], meta: {} }));
  assert.throws(() => service.parseNotificationPage({ ...payload, data: [{ ...payload.data[0], type: 'unsafe' }] }));
});

test('notification requests use the protected inbox routes', async () => {
  const requests = [];
  const service = loadSource('src/services/notification-api.ts', {
    './api': { api: { request: async (path, options) => { requests.push({ path, options }); return payload; } } },
  });
  await service.fetchNotifications(1);
  await service.markNotificationRead(7);
  await service.markAllNotificationsRead();
  assert.deepEqual(requests.map((request) => request.path), [
    '/notifications?per_page=1',
    '/notifications/7/read',
    '/notifications/read-all',
  ]);
  assert.equal(requests[1].options.method, 'PATCH');
  assert.equal(requests[2].options.method, 'PATCH');
});

test('each built-in Explore category has its own artwork mapping', () => {
  const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/components/category-artwork.tsx'), 'utf8');
  for (const slug of ['vaccines', 'variants', 'treatments', 'research', 'public-health', 'long-covid', 'prevention']) {
    assert.match(source, new RegExp(`['\"]?${slug}['\"]?\\s*:`));
  }
  assert.equal(new Set([...source.matchAll(/colors:\s*\['(#[A-Fa-f0-9]+)',\s*'(#[A-Fa-f0-9]+)'\]/g)].map((match) => match[0])).size, 8);
});

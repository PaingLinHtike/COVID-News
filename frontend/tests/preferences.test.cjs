const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const { loadSource } = require('./load-source.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;

test('preferences persist, rapid writes merge, users are isolated, and failed writes do not change state', async () => {
  const disk = new Map();
  let userId = 1, latest, failWrites = false;
  const storage = {
    getItem: async (key) => disk.get(key) ?? null,
    setItem: async (key, value) => { if (failWrites) throw new Error('full'); disk.set(key, value); },
  };
  const { PreferencesProvider, usePreferences } = loadSource('src/context/preferences.tsx', {
    '@react-native-async-storage/async-storage': storage,
    'react-native': { ActivityIndicator: 'Spinner', View: 'View' },
    '@/components/covid-ui': { AppText: 'Text', palette: {} },
    '@/components/account-form': { FormButton: 'Button' },
    './auth': { useAuth: () => ({ user: { id: userId }, signOut: async () => {} }) },
  });
  function Probe() { latest = usePreferences(); return null; }
  let renderer;
  async function mount() { await act(async () => { renderer = create(React.createElement(PreferencesProvider, null, React.createElement(Probe))); }); }
  await mount();
  await act(async () => {
    await Promise.all([
      latest.update((old) => ({ ...old, notifications: { ...old.notifications, digest: true } })),
      latest.update((old) => ({ ...old, profile: { ...old.profile, region: 'Asia' } })),
      latest.update((old) => ({ ...old, saved: { 'vaccines-1': 100 } })),
    ]);
  });
  assert.equal(latest.preferences.notifications.digest, true);
  assert.equal(latest.preferences.profile.region, 'Asia');
  assert.equal(latest.preferences.saved['vaccines-1'], 100);
  act(() => renderer.unmount());
  await mount();
  assert.equal(latest.preferences.notifications.digest, true);
  failWrites = true;
  await act(async () => { await assert.rejects(latest.update((old) => ({ ...old, saved: {} }))); });
  assert.equal(latest.preferences.saved['vaccines-1'], 100);
  act(() => renderer.unmount());
  userId = 2; failWrites = false;
  await mount();
  assert.deepEqual(latest.preferences.saved, {});
  assert.equal(latest.preferences.notifications.digest, false);
  act(() => renderer.unmount());
});

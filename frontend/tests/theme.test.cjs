const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const { loadSource } = require('./load-source.cjs');

global.IS_REACT_ACT_ENVIRONMENT = true;

test('theme follows the device by default and persists an explicit choice', async () => {
  const values = new Map();
  const storage = {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
  };
  const themeModule = loadSource('src/context/theme.tsx', {
    '@react-native-async-storage/async-storage': { __esModule: true, default: storage },
    'react-native': {
      StyleSheet: { flatten: (style) => style },
      useColorScheme: () => 'dark',
    },
  });
  let current;
  function Probe() {
    current = themeModule.useAppTheme();
    return React.createElement('Probe', { mode: current.mode, resolvedMode: current.resolvedMode });
  }
  let renderer;
  await act(async () => {
    renderer = create(React.createElement(themeModule.ThemeProvider, null, React.createElement(Probe)));
  });

  assert.equal(current.mode, 'system');
  assert.equal(current.resolvedMode, 'dark');
  assert.equal(current.palette.bg, themeModule.darkPalette.bg);

  await act(async () => current.setMode('light'));
  assert.equal(current.mode, 'light');
  assert.equal(current.resolvedMode, 'light');
  assert.equal(values.get('covid.theme.v1'), 'light');
  assert.equal(current.palette.surface, themeModule.lightPalette.surface);
  act(() => renderer.unmount());
});

test('dark theme maps shared light colors without changing white icon color', () => {
  const themeModule = loadSource('src/context/theme.tsx', {
    '@react-native-async-storage/async-storage': { __esModule: true, default: {} },
    'react-native': { StyleSheet: { flatten: (style) => style }, useColorScheme: () => 'light' },
  });
  assert.equal(themeModule.resolveThemeColor('#F8FAFC', themeModule.darkPalette, 'backgroundColor'), themeModule.darkPalette.bg);
  assert.equal(themeModule.resolveThemeColor('#FFFFFF', themeModule.darkPalette, 'backgroundColor'), themeModule.darkPalette.surface);
  assert.equal(themeModule.resolveThemeColor('#FFFFFF', themeModule.darkPalette, 'color'), '#FFFFFF');
  assert.equal(themeModule.resolveThemeColor('#142D4E', themeModule.darkPalette, 'color'), themeModule.darkPalette.navy);
  assert.equal(themeModule.resolveThemeColor('#142D4E', themeModule.darkPalette, 'backgroundColor'), themeModule.darkPalette.accentNavy);
});

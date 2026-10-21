const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const { loadSource } = require('./load-source.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;
const native = { View: 'View', Pressable: 'Pressable', StatusBar: 'StatusBar', ActivityIndicator: 'ActivityIndicator', StyleSheet: { create: (value) => value } };
const theme = { mode: 'light', resolvedMode: 'light', palette: {}, setMode: async () => {} };
const ui = { AppText: 'AppText', AppIcon: 'AppIcon', palette: {}, useAppTheme: () => theme };
const passThrough = ({ children }) => children;

test('route guards expose auth first, then onboarding, and remove all private screens on logout', async () => {
  let user = null, onboarded = false;
  function Stack({ children }) { return React.createElement('Stack', null, children); }
  Stack.Screen = 'Screen';
  Stack.Protected = ({ guard, children }) => guard ? children : null;
  const mocks = {
    'react-native': native, 'expo-router': { Stack }, 'expo-font': { useFonts: () => [true, null] },
    'expo-splash-screen': { preventAutoHideAsync() {}, hideAsync() {} },
    '@/components/covid-ui': ui, '@/components/account-form': { FormButton: 'FormButton' },
    '@/context/theme': { ThemeProvider: passThrough, useAppTheme: () => theme },
    '@/context/auth': { AuthProvider: passThrough, useAuth: () => ({ user, loading: false }) },
    '@/context/preferences': { PreferencesProvider: passThrough, usePreferences: () => ({ preferences: { onboardingComplete: onboarded } }) },
    '@/context/chat': { ChatProvider: passThrough },
  };
  for (const weight of ['400Regular', '500Medium', '600SemiBold', '700Bold', '800ExtraBold']) mocks[`@expo-google-fonts/inter/${weight}`] = {};
  const Root = loadSource('src/app/_layout.tsx', mocks).default;
  let renderer;
  await act(async () => { renderer = create(React.createElement(Root)); });
  const routes = () => renderer.root.findAllByType('Screen').map((screen) => screen.props.name);
  assert.deepEqual(routes(), ['index', 'sign-in', 'sign-up']);
  user = { id: 1 };
  await act(async () => renderer.update(React.createElement(Root)));
  assert.deepEqual(routes(), ['index', 'onboarding']);
  onboarded = true;
  await act(async () => renderer.update(React.createElement(Root)));
  for (const route of ['home', 'profile', 'saved', 'ask', 'edit-profile', 'search', 'notifications', 'article', 'statistics', 'category/[slug]']) assert.ok(routes().includes(route), route);
  assert.equal(routes().includes('sign-in'), false);
  user = null;
  await act(async () => renderer.update(React.createElement(Root)));
  assert.deepEqual(routes(), ['index', 'sign-in', 'sign-up']);
  act(() => renderer.unmount());
});

test('sign-up blocks mismatched confirmation, disables submission while pending, and shows a retryable error', async () => {
  let calls = 0, rejectRequest;
  const forms = Object.fromEntries(['BackButton', 'FormButton', 'FormCheckbox', 'FormField', 'FormNotice', 'FormScreen'].map((name) => [name, name]));
  forms.isEmail = (value) => /^[^@]+@[^@]+\.[^@]+$/.test(value);
  const SignUp = loadSource('src/app/sign-up.tsx', {
    'react-native': native, 'expo-router': { router: {} }, '@/components/covid-ui': ui, '@/components/account-form': forms,
    '@/context/theme': { useThemedStyles: (styles) => styles },
    '@/context/auth': { useAuth: () => ({ register: () => { calls++; return new Promise((_, reject) => { rejectRequest = reject; }); } }) },
  }).default;
  let renderer;
  await act(async () => { renderer = create(React.createElement(SignUp)); });
  function field(label) { return renderer.root.findAllByType('FormField').find((item) => item.props.label === label); }
  const button = () => renderer.root.findByType('FormButton');
  act(() => {
    field('Full name').props.onChangeText('Tester'); field('Email').props.onChangeText('test@example.com');
    field('Password').props.onChangeText('Password123'); field('Confirm password').props.onChangeText('Different123');
    renderer.root.findByType('FormCheckbox').props.onChange();
  });
  await act(async () => button().props.onPress());
  assert.equal(calls, 0); assert.match(field('Confirm password').props.error, /match/);
  act(() => field('Confirm password').props.onChangeText('Password123'));
  await act(async () => button().props.onPress());
  assert.equal(calls, 1); assert.equal(button().props.loading, true);
  await act(async () => { rejectRequest(new Error('Server unavailable')); });
  assert.equal(button().props.loading, false); assert.match(button().props.title, /Retry/);
  assert.ok(renderer.root.findAllByType('AppText').some((item) => item.props.children === 'Server unavailable'));
  act(() => renderer.unmount());
});

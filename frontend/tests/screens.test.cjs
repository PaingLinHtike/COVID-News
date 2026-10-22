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

test('sign-in shows field-specific errors and replaces social login with administrator support', async () => {
  const { ApiError } = loadSource('src/services/http-client.ts');
  const forms = Object.fromEntries(['FormButton', 'FormCheckbox', 'FormField', 'FormNotice', 'FormScreen'].map((name) => [name, name]));
  forms.isEmail = (value) => /^[^@]+@[^@]+\.[^@]+$/.test(value);
  const previousSupportEmail = process.env.EXPO_PUBLIC_SUPPORT_EMAIL;
  process.env.EXPO_PUBLIC_SUPPORT_EMAIL = 'support@example.org';
  let openedUrl = null;
  const SignIn = loadSource('src/app/sign-in.tsx', {
    'react-native': { ...native, Linking: { openURL: async (url) => { openedUrl = url; } } },
    'expo-image': { Image: 'Image' }, 'expo-router': { router: {} },
    '@/assets/images/covid-logo.png': {},
    '@/components/account-form': forms, '@/components/covid-ui': ui,
    '@/context/theme': { useThemedStyles: (styles) => styles },
    '@/context/auth': { useAuth: () => ({ notice: null, login: async () => { throw new ApiError('No user account was found with this email.', 422, 'email'); } }) },
    '@/services/http-client': { ApiError }, '@/services/session-storage': { canRememberSession: true },
  }).default;
  let renderer;
  await act(async () => { renderer = create(React.createElement(SignIn)); });
  const text = renderer.root.findAllByType('AppText').map((item) => item.props.children).filter((value) => typeof value === 'string');
  assert.equal(text.includes('Forgot password?'), false);
  assert.equal(renderer.root.findAllByType('FormButton').some((item) => ['Apple', 'Google'].includes(item.props.title)), false);
  const field = (label) => renderer.root.findAllByType('FormField').find((item) => item.props.label === label);
  act(() => { field('Email').props.onChangeText('admin@example.org'); field('Password').props.onChangeText('Password123'); });
  await act(async () => renderer.root.findAllByType('FormButton').find((item) => item.props.title === 'Sign in').props.onPress());
  assert.equal(field('Email').props.error, 'No user account was found with this email.');
  await act(async () => renderer.root.findAllByType('FormButton').find((item) => item.props.title === 'Contact administrator').props.onPress());
  assert.match(openedUrl, /^mailto:support@example\.org/);
  if (previousSupportEmail === undefined) delete process.env.EXPO_PUBLIC_SUPPORT_EMAIL;
  else process.env.EXPO_PUBLIC_SUPPORT_EMAIL = previousSupportEmail;
  act(() => renderer.unmount());
});

test('saving a notification preference never changes the Sign out button into a loader', async () => {
  let finishSave;
  const Profile = loadSource('src/app/profile.tsx', {
    'react-native': native, 'expo-image': { Image: 'Image' }, 'expo-router': { router: {} },
    '@/components/gradient-background': { GradientBackground: 'GradientBackground' },
    '@/components/covid-ui': { ...ui, Screen: passThrough, useCommonStyles: () => ({ card: {}, pageTitle: {} }) },
    '@/context/profile-preview': { profileInitials: () => 'TU', useProfilePreview: () => ({ profile: { name: 'Test User', email: 'test@example.org', region: 'Global', verified: true } }) },
    '@/context/auth': { useAuth: () => ({ signOut: async () => {} }) },
    '@/context/preferences': { usePreferences: () => ({ preferences: { notifications: { breaking: true, digest: true, statistics: false } }, update: () => new Promise((resolve) => { finishSave = resolve; }) }) },
    '@/components/account-form': { FormButton: 'FormButton' },
    '@/context/theme': { useAppTheme: () => theme, useThemedStyles: (styles) => styles },
  }).default;
  let renderer;
  await act(async () => { renderer = create(React.createElement(Profile)); });
  const signOut = () => renderer.root.findByType('FormButton');
  assert.equal(signOut().props.loading, false);
  await act(async () => { renderer.root.findAllByType('Pressable').find((item) => item.props.accessibilityLabel === 'Breaking news alerts').props.onPress(); });
  assert.equal(signOut().props.title, 'Sign out');
  assert.equal(signOut().props.loading, false);
  assert.equal(signOut().props.disabled, true);
  await act(async () => finishSave());
  assert.equal(signOut().props.disabled, false);
  act(() => renderer.unmount());
});


import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ActivityIndicator, StatusBar, View } from 'react-native';
import { AuthProvider, useAuth } from '@/context/auth';
import { PreferencesProvider, usePreferences } from '@/context/preferences';
import { FormButton } from '@/components/account-form';
import { AppText } from '@/components/covid-ui';
import { ChatProvider } from '@/context/chat';
import { ThemeProvider, useAppTheme } from '@/context/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync();
    }
  }, [loaded, error]);

  if (!loaded && !error) {
    return null;
  }

  return (
    <ThemeProvider><ThemedApplication /></ThemeProvider>
  );
}

function ThemedApplication() {
  const { resolvedMode, palette } = useAppTheme();
  return <View style={{ flex: 1, backgroundColor: palette.bg }}>
    <StatusBar barStyle={resolvedMode === 'dark' ? 'light-content' : 'dark-content'} backgroundColor={palette.bg} />
    <AuthProvider><SessionLayout /></AuthProvider>
  </View>;
}

function SessionLayout() {
  const { user, loading, restoreError, retry, signOut } = useAuth();
  if (loading) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator accessibilityLabel="Restoring session" /></View>;
  if (restoreError) return <View style={{ flex: 1, padding: 24, justifyContent: 'center', gap: 20 }}>
    <AppText accessibilityRole="alert">{restoreError}</AppText>
    <FormButton title="Retry connection" onPress={retry} />
    <FormButton title="Sign out on this device" secondary onPress={() => { void signOut().catch(retry); }} />
  </View>;
  if (user) return <PreferencesProvider key={user.id}><ChatProvider><AuthenticatedNavigator /></ChatProvider></PreferencesProvider>;
  return <Navigator signedIn={false} onboarded={false} />;
}

function AuthenticatedNavigator() {
  const { preferences } = usePreferences();
  return <Navigator signedIn onboarded={preferences.onboardingComplete} />;
}

function Navigator({ signedIn, onboarded }: { signedIn: boolean; onboarded: boolean }) {
  const { palette } = useAppTheme();
  return <Stack screenOptions={{ headerShown: false, animation: 'fade', contentStyle: { backgroundColor: palette.bg } }}>
    <Stack.Screen name="index" />
    <Stack.Protected guard={!signedIn}>
      <Stack.Screen name="sign-in" /><Stack.Screen name="sign-up" />
    </Stack.Protected>
    <Stack.Protected guard={signedIn && !onboarded}><Stack.Screen name="onboarding" /></Stack.Protected>
    <Stack.Protected guard={signedIn && onboarded}>
      <Stack.Screen name="home" /><Stack.Screen name="explore" /><Stack.Screen name="ask" />
      <Stack.Screen name="saved" /><Stack.Screen name="profile" /><Stack.Screen name="edit-profile" />
      <Stack.Screen name="article" /><Stack.Screen name="category/[slug]" /><Stack.Screen name="statistics" />
      <Stack.Screen name="search" /><Stack.Screen name="notifications" />
    </Stack.Protected>
  </Stack>;
}


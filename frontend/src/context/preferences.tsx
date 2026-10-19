import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AppText, palette } from '@/components/covid-ui';
import { FormButton } from '@/components/account-form';
import { isRecord } from '@/services/http-client';
import { useAuth } from './auth';

export type Preferences = {
  onboardingComplete: boolean;
  profile: { phone: string; region: string; language: string; photoUri: string | null };
  notifications: { breaking: boolean; digest: boolean; statistics: boolean };
  saved: Record<string, number>;
};
export const defaults: Preferences = {
  onboardingComplete: false,
  profile: { phone: '', region: 'Global', language: 'English', photoUri: null },
  notifications: { breaking: false, digest: false, statistics: false }, saved: {},
};

function parsePreferences(raw: string | null): Preferences {
  if (!raw) return defaults;
  const value: unknown = JSON.parse(raw);
  if (!isRecord(value) || !isRecord(value.profile) || !isRecord(value.notifications) || !isRecord(value.saved)) throw new Error('Stored preferences are unreadable.');
  const { profile, notifications, saved } = value;
  return {
    onboardingComplete: value.onboardingComplete === true,
    profile: {
      phone: typeof profile.phone === 'string' ? profile.phone : '',
      region: typeof profile.region === 'string' ? profile.region : 'Global',
      language: typeof profile.language === 'string' ? profile.language : 'English',
      photoUri: typeof profile.photoUri === 'string' ? profile.photoUri : null,
    },
    notifications: { breaking: notifications.breaking === true, digest: notifications.digest === true, statistics: notifications.statistics === true },
    saved: Object.fromEntries(Object.entries(saved).filter(([, time]) => typeof time === 'number' && Number.isFinite(time))) as Record<string, number>,
  };
}

const PreferencesContext = createContext<{
  preferences: Preferences; error: string | null;
  update: (change: (previous: Preferences) => Preferences) => Promise<void>;
} | null>(null);

export function PreferencesProvider({ children }: PropsWithChildren) {
  const { user, signOut } = useAuth();
  const key = `covid.preferences.v1.${user?.id ?? 'guest'}`;
  const [preferences, setPreferences] = useState(defaults);
  const current = useRef(defaults);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(key).then((raw) => {
      const loaded = parsePreferences(raw);
      if (active) { current.current = loaded; setPreferences(loaded); setReady(true); }
    }).catch(() => { if (active) setError('Could not load your saved settings. Retry to avoid overwriting them.'); });
    return () => { active = false; };
  }, [key, retry]);

  const update = useCallback((change: (previous: Preferences) => Preferences) => {
    const task = queue.current.catch(() => undefined).then(async () => {
      const next = change(current.current);
      await AsyncStorage.setItem(key, JSON.stringify(next));
      current.current = next; setPreferences(next); setError(null);
    });
    queue.current = task;
    return task.catch(() => {
      const message = 'Changes could not be saved on this device. Please retry.';
      setError(message); throw new Error(message);
    });
  }, [key]);

  if (!ready) return <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 20 }}>
    {error ? <><AppText accessibilityRole="alert">{error}</AppText><FormButton title="Retry" onPress={() => { setError(null); setRetry((value) => value + 1); }} /><FormButton title="Sign out" secondary onPress={() => { void signOut().catch(() => setError('Could not clear session storage. Please retry.')); }} /></> : <ActivityIndicator color={palette.blue} accessibilityLabel="Loading your settings" />}
  </View>;
  return <PreferencesContext.Provider value={{ preferences, update, error }}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error('PreferencesProvider is required');
  return context;
}

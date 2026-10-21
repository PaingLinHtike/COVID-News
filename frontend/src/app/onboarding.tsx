import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText, palette as staticPalette, Screen, useAppTheme, useCommonStyles } from '@/components/covid-ui';
import { usePreferences } from '@/context/preferences';
import { useThemedStyles } from '@/context/theme';

export default function OnboardingScreen() {
  const { palette } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  const commonStyles = useCommonStyles();
  const { update } = usePreferences();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function finish() {
    if (busy) return;
    setBusy(true); setError(null);
    try { await update((previous) => ({ ...previous, onboardingComplete: true })); }
    catch (error) { setError(error instanceof Error ? error.message : 'Please retry.'); }
    finally { setBusy(false); }
  }
  return (
    <Screen contentStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <Image source={require('@/assets/images/covid-logo.png')} style={styles.logo} />
          <AppText weight="bold" style={styles.brandName}>COVID-19 News</AppText>
        </View>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => { void finish(); }}>
          <AppText weight="semibold" color={palette.muted} style={styles.skip}>Skip</AppText>
        </Pressable>
      </View>

      <Image source={require('@/assets/images/covid-onboarding-art.png')} contentFit="contain" accessibilityLabel="Live statistics, AI assistance and breaking news surrounding a protective shield" style={styles.hero} />

      <View style={styles.copy}>
        <AppText weight="extraBold" style={styles.display}>Stay Informed.</AppText>
        <AppText weight="extraBold" color={palette.blue} style={styles.display}>Stay Safe.</AppText>
        <AppText color={palette.muted} style={styles.body}>
          Trusted COVID-19 news, live statistics and an AI assistant, together in one calm and reliable place.
        </AppText>
        <View style={styles.dots}><View style={styles.dotActive} /><View style={styles.dot} /><View style={styles.dot} /></View>
      </View>

      {error ? <AppText accessibilityRole="alert" color={palette.danger}>{error}</AppText> : null}
      <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ busy, disabled: busy }} onPress={() => { void finish(); }} style={({ pressed }) => [styles.primaryButton, pressed && commonStyles.pressed]}>
        <AppText weight="bold" color="white" style={styles.buttonText}>{busy ? 'Saving…' : 'Get Started'}</AppText>
        <AppText color="white" style={styles.arrow}>→</AppText>
      </Pressable>
    </Screen>
  );
}

const baseStyles = StyleSheet.create({
  content: { paddingHorizontal: 24, paddingBottom: 40, gap: 0 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 40, height: 40 },
  brandName: { fontSize: 18, lineHeight: 24 },
  skip: { fontSize: 16 },
  hero: { alignSelf: 'stretch', marginHorizontal: -24, aspectRatio: 786 / 720, marginTop: 18 },
  copy: { marginTop: 24 },
  display: { fontSize: 34, lineHeight: 40, letterSpacing: -1 },
  body: { fontSize: 16, lineHeight: 24, marginTop: 18 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 22 },
  dotActive: { width: 24, height: 6, borderRadius: 3, backgroundColor: staticPalette.blue },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#C6D3E7' },
  primaryButton: { height: 56, borderRadius: 18, backgroundColor: staticPalette.blue, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 20, shadowColor: staticPalette.blue, shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 5 },
  buttonText: { fontSize: 18 },
  arrow: { fontSize: 26, marginLeft: 10 },
});


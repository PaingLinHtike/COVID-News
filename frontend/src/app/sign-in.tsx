import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { FormButton, FormCheckbox, FormField, FormNotice, FormScreen, isEmail } from '@/components/account-form';
import { AppText, useAppTheme } from '@/components/covid-ui';
import { useThemedStyles } from '@/context/theme';
import { useAuth } from '@/context/auth';
import { ApiError } from '@/services/http-client';
import { canRememberSession } from '@/services/session-storage';

export default function SignInScreen() {
  const { palette } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  const { login, notice: sessionNotice } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(canRememberSession);
  const [submitted, setSubmitted] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);

  async function signIn() {
    if (loading) return;
    setSubmitted(true);
    if (!isEmail(email) || !password) return;
    setError(null); setFieldErrors({}); setLoading(true);
    try { await login(email, password, remember); }
    catch (error) {
      if (error instanceof ApiError && (error.field === 'email' || error.field === 'password')) {
        setFieldErrors({ [error.field]: error.message });
      } else {
        setError(error instanceof Error ? error.message : 'Sign-in failed. Please retry.');
      }
    }
    finally { setLoading(false); }
  }

  async function contactAdministrator() {
    const supportEmail = process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim();
    if (!supportEmail) {
      setNotice({ title: 'Contact your administrator', message: 'Support email is not configured yet. Please ask the person who manages your COVID-19 News app for account help.' });
      return;
    }
    const subject = encodeURIComponent('COVID-19 News account support');
    const body = encodeURIComponent(`Hello,\n\nI need help accessing my COVID-19 News account.\nAccount email: ${email.trim() || '(enter your email here)'}\n`);
    try {
      await Linking.openURL(`mailto:${supportEmail}?subject=${subject}&body=${body}`);
    } catch {
      setNotice({ title: 'Could not open email', message: `Please email your administrator directly at ${supportEmail}.` });
    }
  }

  return (
    <FormScreen decoration="signin" top={64}>
      <View style={styles.brand}>
        <Image source={require('@/assets/images/covid-logo.png')} style={styles.logo} />
        <AppText weight="bold" style={styles.brandName}>COVID-19 News</AppText>
      </View>
      <AppText weight="extraBold" style={styles.title}>Welcome back</AppText>
      <AppText color={palette.muted} style={styles.subtitle}>Sign in for trusted COVID-19 news, alerts and your saved stories.</AppText>

      <View style={styles.fields}>
        <FormField label="Email" icon="mail" placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" value={email} onChangeText={(value) => { setEmail(value); setFieldErrors((current) => ({ ...current, email: undefined })); }} error={submitted && !isEmail(email) ? 'Enter a valid email address.' : fieldErrors.email} />
        <FormField label="Password" icon="lock" placeholder="Enter your password" password autoComplete="current-password" value={password} onChangeText={(value) => { setPassword(value); setFieldErrors((current) => ({ ...current, password: undefined })); }} returnKeyType="go" onSubmitEditing={signIn} error={submitted && !password ? 'Enter your password.' : fieldErrors.password} />
      </View>

      <View style={styles.options}>
        <View style={styles.remember}>
          {canRememberSession ? <FormCheckbox label="Keep me signed in" value={remember} onChange={() => setRemember(!remember)} /> : null}
          <AppText color={palette.ink} style={styles.optionText} onPress={canRememberSession ? () => setRemember(!remember) : undefined}>{canRememberSession ? 'Keep me signed in' : 'Web sessions last until this page closes or reloads.'}</AppText>
        </View>
      </View>

      {error || sessionNotice ? <AppText accessibilityRole="alert" color={palette.danger}>{error || sessionNotice}</AppText> : null}
      <FormButton title={loading ? 'Signing in…' : error || fieldErrors.email || fieldErrors.password ? 'Retry sign in' : 'Sign in'} loading={loading} onPress={() => { void signIn(); }} style={styles.submit} />
      <View style={styles.divider}><View style={styles.rule} /><AppText color={palette.muted} style={styles.dividerText}>Need help?</AppText><View style={styles.rule} /></View>
      <View style={styles.supportCard}>
        <View style={styles.supportCopy}>
          <AppText weight="bold" style={styles.supportTitle}>Account support</AppText>
          <AppText color={palette.muted} style={styles.supportText}>Ask your administrator for help with sign-in or account access.</AppText>
        </View>
        <FormButton title="Contact administrator" secondary style={styles.supportButton} onPress={() => { void contactAdministrator(); }} />
      </View>

      <View style={styles.bottom}>
        <AppText color={palette.muted} style={styles.accountText}>
          New to COVID-19 News? <AppText weight="semibold" color={palette.blue} accessibilityRole="link" onPress={() => router.replace('/sign-up')}>Create account</AppText>
        </AppText>
        <AppText color={palette.muted} style={styles.guestText}>An account is required to access the app.</AppText>
      </View>
      {notice ? <FormNotice {...notice} onClose={() => setNotice(null)} /> : null}
    </FormScreen>
  );
}

const baseStyles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 44, height: 44 },
  brandName: { fontSize: 18, lineHeight: 24 },
  title: { fontSize: 34, lineHeight: 40, letterSpacing: -0.8, marginTop: 20 },
  subtitle: { fontSize: 16, lineHeight: 24, marginTop: 12 },
  fields: { gap: 16, marginTop: 20 },
  options: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginTop: 24 },
  remember: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  optionText: { fontSize: 14, lineHeight: 20 },
  submit: { marginTop: 26 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 28, marginBottom: 26 },
  rule: { flex: 1, height: 1, backgroundColor: '#D8E3F2' },
  dividerText: { fontSize: 13, lineHeight: 18 },
  supportCard: { gap: 14 },
  supportCopy: { gap: 4 },
  supportTitle: { fontSize: 15, lineHeight: 21 },
  supportText: { fontSize: 13, lineHeight: 19 },
  supportButton: { minHeight: 54 },
  bottom: { flexGrow: 1, justifyContent: 'flex-end', paddingTop: 54 },
  accountText: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  guest: { alignSelf: 'center', padding: 8, marginTop: 20 },
  guestText: { fontSize: 14, lineHeight: 20 },
});



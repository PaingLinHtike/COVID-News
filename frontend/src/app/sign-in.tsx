import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormButton, FormCheckbox, FormField, FormNotice, FormScreen, isEmail } from '@/components/account-form';
import { AppText, palette } from '@/components/covid-ui';

export default function SignInScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);

  function signIn() {
    setSubmitted(true);
    if (!isEmail(email) || !password) return;
    setNotice({ title: 'Sign-in preview', message: 'This frontend preview is ready for authentication integration. Use Continue as guest to explore the app.' });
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
        <FormField label="Email" icon="mail" placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" value={email} onChangeText={setEmail} error={submitted && !isEmail(email) ? 'Enter a valid email address.' : undefined} />
        <FormField label="Password" icon="lock" placeholder="Enter your password" password autoComplete="current-password" value={password} onChangeText={setPassword} returnKeyType="go" onSubmitEditing={signIn} error={submitted && !password ? 'Enter your password.' : undefined} />
      </View>

      <View style={styles.options}>
        <View style={styles.remember}>
          <FormCheckbox label="Keep me signed in" value={remember} onChange={() => setRemember(!remember)} />
          <AppText color={palette.ink} style={styles.optionText} onPress={() => setRemember(!remember)}>Keep me signed in</AppText>
        </View>
        <Pressable accessibilityRole="button" onPress={() => setNotice({ title: 'Password recovery', message: 'Password reset emails will be available when account services are connected. No reset email has been sent.' })}>
          <AppText weight="semibold" color={palette.blue} style={styles.optionText}>Forgot password?</AppText>
        </Pressable>
      </View>

      <FormButton title="Sign in" onPress={signIn} style={styles.submit} />
      <View style={styles.divider}><View style={styles.rule} /><AppText color={palette.muted} style={styles.dividerText}>or continue with</AppText><View style={styles.rule} /></View>
      <View style={styles.socials}>
        {['Apple', 'Google'].map((provider) => <FormButton key={provider} title={provider} secondary style={styles.socialButton} onPress={() => setNotice({ title: `${provider} sign-in`, message: `${provider} authentication is not connected in this frontend preview.` })} />)}
      </View>

      <View style={styles.bottom}>
        <AppText color={palette.muted} style={styles.accountText}>
          New to COVID-19 News? <AppText weight="semibold" color={palette.blue} accessibilityRole="link" onPress={() => router.push('/sign-up')}>Create account</AppText>
        </AppText>
        <Pressable accessibilityRole="button" onPress={() => router.replace('/home')} style={styles.guest}>
          <AppText weight="bold" color={palette.muted} style={styles.guestText}>Continue as guest</AppText>
        </Pressable>
      </View>
      {notice ? <FormNotice {...notice} onClose={() => setNotice(null)} /> : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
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
  socials: { flexDirection: 'row', gap: 12 },
  socialButton: { flex: 1, minHeight: 54 },
  bottom: { flexGrow: 1, justifyContent: 'flex-end', paddingTop: 54 },
  accountText: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  guest: { alignSelf: 'center', padding: 8, marginTop: 20 },
  guestText: { fontSize: 14, lineHeight: 20 },
});

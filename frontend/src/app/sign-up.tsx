import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BackButton, FormButton, FormCheckbox, FormField, FormNotice, FormScreen, isEmail } from '@/components/account-form';
import { AppIcon, AppText, palette } from '@/components/covid-ui';

export default function SignUpScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  const rules = [password.length >= 8, /\d/.test(password), /[a-z]/.test(password), /[A-Z]/.test(password)];
  const strength = rules.filter(Boolean).length;

  function createAccount() {
    setSubmitted(true);
    if (!name.trim() || !isEmail(email) || strength < 4 || !agreed) return;
    setNotice({ title: 'Account creation preview', message: 'Your form is complete. Creating a real account will be available when authentication is connected. No account or password has been saved.' });
  }

  const requirements = [
    { label: '8+ characters', met: rules[0] },
    { label: 'A number', met: rules[1] },
    { label: 'Upper & lower case', met: rules[2] && rules[3] },
  ];

  return (
    <FormScreen decoration="signup" top={54}>
      <BackButton onPress={() => router.canGoBack() ? router.back() : router.replace('/sign-in')} />
      <AppText weight="extraBold" style={styles.title}>Create your account</AppText>
      <AppText color={palette.muted} style={styles.subtitle}>Personalised news and alerts, saved across your devices.</AppText>

      <View style={styles.fields}>
        <FormField label="Full name" icon="user" placeholder="Your full name" autoComplete="name" autoCapitalize="words" value={name} onChangeText={setName} error={submitted && !name.trim() ? 'Enter your full name.' : undefined} />
        <FormField label="Email" icon="mail" placeholder="you@example.com" keyboardType="email-address" autoComplete="email" autoCapitalize="none" autoCorrect={false} value={email} onChangeText={setEmail} error={submitted && !isEmail(email) ? 'Enter a valid email address.' : undefined} />
        <FormField label="Password" icon="lock" placeholder="Create a password" password autoComplete="new-password" value={password} onChangeText={setPassword} error={submitted && strength < 4 ? 'Use at least 8 characters, a number, and upper and lower case letters.' : undefined} />
      </View>
      <View accessibilityLabel={`Password requirements: ${strength} of 4 met`} style={styles.strength}>
        {[0, 1, 2, 3].map((index) => <View key={index} style={[styles.strengthBar, index < strength && { backgroundColor: strength === 4 ? palette.teal : palette.blue }]} />)}
      </View>
      <View style={styles.requirements}>
        {requirements.map((requirement) => <View key={requirement.label} style={styles.requirement}>
          <AppIcon name={requirement.met ? 'check' : 'plus'} size={16} color={requirement.met ? palette.tealText : palette.muted} />
          <AppText color={requirement.met ? palette.tealText : palette.muted} style={styles.requirementText}>{requirement.label}</AppText>
        </View>)}
      </View>

      <View style={styles.terms}>
        <FormCheckbox value={agreed} onChange={() => setAgreed(!agreed)} label="I agree to the Terms of Service and Privacy Policy" />
        <AppText color={palette.ink} style={styles.termsText}>
          I agree to the <AppText weight="semibold" color={palette.blue} accessibilityRole="link" onPress={() => setNotice({ title: 'Terms of Service', message: 'The published Terms of Service will be linked here when the service launches.' })}>Terms of Service</AppText> and <AppText weight="semibold" color={palette.blue} accessibilityRole="link" onPress={() => setNotice({ title: 'Privacy Policy', message: 'The published Privacy Policy will be linked here when the service launches.' })}>Privacy Policy</AppText>.
        </AppText>
      </View>
      {submitted && !agreed ? <AppText color={palette.danger} accessibilityLiveRegion="polite" style={styles.error}>Please agree to the terms to continue.</AppText> : null}
      <FormButton title="Create account" onPress={createAccount} style={styles.submit} />

      <View style={styles.bottom}>
        <Pressable accessibilityRole="link" onPress={() => router.replace('/sign-in')}>
          <AppText color={palette.muted} style={styles.signIn}>Already have an account? <AppText weight="semibold" color={palette.blue}>Sign in</AppText></AppText>
        </Pressable>
      </View>
      {notice ? <FormNotice {...notice} onClose={() => setNotice(null)} /> : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 32, lineHeight: 39, letterSpacing: -0.8, marginTop: 18 },
  subtitle: { fontSize: 16, lineHeight: 24, marginTop: 10 },
  fields: { gap: 16, marginTop: 16 },
  strength: { flexDirection: 'row', gap: 6, marginTop: 8, paddingRight: 60 },
  strengthBar: { flex: 1, height: 6, borderRadius: 4, backgroundColor: '#DAE4F0' },
  requirements: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6, marginTop: 10 },
  requirement: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  requirementText: { fontSize: 13, lineHeight: 18 },
  terms: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 18 },
  termsText: { flex: 1, fontSize: 14, lineHeight: 20 },
  error: { fontSize: 12, lineHeight: 17, marginTop: 8 },
  submit: { marginTop: 18 },
  bottom: { flexGrow: 1, justifyContent: 'flex-end', paddingTop: 72 },
  signIn: { textAlign: 'center', fontSize: 15, lineHeight: 22 },
});

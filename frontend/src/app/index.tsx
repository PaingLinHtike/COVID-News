import { Redirect } from 'expo-router';
import { useAuth } from '@/context/auth';
import { usePreferences } from '@/context/preferences';

export default function IndexScreen() {
  const { user } = useAuth();
  return user ? <SignedInIndex /> : <Redirect href="/sign-in" />;
}

function SignedInIndex() {
  const { preferences } = usePreferences();
  return <Redirect href={preferences.onboardingComplete ? '/home' : '/onboarding'} />;
}


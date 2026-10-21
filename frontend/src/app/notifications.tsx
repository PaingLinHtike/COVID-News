import { router } from 'expo-router';
import { AppText, Screen, useCommonStyles } from '@/components/covid-ui';
import { BackButton } from '@/components/account-form';
import { StatusPanel } from '@/components/status-panel';
import { usePreferences } from '@/context/preferences';

export default function NotificationsScreen() {
  const commonStyles = useCommonStyles();
  const { preferences } = usePreferences();
  const enabled = Object.values(preferences.notifications).filter(Boolean).length;
  return <Screen activeTab="home">
    <BackButton onPress={() => router.back()} />
    <AppText weight="bold" style={commonStyles.pageTitle}>Notifications</AppText>
    <StatusPanel title="No notifications yet" message={`${enabled} notification preferences enabled. Preferences are saved on this device; live push delivery is not connected yet.`} action="Notification settings" onAction={() => router.push('/profile')} />
  </Screen>;
}

import { View } from 'react-native';
import { useNetworkState } from 'expo-network';
import { AppText, useAppTheme } from './covid-ui';
import { FormButton } from './account-form';

export function StatusPanel({ title, message, action, onAction }: { title: string; message: string; action?: string; onAction?: () => void }) {
  const { palette } = useAppTheme();
  return <View style={{ padding: 20, gap: 12 }}>
    <AppText weight="bold" style={{ fontSize: 20 }}>{title}</AppText>
    <AppText color={palette.muted}>{message}</AppText>
    {action && onAction ? <FormButton title={action} onPress={onAction} /> : null}
  </View>;
}

export function OfflineBanner() {
  const { palette } = useAppTheme();
  const network = useNetworkState();
  if (network.isConnected !== false && network.isInternetReachable !== false) return null;
  return <AppText accessibilityRole="alert" style={{ padding: 12, backgroundColor: palette.amberTint }}>You may be offline. Loading news, saved articles, account details, and AI replies needs a connection. Reconnect and retry.</AppText>;
}

import { View } from 'react-native';
import { useNetworkState } from 'expo-network';
import { AppText, palette } from './covid-ui';
import { FormButton } from './account-form';

export function StatusPanel({ title, message, action, onAction }: { title: string; message: string; action?: string; onAction?: () => void }) {
  return <View style={{ padding: 20, gap: 12 }}>
    <AppText weight="bold" style={{ fontSize: 20 }}>{title}</AppText>
    <AppText color={palette.muted}>{message}</AppText>
    {action && onAction ? <FormButton title={action} onPress={onAction} /> : null}
  </View>;
}

export function OfflineBanner() {
  const network = useNetworkState();
  if (network.isConnected !== false && network.isInternetReachable !== false) return null;
  return <AppText accessibilityRole="alert" style={{ padding: 12, backgroundColor: palette.amberTint }}>You may be offline. Loading news, saved articles, account details, and AI replies needs a connection. Reconnect and retry.</AppText>;
}

import { useState } from 'react';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { GradientBackground } from '@/components/gradient-background';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppIcon, AppText, type IconName, palette as staticPalette, Screen, useCommonStyles } from '@/components/covid-ui';
import { profileInitials, useProfilePreview } from '@/context/profile-preview';
import { useAuth } from '@/context/auth';
import { usePreferences } from '@/context/preferences';
import { FormButton } from '@/components/account-form';
import { useAppTheme, useThemedStyles, type ThemeMode } from '@/context/theme';

export default function ProfileScreen() {
  const { palette, mode, setMode } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  const commonStyles = useCommonStyles();
  const { signOut } = useAuth();
  const { preferences, update } = usePreferences();
  const [pendingAction, setPendingAction] = useState<'notification' | 'theme' | 'signout' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { profile } = useProfilePreview();
  const accountRows: { label: string; value: string; icon: IconName; tint: string; color: string }[] = [
    { label: 'Full name', value: profile.name, icon: 'user', tint: palette.blueTint, color: palette.blue },
    { label: 'Email', value: profile.email, icon: 'mail', tint: palette.tealTint, color: palette.tealText },
    { label: 'Region for statistics', value: profile.region, icon: 'location', tint: palette.blueTint, color: palette.navy },
  ];
  const { breaking, digest, statistics } = preferences.notifications;
  async function toggle(key: keyof typeof preferences.notifications) {
    if (pendingAction) return;
    setPendingAction('notification'); setError(null);
    try { await update((previous) => ({ ...previous, notifications: { ...previous.notifications, [key]: !previous.notifications[key] } })); }
    catch (error) { setError(error instanceof Error ? error.message : 'Could not save preference.'); }
    finally { setPendingAction(null); }
  }
  async function logout() {
    if (pendingAction) return;
    setPendingAction('signout'); setError(null);
    try { await signOut(); }
    catch { setError('Could not clear the saved session. Please retry sign out.'); }
    finally { setPendingAction(null); }
  }
  async function changeTheme(next: ThemeMode) {
    if (pendingAction || next === mode) return;
    setPendingAction('theme'); setError(null);
    try { await setMode(next); }
    catch { setError('Could not save the appearance setting. Please retry.'); }
    finally { setPendingAction(null); }
  }

  return (
    <Screen activeTab="profile">
      <AppText weight="extraBold" style={commonStyles.pageTitle}>Profile</AppText>
      {error ? <AppText accessibilityRole="alert" color={palette.danger}>{error}</AppText> : null}

      <View style={[commonStyles.card, styles.profileCard]}>
        <View style={styles.avatar}>
          <GradientBackground colors={['#2563EB', '#0F9A95']} radius={38} />
          {profile.photoUri ? <Image source={{ uri: profile.photoUri }} style={styles.avatarImage} contentFit="cover" /> : <AppText weight="extraBold" color={palette.onAccent} style={styles.initials}>{profileInitials(profile.name)}</AppText>}
        </View>
        <View style={styles.profileCopy}>
          <AppText weight="extraBold" style={styles.name}>{profile.name}</AppText>
          <AppText color={palette.muted} style={styles.email} numberOfLines={1}>{profile.email}</AppText>
          {profile.verified ? <View style={styles.verifiedPill}>
            <AppIcon name="check" color={palette.tealText} size={17} />
            <AppText weight="bold" color={palette.tealText} style={styles.verifiedText}>Verified account</AppText>
          </View> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Edit profile" onPress={() => router.push('/edit-profile')} style={styles.edit}><AppIcon name="user" /></Pressable>
      </View>

      <AppText weight="bold" color={palette.muted} style={styles.sectionLabel}>APPEARANCE</AppText>
      <View style={[commonStyles.card, styles.appearanceCard]} accessibilityRole="radiogroup">
        {(['system', 'light', 'dark'] as const).map((value) => (
          <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: mode === value, disabled: pendingAction !== null }} disabled={pendingAction !== null}
            onPress={() => { void changeTheme(value); }} style={[styles.themeOption, mode === value && styles.themeOptionActive]}>
            <AppIcon name={value === 'system' ? 'globe' : value === 'dark' ? 'moon' : 'sun'} size={19} color={mode === value ? palette.blue : palette.muted} />
            <AppText weight={mode === value ? 'bold' : 'medium'} color={mode === value ? palette.blue : palette.muted}>{value[0].toUpperCase() + value.slice(1)}</AppText>
          </Pressable>
        ))}
      </View>

      <AppText weight="bold" color={palette.muted} style={styles.sectionLabel}>ACCOUNT INFORMATION</AppText>
      <View style={[commonStyles.card, styles.groupCard]}>
        {accountRows.map((row, index) => (
          <Pressable key={row.label} accessibilityRole="button" onPress={() => router.push('/edit-profile')} style={[styles.row, index < accountRows.length - 1 && styles.rowBorder]}>
            <View style={[styles.rowIcon, { backgroundColor: row.tint }]}><AppIcon name={row.icon} color={row.color} size={22} /></View>
            <View style={styles.rowCopy}>
              <AppText color={palette.muted} style={styles.rowLabel}>{row.label}</AppText>
              <AppText weight="semibold" style={styles.rowValue} numberOfLines={1}>{row.value}</AppText>
            </View>
            <AppIcon name="chevronRight" color={palette.muted} size={22} />
          </Pressable>
        ))}
      </View>

      <AppText weight="bold" color={palette.muted} style={styles.sectionLabel}>NOTIFICATIONS</AppText>
      <AppText color={palette.muted}>Preferences are saved locally. Live push delivery is not connected.</AppText>
      <View style={[commonStyles.card, styles.groupCard]}>
        <NotificationRow
          icon="bell"
          color={palette.danger}
          tint={palette.dangerTint}
          title="Breaking news alerts"
          detail="Major developments as they happen"
          value={breaking}
          disabled={pendingAction !== null}
          onPress={() => { void toggle('breaking'); }}
        />
        <NotificationRow
          icon="article"
          color={palette.blue}
          tint={palette.blueTint}
          title="Daily digest"
          detail="Top stories every morning, 8:00 AM"
          value={digest}
          disabled={pendingAction !== null}
          onPress={() => { void toggle('digest'); }}
        />
        <NotificationRow
          icon="chart"
          color={palette.tealText}
          tint={palette.tealTint}
          title="Statistics updates"
          detail="Weekly summary for your region"
          value={statistics}
          last
          disabled={pendingAction !== null}
          onPress={() => { void toggle('statistics'); }}
        />
      </View>
      <FormButton title="Sign out" loading={pendingAction === 'signout'} disabled={pendingAction !== null && pendingAction !== 'signout'} style={styles.signOutButton} onPress={() => { void logout(); }} />
    </Screen>
  );
}

function NotificationRow({
  icon,
  color,
  tint,
  title,
  detail,
  value,
  last,
  onPress,
  disabled,
}: {
  icon: IconName;
  color: string;
  tint: string;
  title: string;
  detail: string;
  value: boolean;
  last?: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { palette } = useAppTheme();
  const styles = useThemedStyles(baseStyles);
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={title} accessibilityState={{ checked: value, disabled }} disabled={disabled} onPress={onPress} style={[styles.notificationRow, !last && styles.rowBorder]}>
      <View style={[styles.rowIcon, { backgroundColor: tint }]}><AppIcon name={icon} color={color} size={22} /></View>
      <View style={styles.rowCopy}>
        <AppText weight="semibold" style={styles.notificationTitle}>{title}</AppText>
        <AppText color={palette.muted} style={styles.notificationDetail}>{detail}</AppText>
      </View>
      <View style={[styles.toggle, value && styles.toggleOn]}>
        <View style={[styles.toggleThumb, value && styles.toggleThumbOn]} />
      </View>
    </Pressable>
  );
}

const baseStyles = StyleSheet.create({
  profileCard: { minHeight: 118, padding: 15, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 76, height: 76, borderRadius: 38, backgroundColor: staticPalette.blue, experimental_backgroundImage: 'linear-gradient(145deg, #2563EB, #0F9A95)', borderWidth: 4, borderColor: staticPalette.blueTint, alignItems: 'center', justifyContent: 'center' },
  initials: { fontSize: 26 },
  avatarImage: { width: 68, height: 68, borderRadius: 34 },
  profileCopy: { flex: 1, minWidth: 0 },
  name: { fontSize: 20, lineHeight: 26 },
  email: { fontSize: 14, marginTop: 4 },
  verifiedPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 16, backgroundColor: staticPalette.tealTint, paddingHorizontal: 10, paddingVertical: 5, marginTop: 9 },
  verifiedText: { fontSize: 12 },
  edit: { width: 44, height: 44, borderRadius: 15, borderWidth: 1, borderColor: staticPalette.line, alignItems: 'center', justifyContent: 'center' },
  sectionLabel: { fontSize: 13, letterSpacing: 0.4, marginLeft: 4, marginBottom: -10 },
  groupCard: { overflow: 'hidden' },
  appearanceCard: { flexDirection: 'row', padding: 5, gap: 5 },
  themeOption: { flex: 1, minHeight: 48, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  themeOptionActive: { backgroundColor: staticPalette.blueTint, borderWidth: 1, borderColor: staticPalette.blue },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, gap: 14 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: staticPalette.line },
  rowIcon: { width: 37, height: 37, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1, minWidth: 0 },
  rowLabel: { fontSize: 12, lineHeight: 16 },
  rowValue: { fontSize: 15, lineHeight: 20, marginTop: 2 },
  notificationRow: { minHeight: 81, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, gap: 14 },
  notificationTitle: { fontSize: 15, lineHeight: 20 },
  notificationDetail: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  toggle: { width: 49, height: 30, borderRadius: 15, backgroundColor: '#8192AA', padding: 3, justifyContent: 'center' },
  toggleOn: { backgroundColor: staticPalette.blue },
  toggleThumb: { width: 24, height: 24, borderRadius: 12, backgroundColor: staticPalette.surface, shadowColor: staticPalette.navy, shadowOpacity: 0.18, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  toggleThumbOn: { alignSelf: 'flex-end' },
  signOutButton: { backgroundColor: staticPalette.danger },
});



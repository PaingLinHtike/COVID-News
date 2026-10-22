import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppIcon, AppText, Screen, SearchField, SectionTitle, useAppTheme, useCommonStyles } from '@/components/covid-ui';
import { OfflineBanner } from '@/components/status-panel';
import { NewsFeed } from '@/components/news-feed';
import { useProfilePreview } from '@/context/profile-preview';
import { GradientBackground } from '@/components/gradient-background';
import { fetchNotifications } from '@/services/notification-api';

export default function HomeScreen() {
  const { palette } = useAppTheme();
  const commonStyles = useCommonStyles();
  const { profile } = useProfilePreview();
  const [unread, setUnread] = useState(0);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    const refresh = () => fetchNotifications(1, controller.signal).then((page) => setUnread(page.meta.unreadCount)).catch(() => undefined);
    void refresh();
    const timer = setInterval(refresh, 30_000);
    return () => { controller.abort(); clearInterval(timer); };
  }, []));

  return <Screen activeTab="home">
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <AppText color={palette.muted}>{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</AppText>
        <AppText weight="extraBold" style={{ fontSize: 24, marginTop: 4 }} numberOfLines={1}>Hello, {profile.name.trim().split(/\s+/)[0]}</AppText>
      </View>
      <Pressable accessibilityLabel={`Open notifications${unread ? `, ${unread} unread` : ''}`} accessibilityRole="button" onPress={() => router.push('/notifications')} style={{ padding: 12, borderRadius: 24, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line }}>
        <AppIcon name="bell" />
        {unread ? <View style={{ position: 'absolute', right: -4, top: -5, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: palette.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: palette.bg }}><AppText weight="bold" color="#FFFFFF" style={{ fontSize: 10 }}>{unread > 99 ? '99+' : unread}</AppText></View> : null}
      </Pressable>
    </View>
    <SearchField placeholder="Search news, vaccines, variants" controls /><OfflineBanner />
    <SectionTitle title="Trending now" /><NewsFeed horizontal query="section=trending&per_page=5" emptyMessage="No trending stories have been selected yet. Browse the latest news below." />
    <Pressable accessibilityRole="button" onPress={() => router.push('/statistics')} style={[commonStyles.card, { padding: 16, minHeight: 92, backgroundColor: palette.accentNavy, flexDirection: 'row', alignItems: 'center', gap: 14 }]}>
      <GradientBackground colors={['#142D4E', '#24599B']} radius={22} />
      <View style={{ padding: 12, borderRadius: 16, backgroundColor: '#FFFFFF1F' }}><AppIcon name="chart" color="white" /></View>
      <View style={{ flex: 1 }}><AppText weight="bold" color="white" style={{ fontSize: 17 }}>Global statistics</AppText><AppText color="#D5E3FA" style={{ marginTop: 3 }}>Cases and trends by region</AppText></View>
      <AppIcon name="chevronRight" color="#55E7D6" />
    </Pressable>
    <SectionTitle title="Latest news" /><NewsFeed query="section=latest" emptyMessage="No major COVID-19 updates recently. Explore historical articles below." />
    <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/explore', params: { scope: 'historical' } })} style={{ paddingVertical: 14 }}><AppText weight="bold" color={palette.blue}>Explore historical articles →</AppText></Pressable>
  </Screen>;
}

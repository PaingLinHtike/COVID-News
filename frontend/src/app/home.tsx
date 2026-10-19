import { router } from 'expo-router';
import { GradientBackground } from '@/components/gradient-background';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useProfilePreview } from '@/context/profile-preview';
import { OfflineBanner } from '@/components/status-panel';

import {
  AppIcon,
  AppText,
  commonStyles,
  NewsCard,
  palette,
  Screen,
  SearchField,
  SectionTitle,
  Thumbnail,
  TopicRule,
} from '@/components/covid-ui';

const trending = [
  {
    rank: '1',
    variant: 'chart' as const,
    title: 'What the latest wastewater surveillance data really tells us',
    meta: 'Atlas Medical Review · Oct 17',
  },
  {
    rank: '2',
    variant: 'treatment' as const,
    title: 'Updated vaccine guidance and who should get one',
    meta: 'Lumen Science · Oct 17',
  },
];

export default function HomeScreen() {
  const { profile } = useProfilePreview();
  return (
    <Screen activeTab="home">
      <View style={styles.topRow}>
        <View style={{ flex: 1, marginRight: 12 }}>
          <AppText color={palette.muted} style={styles.date}>{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</AppText>
          <AppText weight="extraBold" style={styles.greeting} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Hello, {profile.name.trim().split(/\s+/)[0]}</AppText>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Open notifications" onPress={() => router.push('/notifications')} style={styles.notification}>
          <AppIcon name="bell" size={25} />
        </Pressable>
      </View>

      <SearchField placeholder="Search news, vaccines, variants" controls />
      <OfflineBanner />
      <AppText color={palette.muted}>Sample news catalogue — not live reporting.</AppText>
      <TopicRule />

      <View style={styles.trendingHeading}><SectionTitle
        title="Trending now"
        action={<Pressable onPress={() => router.push('/explore')}><AppText weight="semibold" color={palette.blue} style={styles.action}>See all</AppText></Pressable>}
      /></View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.trendingRow}
        style={styles.edgeScroll}>
        {trending.map((item) => (
          <Pressable
            key={item.rank}
            onPress={() => router.push({ pathname: '/article', params: { category: item.rank === '1' ? 'research' : 'vaccines', title: item.title } })}
            style={({ pressed }) => [styles.trendingCard, pressed && commonStyles.pressed]}>
            <View>
              <Thumbnail variant={item.variant} style={styles.trendingThumb} />
              <View style={styles.rank}><AppText weight="bold" color={palette.surface}>{item.rank}</AppText></View>
            </View>
            <AppText weight="bold" style={styles.trendingTitle} numberOfLines={2}>{item.title}</AppText>
            <AppText color={palette.muted} style={styles.trendingMeta}>{item.meta}</AppText>
          </Pressable>
        ))}
      </ScrollView>

      <Pressable
        onPress={() => router.push('/statistics')}
        style={({ pressed }) => [styles.statsBanner, pressed && commonStyles.pressed]}>
        <GradientBackground colors={['#142D4E', '#24599B']} radius={22} />
        <View style={styles.statsIcon}><AppIcon name="chart" color={palette.surface} /></View>
        <View style={styles.statsCopy}>
          <AppText weight="bold" color={palette.surface} style={styles.statsTitle}>Global statistics</AppText>
          <AppText color="#D5E3FA" style={styles.statsSubtitle}>Cases, recoveries and trends by region</AppText>
        </View>
        <AppIcon name="chevronRight" color="#55E7D6" size={24} />
      </Pressable>

      <SectionTitle
        title="Latest news"
        action={<AppText color={palette.muted} style={styles.updated}>Updated 9:20 PM</AppText>}
      />
      <NewsCard
        variant="vaccine"
        category="Vaccines"
        title="Autumn booster appointments open for adults over 60"
        meta="Public Health Today · Oct 17, 2026"
        onPress={() => router.push('/article')}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: -8 },
  trendingHeading: { marginTop: 24 },
  date: { fontSize: 14, lineHeight: 20 },
  greeting: { fontSize: 24, lineHeight: 30, letterSpacing: -0.6, marginTop: 2 },
  notification: { width: 48, height: 48, borderRadius: 24, backgroundColor: palette.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: palette.line, shadowColor: palette.navy, shadowOpacity: 0.08, shadowRadius: 13, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  notificationDot: { position: 'absolute', right: 12, top: 11, width: 9, height: 9, borderRadius: 5, backgroundColor: '#D11F26', borderWidth: 1, borderColor: palette.surface },
  action: { fontSize: 15 },
  edgeScroll: { marginHorizontal: -20 },
  trendingRow: { gap: 14, paddingHorizontal: 20, paddingBottom: 4 },
  trendingCard: { width: 237 },
  trendingThumb: { width: 237, height: 132, borderRadius: 20 },
  rank: { position: 'absolute', left: 10, top: 10, width: 31, height: 31, borderRadius: 9, backgroundColor: palette.navy, alignItems: 'center', justifyContent: 'center' },
  trendingTitle: { fontSize: 15, lineHeight: 20, marginTop: 10 },
  trendingMeta: { fontSize: 13, lineHeight: 18, marginTop: 8 },
  statsBanner: { marginTop: 18, minHeight: 92, borderRadius: 22, backgroundColor: '#193C69', experimental_backgroundImage: 'linear-gradient(110deg, #142D4E, #24599B)', flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14, shadowColor: palette.navy, shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 9 }, elevation: 5 },
  statsIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: '#FFFFFF1F', alignItems: 'center', justifyContent: 'center' },
  statsCopy: { flex: 1 },
  statsTitle: { fontSize: 17, lineHeight: 23 },
  statsSubtitle: { fontSize: 14, lineHeight: 19, marginTop: 3 },
  chevron: { fontSize: 36, lineHeight: 36 },
  updated: { fontSize: 14 },
});


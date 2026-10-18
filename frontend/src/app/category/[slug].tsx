import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, AppText, commonStyles, NewsCard, palette, Screen, SectionTitle, SparkleMark, Thumbnail } from '@/components/covid-ui';
import { categories, type Category } from '@/constants/categories';
import { GradientBackground } from '@/components/gradient-background';

export function generateStaticParams() {
  return Object.keys(categories).map((slug) => ({ slug }));
}

export default function CategoryRoute() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const category = categories[slug];
  if (!category) {
    return (
      <Screen activeTab="explore">
        <AppText weight="bold" style={commonStyles.heading}>Category not found</AppText>
        <Pressable onPress={() => router.replace('/explore')}><AppText color={palette.blue}>Back to Explore</AppText></Pressable>
      </Screen>
    );
  }
  return <CategoryContent key={slug} category={category} slug={slug} />;
}

function CategoryContent({ category, slug }: { category: Category; slug: string }) {
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState('All');
  const openArticle = () => router.push({ pathname: '/article', params: { category: slug } });
  const latest = category.latest.filter((_, index) => filter === 'All' || index % (category.filters.length - 1) === category.filters.indexOf(filter) - 1);

  return (
    <Screen activeTab="explore" edgeToEdge contentStyle={styles.content}>
      <View style={[styles.hero, { paddingTop: Math.max(54, insets.top + 10) }]}>
        <GradientBackground colors={category.colors} />
        <View pointerEvents="none" style={styles.heroCircle} />
        <View pointerEvents="none" style={styles.heroCircleSmall} />
        <View pointerEvents="none" style={styles.watermark}><AppIcon name={category.icon} size={148} color="#FFFFFF" /></View>
        <View style={[styles.heroActions, { marginBottom: ['variants', 'research', 'public-health'].includes(slug) ? 16 : 36 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to Explore" style={styles.back} onPress={() => router.canGoBack() ? router.back() : router.replace('/explore')}>
            <AppIcon name="chevronLeft" size={26} />
          </Pressable>
          <View style={styles.categoryIcon}><AppIcon name={category.icon} color="white" size={28} /></View>
        </View>
        <AppText weight="extraBold" color="white" style={styles.title}>{category.title}</AppText>
        <AppText color="#E3ECFA" style={styles.description}>{category.description}</AppText>
        <View style={styles.updateRow}>
          <AppIcon name="clock" color="#C8D8ED" size={14} />
          <AppText weight="bold" color="#C8D8ED" style={styles.update}>5 stories · Updated today</AppText>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {category.filters.map((label) => (
          <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: filter === label }} onPress={() => setFilter(label)} style={[styles.filter, filter === label && styles.selectedFilter]}>
            <AppText weight="semibold" color={filter === label ? 'white' : palette.navy} style={styles.filterLabel}>{label}</AppText>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.body}>
        <Pressable accessibilityRole="button" onPress={openArticle} style={({ pressed }) => [commonStyles.card, styles.featured, pressed && commonStyles.pressed]}>
          <View>
            <Thumbnail variant={category.artwork} style={styles.featuredImage} />
            <View style={styles.featuredBadge}><AppText weight="bold" color="white" style={styles.badgeText}>FEATURED</AppText></View>
          </View>
          <View style={styles.featuredCopy}>
            <AppText weight="bold" style={styles.headline}>{category.headline}</AppText>
            <AppText color={palette.muted} style={styles.meta}>{category.source} · {category.date} · {category.minutes} min read</AppText>
          </View>
        </Pressable>

        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/ask', params: { topic: category.title } })} style={({ pressed }) => [styles.askCard, pressed && commonStyles.pressed]}>
          <SparkleMark />
          <View style={styles.askCopy}>
            <AppText weight="bold" style={styles.askTitle}>Ask COVID AI about {category.title.toLowerCase()}</AppText>
            <AppText color={palette.muted} style={styles.askSubtitle}>Plain-language answers with sources</AppText>
          </View>
          <AppIcon name="chevronRight" size={20} color={palette.blue} />
        </Pressable>

        <SectionTitle title={`Latest in ${category.title}`} action={<AppText color={palette.muted} style={styles.storyCount}>{latest.length} stories</AppText>} />
        {latest.map((headline) => <NewsCard key={headline} variant={category.artwork} category={category.title} title={headline} meta={`${category.source} · ${category.date}`} onPress={() => router.push({ pathname: '/article', params: { category: slug, title: headline } })} />)}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 0, paddingTop: 0, gap: 22 },
  hero: { minHeight: 248, paddingHorizontal: 20, paddingBottom: 16, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, backgroundColor: palette.navy, overflow: 'hidden' },
  heroCircle: { position: 'absolute', width: 240, height: 240, borderRadius: 120, backgroundColor: '#FFFFFF12', right: -60, top: -70 },
  heroCircleSmall: { position: 'absolute', width: 200, height: 200, borderRadius: 100, backgroundColor: '#FFFFFF06', left: -50, bottom: -90 },
  watermark: { position: 'absolute', right: -8, top: 54, opacity: 0.16 },
  heroActions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  back: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center' },
  categoryIcon: { width: 46, height: 46, borderRadius: 16, backgroundColor: '#FFFFFF30', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 32, lineHeight: 39, letterSpacing: -0.8 },
  description: { fontSize: 15, lineHeight: 21, marginTop: 8 },
  updateRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  update: { fontSize: 13, lineHeight: 18 },
  filters: { paddingHorizontal: 20, gap: 10 },
  filter: { minHeight: 44, paddingHorizontal: 18, borderRadius: 24, borderWidth: 1, borderColor: '#D8E3F2', backgroundColor: 'white', justifyContent: 'center' },
  selectedFilter: { backgroundColor: palette.navy, borderColor: palette.navy },
  filterLabel: { fontSize: 14, lineHeight: 20 },
  body: { paddingHorizontal: 20, gap: 22 },
  featured: { borderRadius: 26, overflow: 'hidden' },
  featuredImage: { width: '100%', aspectRatio: 2 },
  featuredBadge: { position: 'absolute', top: 14, left: 14, backgroundColor: palette.blue, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 5 },
  badgeText: { fontSize: 12, lineHeight: 16 },
  featuredCopy: { padding: 16, gap: 10 },
  headline: { fontSize: 19, lineHeight: 25, letterSpacing: -0.4 },
  meta: { fontSize: 13, lineHeight: 18 },
  askCard: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, backgroundColor: palette.blueTint, borderWidth: 1, borderColor: '#CDDEFF', borderRadius: 22 },
  askCopy: { flex: 1, gap: 4 },
  askTitle: { fontSize: 15, lineHeight: 20 },
  askSubtitle: { fontSize: 12, lineHeight: 18 },
  storyCount: { fontSize: 12 },
});

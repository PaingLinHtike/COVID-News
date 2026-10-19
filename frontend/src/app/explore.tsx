import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppIcon,
  AppText,
  commonStyles,
  type IconName,
  palette,
  Screen,
  SearchField,
  SectionTitle,
  TopicRule,
} from '@/components/covid-ui';

const searches = ['Booster eligibility', 'New variant symptoms', 'Long COVID recovery', 'Wastewater data', 'Mask guidance'];

const categories: { label: string; icon: IconName; color: string; tint: string }[] = [
  { label: 'Vaccines', icon: 'syringe', color: palette.blue, tint: palette.blueTint },
  { label: 'Variants', icon: 'virus', color: palette.tealText, tint: palette.tealTint },
  { label: 'Treatments', icon: 'pill', color: palette.navy, tint: '#E8EEF7' },
  { label: 'Research', icon: 'microscope', color: palette.blue, tint: palette.blueTint },
  { label: 'Public Health', icon: 'building', color: palette.tealText, tint: palette.tealTint },
  { label: 'Long COVID', icon: 'heart', color: palette.navy, tint: '#E8EEF7' },
  { label: 'Prevention', icon: 'shield', color: palette.blue, tint: palette.blueTint },
  { label: 'Statistics', icon: 'chart', color: palette.surface, tint: '#2354AD' },
];

export default function ExploreScreen() {
  return (
    <Screen activeTab="explore">
      <AppText weight="extraBold" style={[commonStyles.pageTitle, { marginBottom: -10 }]}>Explore</AppText>
      <SearchField placeholder="Search news, topics, sources" />
      <View style={{ marginTop: -10 }}><TopicRule /></View>

      <SectionTitle title="Trending searches" />
      <View style={styles.tags}>
        {searches.map((search) => (
          <Pressable key={search} accessibilityRole="button" onPress={() => router.push({ pathname: '/search', params: { q: search } })} style={({ pressed }) => [styles.tag, pressed && commonStyles.pressed]}>
            <AppIcon name="flame" color="#D9470C" size={18} />
            <AppText style={styles.tagText}>{search}</AppText>
          </Pressable>
        ))}
      </View>

      <SectionTitle title="COVID-19 categories" />
      <View style={styles.categoryGrid}>
        {categories.map((category) => (
          <Pressable
            key={category.label}
            accessibilityRole="button"
            onPress={() => category.label === 'Statistics'
              ? router.push('/statistics')
              : router.push({ pathname: '/category/[slug]', params: { slug: category.label.toLowerCase().replace(/ /g, '-') } })}
            style={({ pressed }) => [styles.category, pressed && commonStyles.pressed]}>
            <View style={[styles.categoryIcon, { backgroundColor: category.tint }]}>
              <AppIcon name={category.icon} color={category.color} size={29} />
            </View>
            <AppText weight="semibold" style={styles.categoryLabel}>{category.label}</AppText>
          </Pressable>
        ))}
      </View>

      <SectionTitle
        title="Top results"
        action={
          <View style={styles.relevance}>
            <AppIcon name="sort" color={palette.blue} size={20} />
            <AppText weight="semibold" color={palette.blue} style={styles.relevanceText}>Relevance</AppText>
          </View>
        }
      />
      <Pressable accessibilityRole="button" onPress={() => router.push('/search')}><AppText color={palette.blue}>Browse and search all sample articles</AppText></Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: -4 },
  tag: { minHeight: 43, borderRadius: 23, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, paddingHorizontal: 13, flexDirection: 'row', gap: 10, alignItems: 'center', shadowColor: palette.navy, shadowOpacity: 0.04, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  tagText: { fontSize: 15, lineHeight: 20 },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 17 },
  category: { width: '25%', alignItems: 'center', gap: 9 },
  categoryIcon: { width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  categoryLabel: { fontSize: 12, lineHeight: 16, textAlign: 'center' },
  relevance: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  relevanceText: { fontSize: 14 },
});


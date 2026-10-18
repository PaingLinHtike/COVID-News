import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppIcon, AppText, commonStyles, NewsCard, palette, Screen } from '@/components/covid-ui';

const articles = [
  { variant: 'mask' as const, category: 'Public Health', title: 'Hospitals refresh mask guidance for the winter respiratory season', meta: 'Public Health Today · Oct 14, 2026', saved: 'Saved today' },
  { variant: 'vaccine' as const, category: 'Vaccines', title: 'Autumn booster appointments open for adults over 60', meta: 'Public Health Today · Oct 17, 2026', saved: 'Saved today' },
  { variant: 'clinic' as const, category: 'Long COVID', title: 'Long COVID clinics widen access to rehabilitation programs', meta: 'Public Health Today · Oct 15, 2026', saved: 'Saved yesterday' },
  { variant: 'chart' as const, category: 'Research', title: 'Large study links early rehabilitation to faster recovery', meta: 'Atlas Medical Review · Oct 15, 2026', saved: 'Saved Oct 15' },
];

export default function SavedScreen() {
  const [sort, setSort] = useState('Date published');
  const ordered = sort === 'Date published'
    ? [articles[1], articles[2], articles[3], articles[0]]
    : sort === 'Topic' ? [...articles].sort((a, b) => a.category.localeCompare(b.category)) : articles;
  return (
    <Screen activeTab="saved">
      <View style={styles.header}>
        <View>
          <AppText weight="extraBold" style={commonStyles.pageTitle}>Saved</AppText>
          <AppText color={palette.muted} style={styles.count}>4 articles</AppText>
        </View>
        <Pressable style={styles.clear}>
          <AppIcon name="trash" color={palette.danger} size={21} />
          <AppText weight="semibold" color={palette.danger} style={styles.clearText}>Clear all</AppText>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.edgeScroll} contentContainerStyle={styles.sortRow}>
        <View style={styles.sortLabel}>
          <AppIcon name="sort" color={palette.muted} size={20} />
          <AppText weight="semibold" color={palette.muted} style={styles.sortText}>Sort</AppText>
        </View>
        {['Recently saved', 'Date published', 'Topic'].map((label) => (
          <Pressable key={label} onPress={() => setSort(label)} accessibilityRole="button" accessibilityState={{ selected: label === sort }} style={[styles.sortPill, label === sort && styles.sortPillActive]}>
            <AppText weight="semibold" color={label === sort ? palette.surface : palette.navy} style={styles.sortPillLabel}>{label}</AppText>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.list}>
        {ordered.map((article) => (
          <NewsCard key={article.title} {...article} onPress={() => router.push({ pathname: '/article', params: { category: article.category.toLowerCase().replace(/ /g, '-'), title: article.title } })} />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: -8 },
  count: { fontSize: 15, marginTop: 4 },
  clear: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  clearText: { fontSize: 14 },
  edgeScroll: { marginHorizontal: -20 },
  sortRow: { gap: 10, paddingHorizontal: 20, alignItems: 'center' },
  sortLabel: { flexDirection: 'row', gap: 7, alignItems: 'center' },
  sortText: { fontSize: 13 },
  sortPill: { height: 44, borderRadius: 22, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, paddingHorizontal: 19, alignItems: 'center', justifyContent: 'center' },
  sortPillActive: { backgroundColor: palette.navy, borderColor: palette.navy },
  sortPillLabel: { fontSize: 14 },
  list: { gap: 14 },
});

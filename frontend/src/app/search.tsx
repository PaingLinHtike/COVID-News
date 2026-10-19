import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { AppText, commonStyles, fonts, NewsCard, palette, Screen } from '@/components/covid-ui';
import { BackButton, FormSelect } from '@/components/account-form';
import { StatusPanel, OfflineBanner } from '@/components/status-panel';
import { categories } from '@/constants/categories';
import { searchArticles } from '@/constants/articles';

export default function SearchScreen() {
  const params = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState(params.q ?? '');
  const [category, setCategory] = useState('All');
  const results = searchArticles(query, category);
  return <Screen activeTab="explore">
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}><BackButton onPress={() => router.back()} /><AppText weight="bold" style={commonStyles.pageTitle}>Search</AppText></View>
    <OfflineBanner />
    <AppText color={palette.muted}>Search the sample news catalogue. Live news is not connected.</AppText>
    <TextInput accessibilityLabel="Search articles" placeholder="Search topics, titles or sources" value={query} onChangeText={setQuery} autoFocus style={{ padding: 16, backgroundColor: 'white', borderRadius: 16, fontFamily: fonts.regular, color: palette.navy }} />
    <FormSelect label="Category" value={category} icon="sliders" options={['All', ...Object.values(categories).map((item) => item.title)]} onChange={setCategory} />
    <Pressable accessibilityRole="button" onPress={() => { setQuery(''); setCategory('All'); }}><AppText color={palette.blue}>Clear search and filters</AppText></Pressable>
    <AppText accessibilityLiveRegion="polite">{results.length} results</AppText>
    {results.length ? results.map((article) => <NewsCard key={article.id} {...article} meta={`${article.source} · ${article.date} · Sample`} onPress={() => router.push({ pathname: '/article', params: { id: article.id } })} />) : <StatusPanel title="No matching articles" message="Try a shorter search or choose another category." action="Reset search" onAction={() => { setQuery(''); setCategory('All'); }} />}
  </Screen>;
}

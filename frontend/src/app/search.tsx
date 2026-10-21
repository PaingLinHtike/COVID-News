import { router, useLocalSearchParams } from 'expo-router';
import { useState, useCallback } from 'react';
import { TextInput, View } from 'react-native';
import { AppText, fonts, Screen, useAppTheme, useCommonStyles } from '@/components/covid-ui';
import { BackButton, FormSelect, FormButton } from '@/components/account-form';
import { NewsFeed } from '@/components/news-feed';
import { NewsFilters, newsScopeQuery, type NewsScope } from '@/components/news-filters';
import { OfflineBanner, StatusPanel } from '@/components/status-panel';
import { useNewsResource } from '@/hooks/use-news';
import { fetchCategories } from '@/services/news-api';
export default function SearchScreen() {
  const { palette } = useAppTheme();
  const commonStyles = useCommonStyles();
  const params = useLocalSearchParams<{ q?: string }>();
  const [draft, setDraft] = useState(params.q ?? '');
  const [query, setQuery] = useState(params.q ?? '');
  const [category, setCategory] = useState('All');
  const [scope, setScope] = useState<NewsScope>('all');
  const [year, setYear] = useState('All years');
  const categories = useNewsResource(useCallback((signal: AbortSignal) => fetchCategories(signal), []));
  const slug = categories.data?.find((c) => c.name === category)?.slug;
  return <Screen activeTab="explore">
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}><BackButton onPress={() => router.canGoBack() ? router.back() : router.replace('/explore')} /><AppText weight="bold" style={commonStyles.pageTitle}>Search</AppText></View>
    <OfflineBanner />
    <TextInput accessibilityLabel="Search articles" placeholder="Search topics and titles" value={draft} onChangeText={setDraft}
      onSubmitEditing={() => setQuery(draft.trim())} returnKeyType="search" placeholderTextColor={palette.muted} selectionColor={palette.blue} style={{ padding: 16, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line, borderRadius: 16, fontFamily: fonts.regular, color: palette.navy, textAlignVertical: 'center', includeFontPadding: false }} />
    <FormButton title="Search" onPress={() => setQuery(draft.trim())} />
    {categories.error ? <StatusPanel title="Categories unavailable" message={categories.error} action="Retry" onAction={categories.refresh} /> : null}
    <FormSelect label="Category" value={category} icon="sliders" options={['All', ...(categories.data ?? []).map((c) => c.name)]} onChange={setCategory} />
    <NewsFilters scope={scope} year={year} onScope={setScope} onYear={setYear} />
    <FormButton secondary title="Clear search and filters" onPress={() => { setDraft(''); setQuery(''); setCategory('All'); setScope('all'); setYear('All years'); }} />
    <NewsFeed query={newsScopeQuery(scope, year) + '&search=' + encodeURIComponent(query) + (slug ? '&category=' + encodeURIComponent(slug) : '')} emptyMessage="Try another search, year or category." />
  </Screen>;
}

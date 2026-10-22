import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ActivityIndicator, View } from 'react-native';
import { AppText, Screen, SearchField, SectionTitle, useAppTheme, useCommonStyles } from '@/components/covid-ui';
import { StatusPanel, OfflineBanner } from '@/components/status-panel';
import { NewsFeed } from '@/components/news-feed';
import { NewsFilters, newsScopeQuery, type NewsScope } from '@/components/news-filters';
import { FormSelect } from '@/components/account-form';
import { CategoryArtwork } from '@/components/category-artwork';
import { useNewsResource } from '@/hooks/use-news';
import { fetchCategories } from '@/services/news-api';

export default function ExploreScreen() {
  const { palette } = useAppTheme();
  const commonStyles = useCommonStyles();
  const params = useLocalSearchParams<{ scope?: string }>();
  const [scope, setScope] = useState<NewsScope>(params.scope === 'historical' ? 'historical' : 'all');
  const [year, setYear] = useState('All years');
  const [categoryName, setCategoryName] = useState('All categories');
  const state = useNewsResource(useCallback((signal: AbortSignal) => fetchCategories(signal), []));
  const categorySlug = state.data?.find((category) => category.name === categoryName)?.slug;

  return <Screen activeTab="explore">
    <AppText weight="extraBold" style={commonStyles.pageTitle}>Explore</AppText><SearchField placeholder="Search news and topics" />
    <OfflineBanner /><SectionTitle title="COVID-19 categories" />
    {state.loading ? <ActivityIndicator color={palette.blue} /> : null}
    {state.error ? <StatusPanel title="Could not load categories" message={state.error} action="Retry" onAction={state.refresh} /> : null}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {state.data?.map((category) => <Pressable key={category.id} accessibilityRole="button" accessibilityLabel={`Open ${category.name} category`} onPress={() => router.push({ pathname: '/category/[slug]', params: { slug: category.slug } })} style={[commonStyles.card, { padding: 10, width: '47.8%', gap: 10 }]}>
        <CategoryArtwork slug={category.slug} />
        <AppText weight="bold" style={{ paddingHorizontal: 6, paddingBottom: 6 }}>{category.name}</AppText>
      </Pressable>)}
    </View>
    <SectionTitle title={scope === 'historical' ? 'Historical articles' : scope === 'latest' ? 'Latest stories' : 'All stories'} />
    <NewsFilters scope={scope} year={year} onScope={setScope} onYear={setYear} />
    <FormSelect label="Category" icon="sliders" value={categoryName} options={['All categories', ...(state.data ?? []).map((category) => category.name)]} onChange={setCategoryName} />
    <NewsFeed query={newsScopeQuery(scope, year) + (categorySlug ? '&category=' + encodeURIComponent(categorySlug) : '')} emptyMessage="No articles match these filters. Try another category or year, or choose All." />
  </Screen>;
}

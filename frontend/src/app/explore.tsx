import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ActivityIndicator, View } from 'react-native';
import { AppText, commonStyles, palette, Screen, SearchField, SectionTitle } from '@/components/covid-ui';
import { StatusPanel, OfflineBanner } from '@/components/status-panel';
import { NewsFeed } from '@/components/news-feed';
import { NewsFilters, newsScopeQuery, type NewsScope } from '@/components/news-filters';
import { useNewsResource } from '@/hooks/use-news';
import { fetchCategories } from '@/services/news-api';
export default function ExploreScreen() {
  const params = useLocalSearchParams<{ scope?: string }>();
  const [scope, setScope] = useState<NewsScope>(params.scope === 'historical' ? 'historical' : 'all');
  const [year, setYear] = useState('All years');
  const state = useNewsResource(useCallback((signal: AbortSignal) => fetchCategories(signal), []));
  return <Screen activeTab="explore">
    <AppText weight="extraBold" style={commonStyles.pageTitle}>Explore</AppText><SearchField placeholder="Search news and topics" />
    <OfflineBanner /><SectionTitle title="COVID-19 categories" />
    {state.loading ? <ActivityIndicator color={palette.blue} /> : null}
    {state.error ? <StatusPanel title="Could not load categories" message={state.error} action="Retry" onAction={state.refresh} /> : null}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {state.data?.map((category) => <Pressable key={category.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/category/[slug]', params: { slug: category.slug } })} style={[commonStyles.card, { padding: 20, minWidth: '45%' }]}>
        <AppText weight="bold">{category.name}</AppText>
      </Pressable>)}
    </View>
    <SectionTitle title={scope === 'historical' ? 'Historical articles' : scope === 'latest' ? 'Latest stories' : 'All stories'} />
    <NewsFilters scope={scope} year={year} onScope={setScope} onYear={setYear} />
    <NewsFeed query={newsScopeQuery(scope, year)} emptyMessage="No articles match these filters. Try another year or choose All." />
  </Screen>;
}


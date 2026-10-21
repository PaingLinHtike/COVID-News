import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { AppText, Screen, SectionTitle, useAppTheme, useCommonStyles } from '@/components/covid-ui';
import { BackButton, FormButton } from '@/components/account-form';
import { StatusPanel } from '@/components/status-panel';
import { NewsFeed } from '@/components/news-feed';
import { PublicationYearFilter, newsScopeQuery } from '@/components/news-filters';
import { fetchCategories } from '@/services/news-api';
import { useNewsResource } from '@/hooks/use-news';
export function generateStaticParams() {
  return ['vaccines', 'variants', 'treatments', 'research', 'public-health', 'long-covid', 'prevention'].map((slug) => ({ slug }));
}
export default function CategoryScreen() {
  const { palette } = useAppTheme();
  const commonStyles = useCommonStyles();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [year, setYear] = useState('All years');
  const state = useNewsResource(useCallback((signal: AbortSignal) => fetchCategories(signal), []));
  const category = state.data?.find((c) => c.slug === slug);
  return <Screen activeTab="explore">
    <BackButton onPress={() => router.canGoBack() ? router.back() : router.replace('/explore')} />
    {state.loading ? <ActivityIndicator color={palette.blue} /> : null}
    {state.error ? <StatusPanel title="Could not load category" message={state.error} action="Retry" onAction={state.refresh} /> : null}
    {!state.loading && !state.error && !category ? <AppText>Category not found.</AppText> : null}
    {category ? <>
      <AppText weight="extraBold" style={commonStyles.pageTitle}>{category.name}</AppText><AppText color={palette.muted}>{category.description}</AppText>
      <FormButton secondary title={'Ask AI about ' + category.name} onPress={() => router.push({ pathname: '/ask', params: { topic: category.name } })} />
      <SectionTitle title="Latest updates" />
      <NewsFeed query={'scope=latest&category=' + encodeURIComponent(slug)} emptyMessage="No recent updates in this category. Explore historical articles below." />
      <SectionTitle title="Historical articles" />
      <PublicationYearFilter year={year} onYear={setYear} />
      <NewsFeed query={newsScopeQuery('historical', year) + '&category=' + encodeURIComponent(slug)} emptyMessage="No historical articles in this category for the selected year. Try All years." />
    </> : null}
  </Screen>;
}

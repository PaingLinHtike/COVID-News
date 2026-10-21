import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { AppText, NewsCard, Thumbnail, useAppTheme } from './covid-ui';
import { FormButton } from './account-form';
import { StatusPanel } from './status-panel';
import { useArticleFeed } from '@/hooks/use-news';
import { articleDate, type NewsArticle } from '@/services/news-api';
export function ArticleCard({ article, saved }: { article: NewsArticle; saved?: string }) {
  return <View style={{ gap: 6 }}><ArticleStatus article={article} /><NewsCard variant="chart" imageUrl={article.image_url} category={article.categories.find((c) => c.primary)?.name ?? article.categories[0]?.name ?? 'News'}
    title={article.title} meta={article.publisher_name + ' · ' + articleDate(article)} saved={saved}
    onPress={() => router.push({ pathname: '/article', params: { id: article.id } })} /></View>;
}
export function ArticleStatus({ article }: { article: NewsArticle }) {
  const { palette } = useAppTheme();
  const historical = article.content_status === 'historical' || article.content_status === 'superseded';
  return <View style={{ alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: historical ? palette.amberTint : palette.blueTint }}>
    <AppText weight="bold" color={historical ? palette.amberText : palette.blueText} style={{ fontSize: 11, letterSpacing: 0.6 }}>{article.content_status === 'unknown' ? 'DATE UNAVAILABLE' : article.content_status.toUpperCase()}</AppText>
  </View>;
}
export function NewsFeed({ query = '', emptyMessage = 'No approved articles are available yet.', horizontal = false }: { query?: string; emptyMessage?: string; horizontal?: boolean }) {
  const { palette } = useAppTheme();
  const { page, error, loading, refresh, loadMore } = useArticleFeed(query);
  return <View style={{ gap: 16 }}>
    <FormButton title="Refresh news" secondary disabled={loading} onPress={refresh} />
    {page ? <AppText color={palette.muted} accessibilityLiveRegion="polite">Showing {page.data.length} of {page.meta.total} articles</AppText> : null}
    {error ? <StatusPanel title="Could not load news" message={error} action="Retry" onAction={refresh} /> : null}
    {horizontal ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
      {page?.data.map((article, index) => <Pressable key={article.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/article', params: { id: article.id } })} style={{ width: 237 }}>
        <View>
          {article.image_url ? <Image source={{ uri: article.image_url }} style={{ width: 237, height: 132, borderRadius: 20 }} contentFit="cover" /> : <Thumbnail variant="chart" style={{ width: 237, height: 132, borderRadius: 20 }} />}
          <View style={{ position: 'absolute', left: 10, top: 10, padding: 8, borderRadius: 9, backgroundColor: palette.accentNavy }}><AppText color="white" weight="bold">{index + 1}</AppText></View>
        </View>
        <AppText weight="bold" numberOfLines={2} style={{ fontSize: 15, lineHeight: 20, marginTop: 10 }}>{article.title}</AppText>
        <AppText color={palette.muted} style={{ fontSize: 13, marginTop: 8 }}>{article.publisher_name} · {articleDate(article)}</AppText>
      </Pressable>)}
    </ScrollView> : page?.data.map((article) => <ArticleCard key={article.id} article={article} />)}
    {loading ? <ActivityIndicator color={palette.blue} accessibilityLabel="Loading news" /> : null}
    {!loading && !error && !page?.data.length ? <StatusPanel title="No articles" message={emptyMessage} /> : null}
    {page && page.meta.page < page.meta.last_page ? <FormButton title={loading ? 'Loading more…' : 'Load more articles'} secondary disabled={loading} onPress={loadMore} /> : null}
  </View>;
}

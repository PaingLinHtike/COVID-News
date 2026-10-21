import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Modal, View } from 'react-native';
import { AppText, Screen, useAppTheme, useCommonStyles } from '@/components/covid-ui';
import { FormButton, FormSelect } from '@/components/account-form';
import { StatusPanel } from '@/components/status-panel';
import { fetchSavedArticles } from '@/services/news-api';
import { useNewsResource } from '@/hooks/use-news';
import { ArticleCard } from '@/components/news-feed';
import { usePreferences } from '@/context/preferences';

export default function SavedScreen() {
  const { palette } = useAppTheme();
  const commonStyles = useCommonStyles();
  const { preferences, update } = usePreferences();
  const [sort, setSort] = useState('Recently saved');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = Object.keys(preferences.saved).sort().join(',');
  const news = useNewsResource(useCallback((signal: AbortSignal) => fetchSavedArticles(ids ? ids.split(',') : [], signal), [ids]));
  const saved = [...(news.data ?? [])].sort((a, b) => sort === 'Topic' ? (a.categories[0]?.name ?? '').localeCompare(b.categories[0]?.name ?? '') : sort === 'Date published' ? Date.parse(b.published_at ?? b.approved_at) - Date.parse(a.published_at ?? a.approved_at) : preferences.saved[b.id] - preferences.saved[a.id]);

  async function remove(id?: string) {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      await update((previous) => {
        const next = { ...previous.saved };
        if (id) delete next[id];
        return { ...previous, saved: id ? next : {} };
      });
      setConfirm(false);
    } catch (error) { setError(error instanceof Error ? error.message : 'Unable to save changes. Please retry.'); }
    finally { setBusy(false); }
  }

  return <Screen activeTab="saved">
    <AppText weight="extraBold" style={commonStyles.pageTitle}>Saved</AppText>
    <AppText>{saved.length} articles saved on this device</AppText>
    {error ? <AppText accessibilityRole="alert" color={palette.danger}>{error}</AppText> : null}
    {news.loading ? <ActivityIndicator accessibilityLabel="Loading saved news" color={palette.blue} /> : null}
    {news.error ? <StatusPanel title="Could not load saved articles" message={news.error} action="Retry" onAction={news.refresh} /> : null}
    {ids ? <FormButton title="Clear all" secondary disabled={busy} onPress={() => setConfirm(true)} /> : null}
    {!news.loading && !news.error && Object.keys(preferences.saved).length > saved.length ? <AppText color={palette.muted}>Some bookmarks are no longer available. Older sample bookmarks cannot be opened as live articles.</AppText> : null}
    {saved.length ? <>
      <FormSelect label="Sort" icon="sort" value={sort} options={['Recently saved', 'Date published', 'Topic']} onChange={setSort} />
      {saved.map((article) => <View key={article.id} style={{ gap: 8 }}>
        <ArticleCard article={article} saved={new Date(preferences.saved[article.id]).toLocaleDateString()} />
        <FormButton title="Remove bookmark" secondary disabled={busy} onPress={() => { void remove(article.id); }} />
      </View>)}
    </> : !news.loading && !news.error ? <StatusPanel title="No saved articles available" message="Open an article and tap its bookmark button to save it here." action="Explore articles" onAction={() => router.push('/explore')} /> : null}
    <Modal visible={confirm} transparent animationType="fade" onRequestClose={() => { if (!busy) setConfirm(false); }}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: palette.overlay }}>
        <View style={{ padding: 24, gap: 16, backgroundColor: palette.surface, borderRadius: 20 }}>
          <AppText weight="bold">Clear all saved articles?</AppText>
          <AppText>This removes your bookmarks on this device. Articles remain available in Explore.</AppText>
          {error ? <AppText color={palette.danger}>{error}</AppText> : null}
          <FormButton title="Clear bookmarks" loading={busy} onPress={() => { void remove(); }} />
          <FormButton title="Cancel" secondary disabled={busy} onPress={() => setConfirm(false)} />
        </View>
      </View>
    </Modal>
  </Screen>;
}


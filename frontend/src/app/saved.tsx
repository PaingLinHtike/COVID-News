import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, View } from 'react-native';
import { AppText, commonStyles, NewsCard, palette, Screen } from '@/components/covid-ui';
import { FormButton, FormSelect } from '@/components/account-form';
import { StatusPanel } from '@/components/status-panel';
import { articles } from '@/constants/articles';
import { usePreferences } from '@/context/preferences';

export default function SavedScreen() {
  const { preferences, update } = usePreferences();
  const [sort, setSort] = useState('Recently saved');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saved = articles.filter((article) => preferences.saved[article.id]);
  saved.sort((a, b) => sort === 'Topic' ? a.category.localeCompare(b.category) : sort === 'Date published' ? b.publishedAt - a.publishedAt : preferences.saved[b.id] - preferences.saved[a.id]);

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
    {saved.length ? <>
      <FormButton title="Clear all" secondary disabled={busy} onPress={() => setConfirm(true)} />
      <FormSelect label="Sort" icon="sort" value={sort} options={['Recently saved', 'Date published', 'Topic']} onChange={setSort} />
      {saved.map((article) => <View key={article.id} style={{ gap: 8 }}>
        <NewsCard {...article} meta={`${article.source} · ${article.date} · Sample`} saved={new Date(preferences.saved[article.id]).toLocaleDateString()} onPress={() => router.push({ pathname: '/article', params: { id: article.id } })} />
        <FormButton title="Remove bookmark" secondary disabled={busy} onPress={() => { void remove(article.id); }} />
      </View>)}
    </> : <StatusPanel title="No saved articles yet" message="Open a sample article and tap its bookmark button to save it here." action="Explore articles" onAction={() => router.push('/explore')} />}
    <Modal visible={confirm} transparent animationType="fade" onRequestClose={() => { if (!busy) setConfirm(false); }}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#142D4E66' }}>
        <View style={{ padding: 24, gap: 16, backgroundColor: 'white', borderRadius: 20 }}>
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


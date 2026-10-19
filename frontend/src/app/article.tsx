import { router, useLocalSearchParams } from 'expo-router';
import { Modal, Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import { useState } from 'react';
import * as Linking from 'expo-linking';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon, AppText, commonStyles, palette, Screen, Thumbnail } from '@/components/covid-ui';
import { categories } from '@/constants/categories';
import { GradientBackground } from '@/components/gradient-background';
import { resolveArticle, type Article } from '@/constants/articles';
import { StatusPanel } from '@/components/status-panel';
import { usePreferences } from '@/context/preferences';
import { FormButton } from '@/components/account-form';

export default function ArticleScreen() {
  const params = useLocalSearchParams<{ id?: string; category?: string; title?: string }>();
  const article = resolveArticle(params.id, params.category, params.title);
  if (!article) return <Screen><StatusPanel title="Article not found" message="This sample article is no longer available." action="Explore articles" onAction={() => router.replace('/explore')} /></Screen>;
  return <ArticleContent article={article} />;
}

function ArticleContent({ article }: { article: Article }) {
  const category = categories[article.slug];
  const { preferences, update } = usePreferences();
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saved = !!preferences.saved[article.id];
  async function bookmark() {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      await update((previous) => {
        const next = { ...previous.saved };
        if (next[article.id]) delete next[article.id]; else next[article.id] = Date.now();
        return { ...previous, saved: next };
      });
      setMenu(false);
    } catch (error) { setError(error instanceof Error ? error.message : 'Could not update bookmark. Please retry.'); }
    finally { setBusy(false); }
  }
  async function share() {
    setError(null);
    const url = Linking.createURL('/article', { queryParams: { id: article.id } });
    try {
      if (Platform.OS === 'web') {
        if (!navigator.share) { setError('Sharing is unavailable in this browser. Copy the article address from your browser.'); return; }
        await navigator.share({ title: article.title, text: 'Sample article from COVID-19 News', url });
      } else await Share.share({ message: `${article.title} (sample article)\n${url}` });
      setMenu(false);
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setError('Unable to open sharing. Please try again.');
    }
  }
  const isVaccine = category === categories.vaccines;
  const insets = useSafeAreaInsets();
  return (
    <Screen
      edgeToEdge
      contentStyle={styles.screenContent}
      footer={
        <View style={styles.footerRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={saved ? 'Remove bookmark' : 'Save article'} accessibilityState={{ selected: saved, disabled: busy }} disabled={busy} onPress={() => { void bookmark(); }} style={styles.footerSquare}><AppIcon name="bookmark" filled={saved} color={saved ? palette.blue : palette.navy} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Share article" onPress={() => { void share(); }} style={styles.footerSquare}><AppIcon name="share" /></Pressable>
          <Pressable onPress={() => router.push({ pathname: '/ask', params: { topic: category.title } })} style={styles.askButton}>
            <GradientBackground colors={['#2563EB', '#0F9A95']} radius={17} />
            <AppIcon name="sparkle" color={palette.surface} size={21} />
            <AppText weight="bold" color={palette.surface} style={styles.askText}>Ask COVID AI</AppText>
          </Pressable>
        </View>
      }>
      <View style={styles.hero}>
        <Thumbnail variant={category.artwork} style={styles.heroImage} />
        <Pressable accessibilityLabel="Back" onPress={() => router.canGoBack() ? router.back() : router.replace('/home')} style={[styles.heroButton, { left: 16, top: Math.max(54, insets.top + 10) }]}>
          <AppIcon name="chevronLeft" size={27} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Article menu" onPress={() => setMenu(true)} style={[styles.heroButton, styles.moreButton, { top: Math.max(54, insets.top + 10) }]}>
          <AppIcon name="more" size={27} />
        </Pressable>
      </View>

      <View style={styles.articleBody}>
        <AppText color={palette.muted}>Sample article — not live news or medical guidance.</AppText>
        {error ? <AppText accessibilityRole="alert" color={palette.danger}>{error}</AppText> : null}
        <View style={styles.metaRow}>
          <View style={styles.categoryPill}><AppText weight="bold" color={palette.blueText} style={styles.category}>{category.title.toUpperCase()}</AppText></View>
          <AppIcon name="clock" size={18} color={palette.muted} />
          <AppText weight="medium" color={palette.muted} style={styles.readTime}>{category.minutes} min read</AppText>
        </View>

        <AppText weight="extraBold" style={styles.headline}>
          {article.title}
        </AppText>

        <View style={styles.authorCard}>
          <View style={styles.avatar}><GradientBackground colors={['#2563EB', '#0F9A95']} radius={22} /><AppText weight="bold" color={palette.surface} style={styles.avatarText}>{isVaccine ? 'PN' : 'CN'}</AppText></View>
          <View style={styles.authorCopy}>
            <AppText weight="bold" style={styles.authorName}>{isVaccine ? 'By Dr. Priya Nair' : 'COVID-19 News team'}</AppText>
            <AppText color={palette.muted} style={styles.authorMeta}>{category.source} · {category.date}</AppText>
          </View>
        </View>

        <AppText style={styles.bodyText}>
          {isVaccine ? 'Updated COVID-19 boosters are now available at clinics and pharmacies, with officials urging eligible adults to book ahead of the winter respiratory season.' : category.description + '. This article preview is part of the frontend design demonstration.'}
        </AppText>

        <View style={styles.takeaways}>
          <AppText weight="bold" color={palette.tealText} style={styles.takeawayTitle}>KEY TAKEAWAYS</AppText>
          <View style={styles.takeawayRow}>
            <AppText color={palette.tealText} style={styles.check}>✓</AppText>
            <AppText style={styles.takeawayText}>{isVaccine ? 'Boosters are matched to the variants now circulating.' : `Explore the latest ${category.title.toLowerCase()} coverage and related stories.`}</AppText>
          </View>
          <View style={styles.takeawayRow}>
            <AppText color={palette.tealText} style={styles.check}>✓</AppText>
            <AppText style={styles.takeawayText}>{isVaccine ? 'Older adults and higher-risk groups remain the priority.' : 'Use Ask COVID AI to explore this topic in plain language.'}</AppText>
          </View>
        </View>
      </View>
      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#142D4E66' }}>
          <View style={{ backgroundColor: 'white', padding: 24, borderRadius: 20, gap: 16 }}>
            <AppText weight="bold">Article actions</AppText>
            {error ? <AppText accessibilityRole="alert" color={palette.danger}>{error}</AppText> : null}
            <FormButton title={saved ? 'Remove bookmark' : 'Save article'} loading={busy} onPress={() => { void bookmark(); }} />
            <FormButton title="Share article" secondary onPress={() => { void share(); }} />
            <FormButton title="Close" secondary onPress={() => setMenu(false)} />
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screenContent: { paddingHorizontal: 0, paddingTop: 0, gap: 0 },
  hero: { width: '100%', aspectRatio: 393 / 306, backgroundColor: '#204C91', overflow: 'hidden' },
  heroImage: { width: '100%', height: '100%', borderRadius: 0 },
  heroCircle: { position: 'absolute', width: 250, height: 250, borderRadius: 125, backgroundColor: '#FFFFFF0A', right: -45, top: -80 },
  heroButton: { position: 'absolute', top: 24, width: 46, height: 46, borderRadius: 23, backgroundColor: palette.surface, alignItems: 'center', justifyContent: 'center' },
  moreButton: { right: 16 },
  articleBody: { marginTop: -16, borderTopLeftRadius: 30, borderTopRightRadius: 30, backgroundColor: palette.bg, paddingHorizontal: 20, paddingTop: 26, gap: 22 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  categoryPill: { backgroundColor: palette.blueTint, paddingHorizontal: 13, paddingVertical: 7, borderRadius: 18, marginRight: 3 },
  category: { fontSize: 12, letterSpacing: 0.4 },
  readTime: { fontSize: 14 },
  headline: { fontSize: 27, lineHeight: 34, letterSpacing: -0.8 },
  authorCard: { ...commonStyles.card, minHeight: 74, flexDirection: 'row', alignItems: 'center', padding: 14, gap: 12 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: palette.blue, experimental_backgroundImage: 'linear-gradient(145deg, #2563EB, #0F9A95)', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 16 },
  authorCopy: { flex: 1 },
  authorName: { fontSize: 15, lineHeight: 20, paddingRight: 70 },
  authorMeta: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  verified: { position: 'absolute', right: 14, top: 22, flexDirection: 'row', alignItems: 'center', gap: 4 },
  verifiedText: { fontSize: 12 },
  bodyText: { fontSize: 18, lineHeight: 28 },
  takeaways: { borderRadius: 20, backgroundColor: palette.tealTint, padding: 16, gap: 12 },
  takeawayTitle: { fontSize: 13, letterSpacing: 0.5 },
  takeawayRow: { flexDirection: 'row', gap: 10 },
  check: { fontSize: 17 },
  takeawayText: { flex: 1, fontSize: 15, lineHeight: 22 },
  footerRow: { width: '100%', maxWidth: 408, flexDirection: 'row', gap: 10 },
  footerSquare: { width: 52, height: 52, borderRadius: 17, borderWidth: 1, borderColor: palette.line, alignItems: 'center', justifyContent: 'center' },
  askButton: { flex: 1, height: 52, borderRadius: 17, backgroundColor: palette.blue, experimental_backgroundImage: 'linear-gradient(110deg, #2563EB, #0F9A95)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  askText: { fontSize: 16 },
});


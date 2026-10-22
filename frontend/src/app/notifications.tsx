import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppIcon, AppText, Screen, SectionTitle, useAppTheme, useCommonStyles } from '@/components/covid-ui';
import { BackButton, FormButton } from '@/components/account-form';
import { StatusPanel } from '@/components/status-panel';
import { fetchNotifications, markAllNotificationsRead, markNotificationRead, type NotificationPage } from '@/services/notification-api';

export default function NotificationsScreen() {
  const { palette } = useAppTheme();
  const commonStyles = useCommonStyles();
  const [page, setPage] = useState<NotificationPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const result = await fetchNotifications(30, signal);
      if (!signal?.aborted) { setPage(result); setError(null); }
    } catch (loadError) {
      if (!signal?.aborted) setError(loadError instanceof Error ? loadError.message : 'Could not load notifications.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    setLoading(true);
    void load(controller.signal);
    const timer = setInterval(() => { void load(controller.signal); }, 15_000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [load]));

  async function openNotification(id: number, articleId: string | null) {
    try {
      await markNotificationRead(id);
      setPage((current) => current ? {
        ...current,
        data: current.data.map((item) => item.id === id ? { ...item, readAt: item.readAt ?? new Date().toISOString() } : item),
        meta: { ...current.meta, unreadCount: Math.max(0, current.meta.unreadCount - (current.data.find((item) => item.id === id)?.readAt ? 0 : 1)) },
      } : current);
      if (articleId) router.push({ pathname: '/article', params: { id: articleId } });
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Could not update the notification.');
    }
  }

  async function readAll() {
    if (busy) return;
    setBusy(true);
    try {
      await markAllNotificationsRead();
      const time = new Date().toISOString();
      setPage((current) => current ? { ...current, data: current.data.map((item) => ({ ...item, readAt: item.readAt ?? time })), meta: { ...current.meta, unreadCount: 0 } } : current);
      setError(null);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Could not mark notifications as read.');
    } finally { setBusy(false); }
  }

  return <Screen activeTab="home">
    <BackButton onPress={() => router.back()} />
    <AppText weight="bold" style={commonStyles.pageTitle}>Notifications</AppText>
    <SectionTitle title={page?.meta.unreadCount ? `${page.meta.unreadCount} unread` : 'You are all caught up'} action={page?.meta.unreadCount ? <FormButton title="Mark all read" secondary loading={busy} onPress={() => { void readAll(); }} /> : null} />
    {error ? <StatusPanel title="Could not update notifications" message={error} action="Retry" onAction={() => { setLoading(true); void load(); }} /> : null}
    {loading && !page ? <ActivityIndicator accessibilityLabel="Loading notifications" color={palette.blue} /> : null}
    {!loading && !page?.data.length ? <StatusPanel title="No notifications yet" message="When an administrator publishes an article or adds it to Ask COVID AI, you will see it here." /> : null}
    <View style={{ gap: 12 }}>
      {page?.data.map((item) => {
        const unread = !item.readAt;
        return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${unread ? 'Unread. ' : ''}${item.title}`} onPress={() => { void openNotification(item.id, item.articleId); }} style={[commonStyles.card, { padding: 16, gap: 12, flexDirection: 'row', backgroundColor: unread ? palette.blueTint : palette.surface }]}>
          <View style={{ width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: item.type === 'article_indexed' ? palette.tealTint : palette.blueTint }}>
            <AppIcon name={item.type === 'article_indexed' ? 'sparkle' : 'article'} color={item.type === 'article_indexed' ? palette.tealText : palette.blueText} />
          </View>
          <View style={{ flex: 1, gap: 5 }}>
            <AppText weight={unread ? 'bold' : 'semibold'}>{item.title}</AppText>
            <AppText color={palette.muted} style={{ lineHeight: 20 }}>{item.message}</AppText>
            <AppText color={palette.muted} style={{ fontSize: 12 }}>{new Date(item.createdAt).toLocaleString()}</AppText>
          </View>
          {unread ? <View accessibilityLabel="Unread" style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: palette.blue, marginTop: 7 }} /> : null}
        </Pressable>;
      })}
    </View>
  </Screen>;
}

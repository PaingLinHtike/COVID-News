import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { fetchArticles, type ArticlePage } from '@/services/news-api';

export function useNewsResource<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  useFocusEffect(useCallback(() => {
    // An explicit refresh re-runs this focus effect even when the loader is unchanged.
    void refreshKey;
    const controller = new AbortController();
    setLoading(true); setError(null); setData(null);
    load(controller.signal).then((result) => { if (!controller.signal.aborted) setData(result); })
      .catch((e) => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Could not load news. Please retry.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [load, refreshKey]));
  return { data, error, loading, refresh: () => setRefreshKey((key) => key + 1) };
}
export function useArticleFeed(query: string) {
  const [page, setPage] = useState<ArticlePage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const current = useRef<AbortController | null>(null);
  const load = useCallback(async (number = 1) => {
    current.current?.abort();
    const controller = new AbortController(); current.current = controller;
    setLoading(true); setError(null); if (number === 1) setPage(null);
    try {
      const next = await fetchArticles(query, number, controller.signal);
      if (!controller.signal.aborted) setPage((previous) => ({ ...next, data: number === 1 ? next.data : [...(previous?.data ?? []), ...next.data].filter((a, i, list) => list.findIndex((b) => b.id === a.id) === i) }));
    } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Could not load news.'); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }, [query]);
  useFocusEffect(useCallback(() => { void load(); return () => current.current?.abort(); }, [load]));
  return { page, error, loading, refresh: () => { void load(); }, loadMore: () => { if (!loading && page && page.meta.page < page.meta.last_page) void load(page.meta.page + 1); } };
}

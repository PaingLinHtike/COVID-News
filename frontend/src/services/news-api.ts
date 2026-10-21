import { api } from './api';
import { isRecord } from './http-client';
export type NewsCategory = { id: number; name: string; slug: string; description?: string; primary?: boolean };
export type NewsArticle = {
  id: string; slug: string; title: string; summary: string | null; content?: string | null;
  canonical_url: string; image_url: string | null; author: string | null; published_at: string | null; approved_at: string;
  source: { id: number; name: string; website_url: string }; categories: NewsCategory[];
  content_status: 'current' | 'historical' | 'superseded' | 'unknown';
  publisher_name: string; source_updated_at: string | null; superseded_by_article_id: string | null;
};
export type ArticlePage = { data: NewsArticle[]; meta: { page: number; last_page: number; total: number } };
const https = (v: unknown) => typeof v === 'string' && /^https:\/\//i.test(v) ? v : null;
export function parseCategories(value: unknown): NewsCategory[] {
  if (!Array.isArray(value)) throw new Error('The server returned invalid categories.');
  return value.map((c) => {
    if (!isRecord(c) || typeof c.id !== 'number' || typeof c.name !== 'string' || typeof c.slug !== 'string') throw new Error('The server returned an invalid category.');
    return { id: c.id, name: c.name, slug: c.slug, description: typeof c.description === 'string' ? c.description : '', primary: c.primary === true };
  });
}
export function parseArticle(v: unknown): NewsArticle {
  if (!isRecord(v) || typeof v.id !== 'string' || typeof v.slug !== 'string' || typeof v.title !== 'string' ||
      !isRecord(v.source) || typeof v.source.name !== 'string' || typeof v.source.id !== 'number' ||
      typeof v.approved_at !== 'string' || !https(v.canonical_url)) throw new Error('The server returned an invalid article.');
  return { id: v.id, slug: v.slug, title: v.title, summary: typeof v.summary === 'string' ? v.summary : null,
    content: typeof v.content === 'string' ? v.content : null, canonical_url: https(v.canonical_url)!, image_url: https(v.image_url),
    author: typeof v.author === 'string' ? v.author : null, approved_at: v.approved_at,
    published_at: typeof v.published_at === 'string' ? v.published_at : null,
    content_status: v.content_status === 'current' || v.content_status === 'historical' || v.content_status === 'superseded' ? v.content_status : 'unknown',
    publisher_name: typeof v.publisher_name === 'string' ? v.publisher_name : v.source.name,
    source_updated_at: typeof v.source_updated_at === 'string' ? v.source_updated_at : null,
    superseded_by_article_id: typeof v.superseded_by_article_id === 'string' ? v.superseded_by_article_id : null,
    source: { id: v.source.id, name: v.source.name, website_url: https(v.source.website_url) ?? '' }, categories: parseCategories(v.categories) };
}
export function parseArticlePage(v: unknown): ArticlePage {
  if (!isRecord(v) || !Array.isArray(v.data) || !isRecord(v.meta) ||
      typeof v.meta.page !== 'number' || typeof v.meta.last_page !== 'number' || typeof v.meta.total !== 'number') throw new Error('The server returned an invalid news feed.');
  return { data: v.data.map(parseArticle), meta: { page: v.meta.page, last_page: v.meta.last_page, total: v.meta.total } };
}
export async function fetchArticles(query: string, page = 1, signal?: AbortSignal) {
  return parseArticlePage(await api.request('/articles?' + query + '&page=' + page, { signal }));
}
export async function fetchArticle(id: string, signal?: AbortSignal) {
  const r = await api.request('/articles/' + encodeURIComponent(id), { signal });
  return parseArticle(isRecord(r) ? r.data : null);
}
export async function fetchCategories(signal?: AbortSignal) {
  const r = await api.request('/categories', { signal });
  return parseCategories(isRecord(r) ? r.data : null);
}
export async function fetchSavedArticles(ids: string[], signal?: AbortSignal) {
  const valid = ids.filter((id) => /^[a-f0-9-]{36}$/i.test(id));
  const result: NewsArticle[] = [];
  for (let i = 0; i < valid.length; i += 30) result.push(...(await fetchArticles('per_page=30&ids=' + encodeURIComponent(valid.slice(i, i + 30).join(',')), 1, signal)).data);
  return result;
}
export const articleDate = (a: NewsArticle) => a.published_at ? new Date(a.published_at).toLocaleDateString() : 'Publication date unavailable';

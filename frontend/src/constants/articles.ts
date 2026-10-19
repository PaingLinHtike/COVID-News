import { categories } from './categories';

// These are explicitly sample stories, not live reporting or medical guidance.
export const articles = Object.entries(categories).flatMap(([slug, category]) =>
  [category.headline, ...category.latest].map((title, index) => ({
    id: `${slug}-${index}`, title, slug, category: category.title,
    source: category.source, date: category.date, variant: category.artwork,
    publishedAt: Date.parse(category.date),
  })),
);
export type Article = (typeof articles)[number];

export function searchArticles(query: string, category = 'All') {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return articles.filter((article) => (category === 'All' || article.category === category) &&
    words.every((word) => `${article.title} ${article.category} ${article.source}`.toLowerCase().includes(word)));
}

export function resolveArticle(id?: string, slug?: string, title?: string) {
  if (id) return articles.find((article) => article.id === id);
  return articles.find((article) => article.title === title) ??
    articles.find((article) => article.slug === (slug ?? 'vaccines'));
}

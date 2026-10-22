const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const { loadSource } = require('./load-source.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;
const native = { View: 'View', Pressable: 'Pressable', ActivityIndicator: 'ActivityIndicator' };
const palette = { amberTint: '#FEF3C7', amberText: '#784A00' };
const ui = { AppText: 'AppText', Screen: 'Screen', SearchField: 'SearchField', SectionTitle: 'SectionTitle', commonStyles: {}, palette, useAppTheme: () => ({ palette }), useCommonStyles: () => ({}) };
const filters = { NewsFilters: 'NewsFilters', PublicationYearFilter: 'PublicationYearFilter', newsScopeQuery: (scope, year) => 'scope=' + scope + (year === 'All years' ? '' : '&year=' + year) };

test('news response preserves historical status, publisher and replacement information', () => {
  const { parseArticle } = loadSource('src/services/news-api.ts', { './api': { api: {} } });
  const data = { id: 'id', slug: 'slug', title: 'Old article', canonical_url: 'https://example.org/a', approved_at: '2026-10-20',
    source: { id: 1, name: 'Provider' }, categories: [], published_at: '2021-03-15', content_status: 'historical', publisher_name: 'Original journal', source_updated_at: '2021-04-01' };
  const parsed = parseArticle(data);
  assert.equal(parsed.content_status, 'historical');
  assert.equal(parsed.publisher_name, 'Original journal');
  assert.equal(parsed.source_updated_at, '2021-04-01');
  assert.equal(parsed.superseded_by_article_id, null);
  assert.equal(parseArticle({ ...data, content_status: 'unexpected' }).content_status, 'unknown');
});

test('historical filter controls expose accessible choices and produce bounded queries', async () => {
  const { NewsFilters, newsScopeQuery } = loadSource('src/components/news-filters.tsx', {
    'react-native': native, './covid-ui': ui, './account-form': { FormSelect: 'FormSelect' },
  });
  let chosen, renderer;
  await act(async () => { renderer = create(React.createElement(NewsFilters, { scope: 'historical', year: 'All years', onScope: (v) => chosen = v, onYear() {} })); });
  const tabs = renderer.root.findAllByType('Pressable');
  assert.equal(tabs.length, 3);
  assert.equal(tabs[2].props.accessibilityState.selected, true);
  act(() => tabs[0].props.onPress());
  assert.equal(chosen, 'all');
  assert.equal(newsScopeQuery('historical', '2021'), 'scope=historical&year=2021');
  assert.equal(newsScopeQuery('all', 'invalid&scope=latest'), 'scope=all');
  act(() => renderer.unmount());
});

test('Explore opens historical articles from Home and changes the feed when filters change', async () => {
  const Screen = loadSource('src/app/explore.tsx', {
    'react-native': native, 'expo-router': { router: {}, useLocalSearchParams: () => ({ scope: 'historical' }) },
    '@/components/covid-ui': ui, '@/components/status-panel': { StatusPanel: 'StatusPanel', OfflineBanner: 'OfflineBanner' },
    '@/components/news-feed': { NewsFeed: 'NewsFeed' }, '@/components/news-filters': filters,
    '@/components/account-form': { FormSelect: 'FormSelect' },
    '@/components/category-artwork': { CategoryArtwork: 'CategoryArtwork' },
    '@/hooks/use-news': { useNewsResource: () => ({ data: [{ id: 1, name: 'Research', slug: 'research' }] }) }, '@/services/news-api': { fetchCategories() {} },
  }).default;
  let renderer;
  await act(async () => { renderer = create(React.createElement(Screen)); });
  assert.equal(renderer.root.findByType('NewsFeed').props.query, 'scope=historical');
  assert.ok(renderer.root.findAllByType('SectionTitle').some((title) => title.props.title === 'Historical articles'));
  act(() => renderer.root.findByType('NewsFilters').props.onYear('2021'));
  assert.equal(renderer.root.findByType('NewsFeed').props.query, 'scope=historical&year=2021');
  act(() => renderer.root.findByType('NewsFilters').props.onScope('all'));
  assert.equal(renderer.root.findByType('NewsFeed').props.query, 'scope=all&year=2021');
  act(() => renderer.root.findByType('FormSelect').props.onChange('Research'));
  assert.equal(renderer.root.findByType('NewsFeed').props.query, 'scope=all&year=2021&category=research');
  act(() => renderer.root.findByType('NewsFilters').props.onScope('historical'));
  assert.equal(renderer.root.findByType('NewsFeed').props.query, 'scope=historical&year=2021&category=research');
  act(() => renderer.root.findByType('FormSelect').props.onChange('All categories'));
  assert.equal(renderer.root.findByType('NewsFeed').props.query, 'scope=historical&year=2021');
  act(() => renderer.unmount());
});

test('category screens separate latest updates from Historical articles', async () => {
  const Screen = loadSource('src/app/category/[slug].tsx', {
    'react-native': native, 'expo-router': { router: {}, useLocalSearchParams: () => ({ slug: 'research' }) },
    '@/components/covid-ui': ui, '@/components/account-form': { BackButton: 'BackButton', FormButton: 'FormButton' },
    '@/components/status-panel': { StatusPanel: 'StatusPanel' }, '@/components/news-feed': { NewsFeed: 'NewsFeed' },
    '@/components/news-filters': filters,
    '@/hooks/use-news': { useNewsResource: () => ({ data: [{ slug: 'research', name: 'Research' }] }) },
    '@/services/news-api': { fetchCategories() {} },
  }).default;
  let renderer;
  await act(async () => { renderer = create(React.createElement(Screen)); });
  assert.deepEqual(renderer.root.findAllByType('NewsFeed').map((feed) => feed.props.query), ['scope=latest&category=research', 'scope=historical&category=research']);
  assert.deepEqual(renderer.root.findAllByType('SectionTitle').map((title) => title.props.title), ['Latest updates', 'Historical articles']);
  act(() => renderer.root.findByType('PublicationYearFilter').props.onYear('2020'));
  assert.deepEqual(renderer.root.findAllByType('NewsFeed').map((feed) => feed.props.query), ['scope=latest&category=research', 'scope=historical&year=2020&category=research']);
  act(() => renderer.unmount());
});

test('feed displays the full matching total and lets readers load remaining pages', async () => {
  let loaded = 0;
  const { NewsFeed } = loadSource('src/components/news-feed.tsx', {
    'react-native': { ...native, ScrollView: 'ScrollView' }, 'expo-router': { router: {} }, 'expo-image': { Image: 'Image' },
    './covid-ui': { ...ui, NewsCard: 'NewsCard', Thumbnail: 'Thumbnail' }, './account-form': { FormButton: 'FormButton' },
    './status-panel': { StatusPanel: 'StatusPanel' }, '@/services/news-api': { articleDate: () => '2021' },
    '@/hooks/use-news': { useArticleFeed: () => ({ page: { data: [], meta: { page: 1, last_page: 96, total: 1903 } }, loading: false, loadMore: () => loaded++, refresh() {} }) },
  });
  let renderer;
  await act(async () => { renderer = create(React.createElement(NewsFeed)); });
  const count = renderer.root.findAllByType('AppText').find((node) => node.props.accessibilityLiveRegion === 'polite');
  assert.equal(count.props.children.join(''), 'Showing 0 of 1903 articles');
  const more = renderer.root.findAllByType('FormButton').find((node) => node.props.title === 'Load more articles');
  act(() => more.props.onPress());
  assert.equal(loaded, 1);
  act(() => renderer.unmount());
});

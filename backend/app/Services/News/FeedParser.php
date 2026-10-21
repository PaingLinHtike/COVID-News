<?php
namespace App\Services\News;
use Carbon\Carbon;

class FeedParser
{
    public function parse(string $body, string $format): array
    {
        if ($format === 'api') {
            $data = json_decode($body, true, 512, JSON_THROW_ON_ERROR);
            if (!isset($data['articles']) || !is_array($data['articles'])) throw new \RuntimeException('JSON feed must contain an articles array.');
            return array_slice($data['articles'], 0, config('news.max_items'));
        }
        if (preg_match('/<!DOCTYPE|<!ENTITY/i', $body)) throw new \RuntimeException('XML entities are not supported.');
        $prior = libxml_use_internal_errors(true);
        try {
            $xml = simplexml_load_string($body, 'SimpleXMLElement', LIBXML_NONET | LIBXML_NOCDATA);
            if (!$xml) throw new \RuntimeException('Invalid XML feed.');
            $items = $format === 'atom' ? $xml->xpath('//*[local-name()="feed"]/*[local-name()="entry"]') : $xml->xpath('//channel/item');
            if (!$items && $xml->getName() !== 'rss' && $xml->getName() !== 'feed') throw new \RuntimeException('Expected RSS or Atom feed.');
            $result = [];
            foreach (array_slice($items ?: [], 0, config('news.max_items')) as $item) {
                $get = function ($name) use ($item) {
                    $values = $item->xpath('./*[local-name()="'.$name.'"]');
                    return $values ? (string) $values[0] : '';
                };
                $url = $get('link');
                if ($format === 'atom') foreach ($item->xpath('./*[local-name()="link"]') as $link) {
                    if (!(string)$link['rel'] || (string)$link['rel'] === 'alternate') { $url = (string)$link['href']; break; }
                }
                $result[] = [
                    'title' => $get('title'), 'url' => $url,
                    'summary' => $get('description') ?: $get('summary'),
                    'content' => $get('encoded') ?: $get('content'),
                    'published_at' => $get('pubDate') ?: $get('published') ?: $get('updated'),
                    'author' => $get('creator') ?: $get('author'),
                ];
            }
            return $result;
        } finally { libxml_clear_errors(); libxml_use_internal_errors($prior); }
    }

    public function normalize(array $item, bool $historicalDataset = false): array
    {
        $plain = fn ($v) => trim(html_entity_decode(strip_tags(is_string($v) ? $v : ''), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
        $title = mb_substr($plain($item['title'] ?? ''), 0, 500);
        $summary = mb_substr($plain($item['summary'] ?? ''), 0, $historicalDataset ? 50000 : 10000);
        $content = mb_substr($plain($item['content'] ?? ''), 0, 500000);
        if (!$title || (!$summary && !$content)) throw new \RuntimeException('Missing title or text.');
        $url = SafeFeedClient::canonical((string)($item['url'] ?? ''));
        $date = null;
        if (!empty($item['published_at'])) {
            try { $date = Carbon::parse($item['published_at'])->utc(); } catch (\Throwable $e) { /* Unknown dates remain unknown. */ }
        }
        $image = null;
        if (!empty($item['image_url'])) { try { $image = SafeFeedClient::canonical($item['image_url']); } catch (\Throwable $e) {} }
        $data = ['canonical_url' => $url, 'url_hash' => hash('sha256', $url), 'title' => $title,
            'summary' => $summary ?: null, 'content' => $content ?: null,
            'author' => mb_substr($plain($item['author'] ?? ''), 0, $historicalDataset ? 10000 : 255) ?: null,
            'image_url' => $image, 'source_published_at' => $date];
        $data['content_hash'] = hash('sha256', json_encode([$title, $summary, $content, $data['author'], $image, $date ? $date->toIso8601String() : null]));
        return $data;
    }
}

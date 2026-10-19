<?php

namespace App\Services\News;

use App\Models\NewsSource;

class ArticleContentExtractor
{
    private $client;

    public function __construct(SafeFeedClient $client)
    {
        $this->client = $client;
    }

    public function extract(NewsSource $source, string $url): string
    {
        $url = SafeFeedClient::canonical($url);
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));
        $domain = strtolower($source->domain);
        $isSubdomain = strlen($host) > strlen($domain) && substr_compare($host, '.'.$domain, -strlen('.'.$domain)) === 0;
        if ($host !== $domain && !$isSubdomain) {
            throw new \RuntimeException('The article URL is outside the configured source domain.');
        }
        if (!class_exists(\DOMDocument::class)) {
            throw new \RuntimeException('The PHP DOM extension is required for full-article extraction.');
        }

        $html = $this->client->get($url);
        $prior = libxml_use_internal_errors(true);
        try {
            $document = new \DOMDocument();
            if (!$document->loadHTML('<?xml encoding="UTF-8">'.$html, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING)) {
                throw new \RuntimeException('The article page is not valid HTML.');
            }
            $xpath = new \DOMXPath($document);
            foreach ($xpath->query('//script|//style|//noscript|//nav|//footer|//form|//aside') ?: [] as $node) {
                if ($node->parentNode) $node->parentNode->removeChild($node);
            }

            $container = null;
            foreach (['//article', '//*[@id="content"]', '//*[@id="main-content"]', '//main', '//*[@role="main"]'] as $query) {
                $nodes = $xpath->query($query);
                if ($nodes && $nodes->length) { $container = $nodes->item(0); break; }
            }
            if (!$container) throw new \RuntimeException('No article content container was found.');

            $parts = [];
            $nodes = $xpath->query('.//p|.//h2|.//h3|.//li', $container);
            foreach ($nodes ?: [] as $node) {
                $text = preg_replace('/\s+/u', ' ', trim($node->textContent));
                if ($text !== '' && mb_strlen($text) >= 20) $parts[] = $text;
            }
            $content = trim(implode("\n\n", array_values(array_unique($parts))));
            $minimum = (int) config('news.min_full_content_chars', 400);
            if (mb_strlen($content) < $minimum) {
                throw new \RuntimeException('The source page did not contain enough readable article text.');
            }
            return mb_substr($content, 0, (int) config('news.max_article_chars', 100000));
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($prior);
        }
    }
}

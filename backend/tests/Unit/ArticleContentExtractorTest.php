<?php

namespace Tests\Unit;

use App\Models\NewsSource;
use App\Services\News\ArticleContentExtractor;
use App\Services\News\SafeFeedClient;
use Tests\TestCase;

class ArticleContentExtractorTest extends TestCase
{
    public function test_it_extracts_readable_article_sections_and_removes_navigation(): void
    {
        config(['news.min_full_content_chars'=>80]);
        $client=\Mockery::mock(SafeFeedClient::class);
        $client->shouldReceive('get')->once()->with('https://example.org/news/covid')->andReturn(
            '<html><body><nav>This navigation text must be removed completely.</nav><main>'.
            '<h2>COVID-19 update</h2><p>'.str_repeat('Verified public health information. ',5).'</p>'.
            '<script>danger()</script></main></body></html>'
        );
        $source=new NewsSource(['domain'=>'example.org']);

        $content=(new ArticleContentExtractor($client))->extract($source,'https://example.org/news/covid');

        $this->assertStringContainsString('COVID-19 update',$content);
        $this->assertStringContainsString('Verified public health information.',$content);
        $this->assertStringNotContainsString('navigation',$content);
        $this->assertStringNotContainsString('danger',$content);
    }

    public function test_it_rejects_article_urls_outside_the_configured_source_domain(): void
    {
        $client=\Mockery::mock(SafeFeedClient::class);
        $client->shouldNotReceive('get');
        $source=new NewsSource(['domain'=>'example.org']);

        $this->expectException(\RuntimeException::class);
        (new ArticleContentExtractor($client))->extract($source,'https://malicious.example.net/news');
    }
}

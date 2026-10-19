<?php
namespace Tests\Unit;
use App\Services\News\FeedParser;
use Tests\TestCase;
class FeedParserTest extends TestCase
{
    public function test_rss_and_atom_are_normalized_and_html_is_removed(): void
    {
        $parser=new FeedParser();
        $rss='<rss><channel><item><title>COVID news</title><link>https://example.org/a?utm_source=x</link><description><![CDATA[<p>Summary</p>]]></description></item></channel></rss>';
        $item=$parser->normalize($parser->parse($rss,'rss')[0]);
        $this->assertEquals('Summary',$item['summary']);
        $this->assertEquals('https://example.org/a',$item['canonical_url']);
        $this->assertNull($item['source_published_at']);
        $atom='<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>COVID news</title><link href="https://example.org/a"/><summary>Summary</summary></entry></feed>';
        $this->assertEquals($item['content_hash'],$parser->normalize($parser->parse($atom,'atom')[0])['content_hash']);
    }
    public function test_external_xml_entities_are_rejected(): void
    {
        $this->expectException(\RuntimeException::class);
        (new FeedParser())->parse('<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///etc/passwd">]><rss/>','rss');
    }
}

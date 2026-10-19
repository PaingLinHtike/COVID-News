<?php
namespace App\Services\News;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

class SafeFeedClient
{
    public static function canonical(string $url): string
    {
        $parts = parse_url(trim($url));
        if (!$parts || ($parts['scheme'] ?? '') !== 'https' || empty($parts['host']) ||
            isset($parts['user']) || isset($parts['pass']) || (isset($parts['port']) && $parts['port'] !== 443)) {
            throw ValidationException::withMessages(['feed_url' => 'Use a public HTTPS URL without embedded credentials or custom ports.']);
        }
        $host = strtolower($parts['host']);
        if (strlen($url) > 2048 || $host === 'localhost' || !str_contains($host, '.')) {
            throw ValidationException::withMessages(['feed_url' => 'Invalid public URL.']);
        }
        parse_str($parts['query'] ?? '', $query);
        foreach (array_keys($query) as $key) if (preg_match('/^(utm_|fbclid$|gclid$)/i', $key)) unset($query[$key]);
        ksort($query);
        return 'https://'.$host.($parts['path'] ?? '/').($query ? '?'.http_build_query($query) : '');
    }

    public function get(string $url): string
    {
        $url = self::canonical($url);
        $host = parse_url($url, PHP_URL_HOST);
        $records = dns_get_record($host, DNS_A | DNS_AAAA);
        $ips = array_values(array_filter(array_map(fn ($r) => $r['ip'] ?? $r['ipv6'] ?? null, $records ?: [])));
        if (!$ips) throw new \RuntimeException('The feed host cannot be resolved.');
        foreach ($ips as $ip) {
            if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
                throw new \RuntimeException('The feed resolves to a private or reserved address.');
            }
        }
        if (!extension_loaded('curl')) throw new \RuntimeException('The PHP curl extension is required for safe feed fetching.');
        // Pin the validated address to prevent DNS rebinding; never follow unvalidated redirects.
        $ip = str_contains($ips[0], ':') ? '['.$ips[0].']' : $ips[0];
        $response = Http::withOptions([
            'allow_redirects' => false, 'stream' => true, 'connect_timeout' => 5, 'read_timeout' => 20,
            'curl' => [CURLOPT_RESOLVE => [$host.':443:'.$ip]],
        ])->timeout(20)->get($url);
        if ($response->status() !== 200) throw new \RuntimeException('Feed returned HTTP '.$response->status().'. Check its canonical feed URL.');
        $body = $response->toPsrResponse()->getBody();
        $result = '';
        while (!$body->eof()) {
            $result .= $body->read(8192);
            if (strlen($result) > config('news.max_feed_bytes')) throw new \RuntimeException('Feed exceeds size limit.');
        }
        return $result;
    }
}

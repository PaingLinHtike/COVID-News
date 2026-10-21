<?php
namespace App\Services\News;

use App\Models\{Article, Category, NewsCandidate, NewsSource};
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class HistoricalNewsImporter
{
    private const COLUMNS = ['title','summary','content','author','source_name','category_name','published_at','url','source_type','external_id'];

    /** Developer-only setup for the existing dataset; no upload endpoint or review queue. */
    public function run(string $path, bool $preview = true): array
    {
        if (!is_file($path) || !is_readable($path)) throw new \RuntimeException('CSV file is not readable.');
        $handle = fopen($path, 'rb');
        try {
            $header = fgetcsv($handle, 0, ',', '"', '');
            if (!$header) throw new \RuntimeException('CSV is empty.');
            $header = array_map(fn ($v) => trim((string)$v, "\xEF\xBB\xBF \t\r\n"), $header);
            // The supplied project dataset has this exact typo. Do not guess other headers.
            $warnings = [];
            if (in_array('ztitle', $header, true)) {
                if (in_array('title', $header, true)) throw new \RuntimeException('CSV contains both title and ztitle. Keep only title.');
                $header = array_map(fn ($v) => $v === 'ztitle' ? 'title' : $v, $header);
                $warnings[] = 'Recognized ztitle as title. The original CSV was not changed.';
            }
            if (count(array_unique($header)) !== count($header) || array_diff(self::COLUMNS, $header)) {
                throw new \RuntimeException('Required unique CSV headers: '.implode(', ', self::COLUMNS));
            }
            if (!Schema::hasColumns('articles', ['import_identity', 'publisher_name', 'content_status'])) {
                throw new \RuntimeException('Run php artisan migrate before previewing or importing historical news.');
            }
            $categories = Category::where('is_active', true)->get()->keyBy('slug');
            if ($categories->isEmpty()) throw new \RuntimeException('No enabled categories. Run php artisan db:seed --class=NewsSeeder first.');
            $report = ['seen'=>0,'ready'=>0,'created'=>0,'duplicates'=>0,'future'=>0,'invalid'=>0,'historical'=>0,'recent'=>0,'issues'=>[], 'warnings'=>$warnings, 'groups'=>[]];
            $seenUrls = []; $seenIdentities = [];
            while (($values = fgetcsv($handle, 0, ',', '"', '')) !== false) {
                if (count($values) === 1 && trim((string)$values[0]) === '') continue;
                $row = ++$report['seen'] + 1;
                try {
                    if (count($values) !== count($header)) throw new \RuntimeException('Wrong number of columns.');
                    $raw = array_combine($header, $values);
                    foreach ($raw as $key=>$value) {
                        if (!mb_check_encoding((string)$value, 'UTF-8')) throw new \RuntimeException('Use UTF-8 encoding.');
                        $raw[$key] = trim((string)$value);
                    }
                    foreach (['title'=>500,'summary'=>50000,'content'=>500000,'author'=>10000,'source_name'=>500,'source_type'=>50,'external_id'=>500] as $key=>$max) {
                        if (mb_strlen($raw[$key]) > $max) throw new \RuntimeException($key.' exceeds '.$max.' characters; review this row rather than truncating it.');
                    }
                    if (!$raw['source_name'] || !$raw['source_type']) throw new \RuntimeException('Source name and provider are required.');
                    // Reject fuzzy dates and impossible calendar dates instead of guessing.
                    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/', $raw['published_at'], $dateParts)
                        || !checkdate((int)$dateParts[2], (int)$dateParts[3], (int)$dateParts[1])) throw new \RuntimeException('published_at must be a valid YYYY-MM-DD or ISO-8601 date.');
                    $date = Carbon::parse($raw['published_at'], 'UTC')->utc();
                    if ($date->isFuture()) {
                        $report['future']++;
                        $this->issue($report, $row, 'Future publication date: '.$raw['published_at']);
                        continue;
                    }
                    $category = Str::slug($raw['category_name']);
                    if (!$categories->has($category)) throw new \RuntimeException('Unknown or disabled category: '.$raw['category_name'].'. Seed or enable the category before retrying.');
                    $categoryId = $categories->get($category)->id;
                    $data = app(FeedParser::class)->normalize($raw, true);
                    $provider = Str::lower($raw['source_type']);
                    $identity = $this->identity($provider, $raw['external_id'], $data['canonical_url']);
                    if (isset($seenUrls[$data['url_hash']]) || isset($seenIdentities[$identity]) || $this->exists($data['url_hash'], $identity)) {
                        $report['duplicates']++;
                        continue;
                    }
                    if (!$preview) {
                        $created = DB::transaction(function () use ($data, $raw, $categoryId, $provider, $identity) {
                            $domain = strtolower(parse_url($data['canonical_url'], PHP_URL_HOST));
                            // CSV sources are never automatically enabled for scheduled fetching.
                            $source = NewsSource::withTrashed()->firstOrCreate(['domain'=>$domain], [
                                'name'=>mb_substr($raw['source_name'],0,150), 'slug'=>'csv-'.substr(hash('sha256',$domain),0,24),
                                'website_url'=>'https://'.$domain, 'feed_url'=>null, 'source_type'=>'publisher', 'is_active'=>false,
                            ]);
                            NewsSource::withTrashed()->whereKey($source->id)->lockForUpdate()->first();
                            if ($this->exists($data['url_hash'], $identity)) return false;
                            $id = (string)Str::uuid();
                            $publishedAt = $data['source_published_at'];
                            unset($data['source_published_at']);
                            $article = Article::create($data + [
                                'id'=>$id, 'slug'=>Str::limit(Str::slug($data['title']),150,'').'-'.$id,
                                'source_id'=>$source->id, 'fetched_at'=>now(), 'status'=>'published',
                                // The developer selects the vetted setup file for direct publication.
                                'approved_at'=>now(), 'published_at'=>$publishedAt,
                                'publisher_name'=>$raw['source_name'], 'provider'=>$provider,
                                'external_id'=>$raw['external_id'] ?: null, 'import_identity'=>$identity,
                            ]);
                            $article->categories()->attach($categoryId, ['is_primary'=>true,'created_at'=>now()]);
                            // Initial scope is Expo display. RAG synchronization remains a separate operation.
                            return true;
                        });
                        if (!$created) { $report['duplicates']++; continue; }
                        $report['created']++;
                    }
                    $seenUrls[$data['url_hash']] = true; $seenIdentities[$identity] = true;
                    $report['ready']++;
                    $age = $date->lt(Article::recentCutoff()) ? 'historical' : 'recent';
                    $report[$age]++;
                    $groupKey = $category.':'.$date->year;
                    if (!isset($report['groups'][$groupKey])) $report['groups'][$groupKey] = [
                        'category'=>$categories->get($category)->name, 'year'=>$date->year, 'historical'=>0, 'recent'=>0,
                    ];
                    $report['groups'][$groupKey][$age]++;
                } catch (\Illuminate\Database\QueryException $e) {
                    // Database failures are not bad CSV rows. Never print SQL bindings or credentials.
                    throw new \RuntimeException('Database operation failed at CSV record '.$row.' after '.$report['created'].' articles were created. Check the database connection and run php artisan migrate, then retry the same file; existing records will be skipped.');
                } catch (\Throwable $e) {
                    $report['invalid']++;
                    $this->issue($report, $row, $e->getMessage());
                }
            }
            ksort($report['groups']);
            $report['groups'] = array_values($report['groups']);
            return ['preview'=>$preview] + $report;
        } finally { fclose($handle); }
    }

    private function exists(string $urlHash, string $identity): bool
    {
        return NewsCandidate::where('url_hash',$urlHash)->exists()
            || Article::withTrashed()->where('url_hash',$urlHash)->orWhere('import_identity',$identity)->exists();
    }

    private function identity(string $provider, string $externalId, string $url): string
    {
        // PMC and Europe PMC may distribute the exact same paper under different URLs.
        if (in_array($provider,['pmc','europe_pmc'],true) && preg_match('/\bPMC\d+\b/i', $externalId.' '.$url, $match)) return hash('sha256', strtoupper($match[0]));
        return hash('sha256', $externalId !== '' ? $provider.':'.$externalId : $url);
    }

    private function issue(array &$report, int $row, string $message): void
    {
        // Bound report size; never store article bodies or credentials in the report.
        if (count($report['issues']) < 100) $report['issues'][] = ['row'=>$row, 'message'=>mb_substr($message,0,500)];
    }
}

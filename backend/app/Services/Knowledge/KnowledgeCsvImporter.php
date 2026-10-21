<?php

namespace App\Services\Knowledge;

use App\Models\DatasetImport;
use App\Models\KnowledgeEntry;
use App\Models\NewsSource;
use App\Models\SourceDocument;
use App\Models\User;
use App\Services\News\SafeFeedClient;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class KnowledgeCsvImporter
{
    public function import(string $path, string $name, string $version, ?User $user = null): DatasetImport
    {
        $realPath = realpath($path);
        if (!$realPath || !is_file($realPath) || !is_readable($realPath)) {
            throw ValidationException::withMessages(['path' => 'The CSV file does not exist or cannot be read.']);
        }
        if (strtolower((string) pathinfo($realPath, PATHINFO_EXTENSION)) !== 'csv') {
            throw ValidationException::withMessages(['path' => 'Knowledge imports must use a CSV file.']);
        }
        if (filesize($realPath) > config('knowledge.max_file_bytes')) {
            throw ValidationException::withMessages(['path' => 'The CSV file exceeds the configured size limit.']);
        }

        $checksum = hash_file('sha256', $realPath);
        $existing = DatasetImport::where('file_checksum', $checksum)->first();
        if ($existing) {
            throw ValidationException::withMessages(['path' => 'This exact file was already imported as '.$existing->id.'.']);
        }

        $rows = $this->readRows($realPath);
        $import = DatasetImport::create([
            'id' => (string) Str::uuid(),
            'name' => mb_substr(trim($name), 0, 255),
            'version' => mb_substr(trim($version), 0, 50),
            'original_filename' => mb_substr(basename($realPath), 0, 255),
            'file_checksum' => $checksum,
            'row_count' => count($rows),
            'status' => 'processing',
            'imported_by' => $user ? $user->id : null,
            'started_at' => now(),
        ]);

        try {
            DB::transaction(function () use ($rows, $import, $checksum) {
                $documents = [];
                foreach ($rows as $row) {
                    $documents[$row['url']][] = $row;
                }

                foreach ($documents as $url => $documentRows) {
                    $sourceName = $documentRows[0]['source'];
                    $source = $this->source($sourceName, $url);
                    $document = SourceDocument::create([
                        'id' => (string) Str::uuid(),
                        'dataset_import_id' => $import->id,
                        'source_id' => $source->id,
                        'url' => $url,
                        'url_hash' => hash('sha256', $url),
                        'title' => mb_substr($sourceName.' COVID-19 knowledge', 0, 500),
                        'retrieved_at' => now(),
                        'document_checksum' => hash('sha256', json_encode(array_map(function ($row) {
                            return [$row['question'], $row['answer']];
                        }, $documentRows), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)),
                        'review_status' => 'unreviewed',
                    ]);

                    foreach ($documentRows as $row) {
                        KnowledgeEntry::create([
                            'id' => (string) Str::uuid(),
                            'source_document_id' => $document->id,
                            'source_row_number' => $row['row_number'],
                            'original_question' => $row['question'],
                            'normalized_question' => $this->normalizeQuestion($row['question']),
                            'answer' => $row['answer'],
                            'language' => 'en',
                            'historical' => true,
                            'review_status' => 'unreviewed',
                            'row_hash' => hash('sha256', $checksum.'|'.$row['row_number'].'|'.$url.'|'.$row['question'].'|'.$row['answer']),
                        ]);
                    }
                }
            });
            $import->update(['status' => 'completed', 'completed_at' => now(), 'error_summary' => null]);
        } catch (\Throwable $error) {
            $import->update([
                'status' => 'failed',
                'completed_at' => now(),
                'error_summary' => mb_substr($error->getMessage(), 0, 2000),
            ]);
            throw $error;
        }

        return $import->fresh('documents.entries');
    }

    private function readRows(string $path): array
    {
        $handle = fopen($path, 'rb');
        if (!$handle) {
            throw ValidationException::withMessages(['path' => 'The CSV file could not be opened.']);
        }

        try {
            $header = fgetcsv($handle, 0, ',', '"', '');
            if (!is_array($header)) {
                throw ValidationException::withMessages(['file' => 'The CSV file is empty.']);
            }
            $header = array_map(function ($value) {
                return strtolower(trim(preg_replace('/^\xEF\xBB\xBF/', '', (string) $value)));
            }, $header);
            $required = config('knowledge.required_headers');
            if (array_diff($required, $header) || count($header) !== count(array_unique($header))) {
                throw ValidationException::withMessages(['file' => 'CSV headers must include unique source, url, question, and answer columns.']);
            }
            $indexes = array_flip($header);
            $rows = [];
            $rowNumber = 1;
            while (($values = fgetcsv($handle, 0, ',', '"', '')) !== false) {
                $rowNumber++;
                if (count($values) === 1 && trim((string) $values[0]) === '') continue;
                if (count($values) !== count($header)) {
                    throw ValidationException::withMessages(['file' => "CSV row {$rowNumber} has the wrong number of columns."]);
                }
                $source = trim((string) $values[$indexes['source']]);
                $question = trim((string) $values[$indexes['question']]);
                $answer = trim((string) $values[$indexes['answer']]);
                if ($source === '' || $question === '' || $answer === '') {
                    throw ValidationException::withMessages(['file' => "CSV row {$rowNumber} has a blank required value."]);
                }
                if (mb_strlen($question) > config('knowledge.max_question_chars') || mb_strlen($answer) > config('knowledge.max_answer_chars')) {
                    throw ValidationException::withMessages(['file' => "CSV row {$rowNumber} exceeds the allowed text length."]);
                }
                try {
                    $url = SafeFeedClient::canonical((string) $values[$indexes['url']]);
                } catch (\Throwable $error) {
                    throw ValidationException::withMessages(['file' => "CSV row {$rowNumber} contains an invalid public HTTPS URL."]);
                }
                $rows[] = compact('source', 'url', 'question', 'answer') + ['row_number' => $rowNumber];
                if (count($rows) > config('knowledge.max_rows')) {
                    throw ValidationException::withMessages(['file' => 'The CSV file exceeds the configured row limit.']);
                }
            }
            if (!$rows) {
                throw ValidationException::withMessages(['file' => 'The CSV file contains no knowledge rows.']);
            }
            return $rows;
        } finally {
            fclose($handle);
        }
    }

    private function source(string $name, string $url): NewsSource
    {
        $domain = strtolower((string) parse_url($url, PHP_URL_HOST));
        $existing = NewsSource::withTrashed()->where('domain', $domain)->lockForUpdate()->first();
        if ($existing) return $existing;

        $baseSlug = Str::slug($name) ?: Str::slug($domain);
        $slug = mb_substr($baseSlug, 0, 145);
        $suffix = 1;
        while (NewsSource::withTrashed()->where('slug', $slug)->exists()) {
            $slug = mb_substr($baseSlug, 0, 140).'-'.$suffix++;
        }
        return NewsSource::create([
            'name' => mb_substr($name, 0, 150),
            'slug' => $slug,
            'domain' => $domain,
            'website_url' => 'https://'.$domain.'/',
            'feed_url' => null,
            'feed_format' => 'rss',
            'source_type' => 'dataset',
            'license_notes' => 'Historical knowledge dataset source; review before RAG use.',
            'is_active' => false,
            'fetch_full_content' => false,
        ]);
    }

    private function normalizeQuestion(string $question): string
    {
        $normalized = mb_strtolower(trim($question));
        $normalized = preg_replace('/[^\pL\pN]+/u', ' ', $normalized);
        return trim(preg_replace('/\s+/u', ' ', (string) $normalized));
    }
}

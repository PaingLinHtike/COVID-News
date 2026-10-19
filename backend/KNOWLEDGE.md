# Historical knowledge import and RAG synchronization

PostgreSQL is the canonical store for historical COVID-19 Q&A. Chroma contains only searchable copies of records that have an explicit `approved` review. Historical entries never appear in the news REST API.

## CSV format

The importer requires these unique headers. Their order does not matter:

```csv
source,url,question,answer
World Health Organization,https://example.org/covid-faq,What are the symptoms?,Historical reviewed answer text.
```

Every value is required. URLs must be public HTTPS URLs. The importer validates every row before creating the import, preserves the original question and answer, groups rows by source URL, and blocks re-importing the same file checksum.

## Import

From the `backend` folder on Windows:

```bat
php artisan knowledge:import "C:\path\to\process_v1(1).csv" --name="COVID-19 FAQ historical corpus" --version=v1 --user=YOUR_ACCOUNT_EMAIL
```

The command prints the import UUID and record counts. Imported entries start as `unreviewed`; they are not searchable by the chatbot.

Inspect an import in PostgreSQL or pgAdmin before approving it. Review the source, medical accuracy, date, and whether each answer is still safe as historical background. Set `valid_until` for knowledge that must automatically expire.

## Review

Approve one entry:

```bat
php artisan knowledge:review approved --entry=KNOWLEDGE_ENTRY_UUID --notes="Reviewed against the linked source" --user=YOUR_ACCOUNT_EMAIL
```

After reviewing every entry in one import, approve that import as a batch:

```bat
php artisan knowledge:review approved --import=IMPORT_UUID --notes="Dataset review completed" --user=YOUR_ACCOUNT_EMAIL
```

The command asks for confirmation when more than one record will change. `--force` is available for an intentional non-interactive run. Do not bulk approve a medical dataset before reviewing it.

Reject or expire records with the same command:

```bat
php artisan knowledge:review rejected --entry=KNOWLEDGE_ENTRY_UUID --notes="Unsupported answer"
php artisan knowledge:review expired --entry=KNOWLEDGE_ENTRY_UUID --notes="Superseded guidance"
```

Every decision is appended to `knowledge_reviews`. Approval queues indexing. Rejection or expiry queues removal when the record was previously indexed. `knowledge:expire` runs hourly and expires approved entries whose `valid_until` time has passed.

## RAG recovery and reconciliation

Keep FastAPI and the Laravel `news` queue worker running. Both article and knowledge indexing use the protected internal API and the shared `RAG_INGEST_TOKEN`.

```bat
php artisan knowledge:retry-index
php artisan rag:reconcile --dry-run --prune
php artisan rag:reconcile --all --prune
```

The dry run reports stale records and orphan vectors without changing anything. `--all` refreshes existing vectors to the current metadata contract. The normal reconciliation queues PostgreSQL records and, with `--prune`, deletes vector records that no longer have an eligible canonical article or knowledge entry.

For time-sensitive questions such as “What is the latest guidance?”, retrieval searches approved news articles only. Other questions may use both content types, but the prompt and API citations label historical knowledge explicitly.

## Verification queries

Use pgAdmin or Laravel Tinker to confirm:

- `dataset_imports.status = completed`
- the expected number of `source_documents` and `knowledge_entries`
- unreviewed/rejected/expired entries have no active `rag_indexed_at`
- approved entries receive `rag_indexed_at` after the queue worker succeeds
- `index_error` stays null after successful indexing

Never put the RAG token, database password, Telegram token, or webhook secret in the CSV or commit them to GitHub.

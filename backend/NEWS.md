# Phase 1, Phase 3, and Phase 6 operations

Phase 1 adds PostgreSQL news tables, scheduled RSS/Atom/JSON imports, Telegram review, source administration, published-news APIs, frontend news loading, and durable RAG indexing jobs. Newly collected stories are pending. An admin must approve each story before it appears in the app. Rejection keeps the candidate and review history without publishing it.

## Before starting

- Rotate the Telegram token and webhook secret shared in chat. Put replacement secrets only in local environment files; do not paste them into commits or screenshots.
- Back up `covid19_news` before applying migrations. Do not run `migrate:fresh` against your existing database.
- Use your existing PHP/Composer installation with `pdo_pgsql`, `curl`, `mbstring`, and `SimpleXML`. The code is intended for PHP 8+. Existing Laravel 8 dependencies emit deprecation warnings on PHP 8.5; upgrading the framework/dependencies is a separate task. Keep displayed PHP errors off for JSON API responses and log errors instead.
- Keep FastAPI on loopback/internal networking. Run a single FastAPI worker for this local Chroma deployment. A public HTTPS Laravel endpoint is required for Telegram callbacks.
- Keep the scheduler and news queue worker running. Closing the terminal or sleeping your laptop stops processing. An always-on server is required for unattended collection.

## 1. Local configuration

Keep your existing `APP_KEY`, PostgreSQL password, and other settings. In `backend/.env` configure:

```dotenv
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=covid19_news
DB_USERNAME=postgres
DB_PASSWORD="YOUR_LOCAL_DATABASE_PASSWORD"

RAG_SERVICE_URL=http://127.0.0.1:8000
RAG_INGEST_TOKEN=REPLACE_WITH_A_NEW_RANDOM_SECRET
TELEGRAM_BOT_TOKEN=REPLACE_WITH_ROTATED_BOT_TOKEN
TELEGRAM_ADMIN_IDS=YOUR_NUMERIC_TELEGRAM_USER_ID
TELEGRAM_ADMIN_CHAT_ID=YOUR_NUMERIC_PRIVATE_CHAT_ID
TELEGRAM_WEBHOOK_SECRET=REPLACE_WITH_NEW_RANDOM_SECRET
```

The webhook secret must be 32–256 letters, digits, underscores, or hyphens. Generate two independent secrets locally, for example run `python -c "import secrets; print(secrets.token_hex(32))"` separately for the webhook and RAG secret. Put the same `RAG_INGEST_TOKEN` value in the repository-root `.env` for FastAPI. Telegram settings belong only in the backend environment. Never use `EXPO_PUBLIC_` for a secret.

`TELEGRAM_ADMIN_IDS` accepts comma-separated user IDs. Only active records in `telegram_admins` can approve items. `TELEGRAM_ADMIN_CHAT_ID` selects the private chat that receives previews and accepts commands. The first setup is intended for one administrator. Start a conversation with the bot using Telegram's Start button before sending previews.

From `backend`:

```bat
php artisan config:clear
php artisan migrate
php artisan db:seed --class=NewsSeeder
php artisan news:configure-admins
```

To also authorize an existing app account for the admin REST API:

```bat
php artisan news:configure-admins --email=YOUR_REGISTERED_APP_EMAIL
```

This links every ID currently configured in `TELEGRAM_ADMIN_IDS` to that account. Removing an ID from `.env` does not revoke an existing admin; set that admin's `is_active` to false in PostgreSQL. Do not re-run the configure command with a revoked ID still listed, because it explicitly reactivates configured admins.

## 2. Run the services

Use separate Windows CMD terminals. Commands below assume each terminal starts in the repository root.

FastAPI (existing virtual environment and model dependencies installed):

```bat
python -m uvicorn src.api.main:app --host=127.0.0.1 --port=8000
```

Laravel development HTTP server:

```bat
cd backend
set PHP_CLI_SERVER_WORKERS=
php -d "display_errors=0" -d "display_startup_errors=0" -d "log_errors=1" -S 0.0.0.0:8080 -t public server.php
```

News worker (one worker initially):

```bat
cd backend
php artisan queue:work database --queue=news --sleep=2 --tries=4 --timeout=180
```

Scheduler for local development:

```bat
cd backend
php artisan schedule:work
```

The schedule calls `news:fetch` every 30 minutes. Production should run `php artisan schedule:run` every minute with an OS scheduler, plus a supervised news worker. The database queue uses a 240-second retry interval, longer than the 180-second job timeout. Queue rows are inserted inside the same database transaction as approval so workers only see committed work.

Expo:

```bat
cd frontend
npx expo start --clear
```

Set `frontend/.env` to `EXPO_PUBLIC_API_URL=http://YOUR_COMPUTER_LAN_IP:8080/api` for a physical phone on the same network. Keep FastAPI internal; the phone calls Laravel. Restart the news worker and FastAPI after changing their environment configuration.

## 3. Register the Telegram webhook

Expose Laravel through a development HTTPS tunnel or deploy it to your HTTPS host. Keep `APP_DEBUG=false` when exposing it. After the public endpoint is reachable, run from `backend`:

```bat
php artisan telegram:webhook https://YOUR_HTTPS_HOST/api/telegram/webhook
```

This command changes the bot's webhook only when you run it. If an existing Python bot already receives this bot's updates, coordinate the switch first: a bot cannot use `getUpdates` polling while a webhook is registered. The new Laravel handler implements the news commands below; unrelated commands from an old bot are not migrated automatically.

Laravel verifies the secret header, active Telegram sender, configured chat, and pending candidate state. Repeated update IDs or approval clicks do not duplicate reviews/publication. Keep the token private and retain the HTTPS endpoint while the bot is in use.

## 4. Add supported news sources

No live feeds are enabled automatically. Supply a verified HTTPS RSS/Atom feed or a JSON endpoint matching the adapter below. Check source permissions and attribution. Redirects, private/reserved IP destinations, custom ports, and embedded URL credentials are rejected. Use the final feed URL after any redirects. HTML-only websites and provider-specific/authenticated APIs need their own adapter.

Add a source without writing JSON:

1. Send `/addsource` to the Telegram bot.
2. Enter the source name.
3. Enter its main HTTPS website address.
4. Enter its RSS, Atom, or API feed address.
5. Use the buttons to choose the feed type and source type.
6. Choose whether Laravel should collect full article text.
7. Choose whether to enable the source immediately.

The bot creates the slug automatically and shows a confirmation. Send `/cancel`
at any time to stop without creating a source. Use `/sources` afterward to see
the new source and its ID.

Use the actual returned source ID. The importer accepts `rss`, `atom`, or `api`. The `api` format is a JSON object:

```json
{"articles":[{"title":"COVID-19 news title","url":"https://example.org/news/1","summary":"Publisher-provided summary","content":"Optional licensed full text","published_at":"2026-10-19T00:00:00Z","author":"Optional author","image_url":"https://example.org/image.jpg"}]}
```

Title, URL, and either summary or content are required. Unknown publication dates remain null. RSS/Atom imports preserve available plain-text summaries/content. By default, the importer does not retrieve linked article pages; the optional per-source setting below enables it explicitly. The frontend always links to the original article. Automatic filtering currently uses English COVID-related keywords; add reviewed language rules before enabling feeds in other languages.

### Optional full-article text

RSS feeds often contain only a short description. For a source whose permissions you have reviewed, enable the opt-in article extractor:

```text
/editsource 1 {"fetch_full_content":true}
```

Replace `1` with the source ID from `/sources`, then run `php artisan news:fetch --source=1`. The importer fetches full text only for COVID-matching feed items and only when the article URL is on the configured source domain or one of its subdomains. It extracts readable headings, paragraphs, and list items from the page's article/main region, strips navigation and scripts, and stores up to 100,000 characters. The Telegram preview says when full text was captured.

Extraction is best effort because publisher HTML can change. If extraction fails, the candidate is still created with the feed summary and records `content_fetch_error` for administrators. It never invents or AI-expands medical content. Disable it with `/editsource 1 {"fetch_full_content":false}`. Do not enable full-text collection unless the source's access and reuse terms permit it.

Turning it on can create a new candidate revision for an article previously imported with only a summary, because the fuller body changes the content hash. Approve the new revision to replace the published body and refresh its RAG vectors.

Import once without waiting for the scheduler:

```bat
php artisan news:fetch
```

| Telegram command | Behavior |
| --- | --- |
| `/help` | Lists available commands |
| `/sources 1` | Lists 10 configured sources per page |
| `/addsource` | Starts a guided, one-question-at-a-time source setup |
| `/editsource ID {JSON}` | Updates source fields |
| `/enablesource ID` / `/disablesource ID` | Controls future imports; existing approved articles remain available |
| `/pending 1` | Delivers or refreshes 5 pending previews per page |
| `/stats` | Shows pending/published counts and recent failed imports |
| Approve / Reject buttons | Records the review and publishes or rejects the candidate |

The queue sends each preview. Approve publishes the article immediately and queues indexing; the app shows it on the next focus/refresh. Indexing failure does not undo publication. `/pending` retries preview delivery after configuration problems. A changed story at the same canonical URL becomes a new candidate; older pending revisions are superseded and cannot be approved. Previously approved content remains visible until the new revision is approved.

Optional fictional review fixture, local/testing only:

```bat
php artisan db:seed --class=NewsDemoSeeder
```

This inserts a clearly labeled pending demo candidate and a disabled source. It sends no message until `/pending` is used. Do not approve demo content into a real news feed. The normal `NewsSeeder` only creates the seven categories.

## 5. REST API and editorial controls

All article/category and admin routes require the existing Sanctum bearer token. Admin routes additionally require a linked, active `telegram_admins` record. The webhook uses its own header/sender checks.

| Method/path (after `/api`) | Purpose |
| --- | --- |
| `GET /articles` | Published articles; `page`, `per_page` (max 30), `search`, `category`, `source`, `published_after`, `ids`, `section` |
| `GET /articles/{uuid-or-slug}` | Published detail, including available content |
| `GET /categories` | Active categories |
| `GET /categories/{slug}/articles` | Category feed |
| `GET/POST /admin/news/sources` | List/create sources |
| `PATCH /admin/news/sources/{id}` | Edit/enable/disable a source |
| `GET /admin/news/pending` | Paginated pending candidates |
| `POST /admin/news/candidates/{uuid}/review` | `{"decision":"approved"}` or `{"decision":"rejected"}` |
| `GET /admin/news/stats` | Counts and import runs |
| `PATCH /admin/news/articles/{uuid}` | Archive/republish an approved story, set `category_ids`, or feature it |

To feature a story, patch `{"section":"trending","rank":1}` or use `editor_pick`; `{"section":null}` removes its featured placement. This first version uses editorial ranking, not fabricated popularity counts. `{"status":"archived"}` removes it from public news and queues removal from the vector index. `{"status":"published"}` requires prior approval. A category list assigns its first category as primary. Featured date windows are stored in PostgreSQL and enforced in feed queries.

Article lists return `{"data":[...],"meta":{"page":1,"last_page":1,"total":0}}`; detail returns `{"data":{...}}`. Search uses PostgreSQL full-text search with the `simple` dictionary. All list/detail routes exclude drafts, archived/soft-deleted articles, and unapproved records.

## 6. RAG indexing and recovery

The root FastAPI service now supports protected `PUT/DELETE /api/articles/{uuid}` endpoints using `X-RAG-Token`. Laravel supplies the shared `RAG_INGEST_TOKEN`. Approved text is split by the embedding model's token budget and upserted into the existing configured Chroma collection. IDs and metadata preserve the article UUID and content revision. Retries replace the same revision; newer revisions remove old article chunks after successful indexing. Existing FAQ vectors remain intact. API citations include `article_id` where available.

If the service was offline, fix it and run:

```bat
php artisan news:retry-index
php artisan queue:failed
```

`news:retry-index` also retries failed removal for archived/deleted articles. Use `queue:retry FAILED_JOB_UUID` to retry a particular failed message job after checking the failure. Until removal succeeds, an archived article can remain in vector search; monitor `index_error` and the worker. PostgreSQL publication and Chroma indexing are separate operations.

Historical CSV knowledge is imported, reviewed, indexed, expired, and reconciled through the workflow in [`KNOWLEDGE.md`](KNOWLEDGE.md). Only approved entries are retrievable. Current-news questions search approved article vectors only; other answers label historical citations explicitly.

Import outcomes live in `ingestion_runs`, source edits in `news_source_changes`, reviews in `article_reviews`, webhook deduplication in `telegram_updates`, and durable work in `jobs`/`failed_jobs`. Poll `/stats` and review failed jobs as part of deployment monitoring. Raw exception URLs containing Telegram credentials are not logged by the Telegram client.

## 7. Verification and scope

Workspace verification (2026-10-19): frontend typecheck/lint and 23 frontend tests passed; six Python API/indexing tests passed, including the existing chat API tests. All 80 PHP files in app/config/database/routes/tests parsed successfully in a PHP syntax parser. PHP/Composer and PostgreSQL were not available for runtime verification here, so Laravel migrations, the Laravel test suite, real feed delivery, Telegram callbacks, and live embedding generation still require the local smoke check below. No live webhook, database, bot token, or GitHub branch was changed during implementation.

From `backend`, run `php artisan test --filter=NewsApiTest` and `php artisan test --filter=FeedParserTest` with the test SQLite extension installed, then run the full suite. These tests use isolated in-memory data and mocked feeds and do not contact Telegram. Separately verify migrations and full-text search against a disposable PostgreSQL database before production deployment; SQLite tests cannot validate PostgreSQL-specific SQL or concurrency.

From the repository root run `python -m pytest tests/test_news_index.py tests/test_news_api.py`; from `frontend` run `npm run typecheck`, `npm run lint`, and `npm test`. Indexing tests use fake models/collections and do not download embeddings or call an LLM.

Manual smoke check: fetch a verified source → receive preview → reject one item and approve another → refresh Home/Search → open and bookmark the approved article → confirm its RAG indexing timestamp → ask a related question → archive the article and verify both feed exclusion and completed index removal. Also test unauthorized sender, duplicate clicks, and restarting the worker with jobs waiting.

Implemented support tables beyond the initial plan: `jobs` is needed now for previews/indexing; `telegram_updates` deduplicates deliveries; `news_source_changes` records configuration edits. Candidate uniqueness is `(url_hash, content_hash)` to allow reviewed revisions; each candidate has one final review. Article URL uniqueness uses a SHA-256 URL hash to avoid oversized PostgreSQL index entries. Sources start disabled; publication dates can be null rather than invented.

Home, Explore, Search, Category, Article, and Saved now use published database records. Saved IDs remain stored on this device until Phase 4. Statistics/notifications remain their existing demo behavior until Phase 7. Persistent background chat jobs, cross-device bookmarks, and a public admin dashboard are later phases. Historical CSV import and canonical RAG synchronization are implemented.

References: [Laravel 8 scheduling](https://laravel.com/docs/8.x/scheduling), [Laravel 8 queues](https://laravel.com/docs/8.x/queues), [Telegram Bot API](https://core.telegram.org/bots/api).

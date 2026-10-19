# COVID-19 News Database Plan

## 1. Purpose

This document defines the remaining database work for the COVID-19 news and RAG chatbot application.

PostgreSQL will be the source of truth for application data. Laravel will own the public REST API, authentication, news data, user data, and persistent chat records. FastAPI will remain an internal service responsible for retrieval and answer generation.

The project has two different content types that must remain separate:

1. **Live news content** for Home, Explore, Search, Category, Article, Saved, and Statistics screens.
2. **Historical knowledge content** imported from `process_v1(1).csv` for RAG retrieval and testing.

The CSV contains 479 question-and-answer rows from 56 URLs and 15 publishers. It does not contain complete news article metadata, so it must not be imported directly into `articles` or displayed as current news.

## 2. Current database baseline

Laravel already has these migrated tables:

| Table | Current purpose | Status |
| --- | --- | --- |
| `users` | Registered user accounts | Existing |
| `password_resets` | Password reset tokens | Existing |
| `personal_access_tokens` | Laravel Sanctum API tokens | Existing |
| `failed_jobs` | Failed Laravel queue jobs | Existing |
| `migrations` | Applied migration history | Existing |

## 3. Data ownership

| Component | Owns | Does not own |
| --- | --- | --- |
| PostgreSQL | Users, articles, categories, sources, bookmarks, preferences, chat history, job state, statistics, notifications, and RAG metadata | Generated vector files or model weights |
| Laravel | Authentication, authorization, REST API, validation, ingestion orchestration, queues, and database writes | Embedding generation and answer generation |
| FastAPI | Retrieval, embeddings, prompt construction, and AI answers | User authentication or canonical application records |
| Expo frontend | Presentation, short-lived UI state, and offline cache | Canonical news, bookmarks, preferences, or chat history |

## 4. Implementation phases

| Phase | Priority | Main outcome | Tables |
| --- | --- | --- | --- |
| 1. Live news and editorial approval | High | Fetch approved feeds every 30 minutes, review candidates through Telegram, and show only approved articles in the app | `news_sources`, `categories`, `news_candidates`, `article_reviews`, `telegram_admins`, `articles`, `article_category`, `featured_articles`, `ingestion_runs` |
| 2. CSV knowledge import | High | Import the historical Q&A dataset without treating it as current news | `dataset_imports`, `source_documents`, `knowledge_entries`, `knowledge_reviews` |
| 3. News REST API | High | Provide paginated article, category, search, and featured-content endpoints | Uses Phase 1 tables |
| 4. Persistent user data | High | Synchronize profiles, settings, onboarding, and saved articles across devices | `user_profiles`, `user_preferences`, `bookmarks` |
| 5. Persistent AI chat | High | Retain conversations and allow requests to finish after the app closes | `conversations`, `messages`, `message_sources`, `chat_runs`, `jobs` |
| 6. RAG indexing | High | Link vectors and citations to canonical PostgreSQL records | Uses article and knowledge tables |
| 7. Statistics and notifications | Medium | Replace sample charts and enable push/in-app notifications | `statistics_locations`, `statistics_metrics`, `statistics_observations`, `notification_devices`, `notifications` |

## 5. Database conventions

| Rule | Decision |
| --- | --- |
| Time zone | Store timestamps in UTC and convert them for display in the client |
| Content identifiers | Use UUIDs for articles, documents, knowledge entries, conversations, messages, and chat runs |
| User identifiers | Keep Laravel's existing `BIGINT` user IDs |
| Deletion | Use soft deletes for articles, conversations, and messages where recovery is useful |
| URLs | Store canonical URLs and enforce uniqueness where appropriate |
| Imports | Store a checksum and import version so the same file cannot be imported accidentally twice |
| Medical freshness | Keep publication, retrieval, review, validity, and archive dates separate |
| Search | Begin with PostgreSQL full-text search; add a dedicated search service only if needed later |
| Vector index | Keep the current vector technology initially and store PostgreSQL record IDs in vector metadata |
| Sensitive values | Never store plaintext passwords, Sanctum tokens, or third-party API secrets in application tables |

---

# Phase 1: Live news and editorial approval

Implementation setup and commands: [`backend/NEWS.md`](../backend/NEWS.md). The first implementation includes the read-only news APIs needed by the frontend and the initial approved-article indexing path. Deployment and PostgreSQL verification are required before calling this phase operational. Candidate revisions use `(url_hash, content_hash)` uniqueness and one final review per candidate; older pending revisions become `superseded`. Supporting `jobs`, `telegram_updates`, and `news_source_changes` tables provide durable work, webhook deduplication, and source-change auditing. Sources default to disabled, and unknown publication dates remain null. These implementation choices supersede conflicting illustrative schema details below.

Laravel handles scheduling, importing, approval, publication, and source management; no n8n workflow is required. The Telegram bot is an admin interface, while PostgreSQL holds the authoritative state. A newly fetched item is saved as a **candidate** first. Only an authorized admin's approval creates or publishes a public article and queues its RAG indexing. Rejected candidates remain recorded for audit and are never returned by the public news API.

### Phase 1 flow

| Step | Actor | Action | Database effect |
| --- | --- | --- | --- |
| 1 | Laravel scheduler | Starts `news:fetch` every 30 minutes | Opens an `ingestion_runs` record per source |
| 2 | News importer | Reads enabled RSS/API sources, validates URLs and content, checks duplicates | Inserts new `news_candidates` with `pending` status |
| 3 | Telegram bot | Sends a preview with Approve and Reject buttons to authorized admins | Records delivery metadata on the candidate |
| 4A | Admin approval | Laravel verifies webhook secret, Telegram admin identity, and pending state | Atomically records an approval and creates a `published` article |
| 4B | Admin rejection | Laravel verifies the same conditions | Records a rejection; no public article is created |
| 5 | Laravel queue | Processes approved article after the database transaction commits | Queues RAG indexing; indexing time is recorded on success |
| 6 | Expo frontend | Refreshes the news API | Displays the published article on the next fetch |

Use an authenticated Laravel admin API for source management. Telegram commands can call the same application service; there is no need to build a web dashboard for the first release. Every newly added website still needs a working RSS/API endpoint and a compatible parser or a new source adapter. Source names alone cannot make an arbitrary website ingestible.

## 5.1 `news_sources`

Stores publishers and data-feed configuration.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `BIGSERIAL` | No | Primary key | Source identifier |
| `name` | `VARCHAR(150)` | No | Unique | Display name |
| `slug` | `VARCHAR(160)` | No | Unique | URL-safe source name |
| `domain` | `VARCHAR(255)` | No | Unique | Publisher domain |
| `website_url` | `TEXT` | No | Valid HTTP/HTTPS URL | Publisher website |
| `feed_url` | `TEXT` | Yes | Required when automatic importing is enabled | Admin-editable RSS or API endpoint |
| `feed_format` | `VARCHAR(20)` | Yes | `rss`, `atom`, or `api` | Selects supported importer adapter |
| `source_type` | `VARCHAR(30)` | No | `publisher`, `health_agency`, `research`, or `dataset` | Source classification |
| `license_notes` | `TEXT` | Yes |  | Usage and attribution notes |
| `is_active` | `BOOLEAN` | No | Default `true` | Whether ingestion is enabled |
| `fetch_full_content` | `BOOLEAN` | No | Default `false` | Opt in to safe full-page text extraction for this reviewed source |
| `last_fetched_at` | `TIMESTAMPTZ` | Yes |  | Last fetch attempt |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

### Example rows

| id | name | slug | domain | feed_format | feed_url | is_active | fetch_full_content |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 1 | Example Health Agency | example-health-agency | example.org | rss | `https://example.org/covid-news.xml` | true | true |
| 2 | Example Publisher | example-publisher | example.net | rss | `https://example.net/feed.xml` | false | false |

These are illustrative configuration rows. Verify a real source's URL, feed format, access rules, attribution rights, and article fields before enabling it. An administrator can change `name`, `feed_url`, and `is_active` through the admin API or Telegram bot without editing PHP code.

`fetch_full_content` remains disabled unless an administrator explicitly enables it after reviewing the publisher's permissions. When enabled, Laravel may retrieve longer text only from the configured source domain; extraction failure falls back to the feed summary and is recorded on the candidate.

## 5.2 `categories`

Stores the categories already represented in the frontend.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `BIGSERIAL` | No | Primary key | Category identifier |
| `name` | `VARCHAR(100)` | No | Unique | Display name |
| `slug` | `VARCHAR(110)` | No | Unique | API and route value |
| `description` | `TEXT` | Yes |  | Category introduction |
| `icon_key` | `VARCHAR(50)` | Yes |  | Frontend icon mapping |
| `sort_order` | `SMALLINT` | No | Default `0` | Display order |
| `is_active` | `BOOLEAN` | No | Default `true` | Visibility |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

### Example rows

| id | name | slug | description | sort_order | is_active |
| ---: | --- | --- | --- | ---: | --- |
| 1 | Vaccines | vaccines | Booster, rollout, and vaccine-safety news | 1 | true |
| 2 | Variants | variants | Variant surveillance and emerging sublineages | 2 | true |
| 3 | Long COVID | long-covid | Symptoms, rehabilitation, and long-term support | 6 | true |

## 5.3 `news_candidates`

Stores imported items awaiting a human decision; candidates are never exposed through public article endpoints. If a source updates an item after review, create a new reviewable revision or return it to pending instead of silently changing already approved content.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `UUID` | No | Primary key | Candidate/callback identifier |
| `source_id` | `BIGINT` | No | Foreign key to `news_sources.id` | Publisher |
| `ingestion_run_id` | `UUID` | Yes | Foreign key to `ingestion_runs.id` | Discovery run |
| `canonical_url` | `TEXT` | No | Unique | Duplicate and publication guard |
| `title` | `VARCHAR(500)` | No |  | Review headline |
| `summary` | `TEXT` | Yes |  | Telegram preview |
| `content` | `TEXT` | Yes |  | Extracted text, if permitted/available |
| `author` | `VARCHAR(255)` | Yes |  | Publisher byline |
| `image_url` | `TEXT` | Yes |  | Article image URL |
| `source_published_at` | `TIMESTAMPTZ` | Yes |  | Original date; do not invent one |
| `fetched_at` | `TIMESTAMPTZ` | No |  | Import time |
| `content_fetched_at` | `TIMESTAMPTZ` | Yes | Set after successful full-page extraction | When a longer source body was captured |
| `content_fetch_error` | `TEXT` | Yes | Safe diagnostic text | Why this candidate fell back to its feed summary |
| `content_hash` | `CHAR(64)` | No |  | Changed-content detection |
| `status` | `VARCHAR(20)` | No | `pending`, `approved`, or `rejected`; default `pending` | Review state |
| `published_article_id` | `UUID` | Yes | Unique FK to `articles.id` after approval | Published result |
| `telegram_chat_id` | `BIGINT` | Yes |  | Admin notification destination |
| `telegram_message_id` | `BIGINT` | Yes |  | Bot preview to update after decision |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

### Example rows

| id | source_id | title | canonical_url | status | published_article_id |
| --- | ---: | --- | --- | --- | --- |
| `018f1d34-7d4a-7f20-a719-4f3ba7867001` | 1 | Example COVID-19 guidance update | `https://example.org/news/guidance-update` | pending | null |
| `018f1d34-7d4a-7f20-a719-4f3ba7867002` | 2 | Example research brief | `https://example.net/news/research-brief` | rejected | null |

## 5.4 `article_reviews`

Provides an append-only audit trail of Telegram approval and rejection decisions. Never rely only on a changed candidate status as proof of who made the decision.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `BIGSERIAL` | No | Primary key | Review event |
| `candidate_id` | `UUID` | No | Foreign key to `news_candidates.id` | Reviewed item |
| `telegram_admin_id` | `BIGINT` | No | Foreign key to `telegram_admins.id` | Authorized reviewer |
| `decision` | `VARCHAR(20)` | No | `approved` or `rejected` | Action |
| `notes` | `TEXT` | Yes |  | Optional rejection/approval reason |
| `telegram_update_id` | `BIGINT` | Yes | Unique when present | Callback replay guard |
| `reviewed_at` | `TIMESTAMPTZ` | No |  | Decision time |
| `created_at` | `TIMESTAMPTZ` | No |  | Record creation |

### Example rows

| id | candidate_id | telegram_admin_id | decision | notes | reviewed_at |
| ---: | --- | ---: | --- | --- | --- |
| 1 | `018f1d34-7d4a-7f20-a719-4f3ba7867002` | 1 | rejected | Duplicate of existing coverage | 2026-10-19T06:00:00Z |

## 5.5 `telegram_admins`

Allowlist for Telegram actions. Store only numeric Telegram user IDs; bot credentials and webhook secrets belong in server environment settings, never in this table or the repository.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `BIGSERIAL` | No | Primary key | Admin record |
| `telegram_user_id` | `BIGINT` | No | Unique | Telegram actor ID |
| `laravel_user_id` | `BIGINT` | Yes | Foreign key to `users.id` | Optional app account link |
| `display_name` | `VARCHAR(150)` | Yes |  | Admin label |
| `is_active` | `BOOLEAN` | No | Default `true` | Authorization toggle |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

### Example rows

| id | telegram_user_id | laravel_user_id | display_name | is_active |
| ---: | ---: | ---: | --- | --- |
| 1 | 123456789 | 1 | News editor | true |

The Telegram ID is fictional. Obtain and verify real admin user IDs during setup; do not put actual credentials or IDs in documentation.

## 5.6 `articles`

Stores approved canonical news articles displayed by the frontend and optionally indexed by RAG. The importer must never write a fetched candidate directly to this public table. Approval copies validated candidate fields into an article in one transaction and queues indexing after commit.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `UUID` | No | Primary key | Stable article identifier |
| `source_id` | `BIGINT` | No | Foreign key to `news_sources.id` | Publisher |
| `slug` | `VARCHAR(220)` | No | Unique | Article route value |
| `title` | `VARCHAR(500)` | No |  | Headline |
| `summary` | `TEXT` | Yes |  | Card and search summary |
| `content` | `TEXT` | No |  | Normalized article body |
| `canonical_url` | `TEXT` | No | Unique | Original article URL |
| `author` | `VARCHAR(255)` | Yes |  | Author/byline |
| `image_url` | `TEXT` | Yes |  | Remote article image |
| `published_at` | `TIMESTAMPTZ` | No | Indexed | Original publication time |
| `source_updated_at` | `TIMESTAMPTZ` | Yes |  | Publisher update time |
| `fetched_at` | `TIMESTAMPTZ` | No |  | Last successful import time |
| `language` | `VARCHAR(10)` | No | Default `en` | ISO language code |
| `region` | `VARCHAR(100)` | Yes |  | Geographic relevance |
| `status` | `VARCHAR(20)` | No | `draft`, `published`, or `archived` | Only `published` is public |
| `approved_at` | `TIMESTAMPTZ` | Yes |  | Human approval time |
| `content_hash` | `CHAR(64)` | No | Indexed | SHA-256 duplicate/update check |
| `rag_indexed_at` | `TIMESTAMPTZ` | Yes |  | Latest successful RAG indexing |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last database update |
| `deleted_at` | `TIMESTAMPTZ` | Yes | Soft delete | Recovery and audit support |

### Example rows

| id | source_id | title | slug | published_at | status | language | region |
| --- | ---: | --- | --- | --- | --- | --- | --- |
| `018f1d34-7d4a-7f20-a719-4f3ba785d001` | 1 | Updated COVID-19 vaccination guidance published | updated-covid-19-vaccination-guidance | 2026-10-17T08:30:00Z | published | en | Global |
| `018f1d34-7d4a-7f20-a719-4f3ba785d002` | 2 | Researchers report changes in regional surveillance data | regional-surveillance-data-update | 2026-10-16T06:00:00Z | published | en | Australia |

These article rows are illustrative test fixtures, not verified reporting. In production, they must originate from real reviewed candidates with source URLs and publication metadata.

## 5.7 `article_category`

Allows an article to appear under more than one category.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `article_id` | `UUID` | No | Foreign key to `articles.id`, cascade delete | Article |
| `category_id` | `BIGINT` | No | Foreign key to `categories.id`, cascade delete | Category |
| `is_primary` | `BOOLEAN` | No | Default `false` | Primary frontend category |
| `created_at` | `TIMESTAMPTZ` | No |  | Assignment time |

Primary key: `article_id`, `category_id`.

### Example rows

| article_id | category_id | is_primary |
| --- | ---: | --- |
| `018f1d34-7d4a-7f20-a719-4f3ba785d001` | 1 | true |
| `018f1d34-7d4a-7f20-a719-4f3ba785d002` | 2 | true |
| `018f1d34-7d4a-7f20-a719-4f3ba785d002` | 4 | false |

## 5.8 `featured_articles`

Controls editorial placement instead of hardcoding Trending and Latest sections in the app.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `BIGSERIAL` | No | Primary key | Placement identifier |
| `article_id` | `UUID` | No | Foreign key to `articles.id`, cascade delete | Featured article |
| `section` | `VARCHAR(30)` | No | `trending`, `latest`, or `editor_pick` | Frontend section |
| `rank` | `SMALLINT` | No | Minimum `1` | Display position |
| `starts_at` | `TIMESTAMPTZ` | No |  | Placement start |
| `ends_at` | `TIMESTAMPTZ` | Yes |  | Optional placement end |
| `created_by` | `BIGINT` | Yes | Foreign key to `users.id` | Editor/admin |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

Unique active placement rule: one rank per section and active time window.

### Example rows

| id | article_id | section | rank | starts_at | ends_at |
| ---: | --- | --- | ---: | --- | --- |
| 1 | `018f1d34-7d4a-7f20-a719-4f3ba785d002` | trending | 1 | 2026-10-17T00:00:00Z | 2026-10-20T00:00:00Z |
| 2 | `018f1d34-7d4a-7f20-a719-4f3ba785d001` | latest | 1 | 2026-10-17T08:30:00Z | null |

## 5.9 `ingestion_runs`

Tracks RSS/API/manual news imports and makes failures diagnosable.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `UUID` | No | Primary key | Import run identifier |
| `source_id` | `BIGINT` | No | Foreign key to `news_sources.id` | Imported source |
| `status` | `VARCHAR(20)` | No | `running`, `completed`, `partial`, or `failed` | Run state |
| `started_at` | `TIMESTAMPTZ` | No |  | Start time |
| `completed_at` | `TIMESTAMPTZ` | Yes |  | Finish time |
| `items_seen` | `INTEGER` | No | Default `0` | Source records examined |
| `items_created` | `INTEGER` | No | Default `0` | New pending candidates |
| `items_updated` | `INTEGER` | No | Default `0` | Changed candidates requiring review |
| `items_skipped` | `INTEGER` | No | Default `0` | Unchanged/invalid items |
| `error_summary` | `TEXT` | Yes |  | Safe failure description |
| `created_at` | `TIMESTAMPTZ` | No |  | Record creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

### Example rows

| id | source_id | status | items_seen | items_created | items_updated | items_skipped |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| `018f1d34-7d4a-7f20-a719-4f3ba785e001` | 1 | completed | 25 | 3 | 2 | 20 |

## 5.10 Scheduler, importer, and source management

In this Laravel 8 project, register the scheduled `news:fetch` command in `backend/app/Console/Kernel.php` with an every-30-minutes interval and `withoutOverlapping()`. The deployment must run `php artisan schedule:run` every minute. When hosting on a laptop for development, imports only run while that machine and the scheduled process are active. A queue worker must also run for bot delivery and RAG indexing. The scheduler does not itself fetch stories: `news:fetch` and the RSS/API adapters must be implemented.

`news:fetch` reads enabled sources with configured feeds, fetches within timeouts, validates the source URL and article metadata, normalizes canonical URLs, and saves pending candidates. It logs per-source counts and failures in `ingestion_runs`. It must be safe to repeat: a unique canonical URL and a transaction/locking rule prevent duplicate pending or published items. Editing a source is an authorized admin operation with validation and an audit trail. Disabling a source stops future fetching; it does not delete existing published articles.

| Admin API action | Purpose | Telegram equivalent |
| --- | --- | --- |
| List configured sources | Show name, feed, type, last fetch, and active state | `/sources` |
| Add a source | Validate a supported RSS/Atom/API endpoint and create a source | `/addsource` |
| Edit a source | Change its feed URL or metadata and test parsing | `/editsource` |
| Enable/disable a source | Control future scheduler imports | `/enablesource`, `/disablesource` |
| List pending candidates | Review title, summary, source, and date | `/pending` |
| Show import counts | Inspect recent runs, failures, and pending counts | `/stats` |

These commands are planned custom Laravel bot commands, not built-in Telegram features. Support source management through the admin API first, then add conversational Telegram commands; approvals are the initial bot priority. An API source may require a specific adapter and server-side credentials; do not store those secrets in `feed_url` or send them in bot messages.

## 5.11 Telegram review and publication

1. Laravel sends a concise candidate preview to the configured admin chat with inline Approve and Reject buttons. Callback data contains only a short action and candidate ID; Laravel retrieves the full record from PostgreSQL.
2. Telegram sends the callback to a publicly reachable HTTPS Laravel webhook. Laravel checks the configured webhook secret header, payload shape, Telegram user ID against active `telegram_admins`, and candidate status. The bot token and webhook secret are server environment secrets; there are no real values in this plan.
3. The approval service locks the pending candidate in a database transaction, verifies it still has no published article, writes `article_reviews`, creates the public `articles` row, changes the candidate to approved, and commits. A second click or repeated webhook response leaves the already decided item unchanged. On rejection it records the decision and leaves the candidate out of the public feed.
4. After commit, Laravel updates the Telegram message and queues a RAG indexing job only for approved articles. If indexing fails, the article remains published and the failure can be retried; the index timestamp is written only on success. The Expo app sees the article on its next refresh.

Local Windows testing needs a trusted public HTTPS development endpoint for a webhook, or an explicitly implemented polling development mode. Keep production webhook secrets and bot tokens out of GitHub. If an existing Python bot is already running, decide whether to migrate its update handling to Laravel or integrate through a single shared bot update handler; do not register two competing webhook/polling consumers for the same bot token.

---

# Phase 2: CSV knowledge import

Implementation setup and commands: [`backend/KNOWLEDGE.md`](../backend/KNOWLEDGE.md). The Laravel importer validates the complete CSV before writing data, prevents duplicate file checksums, normalizes publishers and source documents, and stores every entry as historical and unreviewed. Review commands create an append-only audit record and queue indexing or removal through the same durable `news` queue used by article indexing.

## 6.1 `dataset_imports`

Stores one record for every uploaded/imported dataset version.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `UUID` | No | Primary key | Import identifier |
| `name` | `VARCHAR(255)` | No |  | Dataset display name |
| `version` | `VARCHAR(50)` | No |  | Dataset version |
| `original_filename` | `VARCHAR(255)` | No |  | Source filename |
| `file_checksum` | `CHAR(64)` | No | Unique | Prevent duplicate file imports |
| `row_count` | `INTEGER` | No |  | Total source rows |
| `status` | `VARCHAR(20)` | No | `pending`, `processing`, `completed`, or `failed` | Import state |
| `imported_by` | `BIGINT` | Yes | Foreign key to `users.id` | Importing administrator |
| `started_at` | `TIMESTAMPTZ` | Yes |  | Processing start |
| `completed_at` | `TIMESTAMPTZ` | Yes |  | Processing finish |
| `error_summary` | `TEXT` | Yes |  | Safe error details |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

### Example rows

| id | name | version | original_filename | row_count | status |
| --- | --- | --- | --- | ---: | --- |
| `018f1d34-7d4a-7f20-a719-4f3ba785f001` | COVID-19 FAQ historical corpus | v1 | process_v1(1).csv | 479 | completed |

## 6.2 `source_documents`

Normalizes the 56 unique URLs referenced by the CSV.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `UUID` | No | Primary key | Document identifier |
| `dataset_import_id` | `UUID` | No | Foreign key to `dataset_imports.id` | Dataset version |
| `source_id` | `BIGINT` | No | Foreign key to `news_sources.id` | Publisher |
| `url` | `TEXT` | No |  | Original source URL |
| `title` | `VARCHAR(500)` | Yes |  | Source title when known |
| `published_at` | `TIMESTAMPTZ` | Yes | Do not invent missing dates | Publication time |
| `retrieved_at` | `TIMESTAMPTZ` | Yes |  | Retrieval time when known |
| `document_checksum` | `CHAR(64)` | No |  | Source-content checksum |
| `review_status` | `VARCHAR(20)` | No | Default `unreviewed` | Freshness/content review |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

Unique constraint: `dataset_import_id`, `url`.

### Example rows

| id | dataset_import_id | source_id | url | published_at | review_status |
| --- | --- | ---: | --- | --- | --- |
| `018f1d34-7d4a-7f20-a719-4f3ba7860001` | `018f1d34-7d4a-7f20-a719-4f3ba785f001` | 2 | `https://www.abc.net.au/triplej/programs/hack/coronavirus-covid-19-frequently-asked-questions/12063976` | null | unreviewed |

## 6.3 `knowledge_entries`

Stores each CSV question and answer without destroying repeated or conflicting records.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `UUID` | No | Primary key | Knowledge entry identifier |
| `source_document_id` | `UUID` | No | Foreign key to `source_documents.id` | Source document |
| `source_row_number` | `INTEGER` | No |  | Original CSV row number |
| `original_question` | `TEXT` | No |  | Original question |
| `normalized_question` | `TEXT` | No | Indexed | Search/deduplication form |
| `answer` | `TEXT` | No |  | Original answer |
| `language` | `VARCHAR(10)` | No | Default `en` | Language code |
| `historical` | `BOOLEAN` | No | Default `true` | Prevent current-news presentation |
| `review_status` | `VARCHAR(20)` | No | `unreviewed`, `approved`, `rejected`, or `expired` | RAG eligibility |
| `valid_from` | `TIMESTAMPTZ` | Yes |  | Known validity start |
| `valid_until` | `TIMESTAMPTZ` | Yes |  | Known expiry/end |
| `row_hash` | `CHAR(64)` | No | Unique per import | Duplicate protection |
| `rag_indexed_at` | `TIMESTAMPTZ` | Yes |  | Last indexing time |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

### Example rows

| id | source_row_number | original_question | historical | review_status | valid_until |
| --- | ---: | --- | --- | --- | --- |
| `018f1d34-7d4a-7f20-a719-4f3ba7861001` | 2 | What are the symptoms? | true | unreviewed | null |
| `018f1d34-7d4a-7f20-a719-4f3ba7861002` | 3 | When should I get tested? | true | unreviewed | null |

The complete answer remains in `answer`; it is shortened here only to keep the example table readable.

## 6.4 `knowledge_reviews`

Creates an audit trail for freshness and medical-content review decisions.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `UUID` | No | Primary key | Review identifier |
| `knowledge_entry_id` | `UUID` | No | Foreign key to `knowledge_entries.id` | Reviewed entry |
| `reviewer_id` | `BIGINT` | Yes | Foreign key to `users.id` | Reviewer |
| `decision` | `VARCHAR(20)` | No | `approved`, `rejected`, or `expired` | Review outcome |
| `notes` | `TEXT` | Yes |  | Reason and evidence |
| `reviewed_at` | `TIMESTAMPTZ` | No |  | Review time |
| `created_at` | `TIMESTAMPTZ` | No |  | Record creation time |

### Example rows

| id | knowledge_entry_id | reviewer_id | decision | notes | reviewed_at |
| --- | --- | ---: | --- | --- | --- |
| `018f1d34-7d4a-7f20-a719-4f3ba7862001` | `018f1d34-7d4a-7f20-a719-4f3ba7861001` | 1 | expired | Historical wording requires current-source replacement | 2026-10-19T05:00:00Z |

## 6.5 CSV import rules

1. Validate the exact headers `source`, `url`, `question`, and `answer`.
2. Reject blank required fields and malformed URLs before writing normalized data.
3. Calculate a SHA-256 checksum for the entire file.
4. Create one `dataset_imports` record.
5. Upsert publishers into `news_sources` by normalized domain.
6. Create one `source_documents` record per unique URL for this dataset version.
7. Insert every original Q&A row into `knowledge_entries`.
8. Preserve repeated questions because different publishers may provide different answers.
9. Flag normalized-question groups containing different answers for review.
10. Mark imported entries as `historical = true` and `review_status = unreviewed`.
11. Do not add entries to active RAG retrieval until they pass the chosen review policy.

---

# Phase 3: News REST API

## 7.1 Planned endpoints

| Method | Endpoint | Database use | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/articles` | `articles`, `news_sources`, `categories` | Paginated published articles |
| `GET` | `/api/articles/{slug}` | Article relationships | Full article detail |
| `GET` | `/api/categories` | `categories` | Active categories in display order |
| `GET` | `/api/categories/{slug}/articles` | `article_category`, `articles` | Paginated category feed |
| `GET` | `/api/articles?search=...` | PostgreSQL full-text index | Search title, summary, and content |
| `GET` | `/api/articles?section=trending` | `featured_articles` | Active curated section |
| `GET` | `/api/articles?source=...` | `news_sources` | Publisher filter |
| `GET` | `/api/articles?published_after=...` | `articles.published_at` | Date filter |

## 7.2 API query rules

- Return only `status = published` to normal users.
- Default to newest `published_at` first.
- Use cursor pagination or stable page pagination with a documented maximum page size.
- Return source name, category slugs, canonical URL, publication time, and freshness metadata.
- Never label a CSV knowledge entry as a current article.
- Add database indexes only for real query patterns measured by API use.

---

# Phase 4: Persistent user data

## 8.1 `user_profiles`

Stores profile fields currently kept on the device.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `user_id` | `BIGINT` | No | Primary and foreign key to `users.id`, cascade delete | Profile owner |
| `phone` | `VARCHAR(30)` | Yes |  | Optional phone number |
| `region` | `VARCHAR(100)` | No | Default `Global` | Preferred news/statistics region |
| `language` | `VARCHAR(10)` | No | Default `en` | Preferred language |
| `photo_path` | `TEXT` | Yes |  | Managed profile photo path |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

### Example rows

| user_id | phone | region | language | photo_path |
| ---: | --- | --- | --- | --- |
| 1 | null | Myanmar | en | null |

## 8.2 `user_preferences`

Stores application settings that should synchronize across devices.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `user_id` | `BIGINT` | No | Primary and foreign key to `users.id`, cascade delete | Preference owner |
| `onboarding_complete` | `BOOLEAN` | No | Default `false` | Onboarding state |
| `breaking_news_enabled` | `BOOLEAN` | No | Default `false` | Breaking-news notifications |
| `daily_digest_enabled` | `BOOLEAN` | No | Default `false` | Daily digest |
| `statistics_updates_enabled` | `BOOLEAN` | No | Default `false` | Statistics notifications |
| `digest_time` | `TIME` | Yes |  | Preferred digest time |
| `timezone` | `VARCHAR(64)` | No | Default `UTC` | Notification scheduling zone |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

### Example rows

| user_id | onboarding_complete | breaking_news_enabled | daily_digest_enabled | statistics_updates_enabled | digest_time | timezone |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | true | true | false | true | 08:00:00 | Asia/Yangon |

## 8.3 `bookmarks`

Stores saved articles and replaces the current device-only saved map.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `BIGSERIAL` | No | Primary key | Bookmark identifier |
| `user_id` | `BIGINT` | No | Foreign key to `users.id`, cascade delete | Owner |
| `article_id` | `UUID` | No | Foreign key to `articles.id`, cascade delete | Saved article |
| `created_at` | `TIMESTAMPTZ` | No |  | Saved time |

Unique constraint: `user_id`, `article_id`.

### Example rows

| id | user_id | article_id | created_at |
| ---: | ---: | --- | --- |
| 1 | 1 | `018f1d34-7d4a-7f20-a719-4f3ba785d001` | 2026-10-19T05:10:00Z |

---

# Phase 5: Persistent AI chat and background work

## 9.1 `conversations`

Stores the conversation list currently held only in React state.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `UUID` | No | Primary key | Conversation/session identifier |
| `user_id` | `BIGINT` | No | Foreign key to `users.id`, cascade delete | Owner |
| `title` | `VARCHAR(160)` | No | Default `New chat` | Conversation title |
| `last_message_at` | `TIMESTAMPTZ` | Yes | Indexed | Sorting and preview |
| `archived_at` | `TIMESTAMPTZ` | Yes |  | Archive state |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |
| `deleted_at` | `TIMESTAMPTZ` | Yes | Soft delete | Recoverable deletion |

### Example rows

| id | user_id | title | last_message_at | archived_at |
| --- | ---: | --- | --- | --- |
| `018f1d34-7d4a-7f20-a719-4f3ba7863001` | 1 | Updated booster eligibility | 2026-10-19T05:20:00Z | null |

## 9.2 `messages`

Stores user questions and assistant responses.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `UUID` | No | Primary key | Message identifier |
| `conversation_id` | `UUID` | No | Foreign key to `conversations.id`, cascade delete | Parent conversation |
| `role` | `VARCHAR(20)` | No | `user`, `assistant`, or `system` | Message author type |
| `content` | `TEXT` | No |  | Message text |
| `status` | `VARCHAR(20)` | No | `pending`, `completed`, or `failed` | Processing state |
| `retrieval_query` | `TEXT` | Yes |  | Query generated for retrieval |
| `error_message` | `TEXT` | Yes |  | Safe retry information |
| `created_at` | `TIMESTAMPTZ` | No | Indexed | Message time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |
| `deleted_at` | `TIMESTAMPTZ` | Yes | Soft delete | Recovery support |

### Example rows

| id | conversation_id | role | content | status | retrieval_query |
| --- | --- | --- | --- | --- | --- |
| `018f1d34-7d4a-7f20-a719-4f3ba7864001` | `018f1d34-7d4a-7f20-a719-4f3ba7863001` | user | Who should receive an updated COVID-19 booster? | completed | null |
| `018f1d34-7d4a-7f20-a719-4f3ba7864002` | `018f1d34-7d4a-7f20-a719-4f3ba7863001` | assistant | Eligibility depends on current guidance, age, and risk factors. | completed | current updated COVID-19 booster eligibility guidance |

## 9.3 `message_sources`

Stores the citations returned with an assistant message.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `BIGSERIAL` | No | Primary key | Citation identifier |
| `message_id` | `UUID` | No | Foreign key to `messages.id`, cascade delete | Assistant message |
| `article_id` | `UUID` | Yes | Foreign key to `articles.id` | Live article citation |
| `knowledge_entry_id` | `UUID` | Yes | Foreign key to `knowledge_entries.id` | Historical knowledge citation |
| `source_title_snapshot` | `VARCHAR(500)` | No |  | Title shown at answer time |
| `source_url_snapshot` | `TEXT` | Yes |  | URL shown at answer time |
| `relevance_score` | `DOUBLE PRECISION` | Yes |  | Retrieval score |
| `citation_order` | `SMALLINT` | No | Minimum `1` | Display order |
| `created_at` | `TIMESTAMPTZ` | No |  | Citation time |

Check constraint: exactly one of `article_id` and `knowledge_entry_id` should normally be present.

### Example rows

| id | message_id | article_id | knowledge_entry_id | source_title_snapshot | relevance_score | citation_order |
| ---: | --- | --- | --- | --- | ---: | ---: |
| 1 | `018f1d34-7d4a-7f20-a719-4f3ba7864002` | `018f1d34-7d4a-7f20-a719-4f3ba785d001` | null | Updated COVID-19 vaccination guidance published | 0.91 | 1 |

## 9.4 `chat_runs`

Tracks AI processing independently from the mobile app process.

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `UUID` | No | Primary key | Public job identifier |
| `conversation_id` | `UUID` | No | Foreign key to `conversations.id`, cascade delete | Conversation |
| `user_message_id` | `UUID` | No | Foreign key to `messages.id` | Input question |
| `assistant_message_id` | `UUID` | Yes | Foreign key to `messages.id` | Completed answer |
| `status` | `VARCHAR(20)` | No | `queued`, `processing`, `completed`, `failed`, or `cancelled` | Run state |
| `attempt_count` | `SMALLINT` | No | Default `0` | Processing attempts |
| `started_at` | `TIMESTAMPTZ` | Yes |  | Worker start |
| `completed_at` | `TIMESTAMPTZ` | Yes |  | Finish time |
| `error_code` | `VARCHAR(80)` | Yes |  | Machine-readable failure |
| `error_message` | `TEXT` | Yes |  | Safe user-facing failure |
| `created_at` | `TIMESTAMPTZ` | No |  | Submission time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last state update |

### Example rows

| id | conversation_id | user_message_id | assistant_message_id | status | attempt_count |
| --- | --- | --- | --- | --- | ---: |
| `018f1d34-7d4a-7f20-a719-4f3ba7865001` | `018f1d34-7d4a-7f20-a719-4f3ba7863001` | `018f1d34-7d4a-7f20-a719-4f3ba7864001` | `018f1d34-7d4a-7f20-a719-4f3ba7864002` | completed | 1 |

## 9.5 `jobs`

Use Laravel's standard database-queue migration when `QUEUE_CONNECTION=database`.

| Column | PostgreSQL type | Purpose |
| --- | --- | --- |
| `id` | `BIGSERIAL` | Queue record identifier |
| `queue` | `VARCHAR(255)` | Queue name |
| `payload` | `TEXT` | Serialized Laravel job |
| `attempts` | `SMALLINT` | Attempt count |
| `reserved_at` | `INTEGER` nullable | Reservation time |
| `available_at` | `INTEGER` | Earliest processing time |
| `created_at` | `INTEGER` | Queue creation time |

Example: a queued `ProcessChatRun` job references `chat_runs.id = 018f1d34-7d4a-7f20-a719-4f3ba7865001` inside its serialized payload.

---

# Phase 6: RAG indexing

The internal FastAPI indexing API accepts approved articles and reviewed knowledge entries using a shared server-only token. Chroma metadata includes canonical PostgreSQL identifiers, record type, source, review state, content hash, dates, and the historical marker. Laravel retry and reconciliation commands repair stale records and optionally remove orphan vectors. Time-sensitive retrieval is restricted to approved news; historical citations are explicitly labeled in prompts and API responses.

## 10.1 Indexing metadata

Each vector record should contain enough metadata to return to PostgreSQL safely.

| Metadata field | Example | Purpose |
| --- | --- | --- |
| `record_type` | `article` | Distinguishes live articles from historical entries |
| `record_id` | `018f1d34-7d4a-7f20-a719-4f3ba785d001` | PostgreSQL record ID |
| `source_id` | `1` | Publisher reference |
| `source_url` | `https://example.org/covid-guidance` | Citation target |
| `published_at` | `2026-10-17T08:30:00Z` | Freshness filtering |
| `review_status` | `approved` | Retrieval eligibility |
| `content_hash` | SHA-256 value | Detects stale embeddings |

## 10.2 Indexing rules

- Index only `published` articles.
- Index knowledge entries only after the configured review decision permits them.
- Prefer recent, reviewed sources for time-sensitive questions.
- Do not silently combine historical wording with current news.
- Update `rag_indexed_at` only after the vector write succeeds.
- Remove or disable vectors when an article is archived or a knowledge entry expires.
- Return PostgreSQL identifiers with every RAG citation.

---

# Phase 7: Statistics and notifications

## 11.1 `statistics_locations`

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `BIGSERIAL` | No | Primary key | Location identifier |
| `name` | `VARCHAR(150)` | No |  | Display name |
| `code` | `VARCHAR(20)` | No | Unique | ISO/custom location code |
| `location_type` | `VARCHAR(30)` | No | `global`, `country`, `state`, or `region` | Geographic level |
| `parent_id` | `BIGINT` | Yes | Self-reference | Parent location |
| `is_active` | `BOOLEAN` | No | Default `true` | Visibility |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

### Example rows

| id | name | code | location_type | parent_id |
| ---: | --- | --- | --- | ---: |
| 1 | Global | GLOBAL | global | null |
| 2 | Myanmar | MM | country | 1 |

## 11.2 `statistics_metrics`

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `BIGSERIAL` | No | Primary key | Metric identifier |
| `name` | `VARCHAR(150)` | No |  | Display name |
| `slug` | `VARCHAR(160)` | No | Unique | API value |
| `unit` | `VARCHAR(50)` | No |  | Cases, deaths, percentage, etc. |
| `description` | `TEXT` | Yes |  | Exact metric definition |
| `is_cumulative` | `BOOLEAN` | No | Default `false` | Cumulative versus period value |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

### Example rows

| id | name | slug | unit | is_cumulative |
| ---: | --- | --- | --- | --- |
| 1 | Confirmed cases | confirmed-cases | people | true |
| 2 | Vaccination coverage | vaccination-coverage | percent | false |

## 11.3 `statistics_observations`

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `BIGSERIAL` | No | Primary key | Observation identifier |
| `location_id` | `BIGINT` | No | Foreign key to `statistics_locations.id` | Location |
| `metric_id` | `BIGINT` | No | Foreign key to `statistics_metrics.id` | Metric |
| `source_id` | `BIGINT` | No | Foreign key to `news_sources.id` | Data provider |
| `observed_on` | `DATE` | No | Indexed | Measurement date |
| `value` | `NUMERIC(20,4)` | No |  | Numeric measurement |
| `source_url` | `TEXT` | Yes |  | Exact source page/file |
| `fetched_at` | `TIMESTAMPTZ` | No |  | Import time |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

Unique constraint: `location_id`, `metric_id`, `observed_on`, `source_id`.

### Example rows

| id | location_id | metric_id | source_id | observed_on | value |
| ---: | ---: | ---: | ---: | --- | ---: |
| 1 | 1 | 1 | 1 | 2026-10-17 | 44.2000 |
| 2 | 2 | 2 | 1 | 2026-10-17 | 72.5000 |

The numbers above demonstrate storage shape only; they are not verified health statistics.

## 11.4 `notification_devices`

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `BIGSERIAL` | No | Primary key | Device registration |
| `user_id` | `BIGINT` | No | Foreign key to `users.id`, cascade delete | Device owner |
| `expo_push_token` | `VARCHAR(255)` | No | Unique | Expo delivery token |
| `platform` | `VARCHAR(20)` | No | `android` or `ios` | Platform |
| `device_name` | `VARCHAR(150)` | Yes |  | Friendly device name |
| `is_active` | `BOOLEAN` | No | Default `true` | Delivery eligibility |
| `last_seen_at` | `TIMESTAMPTZ` | No |  | Token freshness |
| `created_at` | `TIMESTAMPTZ` | No |  | Registration time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

### Example rows

| id | user_id | expo_push_token | platform | is_active | last_seen_at |
| ---: | ---: | --- | --- | --- | --- |
| 1 | 1 | `ExponentPushToken[example-token]` | android | true | 2026-10-19T05:30:00Z |

## 11.5 `notifications`

### Columns

| Column | PostgreSQL type | Null | Constraints/default | Purpose |
| --- | --- | --- | --- | --- |
| `id` | `UUID` | No | Primary key | Notification identifier |
| `user_id` | `BIGINT` | No | Foreign key to `users.id`, cascade delete | Recipient |
| `article_id` | `UUID` | Yes | Foreign key to `articles.id` | Related article |
| `type` | `VARCHAR(30)` | No | `breaking`, `digest`, `statistics`, or `system` | Notification type |
| `title` | `VARCHAR(255)` | No |  | Notification title |
| `body` | `TEXT` | No |  | Notification message |
| `data` | `JSONB` | No | Default `{}` | Navigation and extra data |
| `sent_at` | `TIMESTAMPTZ` | Yes |  | Push delivery time |
| `read_at` | `TIMESTAMPTZ` | Yes |  | In-app read time |
| `created_at` | `TIMESTAMPTZ` | No |  | Creation time |
| `updated_at` | `TIMESTAMPTZ` | No |  | Last update time |

### Example rows

| id | user_id | article_id | type | title | sent_at | read_at |
| --- | ---: | --- | --- | --- | --- | --- |
| `018f1d34-7d4a-7f20-a719-4f3ba7866001` | 1 | `018f1d34-7d4a-7f20-a719-4f3ba785d001` | breaking | New vaccination guidance published | 2026-10-19T05:35:00Z | null |

---

# 12. Relationships

| Parent | Relationship | Child |
| --- | --- | --- |
| `news_sources` | One source has many | `news_candidates`, `articles`, `source_documents`, `ingestion_runs`, `statistics_observations` |
| `news_candidates` | One candidate has many reviews and at most one published article | `article_reviews`, `articles` |
| `telegram_admins` | One admin can make many decisions | `article_reviews` |
| `articles` | Many-to-many through `article_category` | `categories` |
| `articles` | One article has many | `bookmarks`, `featured_articles`, `message_sources`, `notifications` |
| `dataset_imports` | One import has many | `source_documents` |
| `source_documents` | One document has many | `knowledge_entries` |
| `knowledge_entries` | One entry has many | `knowledge_reviews`, `message_sources` |
| `users` | One user has one | `user_profiles`, `user_preferences` |
| `users` | One user has many | `bookmarks`, `conversations`, `notification_devices`, `notifications` |
| `conversations` | One conversation has many | `messages`, `chat_runs` |
| `messages` | One assistant message has many | `message_sources` |
| `statistics_locations` and `statistics_metrics` | Define | `statistics_observations` |

# 13. Required indexes and constraints

| Table | Index or constraint |
| --- | --- |
| `news_sources` | Unique slug and domain; validate supported feed format before enabling scheduled imports |
| `news_candidates` | Unique canonical URL, index on status and creation time, unique published article ID when non-null |
| `article_reviews` | Unique Telegram update ID when present; index on candidate and review time |
| `telegram_admins` | Unique numeric Telegram user ID; index active admins |
| `articles` | Unique canonical URL, unique slug, index on status and publication date, full-text index on title/summary/content |
| `article_category` | Composite primary key and indexes on both foreign keys |
| `featured_articles` | Index on section, start, end, and rank |
| `source_documents` | Unique import/URL pair |
| `knowledge_entries` | Unique row hash; indexes on normalized question, review status, historical flag, and validity dates |
| `bookmarks` | Unique user/article pair |
| `conversations` | Index on user and last message time |
| `messages` | Index on conversation and creation time |
| `chat_runs` | Index on status and creation time |
| `statistics_observations` | Unique location/metric/date/source combination |
| `notification_devices` | Unique Expo push token |
| `notifications` | Index on user, read state, and creation time |

# 14. Migration and delivery order

1. Back up the development PostgreSQL database.
2. Create Phase 1 migrations, models, relationships, factories, and development seeders, including pending candidates, review history, and Telegram admin allowlisting.
3. Add read-only published article/category endpoints and authorized source-management endpoints.
4. Implement source adapters, duplicate checks, `news:fetch`, ingestion logs, a 30-minute Laravel schedule, and the deployment scheduler/queue-worker processes.
5. Implement Telegram previews, the secured HTTPS callback, and atomic approve/reject services; publish only after approval and queue approved articles for RAG indexing.
6. Replace frontend sample news calls with the Laravel endpoints and verify approved stories appear on refresh.
7. Create Phase 2 migrations and a repeatable CSV import command.
8. Validate that the import produces 479 knowledge entries, 56 source documents, and 15 normalized publishers unless the source file changes.
9. Add review status and controlled RAG indexing for the historical dataset.
10. Create user profile, preference, and bookmark APIs.
11. Create conversation/message APIs and database-backed background chat jobs.
12. Add statistics ingestion and user notification delivery last.

# 15. Acceptance criteria

## Phase 1

- Frontend news screens no longer import hardcoded article arrays.
- Article API responses include source, categories, publication time, image, and canonical URL.
- Search, category, Trending, Latest, article detail, and Saved screens use PostgreSQL-backed records.
- Archived, draft, pending, and rejected items never appear to normal users.
- An authorized admin can add/edit/enable/disable a supported source without changing PHP code; a disabled source is skipped by the next import.
- The scheduled command fetches enabled sources about every 30 minutes when the host scheduler is running, records outcomes, and does not create duplicate candidates or articles on repeated runs.
- Newly imported items remain pending until an authorized Telegram admin approves or rejects them.
- A webhook request without the configured secret or from a non-allowlisted Telegram user cannot publish or reject an item.
- Duplicate callbacks and repeated button presses do not create duplicate articles or review decisions.
- Approval records the reviewer and time, publishes the article, and queues RAG indexing after commit; rejection records the reviewer and keeps the item out of the public feed.
- Telegram source-management commands can be added after the source API and approval buttons work.

## Phase 2

- The CSV import is repeatable and does not duplicate an already imported file.
- Original rows remain unchanged and traceable by import, URL, and source row number.
- Repeated questions are preserved and conflicting answers can be reviewed.
- Historical/unreviewed records cannot appear as current news.

## Phase 3

- Article lists and details return only approved, published PostgreSQL records with source, categories, canonical URL, publication/fetch/update times, and available full content.
- Search, category, source, publication date, curated section, ID batch, and stable pagination filters are validated and tested.
- Home, Explore, Search, Category, Article, and Saved screens load the Laravel API and show loading, empty, offline, error, and retry states.

## Phase 6

- Article and knowledge vectors carry canonical PostgreSQL IDs, source metadata, review state, content hash, date information, and record type.
- Only published articles and approved, non-expired knowledge entries are eligible for retrieval.
- Current/latest questions exclude historical knowledge; other answers label historical citations explicitly.
- Updates replace stale chunks, archive/rejection/expiry queues removal, and reconciliation can retry stale records and prune orphans.
- `rag_indexed_at` changes only after the internal vector operation succeeds, and every returned citation includes its canonical record ID.

## Phases 4 and 5

- Bookmarks and preferences remain available after reinstall/sign-in on another device.
- Users can access only their own bookmarks and conversations.
- Chat history remains after restarting the app.
- A queued AI request can complete while the Expo app is closed.
- Every displayed AI citation resolves to a valid stored source.

## Phase 7

- Every statistic includes metric, unit, location, date, source, and fetch time.
- Notification tokens can be disabled or replaced safely.
- Notification preferences are enforced before delivery.

# 16. First implementation scope

The first database coding task should be limited to:

1. `news_sources`, `categories`, `news_candidates`, `article_reviews`, and `telegram_admins`
2. `articles`, `article_category`, `featured_articles`, and `ingestion_runs`
3. Development seeders matching the current frontend categories and fictional article fixtures
4. Read-only published-news/category REST endpoints and an authorized source-management API
5. Laravel `news:fetch` command and 30-minute schedule, with supported RSS/API import adapters and duplicate detection
6. Telegram preview delivery, secure callback, and idempotent approve/reject service
7. Queueing approved news for RAG indexing and replacing frontend sample-news calls
8. Tests for import, authorization, approval transitions, duplicate callbacks, publication filtering, search, pagination, and categories

The CSV importer should be implemented as the next task after the live-news schema and API contract are stable.

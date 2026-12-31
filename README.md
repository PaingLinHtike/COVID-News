# COVID-19 News

## Project Logo

<img src="frontend/assets/images/covid-logo.png" width="88" alt="COVID-19 News shield and pulse logo">

Browse recent and historical COVID-19 reporting, save articles, and submit questions about indexed sources through **Ask COVID AI**. Editors use a Laravel dashboard to manage feeds, review stories and check indexing status.

**Start on [`feature/backend`](https://github.com/PaingLinHtike/COVID-News/tree/feature/backend).** It contains the Expo reader, Laravel API and admin dashboard, and FastAPI RAG service. See [Installation](#installation) for what a fresh clone includes.

> **Data freshness:** On **31 December 2026**, the existing workspace database still topped out at **20 October 2026**. A separate live ingestion run fetched and published a newer story in an isolated demo database. See [Dataset Information](#dataset-information) for the distinction.

## Technology Badges

![Expo SDK 57](https://img.shields.io/badge/Expo-57-000020?logo=expo)
![React Native 0.86](https://img.shields.io/badge/React_Native-0.86-20232a?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Laravel 8](https://img.shields.io/badge/Laravel-8-FF2D20?logo=laravel&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![ChromaDB](https://img.shields.io/badge/ChromaDB-Vector_store-5B4282)
![DeepSeek](https://img.shields.io/badge/DeepSeek-deepseek--chat-2459C4)

## Clickable Table of Contents

| Overview | Data and AI | Local setup | Project |
| --- | --- | --- | --- |
| [Project Logo](#project-logo) | [Dataset Information](#dataset-information) | [Installation](#installation) | [Limitations](#limitations) |
| [Technology Badges](#technology-badges) | [AI Model Methodology](#ai-model-methodology) | [Environment Configuration](#environment-configuration) | [Future Improvements](#future-improvements) |
| [Clickable Table of Contents](#clickable-table-of-contents) | [Model Performance](#model-performance) | [Database Schema](#database-schema) | [Contributors](#contributors) |
| [Real Screenshots](#real-screenshots) | | [Testing](#testing) | [Contact Information](#contact-information) |
| [System Architecture](#system-architecture) | | | |
| [Workflow](#workflow) | | | |

## Real Screenshots

Captured in Chrome on **31 December 2026**: Expo Web in a mobile viewport and the Laravel dashboard at desktop width. The app used a temporary PostgreSQL database, a separate Chroma index and test accounts. Click an image to enlarge it.

| News feed | Article detail | Ask COVID AI |
| :---: | :---: | :---: |
| [![Latest news with the newly approved COVID-19 story](docs/screenshots/news-feed.png)](docs/screenshots/news-feed.png) | [![The approved Guardian story with byline, date and Ask COVID AI action](docs/screenshots/article-detail.png)](docs/screenshots/article-detail.png) | [![Reader question, generated answer with citation, and source links](docs/screenshots/chatbot-qa.png)](docs/screenshots/chatbot-qa.png) |
| Home → Latest news after editorial approval | The Guardian, 24 December 2026 | A real answer cites the indexed story as `[1]` |

[![Signed-in Laravel Overview with three active RSS sources and 78 stories awaiting review](docs/screenshots/admin-dashboard.png)](docs/screenshots/admin-dashboard.png)

*Admin Overview after a live import and one approval: 78 pending candidates, 16 published stories and three active feeds in the demo database.*

**Demo provider:** The success screenshot used **Gemini 3.5 Flash-Lite** through the existing OpenAI-compatible client with a temporary configuration in a separate FastAPI process. The request still went through Expo → Laravel → FastAPI → Chroma. DeepSeek, the integrated branch's checked-in provider, rejected the configured key with HTTP `401`. The already configured Gemini 3.7 Flash model returned HTTP `503` (`UNAVAILABLE`), so the demo used Flash-Lite with the existing Gemini credential. The [earlier retry screen](docs/screenshots/chatbot-unavailable.png) shows the DeepSeek failure state.

## System Architecture

```mermaid
flowchart LR
    Reader["Expo reader"] <-->|"Sanctum REST API"| Laravel["Laravel API and admin dashboard"]
    Editor["Editor"] --> Laravel
    Feeds["RSS, Atom or JSON"] --> Fetch["Scheduled news:fetch"]
    Fetch --> PG[("PostgreSQL")]
    Laravel <--> PG
    PG -->|"news jobs"| Worker["Laravel queue worker"]
    Worker -->|"X-RAG-Token"| AI["Internal FastAPI service"]
    Laravel <-->|"Chat and sources"| AI
    AI <-->|"E5 embeddings and search"| Chroma[("Chroma: qa_chunks")]
    CSV["Optional Python Q&A import"] --> Chroma
    AI <-->|"Rewrite and answer"| LLM["DeepSeek API"]
```

The reader calls [Laravel's API](backend/routes/api.php). Laravel owns authentication, published news and chat history. Its [RAG client](backend/app/Services/RagService.php) forwards questions to [FastAPI](src/api/routes.py). Keep FastAPI private: the shared token protects indexing endpoints, while the internal chat route expects Laravel to handle reader authentication.

## Workflow

The feed and chat paths share the vector index. Publishing makes a story visible in Expo immediately; the queue worker adds it to AI search separately.

```mermaid
flowchart TD
    A["Fetch enabled sources every 30 minutes"] --> B["Match COVID keywords and deduplicate revisions"]
    B --> C{"Editor reviews candidate"}
    C -->|Reject| D["Keep review record; do not publish"]
    C -->|Approve| E["Publish or update article in PostgreSQL"]
    E --> F["Reader opens article"]
    E --> G["Queue article indexing"]
    G --> H["Split text, embed and upsert into Chroma"]
    F --> I["Ask COVID AI with a prefilled topic"]
    I --> J["Retrieve eligible passages"]
    H --> J
    J --> K["Generate answer and return source metadata"]
    K --> L["Save conversation and show response"]
```

- The [importer](backend/app/Services/News/NewsImporter.php) checks the title, summary and body for `covid`, `coronavirus`, `sars-cov-2` or `long covid`. Fetching full text is opt-in per source. Review is available in the dashboard or through the optional [Telegram integration](backend/NEWS.md).
- [Approval](backend/app/Services/News/ArticleApproval.php) publishes the story before the [indexing job](backend/app/Jobs/NewsTask.php) finishes. If indexing fails, readers can still open the article.
- The [article screen](frontend/src/app/article.tsx) passes the headline and available date to chat. The reader can edit the question. Search covers the eligible index, so the answer can draw on other articles.

## Dataset Information

**News sources.** The [standard seeder](backend/database/seeders/NewsSeeder.php) creates seven categories and zero feeds. Editors supply public HTTPS URLs in the dashboard. The local `news_sources` table had three enabled RSS sources: CDC Online Newsroom (`tools.cdc.gov`), The Guardian (`www.theguardian.com`) and the World Health Organization (`www.who.int`).

**Existing workspace data.** On 31 December 2026, the latest `ingestion_runs` entry for each configured source was still dated 22 October 2026. All three runs were marked `completed` and created zero new candidates. The newest published article was dated 20 October. Dates in the CSV below describe input rows, not published updates.

**Live ingestion check, 31 December 2026.** Ran `php artisan news:fetch` from `backend` against a separate PostgreSQL database configured with the three RSS sources. All three runs completed with zero invalid items.

| RSS source | Items seen | New pending candidates |
| --- | ---: | ---: |
| CDC Online Newsroom | 100 | 2 |
| The Guardian | 20 | 17 |
| World Health Organization | 83 | 60 |
| **Total** | **203** | **79** |

In the admin review queue, approved one story from The Guardian, published on 24 December 2026. The remaining 78 candidates stayed pending. These counts describe the isolated run; the existing workspace database was not refreshed.

The [feed parser](backend/app/Services/News/FeedParser.php) accepts RSS, Atom and a JSON object with an `articles` array. Each JSON item needs `title`, `url` and either `summary` or `content`. See the [feed format and access rules](backend/NEWS.md). No specific commercial news API key is required by this adapter.

**Local files.** The repository [ignores `data/`](.gitignore). These are input row counts from the files inspected locally, excluding headers. A clone contains neither these files nor the populated databases. Deduplication, review and chunking change the number of published stories and searchable passages.

| Local input | Rows | Contents and use |
| --- | ---: | --- |
| `data/raw/covid_articles.csv` | 1,903 | Article records dated 2020-03-05 through 2026-12-01. Provider labels: `cdc`, `guardian`, `who`, `pmc`, `europe_pmc`. The [history importer](backend/app/Console/Commands/SeedHistoricalNews.php) publishes directly without candidate review or automatic indexing. |
| `data/processed/process_v1.csv` | 479 | Undated `source,url,question,answer` rows from 56 source pages, including BBC, CNN and NPR. Used for evaluation references. |
| `data/processed/historical_qa.csv` | 461 | WHO-labelled Q&A from 51 source pages, with topic, publication date, retrieval date and language. Publication dates span 2020-03-27 through 2026-09-15. |

The names and provider labels come from local CSV metadata. No dataset-level redistribution license was found alongside the files. Confirm the original terms for each source before redistributing the CSVs, index, or full text. Keep full-text fetching off unless reuse is permitted.

For Q&A, choose either the [Python CSV pipeline](docs/RAG_CSV_SETUP.md), which writes directly to Chroma, or [Laravel's reviewed knowledge import](backend/KNOWLEDGE.md), which keeps review history in PostgreSQL. Importing the same data through both creates independent copies.

## AI Model Methodology

The chatbot uses **retrieval-augmented generation (RAG)**. The project indexes source text and supplies relevant passages to a hosted model at question time.

1. **Index.** [NewsIndex](src/ingestion/news_index.py) splits the body or fallback summary into overlapping token windows with a title and date. The separate [CSV chunker](src/chunking/chunker.py) uses a [220-token budget and 20-token overlap setting](config/chunking_config.yaml).
2. **Embed.** Sentence Transformers runs [`intfloat/multilingual-e5-small`](config/embedding_config.yaml) with normalized embeddings, `passage: ` for documents and `query: ` for searches. Chroma persists the cosine-distance collection `qa_chunks` under `data/vectordb/chroma`.
3. **Form the query.** [Laravel](backend/app/Http/Controllers/Api/ChatController.php) sends up to 20 previous messages. The [chatbot](src/chat/chatbot.py) can rewrite a follow-up into a standalone search query.
4. **Determine the search scope.** Only approved, unexpired records qualify. A past year or explicit historical wording allows historical records. Otherwise, time-sensitive questions such as “latest” use current articles from the 90-day window; ordinary questions can also use eligible non-historical Q&A.
5. **Retrieve.** The [retriever](src/retrieval/retriever.py) requests up to 20 candidates, rejects scores below `0.3` (`1 − cosine distance`), boosts fresher articles and returns up to five passages. [Hybrid search and reranking](config/retriever_config.yaml) are disabled.
6. **Answer.** The [OpenAI-compatible client](src/generation/llm_client.py) calls **DeepSeek `deepseek-chat`** at `https://api.deepseek.com`. The [prompt](config/llm_config.yaml) requests numbered citations, a caution for historical information and an explicit acknowledgment when evidence is insufficient.

The demo supplied a different client configuration at runtime in a temporary workspace. The checked-in loader accepts DeepSeek only; the Gemini demo does not add a provider switch to the app.

## Model Performance

**These results do not measure end-to-end chatbot accuracy.** The [generation evaluator](evaluation/answer_eval.py) supplied the reference question **and its reference answer** directly to the model. This bypassed retrieval. The two saved reports cover the same [ten cases](evaluation/eval_cases.yaml) and omit the exact index snapshot and model revision.

| Evaluation | Recorded results | What was measured |
| --- | --- | --- |
| [Retrieval](evaluation/results/retrieval_results.json) | Hit@1 **80%**, Hit@5 **100%**, mean reciprocal rank **0.8833** | [Rank of the first matching reference row](evaluation/retrieval_eval.py) among retrieved chunks. |
| [Generation with the reference answer supplied](evaluation/results/answer_results.json) | Mean token F1 **0.6398**, mean semantic similarity **0.9448**, **10/10** at similarity ≥ **0.75** | Token overlap and embedding similarity to the supplied answer. The threshold counts similarity matches, not verified facts. |

Neither report measures citation correctness or clinical reliability. The current date filters can exclude historical rows used in earlier evaluations. See [Testing](#testing) for questions to try against your own index.

**Retrieval-only rerun — 31 December 2026, `2306cd7`.** Used the ten questions and reference row IDs in `evaluation/eval_cases.yaml`, E5 embeddings and the existing local `qa_chunks` collection. The collection contained **694** `process_v1` chunks, **763** `who_historical_qa` chunks and **6** article chunks. No generation call was made. The recorded row IDs were used only to score hits; no reference answer was added to any query. This measures lookup in an indexed corpus, not performance on unseen articles.

| Queries | Scope | Hit@1 | Hit@5 | MRR |
| --- | --- | ---: | ---: | ---: |
| Original wording | Default index search using the repository evaluation script | 0/10 | 0/10 | 0.0000 |
| Original wording | Restricted to `process_v1` | 0/10 | 0/10 | 0.0000 |
| Prefixed with `Historical: ` | Restricted to `process_v1` | 8/10 | 10/10 | 0.8750 |

The `process_v1` chunks in this index are labelled historical, so the original wording did not retrieve those reference rows. The prefix explicitly invokes historical retrieval. The historical result uses modified queries and a dataset filter; it is a separate check, not a replacement baseline.

From the repository root, use the same corpus, embedding model and index settings to reproduce the checks:

```powershell
.\.venv\Scripts\python.exe -m evaluation.retrieval_eval
@'
from evaluation.common import load_evaluation_cases
from src.retrieval.retriever import VectorRetriever

reader = VectorRetriever()
cases = load_evaluation_cases()
for prefix in ("", "Historical: "):
    ranks = []
    for case in cases:
        hits = reader.retrieve(prefix + case["query"], {"dataset_id": "process_v1"})
        ids = [doc.metadata.get("index") for doc in hits]
        rank = next((i for i, row in enumerate(ids, 1) if row in case["relevant_indices"]), 0)
        ranks.append(rank)
    n = len(ranks)
    print(prefix or "Original", ranks, sum(r == 1 for r in ranks) / n,
          sum(r > 0 for r in ranks) / n, sum(1/r for r in ranks if r) / n)
'@ | .\.venv\Scripts\python.exe -
```

## Installation

**Which branch?** Use `feature/backend` for the full application. The [COVID-News repository](https://github.com/PaingLinHtike/COVID-News) is private, so GitHub access is required.

```powershell
git clone --branch feature/backend --single-branch https://github.com/PaingLinHtike/COVID-News.git
Set-Location COVID-News
```

| Branch checked on 31 December 2026 | Contents |
| --- | --- |
| `feature/backend` (`2306cd7`) | Integrated Expo mobile/web reader, Laravel API, Laravel admin, FastAPI RAG, tests and saved evaluation reports. |
| `feature/frontend` (`5327d94`) | Earlier Expo reader and Python RAG modules. No Laravel backend; the FastAPI entry file is empty. |
| `feature/rag` (`da40df4`) | Earlier Python RAG modules and evaluation cases. No Laravel backend; the Expo manifest and FastAPI entry file are empty. |
| `telegram/backend/tele_bot` (`b6e6b53`) | Earlier Laravel backend and Telegram webhook, Expo reader and FastAPI service. Its Laravel web routes have no admin dashboard. |
| Default `main` (`c9c67bc`) | Scaffold. The Expo manifest and Python service entry are empty, and there is no Laravel backend. |

**Fresh-clone scope:** Verified the clone command and contents of `feature/backend` at `2306cd7`. That checkout does not include `.env` files, installed dependencies, the local CSVs, the populated PostgreSQL database, the Chroma index or these local demo images. After dependency setup and migrations, create accounts for the empty reader and dashboard. Add a feed, fetch and approve articles to populate them. A fresh chat index needs approved content, an embedding model and a working DeepSeek credential for generation. The demo used the configured local workspace and fresh PostgreSQL migrations; a complete from-scratch run in the cloned directory was not tested.

**Windows PowerShell, from the repository root.** The local run used Python 3.13, PHP 8.5 with Composer, PostgreSQL 17, Node.js 24 and npm. Enable PHP `pdo_pgsql`, `curl`, `mbstring` and `SimpleXML`; the Laravel tests also use `pdo_sqlite`. Allow for the E5 model download on first use. You need a working DeepSeek API key for generated answers.

**1. Install dependencies in a fresh checkout.** Skip the copy and key-generation steps if you already have configured environments. Keep existing app keys and back up PostgreSQL and Chroma before changing an existing installation.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env

Push-Location backend
Copy-Item .env.example .env
composer install
php artisan key:generate
Pop-Location

Push-Location frontend
Copy-Item .env.example .env
npm ci
Pop-Location
```

**2. Create an empty PostgreSQL database** (for example, `covid19_news`) owned by your local application role. Fill in the [three environment files](#environment-configuration) before running migrations.

```powershell
Push-Location backend
php artisan config:clear
php artisan migrate
php artisan db:seed --class=NewsSeeder
php artisan migrate:status
Pop-Location
```

**3. Start the services.** Use a separate PowerShell terminal for each row, starting in the indicated directory. This example uses port **8100** for FastAPI. Keep `RAG_SERVICE_URL` in sync.

| Directory | Command |
| --- | --- |
| Repository root | `.\.venv\Scripts\python.exe -m uvicorn src.api.main:app --host 127.0.0.1 --port 8100` |
| `backend` | `php -d display_errors=0 -d log_errors=1 -S 127.0.0.1:8080 -t public server.php` |
| `backend` | `php artisan queue:work database --queue=news --sleep=2 --tries=4 --timeout=180` |
| `backend` | `php artisan schedule:work` |
| `frontend` | `npm run web -- --localhost` |

Use a single FastAPI worker for the local Chroma store. The scheduler runs news collection every 30 minutes and knowledge expiry hourly. The [Windows launcher](docs/cursor-one-click.md) has its own port settings.

| Entry point checked during the demo | URL |
| --- | --- |
| Expo Web reader | `http://localhost:8081` |
| Laravel API health | `http://127.0.0.1:8080/api/health` |
| Laravel admin sign-in | `http://127.0.0.1:8080/admin/login` |
| Internal FastAPI health | `http://127.0.0.1:8100/api/health` |

**4. Load content.** Register a reader at [localhost:8081](http://localhost:8081). For a separate editor account, register a second account and grant it dashboard access from `backend` using its actual email:

```powershell
php artisan admin:grant editor@example.com
```

The command revokes that account's reader tokens. Sign in at [Admin](http://127.0.0.1:8080/admin/login), add and enable a permitted feed under **Sources**, run `php artisan news:fetch` from `backend`, and review the candidates. Approve a relevant article and wait for **AI search synchronization** to finish. This can initialize the Chroma collection on a fresh install.

Optional local data:

- **Article CSV:** From `backend`, preview with `php artisan news:seed-history "..\data\raw\covid_articles.csv" --preview`. Review the data and permissions before removing `--preview`. See [historical news setup](docs/historical-news.md). Use **Retry AI update** on a reviewed article to queue indexing.
- **Q&A CSVs:** With both CSVs listed in the [manifest](config/rag_datasets.yaml) available, run `.\.venv\Scripts\python.exe -m scripts.rag_pipeline --validate` from the root. Validation writes no vectors. Follow the [review and indexing instructions](docs/RAG_CSV_SETUP.md) with other Chroma writers stopped. Only mark a dataset `--reviewed` after checking its contents.

## Environment Configuration

Use the templates below as a starting point. Replace placeholders locally, keep secrets out of Git and restart affected services after changes.

**Root [`.env.example`](.env.example) → `.env`**

```dotenv
DEEPSEEK_API_KEY=replace_with_deepseek_api_key
RAG_INGEST_TOKEN=replace_with_random_shared_secret
```

The template also lists `LLM_PROVIDER`, Gemini and OpenAI keys, and `CHROMA_DB_PATH`. The current client accepts only DeepSeek. Provider and storage settings come from [LLM configuration](config/llm_config.yaml) and [embedding configuration](config/embedding_config.yaml). Changing those template variables alone will not switch providers or move the index.

If both health routes return `ok` but chat fails, check the FastAPI log. In the default-provider check, DeepSeek returned HTTP `401` (`authentication_error`). FastAPI reports provider failures as `502`; the [Laravel chat controller](backend/app/Http/Controllers/Api/ChatController.php) maps upstream errors to `503`. Set a valid `DEEPSEEK_API_KEY` in the root `.env`, restart FastAPI, and retry from the reader. The temporary Gemini check used an existing environment credential without altering the project's `.env` files.

**[Backend template](backend/.env.example) → `backend/.env`**

```dotenv
APP_ENV=local
APP_DEBUG=false
APP_URL=http://127.0.0.1:8080
APP_KEY=keep_the_value_generated_by_artisan
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=covid19_news
DB_USERNAME=replace_with_local_role
DB_PASSWORD=replace_with_database_password
RAG_SERVICE_URL=http://127.0.0.1:8100
RAG_SERVICE_TIMEOUT=120
RAG_INGEST_TOKEN=replace_with_random_shared_secret
TELEGRAM_ENABLED=false
```

Keep the generated `APP_KEY`. Generate one secret with `python -c "import secrets; print(secrets.token_hex(32))"` and use the **same** `RAG_INGEST_TOKEN` in both server files. The [news queue](backend/config/news.php) uses the database connection explicitly.

**[Frontend template](frontend/.env.example) → `frontend/.env`**

```dotenv
EXPO_PUBLIC_API_URL=http://127.0.0.1:8080/api
EXPO_PUBLIC_SUPPORT_EMAIL=support@example.com
```

`EXPO_PUBLIC_*` values are visible to readers. The email is an example. For a physical device, bind Laravel to a reachable network interface and replace loopback with the computer's LAN address. Keep FastAPI internal.

## Database Schema

The [Laravel migrations](backend/database/migrations) define the relational schema. Key relationships in PostgreSQL:

| Area | Tables and relationships |
| --- | --- |
| Accounts | `users.id` identifies readers and admins. Sanctum stores tokens in `personal_access_tokens`. `user_account_events` and `admin_activity_logs` record actions. |
| Collection | `news_sources.id` → `ingestion_runs.source_id` and `news_candidates.source_id`. Candidates are unique by `(url_hash, content_hash)`; `published_article_id` links a published revision to `articles.id`. |
| Review | Dashboard actions use `admin_activity_logs`. Telegram reviews reference `article_reviews.candidate_id` and `telegram_admin_id`; `telegram_updates` tracks processed updates. |
| Articles | `articles.id` is a UUID. `source_id` links the publisher; `url_hash` is unique. `article_category` joins articles to `categories`; `featured_articles` stores section, rank and display dates. `rag_indexed_at` and `index_error` track indexing. |
| Conversations | `users` → `chat_conversations` → `chat_messages`. `(user_id, session_id)` identifies a conversation. Messages store role, content, JSON sources and retrieval query; `(conversation_id, request_id, role)` is unique. |
| Reviewed Q&A | `dataset_imports` → `source_documents` → `knowledge_entries` → `knowledge_reviews`. Entries include question, answer, review status, validity dates and indexing state. |
| Notifications and work | `app_notifications` references a user and optionally an article. `jobs` and `failed_jobs` track background work. |

**Other storage:** Chroma holds embeddings, passages and source metadata for `article`, `knowledge_entry` and `csv_qa` records. [Bookmarks and preferences](frontend/src/context/preferences.tsx) use device-local AsyncStorage. [Session tokens](frontend/src/services/session-storage.ts) use Expo SecureStore on native devices and memory on web.

## Testing

**Two suites had failures:** Laravel and the dashboard browser tests. These results are from the configured local workspace. The [PHP test configuration](backend/phpunit.xml) uses in-memory SQLite. Check PostgreSQL-specific search and migrations separately.

| Directory | Command | Local result, 31 December 2026 (`2306cd7`) |
| --- | --- | --- |
| Root (Python) | `.\.venv\Scripts\python.exe -m pytest -q tests` | 27 passed using a writable temporary directory |
| `frontend` | `npm run typecheck` and `npm run lint` | Both passed |
| `frontend` (reader) | `npm test` | 37 passed |
| `backend` (Laravel) | `php artisan test` | 65 passed, **17 failed** |
| `backend` (dashboard) | `node --test tests/Browser/*.test.cjs` | 7 passed, **9 failed**; eight failures reported missing `window.setInterval` in the test harness |

If Windows denies access to pytest's default temporary directory, append `--basetemp="$env:TEMP\covid-tests-$([guid]::NewGuid())"` to the pytest command. Use a new directory because pytest clears its base directory.

**Failure triage.** The results above are from unmodified application and test code. The dashboard VM harness returns a fake element for every selector and has no `window.setInterval`, accounting for eight failures; the ninth expects password-reset UI text absent from the current view. In Laravel, one test calls `NewsTask::handle()` with one argument instead of two, another uses a JSON assertion unavailable in this Laravel version, and several assertions receive 401 from the role/session middleware. The content extractor also drops headings shorter than 20 characters, including the heading asserted in its failing test. Cookie, extraction, pagination and notification assertions still need separate fixes or verification. The successful browser smoke checks do not resolve these failures.

**Manual checks to run**

1. Run `Invoke-RestMethod http://127.0.0.1:8100/api/health` and `Invoke-RestMethod http://127.0.0.1:8080/api/health`. Expect `status: ok` from both and a nested `rag` result from Laravel. Health checks do not exercise model loading, vector search or API credentials.
2. Sign in as a reader. Open an approved story, check the publisher and date, bookmark it and find it in **Saved**. For older stories use **Explore → Historical**.
3. Confirm the article has an indexing timestamp. Select **Ask COVID AI**, submit a question and compare the response and source links with the article. Reopen the conversation to check persistence.
4. Try these additional questions against suitable indexed material:
   - “What does the latest indexed article say about COVID-19 vaccines?” Check the dates of cited articles.
   - “What did the historical sources say about isolation in 2020?” Check the historical caution.
   - “Which source supports that?” Check the follow-up against the previous answer.
   - “What will the exact case count be next year?” Check that the assistant acknowledges missing evidence.

**Demo smoke result:** From the signed-in dashboard, approved the 24 December article and ran the queue worker. The article gained a `rag_indexed_at` timestamp and appeared in Expo. Using the temporary Gemini client, `POST /api/chat` returned `200` with a cited answer and five source entries. PostgreSQL stored the question, answer and sources. This is one working example, not an accuracy benchmark.

## Limitations

- **The existing news snapshot is outdated.** The last recorded RSS runs in that database were on 22 October 2026. The isolated fetch on 31 December confirms those three feeds responded at the time of the check; it does not prove ongoing collection or freshness elsewhere. Home's **Current** label uses a [90-day cutoff](backend/app/Models/Article.php), so it can still appear on weeks-old reporting.
- **Statistics are sample data.** The [Statistics screen](frontend/src/app/statistics.tsx) uses hard-coded totals and [sample time series](frontend/src/constants/statistics.ts). It does not fetch live case counts.
- Historical CSVs can include unrelated headlines and superseded advice.
- A published article can be missing from search while indexing is pending or failed. An empty installation needs indexed material before chat can retrieve evidence.
- Generation depends on an external service. Questions, recent conversation context and retrieved passages can be sent to DeepSeek. Avoid sensitive personal information.
- Default DeepSeek generation is blocked in the local configuration by HTTP `401`. The temporary Gemini run demonstrated the app path with another model; it does not establish that the default provider or a clean installation works end to end.
- Citations are retrieved at passage level. The same article can appear more than once in the source list, as it did in the demo.
- Backend test failures remain open.

## Future Improvements

- Show the last successful feed refresh and warn readers about stale results.
- Review historical CSV articles for relevance before publication and label sample statistics in the app.
- Add end-to-end evaluation cases for citation support, missing evidence, date filtering and follow-up questions.
- Resolve the failing Laravel and dashboard tests and run the suites in continuous integration.

## Contributors

`git shortlog -sn HEAD` lists **Paing Lin Htike** and **PaingLinHtike** as commit-author names. They may be aliases. TODO: confirm the preferred public credit.

## Contact Information

[COVID-News repository](https://github.com/PaingLinHtike/COVID-News) (private) · **TODO:** confirm a public support address. The frontend template contains an example address only.

**TODO — outstanding verification**

- [ ] Verify installation and startup from a clean `feature/backend` clone with a new database and index.
- [ ] Set up ongoing ingestion and monitor the last successful fetch and publication dates.
- [ ] Confirm distributable dataset locations, reuse permissions and the provenance of undated Q&A.
- [ ] Replace the rejected DeepSeek key locally, restart FastAPI, and repeat the cited Q&A with the default provider.
- [ ] Identify the index and model revision behind the saved evaluations and repeat them against the current retrieval policy.
- [ ] Recheck the failing backend suites and verify the reader on a physical device.
- [ ] Confirm contributor attribution and a public contact channel.

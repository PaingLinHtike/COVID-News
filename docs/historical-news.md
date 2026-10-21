# Historical articles

This workflow uses **Historical articles**, not “From the archive”. Historical is a reader-facing age/classification label; the existing admin **Archived / hidden** visibility option still hides articles entirely.

## Current scope

Load the project's existing historical-news CSV once during developer setup so readers can browse it in Expo. The terminal command below is a setup tool, not a user-facing upload feature.

There is no CSV upload page/API, CSV batch dashboard, or CSV approval queue in this release. User CSV uploads and manual news submissions are future features. Existing approvals for automatically fetched news continue separately.

## Where readers see the data

| Screen | Behavior |
| --- | --- |
| Home: Latest / Trending / Editor's pick | Approved, published articles dated within the last 90 days, not explicitly historical or superseded. A featured rank cannot override the date rule. |
| Explore and Search | All / Latest / Historical filters and a publication-year selector. Newest first. |
| Category | Latest updates followed by **Historical articles**. |
| Article details | Original date, publisher, source-update date when supplied, classification badge, and a historical/superseded warning. A published replacement can be linked. |
| Saved | Both recent and historical articles, with classification badges. |
| Ask COVID AI | Recent approved articles and eligible non-historical reviewed Q&A by default. Historical material is allowed for explicit historical questions, with dated context. |
| Statistics | Unchanged. Statistical CSVs are not imported as articles. |

The date cutoff is midnight UTC 90 days before today, inclusive for Latest. Age is recalculated on reads, so an article becomes historical without an overnight database update. “Current” is an age/editorial classification, **not a guarantee of medical accuracy**. Admin review still matters.

## Before updating locally

1. Back up PostgreSQL and your existing Chroma/vector directory. Do not use `migrate:fresh`, delete vectors, or reset embeddings.
2. Stop development services using **COVID: Stop everything** in Cursor. After these changes are approved and available on your chosen branch, pull them with a clean worktree.
3. From `backend`, run:

   ```bat
   php artisan migrate
   php artisan db:seed --class=NewsSeeder
   php artisan optimize:clear
   ```

   The seeder only adds missing categories; it does not create fabricated news. The migration adds article provenance/classification fields without deleting existing articles or Q&A. It adds no CSV batch tables.

4. Start the normal project with **Ctrl+Shift+B**. Laravel and PostgreSQL serve the articles to Expo. The CSV setup does not require Telegram, ngrok, or FastAPI.
5. If you use the updated chatbot filters, refresh metadata for previously indexed articles **before** loading the display-only CSV, with FastAPI and the News queue running:

   ```bat
   php artisan news:retry-index --all
   ```

   New retrieval rules require date/classification metadata. Old article vectors are excluded from ordinary/current searches until refreshed; no Q&A collection is cleared. Queue failures remain retryable. Historical Q&A vectors remain available for historical questions, not ordinary current-guidance questions.

## One-time historical-news setup

Use an absolute path on your laptop. Replace the example path with the real location.

### 1. Preview without changing the database

From `backend`:

```bat
php artisan news:seed-history "C:\path\covid_articles.csv" --preview
```

Required unique headers (UTF-8 CSV):

```csv
title,summary,content,author,source_name,category_name,published_at,url,source_type,external_id
```

| Field | Meaning / validation |
| --- | --- |
| `title` | Required, up to 500 characters. |
| `summary`, `content` | At least one must contain text. Maximum 10,000 / 500,000 characters. Plain text is stored after removing HTML. |
| `author` | Optional, up to 255 characters. Overlong rows are reported, not silently truncated. |
| `source_name` | Publisher/journal displayed to readers, up to 500 characters. |
| `source_type` | Data provider identifier such as `pmc`, `europe_pmc`, `who`, `guardian`, or `cdc`. This is distinct from the journal/publisher. |
| `category_name` | An existing enabled category name/slug: Vaccines, Variants, Treatments, Research, Public Health, Long COVID, Prevention. Map other names before importing. |
| `published_at` | A valid `YYYY-MM-DD` or ISO-8601 timestamp with timezone. Unknown/invalid dates are rejected; future dates are skipped for checking. No import-time date is substituted. |
| `url` | Canonical public HTTPS article URL. Tracking parameters are normalized. |
| `external_id` | Provider-specific ID when available; may be blank. |

The report lists ready, historical, recent, duplicate, invalid, and future-dated rows. A mixed CSV is allowed: dates determine where records appear. A historical filename does not make every record historical.

Inspect invalid/future rows before continuing. Dates rejected as future are **not stored** and can be corrected and retried. At most the first 100 issue details are printed per run. Duplicate detection uses canonical URL, provider + external ID, and shared PMC IDs across PMC/Europe PMC. Existing articles and candidates are never overwritten by a setup retry.

### 2. Load the existing dataset directly for Expo

```bat
php artisan news:seed-history "C:\path\covid_articles.csv"
```

Run this after checking your existing dataset. It writes valid records directly as published articles, links their categories, and marks them accepted for this developer-controlled setup. There is no per-article approval step for this CSV. Readers can see them on their next Expo refresh.

The setup does not queue RAG indexing or Telegram notifications. New CSV-only sources are disabled for scheduled fetching. Re-running the same file skips existing identities/URLs, so an interrupted setup can be retried. The summary appears in the terminal; there is no stored CSV batch workflow. Run one setup command at a time.

### 3. Verify in Expo

1. Refresh Explore and select **Historical** and the article's year.
2. Open its category and find **Historical articles**.
3. Open details: check the publication date, publisher, warning, and original link.
4. Save the article: Saved should display its classification badge.
5. Verify an old article does not appear in Home's Latest/Trending sections—even if featured by an admin.
6. If the file contains a genuinely recent record, check that Latest includes it. Future-dated rows must not appear anywhere publicly.

## Separate chatbot behavior

This setup is for Expo display and does not automatically make the CSV available to the chatbot. The existing article-edit and indexing maintenance commands can synchronize published articles later; running `news:retry-index --all` after setup includes these rows too. That is a separate action, not required to display the CSV in Expo.

For articles already indexed through the existing news workflow:

- Ask “What happened with COVID research in 2021?” or open the old article's **Ask COVID AI** button. These explicitly allow historical context.
- Ask “What is the latest COVID news?” Historical/superseded articles must not supply current guidance. If no eligible current material exists, the chatbot should say it lacks relevant information rather than use an old article as current advice.
- The chatbot still starts with a direct answer; the removed boilerplate historical introduction is not restored. Publication dates and status remain in source/context metadata.
- The history detector is rule-based, not a perfect language classifier. Test your supported languages and ambiguous/mixed-time questions before release. Ask explicitly for “historical” context or a past year when necessary.

## Verification commands

Use a dedicated test database; never run destructive test refreshes against your real data. The repository's PHPUnit configuration uses SQLite in memory.

```bat
cd backend
php artisan test --filter=HistoricalNewsTest
php artisan test
```

From the repository root, with the Python environment activated:

```bat
python -m pytest -q
```

From `frontend`:

```bat
npm run typecheck
npm run lint
npm test
```

No live CSV import, production migration, GitHub push, or change to existing user data is performed by preparing this feature.

# COVID News Admin Dashboard

The web dashboard lives inside the existing Laravel backend at `/admin`. It shares PostgreSQL, the news importer, candidate review service, and RAG indexing queue with the existing Telegram bot. No separate frontend server, JavaScript framework, CDN, or npm build is required for the dashboard. Its CSS, SVG icons, and JavaScript are served locally.

## Branches and preservation

| Branch | Purpose |
| --- | --- |
| `telegram/backend/tele_bot` | Preserved pre-dashboard Telegram version at commit `b6e6b53d1de95e32b6a1de9fd2c8f8c4cd835b5f`. |
| `feature/backend` | Dashboard development. Telegram code remains available behind `TELEGRAM_ENABLED`. |

Do not switch branches while services are running. Branches share your local database and ignored `.env` files; checking out a branch does not roll back data. Back up PostgreSQL before migrating. Do not use `migrate:fresh` or reset your production database.

## First-time setup on Windows / Cursor

These steps apply after the dashboard files have been approved and downloaded to `feature/backend`.

1. Stop all project terminals using **COVID: Stop everything**. Back up your PostgreSQL database using pgAdmin's **Backup** action. Keep the backup outside the repository.
2. Open the repository root in Cursor. In a new terminal:

   ```bat
   cd backend
   composer install
   ```

3. In `backend/.env`, add or update:

   ```dotenv
   TELEGRAM_ENABLED=false
   APP_URL=http://127.0.0.1:8080
   APP_DEBUG=false
   SESSION_DRIVER=file
   ```

   Keep your existing `APP_KEY`, PostgreSQL settings, and `RAG_INGEST_TOKEN`. Do not regenerate a working app key. Telegram credentials may remain in your private `.env`; they are not needed in dashboard-only mode. Never commit `.env` or paste tokens into source URLs. Rotate any bot token or webhook secret previously shared publicly or in chat.

4. From `backend`, run:

   ```bat
   php artisan config:clear
   php artisan migrate
   ```

   This adds `users.is_admin` (false by default) and `admin_activity_logs`. It does not delete news, users, chats, or Telegram history. Existing Telegram admins are NOT automatically granted web access.

5. Create or reset a local dashboard administrator:

   ```bat
   php artisan admin:grant your-admin@example.com --password="choose-a-private-password" --name="COVID News Admin"
   ```

   The email and password supplied to this command become the dashboard login credentials. The password is safely hashed in PostgreSQL and should remain private. You can also grant an existing Expo account without changing its password:

   ```bat
   php artisan admin:grant your-email@example.com
   ```

   To revoke access later:

   ```bat
   php artisan admin:grant your-admin@example.com --revoke
   ```

6. Press **Ctrl+Shift+B** at the project root. The default is now **COVID: Start dashboard (no Telegram)**. It opens separate Cursor terminal tabs for FastAPI, Laravel, News queue, Scheduler, and Expo, then opens your browser at a fresh `http://127.0.0.1:8080/admin/login` screen.
7. Sign in. Hold the eye button to reveal the password temporarily; releasing it hides the password again. Expo's QR code remains in its own terminal tab. Keep PostgreSQL, the queue, and scheduler running for automated work. The laptop must stay awake; the dashboard itself does not run the scheduler.

### Later laptop restarts

Start PostgreSQL, open the project root in Cursor, press **Ctrl+Shift+B**, then sign in on the fresh login screen. Do not rerun migrations or grants unless new changes require them. Ngrok/VPN is not required by the dashboard itself; external news sources and AI providers still require reachable internet access.

## Test the end-to-end flow

1. **Access control:** Open `/admin` in a private browser window. It must show login. An ordinary Expo account cannot sign in to the dashboard. Correct credentials for the granted admin must work.
2. **Sources:** Open **News sources → Add news source**. Enter a real public HTTPS RSS/Atom feed, select its format and type, then enable it. Full-content capture is optional and requires permission from the publisher. Save; edit; disable and re-enable it. Invalid URLs should show a validation message.
3. **Fetch:** Choose **Fetch now** on the source or **Fetch latest news** for all active sources. The request queues quickly; the News queue terminal performs fetching. Open **Activity & logs → Refresh activity** to see completed/failed runs. No candidates can also mean the feed contains no new COVID-related entries or all entries are duplicates.
4. **Review:** Open **Review queue**. Read the candidate and original publication date. Open the original source if only a summary was captured. Approve one and reject another. Only the approved candidate should create a published article and an index job. Reviewing it twice must not duplicate publication.
5. **Expo:** Refresh the app's news feed. The approved article should appear according to the existing API/category filters; a rejected candidate must not appear. This feature does not redesign Expo or add historical-feed filtering. Admin dates and “over 90 days” notices are informational, not an automatic currency policy.
6. **RAG:** Keep FastAPI and News queue running. Refresh **Articles** and check indexing status. If it fails, fix service connectivity/token configuration and use **Retry synchronization**. It should become **Indexed** after successful processing.
7. **Edit:** Open **Articles → Manage**. Change the summary or category and save. Confirm the content changes in Expo after refresh. Save queues RAG synchronization too.
8. **Archive:** Change visibility to **Archived / hidden** and save. The article immediately disappears from the public article API; vector removal completes asynchronously. Keep workers running until it completes. Previously fetched client data may persist until refresh. Republish only if appropriate.
9. **Mobile layout:** Resize the browser to phone width or open `http://YOUR_LAPTOP_IPV4:8080/admin` on your phone on the same private Wi-Fi (with Laravel bound to `0.0.0.0` and private-network firewall access). Test the navigation button, forms, scrolling tables, and confirmation dialogs.
10. **Logout:** Sign out, then revisit `/admin`. Login is required again. Revoking admin permission with the CLI blocks future dashboard requests even when the user was already signed in.

## Keeping Telegram available

The bot has not been removed. To run BOTH interfaces on `feature/backend`:

1. Set `TELEGRAM_ENABLED=true` and retain the real Telegram token, secret, allowed IDs and chat ID in `backend/.env`.
2. Run `php artisan config:clear` in `backend`.
3. Stop old workers so they pick up new configuration.
4. Run **COVID: Start everything** from **Tasks: Run Task**. This optional task includes ngrok and webhook registration; `APP_DEBUG=false` is required.
5. Existing Telegram previews, source setup, and approval/rejection keep working. New and already queued notification jobs are skipped when `TELEGRAM_ENABLED=false`; skipped messages are not automatically replayed on enabling. Use the bot's `/pending` command for existing pending articles.

The dashboard grant is separate from Telegram allow-listing. Telegram actions still use `telegram_admins`, `article_reviews`, and `news_source_changes`; web actions use `users.is_admin` and `admin_activity_logs`. Both interfaces lock and update the same candidate records, preventing conflicting repeated reviews. Existing linked-user admin API behavior remains unchanged.

## Automated tests and limitations

From `backend`, after installing dependencies:

```bat
php artisan test --filter=AdminDashboardTest
php artisan test --filter=NewsApiTest
php artisan test
node --test tests/Browser/dashboard-ui.test.cjs
```

Tests use the `phpunit.xml` in-memory SQLite database; enable `pdo_sqlite` for tests. The application still uses your configured PostgreSQL database. Check database configuration before running tests. Dashboard tests cover access restrictions, real login/logout, rate limiting, CSRF enforcement, role-escalation prevention, CLI grants, approval/rejection, compatibility with Telegram reviews, source management, imports, article updates, queueing, and escaped article text.

In the implementation environment PHP/Composer are unavailable, so these Laravel tests must be run locally before treating the feature as production-ready. The browser runtime download was also unavailable: responsive visual verification must be done on your laptop. Static PHP/CSS/JavaScript checks and dependency-free DOM-event tests do not replace a real Laravel/PostgreSQL/browser test run. PowerShell launcher behavior also needs verification on Windows.

### Operational notes

- Lists are paginated and use eager-loaded relationships. Imports run through the database queue so dashboard HTTP requests do not wait for feed fetching.
- The importer currently accepts RSS/Atom and a normalized JSON `articles` array. Guardian, WHO, or other proprietary APIs may require a provider adapter; selecting “API” does not implement one.
- Manual fetch and scheduled fetch share the import lock. A manual fetch can wait if a scheduled run is already running.
- The pre-existing news worker timeout is 180 seconds; very large feeds/full-text imports can exceed it. A killed job may leave a `running` ingestion record until operational recovery; partial inserts are deduplicated on a subsequent run. Use narrower feeds and inspect worker output for timeouts. A source's last-fetch timestamp records an attempt, not necessarily success.
- Failed job counts are not a live health check. Inspect the News queue terminal and use existing Laravel CLI retry tools after addressing the cause. The UI does not expose raw failed-job payloads, which can contain sensitive data.
- Approve/reject actions have confirmation dialogs with JavaScript and remain standard server-validated, CSRF-protected forms. Source text is displayed escaped, not as raw HTML. Admin login is throttled and sessions are regenerated on login and invalidated on logout.
- There is intentionally no permanent-delete button; archive preserves recovery and review history.
- No new realtime server is required; refresh shows the latest counts/statuses.
- Before public hosting, upgrade the old Laravel/PHP dependency combination to a supported version, use HTTPS and `SESSION_SECURE_COOKIE=true`, restrict administrator access, and configure supervised workers/scheduler. Do not expose this development server to the internet as production hosting.

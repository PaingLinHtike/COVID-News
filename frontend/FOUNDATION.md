# Frontend foundation setup

## What is connected

- Laravel Sanctum registration, login, current user, profile updates, logout and authenticated chat.
- Auth-first navigation. All content routes are guarded; onboarding is available only after authentication and runs once per account on this device.
- Native remembered tokens use SecureStore. Passwords are never saved. Unchecked remember-me and web sessions are memory-only.
- Non-remembered API tokens expire after 12 hours; remembered tokens after 30 days. Logout revokes the current token. A 401 clears the frontend session. An offline startup does not discard a saved token: retry or sign out.
- Account name and email are saved to Laravel. Photo, phone, region, language, notification preferences, onboarding completion and saved articles are per-user local settings. Language/region preferences do not yet translate text or change the sample statistics.
- Chat conversations and active requests survive screen navigation and normal app backgrounding. Successful user/assistant messages are stored by Laravel in PostgreSQL and restored after logout, login, or app restart. Conversations support create/rename/delete/retry and remain isolated by authenticated user. Chat text is not placed in unencrypted device storage. Server session IDs are namespaced by authenticated user to prevent cross-account RAG history access.
- Search and trending links search the local sample article catalog. Bookmark/remove/clear/sort, article actions and native sharing work. Statistics periods select different sample series.
- Network/loading/empty/error states distinguish unavailable services from empty results. Malformed JSON, including PHP warning HTML before JSON, produces a retryable error rather than reading `answer` from null.

## Required backend setup

Real authentication requires a configured Laravel database. Do not expect any valid-looking credentials to work; register an account first.

In `backend`, install the locked Composer dependencies if needed. Configure your existing `.env` database connection and keep the existing `APP_KEY`. For a new installation only, copy `.env.example` to `.env` and generate a key with `php artisan key:generate`. Never replace an existing key just to run this change.

Review the existing migrations, back up any important database, then run:

```console
php artisan migrate
php artisan config:clear
```

The existing users and personal-access-token migrations are required. The app does not create a database or run migrations automatically.

Run the Python service from the repository root in its virtual environment:

```console
python -m uvicorn src.api.main:app --reload --host=127.0.0.1 --port=8000
```

Keep `RAG_SERVICE_URL=http://127.0.0.1:8000` in `backend/.env`. Python remains in `src/api`; it has not been moved to a new service folder. Keep it internal; mobile clients talk to Laravel, not directly to Python.

For the Windows CMD development-server workaround already used in this project, run these as separate commands inside `backend`:

```bat
set PHP_CLI_SERVER_WORKERS=
php -d display_errors=0 -d log_errors=1 -S 0.0.0.0:8080 -t public server.php
```

This logs PHP warnings instead of injecting HTML into JSON. It does not resolve dependency/PHP compatibility warnings: review server logs and address those separately. This is a development server, not a production deployment.

## Frontend setup

From `frontend`:

```console
npm ci
```

Set `EXPO_PUBLIC_API_URL` in `frontend/.env` to the Laravel API prefix. For a physical phone on the same trusted Wi-Fi, use your computer's current LAN IP, for example:

```dotenv
EXPO_PUBLIC_API_URL=http://192.168.100.188:8080/api
```

Do not use `127.0.0.1` on a physical phone: it points to the phone. Allow the development server on your private network only. Never put secrets in `EXPO_PUBLIC_*` variables. Use HTTPS for any real deployment.

Restart Metro after changing the environment:

```console
npx expo start --clear
```

The dependency lock includes SecureStore, AsyncStorage, Network and Crypto. Rebuild an existing custom native development build after adding native dependencies. Web remember-me is intentionally unavailable until a secure cookie-based web flow is implemented.

## Verification

```console
npm run typecheck
npm run lint
npm test
npx expo export --platform android --platform web
```

Node regression tests run actual TypeScript sources with mocked native modules; they are not a replacement for Expo Go/device UI tests. `react-test-renderer` currently emits a deprecation notice.

In `backend`, with PHP, Composer dependencies and PDO SQLite installed:

```console
php artisan config:clear
php artisan test --filter=AuthApiTest
php artisan test --filter=ChatApiTest
```

`phpunit.xml` forces an in-memory SQLite database so tests do not migrate your normal development database. Backend tests cover credential rejection, password confirmation, token revocation/expiry, guest access, malformed RAG responses and per-user chat isolation.

## Device acceptance checklist

1. Signed out: open Home, Profile, Saved, Ask AI and an article through direct links. Confirm they redirect to authentication; back navigation must not reveal protected screens after logout.
2. Register: mismatched passwords and unchecked terms must block submission. Test a duplicate email and a stopped server. Confirm a spinner, disabled submission and a useful error/retry state.
3. Sign in: wrong credentials must fail. A new account must see onboarding; completing it should persist across login/restart for that account.
4. Remember-me: on native, restart after checked and unchecked login. Only checked login should restore. Stop Laravel during remembered startup; retry must be possible without deleting the token.
5. Profile/settings: change name/email and local fields, then restart. Toggle notifications rapidly. Switch accounts and confirm bookmarks/settings/chat do not leak into the other account.
6. Search: submit a query, use a trending tag, filter a category, and test an impossible query and reset action.
7. Saved/articles: bookmark, reopen Saved, sort, remove, cancel/confirm clear-all, open article menu and share. Test an unknown article link.
8. Chat: send, create, switch, rename and delete. Stop FastAPI to test retry. Navigate away during a request, return, and retry the interrupted message. Verify a failed delete retains the conversation.
9. Statistics: select every period and verify the chart, dates and change value update. Notifications should show an honest empty inbox and a link to saved preferences.
10. Logout: verify the current server token is revoked when online, protected links are blocked, and the same user's PostgreSQL chat history returns after signing in again. If offline, local logout should warn that server revocation could not be confirmed.

## Deliberate remaining boundaries

- News, article copy and statistics are fixtures, not live health information. Replace the catalog/data layer before launch.
- Notifications opens an empty inbox; preferences persist, but no push subscription, delivery or inbox backend has been added.
- Password-reset email, OAuth, email verification delivery, published terms/privacy documents, database-synced bookmarks/settings and durable chat history are not implemented by this foundation change.
- Force-closing the app or an operating-system process kill cannot keep a JavaScript network request alive. Durable processing across termination requires a server job queue plus a result endpoint and is not part of this change.
- AsyncStorage settings survive logout for the same account on this device. Logout removes credentials and in-memory content, not saved bookmarks/preferences. A device-data deletion feature is separate.
- Restrict production CORS, serve over HTTPS, protect the internal RAG service, review auth/rate-limit policies, and resolve the existing PHP/Laravel compatibility warnings before deployment.

# RAG Chatbot

A Retrieval-Augmented Generation (RAG) chatbot built with React Native,
Laravel, FastAPI, ChromaDB, Sentence Transformers, and DeepSeek.

Authentication now uses Laravel Sanctum rather than simulated sign-in. See
[frontend foundation setup](frontend/FOUNDATION.md) for database requirements,
the Windows server workaround, session rules and the device test checklist.

## Application flow

```text
React Native frontend -> authenticated Laravel REST API -> internal FastAPI -> RAG chatbot
```

- `frontend/` contains the Expo/React Native application.
- `backend/` contains the Laravel REST API used by the frontend.
- `src/api/` exposes the Python RAG pipeline as an internal FastAPI service.
- `src/chat/`, `src/retrieval/`, and `src/generation/` contain the chatbot.

## Local setup

### 1. Python RAG service

From the repository root:

```bash
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python -m uvicorn src.api.main:app --reload --host 127.0.0.1 --port 8000
```

Set `DEEPSEEK_API_KEY` in the root `.env` file. The Chroma collection configured
in `config/embedding_config.yaml` must also exist before sending chat requests.

For the existing `process_v1.csv` plus `historical_qa.csv`, follow
[CSV RAG setup](docs/RAG_CSV_SETUP.md). It covers validation, preservation of
existing vectors, historical review, indexing both files, and retrieval tests.
The Python loader now reads prepared CSVs without rewriting them from raw data.

### 2. Laravel API

```bash
cd backend
composer install
Copy-Item .env.example .env
php artisan key:generate
php artisan migrate
php artisan serve --host=127.0.0.1 --port=9000
```

The copy/key commands above are for a new installation only: preserve an existing
`.env` and `APP_KEY`. Configure a database before migrations and back up important
data. For physical-phone access, bind Laravel to `0.0.0.0` on your trusted LAN.

Laravel uses this setting to reach FastAPI:

```env
RAG_SERVICE_URL=http://127.0.0.1:8000
```

### 3. Frontend

```bash
cd frontend
npm install
Copy-Item .env.example .env
npm start
```

Set `EXPO_PUBLIC_API_URL` to the Laravel API URL. When testing on a physical
phone, replace the example IP address with the laptop's LAN IP address.

## API endpoints

Laravel endpoints used by the frontend:

```text
GET    /api/health
POST   /api/auth/register
POST   /api/auth/login
GET    /api/auth/me
PATCH  /api/auth/profile
POST   /api/auth/logout
POST   /api/chat
DELETE /api/chat/sessions/{sessionId}
```

Only health, registration and login are public. All other Laravel endpoints above
require `Authorization: Bearer <token>`. Registration accepts `name`, `email`,
`password`, `password_confirmation` and optional boolean `remember`; login accepts
`email`, `password` and optional boolean `remember`. Successful authentication
returns `{ "user": { ... }, "token": "..." }`.

FastAPI internal endpoints used by Laravel:

```text
GET    /api/health
POST   /api/chat
DELETE /api/chat/sessions/{sessionId}
```

## Tests

```bash
pytest tests/test_api.py
```

From `backend` (requires PHP dependencies and PDO SQLite):

```bash
php artisan test --filter=AuthApiTest
php artisan test --filter=ChatApiTest
```

From `frontend`:

```bash
npm run typecheck
npm run lint
npm test
```

## Web administration

The responsive Laravel dashboard is available at `/admin`. See [dashboard setup and testing](docs/admin-dashboard.md). `Ctrl+Shift+B` now starts the dashboard workflow without ngrok. Telegram remains optional via `TELEGRAM_ENABLED=true`, with the original version preserved on `telegram/backend/tele_bot`.

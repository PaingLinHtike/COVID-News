# RAG Chatbot

A Retrieval-Augmented Generation (RAG) chatbot built with React Native,
Laravel, FastAPI, ChromaDB, Sentence Transformers, and DeepSeek.

## Application flow

```text
React Native frontend -> Laravel REST API -> FastAPI -> RAG chatbot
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

### 2. Laravel API

```bash
cd backend
composer install
Copy-Item .env.example .env
php artisan key:generate
php artisan serve --host=127.0.0.1 --port=9000
```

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
POST   /api/chat
DELETE /api/chat/sessions/{sessionId}
```

FastAPI internal endpoints used by Laravel:

```text
GET    /api/health
POST   /api/chat
DELETE /api/chat/sessions/{sessionId}
```

## Tests

```bash
pytest tests/test_api.py
cd backend && php artisan test --filter=ChatApiTest
cd frontend && npm run lint
```

# COVID-19 News RAG Chatbot

A full-stack COVID-19 news application with a mobile reader, a web admin
dashboard, automatic news collection, and a Retrieval-Augmented Generation
(RAG) chatbot.

The Expo app lets readers browse current and historical articles, save stories,
receive article notifications, and ask questions. The Laravel dashboard lets an
administrator manage users and sources, review collected news, publish articles,
and send approved content to the AI search system.

> **Health information notice:** This project is for news and educational use.
> It is not a replacement for advice from a doctor or an official public-health
> authority.

## Main features

- Email/password authentication with Laravel Sanctum
- Separate reader and administrator roles
- Current and historical COVID-19 news
- Search, categories, saved articles, and article details
- Unique artwork for each Explore category
- Light and dark themes for the Expo app and admin dashboard
- Automatic RSS, Atom, and supported API news collection
- Administrator review before an article is published
- In-app notifications for newly published and AI-indexed articles
- RAG answers backed by approved content and historical Q&A data
- Saved, renamed, and deleted AI conversations
- Responsive Laravel admin dashboard
- Optional Telegram review bot
- One-click Windows/Cursor development launcher

## Technology

| Part | Technology | Job |
| --- | --- | --- |
| Reader app | Expo, React Native, TypeScript | Shows news and the AI chat on phones and web |
| Main backend | Laravel 8, PHP, Sanctum | Handles users, news, admin tools, notifications, and REST APIs |
| Database | PostgreSQL | Stores accounts, news, reviews, settings, notifications, and chat history |
| AI service | FastAPI, Python | Connects the app to the RAG chatbot |
| RAG pipeline | LangChain, Sentence Transformers | Splits, embeds, retrieves, and prepares useful knowledge |
| Vector storage | ChromaDB | Stores searchable article and Q&A vectors |
| AI provider | Gemini, DeepSeek, or OpenAI | Writes an answer from retrieved information |
| Automation | Laravel Scheduler and queues | Fetches news and runs background jobs |
| Optional review tool | Telegram Bot API and ngrok | Allows review actions from Telegram |

## How the project works

```mermaid
flowchart TD
    A[Enabled news sources] --> B[Laravel fetches news]
    B --> C[Review queue]
    C -->|Approve| D[Published article]
    C -->|Reject| E[Not published]
    D --> F[Expo news feed]
    D --> G[RAG indexing job]
    G --> H[FastAPI and ChromaDB]
    H --> I[Ask COVID AI]
```

Only enabled sources are checked. A fetched story first becomes a candidate. An
administrator must approve it before readers can see it. Approval also creates a
background job that turns the article into searchable vectors for the chatbot.

## Project folders

```text
RAG-Chatbot/
├── backend/                 Laravel API and admin dashboard
├── frontend/                Expo / React Native reader app
├── src/
│   ├── api/                 Internal FastAPI service
│   ├── chat/                Chatbot orchestration
│   ├── generation/          LLM answer generation
│   ├── ingestion/           Article and CSV indexing
│   └── retrieval/           ChromaDB search
├── config/                  RAG and embedding settings
├── data/                    Local datasets and vector data
├── docs/                    Setup and design guides
├── scripts/                 Import and Windows development scripts
├── tests/                   Python tests
├── .vscode/tasks.json       Cursor one-click tasks
└── requirements.txt         Python packages
```

## Requirements

Install these tools before the first run:

- Git
- Python 3 and `pip`
- PHP and Composer
- PostgreSQL
- Node.js and npm
- Expo Go on a phone, when testing the mobile app
- Cursor or VS Code on Windows, when using the one-click launcher
- ngrok only when testing the optional Telegram webhook

## First-time setup

### 1. Download the project

```bash
git clone https://github.com/PaingLinHtike/RAG-Chatbot.git
cd RAG-Chatbot
git checkout feature/backend
```

### 2. Prepare the Python AI service

Run these commands from the repository root in PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Open the root `.env` file and add the API key for the provider selected by
`LLM_PROVIDER`. Generate a private `RAG_INGEST_TOKEN` and place the same value in
the root `.env` and `backend/.env` files.

Follow [the CSV RAG setup guide](docs/RAG_CSV_SETUP.md) to validate and index
`process_v1.csv` and the reviewed historical Q&A dataset without deleting the
existing vectors.

### 3. Prepare Laravel and PostgreSQL

```powershell
cd backend
composer install
Copy-Item .env.example .env
php artisan key:generate
```

In `backend/.env`, enter the PostgreSQL database name, user, and password. Keep
the generated `APP_KEY` private. Then run:

```powershell
php artisan config:clear
php artisan migrate
```

Create or grant a local dashboard administrator:

```powershell
php artisan admin:grant your-admin@example.com --password="choose-a-private-password" --name="COVID News Admin"
```

Do not use `migrate:fresh` on a database that contains data. Back up PostgreSQL
before running new migrations.

### 4. Prepare the Expo app

Open another terminal at the repository root:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env
```

Set `EXPO_PUBLIC_API_URL` to the Laravel API URL. A physical phone must use the
laptop's current LAN IPv4 address, not `127.0.0.1`.

## Start the project in Cursor

The easiest Windows workflow is:

1. Start PostgreSQL.
2. Open the **repository root** in Cursor.
3. Press **Ctrl+Shift+B**.
4. Choose **COVID: Start dashboard (no Telegram)** if Cursor asks.
5. Wait for the FastAPI, Laravel, queue, scheduler, and Expo terminal tabs.
6. Scan the QR code from the Expo tab with Expo Go.
7. Open `http://127.0.0.1:8080/admin` for the admin dashboard.

Use **Tasks: Run Task → COVID: Check services** to check the project. Use
**COVID: Stop everything** before switching branches or restarting all services.

Telegram is optional. To run it too, set `TELEGRAM_ENABLED=true`, clear the
Laravel configuration, and run **COVID: Start everything**. This starts ngrok and
registers the Telegram webhook.

See [the one-click launcher guide](docs/cursor-one-click.md) for troubleshooting.

## Local addresses

| Service | Default address |
| --- | --- |
| Laravel API | `http://127.0.0.1:8080/api` |
| Admin dashboard | `http://127.0.0.1:8080/admin` |
| FastAPI health check | `http://127.0.0.1:8000/api/health` |
| Expo / Metro | Displayed in the Expo terminal, usually port `8081` |
| PostgreSQL | `127.0.0.1:5432` |

## Important environment settings

Never commit a real `.env` file, password, API key, bot token, SMTP password, or
webhook secret.

| File | Setting | Meaning |
| --- | --- | --- |
| `/.env` | `LLM_PROVIDER` | Selects the AI provider |
| `/.env` | Provider API key | Lets FastAPI call the selected AI provider |
| `/.env` | `CHROMA_DB_PATH` | Location of the local vector database |
| Root and Laravel `.env` | `RAG_INGEST_TOKEN` | Private shared key for article indexing |
| `backend/.env` | `DB_*` | PostgreSQL connection details |
| `backend/.env` | `RAG_SERVICE_URL` | Address of FastAPI |
| `backend/.env` | `MAIL_*` | Email delivery settings |
| `backend/.env` | `TELEGRAM_ENABLED` | Turns the optional Telegram integration on or off |
| `frontend/.env` | `EXPO_PUBLIC_API_URL` | Address of the Laravel API |
| `frontend/.env` | `EXPO_PUBLIC_SUPPORT_EMAIL` | Support email shown to readers |

## Main API areas

- `/api/auth/*` — register, sign in, profile, and sign out
- `/api/articles` and `/api/categories` — reader news data
- `/api/notifications` — a reader's article notifications
- `/api/chat/*` — AI questions and conversation management
- `/api/admin/news/*` — protected news administration
- `/api/telegram/webhook` — optional Telegram callbacks

Most routes require a valid Sanctum bearer token. Admin routes also require the
administrator role. The Python FastAPI service is internal and should not be
used as the public user API.

## Tests

Run Python tests from the repository root:

```powershell
pytest tests/test_api.py
```

Run Laravel tests from `backend`:

```powershell
php artisan test
node --test tests/Browser/dashboard-ui.test.cjs
```

Run frontend checks from `frontend`:

```powershell
npm run typecheck
npm run lint
npm test
```

## Required work checklist

This table separates finished work from the next jobs. A checked box means the
feature exists in the current `feature/backend` branch.

| Status | Required work | Simple meaning |
| --- | --- | --- |
| [ ] Next | Create article-content summaries for the admin and reader app | Make a short, easy version of every long article, save it, and show it in both places |
| [x] Done | Give every Explore category its own image | Each category now has different artwork, so readers can recognize it quickly |
| [x] Done | Notify readers when an article is published or added to AI search | Publishing creates an in-app alert; successful RAG indexing updates that article's alert |
| [ ] Next | Add Terms of Service and Privacy Policy to account creation | Show both documents and require the user to agree before creating an account |
| [ ] Next | Change “Admin contact” wording to “Support contact” | Reader-facing help text should say Support and use `EXPO_PUBLIC_SUPPORT_EMAIL` |

The notification feature above is an **in-app notification inbox**. Production
phone push notifications and email news alerts can be added later if required.

## Documentation

- [Database and implementation phases](docs/database-plan.md)
- [Admin dashboard setup and testing](docs/admin-dashboard.md)
- [Cursor one-click launcher](docs/cursor-one-click.md)
- [RAG CSV setup](docs/RAG_CSV_SETUP.md)
- [Historical news rules](docs/historical-news.md)
- [User management plan](docs/user-management-plan.md)

## Security and production notes

- Keep all secrets in untracked `.env` files.
- Rotate any secret that was exposed in a screenshot, message, or Git history.
- Use HTTPS and secure cookies in production.
- Use a supported PHP and Laravel version before public production hosting.
- Run the queue worker and scheduler with a proper process manager in production.
- Restrict admin access and use a strong, unique password.
- Back up PostgreSQL and ChromaDB regularly.
- Review source permissions before storing or republishing full article content.

No repository-wide license file is currently included. Add a license before
allowing public reuse or redistribution.

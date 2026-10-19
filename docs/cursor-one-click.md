# One-click local development in Cursor (Windows)

The launcher checks required commands and local environment files, confirms PostgreSQL is reachable, prevents duplicate port use, and starts each long-running service in a named PowerShell window. It does not display or save secret values.

Command lookup accepts normal executables and Windows command shims such as the `php.bat` provided by Laravel Herd.

## Cursor actions

Open the repository root folder in Cursor. Do not open only `frontend` or `backend`.

- Press `Ctrl+Shift+B` and choose **COVID: Start everything** the first time. Because it is the default build task, later presses start it directly.
- Or open the Command Palette with `Ctrl+Shift+P`, choose **Tasks: Run Task**, then choose a `COVID:` task.
- **COVID: Start without Telegram tunnel** starts the application without ngrok or webhook registration.
- **COVID: Check services** checks PostgreSQL, FastAPI, Laravel, Expo, ngrok, and recorded launcher processes.
- **COVID: Stop everything** closes every process window created by the launcher, including its child process.

You can also double-click `start-dev.bat`, `check-dev.bat`, or `stop-dev.bat` in File Explorer.

## What Start everything does

1. Checks PHP, Node/npx, ngrok, `.venv`, and the three `.env` files.
2. Confirms the root and Laravel `RAG_INGEST_TOKEN` values match without printing them.
3. Confirms PostgreSQL is reachable and development ports are free.
4. Starts FastAPI and Laravel, then waits for both health endpoints.
5. Starts the database news queue and Laravel scheduler.
6. Starts ngrok, reads its current HTTPS URL, and registers the Telegram webhook automatically.
7. Starts Expo/Metro.

For the Telegram version, `APP_DEBUG=false` is required in `backend/.env`. Run `php artisan config:clear` once after changing that setting. ngrok must already be authenticated on the laptop.

If startup fails, the launcher closes every process it started and prints the exact failed check. Existing PostgreSQL and application data are not changed. Dependency installation, migrations, seeders, secret generation, and news-source configuration are intentionally not repeated at every startup.

To force a clean Expo cache manually, run:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-dev.ps1 -ClearExpo
```

The health checker treats ngrok as optional so **Start without Telegram tunnel** can still pass the application checks.

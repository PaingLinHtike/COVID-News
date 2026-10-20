# One-click local development in Cursor (Windows)

The launcher checks required commands and local environment files, confirms PostgreSQL is reachable, prevents duplicate port use, and starts each long-running service in its own Cursor integrated-terminal tab. It does not split the terminal, display secret values, or save secret values.

Command lookup accepts normal executables and Windows command shims such as the `php.bat` provided by Laravel Herd.

## Cursor actions

Open the repository root folder in Cursor. Do not open only `frontend` or `backend`.

- Press `Ctrl+Shift+B` to run **COVID: Start dashboard (no Telegram)**. It starts the core services in separate tabs and opens `/admin` in your browser. It does not start ngrok or require Telegram credentials.
- Set `TELEGRAM_ENABLED=false` in `backend/.env` and run `php artisan config:clear` from `backend` for dashboard-only operation. Finish the migration and admin grant in [the admin setup guide](admin-dashboard.md) first.
- Or open the Command Palette with `Ctrl+Shift+P`, choose **Tasks: Run Task**, then choose a `COVID:` task.
- **COVID: Start without Telegram tunnel** starts the application without ngrok or webhook registration.
- **COVID: Start everything** is still available when you want the dashboard AND Telegram. Set `TELEGRAM_ENABLED=true` first and clear config; ngrok is required only for this choice.
- **COVID: Open admin dashboard** opens the dashboard separately when Laravel is already running.
- **COVID: Check services** checks PostgreSQL, FastAPI, Laravel, Expo, ngrok, and recorded launcher processes.
- **COVID: Stop everything** stops every service process created in the Cursor terminal tabs, including child processes.

For Cursor terminal tabs, use the Cursor tasks above. The older `start-dev.bat` standalone launcher remains available, but it opens separate PowerShell windows.
The standalone launcher now defaults to no Telegram too. Add `-WithTelegram` when calling `scripts/start-dev.ps1` to include the bot services.

## What Start everything does

1. Checks PHP, Node/npx, ngrok, `.venv`, Python RAG packages, and the three `.env` files. Missing Python packages are installed from `requirements.txt` into `.venv`.
2. Confirms the root and Laravel `RAG_INGEST_TOKEN` values match without printing them.
3. Confirms PostgreSQL is reachable and development ports are free.
4. Opens separate Cursor terminal tabs for FastAPI, Laravel, the news queue, the scheduler, and Expo/Metro.
5. Runs Expo with `--clear`, so the Expo tab displays a fresh QR code for Expo Go.
6. Opens an ngrok tab, reads its current HTTPS URL, and registers the Telegram webhook automatically in another tab.

For the Telegram version, `APP_DEBUG=false` is required in `backend/.env`. Run `php artisan config:clear` once after changing that setting. ngrok must already be authenticated on the laptop.

If an environment check fails, no service tabs are started and the exact failed check is printed. Existing PostgreSQL and application data are not changed. Dependency installation, migrations, seeders, secret generation, and news-source configuration are intentionally not repeated at every startup.

The Cursor launcher clears the Expo cache by default. The older standalone PowerShell launcher can still be run manually with:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-dev.ps1 -ClearExpo
```

The health checker treats ngrok as optional so **Start without Telegram tunnel** can still pass the application checks.

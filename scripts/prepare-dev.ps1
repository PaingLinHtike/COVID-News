param(
    [switch]$SkipTelegram
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'dev-common.ps1')

$root = Get-ProjectRoot
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
$python = Join-Path $root '.venv\Scripts\python.exe'
$stateDirectory = Join-Path $root '.dev-processes'

try {
    Write-Host 'Checking the COVID-19 News development environment...' -ForegroundColor Cyan

    if (Test-Path -LiteralPath $stateDirectory -PathType Container) {
        $running = @()
        foreach ($stateFile in Get-ChildItem -LiteralPath $stateDirectory -Filter '*.json' -File) {
            try {
                $entry = Get-Content -LiteralPath $stateFile.FullName -Raw | ConvertFrom-Json
                if (Get-Process -Id ([int]$entry.pid) -ErrorAction SilentlyContinue) {
                    $running += $entry
                } else {
                    Remove-Item -LiteralPath $stateFile.FullName -Force
                }
            } catch {
                Remove-Item -LiteralPath $stateFile.FullName -Force
            }
        }
        if ($running.Count -gt 0) {
            throw 'Development services are already running. Use the Cursor task "COVID: Stop everything" first.'
        }
    }

    Assert-Command 'php' 'Add PHP to PATH and reopen Cursor.'
    Assert-Command 'npx' 'Install Node.js and reopen Cursor.'
    if (-not $SkipTelegram) {
        Assert-Command 'ngrok' 'Install ngrok, add it to PATH, and reopen Cursor; or use the start-without-Telegram task.'
    }
    if (-not (Test-Path -LiteralPath $python -PathType Leaf)) {
        throw "Python virtual environment was not found at $python."
    }

    $pythonImports = "import importlib.util, sys; modules=['fastapi','langchain_core','langchain_community','langchain_text_splitters','langchain_chroma','sentence_transformers','chromadb']; missing=[name for name in modules if importlib.util.find_spec(name) is None]; print('Missing Python modules: ' + ', '.join(missing)) if missing else None; sys.exit(1 if missing else 0)"
    & $python -c $pythonImports
    if ($LASTEXITCODE -ne 0) {
        Write-Host 'Python RAG packages are missing. Installing requirements into .venv...' -ForegroundColor Yellow
        & $python -m pip install -r (Join-Path $root 'requirements.txt')
        if ($LASTEXITCODE -ne 0) {
            throw 'Python dependency installation failed. Check the installation output above.'
        }
        & $python -c $pythonImports
        if ($LASTEXITCODE -ne 0) {
            throw 'Python dependencies were installed, but the RAG modules still cannot be imported.'
        }
        Write-Host '[OK] Python RAG packages installed.' -ForegroundColor Green
    }

    $rootEnvironment = Read-DotEnv (Join-Path $root '.env')
    $backendEnvironment = Read-DotEnv (Join-Path $backend '.env')
    $frontendEnvironment = Read-DotEnv (Join-Path $frontend '.env')

    Assert-EnvironmentValue $rootEnvironment 'RAG_INGEST_TOKEN' 'the root .env'
    foreach ($key in @('APP_KEY', 'DB_HOST', 'DB_PORT', 'DB_DATABASE', 'DB_USERNAME', 'RAG_INGEST_TOKEN')) {
        Assert-EnvironmentValue $backendEnvironment $key 'backend/.env'
    }
    Assert-EnvironmentValue $frontendEnvironment 'EXPO_PUBLIC_API_URL' 'frontend/.env'
    if ($rootEnvironment['RAG_INGEST_TOKEN'] -cne $backendEnvironment['RAG_INGEST_TOKEN']) {
        throw 'RAG_INGEST_TOKEN must be identical in the root .env and backend/.env.'
    }

    if (-not $SkipTelegram) {
        if ([string]$backendEnvironment['TELEGRAM_ENABLED'] -ine 'true') {
            throw 'Set TELEGRAM_ENABLED=true in backend/.env and run php artisan config:clear before starting Telegram; or use COVID: Start dashboard (no Telegram).'
        }
        foreach ($key in @('TELEGRAM_BOT_TOKEN', 'TELEGRAM_ADMIN_IDS', 'TELEGRAM_ADMIN_CHAT_ID', 'TELEGRAM_WEBHOOK_SECRET')) {
            Assert-EnvironmentValue $backendEnvironment $key 'backend/.env'
        }
        if ([string]$backendEnvironment['APP_DEBUG'] -ine 'false') {
            throw 'Set APP_DEBUG=false in backend/.env before exposing Laravel through ngrok, then run php artisan config:clear from the backend folder.'
        }
    }

    $databaseHost = [string]$backendEnvironment['DB_HOST']
    $databasePort = [int]$backendEnvironment['DB_PORT']
    if (-not (Test-TcpPort $databaseHost $databasePort)) {
        throw "PostgreSQL is not reachable at ${databaseHost}:$databasePort. Start its Windows service first."
    }
    Write-Host "[OK] PostgreSQL is reachable at ${databaseHost}:$databasePort" -ForegroundColor Green

    foreach ($port in @(8000, 8080, 8081)) {
        if (Test-TcpPort '127.0.0.1' $port) {
            throw "Port $port is already in use. Stop the old project process and try again."
        }
    }
    if (-not $SkipTelegram -and (Test-TcpPort '127.0.0.1' 4040)) {
        throw 'ngrok API port 4040 is already in use. Stop the old ngrok process and try again.'
    }

    Write-Host '[OK] Environment checks passed. Cursor will now open the service tabs.' -ForegroundColor Green
} catch {
    Write-Host "Startup failed: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

param(
    [switch]$SkipTelegram,
    [switch]$WithTelegram,
    [switch]$ClearExpo
)

$SkipTelegram = $SkipTelegram -or -not $WithTelegram
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'dev-common.ps1')

$root = Get-ProjectRoot
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
$statePath = Join-Path $root '.dev-processes.json'
$python = Join-Path $root '.venv\Scripts\python.exe'
$started = [System.Collections.Generic.List[object]]::new()

try {
    Write-Host 'Checking the COVID-19 News development environment...' -ForegroundColor Cyan

    if (Test-Path -LiteralPath $statePath) {
        $existing = @(Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json)
        $running = @($existing | Where-Object { Get-Process -Id $_.pid -ErrorAction SilentlyContinue })
        if ($running.Count -gt 0) {
            throw 'The project launcher already has running processes. Use the Cursor task "COVID: Stop everything" first.'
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
            throw 'Set TELEGRAM_ENABLED=true in backend/.env and clear Laravel config before starting Telegram.'
        }
        foreach ($key in @('TELEGRAM_BOT_TOKEN', 'TELEGRAM_ADMIN_IDS', 'TELEGRAM_ADMIN_CHAT_ID', 'TELEGRAM_WEBHOOK_SECRET')) {
            Assert-EnvironmentValue $backendEnvironment $key 'backend/.env'
        }
        if ([string]$backendEnvironment['APP_DEBUG'] -ine 'false') {
            throw 'Set APP_DEBUG=false in backend/.env before exposing Laravel through ngrok, then run php artisan config:clear.'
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

    $started.Add([pscustomobject]@{ name = 'FastAPI'; pid = (Start-DevWindow 'COVID FastAPI' $root "& '$python' -m uvicorn src.api.main:app --host=127.0.0.1 --port=8000").Id })
    $laravelCommand = "`$env:PHP_CLI_SERVER_WORKERS = ''; php -d 'display_errors=0' -d 'display_startup_errors=0' -d 'log_errors=1' -S 0.0.0.0:8080 -t public server.php"
    $started.Add([pscustomobject]@{ name = 'Laravel'; pid = (Start-DevWindow 'COVID Laravel' $backend $laravelCommand).Id })

    Wait-HttpEndpoint 'FastAPI' 'http://127.0.0.1:8000/api/health'
    Wait-HttpEndpoint 'Laravel' 'http://127.0.0.1:8080/api/health'

    $started.Add([pscustomobject]@{ name = 'News queue'; pid = (Start-DevWindow 'COVID News Queue' $backend "php artisan queue:work database --queue=news --sleep=2 --tries=4 --timeout=180").Id })
    $started.Add([pscustomobject]@{ name = 'Scheduler'; pid = (Start-DevWindow 'COVID Scheduler' $backend 'php artisan schedule:work').Id })

    if (-not $SkipTelegram) {
        $started.Add([pscustomobject]@{ name = 'ngrok'; pid = (Start-DevWindow 'COVID ngrok' $root 'ngrok http 8080').Id })
        $publicUrl = $null
        for ($attempt = 1; $attempt -le 20; $attempt++) {
            try {
                $tunnels = Invoke-RestMethod -Uri 'http://127.0.0.1:4040/api/tunnels' -TimeoutSec 2
                $publicUrl = @($tunnels.tunnels | Where-Object { $_.public_url -like 'https://*' } | Select-Object -First 1).public_url
                if ($publicUrl) { break }
            } catch { }
            Start-Sleep -Seconds 1
        }
        if (-not $publicUrl) { throw 'ngrok did not provide an HTTPS tunnel. Check the ngrok terminal and account configuration.' }

        Push-Location $backend
        try {
            & php artisan telegram:webhook "$publicUrl/api/telegram/webhook"
            if ($LASTEXITCODE -ne 0) { throw 'Telegram webhook registration failed.' }
        } finally {
            Pop-Location
        }
        Write-Host "[OK] Telegram webhook registered through $publicUrl" -ForegroundColor Green
    }

    $expoCommand = if ($ClearExpo) { 'npx.cmd expo start --clear' } else { 'npx.cmd expo start' }
    $started.Add([pscustomobject]@{ name = 'Expo'; pid = (Start-DevWindow 'COVID Expo' $frontend $expoCommand).Id })

    $started | ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding UTF8
    Write-Host ''
    Write-Host 'All requested services started.' -ForegroundColor Green
    Write-Host 'Admin dashboard: http://127.0.0.1:8080/admin'
    Write-Host 'Keep the opened service windows running. Use "COVID: Check services" or "COVID: Stop everything" from Cursor tasks.'
} catch {
    Write-Host "Startup failed: $($_.Exception.Message)" -ForegroundColor Red
    foreach ($entry in $started) { Stop-ProcessTree ([int]$entry.pid) }
    if (Test-Path -LiteralPath $statePath) { Remove-Item -LiteralPath $statePath -Force }
    exit 1
}

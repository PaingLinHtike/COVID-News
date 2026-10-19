param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('FastAPI', 'Laravel', 'NewsQueue', 'Scheduler', 'Ngrok', 'Expo')]
    [string]$Service,
    [switch]$ClearExpo
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'dev-common.ps1')

$root = Get-ProjectRoot
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'
$python = Join-Path $root '.venv\Scripts\python.exe'
$stateDirectory = Join-Path $root '.dev-processes'
$statePath = Join-Path $stateDirectory "$Service.json"

New-Item -ItemType Directory -Path $stateDirectory -Force | Out-Null
[pscustomobject]@{ name = $Service; pid = $PID } |
    ConvertTo-Json |
    Set-Content -LiteralPath $statePath -Encoding UTF8

try {
    Write-Host "[READY] $Service terminal started." -ForegroundColor Green

    switch ($Service) {
        'FastAPI' {
            Set-Location -LiteralPath $root
            & $python -m uvicorn src.api.main:app --host=127.0.0.1 --port=8000
        }
        'Laravel' {
            Set-Location -LiteralPath $backend
            $env:PHP_CLI_SERVER_WORKERS = ''
            & php -d 'display_errors=0' -d 'display_startup_errors=0' -d 'log_errors=1' -S 0.0.0.0:8080 -t public server.php
        }
        'NewsQueue' {
            Set-Location -LiteralPath $backend
            & php artisan queue:work database --queue=news --sleep=2 --tries=4 --timeout=180
        }
        'Scheduler' {
            Set-Location -LiteralPath $backend
            & php artisan schedule:work
        }
        'Ngrok' {
            Set-Location -LiteralPath $root
            & ngrok http 8080
        }
        'Expo' {
            Set-Location -LiteralPath $frontend
            if ($ClearExpo) {
                & npx expo start --clear
            } else {
                & npx expo start
            }
        }
    }

    exit $LASTEXITCODE
} finally {
    if (Test-Path -LiteralPath $statePath) {
        try {
            $entry = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
            if ([int]$entry.pid -eq $PID) {
                Remove-Item -LiteralPath $statePath -Force
            }
        } catch { }
    }
}

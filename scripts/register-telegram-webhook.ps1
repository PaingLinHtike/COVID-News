$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'dev-common.ps1')

$root = Get-ProjectRoot
$backend = Join-Path $root 'backend'

try {
    Write-Host 'Waiting for Laravel and ngrok...' -ForegroundColor Cyan
    Wait-HttpEndpoint 'Laravel' 'http://127.0.0.1:8080/api/health' 60

    $publicUrl = $null
    for ($attempt = 1; $attempt -le 60; $attempt++) {
        try {
            $tunnels = Invoke-RestMethod -Uri 'http://127.0.0.1:4040/api/tunnels' -TimeoutSec 2
            $publicUrl = @($tunnels.tunnels | Where-Object { $_.public_url -like 'https://*' } | Select-Object -First 1).public_url
            if ($publicUrl) { break }
        } catch { }
        Start-Sleep -Seconds 1
    }
    if (-not $publicUrl) {
        throw 'ngrok did not provide an HTTPS tunnel. Check the COVID: ngrok terminal tab.'
    }

    Set-Location -LiteralPath $backend
    & php artisan telegram:webhook "$publicUrl/api/telegram/webhook"
    if ($LASTEXITCODE -ne 0) {
        throw 'Telegram webhook registration failed.'
    }

    Write-Host "[OK] Telegram webhook registered through $publicUrl" -ForegroundColor Green
} catch {
    Write-Host "Webhook setup failed: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'dev-common.ps1')

try {
    Wait-HttpEndpoint 'Admin dashboard' 'http://127.0.0.1:8080/admin/login' 60
    Start-Process 'http://127.0.0.1:8080/admin'
    Write-Host '[OK] Admin dashboard opened. Sign in with your administrator account.' -ForegroundColor Green
} catch {
    Write-Host "Could not open dashboard: $($_.Exception.Message). Check the Laravel terminal and run the dashboard migration." -ForegroundColor Red
    exit 1
}

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'dev-common.ps1')

$root = Get-ProjectRoot
$statePath = Join-Path $root '.dev-processes.json'
if (-not (Test-Path -LiteralPath $statePath -PathType Leaf)) {
    Write-Host 'No launcher state was found. The project may already be stopped or its terminals were started manually.' -ForegroundColor Yellow
    exit 0
}

$entries = @(Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json)
foreach ($entry in $entries) {
    Write-Host "Stopping $($entry.name)..."
    Stop-ProcessTree ([int]$entry.pid)
}
Remove-Item -LiteralPath $statePath -Force
Write-Host 'All processes started by the launcher were stopped.' -ForegroundColor Green

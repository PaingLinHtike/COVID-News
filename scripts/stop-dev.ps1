$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'dev-common.ps1')

$root = Get-ProjectRoot
$statePath = Join-Path $root '.dev-processes.json'
$stateDirectory = Join-Path $root '.dev-processes'
$entries = @()

if (Test-Path -LiteralPath $stateDirectory -PathType Container) {
    foreach ($stateFile in Get-ChildItem -LiteralPath $stateDirectory -Filter '*.json' -File) {
        try {
            $entries += Get-Content -LiteralPath $stateFile.FullName -Raw | ConvertFrom-Json
        } catch { }
    }
}
if (Test-Path -LiteralPath $statePath -PathType Leaf) {
    $entries += @(Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json)
}

if ($entries.Count -eq 0) {
    Write-Host 'No launcher state was found. The project may already be stopped or its terminals were started manually.' -ForegroundColor Yellow
    exit 0
}

foreach ($entry in $entries) {
    Write-Host "Stopping $($entry.name)..."
    Stop-ProcessTree ([int]$entry.pid)
}
if (Test-Path -LiteralPath $statePath) { Remove-Item -LiteralPath $statePath -Force }
if (Test-Path -LiteralPath $stateDirectory) { Remove-Item -LiteralPath $stateDirectory -Recurse -Force }
Write-Host 'All processes started by the launcher were stopped.' -ForegroundColor Green

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'dev-common.ps1')

$root = Get-ProjectRoot
$backendEnvironment = Read-DotEnv (Join-Path $root 'backend\.env')
$checks = [System.Collections.Generic.List[object]]::new()

$databaseHost = if ($backendEnvironment.ContainsKey('DB_HOST')) { [string]$backendEnvironment['DB_HOST'] } else { '127.0.0.1' }
$databasePort = if ($backendEnvironment.ContainsKey('DB_PORT') -and $backendEnvironment['DB_PORT']) { [int]$backendEnvironment['DB_PORT'] } else { 5432 }
$checks.Add([pscustomobject]@{ Service = 'PostgreSQL'; Ready = Test-TcpPort $databaseHost $databasePort; Address = "${databaseHost}:$databasePort" })
$checks.Add([pscustomobject]@{ Service = 'FastAPI'; Ready = Test-HttpEndpoint 'http://127.0.0.1:8000/api/health'; Address = 'http://127.0.0.1:8000/api/health' })
$checks.Add([pscustomobject]@{ Service = 'Laravel'; Ready = Test-HttpEndpoint 'http://127.0.0.1:8080/api/health'; Address = 'http://127.0.0.1:8080/api/health' })
$checks.Add([pscustomobject]@{ Service = 'Admin dashboard'; Ready = Test-HttpEndpoint 'http://127.0.0.1:8080/admin/login'; Address = 'http://127.0.0.1:8080/admin' })
$checks.Add([pscustomobject]@{ Service = 'Expo/Metro'; Ready = Test-TcpPort '127.0.0.1' 8081; Address = '127.0.0.1:8081' })
$checks.Add([pscustomobject]@{ Service = 'ngrok'; Ready = Test-HttpEndpoint 'http://127.0.0.1:4040/api/tunnels'; Address = 'http://127.0.0.1:4040' })

$checks | Format-Table -AutoSize

$statePath = Join-Path $root '.dev-processes.json'
$stateDirectory = Join-Path $root '.dev-processes'
if (Test-Path -LiteralPath $stateDirectory -PathType Container) {
    Write-Host 'Cursor terminal services:' -ForegroundColor Cyan
    foreach ($stateFile in Get-ChildItem -LiteralPath $stateDirectory -Filter '*.json' -File) {
        try {
            $entry = Get-Content -LiteralPath $stateFile.FullName -Raw | ConvertFrom-Json
            $running = [bool](Get-Process -Id $entry.pid -ErrorAction SilentlyContinue)
            $color = if ($running) { 'Green' } else { 'Red' }
            Write-Host ("[{0}] {1} (PID {2})" -f $(if ($running) { 'RUNNING' } else { 'STOPPED' }), $entry.name, $entry.pid) -ForegroundColor $color
        } catch { }
    }
}
if (Test-Path -LiteralPath $statePath) {
    Write-Host 'Launcher processes:' -ForegroundColor Cyan
    foreach ($entry in @(Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json)) {
        $running = [bool](Get-Process -Id $entry.pid -ErrorAction SilentlyContinue)
        $color = if ($running) { 'Green' } else { 'Red' }
        Write-Host ("[{0}] {1} (PID {2})" -f $(if ($running) { 'RUNNING' } else { 'STOPPED' }), $entry.name, $entry.pid) -ForegroundColor $color
    }
}

if (@($checks | Where-Object { $_.Service -ne 'ngrok' -and -not $_.Ready }).Count -gt 0) { exit 1 }

[CmdletBinding()]
param([switch]$Production)
$ErrorActionPreference = 'Stop'
$env:NEXT_TELEMETRY_DISABLED = '1'
$projectRoot = Split-Path -Parent $PSScriptRoot
$pythonExe = Join-Path $projectRoot '.venv\Scripts\python.exe'
$backendProcess = $null
$frontendProcess = $null

function Require-Tool([string]$name) {
    if (-not (Get-Command $name -ErrorAction SilentlyContinue)) {
        throw "Missing $name. See README.md for first-time setup."
    }
}

try {
    Require-Tool 'node.exe'
    Require-Tool 'pnpm.cmd'
    if (-not (Test-Path -LiteralPath $pythonExe)) { throw 'Python environment missing. Run: python -m venv .venv' }
    & $pythonExe -c 'import fastapi, uvicorn'
    if ($LASTEXITCODE -ne 0) { throw 'Install backend dependencies: .\.venv\Scripts\python.exe -m pip install -r backend\requirements.lock' }
    if (-not (Test-Path -LiteralPath (Join-Path $projectRoot 'node_modules\next'))) { throw 'Frontend dependencies missing. Run: pnpm.cmd install --frozen-lockfile' }
    if ($Production -and -not (Test-Path -LiteralPath (Join-Path $projectRoot '.next\BUILD_ID'))) { throw 'Production build missing. Run: pnpm.cmd build' }
    foreach ($port in @(8000, 3000)) {
        $probe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
        try { $probe.Start() } catch { throw "Port $port is already in use. Stop the existing service before launching." }
        finally { $probe.Stop() }
    }

    $logDir = Join-Path $projectRoot '.jev-forge\logs'
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
    # Child stdout/stderr go to files; helpers do not open extra console windows.
    $backendProcess = Start-Process -FilePath $pythonExe -ArgumentList @('-m', 'uvicorn', 'forge.main:app', '--app-dir', 'backend', '--host', '127.0.0.1', '--port', '8000', '--no-access-log') -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logDir 'backend.out.log') -RedirectStandardError (Join-Path $logDir 'backend.err.log')
    $ready = $false
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        if ($backendProcess.HasExited) { throw "Backend exited. $(Get-Content -LiteralPath (Join-Path $logDir 'backend.err.log') -Tail 12 | Out-String)" }
        try {
            $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/health' -TimeoutSec 1
            if ($health.status -eq 'ok') { $ready = $true; break }
        } catch { Start-Sleep -Milliseconds 250 }
    }
    if (-not $ready) { throw "Backend did not become ready. Check $logDir" }

    $nodeExe = (Get-Command node.exe).Source
    $nextBin = Join-Path $projectRoot 'node_modules\next\dist\bin\next'
    $nextMode = if ($Production) { 'start' } else { 'dev' }
    # Quote the known Next entrypoint because the project root can contain spaces.
    $frontendProcess = Start-Process -FilePath $nodeExe -ArgumentList @("`"$nextBin`"", $nextMode, '--hostname', '127.0.0.1', '--port', '3000') -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logDir 'frontend.out.log') -RedirectStandardError (Join-Path $logDir 'frontend.err.log')
    $ready = $false
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        if ($frontendProcess.HasExited) { throw "Frontend exited. $(Get-Content -LiteralPath (Join-Path $logDir 'frontend.err.log') -Tail 12 | Out-String)" }
        try {
            $response = Invoke-WebRequest -Uri 'http://127.0.0.1:3000' -UseBasicParsing -TimeoutSec 2
            if ($response.StatusCode -eq 200) { $ready = $true; break }
        } catch { Start-Sleep -Milliseconds 250 }
    }
    if (-not $ready) { throw "Frontend did not become ready. Check $logDir" }
    Write-Host ''
    Write-Host 'Jev Forge is ready: http://127.0.0.1:3000' -ForegroundColor Green
    Write-Host 'Backend / API docs: http://127.0.0.1:8000/docs'
    Write-Host "Service logs: $logDir"
    Write-Host 'Press Ctrl+C to stop both services. Leave this terminal open.'
    while (-not $backendProcess.HasExited -and -not $frontendProcess.HasExited) { Start-Sleep -Seconds 1 }
    throw "A service stopped unexpectedly. Check $logDir"
} finally {
    # Kill only the child process trees started by this invocation.
    foreach ($child in @($frontendProcess, $backendProcess)) {
        if ($null -ne $child -and -not $child.HasExited) {
            & taskkill.exe /PID $child.Id /T /F 2>$null | Out-Null
        }
    }
    Write-Host 'Jev Forge services stopped.'
}

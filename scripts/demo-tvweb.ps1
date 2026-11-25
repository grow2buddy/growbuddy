# Local demo: tv data server + vite dev:tvweb
# Usage: npm run demo:tvweb
# Browser -> http://localhost:5181/?token=demo#/today

$ErrorActionPreference = 'Stop'

# clean up any leftover listeners
Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
  Where-Object { $_.LocalPort -in 18880, 5181 } |
  ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }

$root = Split-Path -Parent $PSScriptRoot

Write-Host '[demo] starting GrowBuddy TV local demo...' -ForegroundColor Cyan

# 1. data server (port 18880)
$demoProc = Start-Process -FilePath 'node' -ArgumentList 'scripts/tv-demo.mjs' -WorkingDirectory $root -PassThru -NoNewWindow

# 2. vite dev:tvweb (port 5181, proxies to demo data)
$env:GROWDBUDDY_TV_API = 'http://127.0.0.1:18880'
$viteProc = Start-Process -FilePath 'npx.cmd' -ArgumentList 'vite', '--config', 'vite.tv.config.ts' -WorkingDirectory $root -PassThru -NoNewWindow

Write-Host "  demo data server PID=$($demoProc.Id)  -> http://127.0.0.1:18880" -ForegroundColor Gray
Write-Host "  vite dev       PID=$($viteProc.Id)   -> http://127.0.0.1:5181" -ForegroundColor Gray
Write-Host "  Ctrl+C to stop both processes." -ForegroundColor DarkGray

Start-Sleep -Seconds 6

try {
  $r = Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:18880/tv-link/ping' -TimeoutSec 2
  Write-Host "  [ok] demo data server: HTTP $($r.StatusCode)" -ForegroundColor Green
} catch {
  Write-Host "  [fail] demo data server: $($_.Exception.Message)" -ForegroundColor Red
}

try {
  $r = Invoke-WebRequest -UseBasicParsing 'http://127.0.0.1:5181/' -TimeoutSec 2
  Write-Host "  [ok] vite dev: HTTP $($r.StatusCode)" -ForegroundColor Green
} catch {
  Write-Host "  [fail] vite dev: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host ''
Write-Host '  -> Open in browser: http://localhost:5181/?token=demo#/today' -ForegroundColor Cyan

try {
  while ($true) {
    Start-Sleep -Seconds 1
    if ($demoProc.HasExited -and $viteProc.HasExited) { break }
  }
} finally {
  Stop-Process -Id $demoProc.Id -Force -ErrorAction SilentlyContinue
  Stop-Process -Id $viteProc.Id -Force -ErrorAction SilentlyContinue
}

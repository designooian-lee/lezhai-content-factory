$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = 4326
$url = "http://127.0.0.1:$port/"

Set-Location $root

Write-Host ""
Write-Host "Starting Lezhai Content Factory..." -ForegroundColor Cyan
Write-Host ("Folder: {0}" -f $root)
Write-Host ("URL: {0}" -f $url)
Write-Host ""

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Node.js was not found. Please install Node.js first." -ForegroundColor Red
  Read-Host "Press Enter to exit"
  exit 1
}

if (-not (Test-Path ".env.local")) {
  Copy-Item ".env.example" ".env.local"
  Write-Host ".env.local was created. Please fill BIGMODEL_API_KEY and run again." -ForegroundColor Yellow
  notepad ".env.local"
  Read-Host "Press Enter to exit"
  exit 1
}

$envFile = Get-Content ".env.local" -Raw
if ($envFile -like "*your_bigmodel_api_key_here*") {
  Write-Host ".env.local does not have a valid BIGMODEL_API_KEY yet." -ForegroundColor Yellow
  notepad ".env.local"
  Read-Host "Fill it, then press Enter to continue"
}

$existing = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($existing) {
  Write-Host ("Port {0} already has a running service. Opening the page." -f $port) -ForegroundColor Yellow
  Start-Process -FilePath $url
  Read-Host "Press Enter to exit"
  exit 0
}

Write-Host "Server is starting. Closing this window will stop the service." -ForegroundColor Green
Start-Process -FilePath $url
node server.js

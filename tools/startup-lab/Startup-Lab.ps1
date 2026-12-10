# Opens Lens Startup Lab in its own window (docs/plans/startup-lab.md).
#
#   powershell -ExecutionPolicy Bypass -File tools\startup-lab\Startup-Lab.ps1 [-Port 1431]
#
# Safe next to a running Lens or Lens Live: it never starts or stops lens-ui.exe, never reads or
# writes %APPDATA%\LensUI, uses its own port (not Lens's 1420/1421) and its own Edge profile in
# %LOCALAPPDATA%\LensStartupLab. Close the Lab window, then this console, to stop it.
param([int]$Port = 1431)
$ErrorActionPreference = "Stop"
$repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $repo
if (-not (Test-Path (Join-Path $repo "node_modules\vite"))) {
  Write-Host "First run here: installing the page tools (bun install)..."
  bun install
  if ($LASTEXITCODE) { throw "bun install failed" }
}
$busy = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($busy) { Write-Host "Port $Port is taken. Run again with -Port 1432." -ForegroundColor Yellow; exit 3 }

$env:LENS_LAB_PORT = "$Port"
$vite = Start-Process -PassThru -NoNewWindow -FilePath "bun" -ArgumentList "node_modules/vite/bin/vite.js", "--config", "tools/startup-lab/vite.config.mjs"
$url = "http://127.0.0.1:$Port/tools/startup-lab/"
for ($i = 0; $i -lt 60; $i++) {
  try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 $url | Out-Null; break } catch { Start-Sleep -Milliseconds 500 }
}
$profileDir = Join-Path $env:LOCALAPPDATA "LensStartupLab\edge"
New-Item -ItemType Directory -Force -Path $profileDir | Out-Null
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($edge) {
  Start-Process -FilePath $edge -ArgumentList "--app=$url", "--user-data-dir=`"$profileDir`"", "--window-size=1600,940", "--no-first-run"
} else {
  Start-Process $url
}
Write-Host ""
Write-Host "Lens Startup Lab: $url" -ForegroundColor Cyan
Write-Host "Edit files in $repo\src and the Lab updates at once. Ctrl+C here stops it."
Wait-Process -Id $vite.Id

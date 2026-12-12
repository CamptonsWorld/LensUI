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
# An earlier Startup Lab still on the port is stopped, so this one starts fresh (and rebuilds the
# demos it was holding open). Only the Lab's own processes go: its server, the tools it started, and
# the shims, launcher and console that ran it. Anything else holding the port is left alone.
$busy = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($busy) {
  $all = @(Get-CimInstance Win32_Process)
  $byId = @{}; foreach ($p in $all) { $byId[[int]$p.ProcessId] = $p }
  $isLab = { param($p) $p -and $p.CommandLine -match "tools[\\/]startup-lab[\\/](vite\.config\.mjs|Startup-Lab\.(bat|ps1))" }
  $owner = $byId[[int]$busy.OwningProcess]
  if (-not (& $isLab $owner)) {
    Write-Host "Port $Port is taken by another program. Run again with -Port 1432." -ForegroundColor Yellow; exit 3
  }
  # This launcher and the console that started it are never stopped.
  $mine = @{}; $id = [int]$PID
  while ($byId.ContainsKey($id) -and -not $mine.ContainsKey($id)) { $mine[$id] = $true; $id = [int]$byId[$id].ParentProcessId }
  # Climb from the server through its shims to the earlier launcher's console.
  $top = $owner
  while ($true) {
    $parent = $byId[[int]$top.ParentProcessId]
    if (-not $parent -or $mine.ContainsKey([int]$parent.ProcessId)) { break }
    if (-not ((& $isLab $parent) -or $parent.CommandLine -match "proto(\.exe)?`"? run bun")) { break }
    $top = $parent
  }
  # Then everything under it, children first.
  $kill = New-Object System.Collections.Generic.List[int]
  function Add-LabTree([int]$root) {
    foreach ($c in $all | Where-Object { [int]$_.ParentProcessId -eq $root -and [int]$_.ProcessId -ne $root }) { Add-LabTree ([int]$c.ProcessId) }
    if (-not $mine.ContainsKey($root)) { $kill.Add($root) }
  }
  Add-LabTree ([int]$top.ProcessId)
  Write-Host "Stopping the earlier Startup Lab on port $Port..."
  foreach ($k in $kill) { Stop-Process -Id $k -Force -ErrorAction SilentlyContinue }
  for ($i = 0; $i -lt 20 -and (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 250 }
  if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
    Write-Host "Port $Port is still taken. Close the earlier Startup Lab console and run again." -ForegroundColor Yellow; exit 3
  }
}

$env:LENS_LAB_PORT = "$Port"
$vite = Start-Process -PassThru -NoNewWindow -FilePath "bun" -ArgumentList "node_modules/vite/bin/vite.js", "--config", "tools/startup-lab/vite.config.mjs"
$url = "http://127.0.0.1:$Port/tools/startup-lab/"
for ($i = 0; $i -lt 60; $i++) {
  try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 $url | Out-Null; break } catch { Start-Sleep -Milliseconds 500 }
}
$profileDir = Join-Path $env:LOCALAPPDATA "LensStartupLab\edge"
# A Lab window left from an earlier start would keep showing that build: close the Lab's own Edge
# (only the windows using the Lab's profile folder), so the one that opens is today's.
Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" -ErrorAction SilentlyContinue |
  Where-Object { $_.CommandLine -and $_.CommandLine.Contains($profileDir) -and $_.CommandLine -notmatch '--type=' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Milliseconds 400
New-Item -ItemType Directory -Force -Path $profileDir | Out-Null
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($edge) {
  Start-Process -FilePath $edge -ArgumentList "--app=$url`?v=$([DateTime]::Now.Ticks)", "--user-data-dir=`"$profileDir`"", "--window-size=1600,940", "--no-first-run"
} else {
  Start-Process $url
}
Write-Host ""
Write-Host "Lens Startup Lab: $url" -ForegroundColor Cyan
Write-Host "Edit files in $repo\src and the Lab updates at once. Ctrl+C here stops it."
Wait-Process -Id $vite.Id

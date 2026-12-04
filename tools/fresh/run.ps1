# A brand-new Windows meets Lens: install, first look, upgrade, uninstall, Windows put back.
#
#   powershell -ExecutionPolicy Bypass -File tools\fresh\run.ps1 [-Setup <setup.exe>] [-Channel main|stable] [-Out <dir>]
#
# Runs inside Windows Sandbox (New-LensFresh.ps1 starts it with this as the logon command) or on a
# clean CI runner. Works in Windows PowerShell 5.1 (the Sandbox has no pwsh) and in pwsh.
#
#   1. Gets the build: -Setup (and -Msi, passed to the smoke), else the newest .exe in tools\fresh\drop, else the channel's latest.json.
#   2. The installer smoke (tools/installer/smoke.ps1): install, first launch, install over a running
#      Lens, uninstall with Lens running, Windows compared with a snapshot.
#   3. First look: installs again, starts Lens and samples the screen once a second for -SampleSeconds.
#      A frame that is flat white across the screen (a web page shown before it drew anything) fails,
#      and so does Lens not being up at the end. Flat dark frames are listed, not failed (a dark
#      look can be plain). The frames stay in -Out.
#   4. Leaves Lens running so a person can try it in the Sandbox, and writes summary.md.
# Exit code 1 if anything failed (docs/plans/end-to-end-experience.md §8).
param(
  [string]$Setup,
  [string]$Msi,
  [ValidateSet("main", "stable")][string]$Channel = "main",
  [string]$Out,
  [int]$SampleSeconds = 45
)
$ErrorActionPreference = "Stop"
$Here = $PSScriptRoot
$Tools = Split-Path $Here -Parent
if (-not $Out) { $Out = Join-Path $env:TEMP "lens-fresh" }
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"

$Feeds = @{
  main   = "https://github.com/CamptonsWorld/LensUI/releases/download/main-build/latest.json"
  stable = "https://github.com/CamptonsWorld/LensUI/releases/latest/download/latest.json"
}

# ---------------------------------------------------------------------------------------- the build
$version = "local"
if (-not $Setup) {
  $drop = Join-Path $Here "drop"
  $local = Get-ChildItem -Path $drop -Filter *.exe -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($local) {
    $Setup = $local.FullName
  } else {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $feed = Invoke-RestMethod -Uri $Feeds[$Channel] -UseBasicParsing
    $version = $feed.version
    $url = $feed.platforms."windows-x86_64".url
    $Setup = Join-Path $env:TEMP "Lens-$version-setup.exe"
    Write-Host "Downloading Lens $version ($Channel)"
    Invoke-WebRequest -Uri $url -OutFile $Setup -UseBasicParsing
  }
}
# A downloaded file carries the internet mark; unblock it so SmartScreen doesn't stop a silent run.
Unblock-File -Path $Setup -ErrorAction SilentlyContinue
$Out = Join-Path $Out "$version-$stamp"
New-Item -ItemType Directory -Force -Path $Out | Out-Null
Write-Host "Results: $Out"

$results = New-Object System.Collections.Generic.List[object]
function Check([string]$name, [bool]$ok, [string]$detail = "") {
  $results.Add([pscustomobject]@{ Check = $name; Ok = $ok; Detail = $detail })
  $mark = "FAIL"; $color = "Red"
  if ($ok) { $mark = "PASS"; $color = "Green" }
  Write-Host ("[{0}] {1} {2}" -f $mark, $name, $detail) -ForegroundColor $color
}

# ------------------------------------------------------------------------------- installer smoke
$PsHost = (Get-Process -Id $PID).Path
$smokeArgs = @("-Setup", $Setup, "-Out", (Join-Path $Out "smoke"))
if ($Msi) { $smokeArgs += @("-Msi", $Msi) }
& $PsHost -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Tools "installer\smoke.ps1") @smokeArgs *>&1 |
  Tee-Object -FilePath (Join-Path $Out "smoke.log") | Out-Host
Check "installer smoke (install, launch, upgrade, uninstall, Windows put back)" ($LASTEXITCODE -eq 0) "smoke\results.csv"

# ---------------------------------------------------------------------------------- first look
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Frame([string]$path) {
  $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($b.Left, $b.Top, 0, 0, $bmp.Size)
  # "white" when every point of a 12 x 8 grid is near white, "flat" when all are one colour, else "".
  $first = $bmp.GetPixel([int]($b.Width / 24), [int]($b.Height / 16))
  $flat = $true
  for ($y = 0; $y -lt 8 -and $flat; $y++) {
    for ($x = 0; $x -lt 12; $x++) {
      $p = $bmp.GetPixel([int](($x + 0.5) * $b.Width / 12), [int](($y + 0.5) * $b.Height / 8))
      if ([math]::Abs($p.R - $first.R) + [math]::Abs($p.G - $first.G) + [math]::Abs($p.B - $first.B) -gt 12) { $flat = $false; break }
    }
  }
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
  if ($flat -and ($first.R + $first.G + $first.B) -gt 690) { return "white" }
  if ($flat) { return "flat" }
  return ""
}

$p = Start-Process -FilePath $Setup -ArgumentList "/S" -PassThru -Wait
Check "install for the first look" ($p.ExitCode -eq 0) "exit $($p.ExitCode)"
$exe = Join-Path $env:LOCALAPPDATA "Lens UI\lens-ui.exe"
$env:LENS_SAFE_MODE_CHOICE = "normal"
$frames = Join-Path $Out "frames"
New-Item -ItemType Directory -Force -Path $frames | Out-Null
Start-Process -FilePath $exe -WorkingDirectory (Split-Path $exe) | Out-Null
$white = @(); $flat = @()
for ($i = 0; $i -lt $SampleSeconds; $i++) {
  $name = "{0:D3}.png" -f $i
  $kind = Frame (Join-Path $frames $name)
  if ($kind -eq "white") { $white += $name } elseif ($kind -eq "flat") { $flat += $name }
  Start-Sleep -Milliseconds 1000
}
Check "no white flash while Lens starts and setup opens" ($white.Count -eq 0) (($white | Select-Object -First 5) -join ", ")
if ($flat.Count) { Write-Host "Plain one-colour frames (look at them): $(($flat | Select-Object -First 8) -join ', ')" }
Check "Lens is running after the first look" ([bool](Get-Process -Name "lens-ui" -ErrorAction SilentlyContinue))
$log = Join-Path $env:APPDATA "LensUI\logs\lens.log"
if (Test-Path $log) {
  Copy-Item $log (Join-Path $Out "lens.log")
  $bad = Select-String -Path $log -Pattern "did not load; keeping it hidden|stopped answering|The load guard gave up|Could not watch the (dock|topbar) page|panicked at|The start-up bar could not open"
  Check "lens.log has none of the start-up smoke's bad lines" (-not $bad) (($bad | Select-Object -First 2 | ForEach-Object { $_.Line }) -join " / ")
}

# ------------------------------------------------------------------------------------- summary
$failed = @($results | Where-Object { -not $_.Ok })
$md = @("# Lens fresh install: $version", "", "$(Get-Date -Format 'yyyy-MM-dd HH:mm'), $env:COMPUTERNAME, setup: $(Split-Path $Setup -Leaf)", "",
  "| Check | Result | Detail |", "|---|---|---|")
foreach ($r in $results) {
  $res = "**FAIL**"; if ($r.Ok) { $res = "pass" }
  $md += "| $($r.Check) | $res | $($r.Detail -replace '\|','/') |"
}
$md += ""
$md += "Frames (one a second from launch): frames\. Installer smoke screenshots: smoke\."
$md -join "`r`n" | Set-Content -Path (Join-Path $Out "summary.md") -Encoding UTF8
if ($env:GITHUB_STEP_SUMMARY) { $md -join "`n" | Add-Content $env:GITHUB_STEP_SUMMARY }
Write-Host ""
Write-Host ("{0} checks, {1} failed. Summary: {2}" -f $results.Count, $failed.Count, (Join-Path $Out "summary.md"))
if ($failed.Count) { exit 1 }

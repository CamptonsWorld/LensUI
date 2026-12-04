# The version ladder: someone who installed an older Lens, skipped versions, then got this build.
#
#   pwsh tools/fresh/ladder.ps1 -Candidate <setup.exe> [-Out dir] [-Repo CamptonsWorld/LensUI]
#
# Installs every published release in order, oldest first (each over the last, starting it each
# time so it writes and migrates its config), then installs the candidate over the newest. The
# candidate must start, stay up, keep the settings file readable and the person's choices in it,
# and its log must have none of the start-up smoke's bad lines. Ends with an uninstall.
# Used by .github/workflows/installer.yml; works in Windows PowerShell 5.1 too.
param(
  [Parameter(Mandatory)][string]$Candidate,
  [string]$Out = "ladder-out",
  [string]$Repo = "CamptonsWorld/LensUI"
)
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$Out = (Resolve-Path $Out).Path
$Candidate = (Resolve-Path $Candidate).Path
$InstallDir = Join-Path $env:LOCALAPPDATA "Lens UI"
$Exe = Join-Path $InstallDir "lens-ui.exe"
$Config = Join-Path $env:APPDATA "LensUI\config.json"
$Log = Join-Path $env:APPDATA "LensUI\logs\lens.log"
$Bad = "did not load; keeping it hidden|stopped answering|The load guard gave up|Could not watch the (dock|topbar) page|panicked at|The start-up bar could not open"
$env:LENS_SAFE_MODE_CHOICE = "normal"

$results = New-Object System.Collections.Generic.List[object]
function Check([string]$name, [bool]$ok, [string]$detail = "") {
  $results.Add([pscustomobject]@{ Check = $name; Ok = $ok; Detail = $detail })
  $mark = "FAIL"; $color = "Red"
  if ($ok) { $mark = "PASS"; $color = "Green" }
  Write-Host ("[{0}] {1} {2}" -f $mark, $name, $detail) -ForegroundColor $color
}
function Running { [bool](Get-Process -Name "lens-ui" -ErrorAction SilentlyContinue) }
function Wait-Until([scriptblock]$cond, [int]$seconds) {
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) { if (& $cond) { return $true }; Start-Sleep -Milliseconds 500 }
  return [bool](& $cond)
}
function Install([string]$setup, [string]$label) {
  Unblock-File -Path $setup -ErrorAction SilentlyContinue
  $p = Start-Process -FilePath $setup -ArgumentList "/S" -PassThru -Wait
  Check "$label installs" ($p.ExitCode -eq 0) "exit $($p.ExitCode)"
  # Installing over a running Lens closes it; make sure before starting the next one.
  Wait-Until { -not (Running) } 15 | Out-Null
}
function Run-Lens([string]$label, [int]$seconds) {
  Start-Process -FilePath $Exe -WorkingDirectory $InstallDir | Out-Null
  Check "$label starts" (Wait-Until { Running } 20)
  Start-Sleep -Seconds $seconds
  Check "$label still running after $seconds s" (Running)
}

# Start from nothing: no Lens installed, no settings (a run before this one may have left Lens).
Get-Process -Name "lens-ui" -ErrorAction SilentlyContinue | Stop-Process -Force
if (Test-Path (Join-Path $InstallDir "uninstall.exe")) {
  Start-Process -FilePath (Join-Path $InstallDir "uninstall.exe") -ArgumentList "/S" | Out-Null
  Wait-Until { -not (Test-Path $Exe) } 120 | Out-Null
}
Remove-Item (Join-Path $env:APPDATA "LensUI") -Recurse -Force -ErrorAction SilentlyContinue

# ------------------------------------------------------------------------------- the releases
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$headers = @{ "User-Agent" = "lens-ladder" }
if ($env:GITHUB_TOKEN) { $headers["Authorization"] = "Bearer $($env:GITHUB_TOKEN)" }
$releases = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases?per_page=100" -Headers $headers -UseBasicParsing
$rungs = @($releases | Where-Object { -not $_.draft -and -not $_.prerelease -and $_.tag_name -like "v*" } |
  Sort-Object { [datetime]$_.published_at } |
  ForEach-Object {
    $asset = $_.assets | Where-Object { $_.name -like "*_x64-setup.exe" } | Select-Object -First 1
    if ($asset) { [pscustomobject]@{ Tag = $_.tag_name; Url = $asset.browser_download_url } }
  })
Write-Host "Ladder: $(($rungs | ForEach-Object { $_.Tag }) -join ' -> ') -> candidate"
Check "found published releases to climb" ($rungs.Count -gt 0) "$($rungs.Count)"

foreach ($r in $rungs) {
  $file = Join-Path $env:TEMP "lens-$($r.Tag)-setup.exe"
  Invoke-WebRequest -Uri $r.Url -OutFile $file -UseBasicParsing -Headers @{ "User-Agent" = "lens-ladder" }
  Install $file $r.Tag
  Run-Lens $r.Tag 20
  Get-Process -Name "lens-ui" -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Seconds 2
}

# A choice the person made on the old version (a custom accent colour), which the candidate must keep.
$marker = $null
if (Test-Path $Config) {
  try {
    $cfg = Get-Content $Config -Raw | ConvertFrom-Json
    if ($cfg.theme -and ($cfg.theme.PSObject.Properties.Name -contains "customAccent")) {
      $marker = "#13579b"
      $cfg.theme.customAccent = $marker
      # No byte-order mark: Windows PowerShell 5.1 would add one to "UTF8".
      [System.IO.File]::WriteAllText($Config, ($cfg | ConvertTo-Json -Depth 64), (New-Object System.Text.UTF8Encoding $false))
    }
    Copy-Item $Config (Join-Path $Out "config-before.json")
  } catch { Check "old config is readable" $false "$_" }
}
$logStart = 0
if (Test-Path $Log) { $logStart = (Get-Item $Log).Length }

# ------------------------------------------------------------------------------ the candidate
Install $Candidate "candidate over $(if ($rungs.Count) { $rungs[-1].Tag } else { 'nothing' })"
Run-Lens "candidate" 30
$readable = $false
if (Test-Path $Config) {
  try {
    $after = Get-Content $Config -Raw | ConvertFrom-Json
    $readable = $true
    Copy-Item $Config (Join-Path $Out "config-after.json")
    if ($null -ne $marker) { Check "the person's accent colour is kept" ($after.theme.customAccent -eq $marker) "$($after.theme.customAccent)" }
  } catch { }
}
Check "config is readable after the update" $readable
if (Test-Path $Log) {
  $fs = [System.IO.File]::Open($Log, "Open", "Read", "ReadWrite")
  $fs.Seek($logStart, "Begin") | Out-Null
  $tail = (New-Object System.IO.StreamReader($fs)).ReadToEnd()
  $fs.Dispose()
  $tail | Set-Content (Join-Path $Out "candidate-lens.log")
  $hit = [regex]::Match($tail, $Bad)
  Check "candidate's log has none of the start-up smoke's bad lines" (-not $hit.Success) $hit.Value
}

# ------------------------------------------------------------------------------------- clean up
Start-Process -FilePath (Join-Path $InstallDir "uninstall.exe") -ArgumentList "/S" | Out-Null
Check "uninstall after the ladder" (Wait-Until { -not (Test-Path $Exe) } 120)

$failed = @($results | Where-Object { -not $_.Ok })
if ($env:GITHUB_STEP_SUMMARY) {
  $md = @("## Version ladder", "", "| Check | Result | Detail |", "|---|---|---|")
  foreach ($r in $results) {
    $res = "**FAIL**"; if ($r.Ok) { $res = "pass" }
    $md += "| $($r.Check) | $res | $($r.Detail -replace '\|','/') |"
  }
  $md -join "`n" | Add-Content $env:GITHUB_STEP_SUMMARY
}
Write-Host ("{0} checks, {1} failed" -f $results.Count, $failed.Count)
if ($failed.Count) { exit 1 }

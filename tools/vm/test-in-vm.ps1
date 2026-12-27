# Tries a Lens release on the clean test VM (tools/vm/README.md), the same checks as CI's
# release-check: signatures, silent install, first-run setup on screen, upgrade, uninstall,
# Windows left as it was. The VM goes back to its "clean" snapshot before and after, so nothing
# carries over between runs and nothing touches the Lens on this PC.
#
#   powershell -ExecutionPolicy Bypass -File tools/vm/test-in-vm.ps1                 # latest release
#   powershell -ExecutionPolicy Bypass -File tools/vm/test-in-vm.ps1 -Tag v0.7.3     # a tag (drafts need gh signed in)
#   powershell -ExecutionPolicy Bypass -File tools/vm/test-in-vm.ps1 -Setup <setup.exe> [-Msi <.msi>]   # a local build
#   ... -Keep    leaves the VM running afterwards with Lens uninstalled, to look around by hand
#
# Results (screenshots, logs, results.csv) land in -Out, default Desktop\LensUI-handoff\vm-check\<tag>-<time>.
param(
  [string]$Tag,
  [string]$Setup,
  [string]$Msi,
  [string]$Name = "Lens Clean Win11",
  [string]$User = "tester",
  [string]$Password = "lens-test",
  [string]$Repo = "CamptonsWorld/LensUI",
  [string]$Out,
  [switch]$Keep,
  [int]$TimeoutMinutes = 20
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "vbox.ps1")
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$work = Join-Path $env:TEMP ("lens-vm-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
$rc = Join-Path $work "rc"
New-Item -ItemType Directory -Force -Path $rc | Out-Null

# ---- 1. The installers -------------------------------------------------------------------------
$requireSigned = $false
if ($Setup) {
  Copy-Item $Setup $rc
  if ($Msi) { Copy-Item $Msi $rc }
  $label = "local-" + [IO.Path]::GetFileNameWithoutExtension($Setup)
} else {
  $gh = Get-Command gh -ErrorAction SilentlyContinue
  if ($gh) {
    $t = if ($Tag) { $Tag } else { gh release view --repo $Repo --json tagName -q .tagName }
    gh release download $t --repo $Repo --dir $rc --pattern "*-setup.exe" --pattern "*.msi"
    if ($LASTEXITCODE -ne 0) { throw "Couldn't download the installers of $t." }
  } else {
    $api = if ($Tag) { "https://api.github.com/repos/$Repo/releases/tags/$Tag" } else { "https://api.github.com/repos/$Repo/releases/latest" }
    $rel = Invoke-RestMethod $api -Headers @{ "User-Agent" = "lens-vm-check" }
    $t = $rel.tag_name
    foreach ($a in $rel.assets | Where-Object { $_.name -like "*-setup.exe" -or $_.name -like "*.msi" }) {
      Invoke-WebRequest $a.browser_download_url -OutFile (Join-Path $rc $a.name) -UseBasicParsing
    }
  }
  $label = $t
  $requireSigned = $true   # releases are always code-signed since 0.7.2
}
Get-ChildItem $rc | ForEach-Object { Write-Host ("  {0} ({1:N1} MB)" -f $_.Name, ($_.Length / 1MB)) }
if (-not (Get-ChildItem (Join-Path $rc "*-setup.exe"))) { throw "No setup.exe to test." }
if (-not $Out) {
  $Out = Join-Path ([Environment]::GetFolderPath("Desktop")) ("LensUI-handoff\vm-check\{0}-{1}" -f $label, (Get-Date -Format "yyyyMMdd-HHmm"))
}
New-Item -ItemType Directory -Force -Path $Out | Out-Null

# The checks: this checkout's smoke + probe, and the in-guest runner.
foreach ($d in "tools\installer", "tools\e2e", "tools\vm") { New-Item -ItemType Directory -Force -Path (Join-Path $work $d) | Out-Null }
Copy-Item (Join-Path $RepoRoot "tools\installer\smoke.ps1"), (Join-Path $RepoRoot "tools\installer\common.ps1") (Join-Path $work "tools\installer")
Copy-Item (Join-Path $RepoRoot "tools\e2e\probe.ps1") (Join-Path $work "tools\e2e")
Copy-Item (Join-Path $RepoRoot "tools\vm\guest-run.ps1") (Join-Path $work "tools\vm")
if ($requireSigned) { Set-Content (Join-Path $work "require-signed.txt") "1" }

function Reset-Clean {
  if (-not (VM-Off $Name)) { VBox controlvm $Name poweroff | Out-Null; Start-Sleep -Seconds 3 }
  VBox snapshot $Name restore clean | Out-Null
}
function G([string[]]$a) { VBox guestcontrol $Name @a --username $User --password $Password }

# ---- 2. Fresh Windows ---------------------------------------------------------------------------
Write-Host "== '$Name' back to its clean snapshot"
Reset-Clean
VBox startvm $Name --type gui | Out-Null
if (-not (Wait-Guest $Name $User $Password 600)) { throw "The VM didn't sign in within 10 minutes." }
Start-Sleep -Seconds 20   # let the desktop finish its first paint

# ---- 3. Copy in, run in the user's session -------------------------------------------------------
Write-Host "== Copy the installers and checks in"
G @("mkdir", "C:\lens-check", "--parents") | Out-Null
# copyto puts a folder's contents into --target-directory, so each folder gets its own target.
foreach ($item in Get-ChildItem $work) {
  if ($item.PSIsContainer) {
    G @("mkdir", "C:\lens-check\$($item.Name)", "--parents") | Out-Null
    G @("copyto", "--recursive", "--target-directory", "C:\lens-check\$($item.Name)", $item.FullName) | Out-Null
  } else {
    G @("copyto", $item.FullName, "C:\lens-check\$($item.Name)") | Out-Null   # a file needs its full guest path
  }
}
$sched = "C:\Windows\System32\schtasks.exe"
$cmd = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Minimized -File C:\lens-check\tools\vm\guest-run.ps1'
Guest-Run $Name $User $Password $sched @("/create", "/tn", "LensCheck", "/tr", $cmd, "/sc", "once", "/st", "23:59", "/it", "/f") | Out-Null
if ($null -eq (Guest-Run $Name $User $Password $sched @("/run", "/tn", "LensCheck"))) { throw "Couldn't start the check in the VM." }

Write-Host "== Running the checks in the VM (watch the VM window)"
$deadline = (Get-Date).AddMinutes($TimeoutMinutes)
$code = $null
while ((Get-Date) -lt $deadline) {
  Start-Sleep -Seconds 10
  $r = Guest-Run $Name $User $Password "C:\Windows\System32\cmd.exe" @("/c", "type", "C:\lens-check\done.txt")
  if ($r) { $code = [int]("$r".Trim()); break }
}
VBox controlvm $Name screenshotpng (Join-Path $Out "vm-screen-end.png") | Out-Null

# ---- 4. Results out, VM back to clean ------------------------------------------------------------
G @("copyfrom", "--recursive", "--target-directory", $Out, "C:\lens-check\out") | Out-Null
if ($Keep) { Write-Host "VM left running (-Keep). It goes back to clean on the next run." }
else { Reset-Clean }
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue

# copyfrom puts the folder's contents straight into -Out on VirtualBox 7; older versions add "out\".
$csv = @((Join-Path $Out "results.csv"), (Join-Path $Out "out\results.csv")) | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($csv) { Import-Csv $csv | Format-Table Check, Ok, Detail -AutoSize | Out-String -Width 200 | Write-Host }
if ($null -eq $code) { Write-Host "Timed out after $TimeoutMinutes minutes. Results so far: $Out"; exit 2 }
Write-Host ("{0}: {1}. Results: {2}" -f $label, $(if ($code -eq 0) { "all checks passed" } else { "checks FAILED" }), $Out)
exit $code

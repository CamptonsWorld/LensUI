# Installer smoke test on a clean Windows machine (.github/workflows/installer.yml).
#
#   pwsh tools/installer/smoke.ps1 -Setup <Lens UI_x.y.z_x64-setup.exe> [-Msi <.msi>] [-Out dir]
#
# What a first-time user does, end to end, with Windows' state compared before and after:
#   1. silent install            files, Start menu entry and uninstall entry exist
#   2. first launch              Lens starts, stays up, writes its config; screenshot
#   3. install over a running Lens (an upgrade): the installer closes it and gives the taskbar back
#   4. "Uninstall before installing", as the setup wizard does it: the uninstaller in place, then
#      the setup. Settings and changes stay
#   5. uninstall with Lens running: everything installed is gone, the uninstaller ran
#      `--remove-changes` without a failed step, and tools/e2e/probe.ps1 finds Windows as it was
#   6. (optional) the MSI: install, launch, uninstall
#   7. install, launch, then Uninstall Lens completely: no Lens data, folder or key is left
# A fresh user sees the full-screen "Lens setup" first (app::first_setup); step 2 checks that it
# comes on screen and takes its screenshot. -RequireSigned also checks the Authenticode signature
# of the installers and of the installed lens-ui.exe (release candidates, tools/vm/).
# Exit code 1 if any check failed. Screenshots and logs land in -Out.
param(
  [Parameter(Mandatory)][string]$Setup,
  [string]$Msi,
  [string]$Out = "installer-out",
  [switch]$RequireSigned
)
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$Out = (Resolve-Path $Out).Path
$Setup = (Resolve-Path $Setup).Path

$Product = "Lens UI"
$Exe = "lens-ui.exe"
$InstallDir = Join-Path $env:LOCALAPPDATA $Product
$UninstKey = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$Product"
$StartMenu = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\$Product.lnk"
$DataDir = Join-Path $env:APPDATA "LensUI"
$UninstLog = Join-Path $env:TEMP "LensUI-uninstall.log"
# Lens Browser's shortcuts (src-tauri/windows/hooks.nsh, DESIGN.md §3.8).
$BrowserStart = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Lens Browser.lnk"
$BrowserDesk = Join-Path ([Environment]::GetFolderPath("Desktop")) "Lens Browser.lnk"
function LnkArgs([string]$path) {
  try { (New-Object -ComObject WScript.Shell).CreateShortcut($path).Arguments } catch { "" }
}
$Probe = Join-Path $PSScriptRoot "..\e2e\probe.ps1"
# The probe runs on the same PowerShell as this script: pwsh on CI, Windows PowerShell 5.1 in a
# fresh Windows (tools/vm/), which has no pwsh.
$PsExe = (Get-Process -Id $PID).Path
$env:LENS_SAFE_MODE_CHOICE = "normal"

$results = New-Object System.Collections.Generic.List[object]
function Check([string]$name, [bool]$ok, [string]$detail = "") {
  $results.Add([pscustomobject]@{ Check = $name; Ok = $ok; Detail = $detail })
  $mark = if ($ok) { "PASS" } else { "FAIL" }
  $color = if ($ok) { "Green" } else { "Red" }
  Write-Host ("[{0}] {1} {2}" -f $mark, $name, $detail) -ForegroundColor $color
}
function Wait-Until([scriptblock]$cond, [int]$seconds) {
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) { if (& $cond) { return $true }; Start-Sleep -Milliseconds 500 }
  return [bool](& $cond)
}
function Running { [bool](Get-Process -Name "lens-ui" -ErrorAction SilentlyContinue) }
function Shot([string]$name) {
  try {
    Add-Type -AssemblyName System.Windows.Forms, System.Drawing
    $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
    $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen($b.Left, $b.Top, 0, 0, $bmp.Size)
    $bmp.Save((Join-Path $Out "$name.png"), [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose()
  } catch { Write-Host "screenshot $name failed: $_" }
}
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class SmokeTray {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern IntPtr FindWindow(string c, string t);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, System.Text.StringBuilder s, int n);
}
"@
# Any visible top-level window with this title. FindWindow alone returns the first match only,
# which can be a hidden window of the same name while the shown one is right behind it.
function WindowShown([string]$title) {
  $script:found = $false
  $cb = [SmokeTray+EnumProc]{
    param($h, $l)
    if ([SmokeTray]::IsWindowVisible($h)) {
      $t = New-Object System.Text.StringBuilder 256
      [void][SmokeTray]::GetWindowText($h, $t, 256)
      if ($t.ToString() -eq $title) { $script:found = $true; return $false }
    }
    return $true
  }
  [void][SmokeTray]::EnumWindows($cb, [IntPtr]::Zero)
  return $script:found
}
function Signed([string]$label, [string]$path) {
  $s = Get-AuthenticodeSignature -FilePath $path
  $who = if ($s.SignerCertificate) { $s.SignerCertificate.Subject } else { "" }
  Check "$label is code-signed" ($s.Status -eq 'Valid') "$($s.Status) $who"
}
# Where Lens keeps things outside the install folder. Settings staying after a plain uninstall
# is expected (Remove all / "Uninstall Lens completely" is the full removal), so these are
# reported in the summary, not failed.
$UserDataDirs = @(
  $DataDir,
  (Join-Path $env:LOCALAPPDATA "LensUI"),
  (Join-Path $env:LOCALAPPDATA "com.lens.ui")
)
function TaskbarVisible {
  $h = [SmokeTray]::FindWindow("Shell_TrayWnd", $null)
  return ($h -eq [IntPtr]::Zero) -or [SmokeTray]::IsWindowVisible($h)  # no Explorer taskbar: nothing to hide
}
# Runs a program and waits for that program only, never for good. `Start-Process -Wait` also waits
# for everything it started, so one leftover process held this job until its 45 minutes were up.
function Run-Bounded([string]$label, [string]$file, [string[]]$arguments, [int]$seconds = 300) {
  Write-Host "   $label ($(Get-Date -Format HH:mm:ss))"
  $p = Start-Process -FilePath $file -ArgumentList $arguments -PassThru
  $null = $p.Handle # keeps the exit code readable
  if ($p.WaitForExit($seconds * 1000)) {
    Check "$label exits 0" ($p.ExitCode -eq 0) "exit $($p.ExitCode)"
    return
  }
  Check "$label exits 0" $false "still running after $seconds s"
  Shot "stuck-$($label -replace '[^A-Za-z0-9]+', '-')"
  # Every process that could be the one it waits for, with its parent and command line.
  Get-CimInstance Win32_Process | Where-Object { $_.Name -match 'lens|setup|msiexec|nsis|Au_|uninstall' } |
    Format-Table ProcessId, ParentProcessId, Name, CommandLine -AutoSize | Out-String -Width 300 | Write-Host
  Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
}
function Install-Silent([string]$label) { Run-Bounded $label $Setup @("/S") }
function Start-Lens {
  Start-Process -FilePath (Join-Path $InstallDir $Exe) -WorkingDirectory $InstallDir | Out-Null
  return (Wait-Until { Running } 20)
}

# ------------------------------------------------------------------------------------------------
if ($RequireSigned) {
  Write-Host "== Signatures"
  Signed "setup.exe" $Setup
  if ($Msi) { Signed "MSI" (Resolve-Path $Msi).Path }
}

Write-Host "== Windows state before install"
Check "fresh user: no earlier Lens settings" (-not (Test-Path $DataDir)) $DataDir
& $PsExe -NoProfile -ExecutionPolicy Bypass -File $Probe snapshot (Join-Path $Out "before.json")
Remove-Item $UninstLog -Force -ErrorAction SilentlyContinue

Write-Host "== 1. Silent install"
Install-Silent "install"
Check "lens-ui.exe installed" (Test-Path (Join-Path $InstallDir $Exe)) $InstallDir
Check "uninstaller installed" (Test-Path (Join-Path $InstallDir "uninstall.exe"))
Check "Start menu entry" (Test-Path $StartMenu) $StartMenu
Check "Lens Browser Start menu shortcut" ((Test-Path $BrowserStart) -and ((LnkArgs $BrowserStart) -eq "--open-browser")) $BrowserStart
Check "Lens Browser desktop shortcut" ((Test-Path $BrowserDesk) -and ((LnkArgs $BrowserDesk) -eq "--open-browser")) $BrowserDesk
Check "Apps & features entry" (Test-Path $UninstKey)
$ver = (Get-ItemProperty $UninstKey -ErrorAction SilentlyContinue).DisplayVersion
Check "entry has a version" ([bool]$ver) "$ver"
if ($RequireSigned) { Signed "installed lens-ui.exe" (Join-Path $InstallDir $Exe) }

Write-Host "== 2. First launch"
Check "Lens starts" (Start-Lens)
# app::first_setup holds the take-over until setup is done, and starts anyway after 45 s if setup
# never came on screen: so wait up to 60 s for it.
$setupStart = Get-Date
$setupShown = Wait-Until { WindowShown "Lens setup" } 60
Check "first-run setup comes on screen" $setupShown ("window 'Lens setup' after {0:N0} s" -f ((Get-Date) - $setupStart).TotalSeconds)
Start-Sleep -Seconds 3   # let its first page paint
Shot "first-run-setup"
Start-Sleep -Seconds 22
Check "Lens still running after 25 s" (Running)
Check "config written to %APPDATA%\LensUI" (Test-Path (Join-Path $DataDir "config.json"))
Shot "first-launch"

Write-Host "== 3. Install again over a running Lens (upgrade path)"
Install-Silent "reinstall over running Lens"
Check "installer closed Lens" (Wait-Until { -not (Running) } 15)
Check "taskbar visible after the upgrade" (Wait-Until { TaskbarVisible } 10)
Check "lens-ui.exe still installed" (Test-Path (Join-Path $InstallDir $Exe))
Check "Lens starts again" (Start-Lens)
Start-Sleep -Seconds 10
Check "Lens still running" (Running)
Shot "after-upgrade"

Write-Host "== 4. Uninstall before installing (the wizard's call), then install"
# The wizard runs the installed uninstaller in place (`_?=<folder>`, last and without quotes) and
# without /UPDATE. /P only skips its pages, so no one has to click here.
$cfgFile = Join-Path $DataDir "config.json"
Run-Bounded "lens-ui.exe --quit" (Join-Path $InstallDir $Exe) @("--quit") 60
Check "Lens quit when asked" (Wait-Until { -not (Running) } 15)
# A switch that is off by default and that removing Lens's changes turns off.
$text = (Get-Content $cfgFile -Raw -Encoding UTF8) -replace '("winKeyLauncher"\s*:\s*)false', '${1}true'
[IO.File]::WriteAllText($cfgFile, $text, (New-Object Text.UTF8Encoding $false))
function WinKeyOn { [bool](Get-Content $cfgFile -Raw -Encoding UTF8 | ConvertFrom-Json).func.winKeyLauncher }
Check "Lens starts with the switch on" (Start-Lens)
Start-Sleep -Seconds 10
Check "the switch is on before the wizard's uninstall" (WinKeyOn)
Remove-Item $UninstLog -Force -ErrorAction SilentlyContinue
Run-Bounded "uninstall in place" (Join-Path $InstallDir "uninstall.exe") @("/P", "_?=$InstallDir") 120
Check "the old version is gone" (-not (Test-Path (Join-Path $InstallDir $Exe)))
Check "Lens closed for it" (Wait-Until { -not (Running) } 15)
Check "taskbar visible between the versions" (Wait-Until { TaskbarVisible } 10)
Check "the changes to Windows were left for the next version" (-not (Test-Path $UninstLog)) $UninstLog
Check "the switch is still on" (WinKeyOn)
Install-Silent "install after the wizard's uninstall"
Check "lens-ui.exe is back" (Test-Path (Join-Path $InstallDir $Exe))
Check "Lens starts with the kept settings" (Start-Lens)
Start-Sleep -Seconds 10
Check "Lens still running" (Running)
Check "the switch is on in the new version" (WinKeyOn)

Write-Host "== 5. Uninstall with Lens running"
# The NSIS uninstaller copies itself to %TEMP% and returns at once: wait for its work instead.
Start-Process -FilePath (Join-Path $InstallDir "uninstall.exe") -ArgumentList "/S" | Out-Null
Check "uninstall removes the Apps & features entry" (Wait-Until { -not (Test-Path $UninstKey) } 120)
Check "uninstall removes lens-ui.exe" (Wait-Until { -not (Test-Path (Join-Path $InstallDir $Exe)) } 30)
Check "uninstall removes the Start menu entry" (-not (Test-Path $StartMenu))
Check "uninstall removes the Lens Browser shortcuts" (-not (Test-Path $BrowserStart) -and -not (Test-Path $BrowserDesk))
Check "no Lens process left" (Wait-Until { -not (Running) } 10)
Check "taskbar visible" (TaskbarVisible)
$hasLog = Wait-Until { Test-Path $UninstLog } 10
Check "uninstaller ran --remove-changes" $hasLog $UninstLog
if ($hasLog) {
  $log = Get-Content $UninstLog -Raw
  Copy-Item $UninstLog (Join-Path $Out "uninstall.log")
  Write-Host $log
  Check "every undo step succeeded" (-not ($log -match "\[FAILED\]"))
}
$run = (Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run" -ErrorAction SilentlyContinue)
Check "no Start-with-Windows entry left" (-not ($run.LensUI -or $run.$Product))
Shot "after-uninstall"
$left = @($UserDataDirs | Where-Object { Test-Path $_ })
$leftDetail = if ($left.Count) { "kept: " + ($left -join ', ') } else { "none" }
Write-Host "Lens folders after uninstall: $leftDetail"
& $PsExe -NoProfile -ExecutionPolicy Bypass -File $Probe compare (Join-Path $Out "before.json")
Check "Windows state matches the snapshot (tools/e2e/probe.ps1)" ($LASTEXITCODE -eq 0)

# ------------------------------------------------------------------------------------------------
if ($Msi) {
  Write-Host "== 6. MSI install, launch, uninstall"
  $Msi = (Resolve-Path $Msi).Path
  Run-Bounded "msiexec /i" "msiexec.exe" @("/i", "`"$Msi`"", "/qn", "/norestart", "/l*v", "`"$(Join-Path $Out 'msi-install.log')`"")
  # Tauri's MSI reuses a folder an earlier install recorded (here the NSIS one), else Program Files.
  $recorded = @("HKCU:\Software\Lens contributors\$Product", "HKLM:\Software\Lens contributors\$Product") |
    ForEach-Object { (Get-ItemProperty $_ -ErrorAction SilentlyContinue).InstallDir } | Where-Object { $_ }
  $msiExe = @($recorded | ForEach-Object { Join-Path $_ $Exe }) + @("$env:ProgramFiles\$Product\$Exe", $(Join-Path $InstallDir $Exe)) |
    Where-Object { Test-Path $_ } | Select-Object -First 1
  Check "MSI installed lens-ui.exe" ([bool]$msiExe) "$msiExe"
  if ($msiExe) {
    Start-Process -FilePath $msiExe | Out-Null
    Check "MSI build starts" (Wait-Until { Running } 20)
    Start-Sleep -Seconds 15
    Check "MSI build still running after 15 s" (Running)
    Shot "msi-launch"
    Get-Process -Name "lens-ui" -ErrorAction SilentlyContinue | Stop-Process -Force
    # Ended on purpose: the guardian puts Windows back but must not start Lens again.
    Start-Sleep -Seconds 8
    Check "Lens stays closed after Stop-Process" (-not (Running))
  }
  Run-Bounded "msiexec /x" "msiexec.exe" @("/x", "`"$Msi`"", "/qn", "/norestart", "/l*v", "`"$(Join-Path $Out 'msi-uninstall.log')`"")
  if ($msiExe) { Check "MSI uninstall removes lens-ui.exe" (-not (Test-Path $msiExe)) }
}

# ------------------------------------------------------------------------------------------------
if (Test-Path $DataDir) {
  New-Item -ItemType Directory -Force -Path (Join-Path $Out "appdata") | Out-Null
  Get-ChildItem $DataDir -Recurse -Include *.log, *.txt -ErrorAction SilentlyContinue |
    Where-Object { $_.Length -lt 2MB } | Copy-Item -Destination (Join-Path $Out "appdata") -Force
}

# After the logs are copied: this one deletes them.
Write-Host "== 7. Uninstall Lens completely"
Install-Silent "install for the full uninstall"
Check "Lens starts" (Start-Lens)
Check "config written" (Wait-Until { Test-Path (Join-Path $DataDir "config.json") } 60)
Start-Sleep -Seconds 10
Run-Bounded "lens-ui.exe --uninstall-completely" (Join-Path $InstallDir $Exe) @("--uninstall-completely", "--yes") 180
# It hands over to the uninstaller, which works from a copy in %TEMP%: wait for its last step.
$gone = @($UserDataDirs) + @("HKCU:\Software\LensUI", $UninstKey, (Join-Path $InstallDir $Exe))
$null = Wait-Until { -not @($gone | Where-Object { Test-Path $_ }).Count } 120
Start-Sleep -Seconds 5   # nothing may come back after it
foreach ($g in $gone) { Check "gone after the full uninstall: $g" (-not (Test-Path $g)) }
if (Test-Path $UninstLog) { Copy-Item $UninstLog (Join-Path $Out "uninstall-completely.log") }

$results | Export-Csv (Join-Path $Out "results.csv") -NoTypeInformation
$failed = @($results | Where-Object { -not $_.Ok })
if ($env:GITHUB_STEP_SUMMARY) {
  $md = @("## Installer smoke test", "", "| Check | Result | Detail |", "|---|---|---|")
  $md += $results | ForEach-Object { "| $($_.Check) | $(if ($_.Ok) { 'pass' } else { '**FAIL**' }) | $($_.Detail -replace '\|','/') |" }
  $md += "", "Lens folders after the NSIS uninstall (settings are kept unless Remove all is used): $leftDetail"
  $md -join "`n" | Add-Content $env:GITHUB_STEP_SUMMARY
}
Write-Host ""
Write-Host ("{0} checks, {1} failed" -f $results.Count, $failed.Count)
if ($failed.Count) { exit 1 }

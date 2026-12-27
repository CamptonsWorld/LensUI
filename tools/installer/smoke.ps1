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

. (Join-Path $PSScriptRoot "common.ps1")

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

Finish "Installer smoke test" "Lens folders after the NSIS uninstall (settings are kept unless Remove all is used): $leftDetail"

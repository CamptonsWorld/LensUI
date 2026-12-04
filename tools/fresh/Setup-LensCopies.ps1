# Puts the right Lens on this PC and gives each kind of Lens its own clear Desktop shortcut.
#
#   powershell -ExecutionPolicy Bypass -File tools\fresh\Setup-LensCopies.ps1
#
#   Lens Dev            the installed main-channel build (0.x.y-main.N). Your everyday Lens. It updates
#                       itself from GitHub; no building on this PC. Settings › Help & Feedback › About
#                       says "Dev build".
#   Lens Release test   opens a throwaway Windows Sandbox with the newest published release, exactly
#                       what a stranger downloads (tools\fresh\New-LensFresh.ps1 -Channel stable). A release
#                       can't be installed beside Lens Dev: both are the same app in the same folder.
#   Lens (source copy)  the old "Lens (stable)" shortcut, renamed, for testing a change built from source.
#
# What it does: quits the running Lens (the taskbar comes back), downloads and installs the newest main
# build if it's newer than what's installed, sets updates to the main channel with "Update when I'm away",
# makes the shortcuts, and starts Lens Dev. Your settings in %APPDATA%\LensUI are kept.
param([switch]$NoStart)
$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$desk = [Environment]::GetFolderPath("Desktop")
$installDir = Join-Path $env:LOCALAPPDATA "Lens UI"
$exe = Join-Path $installDir "lens-ui.exe"
$shell = New-Object -ComObject WScript.Shell
function Shortcut([string]$name, [string]$target, [string]$arguments, [string]$icon, [string]$desc) {
  $l = $shell.CreateShortcut((Join-Path $desk "$name.lnk"))
  $l.TargetPath = $target
  $l.Arguments = $arguments
  $l.WorkingDirectory = Split-Path $target
  if ($icon) { $l.IconLocation = $icon }
  $l.Description = $desc
  $l.Save()
  Write-Host "Shortcut: $name"
}

# 1. The newest main build.
$feed = Invoke-RestMethod -Uri "https://github.com/CamptonsWorld/LensUI/releases/download/main-build/latest.json" -UseBasicParsing
$have = $null
if (Test-Path $exe) { $have = (Get-Item $exe).VersionInfo.ProductVersion }
Write-Host "Newest Dev build: $($feed.version). Installed: $(if ($have) { $have } else { 'none' })"
Write-Host "Quitting the running Lens (the Windows taskbar comes back for a moment)..."
Get-Process -Name "lens-ui" -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2
if ($have -ne $feed.version) {
  $setup = Join-Path $env:TEMP "Lens-main-setup.exe"
  Write-Host "Downloading..."
  Invoke-WebRequest -Uri $feed.platforms."windows-x86_64".url -OutFile $setup -UseBasicParsing
  Unblock-File $setup
  $p = Start-Process -FilePath $setup -ArgumentList "/S" -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "The installer stopped with code $($p.ExitCode)." }
}
# Give Windows its taskbar back the way the installer does, before the new Lens takes over.
Start-Process -FilePath $exe -ArgumentList "--show-taskbar" -Wait | Out-Null

# 2. Updates: main channel, restart into new builds while you're away. (Builds from before
#    "Update when I'm away" read this as "Tell me", so it's safe either way.)
$upd = Join-Path $env:APPDATA "LensUI\updates.json"
New-Item -ItemType Directory -Force -Path (Split-Path $upd) | Out-Null
[System.IO.File]::WriteAllText($upd, '{"mode":"away","lastCheckMs":0,"channel":"main"}', (New-Object System.Text.UTF8Encoding $false))

# 3. Shortcuts.
Shortcut "Lens Dev" $exe "" "$exe,0" "Your everyday Lens: the newest Dev build, updates itself"
$fresh = Join-Path $PSScriptRoot "New-LensFresh.ps1"
Shortcut "Lens Release test" (Join-Path $env:WINDIR "System32\WindowsPowerShell\v1.0\powershell.exe") `
  "-NoProfile -ExecutionPolicy Bypass -File `"$fresh`" -Channel stable" "$env:WINDIR\System32\imageres.dll,-1023" `
  "The newest GitHub release in a throwaway Windows Sandbox"
$old = Join-Path $desk "Lens (stable).lnk"
if (Test-Path $old) {
  Rename-Item $old "Lens (source copy).lnk" -Force
  Write-Host "Renamed: Lens (stable) is now Lens (source copy). It's built from Desktop\LensUI, which is stuck on 0.5.0."
}

if (-not $NoStart) { Start-Process -FilePath $exe -WorkingDirectory $installDir | Out-Null; Write-Host "Starting Lens Dev." }
Write-Host "Done."

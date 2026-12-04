# Opens a fresh Windows Sandbox for every new Lens build, by itself.
#
#   powershell -ExecutionPolicy Bypass -File tools\fresh\Watch-LensBuilds.ps1 -Install    # check hourly from now on
#   powershell -ExecutionPolicy Bypass -File tools\fresh\Watch-LensBuilds.ps1 -Uninstall  # stop
#   powershell -ExecutionPolicy Bypass -File tools\fresh\Watch-LensBuilds.ps1             # one check now
#
# One check reads the channel's latest.json. When its version differs from the last one seen
# (kept in the results folder as last-version.txt), it opens New-LensFresh.ps1, so a fresh install
# of that exact build, with its summary, is waiting when you sit down. Nothing happens while a
# Sandbox is already open; the next hourly check tries again. The scheduled task runs only while
# you're signed in, as you, with no administrator rights.
param(
  [switch]$Install,
  [switch]$Uninstall,
  [ValidateSet("main", "stable")][string]$Channel = "main",
  [string]$Results = (Join-Path ([Environment]::GetFolderPath("Desktop")) "Lens fresh installs")
)
$ErrorActionPreference = "Stop"
$TaskName = "Lens fresh install watcher"

if ($Uninstall) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
  Write-Host "Stopped: the hourly check is gone."
  exit 0
}
if ($Install) {
  $argLine = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSCommandPath`" -Channel $Channel -Results `"$Results`""
  $action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument $argLine
  $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Hours 1)
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopIfGoingOnBatteries -AllowStartIfOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
  Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
  Write-Host "On: every hour Lens checks for a new $Channel build and opens a fresh Windows Sandbox for it."
  Write-Host "Results go to $Results. Stop with -Uninstall."
  exit 0
}

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$feeds = @{
  main   = "https://github.com/CamptonsWorld/LensUI/releases/download/main-build/latest.json"
  stable = "https://github.com/CamptonsWorld/LensUI/releases/latest/download/latest.json"
}
$version = (Invoke-RestMethod -Uri $feeds[$Channel] -UseBasicParsing).version
New-Item -ItemType Directory -Force -Path $Results | Out-Null
$seenFile = Join-Path $Results "last-version-$Channel.txt"
$seen = ""
if (Test-Path $seenFile) { $seen = (Get-Content $seenFile -Raw).Trim() }
if ($version -eq $seen) { Write-Host "Lens ${version}: already checked."; exit 0 }
$open = Start-Process -FilePath "powershell.exe" -Wait -PassThru -WindowStyle Hidden -ArgumentList @(
  "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$(Join-Path $PSScriptRoot 'New-LensFresh.ps1')`"",
  "-Channel", $Channel, "-Results", "`"$Results`"")
# Only a Sandbox that opened counts as checked; otherwise the next hourly check tries again.
if ($open.ExitCode -eq 0) { Set-Content -Path $seenFile -Value $version; Write-Host "Opened a fresh Windows for Lens $version." }

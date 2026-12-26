# Update test on a clean Windows machine (.github/workflows/installer.yml): the Lens people have now,
# set up and in use, gets this version's setup.
#
#   pwsh tools/installer/update.ps1 -From <older setup.exe> -Setup <this version's setup.exe> [-Out dir]
#
# The older version is installed and given someone's choices (below): settings that are not the
# defaults, a picture as the wallpaper, a rule for one app's windows, an alarm and a note. It runs
# with them, and is then updated in each way people do it:
#   app    as Lens updates itself: it quits, and the setup runs with the arguments the updater gives
#          it (tauri-plugin-updater, installMode "passive") and starts the new Lens
#   hand   someone opens the new setup while the older Lens runs, and clicks through it. The wizard
#          must not offer to uninstall first (docs/RELEASING.md, "Running a setup over another version")
# After each: the new version runs and has the desktop, every setting and every file given here is as
# it was, no other file is gone, and once it is uninstalled Windows is as it was before the older
# version came (tools/e2e/probe.ps1).
#
# It wants a PC without Lens and stops before changing anything on one that has it. PowerShell 7.
# Exit code 1 if any check failed. Screenshots and logs land in -Out.
param(
  [Parameter(Mandatory)][string]$From,
  [Parameter(Mandatory)][string]$Setup,
  [ValidateSet("app", "hand")][string[]]$Ways = @("app", "hand"),
  [string]$Out = "update-out"
)
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$Out = (Resolve-Path $Out).Path
$Setup = (Resolve-Path $Setup).Path
$From = (Resolve-Path $From).Path

. (Join-Path $PSScriptRoot "common.ps1")

foreach ($there in @($UserDataDirs) + $UninstKey + (Join-Path $InstallDir $Exe)) {
  if (Test-Path $there) { throw "Lens is or was on this PC ($there). This test needs one without it." }
}

# ---- Someone's choices -------------------------------------------------------------------------
# Each differs from the older version's default (checked, but for the switches), so one that is lost
# shows. Most of the ones under func. are what removing Lens's changes switches off: the first to go
# when an update is taken for an uninstall.
$Choices = [ordered]@{
  "theme.customAccent"         = "#3FA7D6"
  "theme.glassOpacity"         = 0.72
  "theme.borderRadius"         = 14
  "theme.uiScale"              = 110
  "theme.motion"               = "reduce"
  "theme.writeWindowsAccent"   = $true
  "dock.position"              = "left"
  "dock.iconSize"              = 46
  "dock.autoHide"              = "never"
  "dock.finish"                = "navy"
  "dock.magnification"         = "classic"
  "dock.iconSpacing"           = "roomy"
  "dock.indicator"             = "dot"
  "dock.showLabels"            = $true
  "dock.pinsUserOrdered"       = $true
  "topBar.height"              = 40
  "topBar.autoHide"            = "never"
  "topBar.clockPosition"       = "center"
  "func.hideNativeTaskbar"     = $true
  "func.runOnStartup"          = $true
  "func.askOnStartup"          = $false
  "func.winKeyLauncher"        = $true
  "func.altTabOverview"        = $true
  "func.keepIconsClear"        = $true
  "func.desktopRow"            = $true
  "func.dockNumberHotkeys"     = $true
  "func.paletteHotkey"         = "Ctrl+Alt+K"
  "windowControls.style"       = "minimal-dots"
  "windowControls.order"       = "red-yellow-green"
  "windowControls.frameStyle"  = "neon"
  "hotCorners.enabled"         = $true
  "hotCorners.bottomRight"     = "show-desktop"
  "altDrag.enabled"            = $true
  "altDrag.modifier"           = "ctrl+alt"
  "tiling.layout"              = "grid"
  "tiling.gap"                 = 16
  "dndSchedule.enabled"        = $true
  "iconStyle.shape"            = "circle"
  "settingsMode"               = "advanced"
  "widgets.notes"              = "Käse, 3 × 5 m …`nsecond line ☕"
}
# Files beside config.json, as the older version writes them. The alarm rings every day at 7:30 UTC.
$Alarm = [DateTimeOffset]::new([DateTime]::UtcNow.Date.AddDays(1).AddHours(7.5), [TimeSpan]::Zero).ToUnixTimeMilliseconds()
$Files = [ordered]@{
  "wallpaper.json"        = '{"enabled":true,"file":"my-picture.png","fit":"contain","dim":35}'
  "window-rules.json"     = '[{"match":"notepad","opacity":85,"frame":"#3FA7D6","corners":"square","exclude":false,"inactiveOpacity":null}]'
  "window-styling.json"   = '{"dimInactive":12,"peekDelayMs":900}'
  "coreapps-timers.json"  = '{"items":[{"id":7,"kind":"alarm","label":"Water the plants","durationMs":0,"endsAtMs":' + $Alarm +
    ',"remainingMs":0,"paused":false,"done":false,"hour":7,"minute":30,"weekdays":127,"tzOffsetMin":0,"phase":null,"round":0,"pomodoro":null}],"nextId":8}'
}
$Picture = "wallpapers\my-picture.png"
# What a new version may write differently or leave out: its own mark for the settings' format. A
# setting that a version drops on purpose goes here too, with the reason.
$MayChange = @("configVersion")

# ---- Reading what Lens keeps -------------------------------------------------------------------
$ConfigFile = Join-Path $DataDir "config.json"
function Read-Json([string]$path) {
  for ($try = 1; ; $try++) {
    try { return , (Get-Content $path -Raw -Encoding UTF8 | ConvertFrom-Json -NoEnumerate -Depth 100) }
    catch { if ($try -ge 5) { throw }; Start-Sleep -Milliseconds 400 }   # being written right now
  }
}
function Write-Text([string]$path, [string]$text) { [IO.File]::WriteAllText($path, $text, [Text.UTF8Encoding]::new($false)) }
# Every value by its path: "dock.iconSize", "dock.pinnedApps[0].id", "dock.pinnedApps[]" for how many
# entries a list has, and "dock.iconSizes{}" for a group, which can be empty.
function Values($node, [string]$path = "") {
  $all = [ordered]@{}
  $inside = [ordered]@{}
  if ($node -is [Management.Automation.PSCustomObject]) {   # [pscustomobject] would take lists too
    if ($path) { $all["${path}{}"] = "" }
    foreach ($p in $node.PSObject.Properties) { $inside[$(if ($path) { "$path.$($p.Name)" } else { $p.Name })] = $p.Value }
  } elseif ($node -is [array]) {
    $all["$path[]"] = "$($node.Count)"
    for ($i = 0; $i -lt $node.Count; $i++) { $inside["$path[$i]"] = $node[$i] }
  } else { $all[$path] = ConvertTo-Json -InputObject $node -Compress }
  foreach ($k in $inside.Keys) { $deep = Values $inside[$k] $k; foreach ($d in $deep.Keys) { $all[$d] = $deep[$d] } }
  return $all
}
# The same value, whether written 0.72 or 0.7200000286102295 (Lens keeps some numbers as 32-bit).
function Same([string]$a, [string]$b) {
  if ($a -ceq $b) { return $true }
  $x = 0.0; $y = 0.0; $c = [Globalization.CultureInfo]::InvariantCulture; $n = [Globalization.NumberStyles]::Float
  return [double]::TryParse($a, $n, $c, [ref]$x) -and [double]::TryParse($b, $n, $c, [ref]$y) -and [math]::Abs($x - $y) -lt 1e-5
}
# What is gone or different in $now, one line each.
function Lost($was, $now, [string[]]$except = @()) {
  foreach ($k in $was.Keys) {
    if ($except -contains $k) { continue }
    if (-not $now.Contains($k)) { "$k is gone (was $($was[$k]))" }
    elseif (-not (Same $was[$k] $now[$k])) { "$k was $($was[$k]), is $($now[$k])" }
  }
}
# Everything in Lens's folder: a settings file by its values, any other file by its size.
function Read-Kept {
  $kept = [ordered]@{}
  foreach ($f in Get-ChildItem $DataDir -Recurse -File | Sort-Object FullName) {
    $name = [IO.Path]::GetRelativePath($DataDir, $f.FullName)
    $kept[$name] = [ordered]@{ size = "$($f.Length)" }
    if ($f.Extension -eq ".json") { try { $kept[$name] = Values (Read-Json $f.FullName) } catch { } }
  }
  return $kept
}
function Set-Choice($config, [string]$path, $value) {
  $parts = $path.Split("."); $node = $config
  for ($i = 0; $i -lt $parts.Count - 1; $i++) { $node = $node.($parts[$i]) }
  if (-not $node -or -not $node.PSObject.Properties[$parts[-1]]) { return $false }   # the older version doesn't have it
  $node.($parts[-1]) = $value
  return $true
}

# ---- The setup's window ------------------------------------------------------------------------
Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class SetupWindow {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr p, EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetDlgItem(IntPtr h, int id);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, StringBuilder l, uint how, uint ms, out IntPtr r);
  static string Text(IntPtr h) {
    var s = new StringBuilder(2048); IntPtr r;
    SendMessageTimeout(h, 0x000D, (IntPtr)s.Capacity, s, 2, 2000, out r); // WM_GETTEXT, given up on a window that hangs
    return s.ToString().Replace("\r", " ").Replace("\n", " ").Trim();
  }
  // The program's dialogs on screen: the wizard, and any question in front of it.
  public static IntPtr[] Dialogs(int program) {
    var found = new List<IntPtr>();
    EnumWindows((h, l) => {
      uint pid; GetWindowThreadProcessId(h, out pid);
      var c = new StringBuilder(64); GetClassName(h, c, 64);
      if (pid == (uint)program && IsWindowVisible(h) && c.ToString() == "#32770") found.Add(h);
      return true;
    }, IntPtr.Zero);
    return found.ToArray();
  }
  // Only the wizard has both a Next (1) and a Back (3).
  public static bool IsWizard(IntPtr h) { return GetDlgItem(h, 1) != IntPtr.Zero && GetDlgItem(h, 3) != IntPtr.Zero; }
  public static bool CanPress(IntPtr h, int id) { var b = GetDlgItem(h, id); return b != IntPtr.Zero && IsWindowVisible(b) && IsWindowEnabled(b); }
  public static void Press(IntPtr h, int id) { PostMessage(h, 0x0111, (IntPtr)id, GetDlgItem(h, id)); } // WM_COMMAND
  public static string[] Words(IntPtr h) {
    var lines = new List<string>();
    EnumChildWindows(h, (c, l) => { if (IsWindowVisible(c)) { var t = Text(c); if (t != "") lines.Add(t); } return true; }, IntPtr.Zero);
    return lines.ToArray();
  }
}
"@

# ---- The two ways to update --------------------------------------------------------------------
function Update-InApp {
  # win_update::restart_to_update gives the desktop back and ends Lens. No arguments after /ARGS:
  # the older Lens was started without any.
  Run-Bounded "app: quitting the older Lens" (Join-Path $InstallDir $Exe) @("--quit") 60
  Run-Bounded "app: the setup, as the updater runs it" $Setup @("/P", "/UPDATE", "/R", "/ARGS")
}

function Update-ByHand {
  $p = Start-Process -FilePath $Setup -PassThru
  $script:asked = @()
  # Waits for the wizard to show a page with $expect in its words and a button that can be pressed.
  # A question in front of it is written down and gets its first button.
  function Page([string]$expect, [int]$seconds) {
    $script:wizard = [IntPtr]::Zero; $script:words = "no page"; $script:there = $false
    $null = Wait-Until {
      foreach ($d in [SetupWindow]::Dialogs($p.Id)) {
        if ([SetupWindow]::IsWizard($d)) {
          $script:wizard = $d
          $script:words = ([SetupWindow]::Words($d)) -join " / "
          $script:there = $script:words -match $expect -and [SetupWindow]::CanPress($d, 1)
        } else {
          $script:asked += ([SetupWindow]::Words($d)) -join " / "
          Shot "hand-question-$($script:asked.Count)"
          foreach ($id in 1, 6, 2) { if ([SetupWindow]::CanPress($d, $id)) { [SetupWindow]::Press($d, $id); break } }
          Start-Sleep -Milliseconds 800
        }
      }
      $script:there
    } $seconds
    return $script:there
  }
  function Press-Next { if ($script:wizard -ne [IntPtr]::Zero) { [SetupWindow]::Press($script:wizard, 1) } }
  Check "hand: the setup opens on its Welcome page" (Page "Welcome to" 60) $script:words
  Shot "hand-1-welcome"
  Press-Next
  $folder = Page "Choose Install Location" 30
  Check "hand: Next goes to the folder page, with no question about the version there" $folder $script:words
  Shot "hand-2-folder"
  if (-not $folder) { Press-Next; $null = Page "Choose Install Location" 120 }   # past the page in between
  Press-Next   # Install
  Check "hand: it installs" (Page "Installation Complete" 180) $script:words
  Shot "hand-3-installed"
  Press-Next
  Check "hand: the last page offers to run Lens" (Page "Run " 30) $script:words
  Shot "hand-4-finish"
  Press-Next   # Finish
  $ended = $p.WaitForExit(60000)
  Check "hand: the setup closes" $ended
  if (-not $ended) { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue }
  Check "hand: it asked nothing on the way" ($script:asked.Count -eq 0) ($script:asked -join " | ")
}

# ---- The test ----------------------------------------------------------------------------------
function Version-Here { (Get-ItemProperty $UninstKey -ErrorAction SilentlyContinue).DisplayVersion }
$Wanted = (Get-Item $Setup).VersionInfo.ProductVersion
function Dock-Shown([int]$seconds) { Wait-Until { WindowShown "Lens Dock" } $seconds }
function At-SignIn { (Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run" -ErrorAction SilentlyContinue).LensUI }

foreach ($way in $Ways) {
  Write-Host "== $way" -ForegroundColor Cyan
  $windows = Join-Path $Out "$way-windows-before.json"
  & $PsExe -NoProfile -ExecutionPolicy Bypass -File $Probe snapshot $windows

  Write-Host "-- the older version, set up"
  Run-Bounded "${way}: install the older version" $From @("/S")
  $old = Version-Here
  Check "${way}: the older version starts" (Start-Lens) "$old"
  Check "${way}: it writes its settings" (Wait-Until { Test-Path $ConfigFile } 60)
  # Up before it is asked to quit: a Lens that is still starting doesn't hear it (guardian/handback.rs).
  Check "${way}: its first-run setup comes on screen" (Wait-Until { WindowShown "Lens setup" } 90)
  Start-Sleep -Seconds 5
  Run-Bounded "${way}: quitting it" (Join-Path $InstallDir $Exe) @("--quit") 60
  $null = Wait-Until { -not (Running) } 15
  $config = Read-Json $ConfigFile
  $defaults = Values $config
  $set = @(foreach ($k in $Choices.Keys) { if (Set-Choice $config $k $Choices[$k]) { $k } })
  $config.dock.pinnedApps = @($config.dock.pinnedApps | Where-Object { $_.id -ne "notepad" }) +
    [pscustomobject]@{ id = "my-tool"; name = "My tool"; path = "C:\Windows\System32\charmap.exe"; iconHint = "folder" }
  $config.onboardingCompleted = $true
  $config.setupSeenVersion = "$old"
  $chosen = Values $config
  # A switch that is on by default is worth having here too: what could go wrong switches it off.
  $plain = @($set | Where-Object { $Choices[$_] -isnot [bool] -and (Same $defaults[$_] $chosen[$_]) })
  Check "${way}: every choice but the switches differs from the default" ($plain.Count -eq 0) ($plain -join ", ")
  Check "${way}: the older version knows at least 35 of them" ($set.Count -ge 35) "$($set.Count) of $($Choices.Count)"
  Write-Text $ConfigFile (ConvertTo-Json -InputObject $config -Depth 100)
  foreach ($f in $Files.Keys) { Write-Text (Join-Path $DataDir $f) $Files[$f] }
  New-Item -ItemType Directory -Force -Path (Join-Path $DataDir "wallpapers") | Out-Null
  Add-Type -AssemblyName System.Drawing
  $png = [System.Drawing.Bitmap]::new(640, 360)
  for ($x = 0; $x -lt 640; $x += 8) { for ($y = 0; $y -lt 360; $y += 8) { $png.SetPixel($x, $y, [System.Drawing.Color]::FromArgb(255, $x % 256, $y % 256, 120)) } }
  $png.Save((Join-Path $DataDir $Picture), [System.Drawing.Imaging.ImageFormat]::Png); $png.Dispose()
  $drawn = (Get-FileHash (Join-Path $DataDir $Picture)).Hash

  Write-Host "-- the older version, in use"
  Check "${way}: it starts with the choices" (Start-Lens)
  Check "${way}: its Dock comes on screen" (Dock-Shown 90)
  Start-Sleep -Seconds 15
  Shot "$way-older"
  $taskbarHidden = -not (TaskbarVisible)
  $kept = Read-Kept
  $dropped = @(Lost $chosen $kept["config.json"])
  Check "${way}: the older version took every choice" ($dropped.Count -eq 0) ($dropped -join "; ")
  $web = Join-Path $env:LOCALAPPDATA "com.lens.ui\EBWebView"
  $webFrom = if (Test-Path $web) { (Get-Item $web).CreationTimeUtc } else { $null }

  Write-Host "-- the update"
  if ($way -eq "app") { Update-InApp } else { Update-ByHand }
  $new = Version-Here
  Check "${way}: the new version is installed" ($new -and $new -eq $Wanted) "$old to $new, the setup is $Wanted"
  Check "${way}: it starts by itself" (Wait-Until { Running } 60)
  $running = @(Get-Process -Name "lens-ui" -ErrorAction SilentlyContinue | ForEach-Object { $_.Path } | Sort-Object -Unique)
  $fileVersion = if ($running) { (Get-Item $running[0]).VersionInfo.ProductVersion } else { "" }
  Check "${way}: the Lens that runs is the new one" ($running.Count -eq 1 -and $fileVersion -eq $new) "$($running -join ', ') $fileVersion"
  Check "${way}: its Dock comes on screen" (Dock-Shown 90)
  Start-Sleep -Seconds 15
  Shot "$way-newer"
  Check "${way}: it is still running" (Running)
  if ($taskbarHidden) { Check "${way}: the Windows taskbar is hidden again, as chosen" (-not (TaskbarVisible)) }
  Check "${way}: it starts with Windows, as chosen" ("$(At-SignIn)".Contains((Join-Path $InstallDir $Exe))) (At-SignIn)
  # Read once it has quit, so nothing is still waiting to be written.
  Run-Bounded "${way}: quitting the new version" (Join-Path $InstallDir $Exe) @("--quit") 60
  $null = Wait-Until { -not (Running) } 15

  Write-Host "-- what is left of the choices"
  $after = Read-Kept
  $lost = @(Lost $kept["config.json"] $after["config.json"] $MayChange)
  Check "${way}: every setting is as it was ($($kept['config.json'].Count))" ($lost.Count -eq 0) ($lost -join "; ")
  foreach ($f in $Files.Keys) {
    $lost = if ($after.Contains($f)) { @(Lost $kept[$f] $after[$f]) } else { @("the file is gone") }
    Check "${way}: $f is as it was ($($kept[$f].Count) values)" ($lost.Count -eq 0) ($lost -join "; ")
  }
  $now = if (Test-Path (Join-Path $DataDir $Picture)) { (Get-FileHash (Join-Path $DataDir $Picture)).Hash } else { "gone" }
  Check "${way}: the wallpaper picture is the same file" ($now -eq $drawn) $now
  if ($webFrom) { Check "${way}: what Lens's pages keep is still there" ((Test-Path $web) -and (Get-Item $web).CreationTimeUtc -eq $webFrom) $web }
  # These two are there only while Lens has the Windows taskbar hidden, or desktop icons moved aside.
  $gone = @($kept.Keys | Where-Object { "taskbar-autohide.json", "icon_room.json" -notcontains $_ -and -not $after.Contains($_) })
  Check "${way}: no file of the older version is gone" ($gone.Count -eq 0) ($gone -join ", ")
  # Lens keeps such a copy of a settings file it can't use (config.rs, keep/file.rs), and goes on with
  # the last good one or without what was in it.
  $unread = @($after.Keys | Where-Object { $_ -match "\.unreadable" -and -not $kept.Contains($_) })
  Check "${way}: the new version could use every file" ($unread.Count -eq 0) ($unread -join ", ")
  foreach ($f in $kept.Keys) {
    if ($f -eq "config.json" -or $Files.Contains($f) -or -not $f.EndsWith(".json") -or -not $after.Contains($f)) { continue }
    $other = @(Lost $kept[$f] $after[$f] | ForEach-Object { ($_ -split " ")[0] })
    if ($other) { Write-Host "   also changed, in ${f}: $($other -join ', ')" }
  }

  if ($way -eq $Ways[-1]) {
    Write-Host "-- a start with no settings"
    # A setting that the new version renamed or dropped stays in the file, so it reads as kept. The
    # file that Lens writes when there is none has every setting it knows. A list counts as one
    # ("dock.pinnedApps[]"), without what is in it.
    Move-Item $ConfigFile "$ConfigFile.kept"
    $null = Start-Lens
    $null = Wait-Until { WindowShown "Lens setup" } 90   # as above: up before it is asked to quit
    Start-Sleep -Seconds 5
    Run-Bounded "${way}: quitting it" (Join-Path $InstallDir $Exe) @("--quit") 60
    $null = Wait-Until { -not (Running) } 15
    $known = if (Test-Path $ConfigFile) { Values (Read-Json $ConfigFile) } else { @{} }
    $unknown = @($defaults.Keys | Where-Object { $_ -notmatch "\[\d" -and $MayChange -notcontains $_ -and -not $known.Contains($_) })
    Check "${way}: the new version knows every setting of the older one" ($unknown.Count -eq 0) ($unknown -join ", ")
    Move-Item "$ConfigFile.kept" $ConfigFile -Force
  }

  Write-Host "-- without Lens again"
  Remove-Item $UninstLog -Force -ErrorAction SilentlyContinue
  Start-Process -FilePath (Join-Path $InstallDir "uninstall.exe") -ArgumentList "/S" | Out-Null
  Check "${way}: the new version uninstalls" (Wait-Until { -not (Test-Path $UninstKey) -and -not (Test-Path (Join-Path $InstallDir $Exe)) } 120)
  $undone = if (Wait-Until { Test-Path $UninstLog } 10) { Get-Content $UninstLog -Raw } else { "" }
  Check "${way}: it undoes what the older version changed" ($undone -and $undone -notmatch "\[FAILED\]") $UninstLog
  if ($undone) { Copy-Item $UninstLog (Join-Path $Out "$way-uninstall.log") }
  Check "${way}: nothing starts Lens with Windows any more" (-not (At-SignIn)) (At-SignIn)
  & $PsExe -NoProfile -ExecutionPolicy Bypass -File $Probe compare $windows
  Check "${way}: Windows is as it was before the older version" ($LASTEXITCODE -eq 0)
  # Lens's own folders and key, all from this test (looked for at the top), so the next way starts clean.
  Copy-Item $DataDir (Join-Path $Out "$way-appdata") -Recurse -Force
  Start-Sleep -Seconds 3
  Remove-Item (@($UserDataDirs) + $InstallDir + "HKCU:\Software\LensUI") -Recurse -Force -ErrorAction SilentlyContinue
}

Finish "Update test: $old to $new"

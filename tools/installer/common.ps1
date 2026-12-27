# What the installer tests share (smoke.ps1 and update.ps1 read it in with `.`): where Lens puts
# things, the checks and their results, and starting and closing Lens. Both have $Setup and $Out.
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

# The end of a test: results.csv, the table in the run's summary, and exit code 1 if a check failed.
function Finish([string]$title, [string[]]$notes = @()) {
  $results | Export-Csv (Join-Path $Out "results.csv") -NoTypeInformation
  $failed = @($results | Where-Object { -not $_.Ok })
  if ($env:GITHUB_STEP_SUMMARY) {
    $md = @("## $title", "", "| Check | Result | Detail |", "|---|---|---|")
    $md += $results | ForEach-Object { "| $($_.Check) | $(if ($_.Ok) { 'pass' } else { '**FAIL**' }) | $($_.Detail -replace '\|','/') |" }
    $md += @("") + $notes
    $md -join "`n" | Add-Content $env:GITHUB_STEP_SUMMARY
  }
  Write-Host ""
  Write-Host ("{0} checks, {1} failed" -f $results.Count, $failed.Count)
  exit [int]($failed.Count -gt 0)
}

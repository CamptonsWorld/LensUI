# Lens Live: brings new commits on the followed branch into this folder, once a minute, while
# Lens Live runs. The dev server shows interface changes at once. When the program itself changed,
# the commits wait until GitHub has built it (live-exe.ps1), then Lens restarts into it. Only
# fast-forwards: a folder with local commits or edits is left alone and the reason goes in .dev\live-pull.log. Started by Lens-Live.bat (docs/plans/lens-live.md).
param(
    [Parameter(Mandatory = $true)][string]$Repo,
    [Parameter(Mandatory = $true)][string]$Branch,
    [int]$Every = 60
)
$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $Repo
$dev = Join-Path $Repo '.dev'
New-Item -ItemType Directory -Force -Path $dev | Out-Null
$log = Join-Path $dev 'live-pull.log'
$pidFile = Join-Path $dev 'live-pull.pid'
$waiting = ''

function Log([string]$m) { "$(Get-Date -Format s) $m" | Add-Content -LiteralPath $log }
# A game, a full-screen video or a presentation is up: Windows' own test for holding notifications.
function FullScreenUp {
    try {
        if (-not ('LensLive.Shell' -as [type])) {
            Add-Type -Namespace LensLive -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int state);' -ErrorAction Stop
        }
        $state = 0
        if ([LensLive.Shell]::SHQueryUserNotificationState([ref]$state) -ne 0) { return $false }
        return $state -in 2, 3, 4
    } catch { return $false }
}
function DevServerUp { [bool](Get-NetTCPConnection -LocalPort 1420 -State Listen -ErrorAction SilentlyContinue) }

# One follower per folder: a new Lens Live replaces the last one's. The saved number is only a hint,
# as Windows gives numbers out again: the process is stopped only when it is a PowerShell running
# this folder's live-pull.ps1 (docs/SAFETY_STANDARDS.md S3).
function Test-Follower($process, [string]$folder) {
    if (-not $process -or $process.Name -notmatch '^(powershell|pwsh)\.exe$' -or -not $process.CommandLine) { return $false }
    $script = $folder.TrimEnd('\') + '\tools\live\live-pull.ps1'
    $process.CommandLine.IndexOf($script, [StringComparison]::OrdinalIgnoreCase) -ge 0
}
if (Test-Path -LiteralPath $pidFile) {
    $old = (Get-Content -LiteralPath $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1) -as [int]
    if ($old -and $old -ne $PID) {
        $running = Get-CimInstance Win32_Process -Filter "ProcessId=$old" -ErrorAction SilentlyContinue
        if (Test-Follower $running $Repo) { Stop-Process -Id $old -Force -ErrorAction SilentlyContinue }
    }
}
Set-Content -LiteralPath $pidFile -Value $PID
Log "Following origin/$Branch every $Every s."

$seen = $false
$down = 0
while ($true) {
    Start-Sleep -Seconds $Every
    # Stop once Lens Live has been closed for five checks in a row.
    if (DevServerUp) { $seen = $true; $down = 0 }
    elseif ($seen) {
        $down++
        if ($down -ge 5) { Log 'Lens Live is closed; stopping.'; break }
    }
    elseif ((Get-Date) - (Get-Process -Id $PID).StartTime -gt [TimeSpan]::FromMinutes(45)) {
        Log 'Lens Live never started; stopping.'; break
    }

    git fetch origin $Branch --quiet 2>$null
    if ($LASTEXITCODE -ne 0) { Log "Couldn't reach GitHub; trying again in a minute."; continue }
    $head = (git rev-parse HEAD).Trim()
    $remote = (git rev-parse "origin/$Branch").Trim()
    if ($head -eq $remote) { continue }
    git merge-base --is-ancestor HEAD "origin/$Branch"
    if ($LASTEXITCODE -ne 0) { Log "Not pulling: this folder has commits origin/$Branch doesn't (or the branch was rewritten)."; continue }
    if (git status --porcelain --untracked-files=no) { Log 'Not pulling: this folder has local edits.'; continue }

    $lock = git diff --name-only $head $remote -- bun.lock
    # Interface and program move together: an interface that calls what this program doesn't have yet
    # would only show errors.
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'live-exe.ps1') -Repo $Repo -Commit $remote | Out-Null
    if ($LASTEXITCODE -ne 0) {
        $why = if ($LASTEXITCODE -eq 2) { 'GitHub is still building its program (or that build failed)' } else { "its program couldn't be downloaded" }
        if ($waiting -ne "$remote$why") { Log "$($remote.Substring(0, 8)) waits: $why."; $waiting = "$remote$why" }
        continue
    }
    $program = Test-Path -LiteralPath (Join-Path $dev 'live-next\lens-ui.exe')
    if ($program -and (FullScreenUp)) {
        # The restart takes the Dock and Top Bar away for a moment: not in the middle of a game.
        if ($waiting -ne "$remote-game") { Log "$($remote.Substring(0, 8)) waits: something is full screen."; $waiting = "$remote-game" }
        continue
    }
    git merge --ff-only --quiet "origin/$Branch"
    if ($LASTEXITCODE -ne 0) { Log 'The fast-forward failed; trying again in a minute.'; continue }
    $note = if ($program) { ' New program: Lens restarts into it.' } else { ' Interface only: shows up at once.' }
    Log "Pulled $($head.Substring(0, 8))..$($remote.Substring(0, 8)).$note"
    if ($lock) {
        bun install 2>&1 | Out-Null
        Copy-Item -LiteralPath (Join-Path $Repo 'bun.lock') -Destination (Join-Path $dev 'bun.lock.installed') -Force
        Log 'Installed changed dependencies (bun.lock changed).'
    }
    if ($program) {
        # live-run.ps1 sees this note when Lens has quit, puts the new program in place and starts it
        # within a second. So note which processes are the old Lens first: anything newer is the new
        # one and must be left alone. Never the tools of other apps.
        $exe = Join-Path $Repo 'src-tauri\target\release\lens-ui.exe'
        $oldLens = @(Get-CimInstance Win32_Process -Filter "Name='lens-ui.exe'" |
            Where-Object { $_.ExecutablePath -eq $exe -and $_.CommandLine -notmatch '--mcp-stdio|--cli|--lens-guardian|--quit|--give-windows-back|chrome-extension://|--native-host|com\.lensui\.bridge\.firefox\.json' })
        Set-Content -LiteralPath (Join-Path $dev 'live-swap') -Value $remote -Encoding ascii
        & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Repo 'tools\dev\quit-lens.ps1') | Out-Null
        foreach ($p in $oldLens) {
            # It didn't quit when asked: end it. The guardian puts Windows back.
            $still = Get-CimInstance Win32_Process -Filter "ProcessId=$($p.ProcessId)"
            if ($still -and $still.CreationDate -eq $p.CreationDate) {
                Log "Lens (process $($p.ProcessId)) didn't quit when asked; ending it."
                Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
            }
        }
    }
    if (git diff --name-only $head $remote -- tools/live/live-pull.ps1) {
        # This script itself changed: the new one takes over (it ends this one by its pid file).
        Log 'The follower itself changed; starting the new one.'
        Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"", '-Repo', "`"$Repo`"", '-Branch', "`"$Branch`"", '-Every', $Every
        exit 0
    }
}
Remove-Item -LiteralPath $pidFile -ErrorAction SilentlyContinue

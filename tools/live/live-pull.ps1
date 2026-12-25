# Lens Live: brings new commits on the followed branch into this folder, once a minute, while
# Lens Live runs. Vite shows interface changes at once; `tauri dev` rebuilds and restarts Lens
# when Rust changed. Only fast-forwards: a folder with local commits or edits is left alone and
# the reason goes in .dev\live-pull.log. Started by Lens-Live.bat (docs/plans/lens-live.md).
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

function Log([string]$m) { "$(Get-Date -Format s) $m" | Add-Content -LiteralPath $log }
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
    # Stop once Lens Live has been closed for five checks in a row (a Rust rebuild takes the dev
    # server down for less than that).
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
    $rust = git diff --name-only $head $remote -- src-tauri
    git merge --ff-only --quiet "origin/$Branch"
    if ($LASTEXITCODE -ne 0) { Log 'The fast-forward failed; trying again in a minute.'; continue }
    $note = if ($rust) { ' Rust changed: Lens Live rebuilds and restarts by itself.' } else { ' Interface only: shows up at once.' }
    Log "Pulled $($head.Substring(0, 8))..$($remote.Substring(0, 8)).$note"
    if ($lock) {
        bun install 2>&1 | Out-Null
        Copy-Item -LiteralPath (Join-Path $Repo 'bun.lock') -Destination (Join-Path $dev 'bun.lock.installed') -Force
        Log 'Installed changed dependencies (bun.lock changed).'
    }
}
Remove-Item -LiteralPath $pidFile -ErrorAction SilentlyContinue

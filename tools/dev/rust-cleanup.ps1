# Lens Rust cleanup (docs/plans/lens-live.md section 7): keeps CAMPTOP's disk from filling with Rust
# build folders. Every worktree used to keep its own src-tauri\target (2-27 GB each).
#
#   rust-cleanup.ps1                 report only: what would go, and how much it frees
#   rust-cleanup.ps1 -Apply          do it
#   rust-cleanup.ps1 -Apply -OnlyIfBelowGb 30    do it only when C: has under 30 GB free
#
# Rules (nothing that isn't rebuildable or already on GitHub is ever deleted):
#   * A worktree whose commit is already in origin/main or an origin/release/* branch, with no
#     local edits or untracked files, and untouched for -IdleHours: the worktree is removed
#     (`git worktree remove`; its branch stays).
#   * Any other worktree untouched for -IdleHours: only its build folders go (src-tauri\target,
#     src-tauri\lens-dwm-hook\target). Code, edits and node_modules stay.
#   * A worktree a running Lens was started from, a Lens Live folder, the folder this runs from
#     and the main clone are never touched.
#   * The shared build folder (%USERPROFILE%\.lens-target, CLAUDE.md) is emptied when it is over
#     -SharedMaxGb and nothing has built into it for -IdleHours.
param(
    [string]$Repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path,
    [int]$IdleHours = 24,
    [switch]$Apply,
    [int]$OnlyIfBelowGb = 0,
    [int]$SharedMaxGb = 40,
    [int]$WarnBelowGb = 30
)
$ErrorActionPreference = 'Continue'

function FreeGb([string]$path) {
    $root = [IO.Path]::GetPathRoot((Resolve-Path $path).Path)
    [math]::Round((New-Object IO.DriveInfo $root).AvailableFreeSpace / 1GB, 1)
}
function SizeGb([string]$dir) {
    if (-not (Test-Path -LiteralPath $dir)) { return 0 }
    $line = robocopy $dir 'NUL' /L /S /NJH /BYTES /NC /NDL /NFL /XJ /R:0 /W:0 | Select-String '^\s*Bytes\s*:' | Select-Object -First 1
    if (-not $line) { return 0 }
    $total = ($line.ToString() -split '\s+' | Where-Object { $_ -match '^\d+$' } | Select-Object -First 1)
    [math]::Round([double]$total / 1GB, 1)
}
function LastTouched([string]$wt) {
    $times = @()
    $gitdir = (git -C $wt rev-parse --absolute-git-dir 2>$null)
    if ($gitdir) {
        $idx = Join-Path $gitdir 'index'
        if (Test-Path -LiteralPath $idx) { $times += (Get-Item -LiteralPath $idx).LastWriteTime }
    }
    $commit = (git -C $wt log -1 --format=%ct 2>$null)
    if ($commit) { $times += [DateTimeOffset]::FromUnixTimeSeconds([int64]$commit).LocalDateTime }
    foreach ($p in 'src-tauri\target\debug', 'src-tauri\target\release', 'node_modules\.cache', '.dev') {
        $d = Join-Path $wt $p
        if (Test-Path -LiteralPath $d) { $times += (Get-Item -LiteralPath $d).LastWriteTime }
    }
    if (-not $times) { return [datetime]::MinValue }
    ($times | Measure-Object -Maximum).Maximum
}

$free = FreeGb $Repo
Write-Host "[cleanup] $free GB free on $([IO.Path]::GetPathRoot($Repo))"
if ($OnlyIfBelowGb -gt 0 -and $free -ge $OnlyIfBelowGb) { exit 0 }

git -C $Repo fetch origin --prune --quiet 2>$null
$bases = @('origin/main') + @(git -C $Repo for-each-ref --format='%(refname:short)' 'refs/remotes/origin/release/*')
$here = (Resolve-Path $Repo).Path.TrimEnd('\')
$mainClone = (Split-Path -Parent ((git -C $Repo rev-parse --path-format=absolute --git-common-dir) -replace '/', '\')).TrimEnd('\')
$running = @(Get-Process -Name 'lens-ui' -ErrorAction SilentlyContinue | Where-Object { $_.Path } | ForEach-Object { $_.Path })
$cutoff = (Get-Date).AddHours(-$IdleHours)

$worktrees = @()
foreach ($line in (git -C $Repo worktree list --porcelain)) {
    if ($line -like 'worktree *') { $worktrees += ($line.Substring(9) -replace '/', '\').TrimEnd('\') }
}

$plan = @()
foreach ($wt in $worktrees) {
    if (-not (Test-Path -LiteralPath $wt)) { continue }
    if ($wt -ieq $here -or $wt -ieq $mainClone) { continue }
    if (Test-Path -LiteralPath (Join-Path $wt '.dev\live-pull.log')) { continue } # a Lens Live folder
    if ($running | Where-Object { $_.StartsWith($wt + '\', [StringComparison]::OrdinalIgnoreCase) }) { continue }
    $touched = LastTouched $wt
    if ($touched -gt $cutoff) { continue }
    $targets = @('src-tauri\target', 'src-tauri\lens-dwm-hook\target') | ForEach-Object { Join-Path $wt $_ } | Where-Object { Test-Path -LiteralPath $_ }
    $dirty = [bool](git -C $wt status --porcelain 2>$null)
    $merged = $false
    foreach ($b in $bases) { git -C $wt merge-base --is-ancestor HEAD $b 2>$null; if ($LASTEXITCODE -eq 0) { $merged = $true; break } }
    if ($merged -and -not $dirty) {
        $plan += [pscustomobject]@{ Action = 'remove worktree'; Path = $wt; Gb = (SizeGb $wt); Idle = $touched }
    } elseif ($targets) {
        $gb = ($targets | ForEach-Object { SizeGb $_ } | Measure-Object -Sum).Sum
        if ($gb -gt 0) { $plan += [pscustomobject]@{ Action = 'clear build folders'; Path = $wt; Gb = $gb; Idle = $touched; Targets = $targets } }
    }
}

$shared = Join-Path $env:USERPROFILE '.lens-target'
if (Test-Path -LiteralPath $shared) {
    $sgb = SizeGb $shared
    $stouch = (Get-ChildItem -LiteralPath $shared -Directory -ErrorAction SilentlyContinue | Measure-Object LastWriteTime -Maximum).Maximum
    if ($sgb -gt $SharedMaxGb -and $stouch -lt $cutoff) {
        $plan += [pscustomobject]@{ Action = 'empty shared build folder'; Path = $shared; Gb = $sgb; Idle = $stouch; Targets = @($shared) }
    }
}

if (-not $plan) { Write-Host '[cleanup] Nothing to clean.' }
$plan | Sort-Object Gb -Descending | Format-Table Action, Gb, Idle, Path -AutoSize | Out-String -Width 200 | Write-Host
$sum = ($plan | Measure-Object Gb -Sum).Sum
if (-not $Apply) {
    if ($plan) { Write-Host "[cleanup] Would free about $sum GB. Run with -Apply to do it." }
} else {
    foreach ($p in $plan) {
        if ($p.Action -eq 'remove worktree') {
            git -C $Repo worktree remove $p.Path 2>&1 | Write-Host
            if ($LASTEXITCODE -ne 0) { Write-Host "[cleanup] Kept $($p.Path): git wouldn't remove it." }
        } else {
            foreach ($t in $p.Targets) { Remove-Item -LiteralPath $t -Recurse -Force -ErrorAction SilentlyContinue }
        }
    }
    git -C $Repo worktree prune 2>$null
    Write-Host "[cleanup] Done. $(FreeGb $Repo) GB free now."
}
$after = FreeGb $Repo
if ($after -lt $WarnBelowGb) {
    Write-Host "[cleanup] Warning: only $after GB free. A Lens release build needs about 8 GB; worktree builds share $shared." -ForegroundColor Yellow
    exit 2
}

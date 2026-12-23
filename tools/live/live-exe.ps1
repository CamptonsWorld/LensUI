# Lens Live: gets the program a commit needs (docs/plans/lens-live.md section 4). GitHub compiles it
# (.github/workflows/live-build.yml); this downloads it into .dev\live-next, and live-run.ps1 puts
# it in place the next time Lens starts. Nothing is compiled on this PC.
#
# Only takes a program built by that workflow from a push to this repository, never one from a
# pull request.
#
# Exit code 0: ready (in place, or waiting in .dev\live-next). 2: not built yet. 1: failed.
param(
    [Parameter(Mandatory = $true)][string]$Repo,
    [Parameter(Mandatory = $true)][string]$Commit,
    [int]$WaitMinutes = 0
)
$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $Repo
$slug = 'CamptonsWorld/LensUI'
$dev = Join-Path $Repo '.dev'
$next = Join-Path $dev 'live-next'
$exe = Join-Path $Repo 'src-tauri\target\release\lens-ui.exe'
New-Item -ItemType Directory -Force -Path $dev | Out-Null

function Read-Key([string]$path) {
    if (Test-Path -LiteralPath $path) { "$(Get-Content -LiteralPath $path -TotalCount 1)".Trim() } else { '' }
}

# Some shells make bun print a line of its own first: the key is the last line.
$key = "$(bun tools/live/live-key.mjs $Commit | Select-Object -Last 1)".Trim()
if ($key -notmatch '^[0-9a-f]{16}$') { Write-Host "[Lens Live] Couldn't work out which program $Commit needs."; exit 1 }
if ((Test-Path -LiteralPath $exe) -and (Read-Key (Join-Path $dev 'live-exe.key')) -eq $key) {
    # A newer one that was fetched but never started is not wanted any more.
    if (Test-Path -LiteralPath $next) { Remove-Item -LiteralPath $next -Recurse -Force -ErrorAction SilentlyContinue }
    exit 0
}
if ((Read-Key (Join-Path $next 'key')) -eq $key) { exit 0 }
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { Write-Host '[Lens Live] The GitHub command line tool (gh) is needed to get the program.'; exit 1 }

$name = "lens-live-$key"
$until = (Get-Date).AddMinutes($WaitMinutes)
$said = $false
$run = $null
while (-not $run) {
    $json = gh api "repos/$slug/actions/artifacts?name=$name&per_page=20" 2>$null
    if ($LASTEXITCODE -eq 0 -and $json) {
        foreach ($a in @((($json -join "`n") | ConvertFrom-Json).artifacts)) {
            if (-not $a -or $a.expired) { continue }
            if ($a.workflow_run.head_repository_id -ne $a.workflow_run.repository_id) { continue }
            $rj = gh api "repos/$slug/actions/runs/$($a.workflow_run.id)" 2>$null
            if ($LASTEXITCODE -ne 0) { continue }
            $r = ($rj -join "`n") | ConvertFrom-Json
            if ($r.event -eq 'push' -and $r.path -like '.github/workflows/live-build.yml*' -and $r.conclusion -eq 'success') { $run = $r.id; break }
        }
    }
    if ($run) { break }
    if ((Get-Date) -ge $until) { exit 2 }
    if (-not $said) { Write-Host '[Lens Live] GitHub is still building this version. Waiting for it; your current Lens keeps running...'; $said = $true }
    Start-Sleep -Seconds 30
}

$tmp = Join-Path $dev 'live-download'
if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force }
Write-Host '[Lens Live] Downloading the program GitHub built...'
gh run download $run --repo $slug --name $name --dir $tmp
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath (Join-Path $tmp 'lens-ui.exe'))) { Write-Host '[Lens Live] The download failed.'; exit 1 }
Set-Content -LiteralPath (Join-Path $tmp 'key') -Value $key -Encoding ascii
if (Test-Path -LiteralPath $next) { Remove-Item -LiteralPath $next -Recurse -Force }
Move-Item -LiteralPath $tmp -Destination $next
exit 0

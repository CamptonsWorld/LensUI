# Lens Live: runs the dev server (the interface) and the Lens program GitHub built, without a window
# to close by accident. Started by Lens-Live.bat; ends when Lens is quit. docs/plans/lens-live.md.
#   * live-pull.ps1 leaves .dev\live-swap and quits Lens when a new program is ready: this puts it
#     in place and starts Lens again.
#   * Lens leaves a dev-restart note when it goes so a fresh one can start, with the reason in it
#     (src-tauri/src/app/fresh_start.rs): this starts it again, at most 3 times an hour. Restart Lens
#     from the tray (hand) is not counted.
#   * A new program that ends by itself with an error in its first minute, or gets stuck while
#     starting, is taken out again.
param([Parameter(Mandatory = $true)][string]$Repo)
$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $Repo
$dev = Join-Path $Repo '.dev'
$next = Join-Path $dev 'live-next'
$swap = Join-Path $dev 'live-swap'
$keyFile = Join-Path $dev 'live-exe.key'
$dir = Join-Path $Repo 'src-tauri\target\release'
$exe = Join-Path $dir 'lens-ui.exe'
$prev = Join-Path $dev 'live-prev.exe'
$prevKey = Join-Path $dev 'live-prev.key'
$note = Join-Path $env:LOCALAPPDATA 'LensUI\guardian\dev-restart'
$log = Join-Path $dev 'live-run.log'
$pidFile = Join-Path $dev 'live-run.pid'
New-Item -ItemType Directory -Force -Path $dev, $dir | Out-Null

function Log([string]$m) { "$(Get-Date -Format s) $m" | Add-Content -LiteralPath $log }
function DevServerUp { [bool](Get-NetTCPConnection -LocalPort 1420 -State Listen -ErrorAction SilentlyContinue) }

# Windows lets a running program be renamed but not replaced: the guardian and the Lens tools of
# other apps may still run from the old file.
function Put-Program([string]$from, [string]$key) {
    Get-ChildItem -LiteralPath $dir -Filter 'lens-ui.old-*.exe' -ErrorAction SilentlyContinue | Remove-Item -Force -ErrorAction SilentlyContinue
    $old = $null
    if (Test-Path -LiteralPath $exe) {
        $old = Join-Path $dir "lens-ui.old-$(Get-Date -Format yyyyMMddHHmmss).exe"
        try { Move-Item -LiteralPath $exe -Destination $old -Force -ErrorAction Stop }
        catch { Log "Couldn't move the old program: $($_.Exception.Message)"; return $false }
    }
    try { Copy-Item -LiteralPath $from -Destination $exe -Force -ErrorAction Stop }
    catch {
        Log "Couldn't put the program in place: $($_.Exception.Message)"
        if ($old) { Move-Item -LiteralPath $old -Destination $exe -Force -ErrorAction SilentlyContinue }
        return $false
    }
    Set-Content -LiteralPath $keyFile -Value $key -Encoding ascii
    return $true
}

# One runner per folder: starting Lens Live again replaces the last one's.
$old = "$(Get-Content -LiteralPath $pidFile -TotalCount 1 -ErrorAction SilentlyContinue)".Trim()
if ($old -match '^\d+$' -and [int]$old -ne $PID) {
    Get-Process -Id ([int]$old) -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -eq 'powershell' } | Stop-Process -Force -ErrorAction SilentlyContinue
}
Set-Content -LiteralPath $pidFile -Value $PID

$server = $null
if (-not (DevServerUp)) {
    # The two halves of `bun run dev`, but the second runs even when the first fails: a pushed change
    # that breaks only the small demos in first-run setup must not keep Lens from starting.
    $server = Start-Process -FilePath 'cmd.exe' -ArgumentList '/d', '/c', '(node tools\setup-live\build.mjs & bun x vite) > .dev\live-server.log 2>&1' -WorkingDirectory $Repo -WindowStyle Hidden -PassThru
    for ($i = 0; $i -lt 120 -and -not (DevServerUp); $i++) { Start-Sleep -Milliseconds 500 }
}
if (-not (DevServerUp)) { Log 'The dev server did not start (see .dev\live-server.log).'; exit 1 }

$restarts = @()
while ($true) {
    $fresh = $false
    Remove-Item -LiteralPath $swap, $note -Force -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath (Join-Path $next 'lens-ui.exe')) {
        $had = Test-Path -LiteralPath $exe
        if ($had) {
            Copy-Item -LiteralPath $exe -Destination $prev -Force -ErrorAction SilentlyContinue
            Copy-Item -LiteralPath $keyFile -Destination $prevKey -Force -ErrorAction SilentlyContinue
        }
        $key = "$(Get-Content -LiteralPath (Join-Path $next 'key') -TotalCount 1)".Trim()
        if (Put-Program (Join-Path $next 'lens-ui.exe') $key) {
            Log "New program $key in place."
            $fresh = $had -and (Test-Path -LiteralPath $prevKey)
        }
        Remove-Item -LiteralPath $next -Recurse -Force -ErrorAction SilentlyContinue
    }
    if (-not (Test-Path -LiteralPath $exe)) { Log 'There is no program to start.'; break }
    $began = Get-Date
    $lens = Start-Process -FilePath $exe -WorkingDirectory (Join-Path $Repo 'src-tauri') -PassThru
    Remove-Item Env:LENS_RELAUNCHED_AFTER_CRASH -ErrorAction SilentlyContinue
    if (-not $lens) { Log 'Lens did not start.'; break }
    $null = $lens.Handle # keeps the exit code readable
    Log "Lens started (process $($lens.Id))."
    $lens.WaitForExit()
    $ran = [int]((Get-Date) - $began).TotalSeconds
    Log "Lens ended after $ran s (code $($lens.ExitCode))."
    if (Test-Path -LiteralPath $swap) { continue }
    if (Test-Path -LiteralPath $note) {
        $why = "$(Get-Content -LiteralPath $note -TotalCount 1 -ErrorAction SilentlyContinue)".Trim()
        Remove-Item -LiteralPath $note -Force -ErrorAction SilentlyContinue
        # Lens reads it: it says why it started again and clears what the last one left.
        if ($why) { $env:LENS_RELAUNCHED_AFTER_CRASH = $why }
        if ($why -eq 'stuck' -and $fresh) {
            Log 'The new program got stuck while starting; going back to the one before.'
            if (Put-Program $prev "$(Get-Content -LiteralPath $prevKey -TotalCount 1)".Trim()) { Start-Sleep -Seconds 3; continue }
        }
        if ($why -ne 'hand') {
            $hourAgo = (Get-Date).AddHours(-1)
            $restarts = @($restarts | Where-Object { $_ -gt $hourAgo }) + (Get-Date)
        }
        if ($restarts.Count -le 3) { Start-Sleep -Seconds 2; continue }
        Log 'Lens asked to start again more than 3 times in an hour; stopping.'
        break
    }
    if ($fresh -and $ran -lt 60 -and $lens.ExitCode -ne 0) {
        Log 'The new program ended with an error in its first minute; going back to the one before.'
        if (Put-Program $prev "$(Get-Content -LiteralPath $prevKey -TotalCount 1)".Trim()) { Start-Sleep -Seconds 3; continue }
    }
    break
}
# A newer runner owns the dev server now: leave it.
if ("$(Get-Content -LiteralPath $pidFile -TotalCount 1)".Trim() -ne "$PID") { exit 0 }
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Repo 'tools\dev\free-dev-port.ps1') | Out-Null
Log 'Lens Live is closed.'

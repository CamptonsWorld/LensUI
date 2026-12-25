# Asks a running Lens to quit the normal way (it fades, hides and puts Windows back), and waits
# up to -Seconds for it to end. The same ask as `lens-ui.exe --quit`, without needing a Lens exe
# that knows the flag. docs/SAFETY_PROTOCOL.md, "Ending Lens from a script".
#
# -Force then ends a Lens that did not quit (an older Lens that does not listen, or one that is
# frozen); its guardian puts back what it left. Use it instead of `taskkill /IM lens-ui.exe`: the
# lens-ui.exe helpers that the Claude app and the browsers started keep running.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools\dev\quit-lens.ps1 [-Seconds 12] [-Force]
#
# Exit code 0: no Lens is running any more. 1: one still is.
param([int]$Seconds = 12, [switch]$Force)

# The Lens on the desktop, never a helper that shares its exe.
# A function hands back a lone item unwrapped, and a lone CimInstance has no Count: callers wrap
# the call in @() so one running Lens counts as 1 (it counted as 0, and the script did nothing).
function Get-ShellLens {
    @(Get-CimInstance Win32_Process -Filter "Name='lens-ui.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -notmatch '--mcp-stdio|--cli|--lens-guardian|--quit|--give-windows-back|chrome-extension://|--native-host|com\.lensui\.bridge\.firefox\.json' })
}

if (-not @(Get-ShellLens).Count) { exit 0 }
$asked = $false
try {
    $event = [System.Threading.EventWaitHandle]::OpenExisting('Local\LensUI.Quit.v1')
    $asked = $event.Set()
    $event.Dispose()
} catch {
    # An older Lens has no quit event: the caller ends it by force.
}
if ($asked) {
    Write-Host '[Lens] Asked Lens to quit...'
    $until = (Get-Date).AddSeconds($Seconds)
    while ((Get-Date) -lt $until) {
        if (-not @(Get-ShellLens).Count) { Write-Host '[Lens] Lens quit.'; exit 0 }
        Start-Sleep -Milliseconds 200
    }
}
if ($Force) {
    Get-ShellLens | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    Start-Sleep -Milliseconds 500
    if (-not @(Get-ShellLens).Count) { Write-Host '[Lens] Closed a Lens that did not quit.'; exit 0 }
}
exit 1

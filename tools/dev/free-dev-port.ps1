# Frees the Lens dev server port (1420) for Launch-Lens-UI.bat and Fix-My-Desktop.bat.
# Stops only a Lens dev process (bun, node or lens-ui) that is LISTENING on exactly port 1420.
# Anything else on the port is reported and left alone: never kill a process we did not start
# (docs/SAFETY_STANDARDS.md, rule S3).
param([int]$Port = 1420)
$ErrorActionPreference = 'SilentlyContinue'
$allowed = '^(bun|node|lens-ui)$'
$owners = @(Get-NetTCPConnection -LocalPort $Port -State Listen | Select-Object -ExpandProperty OwningProcess -Unique)
foreach ($id in $owners) {
  if ($id -le 4 -or $id -eq $PID) { continue }
  $p = Get-Process -Id $id
  if (-not $p) { continue }
  if ($p.ProcessName -match $allowed) {
    Stop-Process -Id $id -Force
    Write-Host "[Lens] Closed the old Lens dev server ($($p.ProcessName), pid $id)."
  } else {
    Write-Host "[Lens] Port $Port is used by $($p.ProcessName) (pid $id). Lens left it alone; close it yourself if Lens can't start."
  }
}

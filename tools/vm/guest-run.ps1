# Runs inside the test VM, in the signed-in user's desktop session (test-in-vm.ps1 starts it with
# a scheduled task, because Guest Additions' own runs have no visible desktop). Runs the same
# checks as CI (tools/installer/smoke.ps1) and writes done.txt with the exit code.
param([string]$Root = "C:\lens-check")
# Guest Additions only hand out tester's limited token, so the task starts unelevated; elevate
# here (the VM approves admins without a prompt, see create-vm.ps1) to run as an admin would.
$me = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Start-Process powershell.exe -Verb RunAs -WindowStyle Minimized -ArgumentList @(
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$PSCommandPath`"", "-Root", "`"$Root`"")
  exit
}
$out = Join-Path $Root "out"
New-Item -ItemType Directory -Force -Path $out | Out-Null
$a = @{ Setup = (Get-ChildItem (Join-Path $Root "rc\*-setup.exe") | Select-Object -First 1).FullName; Out = $out }
$msi = Get-ChildItem (Join-Path $Root "rc\*.msi") -ErrorAction SilentlyContinue | Select-Object -First 1
if ($msi) { $a.Msi = $msi.FullName }
if (Test-Path (Join-Path $Root "require-signed.txt")) { $a.RequireSigned = $true }
Start-Transcript -Path (Join-Path $out "smoke.log") | Out-Null
try {
  & (Join-Path $Root "tools\installer\smoke.ps1") @a
  $code = $LASTEXITCODE
} catch {
  Write-Host "smoke.ps1 stopped: $_"
  $code = 2
}
Stop-Transcript | Out-Null
Set-Content -Path (Join-Path $Root "done.txt") -Value "$code"

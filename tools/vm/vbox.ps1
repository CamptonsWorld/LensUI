# Shared helpers for tools/vm/*.ps1 (dot-sourced). Windows PowerShell 5.1 or pwsh.
$script:VBoxExe = @(
  (Get-Command VBoxManage.exe -ErrorAction SilentlyContinue | ForEach-Object { $_.Source }),
  (Join-Path $env:ProgramFiles "Oracle\VirtualBox\VBoxManage.exe"),
  $(if ($env:VBOX_MSI_INSTALL_PATH) { Join-Path $env:VBOX_MSI_INSTALL_PATH "VBoxManage.exe" })
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $script:VBoxExe) { throw "VirtualBox isn't installed (VBoxManage.exe not found)." }

# VBoxManage prints progress ("0%...100%") on stderr. Under Windows PowerShell 5.1 with
# $ErrorActionPreference = "Stop" that alone throws, so the helpers judge by exit code instead.
function VBox {
  $ErrorActionPreference = "Continue"
  $out = & $script:VBoxExe @args 2>&1 | ForEach-Object { "$_" }
  if ($LASTEXITCODE -ne 0) { throw "VBoxManage $($args -join ' ') failed: $out" }
  $out
}

function VM-Off([string]$name) {
  $state = (VBox showvminfo $name --machinereadable | Select-String '^VMState=').ToString()
  return $state -match '"(poweroff|aborted|saved)"'
}

# Runs a command in the guest as $user; returns its output, or $null if the guest isn't ready.
# VirtualBox 7 passes what follows "--" as the arguments; the program name is --exe, not repeated.
function Guest-Run([string]$name, [string]$user, [string]$password, [string]$exe, [string[]]$arguments) {
  $ErrorActionPreference = "Continue"
  $out = & $script:VBoxExe guestcontrol $name run --username $user --password $password `
    --exe $exe --wait-stdout --wait-stderr -- @arguments 2>&1 | ForEach-Object { "$_" }
  if ($LASTEXITCODE -ne 0) { return $null }
  return $out
}

# Waits until Guest Additions run and $user is signed in.
function Wait-Guest([string]$name, [string]$user, [string]$password, [int]$seconds) {
  $ErrorActionPreference = "Continue"
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) {
    $users = & $script:VBoxExe guestproperty get $name "/VirtualBox/GuestInfo/OS/LoggedInUsers" 2>$null
    if ("$users" -match 'Value:\s*[1-9]') {
      if ($null -ne (Guest-Run $name $user $password "C:\Windows\System32\cmd.exe" @("/c", "echo", "ready"))) { return $true }
    }
    Start-Sleep -Seconds 10
  }
  return $false
}

# Opens a brand-new Windows (Windows Sandbox) that installs Lens and checks it by itself.
#
#   powershell -ExecutionPolicy Bypass -File tools\fresh\New-LensFresh.ps1 [-Channel main|stable] [-Results <dir>]
#
# Or double-click Lens-Fresh.bat in this folder. Closing the Sandbox window throws everything in it
# away, so every run is a first-time install on a clean Windows. Your own Windows is never touched.
#
# The Sandbox sees this repo's tools folder read-only (C:\LensFresh\tools) and a results folder it
# can write (C:\LensFresh\results, by default Desktop\Lens fresh installs). Its logon command runs
# run.ps1, which leaves summary.md, the frames and the logs there. Drop an installer into
# tools\fresh\drop to test that one instead of the channel's newest build.
#
# Needs Windows Sandbox: Windows 11 Pro, Enterprise or Education with virtualization on. Turn it on
# once (as administrator, then restart):
#   Enable-WindowsOptionalFeature -Online -FeatureName Containers-DisposableClientVM -All
param(
  [ValidateSet("main", "stable")][string]$Channel = "main",
  [string]$Results = (Join-Path ([Environment]::GetFolderPath("Desktop")) "Lens fresh installs"),
  [int]$MemoryMB = 8192
)
$ErrorActionPreference = "Stop"
$sandbox = Join-Path $env:WINDIR "System32\WindowsSandbox.exe"
if (-not (Test-Path $sandbox)) {
  Write-Host "Windows Sandbox isn't turned on on this PC." -ForegroundColor Yellow
  Write-Host "It needs Windows 11 Pro, Enterprise or Education. As administrator, run:"
  Write-Host "  Enable-WindowsOptionalFeature -Online -FeatureName Containers-DisposableClientVM -All"
  Write-Host "then restart Windows and run this again."
  exit 2
}
if (Get-Process -Name "WindowsSandbox", "WindowsSandboxClient", "WindowsSandboxRemoteSession" -ErrorAction SilentlyContinue) {
  Write-Host "A Windows Sandbox is already open (only one can run at a time). Close it and run this again."
  exit 3
}
$tools = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
New-Item -ItemType Directory -Force -Path $Results | Out-Null

$esc = { param($s) [System.Security.SecurityElement]::Escape($s) }
$wsb = @"
<Configuration>
  <VGpu>Enable</VGpu>
  <Networking>Enable</Networking>
  <ClipboardRedirection>Enable</ClipboardRedirection>
  <MemoryInMB>$MemoryMB</MemoryInMB>
  <MappedFolders>
    <MappedFolder>
      <HostFolder>$(& $esc $tools)</HostFolder>
      <SandboxFolder>C:\LensFresh\tools</SandboxFolder>
      <ReadOnly>true</ReadOnly>
    </MappedFolder>
    <MappedFolder>
      <HostFolder>$(& $esc $Results)</HostFolder>
      <SandboxFolder>C:\LensFresh\results</SandboxFolder>
      <ReadOnly>false</ReadOnly>
    </MappedFolder>
  </MappedFolders>
  <LogonCommand>
    <Command>powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Normal -NoExit -File C:\LensFresh\tools\fresh\run.ps1 -Channel $Channel -Out C:\LensFresh\results</Command>
  </LogonCommand>
</Configuration>
"@
$file = Join-Path $env:TEMP "Lens-Fresh.wsb"
Set-Content -Path $file -Value $wsb -Encoding UTF8
Write-Host "Opening a fresh Windows for Lens ($Channel). Results: $Results"
Start-Process -FilePath $sandbox -ArgumentList "`"$file`""

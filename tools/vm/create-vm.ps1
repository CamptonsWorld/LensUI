# Creates the clean Windows test VM in VirtualBox (tools/vm/README.md), once per PC.
#
#   powershell -ExecutionPolicy Bypass -File tools/vm/create-vm.ps1 -Iso <Windows 11 evaluation .iso>
#
# Unattended install of Windows with a local user that signs in by itself, VirtualBox Guest
# Additions (so test-in-vm.ps1 can copy files in and out), then a snapshot named "clean" that every
# test run goes back to. Nothing of Lens is ever installed before the snapshot.
# Takes 20-40 minutes, unattended. Re-running with an existing VM name stops: delete it first in
# VirtualBox (Remove > Delete all files) to start over.
param(
  [Parameter(Mandatory)][string]$Iso,
  [string]$Name = "Lens Clean Win11",
  [string]$OsType = "Windows11_64",
  [string]$User = "tester",
  # A throwaway password for a VM that only exists on this PC; test-in-vm.ps1 uses the same default.
  [string]$Password = "lens-test",
  [int]$MemoryMB = 4096,
  [int]$Cpus = 4,
  [int]$DiskGB = 64,
  [string]$Locale = "en_US",
  [string]$TimeZone = "US Mountain Standard Time",
  # Folder for the VM's files; default is VirtualBox's own machine folder. Use it to put the VM on
  # a drive with more room, e.g. -BaseFolder D:\lens-vm
  [string]$BaseFolder
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "vbox.ps1")

$Iso = (Resolve-Path $Iso).Path
if ((VBox list vms) -match [regex]::Escape("`"$Name`"")) { throw "A VM named '$Name' already exists." }

if ($BaseFolder) {
  New-Item -ItemType Directory -Force -Path $BaseFolder | Out-Null
  $folder = (Resolve-Path $BaseFolder).Path
} else {
  $folder = (VBox list systemproperties | Select-String "Default machine folder:").ToString().Split(":", 2)[1].Trim()
}
$disk = Join-Path (Join-Path $folder $Name) "$Name.vdi"
$free = (Get-PSDrive ($folder.Substring(0, 1))).Free / 1GB
Write-Host ("VM folder {0} ({1:N0} GB free); the disk grows to about 25 GB" -f $folder, $free)
if ($free -lt 30) { throw "Less than 30 GB free on the VM drive." }

Write-Host "== Create '$Name'"
VBox createvm --name $Name --ostype $OsType --basefolder $folder --register | Out-Null
# Windows 11 needs UEFI, Secure Boot and TPM 2.0.
VBox modifyvm $Name --memory $MemoryMB --cpus $Cpus --firmware efi --tpm-type 2.0 `
  --graphicscontroller vboxsvga --vram 128 --nic1 nat --clipboard-mode bidirectional `
  --audio-enabled off --usb-xhci on | Out-Null
VBox modifynvram $Name inituefivarstore | Out-Null
VBox modifynvram $Name enrollmssignatures | Out-Null
VBox modifynvram $Name enrollorclpk | Out-Null
VBox modifynvram $Name secureboot --enable | Out-Null
VBox createmedium disk --filename $disk --size ($DiskGB * 1024) --variant Standard | Out-Null
VBox storagectl $Name --name SATA --add sata --controller IntelAhci --portcount 4 | Out-Null
VBox storageattach $Name --storagectl SATA --port 0 --device 0 --type hdd --medium $disk | Out-Null

Write-Host "== Unattended install"
# Sign in automatically: the checks need a real desktop session, as a person would have.
$winlogon = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon'
$autoLogon = "Set-ItemProperty '$winlogon' AutoAdminLogon '1'; " +
             "Set-ItemProperty '$winlogon' DefaultUserName '$User'; " +
             "Set-ItemProperty '$winlogon' DefaultPassword '$Password'; " +
             # UAC stays on, but approves admins without a prompt, so test runs can elevate unattended.
             "Set-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' ConsentPromptBehaviorAdmin 0" # safety-ok: runs only inside the throwaway test VM, never on the PC that hosts it
# Encoded, so no quotes have to survive the trip through VBoxManage and Windows Setup.
$post = "powershell.exe -NoProfile -EncodedCommand " +
        [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($autoLogon))
VBox unattended install $Name --iso $Iso --user $User --password $Password --full-user-name "Lens Tester" `
  --install-additions --locale $Locale --country US --time-zone $TimeZone --hostname lens-clean.local `
  --post-install-command $post | Out-Null
VBox startvm $Name --type gui | Out-Null

Write-Host "== Waiting for Windows to install and sign in (20-40 min)"
if (-not (Wait-Guest $Name $User $Password 3600)) { throw "Windows didn't finish installing within an hour. Look at the VM window." }
Write-Host "Signed in. Letting first sign-in settle for 3 minutes."
Start-Sleep -Seconds 180

Write-Host "== Snapshot 'clean'"
VBox controlvm $Name acpipowerbutton | Out-Null
$deadline = (Get-Date).AddMinutes(5)
while ((Get-Date) -lt $deadline -and -not (VM-Off $Name)) { Start-Sleep -Seconds 5 }
if (-not (VM-Off $Name)) { VBox controlvm $Name poweroff | Out-Null; Start-Sleep -Seconds 3 }
VBox snapshot $Name take clean --description "Fresh Windows, signed in as $User, nothing of Lens" | Out-Null
Write-Host "Done. Test a release with: powershell -ExecutionPolicy Bypass -File tools/vm/test-in-vm.ps1"

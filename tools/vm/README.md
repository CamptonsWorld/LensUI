# Clean-PC testing

A release gets tried on a Windows that has never seen Lens, not only on the PC that builds it.
On a developer PC a test install shares settings with the Lens already running there, so
first-run bugs hide. Two layers run the same checks (`tools/installer/smoke.ps1`):

| Layer | Where | When | What it is |
|---|---|---|---|
| CI | GitHub Windows runners (`windows-latest`, `windows-2022`) | after every release build, or by hand | `.github/workflows/release-check.yml`: downloads the release's own signed installers |
| VM | VirtualBox on your PC | before publishing, or any time | `tools/vm/test-in-vm.ps1`: a real Windows 11 desktop, reset to a clean snapshot each run |

The checks: installers and `lens-ui.exe` code-signed, silent install, Start menu and Apps & features
entries, first launch shows the full-screen **Lens setup** (screenshot), Lens stays up, install
over a running Lens, uninstall with Lens running, nothing of Windows left changed
(`tools/e2e/probe.ps1`), the MSI. Folders Lens keeps after a plain uninstall are listed.

CI runs on Windows Server, without a person's sign-in history, so the VM catches what CI can't:
the normal Windows 11 taskbar, SmartScreen, Defender and a desktop a person would see.

## CI

Automatic after `release` finishes. By hand: Actions > release-check > Run workflow, with a tag
or empty for the latest release. Screenshots and logs are in the run's artifacts.

## VM, once per PC (about 40 minutes, unattended)

1. VirtualBox 7 or newer.
2. Download the Windows 11 Enterprise evaluation ISO (free, 90 days):
   https://www.microsoft.com/evalcenter/evaluate-windows-11-enterprise
3. `powershell -ExecutionPolicy Bypass -File tools/vm/create-vm.ps1 -Iso <path to the .iso>`

This makes the VM "Lens Clean Win11" (4 GB RAM, 4 cores, 64 GB disk that grows to about 25 GB),
installs Windows with the local user `tester` (password `lens-test`, VM only), signs in by itself
(UAC stays on but approves admins without a prompt, so test runs elevate unattended),
and takes the snapshot `clean`. The VM goes in VirtualBox's machine folder; to put it on a drive
with more room add `-BaseFolder <folder>`, e.g. `-BaseFolder D:\lens-vm`. When the evaluation runs out (90 days), delete the VM and run
step 3 again with a new ISO.

## VM, every release

```powershell
powershell -ExecutionPolicy Bypass -File tools/vm/test-in-vm.ps1              # latest release
powershell -ExecutionPolicy Bypass -File tools/vm/test-in-vm.ps1 -Tag v0.7.3  # a tag; a draft needs gh signed in
powershell -ExecutionPolicy Bypass -File tools/vm/test-in-vm.ps1 -Setup <setup.exe> -Msi <.msi>  # a local build
```

It resets the VM to `clean`, copies the installers in, runs the checks in the signed-in desktop
(you can watch the VM window), copies the results to
`Desktop\LensUI-handoff\vm-check\<tag>-<time>\` and resets the VM again. `-Keep` leaves the VM
running afterwards to look around by hand. Exit code 0 = every check passed.

## By hand, before a release

`test-in-vm.ps1` covers install, start and uninstall. Before publishing a release, also walk
[`FEATURE_TOUR.md`](FEATURE_TOUR.md) on the VM: setup both ways, every window, bar, search box,
the desktop, Backdrop Lab on software rendering, and leaving and coming back (Give Windows back,
Safe Mode, sign out, restart). Each step checks `lens.log` for new errors.

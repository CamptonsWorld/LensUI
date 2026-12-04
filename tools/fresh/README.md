# A fresh Windows for every Lens build

Plan: [docs/plans/end-to-end-experience.md §8](../../docs/plans/end-to-end-experience.md).

| File | What it does |
|---|---|
| `Lens-Fresh.bat` | Double-click: opens a brand-new Windows (Windows Sandbox) that installs the newest main build and checks it. |
| `New-LensFresh.ps1` | What the .bat runs. `-Channel stable` for the newest release. Writes a `.wsb` to `%TEMP%` and opens it. |
| `Watch-LensBuilds.ps1` | `-Install`: checks every hour and opens a fresh Sandbox for each new build. `-Uninstall` stops it. |
| `run.ps1` | Runs inside the Sandbox (and on CI): installer smoke, first look (a frame a second, no white flash, Lens up, a clean log), `summary.md`. |
| `ladder.ps1` | CI only: installs every published release in order, then the new build over them; settings must carry over. |
| `Setup-LensCopies.bat` | Installs the newest Lens Dev build (your everyday Lens, updates itself) and makes the Desktop shortcuts **Lens Dev**, **Lens Release test** (the newest release in a Sandbox) and **Lens (source copy)**. |
| `drop\` | Put an installer here to test that one instead of downloading. |

**Results** land in `Desktop\Lens fresh installs\<version>-<time>\`: `summary.md` first, then `frames\`
(the first launch, one a second), `smoke\` (installer screenshots and logs) and `lens.log`.

**What you need:** Windows 11 Pro, Enterprise or Education with virtualization on. Turn Windows Sandbox on
once, as administrator, then restart:

```powershell
Enable-WindowsOptionalFeature -Online -FeatureName Containers-DisposableClientVM -All
```

Windows Sandbox is a copy of your own Windows version, so it can't test Windows 10; use a Hyper-V machine
for that. Closing the Sandbox window throws away everything in it. Your own Windows and its profile are
never touched.

**On CI** (`.github/workflows/installer.yml`): the same `run.ps1` on a clean GitHub Windows runner, then
`ladder.ps1`, on version tags, monthly, by hand, and on `ready` PRs that touch the installer or this folder.

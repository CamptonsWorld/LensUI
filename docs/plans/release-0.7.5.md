# Lens 0.7.5 release: plan and hand-off

Kept current by the thread "Ship Lens 0.7.5 by Tuesday". Last updated: 2026-12-21. Due 2026-12-22.

## What ships

Everything on `release/0.7.5`, plus #187 from `main`: the first-run safety (#188), Backdrop and
compositor crash fixes (#189), pointer (#191) and stability (#192, #194) work, five skin kits, the
Lens Mobile update with Claude mode, and the fixes in the [changelog](../../CHANGELOG.md).

Hidden or left out, by the "not ready means not shown" rule:

- Lens Buddy and Pets are in the code behind their build flags. Nobody sees them in 0.7.5.
- Chat and Forum for 0.7.5 (#186) is still a draft, so it isn't in this release.

## Found on the way

Last night's nightly failed `guardian-quit`: Quit in the first seconds could leave the Windows
taskbar hidden. A hide still in flight hadn't marked the taskbar as Lens's yet, so the restore skipped
it and the guardian saw a clean quit. The restore now waits for a running change
(`win_taskbar.rs` `wait_for_change`), and a Lens that is quitting never takes over the desktop
(`app/loadguard.rs` `reveal`).

The installer test ran into its time limit on the release PR. Ending Lens with PowerShell's
`Stop-Process` gives exit code -1, which `guardian/relaunch.rs` read as a crash, so Lens started again
while the .msi (or `Uninstall-Lens-UI.bat`) was removing it. It no longer does, and `smoke.ps1` now
stops at a stuck step and says which one it was. The hang's cause is inferred: that run left no log.

Open, not from 0.7.5: in the VS Code test, clicking Lens's green restore button probably closed the
window. Lens's buttons step aside for a moment while an app repaints its title bar, and VS Code's own Close is
under that spot. The window-button engine is the same as in 0.7.4 there. Fix after the release.

## Where it stands

- [x] #187 merged into `main`; #188, #189, #191 and #192 merged into `release/0.7.5` (2026-12-21).
- [x] `main` merged in, taskbar fix, version 0.7.5, changelog, README, LENS_FOR_AGENTS, Guide index.
- [x] #194 (stability wave 2a) merged into the release branch, so one full check covers both.
- [x] Release PR (#193) passed the full Windows check and merged into `main` with Campton's yes (2026-12-22, 7741ba5e).
- [ ] `robustness` passes on `main`, then `main-channel` publishes `main-build`. The 2026-12-22 run passed on Windows and failed one accessibility rule in Magic Start, fixed with the [0.7.6 plan](release-0.7.6.md).
- [ ] Campton publishes `v0.7.5` (below); `release.yml` attaches the installers; site-on-release runs.

## Publishing (Campton)

1. Open [the new release page](https://github.com/CamptonsWorld/LensUI/releases/new?tag=v0.7.5&target=main&title=Lens%20v0.7.5).
2. Choose **Create new tag: v0.7.5 on publish**, with `main` as the target.
3. Paste the 0.7.5 section of the changelog as the notes, then **Publish release**.
4. `release.yml` builds, signs and attaches the installers to that release. Until it ends, the page
   has no download, so check Actions › release before you share the link.

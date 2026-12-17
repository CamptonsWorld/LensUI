# First-run safety on 0.7.5

Living plan. Started 2026-12-08 after Launch-Lens-UI.bat from the source ZIP shut down a friend's
PC (PR 134). PR 134 was built on an older start-up and never merged; this plan carries what is
still missing onto `release/0.7.5`, in main's design. The rules live in
[`docs/SAFETY_STANDARDS.md`](../SAFETY_STANDARDS.md).

## What lands (one PR into release/0.7.5)

| Part | Where | Rule |
|---|---|---|
| Safety standards and the CI check | `docs/SAFETY_STANDARDS.md`, `tools/safety/check.mjs`, `build.yml` (Safety standards, Scripts parse) | all |
| Safe source launcher: never elevated, no dev tools means install the release, force-closes only a Lens from this folder, build at below-normal priority on half the cores | `Launch-Lens-UI.bat`, `tools/dev/get-lens.ps1`, `tools/dev/free-dev-port.ps1` | S1, S3, S6 |
| No more kill-by-port in any script (also `tools/live/Lens-Live.bat`, `Lens-Stable.bat`) | scripts | S3 |
| Fix-My-Desktop and Restore-Windows-Shell never close Explorer and only remove a Shell value that points at Lens; the uninstall script undoes through the Lens exe first | root `.bat` files | S3, S5 |
| Window styling and global shortcuts wait for a finished or skipped setup, even when the first-run hold lets the reveal go | `app/first_setup.rs`, `app/hotkeys.rs` | S4 |
| Hide the taskbar is off by default (setup's extra still offers it, on by default there) | `config.rs` | S4 |
| Taskbar hidden only while a guardian is confirmed watching; Explorer calls time out and use async forms | `guardian/mod.rs`, `win_taskbar.rs` | S3, S4 |
| Sign-in restore runs the guardian's copy of the exe; the keeper falls back to the Lens exe after two failed starts | `guardian/mod.rs` | S4, S5 |
| Protected processes for Force quit and End task | `safety.rs`, `win_windows.rs`, `commands/system.rs` | S3 |
| Renderer reload cap (3 in 5 minutes) | `app/renderer.rs` | S2 |
| WebView2 missing: plain message, clean exit | `app/webview_check.rs`, `lib.rs` | S1 |
| Power rows: a double-click never confirms | `src/ui/powerArm.ts` | S3 |
| Hung-window skips and async calls in tiling, voice, control, DWM revert, focus | several | S3 |

## Not carried over (main already does it)

- `app/first_run.rs`: main holds the whole take-over for setup (`app/first_setup.rs`); the styling
  hold now lives there.
- Low-memory lazy windows: main's Light tier (`app/perf_tier.rs`) builds pages on first use.
- `src/setup/wallThumb.tsx`: main's setup already draws thumbnails with one shared renderer.
- Alt+drag hung-window skip: main has it.
- The keeper giving up after five guardian starts: main's keeper never gives up (backoff), so the
  taskbar give-back on give-up is gone too.
- Sign-in entry in development builds: main keeps it release-only.

## Checks

- `node tools/safety/check.mjs` passes. `bun test src/__tests__/powerArm.test.ts` passes.
- Windows build and the full Windows e2e run on the PR (`ready` label).
- Release checklist in SAFETY_STANDARDS.md before 0.7.5 ships.

## Status

- 2026-12-16: re-port on `claude/project-thread-jukkk5`, PR into `release/0.7.5`. Close PR 134
  when it lands. The crash-recovery thread lands its guardian/taskbar change after this.

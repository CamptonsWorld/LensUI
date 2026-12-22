# Handoff: stability and logic pass

Branch `claude/project-thread-hpuugq` (CamptonsWorld/LensUI), stacked on PRs 188 + 189 + 191 and
aimed at `release/0.7.5`. Plan and every finding's fix: `docs/plans/stability-pass.md`. The six
audit reports (96 findings, IDs R, D, H, L, F, C) are in the project files under
`stability-pass/audit/`.

## State

- Wave 1 is done: 17 Rust items (Explorer crash, compositor watch, guardian restart rules, settings
  reads and atomic writes, title bar dark mode, extra Docks, tiling keys), 5 page items (failsafe
  reset, window labels, one Do Not Disturb, /transcribe, visualizer), 7 input-hook items.
- Checked: Windows clippy cross-compiled (`x86_64-pc-windows-gnu`, `-D warnings`) clean; all Rust
  lib tests (2,267) pass on Linux; touched frontend tests, `tsc` and `bun run lint:voice` pass;
  `node tools/safety/check.mjs` passes.
- Not run: anything on Windows. The `ready` label runs the full Windows check on the PR.
- PR 191 must not ship without this PR: its Alt+drag check (H7) ended every drag on the first move.

## Next

1. Full Windows check green, then Campton's yes to merge 188, 189, 191 and this PR together.
2. On CAMPTOP, once Campton says a build may go on: the checks in the plan's "Needs Campton's PC".
3. Wave 2 (plan §Wave 2): panic-hook time limit (H11), Backdrop off Lens's main thread (H12/D4),
   tiling hotkey calls (H8), Snip memory (R5/R8), in-place state files (R3/R7), WebGL context loss
   (F3), localStorage quota (F4), blank Dock on failed config (F5), guardian dark mode (H4 crash
   path), relaunch after out-of-memory (L9/L10), hold-to-talk gap reset.

## Gotchas

- Windows cross-check recipe: `rustup target add x86_64-pc-windows-gnu`, `apt install
  mingw-w64`, then CI's clippy line with `--target x86_64-pc-windows-gnu` and its own
  `CARGO_TARGET_DIR`. Linux `cargo test --lib` needs the GTK/WebKit dev packages.
- `win_crash.rs` has a test that the log thread never prints with `eprintln!`; even a comment with
  that word fails it.
- Extra Docks, Top Bars and wallpapers now report ready and beat under their own labels. The load
  guard still watches only the main ones (wave 2 follow-up).
- `lens://dnd-changed` always carries the switch; pages treat it as "ask again" and read
  `get_dnd_status_cmd`.
- Keyboard rests: a quiet keyboard counts as a drop only when Windows saw a typing key the hook
  missed and the refreshed hook then hears keys. Don't count every quiet refresh: a controller or
  an admin window would rest the keyboard for nothing.

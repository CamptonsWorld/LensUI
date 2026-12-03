# Fable pass hand-off

Kept current by the thread running the pass. Last updated: 2026-12-03.

## Paste this into a new thread to continue

> Continue the Fable upgrade pass on CamptonsWorld/LensUI. Read `/mnt/project-files/fable-pass/HANDOFF.md` first, then `/mnt/project-files/fable-pass/PLAN.md` §2 (the contract), §4 (token discipline) and the next chunk listed under "What's left" in the hand-off. Upgrade only: no features, no flourishes. Read every file in the chunk in full, fix what you find with a unit test for each behaviour fix, run only the cheap checks, open one draft PR, add the `ready` label when it is finished, and post a merge card for Campton when its CI is green. Update HANDOFF.md after every chunk. Commit only as CamptonsWorld.

## Rules that bite

- **Identity:** `git config user.name CamptonsWorld` and `git config user.email 14542623+CamptonsWorld@users.noreply.github.com` in the clone before the first commit. A fresh cloud clone defaults to "Claude". The name "Ken Joto" must never appear. Check `git log --format='%an %ae %cn %ce' origin/main..HEAD` before every push.
- **Never touch Campton's PC or Windows profile.** Real-PC checks go in the PR's "Needs a real PC" list.
- **Merges need Campton's tap** on a decision card. Batch them. Never merge anything to orionopenwow/LensUI.
- **Frugal CI (DESIGN.md §9.6):** push as a draft, then mark ready and add `ready`. Every push while `ready` is on starts a full run of about 35 minutes, so batch fixes into one push.
- **No features.** `docs/brain/FABLE_BRIEF.md` has the "Upgrade pass mode" box (once PR 2 merges).
- **Cheap checks:** `bunx tsc --noEmit`, `bun test <touched test files>`, `bun run lint:motion`, `python3 tools/gen-types/gen_types.py --check`, and the Windows Rust cross-check from `src-tauri`:
  `rustup target add x86_64-pc-windows-msvc && cargo clippy --all-targets --target x86_64-pc-windows-msvc --config 'target.x86_64-pc-windows-msvc.ring_core_0_17_14_.rustc-link-lib=[]' --message-format short`
  Rust unit tests cannot run in the cloud container; the `cargo check (ubuntu)` CI job runs them.

## Things CI taught the prep PR (save yourself the runs)

- A hand-edited `src/control/catalogue.json` fails `control::tests::export_catalogue`. The test prints the right file between `CATALOGUE-BEGIN` and `CATALOGUE-END` in the CI log: copy it from there.
- After any docs or changelog change, run `node tools/guide/build-index.mjs`. After a Rust command or config change, run `python3 tools/gen-types/gen_types.py`.
- Visual goldens are rebuilt from the CI log: `gh api repos/CamptonsWorld/LensUI/actions/jobs/<job id>/logs > job.log && node tools/visual/from-log.mjs job.log tools/parity/golden`. Look at what changed before accepting them.
- `guardian::tests::every_exit_path_tells_the_guardian` reads fixed windows of source text (for example 900 characters after "Continuously enforce native Windows taskbar hide" in `app/watcher.rs`). Editing near those spots can fail it.
- Known timing edge: `tests/e2e/switch.mjs` "cold start: other Lens windows on screen after the switch: Lens" when the loading bar is seen in one sample exactly 1.5 s after the switch. One re-run is allowed: `gh api -X POST repos/CamptonsWorld/LensUI/actions/runs/<run id>/rerun-failed-jobs` (only after the whole run has finished).
- The old repo can only be read with git: `git fetch https://github.com/orionopenwow/LensUI refs/pull/<n>/head`. Its API is not reachable.

## What's done

- **Prep:** CamptonsWorld/LensUI PR 2 carries old PRs 224 (Guardian), 259 (settings stick, power row), 247 (settings on every display, `settings-apply.mjs`) and 272 (mini player), plus the brief's upgrade-pass box. Old PR 270 (window buttons) was taken out: its real-app test failed 45 checks. Its patch is `window-buttons-pr270-on-new-main.patch` in this folder (new-repo PR 16 is another thread's work on window buttons: check it before porting).
- Baseline counts: `baseline.md` in this folder.
- Hints from the nine closed old PRs are written into each chunk in PLAN.md §3.

### A1 so far (2026-12-03)

Committed locally on `fable/a1-20261203` (three commits after the prep head). If this container is gone, redo them from this list, they are small:

1. `source_update.rs`: `GIT_BASE_ARGS` adds `-c http.lowSpeedLimit=1000 -c http.lowSpeedTime=30` to every git call (a stalled fetch held the check loop for ever). Test `git_gives_up_on_a_stalled_transfer`.
2. `win_update.rs`: `updater()` builds with `.timeout(CHECK_TIMEOUT)` (30 s; the plugin applies it to the check only, not the download). Test `the_update_check_cannot_wait_for_ever`.
3. `app/loadguard.rs`: `Sampled` reads `source_update::compiling()` every 5 s instead of every 50 ms in the start-up reveal loop; `HeldLabel` gives the "being revived" mark back even when the revive panics. Tests for both.
4. Thirteen sync commands made `#[tauri::command(async)]`: see `a1-sync-commands.md` in this folder (the full verdict list the plan asks for, and the script that made it, `sync-commands.py`).
5. `lib.rs`: the run loop's `RunEvent::Exit` calls `guardian::mark_clean()` after the taskbar is back; `guardian::tests::every_exit_path_tells_the_guardian` checks it.

Read in full: `app/loadguard.rs`, `mainwatch.rs`, `setup.rs`, `renderer.rs`, `boot.rs`, `lib.rs` run(), `source_update.rs`, `win_update.rs`, `watcher.rs` to line 1650, `failsafe/{mod,boot,guard,breaker,call}.rs`. Not read: `watcher.rs` 1650 to the end, `failsafe/{features,config_check}.rs`, `app/{safe_start,autostart_guard,signin_gate,webview_check,integration}.rs`, `guardian/*` (new in Prep).

Checked and fine: Shell Mode is retired in code (`SHELL_MODE_AVAILABLE` false); every registry write site found has an entry in `changes.rs`.

Not done, for the PR's "Not done" list:
- `loadguard::give_up()` brings the taskbar back even when only the Top Bar or desktop tab failed, and the watcher hides it again within half a second while the Dock is up. Needs a decision on what the person should see.
- `boot::finish` runs after `show_now` (bounded 3 s), so the loading bar can outlast the "Lens takes over" log line by more than 1.5 s. This is the `switch.mjs` cold-start flake ("'Lens' seen 1.5 s"); E3 should measure from Dock visible.
- B-31b (a renderer dying during a start-up window build waits for the build) is unchanged; the reviver from PR 91 narrows it.
- Snip first open stalled the main thread (561 ms, 2.2 s) in 2 of 5 CI runs on the prep PR; cause unknown.

## What's left, in order

See the status table at the end of this file. Run chunks in the order A1, A2, A3, B1, B2, B3, C1, C2, C3, D1, D2, D3, E1, E2, E3.

## Status

| Chunk | State | PR |
|---|---|---|
| Prep | open, waiting on CI and Campton's merge tap | 2 |
| A1 Start-up, main thread, updates, failsafe | fixes committed on the local branch `fable/a1-20261203` (stacked on the prep branch), pushed as branch `fable/a1-20261203` on CamptonsWorld/LensUI (no PR yet): waits for PR 2 to merge, then rebase onto main and open the PR | — |
| A2 to E3 | not started | — |

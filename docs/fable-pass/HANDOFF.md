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

On branch `fable/a1-20261203` (based on main after Prep merged):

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

### A3 (2026-12-03)

PR 33, branch `fable/a3-20261203`: the main Dock calls `extra_docks::wants_hidden` and `dock_step` (one copy of the hide rules, pinned by a test); side-screen Docks apply click-through every pass; `extra_docks::trusted_pill` refuses a stale pill report for every caller; a side Dock is built once at a time; `extra_bar_step` delegates to `dock_step`. Not done: the main Top Bar's auto-hide is still its own code; no check on a real multi-display PC.

A2 (window hooks, window buttons) is held until new-repo PR 16 merges, because it works on the same code.

### B1 (2026-12-03)

PR 36, branch `fable/b1-20261203`: old PR 248's tip-card fix carried (`:` allowed in guide progress ids, `updateProgress()` reads fresh and queues, `tools/robust/hint-close.mjs`); the last three `save_config_cmd` calls from windows became patches, pinned by `src/__tests__/noWholeConfigSaves.test.ts`; `a_file_from_an_older_lens_loads_whatever_field_it_lacks` in `tests/robustness/config_fuzz.rs`. Its first visual run fails on the Settings pictures (new tip card): rebuild them with `node tools/visual/from-log.mjs <job log> tools/parity/golden`, look at one, push. Not done: accent restore on the main thread inside `save_config_cmd`; the "`control` is the only writer" audit.

### Checks that fail now and then (seen 2026-12-03, none caused by the PR they failed on)

- `magic-start`: "after a Win tap: expected Magic Start to be showing (foreground: SearchHost)". The Win key hook reports active, but Windows Search opened anyway. Seen on PRs 2 and 33. A real bug for chunk A2 (input hooks): the tap was not swallowed.
- `startup.mjs` "start 1" over its 20 s budget (33.6 s on PR 31) while Lens's own log says the Dock was ready in 1.8 s and starts 2 and 3 took under 5 s: the first launch of a fresh build on a busy runner. E3 should measure from Lens's first log line, or warm the runner with one throwaway launch.
- Snip first open: "FREEZE: the overlay took 275 ms to answer (budget 250)". Seen on PR 2 three times. Cause unknown (chunk C3 or A1 follow-up).
- Perf "fcp" a few percent over baseline across unrelated pages on a slow runner.

Each gets one re-run (`rerun-failed-jobs` after the whole run finishes).

### Lessons from today

- A Rust unit test that hangs shows up as "Windows build" and "cargo check" cancelled after 40 minutes, with no failure line. Look at the job's start and end times before blaming the runner. (`bool::then_some(value)` builds the value even when the bool is false; with a Drop that takes a lock, use `.then(|| value)` after the lock is released.)
- Campton approved "merge when green" for PRs 2, 31, 33 and 36 by card. That approval is per PR: post a card for each new one.
- Campton, 2026-12-03: weekly limits are close. Keep this file accurate after every chunk and keep work on GitHub branches so it reaches their PC with a fetch; prefer few, finished PRs over many check runs.

- Main moves several times an hour while other threads merge. Every move can make an open PR conflict and cost a 35 minute re-run. Post a "merge when green" card as soon as a PR is up, and merge the moment checks pass.
- CHANGELOG.md is where PRs collide. Put a chunk's line at the top of its section (right under `### Fixed`), not at the end, and keep each chunk's line in a different place from other open PRs.
- This doc lives in the repo at `docs/fable-pass/HANDOFF.md` (arrives with PR 31). Update the project-files copy freely; update the repo copy in a docs-only PR so it does not restart app checks.
- Pushing extra branches (`fable/<chunk>-<date>`) works from a cloud thread. Campton wants partial work pushed so it reaches their PC.

## What's left, in order

See the status table at the end of this file. Run chunks in the order A1, A2, A3, B1, B2, B3, C1, C2, C3, D1, D2, D3, E1, E2, E3.

## Status

| Chunk | State | PR |
|---|---|---|
| Prep | merged 2026-12-03 (squash 4a0c1315) | 2 |
| A1 Start-up, main thread, updates, failsafe | MERGED 2026-12-04 (PR 31) | 31 |
| A2 Window hooks, styling and input | not started; unblocked (new-repo PR 16 merged 2026-12-03). Start by reading what PR 16 changed, then the saved PR 270 patch and first-run output | — |
| A3 Docks on every display and placement | MERGED 2026-12-04 (PR 33) | 33 |
| B1 Settings pipeline | MERGED 2026-12-04 as ac8bece9 (PR 36). Also carried: Lens Chat tooltip fix, headless job limit 55 min, rebuilt Settings, Lens Browser and Dock goldens | 36 |
| B2 Dock surface, B3 Snip and clipboard, C1 AI and agent safety, C3 Lens Browser | sweep wave 1, 2026-12-08: PR 135 (branch `claude/project-thread-q8pe6t`), approved merge when green | 135 |
| C2 Top Bar and flyouts, D1 voice/music/mobile, D2 themes and Backdrop Lab, D3 apps and cleaner | sweep wave 2, 2026-12-11: PR 162 (branch `fable/sweep-wave2-20261211`) | 162 |
| E3 CI, E2E rigs, site | sweep wave 3a, 2026-12-11: branch `fable/sweep-e3-20261211` | see thread |
| A2 window hooks, E1 setup, safety known gaps | waiting on PR 134 (first-run safety, still open 2026-12-11); its files overlap | — |
| E2 design-consistency sweep | last, after the open sweep PRs merge | — |

- `topbar-search-dismiss` (autohide.mjs): seen once on PR 33's re-run. The click that opens Search from the Top Bar is sometimes read as a click outside (`clicked=true close=true` on the first pass), so Search closes at once. Existing race in `watcher.rs` `search_click_outside`; a real bug for chunk A2, not runner noise.
- Window buttons on real apps (the E2E step PR 16 added): fails about half the runs on every branch since 2026-12-03, not only Fable ones. Runners come in two speeds: on the slow kind browsers and VS Code take about 700 ms to get their buttons back after maximise (330 ms on the fast kind) and VS Code goes past the budget (948, 1083, 1168 ms seen) because its title bar repaints late. Also seen: "Chrome: its window never appeared", "Chrome dark: no buttons to click for close", "Firefox: clicking restore did nothing". PR 36 failed it three times in a row while PR 31 passed on the same main. First job of chunk A2: make this step steady (wait for the title bar to settle before timing, or time from the last repaint). Done 2026-12-05 in the "Fix the flaky window-buttons test" PR: settle is timed from Lens's first return, each later hide must be the engine's own "title bar repainted" step-aside with a return within 400 ms; colour mismatches must outlast the engine's follow read plus 300 ms; failed motion checks, clicks and app launches get one more try. The same PR re-baselined first paint (fcp) for the dock and playground perf scenarios from the median of 32 CI runs (dock ~520 -> ~890 ms at 4x throttle: a real first-paint regression worth winning back, not runner noise).
- Main's stale goldens (13 Lens Browser, 28 Dock) were rebuilt in PR 36, merged 2026-12-04. When goldens differ on a PR that does not touch that surface, check whether main is stale before blaming the PR.
- 2026-12-04: main broke CI for every branch in two ways, both fixed in PR 36: (1) Lens Chat (PR 39) failed two guardrail tests (native title= tooltips, inline styles); (2) the headless job (Fluidity, visuals, a11y, soak) grew past its 40 minute limit when the autocorrect and QA crawl steps joined and was cancelled every run; limit is now 55. If it creeps up again, split the job instead of raising the limit.

### Sweep 2026-12-08 to 12-11 (thread "Run the full Fable sweep and upgrade")

- One PR per wave of four parallel Fable chunks. Brief, off-limits lists and a report per chunk (bugs, tests, Needs a real PC, Not done):
  `/mnt/project-files/fable-pass/sweep-2026-12-08/` (BRIEF.md, reports/*.md). Start any follow-up from the "Not done" lists there.
- The Fable weekly limit stopped the sweep from 2026-12-08 06:00 UTC to 12-11 00:00 UTC; agents resume with their work saved.
- Test lesson: bun tests that import React surface files load `@tauri-apps/api`, and another file's partial `mock.module` then breaks them depending on order.
  E3 adds `tools/test/tauri-mock-preload.ts` (bunfig preload); until it lands, keep tested helpers in pure modules (`src/dock/hooks/dropTarget.ts`, `src/surfaces/surfaceRules.ts`).
- `src-tauri/src/tests/keep.rs` lists files not yet loading through keep; a chunk that moves a settings file to keep must delete its line.
- Hyper nightly is red on `aria-required-children` (studio, magicstart), so the main channel won't publish until it's fixed.

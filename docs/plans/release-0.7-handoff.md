# Lens 0.7 release: hand-off

Kept current by the thread "Prepare the Lens 0.7 release". Last updated: 2026-12-07 (Phoenix
afternoon). The plan is [release-0.7.md](release-0.7.md); read it first.

## Paste this into a new thread to continue

> Continue the Lens 0.7 release on CamptonsWorld/LensUI. Read `docs/plans/release-0.7.md` and
> `docs/plans/release-0.7-handoff.md` (branch `claude/project-thread-n6dprz` until merged), then the
> per-PR notes in `/mnt/project-files/release-0.7/assessment/`. Pick up the first unchecked item
> under "Where it stands". Commit only as CamptonsWorld
> (`14542623+CamptonsWorld@users.noreply.github.com`), never "Ken Joto". Every merge passes the full
> Windows check (`ready` label) and needs Campton's tap. Don't restart Lens on CAMPTOP without
> Campton's yes. Keep cloud usage lean. Update this file after every step.

## Where it stands

- [x] Inventory: 85 merged PRs since v0.5.1, 23 open PRs (2026-12-07).
- [x] Fable assessment of every open PR (three read-only Fable reviews; notes in
      `/mnt/project-files/release-0.7/assessment/assess-{browser,visual,fixes-main}.md`).
- [x] Plan and this hand-off written.
- [ ] Wait for threads "Remove the 'as it looks today' site section" and "Bring Lens Mobile to
      design and site parity" to land.
- [x] Campton's decisions (2026-12-07): unsigned for 0.7, signing in 0.8; testers on stable.
- [x] New installs default to Releases only (PR 124, commit "New installs update from releases only").
- [x] 122 and 109 merged; site PR 127 merged (2026-12-07).
- [ ] Also in 0.7 if merged in time: 123 (gate), 129, 130, 131, 132, 60, 118 (see plan).
- [ ] Merge wave: 96, then 44 (new small PR from c05745ca + c35c0844), 73, 109, 120, 77, 60,
      118, 113. Fixes per PR are in the plan.
- [ ] Close 49 and 34 as superseded (with a one-line comment and the footer).
- [x] WidgetDrawer accent (PR 124). PRIVACY vs hosts.json cadence (PR 124).
- [x] Keyboard chips: "ENG / ENG 2" is a deliberate earlier fix and already tells layouts apart; left as is.
- [ ] claims.md re-read against Lens Chat, Keep this in mind?, Notes for Lens, Mobile agents, browser skills.
- [ ] Milestone refresh: README, site, Guide + manifest, LENS_FOR_AGENTS.md, docs/.
- [x] CHANGELOG caught up to PR 122 and the orb/Dashboard line fixed (PR 124, 2026-12-07).
- [ ] CHANGELOG: add lines for whatever merges after (123, 129-132, 60, 118, 96, 120...), then move Unreleased under `## [0.7.0]`.
- [ ] Run the `lens-voice` agent on PR 124's diff before marking it `ready`.
- [ ] Version bump in package.json, src-tauri/Cargo.toml, src-tauri/tauri.conf.json (+ Cargo.lock).
- [ ] Run installer smoke by hand (Actions › installer › Run workflow).
- [ ] Check every 0.6 "Must" in `docs/plans/roadmap-0.6.md` is on main or named as slipped.
- [ ] Campton publishes from releases/new (steps at the end of the plan).
- [ ] Last step (Campton, 2026-12-07): once everything is caught up, refreshed and built on GitHub,
      a Fable review of the whole project, fix the quick wins, and a one-page launch summary
      (`docs/plans/launch-summary-0.7.md` + project files `release-0.7/`).

## Update 2026-12-08

- Campton asked to compile the downloader release now and to end with a Fable wave over
  everything. The version number (0.6 vs 0.7) is being asked; the plan says 0.7.0.
- **Gate:** thread "Find why Lens crashed a friend's PC" (Launch-Lens-UI.bat shut down a friend's
  PC). Its fixes, safety standards and Fable wave merge first. Release notes must point downloaders
  to the installer `.exe` only, never the `.bat` launchers.
- Done on PR 124 since: main merged in; CHANGELOG has Music (#60), Lens Chat (#125), Lens ID (#82),
  Chrome keys (#131), stray title bars (#133); ROADMAP says 0.7 now, then 0.8/0.9/1.0; README says
  signing comes in 0.8; claims.md "no memory" proof rewritten.
- Still to check in claims.md: setup's password import, "Start Lens?" and the desktop tour write
  nothing before Finish; Lens Mobile agents and browser skills go through the ask-first gate.
- Bump, ready to run (swap the number if Campton picks another):
  `sed -i 's/"version": "0.5.1"/"version": "0.7.0"/' package.json src-tauri/tauri.conf.json && sed -i '0,/^version = "0.5.1"/s//version = "0.7.0"/' src-tauri/Cargo.toml && (cd src-tauri && cargo update -p lens-ui --offline)`,
  then move `## [Unreleased]` to `## [0.7.0] - <date>` with a fresh empty Unreleased above it.

## Things that bite

- `src/guide/indexData.ts` conflicts on most merges: take main's, run `node tools/guide/build-index.mjs`.
- After docs or CHANGELOG edits, run `node tools/guide/build-index.mjs` (the guide golden test reads
  top-level docs; plans live in `docs/plans/` so they stay out of in-app Help).
- README is generated: edit `tools/site/gen-readme.mjs` and site content, then run it.
- GitHub doesn't start PR workflows while a PR conflicts (60 has never had a CI run).
- "End-to-end on Windows" reds seen today on 120, 109, 44, 96 were four different suite flakes.
  One re-run of failed jobs is allowed after the whole run finishes. The Notepad selection-bar
  failure repeated three times: look at it before calling it a flake again.
- "IPC types + frontend tests" was skipped on the heads of 120, 96, 77: bun tests never ran in CI
  for them. Check the "Should this run?" gate.
- The win_update test pins the three version numbers and the empty updater key: bump all three
  together.
- Cloud threads can't push tags; `release.yml` uploads onto an existing release with `--clobber`.

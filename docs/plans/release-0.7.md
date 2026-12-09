# Lens 0.7 release plan: "first strangers"

Written 2026-12-07 against `main` at `f905751` (#121). Living document: the thread "Prepare the
Lens 0.7 release" keeps it current. The hand-off for other sessions is
[release-0.7-handoff.md](release-0.7-handoff.md).

## What 0.7 is

The first Lens build meant for people who didn't build it: a small group of outside testers, on
the road to 0.8 (feature freeze), 0.9 (release candidate) and 1.0.

0.6 was never tagged. The last release is **v0.5.1 (2026-12-02)** and the version files still say
0.5.1, so 0.7.0 is the first release since then and carries all the 0.6 work: 120 commits and 85
merged PRs.

## What landed since v0.5.1 (headline groups)

- **Lens Browser became the hub:** one left pane, tab row, every layout as an option, a new tab
  you arrange (stars, Clock, Note, widgets), the + key and Lens docs, ask with your own AI, chat
  with your tabs (Dia parity: @ tabs, / skills, Notes for Lens), right-click menu, settings,
  languages and translate, command palette, find, tab tools, passwords in setup, picture in
  picture only while playing, hidden tabs freeze, Chrome head-to-head test (PRs 15, 19, 59, 62,
  68, 72, 75, 79, 81, 83, 85, 86, 91, 98, 104, 111).
- **The orb:** moved to the top left, opens Lens Browser, a second click puts it back, right-click
  is the Lens menu; the old Dashboard retired (PRs 58, 61, 71, 78, 87, 102, 108).
- **Lens Magic:** Agent Space, Workroom, Keep this in mind?, Lens Chat with characters and
  projects, Guide that stays current, spotlight tours, desktop tour after setup (PRs 25, 27-29,
  39, 84, 93, 121).
- **Desktop:** Pets (maker, chat, lab), desktop row, Lens Apps as one store with plugins, Snip
  redesign and one-key snip, camera gestures wave 1, Lens Mobile runs the whole PC, Music window,
  Help & Feedback, feedback hub, autocorrect + 11 languages, "Start Lens?" at sign-in (PRs 17, 22,
  32, 35, 46, 48, 53-57, 65, 66, 99).
- **Dock and Top Bar:** shelf pop-outs, hover-open Volume and Quick settings, side-display Docks
  obey hide rules, no empty frames, Lens pin size, no start-up blink (PRs 1, 13, 14, 37, 43, 50, 70,
  76, 80, 95).
- **Speed and robustness:** Fable pass A1/A3/B1, performance waves 1-3, wave A (quiet at rest,
  clean Quit), wave B (one window-state core), one Lens per session, window buttons step aside,
  settings survive updates, wallpaper sync off the main thread (PRs 2, 31, 33, 36, 52, 67, 90, 92,
  94, 97, 103, 105-107, 115, 117).
- **Site and README:** today's default look, every Dock, Lens Browser tour, smoother GIFs, Lens
  Mobile in the README (PRs 38, 112, 114).

## Stowed work: the Fable assessment

Read-only review of every open PR (correctness, robustness and idle cost, DESIGN.md and
VOICE_AND_STYLE.md consistency, tests, conflicts with main, CI cause). Full notes per PR are in
the project files at `release-0.7/assessment/`.

### Ship in 0.7

| PR | What | Why it's ready |
|---|---|---|
| 122 | Docks on other displays: no empty Windows frame | Clean, 0 behind, unit test. Merge once its Windows run is green, then confirm on CAMPTOP. |
| 96 | Tours and tips wear the Dock finish and raised keys | Clean, small, matches DESIGN §3.9/§4.2. Its red e2e is a suite flake. Check the hidden tour window's idle cost. |
| 113 | Lens films (Remotion) | Tooling only, no app impact. Don't publish the film until it shows what testers get (it shows the unmerged galaxy and retired Living Themes). Remotion is free for teams of up to 3. |

### Fix, then ship

| PR | Fixes needed |
|---|---|
| 120 Tab pairs | Dropping a tab on the bottom edge or right half of the row above it sends it to the end of the list (`Sidebar.tsx` rowDrop/nextTabAfter, `BrowserSurface.tsx` onPair/tabAfter: the dragged tab becomes its own "before"). Pairing in stack mode happens silently. Land after 109. |
| 109 Pinned icons, 4-tab split, fold-out tab menu | Rebase (conflicts in BrowserSurface.tsx, Sidebar.tsx). Split out last commit a603929e (unrelated hover-open, launcher, "Your apps" removed, weather look) or hold it for 0.8. Clear the 160 ms tab-menu timer and guard against stale requests. |
| 118 Interactive wallpapers | `wonders/music.ts:30` polls 15 times a second while paused or covered; recover from WebGL context loss (`gpu.ts:91`); 13 live previews can pass Chromium's 16-context cap; Ink restarts on a quality step-down; add tests. Confirm the Paper Shaders licence in the exact npm version. One real-GPU pass. |
| 60 Lens Music reference layout | Rebase (NowPlaying.tsx, music.css). The mini-player visualizer runs an uncapped loop plus an IPC call every 70 ms in the Dock and ignores Lens's motion setting (`MiniPlayer.tsx:91-122`). Lift 9.5 px text, collapse stacked CSS, re-record goldens. No CI has run on it (GitHub skips conflicting PRs). |
| 73 Wide scan round two | Volume fills use `--lens-accent` (white on white in light mode with a monochrome accent): use `--lens-accent-ui`. `shortHost` (`src/browser/nav.ts:310`) names all Google services "google" and every github.io "github". Rebase and rebuild 9 Settings goldens. |
| 77 Lens section in Dock/launcher/desktop row/Shelf menus | Regenerate `src/guide/indexData.ts`, merge main, full `ready` run. Check the taller Dock menu fits a short screen; DeskRow menu uses a fixed size guess. |
| 44 Dock hides behind Lens Browser | The bug is still on main (`app/watcher.rs:406` skips every Lens window) and matters more now the orb opens Lens Browser. Carry only commits c05745ca + c35c0844 (about 110 lines) as a new small PR; drop the stale polish half. |

### Added to 0.7 on 2026-12-07 (Campton's asks today, owned by their threads)

| PR | What | State |
|---|---|---|
| 109 | Pinned tabs, split up to four, fold-out tab menu | Merged 2026-12-07 21:10Z. 120 now builds on it. |
| 122 | No empty frame on side-display Docks | Merged 2026-12-07 21:40Z. Confirm on CAMPTOP. |
| 127 | Site: "as it looks today" section removed | Merged, live on lensdesktop.com. |
| 123 | Lens Mobile design and site parity (gate for the bump) | Open. |
| 129 | Lens apps inside Lens Browser, New Tab is a tab, Lens Apps key | Open. |
| 130 | Right-click menu always shows (selected text, Trusted Types sites like YouTube) | Open. |
| 131 | Chrome's F-keys and shortcuts, even inside frames | Open. |
| 132 | Lens orb in YouTube's player controls | Open. |
| 60, 118 | Music layout; interactive wallpapers replacing the old Backdrop Lab sets | Being finished against the fix lists above. |

Each still passes the full Windows check before merging. Anything not merged when 123 lands and
the docs refresh starts moves to 0.7.1.

### Hold for 0.8 or later

| PR | Why |
|---|---|
| 116 Lens Apps refresh | On hold for Campton's design comments. After that: showcase timer runs while hidden and reads reduced motion once (`Showcase.tsx:145`); hardcoded dark hexes and drop shadows (`showcase.css:217, 281, 432`). |
| 100 Particle galaxy + one Lens Studio (draft) | 44 behind, adds Three.js and a new Studio rail. Changing Quality likely kills the scene (`space/scene.ts:104` reuses a canvas whose context was lost). No context-loss handling. |
| 40 Window buttons (keep-through-repaint, own traffic lights) | Not superseded but 97 behind with conflicts in the caption engine; port after 0.7. |
| 30 Lens Voice (draft) | 3,580 lines never compiled for Windows, no CI, 8 conflicts. Always-on mic needs a claims line first. |
| Dependabot 3-12 | `windows` 0.58→0.62 and `windows-core` are big jumps. Not during a release. |

### Close as superseded

- **49** Browser settings: landed through #62, #98, #104; only footKeys.css is unique and the foot was redesigned.
- **34** 3D islands: its head is inside #100.

### Plan-only PRs (docs, no app change)

110 Mac, 82 Lens ID, 64 standalone repos, 63 Mobile testing, 51 AI in setup, 42 seamless Lens +
TribeCode, 26 brand kit. None gate 0.7; merge as plans whenever Campton likes.

## Release blockers on main

1. **Version** still 0.5.1 in `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`.
2. **CHANGELOG** "Unreleased" stops at 12-05: about 60 merged PRs have no line, and "the orb opens
   a full-screen Dashboard" is now wrong (reversed by #87, #102).
3. **docs/claims.md** not re-read since 12-03. "Lens Magic has no memory of past requests" looks
   stale against Lens Chat, Keep this in mind? and Notes for Lens. Check "asks first" against Lens
   Mobile agents and browser skills. `hosts.json` says daily update checks, `PRIVACY.md` hourly.
4. **0.6 leftovers:** `WidgetDrawerSurface.tsx` (lines ~150-252) still draws with raw
   `--lens-accent`; keyboard chips read "ENG / ENG 2" instead of "ENG US / ENG UK".
5. **CI signal:** no nightly robustness run yet since #115; its crawl passes by cutting the time
   limit to 600 s (about half the light-theme windows go uncrawled). "selection-bar after a
   drag-select in Notepad" failed on three PR branches today: treat as a possible real bug.
   `petsArt.test.ts` sits at its 5 s timeout. Installer smoke has only skipped runs lately: run it
   by hand before tagging.
6. **Project brain workflow** fails because "Allow GitHub Actions to create and approve pull
   requests" is off in the repo settings (Settings › Actions › General).

## Decisions for Campton

Decided 2026-12-07: **ship 0.7 unsigned, sign in 0.8**, and **testers get Releases only (stable)
by default** (done in PR 124: new installs default to stable; main-build installs and copies
already on main stay on main).

1. **Code signing (Authenticode).** Moved from 0.6 to 0.7, and no certificate exists yet.
   Recommended: ship 0.7 to testers unsigned with the SmartScreen "More info, then Run anyway"
   steps, and get a certificate (Azure Trusted Signing is the cheapest route) for 0.8. The docs
   keep the SmartScreen steps until signing is done.
2. **Update channel for testers.** Installed copies default to the **main** channel (hourly,
   nightly builds). Recommended: testers get **stable** by default (daily check, only tagged
   releases); Campton's PC stays on main.
3. **Version number.** 0.7.0 as asked (no 0.6.0 tag). The changelog explains that 0.7 includes
   the 0.6 work.

## Order of work

1. **Now:** this plan and the hand-off (done).
2. **Wait** for the two in-flight threads: "Remove the 'as it looks today' site section" and
   "Bring Lens Mobile to design and site parity".
3. **Merge wave (each PR passes the full Windows check, Campton taps merge):** 122, 96, then the
   fix-then-ship list in this order: 44 (new small PR), 73, 109, 120, 77, 60, 118, 113.
   Whatever isn't green by the cut moves to 0.7.1.
4. **Truth fixes:** the 0.6 leftovers, claims.md, PRIVACY/hosts cadence, tester channel default.
5. **Milestone refresh:** README (`node tools/site/gen-readme.mjs`), site copy and demos, Lens
   Guide and feature manifest (`node tools/guide/build-index.mjs`), LENS_FOR_AGENTS.md, docs/
   (TESTING, RELEASING, PRIVACY, claims), showcase media (`tools/media/showcase.mjs`).
6. **Bump** to 0.7.0 in the three files, move CHANGELOG Unreleased under `## [0.7.0]`, merge.
7. **Tag and publish** (Campton, see below). Run installer smoke, test the draft on a clean PC,
   publish. Lens on CAMPTOP is not restarted without Campton's yes.

## Publishing the .exe (Campton's steps)

Cloud threads can't push tags. After the bump PR merges:

1. Open https://github.com/CamptonsWorld/LensUI/releases/new
2. Choose a tag: type `v0.7.0`, pick "Create new tag on publish", target `main`.
3. Title `Lens v0.7.0`, paste the 0.7.0 CHANGELOG section, and tick "Set as a pre-release" so
   installed copies don't pick it up before it is tested.
4. Publish. Creating the tag starts `release.yml` (about 30 minutes on Windows). It finds the
   release you just published and uploads the NSIS `.exe`, the MSI, the updater `.sig` files,
   `latest.json` and `SHA256SUMS.txt` onto it (`gh release upload --clobber`). Check Actions ›
   release went green and the files are on the release page.
5. Install the `.exe` on a clean PC (or the installer smoke run). When it's good, edit the release,
   untick "Set as a pre-release" and save. Now `/releases/latest` and the in-app updater see it.

## After the build: whole-project Fable review

Campton's last step (2026-12-07): once everything is caught up, refreshed and built on GitHub with
the promised 0.6 features, run a Fable review of the entire project, fix the quick wins, and write
a one-page launch summary (`docs/plans/launch-summary-0.7.md`, also in project files).

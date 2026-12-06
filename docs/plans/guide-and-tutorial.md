# Lens Guide stays current, and tours: study plan

Status: wave 1 merged (PR 84); wave 2 in review   ·   Owner thread: "Keep Lens Guide current and add tutorial mode" (Lens Desktop project)

## The ask

Campton, 2026-12-06:

> Make sure that we are continuously updating Lens Guide and our docs, README, and Lens Intelligence / Lens Magic local LLM brain script runner type deal to understand every feature of Lens and be able to do everything and anything. But having a tutorial mode where Lens highlights an area and dims other areas and explains certain things with a skippable tutorial tool, and all of that could be pretty great to the level of depth that you recommend, suggest, and so on.

## What it's for

Lens gained a lot this week (Dashboard and the Lens orb, Lens menu, desktop row, Lens Chat, the store with plugins, pets, Lens Snip, camera gestures, Lens Browser settings). The Guide, the docs and Lens Magic only know a feature if someone remembers to tell them. This plan makes forgetting impossible (CI fails) and gives new people a calm way to learn a place: the screen dims, one area stays lit, a short card explains it, Skip any time.

## Audit (2026-12-06, before wave 1)

- **Lens Magic knew nothing about Lens's features.** Its system prompt (`src-tauri/src/ai/mod.rs` `system_prompt`) had no feature map: it could only reach settings through `lens_list_settings`. The Dashboard, Lens menu, Lens Chat, the store, pets and so on were invisible to it unless the person named them.
- **The Guide index** (`tools/guide/extract.mjs`) is generated from Settings cards, docs, commands and lessons, so Settings stay current by themselves. Surfaces outside Settings (Dashboard, Lens menu, desktop row, Lens Chat, Lens Snip window, store sections) had no entry unless a doc happened to mention them.
- **Anchors:** 43 `data-guide-id`s exist. None on the Dashboard, Lens menu, Quick settings, desktop row, Lens Chat or the store. `settings.nav.<page>` was documented in `anchors.ts` but never applied to the Settings nav.
- **Lessons:** 13, none for the Dashboard, the store, pets, music, Lens Snip or Lens Chat. Lesson text still says "Theme & Look" and "Windows & Quick" (now Appearance and Help & Feedback) in places; the new check catches wrong page ids and anchors, not wording.
- **LENS_FOR_AGENTS.md §3** was the most current list of surfaces, but nothing checked it. The Dashboard row had its columns swapped; Magic Start and the Guide had no row.
- **Thin features** (`node tools/guide/features.mjs --audit`): 34 of 44 have no anchor or no lesson. Biggest gaps: Quick settings, Lens menu, Lens Apps, Lens Chat, desktop row, widgets, Lens Snip.

## Research

- Product tours that work are **short (3 to 5 steps), started by the person or offered once, and always skippable**; auto-launched multi-screen tours get skipped and resented. Progress dots and Back help; one idea per step.
- Open source references: driver.js (MIT) and Shepherd.js (MIT) both draw the dim as one SVG with a cut-out and keep the lit element clickable; Intro.js is AGPL (not usable in Lens). We wrote our own (about 250 lines) because Lens is multi-window and the tour must travel between windows by event.
- Lens already has the pieces: lessons (`guide/*.md`), stable anchors, the coach ring (`CoachMarkLayer`) on every surface, first-time Hints (`src/ui/Hint.tsx`) and local progress.

## Design

**One source of truth: `guide/features.json`.** Each feature has `name`, `what` (under 160 characters), `open`, and what it owns: `surfaces`, Settings `tabs`, `anchors`, `coreApps`, `tools`, `doc`, `lesson`.

`node tools/guide/features.mjs` writes `src-tauri/src/ai/feature_map.md`; `--check` fails when:
- a surface in `src/main.tsx`, a Settings page, a `data-guide-id`, a core app or a `lens_*` tool isn't claimed (internal surfaces are listed with a reason);
- a feature's doc is missing, or its name isn't in LENS_FOR_AGENTS.md;
- a lesson points at a Settings page or anchor that doesn't exist.

The same check is a bun test (`src/__tests__/features.test.ts`), so it runs in the cheap `contract` job on every PR push. No new CI job.

- **Lens Magic** gets the feature map in every system prompt (`include_str!`, about 6.5 KB, kept under 9 KB by a test so local models cope).
- **The Guide** gets one "Feature" entry per feature, with Show me to its page or anchor.

**Tours.** A lesson with `tour: <surface>` in its front matter plays as a spotlight (`src/guide/tour.ts`, `TourLayer.tsx`, mounted on every surface beside the coach layer). Every step needs an anchor.
- The window dims (one flat luminance step, no blur), the lit area keeps a 2 px ring and stays clickable, and a matte card sits under, above or beside it.
- The card has progress dots, title, two lines, **Skip tour · Back · Next / Done**. Esc skips, arrows move, focus goes to Next.
- Reduced motion: no fades.
- The whole tour travels in the event, so any window can move it on.
- Finishing or skipping marks it seen locally and closes its first-time offer.

Entry points:
- the Guide's new **Tours** list;
- a search result's **Start tour**;
- a one-time Hint on the Dashboard ("New to the Dashboard?" › Take the tour, × or Hide all tips).

Tours never start by themselves.

Screenshots: `/mnt/project-files/guide-tour/` (before-*, after-*).

## Waves

- **Wave 1 (this PR):** manifest + check + Magic feature map + feature entries in the Guide; tours engine; Dashboard tour (5 steps) and Settings tour (5 steps); Dashboard and Settings nav anchors; LENS_FOR_AGENTS fixes.
- **Wave 2 (built 2026-12-06): a desktop-wide tour.** `tour` window (tauri.conf, `create: false`, capability entry), `guide_tour.rs`, ping/ready handshake (also fixes tours that start while their window is still building), rect exchange in physical pixels, anchors `topbar.quick` and `dock.settings`, `guide/00-desktop-tour.md` (orb, Quick settings, Dock, search, Settings), setup offer. Known limits: clicks on the lit area don't reach the window underneath during a desktop tour (the card's buttons move it on); mixed-DPI displays untested; a hidden Dock or Top Bar gets the card in the middle. Original scope: A full-screen, see-through `tour` window draws the dim over everything, and each window reports its anchor's screen rect, so one tour can walk the Top Bar orb, the Dock, Quick settings and the Dashboard. This needs a new Tauri window, a capability entry and a Windows check run. Offer it once at the end of setup ("Take a 1-minute tour").
- **Wave 3: more anchors and tours.** Add anchors on Quick settings, Lens menu, Lens Apps sections, Lens Snip, Lens Chat and the desktop row. Add tours: Lens Browser (left pane, Ask Lens, site buttons), Lens Apps, Lens Snip. "Show me around" on any lesson step that has an anchor.
- **Wave 4: Magic can run tours and Show me.** A `lens_guide_show` / `lens_guide_tour` tool, so "show me how to change the dock" from Lens Magic lights the place up. It takes no risk: reading and pointing only. Plus a `--audit` budget in CI (thin features may only go down).
- **Wave 5:** refresh lesson wording to today's page names; README and site "Learn Lens" section built from the manifest at the milestone refresh.

## Decisions

- 2026-12-06: tours are opt-in (Guide list, search, a one-time Hint). Never auto-start. Recommended depth: 5 steps per tour, one tour per big place.
- 2026-12-06: the manifest is hand-written, with CI checking it against the code, rather than fully generated: descriptions need a person's words, while ownership is checked automatically.
- 2026-12-06: the desktop tour is offered at the end of setup as a switch on the last page, off until the person turns it on (dev mode go-ahead to build at the recommended depth). It starts about a second after setup closes.

- 2026-12-06 (done in wave 2, matching PR 87): Campton decided the orb's left click will open Lens Browser instead of the Dashboard (another thread). When that lands, update the `orb` and `dashboard` rows in guide/features.json (the check can't see wording), and consider moving the first tour to Lens Browser.

## Proof

- `bun test src/__tests__`: features (12 tests) and guide tests pass. The full suite passes except the timing-sensitive ambient paint test, which is unrelated and flaky in the cloud.
- `node tools/guide/features.mjs --check`, `bun run lint:voice` and `bun run lint:motion`: clean.
- Parity harness screenshots of both tours; wave 2: `wave2-desktop-tour-*.png` (Top Bar, Dock and tour windows composed in one page, rects bridged between them).
- **Not yet checked on a real PC:** cross-window events, focus behaviour on the Dashboard (it closes when it loses focus), and DPI.

# Hand-off: Guide stays current + tours

Branch `claude/project-thread-9ne1zm`. Plan: `docs/plans/guide-and-tutorial.md`.

## State (2026-12-06)
- Wave 1 built, all tests pass (one flaky cloud timing test aside): `guide/features.json` (44 features), `tools/guide/features.mjs` (write / --check / --audit), `src/__tests__/features.test.ts`, Magic feature map in `system_prompt` (`src-tauri/src/ai/mod.rs`, `feature_map.md`), tours (`src/guide/tour.ts`, `TourLayer.tsx`, `guide/00-*-tour.md`), Dashboard + Settings nav anchors, Guide Tours list, Dashboard one-time Hint.
- Screenshots: `/mnt/project-files/guide-tour/` (before-*, after-*).
- Not checked on a real PC: cross-window tour events, the Dashboard's close-on-blur while a tour runs, DPI.

- Wave 2 built (desktop tour window + setup offer + orb copy for PR 87). Not checked on a real PC: the see-through window over every app, focus, rect accuracy at 125%/150% scaling and across monitors, the tour starting after setup closes.

## Rules for every future PR
- New surface, Settings page, `data-guide-id`, core app or `lens_*` tool → add it to `guide/features.json` and LENS_FOR_AGENTS.md §3, then `node tools/guide/features.mjs && node tools/guide/build-index.mjs`. The contract job fails otherwise.

## Next
- Wave 2 follow-ups: let clicks on the lit area pass through (WS_EX_TRANSPARENT region, or hide the overlay while the person clicks); one overlay per monitor.
- Wave 3: anchors on Quick settings, Lens menu, Lens Apps, Lens Snip, Lens Chat, desktop row; Lens Browser + Lens Apps tours.
- Wave 4: `lens_guide_show` / `lens_guide_tour` tools so Lens Magic can point and tour.

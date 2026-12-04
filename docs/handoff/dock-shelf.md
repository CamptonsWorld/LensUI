# Handoff: Dock pop-outs open like a shelf

Branch `claude/project-thread-lpf0xy` (CamptonsWorld/LensUI). Plan: `docs/plans/dock-shelf.md`. Rule: DESIGN.md §5.0.2.

## State

- Done: Settings shelf (CSS, `src/styles/global.css` › Shelf; `ControlCenterSurface.tsx` sets `data-shelf`), search shelf (`src/dock/shelf.ts`, `DockSurface.tsx`, field moved into `DockSearchDrawer.tsx`), Dock corners transition, checks updated, unit test, docs, CHANGELOG.
- Verified headless: dock-layout (192), dock-flash (36), dock-dismiss, dock-gear-finish, dock-keys, flyout-close, `bun test`.
- PR 37 open (https://github.com/CamptonsWorld/LensUI/pull/37): CI green, mergeable, not merged. Waiting on Campton to watch the before/after clips (`/mnt/project-files/dock-shelf/`, also in `Desktop\LensUI-handoff\dock-shelf\`) and say go.
- Not yet: seen on Campton's PC (real windows). Windows e2e runs only with the `ready` label.

## Next

1. Campton OKs the clips, then merge PR 37 (batch with other merges if several are ready).
2. On the PC: check that Settings from the gear and search both rise straight up with nothing in the Dock moving. If the clip reveal stutters on an older WebView2, switch to transform-only (see the plan's "Open / next").

## Gotchas

- `useGrowFromTrigger` now takes a `skip` ref; Settings passes it while joined to the Dock.
- Shelf CSS uses `html:root` so it beats `shell/dockEdge.css` (same specificity otherwise).
- The search panel's resting clip gives its shadow room (-48 px); the closed pose clips the sides to 0 so no hard shadow band shows while it rises.
- No conflict with Fable PR 33 (Rust hide rules only).

## Follow-up (2026-12-04): seam and short screens

- PR 37 merged. On CI (ubuntu fonts) Unified at icon size 34 came out ~5 px narrower than the 760 px panel: the panel's rounded bottom corners then sat over the joint and dock-layout found a seam. Fix in `DockSurface.tsx` (data-join): when the wider shape's corners would overhang by less than their radius, both square off (`flush`). Reproduced locally by forcing the pill to 755 px.
- The field moved into the shelf, so on a short Dock window (the 1366×640 visual shot) the 640 px panel ran off the top and hid the field. The shelf is now capped to the room above the Dock and the home grid is 52 px shorter, so the shelf keeps its old height.
- Goldens: Dock taskbar and look shots refreshed from main's CI log (job 144678748292); the Lens Browser goldens are left to Fable PR 36. The `dock-search-*` and `dock-finish-paper-search-*` goldens need a fresh CI log from this fix (the `ready` label), then `node tools/visual/from-log.mjs job.log tools/parity/golden`.
- Not mine but red on main: `polishGuardrails` (inline styles and `title=` in `src/chat/*` from PR 39).

## Follow-up (2026-12-04): seam in motion

Campton still saw a white seam mid-animation and on rapid clicks. `tools/robust/dock-seam-motion.mjs` (in the e2e robustness job) captures search and Settings opening, closing and toggled fast, dark and light, floating/unified/taskbar, at 1/10 speed via CDP, and fails on any light line at the joint (`SEAM_DEBUG=1` saves frames). Three causes, all fixed in PR 43:
- Settings closing unfused the Dock at once: `is-fused-top` is now held for `--lens-dur-close`.
- The joined pill faded border, shadow, background and radius: those now switch instantly while joined.
- The in-Dock search shelf's 10 px settle put a sub-pixel edge on the joint: removed (Settings, in its own window, keeps it).

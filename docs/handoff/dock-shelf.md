# Handoff: Dock pop-outs open like a shelf

Branch `claude/project-thread-lpf0xy` (CamptonsWorld/LensUI). Plan: `docs/plans/dock-shelf.md`. Rule: DESIGN.md §5.0.2.

## State

- Done: Settings shelf (CSS, `src/styles/global.css` › Shelf; `ControlCenterSurface.tsx` sets `data-shelf`), search shelf (`src/dock/shelf.ts`, `DockSurface.tsx`, field moved into `DockSearchDrawer.tsx`), Dock corners transition, checks updated, unit test, docs, CHANGELOG.
- Verified headless: dock-layout (192), dock-flash (36), dock-dismiss, dock-gear-finish, dock-keys, flyout-close, `bun test`.
- Not yet: seen on Campton's PC (real windows). Windows e2e runs only with the `ready` label.

## Gotchas

- `useGrowFromTrigger` now takes a `skip` ref; Settings passes it while joined to the Dock.
- Shelf CSS uses `html:root` so it beats `shell/dockEdge.css` (same specificity otherwise).
- The search panel's resting clip gives its shadow room (-48 px); the closed pose clips the sides to 0 so no hard shadow band shows while it rises.
- No conflict with Fable PR 33 (Rust hide rules only).

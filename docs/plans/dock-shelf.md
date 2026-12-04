# Dock pop-outs open like a shelf

Study plan for Campton's 2026-12-03 ask (CAMPTON_PHILOSOPHY.md §12). Kept up to date as the work moves.

## The ask

> Fix the settings fly out to match the finish of the dock, and don't make it fly diagonally. Create a smooth animation like the dock becomes a shelf that expands upwards without changing the size of the dock or the positioning of things. Make sure things are centred, so clicking the Looking Glass slides out the same way, up like a shelf.

## What was wrong

- **Settings flew in diagonally.** It used `useGrowFromTrigger`: the gear's rect was the origin, so Settings scaled up from the gear's corner of the Dock and slid towards the middle at the same time.
- **Search changed the Dock.** The text box grew inside the Dock row: on Floating and similar styles the Dock widened and the icons shrank and slid right; on bar styles the row was pinned and the field pushed the icons along; Unified hid its tray and clock. Only then did the results panel grow up out of it.
- **Finish.** PR 14 (merged earlier on 2026-12-03) made Settings wear the Dock's finish and kept the joined Dock on its finish. Re-checked here: `tools/robust/dock-gear-finish.mjs` passes all 14 finish/rim × theme cases on main and on this branch. If the PC still shows a mismatch, it is running a build from before PR 14.

## Design (DESIGN.md §5.0.2)

- The Dock never changes for a pop-out: same size, every icon in place.
- The panel rises straight out of the Dock's edge, centred on it: a clip uncovers it from the Dock outwards while it settles the last 10 px. No scale, no sideways move, no fade. Open spring (`--lens-ease-open`, `--lens-dur-open`), soft close (`--lens-ease-close`, `--lens-dur-close`).
- Search: the field moves to the top of the shelf. The glass stays a Dock icon and lights (running dot) while open. Asking Lens shows only the field.
- Settings: `data-shelf="<edge>"` on `.cc-shell`; CSS transitions on the surface glide's classes. Taskbar style keeps the Start-menu open that grows from its button.
- The joined Dock corners square off on the same spring (0 → square over `--lens-dur-pop`), round softly on close.
- Top, left and right Docks rise away from their edge the same way.

## Checks

- `tools/robust/dock-layout.mjs`: 192 renders (8 styles × edges × sizes × closed/open). New: opening search moves no icon and keeps the Dock's size and place (±1 px), and the field is in the shelf. Seam check at the join still runs.
- `tools/robust/dock-flash.mjs`: search panel may be as wide as the Dock when the Dock is wider than 760 px (Unified with its tray now stays as it is).
- `tools/robust/dock-dismiss.mjs`, `dock-gear-finish.mjs`, `dock-keys.mjs`, `flyout-close.mjs`: pass.
- `src/__tests__/dockShelf.test.ts`: poses, wiring and tokens.
- Before/after clips (slowed about 9×): `/mnt/project-files/dock-shelf/`.

## Open / next

- On Campton's PC: watch the real Settings window rise (native window, real WebView2). The clip transition is compositor-friendly in current Chromium; if it stutters on an older WebView2, fall back to transform-only (translate from behind the Dock).
- Reopening search during its close glide restarts the rise from closed instead of reversing mid-way (rare; acceptable for now).

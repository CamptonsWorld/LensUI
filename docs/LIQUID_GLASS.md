# Liquid glass

**Liquid** is a Dock material: clear glass that shows your wallpaper, softly frosted, with light caught
along its edges. Because every Lens flyout wears the Dock's material (DESIGN.md §3.9), picking it puts
the same glass on the Dock, the Top Bar, Quick settings, the Launcher, search, menus, notifications
and Settings.

It is an original Lens material in the spirit of the glass people know from recent desktops. No
other system's artwork, icons or names are used.

- Pick it: Settings › Dock & Bar › **Glass** (quick look), or Look › Material and rim › Glass & light › **Liquid**.
- Ask for it: "liquid glass dock", "glass", "frosted", "glassmorphism" all find it (`findDockFinish`).
- Frost, the older see-through material, became Liquid: a saved `frost` (or `glare`) reads as `liquid`.

## Why it is built this way

Every Lens surface is its own see-through window. CSS `backdrop-filter` only blurs what is inside a
window, never the desktop behind it (docs/CORE_PATCH_PLAN.md §4), so the old Frost was a tint with
no frost at all. A live blur would also be redone on every frame something moves under it, and the
rule is no `backdrop-filter` in new code (DESIGN.md §9; docs/SMOOTHNESS.md G-16). Windows' own
acrylic fills a whole window rectangle and can't follow a rounded pill (same section of the patch plan).

Lens draws the wallpaper itself, so it can do better with less:

1. **One still per wallpaper.** When the wallpaper changes, the wallpaper window draws it once into a
   160 px canvas with a blur and a little extra colour (`makeGlassStill`), about 5 KB as a JPEG, and
   keeps it in `localStorage` (`lens.liquidGlass.v1`), which every Lens window shares. Other windows
   hear about a new one through the browser's own `storage` event. No Rust, no IPC.
2. **Painted where the window is.** A window wearing Liquid paints that still as a background fixed to
   the window and offset by the window's place on its screen, at the screen's size. The frosted
   picture lines up with the real wallpaper underneath, so the glass reads as glass.
3. **A tint worked out per wallpaper.** The still carries a 16×9 grid of its colours. Each window
   finds the least tint of the theme's surface that keeps text at 4.5:1 over the worst cell, with the
   sheen counted in (`glassScrim`). A calm dark wallpaper under a dark theme gives clear glass; a
   bright one gives smoked glass; a light theme over a bright sky is nearly clear.
4. **Light, drawn once.** A sheen from the top left, bright inner edges and a soft inner glow
   (`.df-liquid` in src/dock/finishes.css). Gradients and shadows only.

Nothing is blurred live and nothing runs per frame. At rest the cost is one small picture per
window, composited like any other background. `bun run lint:motion` counts two fewer
`backdrop-filter` rules than before (Frost's are gone).

## Text stays readable

| Surface | Text checked | Target |
|---|---|---|
| Panels and menus (Quick settings, Launcher, search, Settings, notifications, context menus) | body ink and secondary ink, moved half way to the body ink | 4.7:1 (0.2 of headroom for the washes cards lay on a panel) |
| The Dock plate and the Top Bar (a clock, a few labels) | body ink and secondary ink, moved most of the way to the body ink | 4.5:1 |

- The secondary ink on glass is set by the finish (`--lg-secondary`, `--lg-secondary-bar`), so the
  number checked is the number painted.
- On a dark theme the sheen is at most 13 % white, on a light theme 24 %. If a theme's own text is so
  close to the line that even a full tint fails with the sheen, the sheen is halved, then dropped.
  Text comes before shine.
- App icons are never tinted or recoloured (AGENTS.md §1).

## When it turns to frost

The same finish with a full tint: a frosted solid in the theme's colour with the same edges.

| When | Why |
|---|---|
| Windows' transparency effects are off | The person asked Windows for no see-through surfaces |
| Reduced transparency, high contrast (Lens or Windows) or forced colours | Same request, stronger |
| Lens isn't drawing the wallpaper (Windows' own picture) | There is no still to line up; the tint is 90 %, never a see-through pane |
| A live scene whose frame can't be read back, or an HTML wallpaper | Same |

## Limits, said plainly

- **Windows behind a panel don't show through.** The glass shows the wallpaper, not other apps'
  windows. Showing those needs a live capture of the screen, which costs what this design avoids.
- **Live scenes give one still**, taken about two seconds after the scene starts. The glass doesn't
  move with the scene.
- **Several screens:** the still is the main screen's wallpaper, placed per screen. With "same on
  every screen" it lines up everywhere; with a different picture per screen, the other screens'
  glass shows the main screen's picture. A still per screen is the next step.
- **The edge doesn't bend the picture.** True refraction needs a displacement filter over a moving
  backdrop. The lit edges give the thickness instead.
- Not yet looked at on a real PC: alignment at 125 % and 150 % scaling and on a second screen with a
  different scale. The rig below checks 100 %.

## Where it lives

| File | What it holds |
|---|---|
| `src/themes/glass/liquid.ts` | The still (`makeGlassStill`, `saveGlassStill`), the tint (`glassScrim`, `glassInks`) and `applyLiquidGlass`, which sets `--lg-wall`, `--lg-scrim`, `--lg-scrim-bar`, `--lg-sheen` and the secondary inks on `<html>` |
| `src/surfaces/WallpaperSurface.tsx` | Makes the still when a picture or video loads, and once for a scene |
| `src/hooks/useLensState.ts` | Calls `applyLiquidGlass` with the theme's surface and inks on every config change. Does nothing unless the finish is Liquid |
| `src/dock/finishes.css` `.df-liquid` | The layers: light, tint, still |
| `src/dock/finishes.ts` | The finish entry and the retired `frost` and `glare` ids |

## Tests and pictures

- `src/__tests__/liquidGlass.test.ts`: the tint is the least that keeps the target for every cell,
  sheen included; clearer over dark than over bright; no cells means frost; the stylesheet has no
  `backdrop-filter` and no blur.
- `node tools/robust/build.mjs && node tools/parity/backdrop/build.mjs && node tools/parity/layouts/shoot.mjs`
  draws whole desks from the real surfaces with the real still (`liquid-obsidian`, `liquid-dune`,
  `liquid-daylight`, `liquid-frost-glass`, and `liquid-off` for the frost fallback).
- Visual goldens `liquid` and `flyfinish-palette-liquid` replace the Frost ones (tools/visual/run.mjs,
  recorded on CI).

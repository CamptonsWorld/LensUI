# Skin kits

Status: wave 1 in 0.7.5 (five kits). Plan doc with research and legal rules: https://claude.ai/artifact/6yPua7DTmkNpmSdSQ5dR8q

## What a kit is

A look (docs/THEME_LOOKS.md) recolours and re-textures Lens. A **skin kit** goes one step further and
redraws a desktop era's parts: the taskbar or Dock's shape, the Start button, app buttons, the tray,
the Top Bar and the Launcher as a Start menu. A kit is one id on a look (`kit`, `LOOK_KITS` in
src/themes/looks/look.ts). The look puts `data-look-kit` on `<html>`, and src/themes/kits/kits.css
draws from it. A theme file can name a kit but can never carry CSS.

## Wave 1 (0.7.5)

| Kit | Look | Draws on | What changes |
| --- | --- | --- | --- |
| bevel-95 | Bevel 95 | Taskbar Dock style | 30 px grey raised bar, bevelled Start button with its word, raised app buttons, the app in front pressed in on a dither, sunken tray with the time, Launcher with a vertical "Lens" banner |
| meadow-blue | Meadow Blue | Taskbar Dock style | 30 px blue gradient bar, green rounded start pill, blue app buttons, light blue tray strip, Launcher with a blue header and a two-tone body |
| sky-glass | Sky Glass | Taskbar Dock style | 40 px smoked glass bar, round glossy orb, wide app buttons that glow in the accent on hover, a show-desktop strip at the far end, a two-pane Launcher |
| gel-candy | Gel Candy | Floating Dock | Glass shelf with icon reflections, triangle marks under open apps, pinstripe Top Bar and Launcher |
| quiet-hills | Quiet Hills | Floating Dock and Top Bar | Black Top Bar with a bold clock, a flat dark Dock with dot marks, a dark rounded overview |

## Rules

- A kit only draws. It never hides a control, never moves anything and never changes a setting.
  Applying a look still offers its Dock style and layout as separate buttons with Undo.
- Copy the layout and feel, never files or names. No OS logo, wallpaper, font file or sound ships.
- High contrast and Windows forced colours turn kits off.
- Kits on the Taskbar style draw nothing on other styles, so a person who keeps their own Dock sees
  the look without the kit.

## Not in wave 1

- Bundled open fonts (Selawik, Cantarell, Wine Tahoma, W95FA): kits use the look's local font stacks.
- Kit cursors and icon packs, a menu-bar mode for Gel Candy, the Activities overview for Quiet Hills.
- The other eleven looks' kits (Silk Bloom, Dune Studio, Frost Glass, Neon Tiles, Ember Terminal and the rest).
- Title bars of other apps' windows: they keep the DWM tint and caption overlay the looks already set.

## Checks

- `bun test src/__tests__/skinKits.test.ts`: every kit has one look, ids only, high-contrast gate, no loads.
- On screen: `node tools/robust/build.mjs && node tools/parity/backdrop/build.mjs && LOOKS_ONLY=look-bevel-95,look-meadow-blue,look-sky-glass,look-gel-candy,look-quiet-hills node tools/parity/looks/shoot.mjs`.

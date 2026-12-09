# Liquid glass: study plan

Asked for by ORION on 2026-12-08: "the glassmorphic liquid glass thing that Mac has", across the
whole of Lens. Shipped spec: [docs/LIQUID_GLASS.md](../LIQUID_GLASS.md).

## What people want from it

A surface that looks like a thick, clear pane: the wallpaper visible and softened behind it, light
caught on the edges, and controls that read as floating on glass. It is the look of current phone and
desktop systems, and the most asked-for finish on desktop-customising forums.

## What was weighed

| Way | Looks | Costs | Verdict |
|---|---|---|---|
| CSS `backdrop-filter` | Blurs only what is inside one window; Lens windows are see-through, so nothing | Per-frame when anything moves | No: it doesn't work here and breaks DESIGN.md §9 |
| Windows acrylic (DWM system backdrop) | Real blur of everything behind | Fills the whole window rectangle, 8 px corners only, Windows 11 22H2+, flicker on show | No for the Dock; stays an experiment for rectangular flyouts (`func.realGlass`) |
| Screen capture, blurred | Real blur of everything | A capture and a blur per frame, on every glass window | No |
| SVG displacement for bent edges | True refraction | Re-run whenever the plate changes size (Dock magnify) | Not now |
| **A pre-blurred still of the wallpaper, lined up** | The wallpaper frosted behind every glass surface, edges lit | One 160 px draw per wallpaper change | **Yes** |

## Decisions

- It is a Dock finish, so every flyout gets it for free and the pickers, search, the assistant and
  `.lenstheme` files already know how to carry it.
- Frost folds into it. The pickers keep four families of six.
- Text first: the tint is computed, never guessed. The targets are in the spec.
- Obsidian stays matte by default. Liquid is a choice.

## Next, in order of worth

1. Look at it on CAMPTOP at 100, 125 and 150 % and on the second screen. Fix alignment if it drifts.
2. A still per screen, for "a different picture on each screen".
3. Refresh the still for live scenes every few minutes while on mains power.
4. Glass that picks dark or light ink from the wallpaper, like the materials with their own ink do.
5. Bent edges with a displacement map on a still, if it can be shown to cost nothing at rest.
6. Windows' own wallpaper as the still when Lens isn't drawing one.

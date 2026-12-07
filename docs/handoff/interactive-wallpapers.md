# Handoff: interactive wallpapers

Thread "Build a stunning new set of interactive wallpapers", branch `claude/project-thread-xgvf07`.
Plan: [docs/plans/interactive-wallpapers.md](../plans/interactive-wallpapers.md).

## Where it is

- Wave 1 built: 13 scenes in `src/playground/wonders/` (6 Lens, Ink = WebGL Fluid MIT, 6 Paper
  Shaders Apache 2.0), registered first in `src/playground/registry.ts`, listed first in the
  Wallpaper picker (`src/wallpapers/virtual.ts`, kind `interactive`).
- Credits: `docs/licenses/wallpapers.md`, `docs/THIRD_PARTY_NOTICES.md`.
- Fable pass over the six Lens scenes: done. PR 118 open (card stills committed).
- 2026-12-07 evening: the old sets retire (Campton). Settings › Appearance › Interactive wallpapers
  replaces the Creator card (`wonders/ui/WondersCard.tsx`); picker, setup, tour, theme looks, Command
  and voice show the new set; `backdrop_migration.rs` step 2 moves people once with backup + Undo.
  The 0.7 review's fix list is done (see the plan). Rust module tests were run in a stub crate on
  Linux (the app crate needs Windows); the real `cargo test` runs in CI with the `ready` label.
- Iteration screenshots: `/mnt/project-files/interactive-wallpapers/` (copies on the PC under
  Desktop\LensUI-handoff\interactive-wallpapers when synced).

## How to see them

    node tools/parity/wonders/build.mjs
    node tools/parity/wonders/shoot.mjs "wonder-rain?t=5&path=swirl&loops=1" "wonder-sea?t=4&mx=0.6&my=0.3"
    node tools/parity/wonders/thumbs.mjs     # redraws public/wallpapers/interactive/*.jpg

Params: t (seconds), mx/my (cursor 0..1, y from top), click=x,y & after, path=swirl, opt=key:value.

## Not done yet

- Never run on a real GPU. Needs CAMPTOP timing (ask Campton first; no restarts until the next milestone).
- Desktop input reaches only the primary screen's wallpaper.
- Lens Apps › Wallpapers lists only LIVING_PAINTERS; the store thread (PR 116) should add
  `WONDER_SCENES` (name, blurb, `wonderArt()` for the card).

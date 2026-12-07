# Lens films

Commercials and motion graphics for Lens, made with [Remotion](https://www.remotion.dev) (video as
React code). Every shot is a real Lens surface: the recordings and stills in `docs/media`, the brand
orb, the particle galaxy clip, and Lens's own Living Themes painter, which runs live inside the film.
Plan and roadmap: [`docs/plans/commercials.md`](../../../docs/plans/commercials.md).

## Iterate without big renders

```sh
cd tools/media/films
npm install                 # once
npm run studio              # Remotion Studio: scrub the timeline, edit, see it instantly
npm run stills              # one half-size PNG per scene in out/stills (about 10 s)
npm run stills -- browser 150   # one scene at one frame
npm run preview             # whole film, 1080p mp4 (light encode) + small gif (about 1 min)
npm run preview -- magic    # one scene only
npm run render              # 1920x1080 final
```

Most changes are one file:

| Change | Where |
|---|---|
| Words, scene order and length | `src/storyboard.ts` |
| Sound effects and when they play | `src/sound.ts`; the sounds themselves in `scripts/sfx.py` (`npm run sfx`) |
| A scene's layout or motion | `src/scenes/<Scene>.tsx` |
| Colours, font, motion curves | `src/theme.ts` (taken from `src/styles/motion.css` and the brand kit) |
| Which real recordings are used | `scripts/assets.mjs` (copies from `docs/media`) |
| Dock styles, retro and Linux themes | `scripts/shoot.mjs` (`npm run shoot`, draws them from the real frontend) |

Each scene is also its own composition (`Scene-open`, `Scene-docks`, ...), so Studio can show one
scene alone.

## Rules the film keeps

- Real Lens only, never a mock-up (`docs/plans/launch-v1.md` §5.2, `docs/claims.md`).
- Flat matte: Obsidian `#09090b`. Nothing floats: screens sit in sunken wells, buttons are raised
  Lens keys (`src/styles/raised.css`), the site name sits in a recessed pill, captions are flush bars.
- Type is flat Arial (Liberation Sans where Arial isn't installed), never rounded.
- Motion uses Lens's open spring and soft close curve; things rise a few pixels, never scale from 0.
- The orb billows; it never spins.
- Copy follows `docs/VOICE_AND_STYLE.md`. Lens Magic's lines are imported from `src/lensmagic/brand.ts`.
- Credit makers: ArtCraft, WordCraft and DeckCraft are storytold's.
- Sound effects are drawn from scratch by `scripts/sfx.py`, so there is nothing to license. Music comes later.

When a Lens surface changes, re-record it (`tools/media/record.mjs`, `tools/media/showcase.mjs`), then
re-run `npm run preview`. The film picks up the new files.

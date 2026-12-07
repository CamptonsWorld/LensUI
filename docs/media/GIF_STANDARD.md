# The GIF standard

Every GIF and clip in the README and on the website meets this bar. Campton set it on 2026-12-07 with the Dock tour: smooth, rich, and plainly showing what Lens can do. The encoder is [`tools/media/lib/reel.mjs`](../../tools/media/lib/reel.mjs). Use it for every new reel, and don't hand-roll ffmpeg.

## What a reel shows

- **Real surfaces only.** Every frame is the real Lens frontend (the parity and robust harnesses) or the real code behind it. For example, the pointers come from `src-tauri/src/win_cursors.rs` through `tools/media/cursors/render.rs`. Never a mock-up.
- **Lens's default look first.** Obsidian, the Matte Dock and the dusk wallpaper (`docs/media/looks/look-dune-dusk.webp`). Then every option, in the order people meet them: quick looks, then styles, then materials, then finer settings. End back on the default.
- **Everything, not a sample.** If Lens has 8 styles, the reel shows 8. Read the lists from source (`src/dock/styles.ts`, `finishes.ts`, `presets.ts`, `src/cursors/types.ts`), so a new option joins on the next run.
- **One label per frame.** A flat matte chip (`#0b0b0d`, 1px `#2a2a30` border, no shadow), a dim kicker plus the name, for example "Glass finish  Frost". It stays in one corner for the whole reel.
- **Show movement when it's real.** Hovers, spinners and moving backdrops are captured frame by frame and played at 30 fps. To speed an animation up, pause it and step `animation-delay`. Don't fake movement with crossfades.
- **Framing.** The subject fills the frame, so crop to it. The Dock is captured at 2x on a 620 × 170 desk. Windows are captured at 1440 × 860. Nothing personal and no real accounts are on screen.

## How it is encoded

| | |
| :--- | :--- |
| Master | H.264 MP4, 30 fps, 1280 wide, CRF 20 (the website plays this) |
| Transitions | 0.35 s crossfade between clips. Stills hold 0.8 to 1.5 s |
| README GIF | 960 px at 25 fps, palette of 160 colours, Bayer dither (scale 5), at most 9 MB. The encoder steps down (880/25, 800/20, 720/20, 640/15) only if a reel won't fit, and prints what it used |
| Poster | WebP of the first frame |

When a GIF won't fit at 960/25, split the reel into two, the way Lens Browser has `browser-tour` (layouts and tabs) and `browser-looks` (themes, a moving backdrop, tools). Don't drop frames or shrink it. Features can show more than one GIF in the README (`readmeClips` in `tools/site/content/features.mjs`).

## Redrawing

```sh
node tools/robust/build.mjs && node tools/parity/browser/build.mjs
PARITY_PRESETS=obsidian node tools/parity/browser/shoot.mjs
node tools/site/build.mjs
node tools/media/showcase.mjs
node tools/site/gen-readme.mjs
```

Older clips made by `tools/media/record.mjs` (Command, Snip, Guide and the rest) predate this standard. Bring each one up to it when its feature next changes.

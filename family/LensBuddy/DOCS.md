# Lens Buddy: how it's built

The bottom doc. [README.md](README.md) is the top one. Everything here runs in a browser or a Lens
window: TypeScript, React 19 and WebGL 2, with no new dependency and no asset file.

## The layers

1. **The engine** (`src/buddy/engine.ts`). One `BuddyEngine` per figure. Every value is a spring
   (`spring.ts`). Idle life (breathing, blinks, glances, wandering), attention (the eyes lead, the head
   follows, the body trails), moves layered on top (`moves.ts`, 22 of them, each a pure function of
   time), Lens states (`setMagic`: thinking, acting, waiting, done, trouble), the talk's phases
   (`setTalk`, `word`) and the four states a viewer sees (`states.ts`: loading, idle, searching, enter).
   `step(dt)` returns a pose. No DOM, so it is tested without a canvas.
2. **The look** (`types.ts`, `style.ts`, `looks.ts`, `wear.ts`, `render/shape.ts`). A `BuddyStyle` is
   plain data: body (`ray` broad, `iris` slender), material, colours, eyes, lashes, mouth, hair, one
   thing in each of five places and its colour, and the shape sliders. `readStyle` turns anything
   (a stored note, an address, a shared file) into a valid style.
3. **The renderer** (`render/`). The head is made from maths at start-up (`head.ts`), hair and hats from
   the head's own maths (`hair.ts`, `wearMeshes.ts`). The body is a soft shape worked out per pixel
   (`body.ts`, `shaders.ts`): drawn flat from the front, and as a ray-marched solid once it turns more than
   a few degrees, crossfaded between. `layout.ts` holds the three shots (full, bust, close-up).
   `renderer.ts` survives a lost graphics context and compiles in the background, so the window never
   freezes.
4. **The view** (`BuddyView.tsx`). A canvas that runs one frame loop while it can be seen, follows the
   pointer, turns on a drag, zooms on the wheel and eases between shots. `embed.ts` is the same figure as
   one plain script, about 112 KB, for pages without React (the phone page and the website).
5. **The studio** (`studio/`). The whole window is the stage, with one docked panel: Look, Body, Face,
   Outfit, Moves and Voice. It holds no behaviour of its own: every key calls the engine or changes one
   field of the remembered settings (`store.ts`, `useBuddySettings.ts`).
6. **The talk** (`talk/`). One small state machine (`machine.ts`, `runner.ts`, `useTalk.ts`) with three
   ports: a brain, a voice and a microphone (`ports.ts`). Lens fills them with Lens Magic, Lens Voice and
   Lens's microphone (`lensPorts.ts`); the preview, the app and the website fill them with stand-ins
   (`samples.ts`, `voicebox.ts`). Every ask goes out with tools off. Nothing about a talk is kept.

## Lens's seams

- **What Lens is doing** comes from the pet's own reading (`src/pets/life/magicLink.ts` in LensUI), so the
  Buddy and the pet never disagree (`lensLink.ts`, `mirror.ts`).
- **The brain** is Lens Chat's AI picker (`talk/brains.ts`), plus Claude on your own Claude plan through
  your own Claude Code (`talk/plan.ts`, `talk/planPort.ts`), answered by Lens Core.
- **The window** is `src/surfaces/BuddySurface.tsx` and `src-tauri/src/buddy.rs` in LensUI; the page in
  Settings is `src/settings/pages/BuddyPage.tsx`. Both sit behind `LENS_BUDDY=1` until it ships.
- **The phone** gets a Buddy as a `lensbuddy:` line (`share.ts`, `phoneLink.ts`).

## Working on it

```
bun run buddy:play        http://127.0.0.1:5180/play: the studio and the phone, reloaded on every edit
                          /studio/show.html: just the Buddy, full screen, playing the show
bun run buddy:app         the same in a window of its own (apps/buddy)
bun run parity:buddy      screenshots of every scene in three theme packs, into tools/parity/buddy/shots/
node tools/parity/buddy/build.mjs --preview   the browser preview (the page linked in the README)
node tools/parity/buddy/sweep.mjs             turns it through every move and state, fails if it comes apart
bun test src/__tests__/buddy                  the tests, all without a canvas
```

These run from a LensUI checkout: the preview borrows Lens's styles, controls and mocks from folders this
copy doesn't carry.

## The show

`tools/parity/buddy/show.tsx` plays `show/script.ts`: about a minute of looks, things to wear, a turn,
a talk in sample lines, Lens states and moves, with a short line along the bottom of each part. Made for
recording. Its address options (`at`, `loop`, `captions`, `bg`, `who`, `name`, `free`, `hud`) are listed
at the top of the file.

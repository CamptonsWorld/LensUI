# Interactive wallpapers

Study plan for Campton's ask of 2026-12-07: the living wallpapers "are terrible". Bring them up to
wonderfully beautiful, viral, polished backgrounds, Fable reviewed, with a different variety from
what we have, to show off what interactive wallpapers can be. Bundle free MIT (or similarly
permissive) projects from GitHub as a standard.

Thread: "Build a stunning new set of interactive wallpapers". Branch `claude/project-thread-xgvf07`.

## What people share and keep

Research (Wallpaper Engine workshop top lists, PC Gamer and Make Tech Easier round-ups, Shadertoy
and CodePen favourites, the shader sites designers post on X):

- **Things you can touch.** The wallpapers people film and post are the ones that answer the
  cursor: fluid you stir, glass that bends, water that ripples, fog you wipe. Cursor play is the
  hook; a still screenshot is not.
- **Calm scenes with life in them.** Rain on a window, a moonlit sea, fireflies, layered
  mountains. These are the long-term keepers: beautiful when you ignore them.
- **Audio reactive.** Wallpaper Engine's most loved feature. Lens already reads the speaker level
  (one number, `music_level`, no audio captured) for the Now Playing scene.
- **Designer gradients and materials.** Mesh gradients, liquid metal, god rays and smoke are what
  2025-26 product sites use; Paper Shaders is the open library behind many of them.

What we had: 9 Living painters (CPU, half-res pixels, flat 2D shapes: Sky, Moonlight, Seasons...),
the Playground scenes and Backdrop Lab gradients. None react to the cursor in a way you'd film.

## The set (wave 1, 13 scenes)

All are Playground scenes (`src/playground/wonders/`), so they inherit the wallpaper host's pause
rules. Each has a Colours or Look choice and "Move to the music".

| Scene | Origin | Cursor | Click | Music |
|---|---|---|---|---|
| Liquid Glass | Lens | One glass drop follows it; the others melt into it | Ripple through the glass | Drops swell |
| Coral | Lens | Seeds new reaction-diffusion growth along its path | Plants a ring bloom | Faster growth |
| Night Rain | Lens | Wipes the fog off the window (mists back slowly) | Wipes a round window | Lightning on the beat |
| Moon Sea | Lens | The moon follows it; its light path follows on the water | Ripple on the water | Brighter glitter |
| Paper Peaks | Lens | Paper layers shift like a diorama | A flock of paper birds | Sky breathes |
| Fireflies | Lens | They gather round it; grass leans away | They scatter | They blink together |
| Ink | WebGL Fluid Simulation (MIT) | Pushes glowing ink | A splash | Splashes on beats |
| Mesh Gradient, Liquid Metal, Gem Smoke, Smoke Ring, God Rays, Warp | Paper Shaders (Apache 2.0) | The picture leans towards it; moving fast quickens it | Kicks the motion | Speed and a small pulse |

Licences and credits: `docs/licenses/wallpapers.md`. Paper's files are vendored unchanged with
their LICENSE and NOTICE; the fluid port keeps the MIT notice in its header.

## The old sets retire (0.7)

Campton, 2026-12-07, on Settings › Creator still showing Lens Nebula, Lagoon, Polar Curtain and the
rest: "these should have updated to our new set and retire the old sets".

- **Every picker shows the new set:** Settings › Appearance › Interactive wallpapers (the Creator
  section: stills, one live preview on hover, each scene's own choices, Set as wallpaper with Undo,
  and "Make your own" for Backdrop Lab), the wallpaper picker, setup, the tour, theme looks, and
  Command and voice ("play the night rain wallpaper"; old names like "aurora" still work).
- **Built-in Backdrop Lab looks retire as wallpapers.** Backdrop Lab stays for looks people make.
- **One move, once, with Undo** (follow-through rule 6): `backdrop_migration.rs` step 2. A built-in
  look, a pre-0.6 scene, or a look played from Backdrop Lab under a built-in name becomes the closest
  interactive wallpaper (`PRESET_TO_WONDER`, 61 looks, mirrored in `wonders/retired.ts` with a test).
  Theme-coloured looks and theme pack looks go to Mesh Gradient. Looks people made and renamed stay.
  The old settings are backed up to `backups/pre-0.7-wallpaper.json` and kept in the file, one
  notice says what changed, and Settings offers Undo for now. A 0.6 "Undo for now" ends here.

## Fixes from the 0.7 review

- The music poll stops by itself half a second after the last frame (covered, fullscreen, battery,
  Calm), and starts again on the next one.
- WebGL context loss: the scene rebuilds when the context comes back (sleep, driver reset).
- No pile of live previews: every card and setup tile is a still; one live preview at a time.
- Ink keeps its ink when quality steps down (`rescale` hook; its grids follow the screen).
- No silent 8-bit fallback for simulations: a driver without float targets fails the scene cleanly.
- Paper Shaders licence checked in the 0.0.84 npm tarball: Apache-2.0, LICENSE identical.
- Tests: `src/__tests__/wonders.test.ts` (Pointer, Quality, music poll, picker settings, stills)
  and the migration tables in `backdropMigration.test.ts` and the Rust module.
- Every picker turns the cursor input on (`wonders/apply.ts`); before this, the picker didn't.

## How it is built

- `gpu.ts`: one WebGL2 context per scene, programs, half-float targets, `Pointer` (smoothed
  cursor 0..1, velocity, clicks, and a slow wander when the cursor is away so nothing looks
  frozen) and `Quality` (internal resolution starts at the scene's scale and steps down 15 % after
  2 s of late frames; never back up past the start).
- `scene.ts`: `makeWonder()` turns hooks (init, step, render) into a Playground `SceneModule`
  with standard uniforms (uTime, uRes, uMouse, uMouseVel, uPresence, uClicks[4], uLevel, uBeat).
- `music.ts`: one shared poll of `music_level` at 15 Hz, only while a visible scene has "Move to
  the music" on; beat detection on the client.
- Picker: `src/wallpapers/virtual.ts` lists them first, kind `interactive` (badge "Interactive"),
  id `scene:<id>`; applying sets the wallpaper host's `scene`.
- Stills for cards: `public/wallpapers/interactive/<id>.jpg` from `tools/parity/wonders/thumbs.mjs`.
- Screenshot rig: `tools/parity/wonders/` (build.mjs, shoot.mjs, entry.ts with cursor paths).

## Performance rules

- Scenes draw at 0.5 (0.6 for Paper) of CSS pixels, upscaled by CSS, 30 fps cap (Ink 60).
- The host already stops the loop when the wallpaper is covered, in fullscreen apps or games, on
  battery, with Calm or reduced motion; previews use smaller grids.
- Simulations run on their own grids (Coral at 0.3 of CSS pixels, Ink 128 cells, Rain's fog at
  1/6) so a quality step doesn't reset them.
- Not yet measured on a real GPU. SwiftShader (software) timings are in the PR; GPU timing on
  CAMPTOP needs Campton's yes (standing rule: no restarts until the next milestone).

## Waves

1. **Wave 1 (this PR):** the 13 scenes, the GPU base, picker cards, plan, credits, Fable pass.
2. **Wave 2:** desktop input on every screen (today only the primary screen gets cursor events,
   see lens-wallpaper-screens), store listing (Lens Apps › Wallpapers, PR 116 owns that page),
   setup offers one interactive wallpaper, GPU timing on CAMPTOP.
3. **Wave 3:** more community picks after a licence check (e.g. a physarum slime scene, a
   boids flock), a shareable `.lensscene` preset for each scene's settings, a 3 s clip per scene
   for the site's wallpaper gallery.
4. **Wave 4:** retire or fold the old Living painters that no longer earn their place (Campton
   decides which stay).

## Open questions for Campton

- Which of the 13 lead the picker and setup? (Proposed: Night Rain, Liquid Glass, Moon Sea.)
- Keep the old Living painters next to these, or retire them in wave 4?
- Coordinate: the particle galaxy (draft PR 100) owns Lens Studio's rail; these live in the
  picker until that lands, then join its Wallpapers section.

# Particle galaxy: the Space wallpaper rebuilt from light, and one Lens Studio

Status: wave 1 built (2026-12-06) on branch `claude/project-thread-w8yn2q`. Not yet seen on Campton's monitors.
Thread: "Rebuild the galaxy wallpaper as particle scene". Screens and clips: project files `particle-galaxy/`
(copies in `Desktop\LensUI-handoff\particle-galaxy`).

## The ask

Campton, 6 December 2026:

> My current desktop background with the spiraling galaxy is low fidelity and using tricks to animate [...] the
> meteors should have their own kind of effect. The spiraling galaxy should collect more of its pink and swirls.
> It's kind of just rotating a flat image unnecessarily. And the smoke should be actually trailing and genuinely
> coming out instead of using tricks everywhere. And then the eclipsed planet with the moon and then the black hole
> in the top left need more love. We're going for a Gaussian splat Three.js kind of look, but without polygons and
> we're going for extreme particle effects. [...] let's have that add to the quality of the desktop creator, Zen
> creator, live wallpaper thing merged into one feature, cleaned up UX, UI pass, and the Fable pass.

## Research: what Flint Engine's Ley Lands does

`Desktop\Flint Engine\the-ley-lands\the-ley-lands.html` is one file of raw WebGL2. Its depth comes from four things,
not from geometry:

1. **High dynamic range.** Everything draws into half-float targets, so many faint glows add up instead of clipping.
2. **Soft points.** Fireflies, spores and stars are point sprites with a Gaussian falloff (`exp(-r*6)` halo plus a
   sharp `exp(-r*40)` core), added together.
3. **Bloom chain.** Threshold, a 4 to 6 level downsample, an additive upsample.
4. **Film grade.** ACES tone curve, a little sharpening, vignette and grain.

So the "Gaussian splat look" here means: everything is soft splats of light in HDR, then bloom and a film curve.

## What wave 1 built

`src/studio/zen/space/renderer.ts` (no Three.js, no picture files, about 1,000 lines):

| Part | How it moves for real |
| --- | --- |
| Galaxy | 110k stars on ellipse orbits, inner ones faster. The arms are a density wave: a log spiral that turns slowly, and stars light up pink as they pass through it, so the arms hold their shape while the stars swirl. Dust lanes darken the trailing edge. Gas streams inward along the arms ("collects its pink"), a bulge and a one-sided jet. |
| Smoke | A GPU simulation (transform feedback). Puffs are born at small sources, ride a curl-noise flow and grow and fade as they age, so the gas river pours out of the galaxy and the nebula billows. Streaklines, not a sliding texture. |
| Meteors | A hot head, a 96-point streak, a soft lingering train and embers that drop off and cool from white to pink. |
| Black hole | A thin Doppler-bright disc (the side coming towards you is brighter) on Kepler orbits. A lens pass bends the picture round the shadow, so the far side of the disc arcs over the top; the near half is drawn after the lens. Photon ring. |
| Planet, moon, dark world | Billboard spheres: a dark night side with faint bands, a backlit atmosphere rim and a thin warm crescent. The moon orbits and passes in front. |
| Asteroids | Faceted convex rocks (random planes) made of opaque splats with face normals, lit by the galaxy, tumbling. |
| Sky | Deep gradient and faint dust, plus thousands of stars, a few with four-point sparkles. |

The scene is `space` in the Playground registry, so a wallpaper set to the old Space scene (Campton's
`wallpaper.json`, `scene=space`) shows the new one with no change. The old layered picture (third-party art, licence
unclear) never reached main and is no longer needed.

### Frame budget (performance thread finding: the galaxy was the biggest idle cost)

- Capped at **24 fps**; pauses with every other wallpaper (covered, full screen, games, battery saver) and draws one
  still frame under reduced motion or Calm (all from the Playground runner).
- Draws at **0.7 of device pixels** (Balanced; 0.5 Light on your PC, 1.0 Sharpest).
- **Adaptive size:** `FrameBudget` lowers the drawing size by 10 % steps (down to half) when frames run late, and
  raises it slowly when they are on time.
- The deep sky renders at half size every 48 frames and is reused; smoke puffs draw at half size; rock points facing
  away are skipped.
- Measured so far only on software GL (SwiftShader, 1280 x 720, Balanced): 271 ms a frame before these cuts, 122 ms
  after. Software GL is roughly 50 to 100 times slower than a GPU. **GPU time on CAMPTOP still to measure** (wave 3).

## One Lens Studio (the merge)

Before: Backdrop Lab (gradients), the 3D scenes tab and the Wallpaper picker were three screens, reached by a
segmented switch in two of their title bars and a "Wallpapers" chip, while the picker had its own "Backdrop Lab"
button back.

Now: Lens Studio has **one rail on the left: Scenes, Gradients, Wallpapers**. Every view keeps the same title bar
shape (Lens Studio › view) and the same window buttons; the switch and the extra chips are gone. Space is the first
scene in the list.

## Beauty standards (docs/BEAUTY_STANDARDS.md)

| Standard | Space |
| --- | --- |
| 1 One light | The galaxy core lights the rocks; the planet and moon share one sun behind them. |
| 2 No blown-out shapes | Core exposure and bloom threshold tuned so the nucleus keeps a falloff. Needs a look on a real monitor. |
| 3 Light falls off | Every splat is Gaussian; bloom is exponential. |
| 4 Distance softens | Far stars smaller and dimmer; smoke is softer than the galaxy. |
| 6 Form has shading | Rocks: lit face, side and rim. Planet: night side, rim, crescent. |
| 7 No banding | HDR targets, film grain. |
| 8 Calm motion | Outer arms turn once in about 7 minutes, the camera floats on a 2-minute figure of eight. |
| 9 Readable desktop | Busiest parts sit away from the Top Bar and Dock middles. Not yet checked in context. |
| 10 Cheap to run | See Frame budget. |

## Waves

1. **Wave 1 (built):** renderer, scene, Studio tile and stage (Motion, Meteors, Glow, Twinkle), one Lens Studio
   rail, tests (`src/__tests__/space.test.ts`).
2. **Wave 2: the Zen creator in splats.** Campton's ask is for floating islands "of the Gaussian splats", like Flint.
   Draw Zen islands as dense surface splats (the rock method, with grass and foliage as coloured splat clusters) and
   reuse this renderer's HDR, bloom and grade, so every scene in the Studio shares one look. Keep `lens-scene/1`.
3. **Wave 3: on Campton's PC.** GPU ms at idle on all three displays (175 % scale), In context check over the Top
   Bar and Dock, tune exposure on a real panel. Only after Campton says yes to a refresh.
4. **Wave 4: Fable pass** over `src/studio/` (Backdrop Lab, Zen, Space, picker): correctness, perf, consistency.
5. **Later:** look-around on the desktop, more meteors kinds (fireballs that flash the rocks), a comet.

## Decisions

- Name stays "Space" (scene id `space`) so existing wallpapers carry over.
- The rail labels: Scenes, Gradients, Wallpapers. Open to Campton.

## Handoff (keep current)

- Branch `claude/project-thread-w8yn2q` = main + PR 34 (Zen scenes, conflicts resolved) + this work. If PR 34 merges
  first, merge main in; the conflicts were only `LENS_FOR_AGENTS.md` (keep both log lines) and `src/guide/indexData.ts`
  (take main's, then `node tools/guide/build-index.mjs`).
- Look at it headless: `node tools/parity/zen/build.mjs`, then open `tools/parity/zen/out/index.html?ui=1&view=zen`
  in Chromium with `--use-angle=swiftshader` and pick Space. The standalone prototype (one HTML file, fastest for
  tuning numbers) is in project files `particle-galaxy/prototype/`.
- Tuning lives in the shader strings at the top of `renderer.ts`: `GAL_V` (arms: `aa` winding 4.3, `arm` power 9),
  `SMK_U`/`SMK_V` (sources, curl amplitude, puff sizes), `MET_V`, `BHD_V`, `PLAN_F`, `ROCK_V`; layout in `GAL`, `BH`,
  `PLANET`, `DARKWORLD` and `buildRocks`.
- Campton's stable copy already plays `scene=space`; it will show this scene once a build with it reaches the PC.
  Don't restart or rebuild Lens on CAMPTOP without Campton's yes.

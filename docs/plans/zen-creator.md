# Zen scenes: study plan

Status: **wave 1 built (PR open)** · Owner thread: "Plan the 3D desktop scene creator" (Lens Desktop project) ·
Branch `claude/project-thread-zs9uyt` · Handoff: [docs/handoff/zen-scenes.md](../handoff/zen-scenes.md)

Related: [backdrops-0.6.md](backdrops-0.6.md) (one animated desktop), [docs/BACKDROP_LAB.md](../BACKDROP_LAB.md),
[docs/ZEN_SCENE_FORMAT.md](../ZEN_SCENE_FORMAT.md) (the stable format agents write), [pets.md](pets.md) (same
"spec + preview" pattern), DESIGN.md §5 (motion) and §9.6 (frugal CI).

## The ask

Campton, 3 December 2026 (12/3 notes, first item under LENS DESKTOP):

> Three.js or whatever desktop Zen Creator / Live Model Creator
> - Floating Island Models
> - Ensuring Stable .md for it

Coordinator's brief from the same notes: research the approach (performance as a live wallpaper on Windows, pausing
when covered or full screen, fit with Backdrop Lab from the 0.6 plan), write this plan, then build a first version.

Campton, 3 December 2026 (follow-up in the project chat):

> The backdrop Creator in the settings of the area is faulty and slow we need to create a robust fix make it more
> user friendly and deeply upgrade the quality of the themes that we already have And ensuring that we have live
> wallpapers such as the sun being the proper position for the over the water one and upgrade the quality at least
> in three polish areas because it kind of looks flat without lighting and make sure we Master rust and 3js for
> things that we're creating so that they're lightweight and functional and easy to approach

> assesss beauty and polish standards of this too and make a beauty standard dock of live wallpaper things and
> feature we do

(With a screenshot of Moon Sea on their desktop: blown-out moon, flat sky, smeared glints.)

## What it's for

Backdrop Lab makes flat, moving colour. Some people want a *place* on their desktop: a few small islands floating in
a dusk sky, a waterfall falling off one edge into the clouds, a slow camera drifting round them. It should feel like
looking out of a window at a tiny calm world, cost almost nothing while you work, and vanish the moment a window or
game needs the screen. And because every scene is a small text file with a stable format, anyone's AI (Lens Magic,
Claude, a local model through MCP) can write a new one from a sentence.

## Research

**Live wallpapers on Windows.**
- Wallpaper Engine and Lively both pause (not just throttle) when an app is maximised or full screen, per monitor,
  and both offer "pause on battery". Lively's [performance notes](https://github.com/rocksdanister/lively/wiki/Performance)
  recommend pausing over lowering quality: a paused page uses ~0 % GPU. People mostly complain about GPU use when
  a wallpaper keeps drawing under a game ([Steam discussions](https://steamcommunity.com/app/431960/discussions/2/3374780959386084217/)).
- Lens already has all of this: `win_wallpaper.rs` `start_pause_monitor` sends `lens://wallpaper-pause` with
  `covered` / `fullscreen` / `battery` / `saver`, and the Playground runner stops its `requestAnimationFrame` loop
  while paused. A new scene that plugs into the runner gets every rule for free.
- WebView2 throttles timers in hidden windows but the wallpaper window is never "hidden" to it (it sits behind the
  desktop icons), so Lens's own pause is what saves power, not the browser's
  ([WebView2 performance](https://learn.microsoft.com/microsoft-edge/webview2/concepts/performance)).
- **Gap found:** "covered" only checks the primary screen (`foreground_covers_primary`). Side screens keep drawing
  under a maximised window. Wave 3 fixes this per screen.

**Three.js for a wallpaper.** ([Codrops guide](https://tympanus.net/codrops/2025/02/11/building-efficient-three-js-scenes-optimize-performance-while-maintaining-quality/),
[100 tips](https://www.utsubo.com/blog/threejs-best-practices-100-tips), [R3F scaling](https://r3f.docs.pmnd.rs/advanced/scaling-performance))
- Cap the pixel ratio and adapt it from the frame time; cap the frame rate (30 is plenty for slow scenes).
- Few draw calls: merge each island into one mesh, draw trees, rocks and cloud puffs as `InstancedMesh`.
- Flat-shaded low-poly with vertex colours needs no textures, so nothing to load and nothing to decode.
- Shadow maps are the single most expensive thing; keep them off by default, one small map on "High".
- `powerPreference: "low-power"` so laptops stay on the integrated GPU.
- Three.js is MIT, 0.187.0 (Oct 2026). Loaded only by the wallpaper window and the Studio when a scene is shown
  (dynamic `import("three")`), so no other surface pays for it.

**Floating islands as a look.** The classic recipe (many open-source low-poly demos): a grassy cap with a wobbly
rim, an inverted rocky cone underneath with noise, a few cone pines or ball trees, rocks, a thin waterfall, puffy
cloud clusters, warm sun plus a cool sky fill, fog that matches the horizon. All of it can be generated from a seed,
which keeps the file tiny. We write our own generator; no models or code are copied.

## Fit with Backdrop Lab and 0.6

0.6 decided "an animated desktop means Backdrop Lab, and nothing else" so there is one place to learn. Zen scenes
keep that promise:

- They live **inside Lens Studio**, as a second tab next to Backdrop Lab ("Gradients | 3D scenes"), with the same
  stage, the same "Set as live wallpaper" button and toast with Undo.
- On the desktop they are the `zen` wallpaper scene, played by the same runner, crossfade and pause rules as the
  `backdrop` scene. Settings › Wallpaper still has three choices; "Backdrop Lab" covers both kinds.
- It does not bring back the retired cursor-reactive scenes: no mouse hook, no desktop input.

## Gaps filled

- **Pausing:** covered, full screen, games, battery and saver come from the runner. Reduced motion or Calm draws
  one still frame. Do Not Disturb: motion slows (wave 2).
- **Cost:** 30 fps cap, resolution 0.5-1x adapted from frame time, shadows off unless "High", instancing.
- **GPU resets:** on `webglcontextlost` the scene stops and rebuilds on restore.
- **Multiple screens:** each wallpaper window runs its own copy. Wave 3 gives a span option (one wide camera).
- **No WebGL:** the canvas shows a CSS gradient of the sky colours.
- **Untrusted files:** every field is clamped and every colour checked; unknown fields are dropped; at most 12
  islands, 40 trees each, 200 particles; the file is capped at 16 KB (wallpaper scene options are capped at 32 KB).
- **Undo:** "Set as live wallpaper" returns the old settings; the toast's Undo puts them back.
- **How it's found:** Lens Studio tab, `/scene` in Command (wave 2), "Lens, make me a floating island scene"
  through the low-risk tool (wave 2), MCP `lens_scene_create` + `lens://scene/spec` (wave 2).
- **AI tiers:** no AI needed: pick a scene, press Shuffle, drag sliders. With an AI: describe it in words; the AI
  writes a scene file that arrives as a preview you keep or discard (never applied without you).
- **Share:** copy or paste the scene as text, or save a `.lensscene` file (wave 2 for files).

## Design

- Stage first: the live 3D canvas fills the Studio; drag to look around, scroll to move closer, double-click to go
  back to the scene's own camera.
- Left: the scenes (live thumbnails would be costly, so still renders made once and cached).
- Right: Basic controls only: Islands, Trees, Clouds, Time of day (dawn, day, dusk, night), Motion, plus Shuffle.
  Advanced (colours, water, particles, quality) folded.
- Bottom: **Set as live wallpaper** (main button), Copy scene, Paste scene.
- Matte chrome, monochrome controls, colour only in the scene itself. Same Studio window, same shortcuts.

## Waves

- **Wave 0, Backdrop Lab fix (this PR, Campton's follow-up):** Settings › Creator no longer stalls (thumbnails
  compile shaders off the page's thread, one blocking compile per tick at most, colour placeholders until drawn;
  long tasks on opening went from a worst of 324 ms to 160 ms on software GL, near zero where the driver compiles
  in parallel); "Open Backdrop Lab" always opens (it used to toggle a Studio that was already open shut); errors
  read as sentences. Sea horizon rebuilt to [docs/BEAUTY_STANDARDS.md](../BEAUTY_STANDARDS.md): sun disc with limb,
  corona and wash; horizon haze; Fresnel water with the glitter path under the sun. Layered hills relit the same way
  (crisp disc, tight corona, horizon wash, rim light on crests). Light beam
  relit (source glow, spreading shaft, highlight shoulder).
- **Wave 1 (this PR):** format v1 + normaliser + generator (pure, tested), Three.js renderer, 6 built-in scenes
  (Floating isles, Dusk isles, Night isle, Blossom garden, Snow peaks, Lagoon), the `zen` wallpaper scene, the
  3D scenes tab in Lens Studio with Basic controls, Shuffle, copy/paste, Set as live wallpaper with Undo,
  `docs/ZEN_SCENE_FORMAT.md`, bun tests, headless screenshots. Done when: tests pass, screenshots look right in a
  real browser with WebGL, voice check passes.
- **Wave 2:** MCP `lens_scene_create` + `lens://scene/spec` (preview, keep or discard), `/scene` in Command, voice
  tool, `.lensscene` files, DND slows motion, Advanced panel polish, LENS_FOR_AGENTS.md abilities.
- **Wave 3:** per-screen "covered" pause in `win_wallpaper.rs`, span one camera across screens, more pieces
  (bridges, lanterns, small houses, birds), day/night following the theme Schedule.
- **Wave 4:** QA on Campton's PC (3 displays, one at 175 %): GPU and CPU use while idle and covered, a game, battery.

## Decisions

- 2026-12-03 (thread): Three.js (MIT), dynamic import, no other new dependencies.
- 2026-12-03 (thread): lives inside Lens Studio beside Backdrop Lab to keep 0.6's "one animated desktop" promise.
- **Open:** the name people see. Working name "Zen scenes" (tab "3D scenes"). Campton's notes say "Zen Creator /
  Live Model Creator".
- **Open:** should a Zen scene be offered in setup's wallpaper step? Proposed: not until wave 4 QA.

## Proof

- Wave 1: `src/__tests__/zen.test.ts`, 19 tests (normaliser, limits, determinism, clouds off the camera path,
  budgets, edits, wallpaper options, and that docs/ZEN_SCENE_FORMAT.md names every field). Full unit suite passes.
  Screenshots from headless Chromium (SwiftShader WebGL) with `tools/parity/zen/shoot.mjs`: all 6 scenes draw,
  880 to 2,640 triangles, 14 to 34 ms a frame on software GL. Copies in project files `zen-scenes/`.
  **Not yet run on a real PC** (GPU use idle and covered is wave 4).

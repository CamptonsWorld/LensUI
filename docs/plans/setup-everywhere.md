# Setup on every PC

Status: in progress (setup only). Owner: Campton. Asked 2026-12-10: "make sure all machines can run
it, and lens adjusts certain things to make it smooth that way. be clever without losing ANY feel".

## What it does

First-run setup picks a quality tier quietly (`src/setup/perfTier.ts`) and keeps the same look and
motion on every PC. No notice, no setting; reduced motion is honoured as before.

- **full**: everything as designed.
- **lite**: the faintest star layer goes, the glass buttons blur 8 px instead of 20 px, the live
  wallpaper previews draw at 20 fps and 0.6× resolution, and on a software GPU (SwiftShader,
  Microsoft Basic Render, no WebGL) the wallpaper previews draw their 2D stand-in instead of building
  a GL context, and the Build your Dock page starts its live demos one after another (the Dock
  first, then the Top Bar, then the desktop row) instead of together. Every transition keeps its
  duration and easing.
- **Both**: nothing in setup's background animates while setup isn't the window in front.

The first tier comes from cheap signals (cores, memory, renderer name, a big screen on few cores, a
battery under 20% and not charging). Then real frames are watched: over a quarter of 60+ recent
frames missed steps down to lite at the next page change, never mid-page and never back up.
`?perf=lite|full` forces a tier; Startup Lab has **Setup quality** for it.

## Fixes that help every tier

- The Backdrop wallpaper compiled its shaders synchronously when it started. Where the GPU compiles
  in the background, it now does it there (`engine/renderer.ts` `readyFor`, `scene.ts`).
- The wallpaper page drew each small tile with its own WebGL context (nine contexts). The tiles are
  now stills from one shared renderer (`ThumbnailService`).

## Measured (setup page in headless Edge, Startup Lab, 2026-12-10)

Longest work on opening the Backdrop Lab page:

| Machine | Before | After |
|---|---|---|
| This PC, full speed | 3200 ms | 109 ms |
| 4× CPU slowdown | 2000 ms | 630 to 760 ms |
| GPU off (software rendering) | 8700 to 10900 ms | 108 ms |

The other pages are bound by starting the live demos' scripts (Dock page 1.1 to 3.5 s to its preview
at full speed, 4 to 6 s at 4× slowdown). Prefetching the next demo and warming it in a hidden frame
were both tried and measured: neither helped consistently, so neither shipped.

Starting the Dock page's demos one after another (lite, 4× CPU slowdown, median of five runs each):
the Dock shows in 5130 ms instead of 6456 ms, and the longest single task is 939 ms instead of
1011 ms. The total work is the same; the Dock, the part you try, simply comes first. Runs vary by
±1.5 s, so the gain is real but modest.

## Follow-up (not in this job)

- Feed the same tier to real Lens surfaces: the Backdrop wallpaper, glass blur in the Dock and Top
  Bar, the desktop widgets' animations.
- The live demos each start the whole Lens shell bundle; a slimmer entry per demo is the next
  real saving for every page (1 to 3.5 s to a preview at full speed).

# Third-party wallpapers: credits and licences

Lens ships these open-source projects as interactive wallpapers. Their notices stay with the code;
this page lists them in one place. Lens's own scenes (Liquid Glass, Coral, Night Rain, Moon Sea,
Paper Peaks, Fireflies) are part of Lens under its own licence.

## Ink: WebGL Fluid Simulation

- Project: https://github.com/PavelDoGreat/WebGL-Fluid-Simulation by Pavel Dobryakov, by way of
  the webgl-fluid package (https://github.com/cloydlau/webgl-fluid) by Cloyd Lau.
- Licence: MIT. Copyright (c) 2017 Pavel Dobryakov; Copyright (c) 2020-present Cloyd Lau.
- In Lens: `src/playground/wonders/community/fluid.ts`, a port to GLSL ES 3.00 and the Lens
  runner. The full MIT notice is in the file header. Changes: Lens frame loop and desktop input,
  idle splats, palettes, splats on music beats, no sunrays pass.

## Paper Shaders

- Project: https://github.com/paper-design/shaders (https://shaders.paper.design) by Paper.
- Licence: Apache License 2.0. Copyright 2026 Paper.
- In Lens: `src/playground/wonders/community/paper/vendor/`, files from
  `@paper-design/shaders` 0.0.84 copied unchanged except for removed source-map comments.
  `LICENSE` and `NOTICE` sit beside them. Lens's own mount (frame loop, cursor, music, presets) is
  `src/playground/wonders/community/paper/scenes.ts`.
- Scenes: Mesh Gradient, Liquid Metal, Gem Smoke, Smoke Ring, God Rays, Warp.

Powered by Paper Shaders: https://shaders.paper.design

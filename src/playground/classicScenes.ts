import type { SceneModule } from "./types";
import { sandScene } from "./scenes/sand";
import { fluidScene } from "./scenes/fluid";
import { flowFieldScene } from "./scenes/flowfield";
import { constellationScene } from "./scenes/constellation";
import { rainScene } from "./scenes/rain";
import { auroraScene } from "./scenes/aurora";
import { starfieldScene } from "./scenes/starfield";
import { skyClockScene } from "./scenes/skyclock";
import { ambientModule } from "./ambient/module";
import { backdropScene } from "../studio/backdrop/scene";
import { LIVING_SCENES } from "./living/module";

/** Every scene but the interactive wallpapers, which are heavier (GPU shaders, ~95 KB). The website
 *  demo loads only these, to stay inside its page-weight budget (tools/site/check.mjs). */
export const CLASSIC_SCENES: SceneModule[] = [
  sandScene,
  fluidScene,
  flowFieldScene,
  constellationScene,
  auroraScene,
  rainScene,
  starfieldScene,
  skyClockScene,
  // Theme backdrop: the slow ambient scene matching the active theme pack (docs/AMBIENT.md).
  ambientModule,
  // Backdrop Lab looks as a live wallpaper (docs/BACKDROP_LAB.md).
  backdropScene,
  // Living Themes: the real sky, Sun and Moon (docs/LIVING_THEMES.md).
  ...LIVING_SCENES,
];

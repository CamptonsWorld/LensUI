import type { SceneModule } from "./types";
import { WONDER_SCENES } from "./wonders";
import { CLASSIC_SCENES } from "./classicScenes";

export { CLASSIC_SCENES };

/** Gallery order: the interactive wallpapers, then playful, then calm. */
export const SCENES: SceneModule[] = [
  // Interactive wallpapers: GPU scenes that answer the cursor, the clock and the music.
  ...WONDER_SCENES,
  ...CLASSIC_SCENES,
];

export function sceneById(id: string | null | undefined): SceneModule | null {
  return SCENES.find((s) => s.id === id) ?? null;
}

/** Scene used by idle mode when nothing else is chosen. */
export const DEFAULT_IDLE_SCENE = "aurora";

/**
 * The interactive wallpapers (docs/plans/interactive-wallpapers.md): Lens's own, then the best
 * of the open-source community with their licences kept (docs/licenses/wallpapers.md).
 */
import type { WonderModule } from "./scene";
import { glassWonder } from "./lens/glass";
import { coralWonder } from "./lens/coral";
import { rainWonder } from "./lens/rain";
import { seaWonder } from "./lens/sea";
import { peaksWonder } from "./lens/peaks";
import { firefliesWonder } from "./lens/fireflies";
import { fluidWonder } from "./community/fluid";
import { PAPER_WONDERS } from "./community/paper/scenes";

export const WONDER_SCENES: WonderModule[] = [glassWonder, coralWonder, rainWonder, seaWonder, peaksWonder, firefliesWonder, fluidWonder, ...PAPER_WONDERS];

export function wonderById(id: string): WonderModule | undefined {
  return WONDER_SCENES.find((w) => w.id === id);
}

/** Every world that comes with Lens, with the size of its grid cell (smaller means more and finer discs). */
import type { Scene } from "../sculpt";
import { blossomShrine } from "./blossom-shrine";
import { clockTower } from "./clock-tower";
import { coralReef } from "./coral-reef";
import { cornerCafe } from "./corner-cafe";
import { crystalCave } from "./crystal-cave";
import { dinoValley } from "./dino-valley";
import { dragonKeep } from "./dragon-keep";
import { fairground } from "./fairground";
import { foodStall } from "./food-stall";
import { greenhouse } from "./greenhouse";
import { hauntedHouse } from "./haunted-house";
import { holidayMarket } from "./holiday-market";
import { lighthouse } from "./lighthouse";
import { moonBase } from "./moon-base";
import { mushroomHollow } from "./mushroom-hollow";
import { neonBlock } from "./neon-block";
import { nightBedroom } from "./night-bedroom";
import { nightTrain } from "./night-train";
import { oasis } from "./oasis";
import { observatory } from "./observatory";
import { penguinBay } from "./penguin-bay";
import { snowCabin } from "./snow-cabin";
import { snowGlobe } from "./snow-globe";
import { spaceStation } from "./space-station";
import { stormShip } from "./storm-ship";
import { ufoFarm } from "./ufo-farm";
import { volcano } from "./volcano";
import { windmill } from "./windmill";

export const SCENES: Record<string, { scene: () => Scene; cell: number }> = {
  observatory: { scene: observatory, cell: 0.036 },
  "food-stall": { scene: foodStall, cell: 0.034 },
  lighthouse: { scene: lighthouse, cell: 0.035 },
  "coral-reef": { scene: coralReef, cell: 0.034 },
  "moon-base": { scene: moonBase, cell: 0.034 },
  "snow-cabin": { scene: snowCabin, cell: 0.036 },
  windmill: { scene: windmill, cell: 0.034 },
  "blossom-shrine": { scene: blossomShrine, cell: 0.035 },
  "mushroom-hollow": { scene: mushroomHollow, cell: 0.034 },
  "dragon-keep": { scene: dragonKeep, cell: 0.034 },
  "night-train": { scene: nightTrain, cell: 0.034 },
  "clock-tower": { scene: clockTower, cell: 0.034 },
  "crystal-cave": { scene: crystalCave, cell: 0.036 },
  volcano: { scene: volcano, cell: 0.035 },
  fairground: { scene: fairground, cell: 0.034 },
  "neon-block": { scene: neonBlock, cell: 0.034 },
  "penguin-bay": { scene: penguinBay, cell: 0.034 },
  "snow-globe": { scene: snowGlobe, cell: 0.033 },
  oasis: { scene: oasis, cell: 0.034 },
  "haunted-house": { scene: hauntedHouse, cell: 0.034 },
  "night-bedroom": { scene: nightBedroom, cell: 0.032 },
  "storm-ship": { scene: stormShip, cell: 0.034 },
  "dino-valley": { scene: dinoValley, cell: 0.034 },
  "corner-cafe": { scene: cornerCafe, cell: 0.033 },
  "space-station": { scene: spaceStation, cell: 0.033 },
  "ufo-farm": { scene: ufoFarm, cell: 0.034 },
  "holiday-market": { scene: holidayMarket, cell: 0.034 },
  greenhouse: { scene: greenhouse, cell: 0.032 },
};

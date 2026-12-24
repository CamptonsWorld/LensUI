/** Every world that comes with Lens, with the size of its grid cell (smaller means more and finer discs). */
import type { Scene } from "../sculpt";
import { balloonRise } from "./balloon-rise";
import { blossomShrine } from "./blossom-shrine";
import { bowling } from "./bowling";
import { breakfast } from "./breakfast";
import { buildingSite } from "./building-site";
import { candyLand } from "./candy-land";
import { chessNight } from "./chess-night";
import { christmasEve } from "./christmas-eve";
import { circus } from "./circus";
import { clockTower } from "./clock-tower";
import { coralReef } from "./coral-reef";
import { cornerCafe } from "./corner-cafe";
import { crystalCave } from "./crystal-cave";
import { deepSea } from "./deep-sea";
import { desertDiner } from "./desert-diner";
import { dinoValley } from "./dino-valley";
import { dragonKeep } from "./dragon-keep";
import { fairground } from "./fairground";
import { fishTank } from "./fish-tank";
import { fishingHarbour } from "./fishing-harbour";
import { foodStall } from "./food-stall";
import { greenhouse } from "./greenhouse";
import { hauntedHouse } from "./haunted-house";
import { holidayMarket } from "./holiday-market";
import { hotSpring } from "./hot-spring";
import { jungleTemple } from "./jungle-temple";
import { lighthouse } from "./lighthouse";
import { marbleRun } from "./marble-run";
import { marsRover } from "./mars-rover";
import { miniGolf } from "./mini-golf";
import { moonBase } from "./moon-base";
import { mushroomHollow } from "./mushroom-hollow";
import { neonBlock } from "./neon-block";
import { nightBedroom } from "./night-bedroom";
import { nightTrain } from "./night-train";
import { oasis } from "./oasis";
import { observatory } from "./observatory";
import { oldArcade } from "./old-arcade";
import { oldComputer } from "./old-computer";
import { onStage } from "./on-stage";
import { penaltyKick } from "./penalty-kick";
import { penguinBay } from "./penguin-bay";
import { pinball } from "./pinball";
import { planetDrive } from "./planet-drive";
import { planetModel } from "./planet-model";
import { poolDay } from "./pool-day";
import { raceTrack } from "./race-track";
import { recordPlayer } from "./record-player";
import { robotWorkshop } from "./robot-workshop";
import { rollerCoaster } from "./roller-coaster";
import { rooftopCourt } from "./rooftop-court";
import { skiSlope } from "./ski-slope";
import { skyWhale } from "./sky-whale";
import { snowCabin } from "./snow-cabin";
import { snowGlobe } from "./snow-globe";
import { spaceStation } from "./space-station";
import { stormShip } from "./storm-ship";
import { sushiBar } from "./sushi-bar";
import { treehouse } from "./treehouse";
import { ufoFarm } from "./ufo-farm";
import { volcano } from "./volcano";
import { windmill } from "./windmill";
import { wizardStudy } from "./wizard-study";
import { zenGarden } from "./zen-garden";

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
  "sky-whale": { scene: skyWhale, cell: 0.034 },
  "planet-drive": { scene: planetDrive, cell: 0.034 },
  "zen-garden": { scene: zenGarden, cell: 0.034 },
  "balloon-rise": { scene: balloonRise, cell: 0.034 },
  "wizard-study": { scene: wizardStudy, cell: 0.032 },
  "jungle-temple": { scene: jungleTemple, cell: 0.034 },
  "planet-model": { scene: planetModel, cell: 0.033 },
  treehouse: { scene: treehouse, cell: 0.034 },
  "rooftop-court": { scene: rooftopCourt, cell: 0.033 },
  "ski-slope": { scene: skiSlope, cell: 0.034 },
  "pool-day": { scene: poolDay, cell: 0.034 },
  "on-stage": { scene: onStage, cell: 0.033 },
  "candy-land": { scene: candyLand, cell: 0.034 },
  "robot-workshop": { scene: robotWorkshop, cell: 0.032 },
  "desert-diner": { scene: desertDiner, cell: 0.033 },
  "fishing-harbour": { scene: fishingHarbour, cell: 0.034 },
  "chess-night": { scene: chessNight, cell: 0.032 },
  "deep-sea": { scene: deepSea, cell: 0.033 },
  "old-arcade": { scene: oldArcade, cell: 0.032 },
  "hot-spring": { scene: hotSpring, cell: 0.034 },
  "mars-rover": { scene: marsRover, cell: 0.034 },
  "record-player": { scene: recordPlayer, cell: 0.033 },
  "christmas-eve": { scene: christmasEve, cell: 0.034 },
  pinball: { scene: pinball, cell: 0.029 },
  bowling: { scene: bowling, cell: 0.033 },
  "fish-tank": { scene: fishTank, cell: 0.031 },
  "marble-run": { scene: marbleRun, cell: 0.031 },
  "old-computer": { scene: oldComputer, cell: 0.031 },
  breakfast: { scene: breakfast, cell: 0.032 },
  "race-track": { scene: raceTrack, cell: 0.033 },
  "penalty-kick": { scene: penaltyKick, cell: 0.033 },
  "mini-golf": { scene: miniGolf, cell: 0.033 },
  "building-site": { scene: buildingSite, cell: 0.034 },
  circus: { scene: circus, cell: 0.034 },
  "roller-coaster": { scene: rollerCoaster, cell: 0.034 },
  "sushi-bar": { scene: sushiBar, cell: 0.032 },
};

/** Every world that comes with Lens, with the size of its grid cell (smaller means more and finer discs). */
import type { Scene } from "../sculpt";
import { airshipDock } from "./airship-dock";
import { alienGarden } from "./alien-garden";
import { antHill } from "./ant-hill";
import { arcadeCorner } from "./arcade-corner";
import { balloonRise } from "./balloon-rise";
import { bambooGrove } from "./bamboo-grove";
import { bathtub } from "./bathtub";
import { beanstalk } from "./beanstalk";
import { beaverDam } from "./beaver-dam";
import { beeGarden } from "./bee-garden";
import { bigWave } from "./big-wave";
import { blackHole } from "./black-hole";
import { blossomShrine } from "./blossom-shrine";
import { blueChina } from "./blue-china";
import { blueprint } from "./blueprint";
import { bonsai } from "./bonsai";
import { bookTown } from "./book-town";
import { bookshopRain } from "./bookshop-rain";
import { bowling } from "./bowling";
import { breakfast } from "./breakfast";
import { buildingSite } from "./building-site";
import { canalCity } from "./canal-city";
import { candyLand } from "./candy-land";
import { capsuleHotel } from "./capsule-hotel";
import { castaway } from "./castaway";
import { catCafe } from "./cat-cafe";
import { catPiano } from "./cat-piano";
import { chainReaction } from "./chain-reaction";
import { cheeseMoon } from "./cheese-moon";
import { chessNight } from "./chess-night";
import { christmasEve } from "./christmas-eve";
import { circuitCity } from "./circuit-city";
import { circus } from "./circus";
import { clawMachine } from "./claw-machine";
import { clockShop } from "./clock-shop";
import { clockTower } from "./clock-tower";
import { cloudCastle } from "./cloud-castle";
import { cometVillage } from "./comet-village";
import { comicPage } from "./comic-page";
import { coralReef } from "./coral-reef";
import { cornerCafe } from "./corner-cafe";
import { crystalCave } from "./crystal-cave";
import { deepSea } from "./deep-sea";
import { desertDiner } from "./desert-diner";
import { dinoValley } from "./dino-valley";
import { dogPark } from "./dog-park";
import { dollsHouse } from "./dolls-house";
import { doughnutStation } from "./doughnut-station";
import { dragonDance } from "./dragon-dance";
import { dragonKeep } from "./dragon-keep";
import { driveIn } from "./drive-in";
import { fairground } from "./fairground";
import { farmyard } from "./farmyard";
import { fireStation } from "./fire-station";
import { fishTank } from "./fish-tank";
import { fishingHarbour } from "./fishing-harbour";
import { foldedPaper } from "./folded-paper";
import { foodStall } from "./food-stall";
import { fourSeasons } from "./four-seasons";
import { frogOpera } from "./frog-opera";
import { gardenPond } from "./garden-pond";
import { gemMine } from "./gem-mine";
import { grandHotel } from "./grand-hotel";
import { grandStation } from "./grand-station";
import { greenhouse } from "./greenhouse";
import { handheldGame } from "./handheld-game";
import { hauntedGallery } from "./haunted-gallery";
import { hauntedHouse } from "./haunted-house";
import { hedgeMaze } from "./hedge-maze";
import { hillTram } from "./hill-tram";
import { holidayMarket } from "./holiday-market";
import { hotSpring } from "./hot-spring";
import { houseOfCards } from "./house-of-cards";
import { iceCastle } from "./ice-castle";
import { iceRink } from "./ice-rink";
import { icebreaker } from "./icebreaker";
import { inkMountains } from "./ink-mountains";
import { jazzClub } from "./jazz-club";
import { jungleTemple } from "./jungle-temple";
import { kelpForest } from "./kelp-forest";
import { kittenCity } from "./kitten-city";
import { kittensAtPlay } from "./kittens-at-play";
import { knightAndSnail } from "./knight-and-snail";
import { knightsTournament } from "./knights-tournament";
import { knittedVillage } from "./knitted-village";
import { koiPond } from "./koi-pond";
import { lakeCamp } from "./lake-camp";
import { lighthouse } from "./lighthouse";
import { littleAirport } from "./little-airport";
import { lochMonster } from "./loch-monster";
import { madLab } from "./mad-lab";
import { marbleRun } from "./marble-run";
import { marigoldNight } from "./marigold-night";
import { marsRover } from "./mars-rover";
import { meerkatTown } from "./meerkat-town";
import { metroStation } from "./metro-station";
import { midnightKitchen } from "./midnight-kitchen";
import { midnightSwamp } from "./midnight-swamp";
import { milkyFarm } from "./milky-farm";
import { miniGolf } from "./mini-golf";
import { moonBase } from "./moon-base";
import { mountainForge } from "./mountain-forge";
import { mouseBakery } from "./mouse-bakery";
import { museum } from "./museum";
import { mushroomHollow } from "./mushroom-hollow";
import { musicBox } from "./music-box";
import { neonBlock } from "./neon-block";
import { neonYard } from "./neon-yard";
import { nightBedroom } from "./night-bedroom";
import { nightTrain } from "./night-train";
import { noodleAlley } from "./noodle-alley";
import { oasis } from "./oasis";
import { observatory } from "./observatory";
import { oldArcade } from "./old-arcade";
import { oldComputer } from "./old-computer";
import { oldMap } from "./old-map";
import { onStage } from "./on-stage";
import { orchestra } from "./orchestra";
import { owlPost } from "./owl-post";
import { owlWood } from "./owl-wood";
import { paintedCave } from "./painted-cave";
import { peacockPalace } from "./peacock-palace";
import { penaltyKick } from "./penalty-kick";
import { penguinBay } from "./penguin-bay";
import { phoenixNest } from "./phoenix-nest";
import { pinball } from "./pinball";
import { pirateCove } from "./pirate-cove";
import { planetDrive } from "./planet-drive";
import { planetModel } from "./planet-model";
import { poolDay } from "./pool-day";
import { popUpBook } from "./pop-up-book";
import { pottedJungle } from "./potted-jungle";
import { pumpkinFarm } from "./pumpkin-farm";
import { puppetTheatre } from "./puppet-theatre";
import { pyramid } from "./pyramid";
import { raceTrack } from "./race-track";
import { ramenBath } from "./ramen-bath";
import { recordPlayer } from "./record-player";
import { riceTerraces } from "./rice-terraces";
import { robotGarage } from "./robot-garage";
import { robotWorkshop } from "./robot-workshop";
import { rocketPad } from "./rocket-pad";
import { rollerCoaster } from "./roller-coaster";
import { rooftopCourt } from "./rooftop-court";
import { sandcastle } from "./sandcastle";
import { saucerWash } from "./saucer-wash";
import { savanna } from "./savanna";
import { seaFloorStation } from "./sea-floor-station";
import { sheepdog } from "./sheepdog";
import { shipInBottle } from "./ship-in-bottle";
import { skatePark } from "./skate-park";
import { skiSlope } from "./ski-slope";
import { skyDragon } from "./sky-dragon";
import { skyWhale } from "./sky-whale";
import { snowCabin } from "./snow-cabin";
import { snowGlobe } from "./snow-globe";
import { snowPass } from "./snow-pass";
import { spaceStation } from "./space-station";
import { stainedGlass } from "./stained-glass";
import { starDefender } from "./star-defender";
import { starFactory } from "./star-factory";
import { starHarbour } from "./star-harbour";
import { starListeners } from "./star-listeners";
import { starPictures } from "./star-pictures";
import { stormShip } from "./storm-ship";
import { submarine } from "./submarine";
import { sunflowerField } from "./sunflower-field";
import { sunkenCity } from "./sunken-city";
import { sunkenGalleon } from "./sunken-galleon";
import { sushiBar } from "./sushi-bar";
import { tailorsShop } from "./tailors-shop";
import { tinyPlanets } from "./tiny-planets";
import { toyShelf } from "./toy-shelf";
import { toyTrain } from "./toy-train";
import { treehouse } from "./treehouse";
import { ufoFarm } from "./ufo-farm";
import { underTheBed } from "./under-the-bed";
import { viaduct } from "./viaduct";
import { vikingFjord } from "./viking-fjord";
import { volcano } from "./volcano";
import { weatherFactory } from "./weather-factory";
import { westernTown } from "./western-town";
import { wildGeese } from "./wild-geese";
import { windmill } from "./windmill";
import { witchHut } from "./witch-hut";
import { wizardStudy } from "./wizard-study";
import { zenGarden } from "./zen-garden";

export const SCENES: Record<string, { scene: () => Scene; cell: number }> = {
  observatory: { scene: observatory, cell: 0.0378 },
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
  "crystal-cave": { scene: crystalCave, cell: 0.0325 },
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
  "ufo-farm": { scene: ufoFarm, cell: 0.0305 },
  "holiday-market": { scene: holidayMarket, cell: 0.034 },
  greenhouse: { scene: greenhouse, cell: 0.032 },
  "sky-whale": { scene: skyWhale, cell: 0.034 },
  "planet-drive": { scene: planetDrive, cell: 0.0349 },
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
  "deep-sea": { scene: deepSea, cell: 0.029 },
  "old-arcade": { scene: oldArcade, cell: 0.032 },
  "hot-spring": { scene: hotSpring, cell: 0.034 },
  "mars-rover": { scene: marsRover, cell: 0.0285 },
  "record-player": { scene: recordPlayer, cell: 0.033 },
  "christmas-eve": { scene: christmasEve, cell: 0.034 },
  pinball: { scene: pinball, cell: 0.029 },
  bowling: { scene: bowling, cell: 0.033 },
  "fish-tank": { scene: fishTank, cell: 0.0268 },
  "marble-run": { scene: marbleRun, cell: 0.031 },
  "old-computer": { scene: oldComputer, cell: 0.031 },
  breakfast: { scene: breakfast, cell: 0.032 },
  "race-track": { scene: raceTrack, cell: 0.033 },
  "penalty-kick": { scene: penaltyKick, cell: 0.0275 },
  "mini-golf": { scene: miniGolf, cell: 0.033 },
  "building-site": { scene: buildingSite, cell: 0.034 },
  circus: { scene: circus, cell: 0.034 },
  "roller-coaster": { scene: rollerCoaster, cell: 0.034 },
  "sushi-bar": { scene: sushiBar, cell: 0.032 },
  "fire-station": { scene: fireStation, cell: 0.033 },
  "western-town": { scene: westernTown, cell: 0.034 },
  "pirate-cove": { scene: pirateCove, cell: 0.034 },
  savanna: { scene: savanna, cell: 0.033 },
  "ship-in-bottle": { scene: shipInBottle, cell: 0.03 },
  "rice-terraces": { scene: riceTerraces, cell: 0.032 },
  "cloud-castle": { scene: cloudCastle, cell: 0.032 },
  "bee-garden": { scene: beeGarden, cell: 0.031 },
  "alien-garden": { scene: alienGarden, cell: 0.033 },
  "gem-mine": { scene: gemMine, cell: 0.028 },
  "puppet-theatre": { scene: puppetTheatre, cell: 0.03 },
  "metro-station": { scene: metroStation, cell: 0.031 },
  "bookshop-rain": { scene: bookshopRain, cell: 0.031 },
  "witch-hut": { scene: witchHut, cell: 0.03 },
  "handheld-game": { scene: handheldGame, cell: 0.027 },
  "airship-dock": { scene: airshipDock, cell: 0.034 },
  "mountain-forge": { scene: mountainForge, cell: 0.034 },
  "knights-tournament": { scene: knightsTournament, cell: 0.034 },
  pyramid: { scene: pyramid, cell: 0.034 },
  "black-hole": { scene: blackHole, cell: 0.034 },
  "lake-camp": { scene: lakeCamp, cell: 0.034 },
  "little-airport": { scene: littleAirport, cell: 0.034 },
  bonsai: { scene: bonsai, cell: 0.034 },
  "music-box": { scene: musicBox, cell: 0.034 },
  "viking-fjord": { scene: vikingFjord, cell: 0.036 },
  bathtub: { scene: bathtub, cell: 0.036 },
  "drive-in": { scene: driveIn, cell: 0.036 },
  "bamboo-grove": { scene: bambooGrove, cell: 0.036 },
  "skate-park": { scene: skatePark, cell: 0.036 },
  "pumpkin-farm": { scene: pumpkinFarm, cell: 0.036 },
  "ant-hill": { scene: antHill, cell: 0.036 },
  "canal-city": { scene: canalCity, cell: 0.036 },
  "rocket-pad": { scene: rocketPad, cell: 0.036 },
  "claw-machine": { scene: clawMachine, cell: 0.028 },
  sandcastle: { scene: sandcastle, cell: 0.036 },
  "mouse-bakery": { scene: mouseBakery, cell: 0.034 },
  "dolls-house": { scene: dollsHouse, cell: 0.031 },
  "mad-lab": { scene: madLab, cell: 0.031 },
  "ice-rink": { scene: iceRink, cell: 0.029 },
  "garden-pond": { scene: gardenPond, cell: 0.032 },
  "toy-train": { scene: toyTrain, cell: 0.031 },
  "tailors-shop": { scene: tailorsShop, cell: 0.031 },
  "ice-castle": { scene: iceCastle, cell: 0.031 },
  "big-wave": { scene: bigWave, cell: 0.031 },
  "clock-shop": { scene: clockShop, cell: 0.031 },
  "four-seasons": { scene: fourSeasons, cell: 0.035 },
  "jazz-club": { scene: jazzClub, cell: 0.031 },
  "dragon-dance": { scene: dragonDance, cell: 0.031 },
  submarine: { scene: submarine, cell: 0.031 },
  "star-factory": { scene: starFactory, cell: 0.031 },
  "tiny-planets": { scene: tinyPlanets, cell: 0.031 },
  "sunken-city": { scene: sunkenCity, cell: 0.036 },
  "comet-village": { scene: cometVillage, cell: 0.035 },
  "phoenix-nest": { scene: phoenixNest, cell: 0.035 },
  "peacock-palace": { scene: peacockPalace, cell: 0.034 },
  "pop-up-book": { scene: popUpBook, cell: 0.035 },
  orchestra: { scene: orchestra, cell: 0.034 },
  "hill-tram": { scene: hillTram, cell: 0.034 },
  "loch-monster": { scene: lochMonster, cell: 0.036 },
  castaway: { scene: castaway, cell: 0.034 },
  icebreaker: { scene: icebreaker, cell: 0.034 },
  "cheese-moon": { scene: cheeseMoon, cell: 0.034 },
  "under-the-bed": { scene: underTheBed, cell: 0.029 },
  "ramen-bath": { scene: ramenBath, cell: 0.034 },
  museum: { scene: museum, cell: 0.0265 },
  beanstalk: { scene: beanstalk, cell: 0.034 },
  "hedge-maze": { scene: hedgeMaze, cell: 0.034 },
  "snow-pass": { scene: snowPass, cell: 0.036 },
  viaduct: { scene: viaduct, cell: 0.036 },
  "grand-station": { scene: grandStation, cell: 0.036 },
  "weather-factory": { scene: weatherFactory, cell: 0.034 },
  "grand-hotel": { scene: grandHotel, cell: 0.029 },
  "midnight-swamp": { scene: midnightSwamp, cell: 0.034 },
  "saucer-wash": { scene: saucerWash, cell: 0.034 },
  "marigold-night": { scene: marigoldNight, cell: 0.034 },
  "kelp-forest": { scene: kelpForest, cell: 0.034 },
  "sunken-galleon": { scene: sunkenGalleon, cell: 0.034 },
  "sea-floor-station": { scene: seaFloorStation, cell: 0.034 },
  "book-town": { scene: bookTown, cell: 0.034 },
  "potted-jungle": { scene: pottedJungle, cell: 0.034 },
  "toy-shelf": { scene: toyShelf, cell: 0.034 },
  "noodle-alley": { scene: noodleAlley, cell: 0.0368 },
  "arcade-corner": { scene: arcadeCorner, cell: 0.0376 },
  "capsule-hotel": { scene: capsuleHotel, cell: 0.036 },
  "robot-garage": { scene: robotGarage, cell: 0.0368 },
  "cat-cafe": { scene: catCafe, cell: 0.026 },
  "haunted-gallery": { scene: hauntedGallery, cell: 0.0225 },
  "kitten-city": { scene: kittenCity, cell: 0.026 },
  "meerkat-town": { scene: meerkatTown, cell: 0.0232 },
  "dog-park": { scene: dogPark, cell: 0.0262 },
  "kittens-at-play": { scene: kittensAtPlay, cell: 0.0245 },
  "koi-pond": { scene: koiPond, cell: 0.0255 },
  "sky-dragon": { scene: skyDragon, cell: 0.0325 },
  farmyard: { scene: farmyard, cell: 0.0265 },
  sheepdog: { scene: sheepdog, cell: 0.0278 },
  "midnight-kitchen": { scene: midnightKitchen, cell: 0.0264 },
  "sunflower-field": { scene: sunflowerField, cell: 0.0262 },
  "star-defender": { scene: starDefender, cell: 0.026 },
  "beaver-dam": { scene: beaverDam, cell: 0.0368 },
  "frog-opera": { scene: frogOpera, cell: 0.0368 },
  "owl-post": { scene: owlPost, cell: 0.0368 },
  "old-map": { scene: oldMap, cell: 0.0255 },
  "blue-china": { scene: blueChina, cell: 0.0255 },
  "painted-cave": { scene: paintedCave, cell: 0.0275 },
  "star-pictures": { scene: starPictures, cell: 0.0275 },
  blueprint: { scene: blueprint, cell: 0.0255 },
  "knitted-village": { scene: knittedVillage, cell: 0.0255 },
  "folded-paper": { scene: foldedPaper, cell: 0.031 },
  "ink-mountains": { scene: inkMountains, cell: 0.0275 },
  "cat-piano": { scene: catPiano, cell: 0.0245 },
  "owl-wood": { scene: owlWood, cell: 0.0272 },
  "neon-yard": { scene: neonYard, cell: 0.025 },
  "star-listeners": { scene: starListeners, cell: 0.025 },
  "circuit-city": { scene: circuitCity, cell: 0.025 },
  "chain-reaction": { scene: chainReaction, cell: 0.025 },
  "wild-geese": { scene: wildGeese, cell: 0.026 },
  "house-of-cards": { scene: houseOfCards, cell: 0.026 },
  "stained-glass": { scene: stainedGlass, cell: 0.0255 },
  "comic-page": { scene: comicPage, cell: 0.0255 },
  "knight-and-snail": { scene: knightAndSnail, cell: 0.0265 },
  "doughnut-station": { scene: doughnutStation, cell: 0.03 },
  "milky-farm": { scene: milkyFarm, cell: 0.03 },
  "star-harbour": { scene: starHarbour, cell: 0.03 },
};

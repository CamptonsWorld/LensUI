# Splat worlds in Backdrop Lab: study plan

Status: **step 1 built, hidden in released builds, on in Lens Live; not yet tried for a day on a person's PC** · Asked for by Campton, 2026-12-23

## The ask

Campton, 2026-12-23: study the Gaussian splat scenes in two other apps, "add this concept to the backdrop lab, plan and research this suggest missing features and expand it in the plan before building".

After reading the plan, the same day: "scenes should be diverse and interactable in some way, continue to upgrade and expand, create as many as possible".

## What it's for

A person who likes their backdrop but wants a place in it: a lighthouse at dusk, a food stall in the rain, a room with the lamp on. It is pixel art, it stands in front of any look they already use, and it answers when they touch it. It costs the PC no more than today's backdrops.

## Research

**What a splat scene is.** A cloud of dots, each with a place, a size, a direction and a colour. There are two kinds:

| Kind | Dots | Drawing | For Lens |
|---|---|---|---|
| Photo-real | up to millions, soft and see-through | sorted back to front as the camera moves | later, turned into pixel worlds (step 5) |
| Pixel art | around 60,000, hard and opaque | any order, a depth buffer decides | this plan |

**Who does it today** (read 2026-12-23):

- [Ink Studio](https://github.com/siliconjungle/shapeshift-labs-ink-studio) (MIT): shapes sculpted from code, sampled into discs, drawn with a small palette and dark outlines. This is where the look comes from. [One article](https://www.seeles.ai/resources/blogs/ink-studio-3d-pixel-art-gaussian-splats) warns that small details shimmer when the camera moves.
- [Backdrop 3](https://cindori.com/news/backdrop-3-0) for Mac: wallpapers that answer the cursor, clicks and music, with clocks in the art and light from morning to night. The pages read don't mention Gaussian splats. It sets the bar for feeling alive.
- [pixelart-gaussiansplat](https://github.com/cobanov/pixelart-gaussiansplat) (MIT code, not its converted creatures), [SyntaxSplat](https://github.com/iamvillain/SyntaxSplat) (MIT) and [bitsplat](https://github.com/stefanwebb/bitsplat) (no licence stated): smaller takes, read for ideas.
- Three searches found no Windows wallpaper app with splat scenes.

**Licences.** Lens takes ideas, not code. Every world is original and sculpted from code in this repo. Ink Studio is credited by name for the look.

**What a test showed** before building, on CAMPTOP (RTX 3070 Laptop, the card's own timer, a stand-in world of 86,925 discs):

| Backdrop | One frame at 1080p | Frames a second | One 1080p screen | Three screens |
|---|---|---|---|---|
| Lens Nebula | 0.71 ms | 30 | 2.1% | 8.8% |
| Moon Sea | 0.27 ms | 30 | 0.8% | 3.4% |
| World, slow drift | 0.20 ms | 12 | 0.2% | 0.7% |

Drawing memory, worked out from the code: about 45 MB for the three screens, against about 198 MB for a look today.

## How it works

### In the Lab

1. The left side (`ui/LooksPanel.tsx`) has a fourth tab, **Worlds**, with saved pictures as tiles, by kind: Sea, Country, Town, Home, Fantasy, Space. "No world" and "Surprise me" come first. The search knows what is in each scene and what it does: "cat in the rain" finds Bookshop in the rain, and every result says which touch it was found by.
2. A world comes with the sky it was made for, or stands in front of the look on show (**Its own sky** / **Keep my look**).
3. On the stage: drag moves it, scrolling resizes it, the handle under it turns it. Pointing at something that answers shows what it does; a click does it.
4. The right side has a **World** section: a sentence about the scene, what can be touched, whether it reacts, light, weather, size and turn. Under Advanced: place, pixels, colours, outline, dots between tones, pictures a second, camera, lamps, and how bright and flat the sky behind it is.
5. The prompt box brings a world when a description asks for things, in the light and the weather it names: "a lighthouse", "a windmill in the snow at night". With a world on show, "make it rain" changes that one. When a look can show all of it ("ocean at night"), it stays a look (`worldFor` and `changeOf` in `ui/world-search.ts`).
6. **Rotate worlds** (Living wallpaper): hourly or daily. It starts with the world that was chosen and shows every other one, on its own sky, before any comes back. All screens change together. Only the world on show and the one before it stay in memory (`engine/world-look.ts`, `scene.ts`).
7. **A different world on each screen** (Living wallpaper, with two or more screens). The main screen keeps the world that was chosen. Lens gives each of the others its own, nearly always of another kind, and never picks the same one twice. A map of the screens shows what each starts with, and pressing one puts the world in the Lab on it. With Rotate worlds on, every screen goes on from its own (`ui/ScreenWorlds.tsx`, `surfaces/screenNumber.ts`).

### Touch

Every world has at least three things that answer: a lamp goes on, a train leaves and comes back, a whale jumps. The pointer also carries a little light, bends the grass, stirs the water and scares the butterflies.

- **Some look at the pointer.** The cats in a café, the portraits in a museum, a giant robot, a drone with a searchlight: the head or the eyes turn to the pointer, also while it is on another screen, and back when it has gone. In a world's file this is `watch`: which way it looks by itself, and how far it can turn. People turn round on their feet (`upright`), and don't see what is right behind them. What goes round by itself, such as the beam of a lighthouse, stops and points to where the pointer is.
- **Some come to it, or run from it.** Dogs race over the lawn to wherever you point, koi circle around the pointer, ducklings follow the duck, a vulture leaves its roof, and you steer the claw, the goalkeeper or the submarine. A tram climbs its hill to you, and marbles and toy cars come along their own tracks. Sheep run from the dog you lead, mice from your light.
  - In a world's file each of them is one of the `followers` (`engine/world-follow.ts`): a box it stays in, how fast it goes, and what it does while nobody points: it waits, or goes its round. Others can go after it on the same way (`after`). One that leads can circle around the pointer (`circles`), stop at a few places only, as a lift does (`stops`), go up and down a hill (`slope`), stay on rails (`rails`), or run away (`shy`).
  - Its moving parts, the places to touch it and what it throws go along with it (`with`): legs keep time with the way it goes, wheels roll, and a hare or a knight leaves the ground (`leaps`). A touch can move the whole of it, or send it somewhere for a moment (`send`).
  - They go home once the pointer has gone, or has lain still for 15 seconds. The world then costs as little as any other. With the pointer on another screen they come to that side.
- **Some go for a stroll while nobody points** (`strolls`). Every half a minute or so the dogs, the mice or the submarine go somewhere else in their box, slowly, and home now and then. Where to comes from the clock alone, so all screens agree, also after one of them was covered for a while. The switch **Things happen by themselves** stops them too.
- **Everything you can click sets off a little when the pointer comes onto it**: the canoe slips out a hand's width and back, the lid lifts, the lamp flickers. So a person sees what a click would do before they click. No scene has to do anything for that: it is a small share of the touch itself, once each time the pointer arrives.
- **Some things answer without a click**, as soon as the pointer is near (`near`). A piano key goes down, an owl in its hole opens its eyes, a flower opens, a neon sign lights up. Whoever goes past can set them off as well: the kitten that runs over the keys, or the geese that turn a windmill's sails. While nobody points, that goes at the world's own few pictures a second, like everything else.
- **In the dark, your pointer can be a torch**, as in the museum after hours (`torch`), with lamps that are out until somebody switches them on (`out`).
- **Some touches go one step further each time**: a lift goes up a floor with every click, and down again after the last (`steps`). Goals and points are counted that way, on a drum with ten numbers.
- **Some touches turn a page** (`show`). Parts made in the same place take each other's place, one a touch, and after the last the first is back. On a scroll in Ink mountains a panda appears stroke by stroke; in Folded paper a red square becomes a crane.
- **One touch can set off a long chain**, up to 48 things one after another. In Chain reaction one kick goes on through dominoes, a marble, a seesaw and a toaster, and each starts when its turn comes.
- **On the desktop too, without a mouse hook.** The 0.6 rule stands (`docs/plans/backdrops-0.6.md`). One thread looks where the pointer is while a world is on show (`win_desktop_input.rs`, `docs/PLAYGROUND.md`). Lens never keeps a click from Windows, a click on an icon stays the icon's, and Lens doesn't look at all during a game, a full-screen video or a presentation.
- **Nothing flashes.** A spot answers again after 0.4 s at the earliest, so a lamp can't flash, and nothing larger than a lamp changes brightness more than 3 times a second.

### Across your screens

With several screens, every screen is a window onto the same place. There is nothing to set up.

- **Some places run through all of them.** Worlds of the kind **Across screens** are places along one line (`row` in the list of worlds). With one of them on the main screen, the screens beside it show the places before and after it, under one sky. What leaves a screen on the right comes in on the next one from the left. With one screen, it passes through that one. There are six lines:

  | Line | Places | What passes | Who comes to the pointer |
  |---|---|---|---|
  | The railway | Snow pass, Stone viaduct, Grand station | A steam train and an express | A fox in a red plane |
  | The sea floor | Kelp forest, Sunken galleon, Sea floor station | A whale with her calf, and a submarine | A dolphin with a ball |
  | The long shelf | Book town, Potted jungle, Toy shelf | A cat after a wind-up mouse, and a toy plane with a banner | A mouse in a car made of a sardine tin |
  | The neon street | Noodle alley, Arcade corner, Capsule hotel, Robot garage | A hanging train, and a parade of lanterns | A cat on a scooter |
  | The river | Beaver dam, Frog opera, Owl post office | A paddle steamer, and wild geese | Three animals in a canoe |
  | The lane through space | Doughnut station, Milky farm, Star harbour | A caravan of odd wagons, and a comet | A rabbit on a rocket |

- **Somebody comes along the whole line.** Point at any screen, and the plane, the dolphin, the car, the scooter, the canoe or the rocket comes there, from one screen to the next. While nobody points, it is on one of them.

- **Any other world is seen from its own side on each screen**: from the left on the left screen, from the right on the right one, at the same moment. What is touched on one happens on all.
- **A different world on each screen** stays a choice of its own.

How it works, all in the interface:

- Each wallpaper page knows where its screen stands (`desk`, `surfaces/screenNumber.ts`, from `wallpaper_screens_cmd`). It turns the world by its place (`setDesk`). On a line, all screens share one sky: each shows it from top to bottom and its own part from left to right, and a click anywhere along the path of something that passes sends it.
- The pages follow the PC's clock. One that was covered for a while runs a quarter faster until it is back in step, so nothing jumps.
- A page tells the others what was touched and where the pointer is, on this PC only (`BroadcastChannel`). In a row, something that passes waits until it gets there: `pass` in a world's file, and `late` for what goes with it, such as a barrier, or the lights that go out while the cat runs by (`dim`).
- Whoever goes along a whole line (`line`) is in the file of every place on it, and every page works out for itself where it is, from the clock and the pointer. A page that draws slowly, or was covered for a while, makes up for the last 45 seconds in small steps, so it is never on two screens at once.
- Every place on a line has the same height, camera and scale, and the same ground or tracks at both ends, so any two fit together (`tools/worlds/line.ts`, and one file for each line).

**Something happens by itself**, too: on a line, one of the two that pass goes by every 45 seconds. In other worlds, one of the things a touch does happens every two and a half minutes. All screens work it out from the clock, so they agree without asking each other. It never picks something that stays as it was left, such as a lamp or a page. **Things happen by themselves** in the World section turns it off.

### The saved backdrop

One optional field, `world`, on `BackdropState` (`engine/state.ts`): the world's id, never its discs, with its place, size, turn, light, colours, pixels, outline, camera and touch. Everything is clamped in `normaliseState`. A look without a world keeps the code it had. An older Lens skips the field and shows the sky.

### The world file

A `.lensworld` file (`engine/world-file.ts`) is a list of discs, never code: a header (name, box, materials, lamps, moving parts, what can be touched, camera, colours, its sky, credit, licence), then 16 bytes a disc: place, direction, size, material, soft light, light from the Moon or Sun with its shadow, light from two groups of lamps, and how it moves. Lens checks a file before anything reaches the graphics card. The bytes are stored column by column, so a world packs to about 200 KB.

### Drawing it

12 times a second, on a small canvas (480 × 270 on a 1080p screen):

1. **Sky.** The look is drawn at the small size and flattened to a few steps of light.
2. **Discs.** Hard and flat, with a depth buffer, so nothing is ever sorted. What stands still is drawn once and kept until the camera, the light or the size changes.
3. **Pixel art.** Each pixel takes one material out of four samples, one of 8 tones, ordered dots between tones and a dark outline. Lamp light has colours of its own, and halos are flat bands.
4. The browser enlarges the canvas in whole screen pixels (`image-rendering: pixelated`), checked at 100, 125 and 175%.

With reduced motion it is one still picture. While the wallpaper is paused (covered, a game, on battery if you choose so), nothing is drawn.

### Light, weather and seasons

Every world can be shown by night, at dusk and by day. A world that is open to the sky also has a **Weather**: its own, rain, snow, mist, blossom, autumn or fireflies. So 187 scenes become more than a thousand, and no file grows: the weather is made on the PC, from the discs that are there.

- **The sky goes with the light.** Its colours turn to night, dusk or day (`skyColours` in `engine/world-colours.ts`), and rain, snow and mist take colour out of it. In the light it was made for, a world has the sky it was made for. **From the sky** does it the other way round: the look behind the world decides its light.

- **It lands where it should.** The world is looked at from above once (`engine/world-weather.ts`). A drop ends on the roof or the road under it and leaves a ring, and none falls through a roof.
- **It changes what is there.** Snow lies on everything that faces up and sees the sky, never on water, a lit window or somebody who goes about. In autumn and in blossom, trees and grass take other colours; pines keep theirs.
- **It takes the place of the world's own.** A scene that already rains stops raining when it snows.
- **It answers the pointer.** Rain parts around it, petals and leaves are pushed aside, fireflies come to it.
- **Like outside** is a choice for both the light and the weather (`outside.ts`). The light follows the Sun where the person is, worked out on the PC. The weather is what the Dashboard's Weather widget says, when there is one: Lens asks no site for it that the widget doesn't ask already. Without the widget the season decides: blossom in spring, fireflies on summer evenings, autumn colours in autumn, and snow in winter where winters are cold. The choice stays when another world is picked or takes its turn. The wallpaper's **Follow the time of day** gives a world the light outside as well.
- **No lightning.** Nothing larger than a lamp may change brightness more than 3 times a second.
- Rooms, caves, the sea floor and space have no weather. `open` in the list of worlds (`engine/world-file.ts`) says which 103 do.

### Limits every world must pass

`src/__tests__/backdropWorlds.test.ts` and `tools/parity/backdrop/` hold them:

| Limit | Value | The 187 worlds today |
|---|---|---|
| Discs | 110,000 (a file may hold 150,000) | 19,755 to 109,782 |
| File | 2 MB, about 400 KB packed | at most 1.8 MB, 395 KB packed |
| Changes in one step | 6% of the picture, in every weather | at most 5.5% (Beaver dam in the rain) |
| Loop | the last frame meets the first | no difference |
| Things to touch | at least 3 | 6 to 13, 1,875 in all |

### Where it is

- `src/studio/backdrop/engine/world*.ts`: the file, the shaders, the palette, the camera, touch and drawing. `src/studio/backdrop/ui/world.ts`, `world-search.ts`, `WorldSection.tsx`.
- `tools/worlds/`: the sculpting tool, its kit and one file for each world ([how to make one](../../tools/worlds/README.md)). What they make is in `public/worlds/`, with `index.json`: what is in every scene, for the search. The Lab loads it when the Worlds tab opens.
- `src-tauri/src/win_desktop_input.rs`: the pointer over the desktop.

## The worlds

| Kind | Worlds |
|---|---|
| Across screens | Snow pass, Stone viaduct, Grand station, Kelp forest, Sunken galleon, Sea floor station, Book town, Potted jungle, Toy shelf, Noodle alley, Arcade corner, Capsule hotel, Robot garage, Beaver dam, Frog opera, Owl post office, Doughnut station, Milky farm, Star harbour |
| Sea | Lighthouse, Coral reef, Ship in a storm, Penguin bay, Volcano, Fishing harbour, Deep sea, Pirate cove, Longship fjord, Sandcastle, Big wave, Inside the submarine, Sunken city, Castaway, Icebreaker, Old sea map |
| Country | Windmill, Snowed-in cabin, Blossom shrine, Night train, Oasis, Zen garden, Hot-air balloons, Treehouse, Ski slope, Desert diner, Hot spring, Christmas Eve, Mini golf, Savanna waterhole, Rice terraces, Bee garden, Pyramid, Camp by the lake, Bamboo grove, Pumpkin farm, Ant hill, Garden pond, Peacock palace, Loch monster, Hedge maze, Midnight swamp, Meerkat town, Dog park, Koi pond, Farmyard, Sheepdog, Sunflower field, Painted cave, Ink mountains, Owl wood, Wild geese |
| Town | Food stall, Clock tower, Corner café, Neon block, Fairground, Holiday market, Rooftop court, Pool day, On stage, Old arcade, Circus, Roller coaster, Sushi bar, Bowling night, Penalty kick, Building site, Fire station, Western town, Metro station, Bookshop in the rain, Puppet theatre, Little airport, Drive-in cinema, Skate park, Canal city, Claw machine, Ice rink, Tailor's shop, Clockmaker's shop, Jazz club, Dragon dance, Orchestra, Hill tram, Museum after hours, Grand hotel, Night of the marigolds, Kitten in the city, Blueprint, Neon sign yard, Stained glass |
| Home | Night bedroom, Greenhouse, Snow globe, Chess with the cat, Record player, Breakfast, Fish tank, Pinball, Marble run, Toy race track, Old computer, Ship in a bottle, Handheld game, Bonsai, Music box, Bath time, Doll's house, Toy train, Pop-up book, Under the bed, Ramen baths, Cat café, Kittens at play, Midnight kitchen, Blue china, Knitted village, Folded paper, Cat on the piano, Chain reaction, House of cards |
| Fantasy | Dragon keep, Mushroom hollow, Crystal cave, Haunted house, Dinosaur valley, Sky whale, Wizard's study, Jungle temple, Candy land, Robot workshop, Castle in the clouds, Gem mine, Hut on chicken legs, Airship dock, Mountain forge, Knights' tournament, Mouse bakery, Monster lab, Ice castle, Four seasons, Phoenix's nest, Beanstalk, Weather factory, Haunted gallery, Sky dragon, Circuit city, Comic page, Knight and snail |
| Space | Observatory, Moon base, Space station, Visitors at the farm, Neon planet, Planet model, Mars rover, Alien garden, Black hole, Launch day, Star factory, Tiny planets, Comet village, Cheese moon, Saucer wash, Star defender, Star pictures, Listening to the stars |

**Not every world looks like a model on a table.** Some are made like the thing they show: an old sea map, a plate of blue china, paintings on a cave wall, star pictures, a blueprint, a knitted village, folded paper, mountains in black ink, a stained-glass window, a page of a comic, and the margins of a painted old book. Keep looking for others: a tapestry, a Roman mosaic, a paper-cut light box.

Ideas for more: a birthday party, a skyscraper, a wedding, a fossil dig, a carnival parade, a rock pool, a mammoth camp, a chocolate works, a lantern bazaar with a flying carpet, a port with a crane you steer. More lines that run across the screens: a race track, a city on stilts, a dinosaur valley.

**What they weigh.** All 187 are 212 MB on disk and 43 MB packed, next to an installer of 34 MB. Before the switch comes off, decide which ones come with Lens and which are fetched when someone picks them, and build those once more. The sculpting tool has since learned to close small gaps along edges and in flat floors, and to give lawns and hills their full light. The older files have neither.

## Release gate

Worlds are not ready, so they are not shown (CLAUDE.md rule 5). They are on in the dev server, which Lens Live runs, and in a build made with `LENS_WORLDS=1` (`vite.config.ts` sets `__LENS_WORLDS__`; `src/features.ts`, `WORLDS_ON`). In every other build the Lab has no Worlds tab, a look that carries a world keeps it and is drawn without it, and `public/worlds/` is left out (`tools/worlds/vite.ts`).

The switch comes off when all of these are true:

1. A full day in Lens Live on three screens uses no more of the card and memory than Moon Sea.
2. The real worlds were timed on a real card, on battery, and on a PC with no graphics card.
3. Campton leaves one on for a week because they like it.

On that day: a section in `docs/BACKDROP_LAB.md`, a line in `docs/network.md` and `PRIVACY.md` that Like outside reads the Weather widget, the row in `LENS_FOR_AGENTS.md` loses its "hidden" note, the line about hand-marked scenes on the Playground card (`PlaygroundCard.tsx`) names worlds too, an entry in `CHANGELOG.md`, and pictures for the site.

0.8 freezes features. If the gate isn't met by then, worlds stay hidden until after 1.0 and nothing waits for them.

## Steps

- [x] **Step 1: the engine and the first worlds, hidden.** Drawing, placing, the calm sky, both sets of colours, the still picture, touch in the Lab and on the desktop, 187 worlds.
- [x] **Step 2: at home in the Lab.** Search by what is in a scene, worlds from the prompt box, "Surprise me", a new world every day or hour, light from the real Sun, weather and seasons.
- [ ] **Step 3: shared.** A world for each screen and one place across all of them (both done), a full turn and a sprite sheet as exports, a line that says so when a shared look needs a world this Lens doesn't have.
- [ ] **Step 4: alive.** Growth over weeks, music, notices (the lamps brighten once), worlds on the new tab page.
- [ ] **Step 5: make your own.** Ask Lens for a world; import a 3D model or a phone scan. The AI answers with a list of shapes, colours and moving parts in a fixed format, never code. Lens checks it and sculpts it on this PC. Nothing is uploaded.

## Decisions

- 2026-12-23, Campton: build step 1, hidden in released builds and on in Lens Live.
- 2026-12-23, Campton: many different scenes, each one interactive.
- 2026-12-23: touch works on the desktop as well, by looking at the pointer and not with a hook. The first plan kept it to the Lab.
- 2026-12-23: a Worlds tab beside Looks and Presets, and not a switch inside a look, because a world with its own sky is what most people want first.
- 2026-12-24: weather is a choice for every outdoor world, made on the PC, and not a second file of each world.
- 2026-12-24: the sky changes with the light. A bright world in front of a night sky looked wrong.
- 2026-12-24: whoever comes to the pointer goes home after 15 quiet seconds, so a desktop with nobody at the mouse settles down.
- 2026-12-25: on every line there is somebody to lead from screen to screen, and in some worlds the animals go for a stroll while nobody points. A desktop is looked at more often than it is touched.
- 2026-12-25: some things answer as soon as the pointer is near, without a click. Most people move the mouse over a desktop and never think of clicking it. For the same reason, whatever a click would move sets off a little when the pointer comes onto it.
- 2026-12-25: the older worlds get somebody who comes to the pointer or turns to it as well. A scene that only answers a click looks like a picture until you click it.
- Open: photo-real scans stay for step 5, as pixel worlds.

## Not checked yet

The real worlds on a real graphics card, battery use, a PC with no graphics card, a day of use, and the pointer thread on a real desktop (its rules have unit tests; the Windows calls have only been compiled).

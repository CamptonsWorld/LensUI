# Making a world

A world is a small 3D scene for Backdrop Lab, sculpted from code ([the plan](../../docs/plans/splat-worlds.md)). Each one is a file in `scenes/`, and the tool turns it into `public/worlds/<id>.lensworld` and a tile picture.

```sh
bun tools/worlds/build.ts lighthouse        # sculpt one world, or all of them without a name
bun tools/worlds/build.ts --index           # only what the Lab's search knows, after changing words
node tools/worlds/pictures.mjs lighthouse   # draw its tile (needs Playwright, see PARITY_PLAYWRIGHT)
bun run dev                                 # see it: Lens Studio › Backdrop Lab › Worlds
```

To add one:

1. Write `scenes/<id>.ts`: a function that returns a `Scene`. Give it an `about` and `words` (below).
2. Add it to `scenes/index.ts` with the size of its grid cell. Smaller cells mean more and finer discs.
3. Add its id, name and kind to `WORLDS` in `src/studio/backdrop/engine/world-file.ts`, and `open: true` when rain and snow can reach it.
4. Build it, look at it, and run `bun test src/__tests__/backdropWorlds.test.ts`.

What the files here hold:

| File | What |
|---|---|
| `shapes.ts` | Shapes as distances: boxes, spheres, poles, and ways to join, cut, melt and tip them |
| `sculpt.ts` | The scene, its moving parts, its touches, and the light that is baked into every disc |
| `skin.ts` | Covers the shapes in discs, close enough together that nothing shows between them |
| `kit.ts`, `extras.ts`, `animals.ts`, `critters.ts` | Ready-made pieces: ground, sea, trees, houses, lamps, people, weather, animals, and animals that go about like people |
| `drawing.ts` | A drawing board: lines, curves and filled shapes, one dot for each pixel of the picture. `Inked` puts a dark line around every shape |
| `paper.ts` | Folded paper: cranes, mountains, pines, fans |
| `skies.ts` | The look a world belongs in front of |
| `line.ts` | What all lines that run across several screens share: how long a place is, where it is seen from, and its land |
| `railway.ts`, `sea-floor.ts`, `shelf.ts`, `street.ts`, `river.ts`, `star-lane.ts` | One file for each line, with the two things that pass through every place on it |
| `leads.ts` | Whoever comes to the pointer along a line. The river has its canoe in `river.ts` |

Rules a world keeps:

- **At least three things to touch**, each named with a verb and a thing, up to six words: "Ring the bell". Use "Switch" for a lamp, and name both moves of a thing that stays where the click left it: "Open or close the shop door". One of them should be big enough to see from across the room.
- **It says what it is.** `about` is one or two sentences, at most 118 characters, that name what is in the scene. People read it under the world's name, so it doesn't repeat the name, doesn't open with "It", and makes sense without the picture. `words` are only for the search: what else is in it, the season, the weather, other names for the same thing ("subway" for a metro station).
- **It loops, calmly.** Movement is a whole number of turns in 20 seconds, so the last frame meets the first. If more than 6% of the picture changes in one step, give its sky a loop of 40 seconds. The sky then moves at half speed, and a part can also make half a turn in 20 seconds (`turns: 0.5`).
- **Up to 110,000 discs, 60,000 of them moving**, 32 materials, 48 moving parts, 24 who come to the pointer, 8 lamps with a halo, 8 bursts, 14 touches and 48 acts in one touch. The build says which limit a scene breaks.
- **Nothing flashes** more than 3 times a second.
- **It is original.** No characters, brands or readable words that belong to someone else.

Good to know:

- A shape thinner than half a cell gets holes. Draw a rope or a wire with loose discs (`scene.disc`).
- Light is worked out once, where a thing stands at rest. A thing that rests in the shade and moves into the open needs a material of its own with some `glow` (0.4 to 0.6), or it stays dark.
- A lamp added to a `Thing`, or with a `part`, takes its halo along when that part moves, as the ghost light in `midnight-swamp.ts` does.
- A touch stays where it is and does not follow a moving part, only somebody who comes to the pointer (below). A thing that travels all the time is hard to hit: let it wait near its touch until someone sends it off.
- By day the lamps start off, so a touch can light them. `light` picks dusk, night or day.
- `act.go` goes out, waits and comes back, all within its seconds. Two of them, the second `after` the first has arrived, make one part carry another, as the claw in `old-arcade.ts` does.
- A thing on rails, in a lane or on a road: decide how it moves first. `pathOf` in `extras.ts` gives the way it takes, `rails` lays a track along that way, and `awayFrom` tells how far any place is from it. `roller-coaster.ts` and `marble-run.ts` do this.
- A way back that nobody should see, such as a bowling ball's: end the way there in a pit, keep the thing on the floor with an upward `act.bow`, and push it under the floor on the way back with a downward one. See `bowling.ts`.
- `kit.mat("popcorn", { … })` keeps the settings the name was first made with. Make a material once, before the shapes that use it.
- Letters on a wall: `written` in `extras.ts`. Letters that stand on their own: `spelt`.
- Look at each touch at the size of a real screen before you call it done. What reads well up close can be 10 pixels wide.
- Materials made inside a paint function count towards the 32 as well. Make them first, as constants.
- Cut a hole or a trench with a real distance (`edge - z`), not with a number that jumps. A step as low as a kerb gets its side all the same, but a jump of more than about 3 cells leaves a gap where the sky shows through.
- A part that waits out of sight (a ghost in the house, a fish in the sea) needs `shown`: how far away it is when it is seen, so its light is worked out there.
- Something that crosses the picture once and is gone, such as a rocket or a train: `act.pass` on a part with `away: true`, which is only there while it moves. The part rests halfway along its path.
- A touch can lie along a line: `scene.spot(name, [from, to], …)` answers anywhere between the two, as a track or a street should.
- `act.go` moves a part in a straight line; add `act.bow` to bend the way, as the slide in `penguin-bay.ts` does.
- A room under a roof, or a cave cut open at the front: the front edge of the roof decides how far up the back wall you see. Keep the ceiling high and hang lamps near the front. See `metro-station.ts` and `gem-mine.ts`.
- Weather and light for one touch, in `extras.ts`: `lightning`, `streak` for a shooting star or a meteor, and `burstOf` for a burst whose discs have places of their own, such as a ring of smoke or a circle in the corn. A shape that should hold together needs a speed near 0.
- A burst has one clock. Started again while its discs are in the air, they vanish and begin anew. Space repeats by the burst's `seconds`, or take turns with two bursts, as the shower in `bathtub.ts` does.
- To keep a part out longer, give its `act.go` a `holds`: so many seconds more before it comes back.
- **What answers without a click**: `near` on a part. `{ reach: 0.4, move: [0, -0.1, 0] }` presses a key down, `turn` opens a lid, `wakes` starts a pinwheel, and `when` shows a part only while somebody is near, or only while nobody is. `of` lists who else sets it off besides the pointer, and `stays` keeps it that way for a while. See `cat-piano.ts` and `owl-wood.ts`. What a touch moves needs no `near` for that: it sets off a little by itself when the pointer comes onto it.
- **A chain**: `route` in `extras.ts` sends a marble from place to place and says when it gets to each, for what it sets off there. See `chain-reaction.ts`.
- **A scene gets the most pixels** when it is about a third wider than it is high. A wide, flat one is drawn small, to fit.
- **Flat print**, as in a comic: a material with `gain: 0.02`, `grain: 0` and a `glow` of 0 to 1 has one even colour in every light, the same by day and by night. See `comic-page.ts`.
- Water that rises: a sheet of loose discs waits under the ground and comes up through the slope, so the shore moves by itself. Give the discs `light: [1, 1, 0, 0]`, or the ground above them leaves them dark. See the tide in `sandcastle.ts`.
- There and back, facing the way it goes: `roundTrip` in `extras.ts`. A leap out of the water: `leaper` in `animals.ts`.
- A thing that stands on the ground and drives off leaves its shadow behind. Add it with `{ shadow: false }`.
- **A head that turns to the pointer**: a part with `watch`, which says where it looks by itself and how far it can turn. For eyes that go a little ahead of the head, give the pupils a second part with the same pivot that turns further, as in `kitten-city.ts`. `watching` in `animals.ts` puts a cat from `catOf` in a scene this way. The same `watch` turns the beam of a lighthouse to the pointer, as in `star-harbour.ts`. With `turns` or a `swing` from side to side as well, it goes round or looks about until somebody points, and then shows the way there, as in `lighthouse.ts`.
- **A whole person who turns round**: `scene.put(person(…), at, { yaw, looks: 0.9 })`. They turn on their feet, by 0.9 radians at most, and don't see what is right behind them. With π they do, as a weathercock, or the arms of the planets in `planet-model.ts`. A second part that has to turn along, such as a hat, gets `scene.watches` with the same place and `yaw`.
- A lift, or a dial with four positions: `act.flip` with `steps`. Every touch goes one further, and after the last one it goes back to the start.
- **A flip book**: `act.show([first, second, third])` puts one of its parts in the place of the one before, and after the last the first is back. Make them all in the same place, two to twelve. In the middle of a small `act.spin` nobody sees the change. See the scroll in `ink-mountains.ts` and the crane in `folded-paper.ts`.
- **A flat drawing**: `new Drawing()` has a `line`, a `curve`, an `area` and a `fill`, and `put` hangs it up. It stays sharp where paint on a solid gets ragged edges. See `blueprint.ts` and `star-pictures.ts`.
- **Even colour**: `whole: true` in a material rounds its light to whole tones, with no dots between them. Good for paper, cloth and icons. Keep its `glow` below 0.85, or no tone is left to round to.
- Loose discs move with a part when you give them one: `scene.disc({ …, part })`.
- A flat thing that moves, such as a card or a page, needs far fewer discs when its sides are loose discs and only its rim is a solid. See `house-of-cards.ts`.
- Loose discs that lie on a flat side can take their light from one place of it: `light: { from }`. With `light: "skin"` they take the light of what is behind them.
- A solid with `shadow: "only"` isn't drawn and only throws its shadow, for things that are made of loose discs.
- A score or a clock with numbers: `display` in `extras.ts` writes them, and `counter` gives a drum with ten of them that goes on by one. Cut its window out of whatever stands in front of it. See `penalty-kick.ts`.
- **A pointer that is a torch**: `scene.torch`, how far its light reaches. It only shows where it is dark, so give the materials little `glow`, and put lamps that should start switched off in `scene.out`. See `museum.ts`.
- A lawn or a hill takes its full light from the sky. A `gain` of 0.86 to 0.9 keeps grass from looking pale.
- Something that rises high above the scene when it is touched, such as the volcano's smoke, can leave the top of the screen. `scene.headroom` draws the scene smaller to keep room for it.
- Something that grows or stands up can wait inside the island and rise with `act.go`, as the legs in `witch-hut.ts` do.

## Somebody who comes to the pointer

`scene.follower({ home, front, from, to, speed })` adds somebody with a box to stay in, and gives a number. Everything with that number goes along: `scene.part({ …, with: { who } })`, `scene.spot("Pat the dog", { who, at }, …)` and `scene.burst({ who, at, … })`. Make its parts where it is at home, looking along `front`.

- **Dogs and kittens**: `dogOf` or `kittenOf`, and `running` puts one in the scene with its legs, its head and its shadow. Give each one a `beside`, or they all stop in the same place. `dog-park.ts` is a good one to start from.
- **Anything in one piece**: `comes` in `extras.ts` sets down a boat, a balloon or a paper plane that comes to the pointer, in one call. With `hops` it bobs along and with `leaps` it leaves the ground; both take `[how high, how long]`. With `waddles` it goes sideways from foot to foot, for what should always face you, as the gingerbread man in `holiday-market.ts` does.
- **What has wings**: `flies` in `wings.ts`, with `birdOf`, `butterflyOf`, `dragonflyOf` or `batOf`, or with a body and a wing of your own. With `rest` it sits at home with folded wings until somebody points. See the vulture in `western-town.ts`.
- **A row**: whoever goes after another one needs only `after: { who, gap }`. See the ducklings in `farmyard.ts` and the dragon in `sky-dragon.ts`.
- **What never stands still**, such as a fish or a bee, needs `circles` and a `round`. See `koi-pond.ts`.
- **What runs away**: `shy`, from the pointer (`midnight-kitchen.ts`) or from one who leads (`sheepdog.ts`).
- **What you steer, and what never turns**: leave out `front`. Its box can be a line, as for the claw in `claw-machine.ts`, or a shaft with `stops`, as for the lift in `grand-hotel.ts`.
- **On a hill**: `slope: [right, front]` tilts the box: how much higher it lies for every unit to the right, and for every unit to the front. See the tram in `hill-tram.ts` and the ball in `pinball.ts`.
- **On rails**: `onRails` in `extras.ts` keeps somebody on a line, forwards or backwards to where it looks nearest to the pointer, and couples others on behind. `starts` says how far along it is at home, a `ring` closes the line, and `laps` sends it round while nobody points. Dogs and cars don't go backwards: on a ring `onward` sends them on round instead, and between two lengths that are `hidden`, behind a castle, nobody stops. See `marble-run.ts`, `race-track.ts` and `ice-castle.ts`.
- **Along a whole line**: `line: true`. Its box grows with the row, its home is on the middle screen, and every place of the line has to list the same one. See `leads.ts`.
- **By itself**: `strolls`, in seconds. While nobody points it goes somewhere else in its box about that often, and home now and then.
- **What hovers**: put its home and its box on the ground below it. A box high up is much nearer to the eye than the ground behind the pointer, so it seems to fly off to one side.
- Legs and wheels move as far as it goes, whatever the time: `with: { who, pace }` swings a part, `rolls` turns it (1 divided by a wheel's radius). With `leaps: true` beside `pace` the part only rises, once for every π radians. `when` shows a part only while its follower `goes` or `stays`, only at `home` or `away` from there, or only while somebody points (`called`). See the mole in `building-site.ts`, who goes along as a heap of earth.
- A touch can move all of it (`act.hop({ who }, …)`) or send it to a place (`act.send`). A burst with `whole: true` keeps small pictures together, such as the hearts from `pictures`.
- It is lit as if it stood alone, by the lamps along its whole way, and throws no shadow. `shadeOn` makes one that goes along.

## A place on a line

A place on a line is a world of its own that fits next to any other place on it ([how it works](../../docs/plans/splat-worlds.md#across-your-screens)). `viaduct.ts`, `kelp-forest.ts` and `book-town.ts` are good ones to start from.

| `row` | Made by | A place may change | Left for a place |
|---|---|---|---|
| `railway` | `railway(scene, kit)` and `land(scene, …)` | `grass`, `roof`, `bloom` | 18 materials, 42 parts |
| `sea-floor` | `seaway(scene, kit)` and `seabed(scene, kit, …)` | `grass`, `pine`, `roof`, `wood`, `bloom` | 17 materials, 41 parts |
| `shelf` | `longShelf(scene, kit)` | `rock`, `grass`, `pine`, `water`, `bloom` | 18 materials, 38 parts |
| `street` | `neonStreet(scene, kit, …)`, `block`, `openRoom` and `skyline` | `grass`, `roof`, `wood`, `pine` | 14 materials, 42 parts |
| `river` | `river(scene, kit, …)` and `shoal` | `rock`, `roof`, `pine`, `metal` | 13 materials, 38 parts |
| `star-lane` | `starLane(scene, kit, …)`, `hover` and `arch` | `grass`, `roof`, `wood`, `bloom` | 17 materials, 38 parts |

- Make the scene with the line's `COLOURS`. Only the colours in the table may change, because nothing that passes wears those.
- The line's own function sets the camera and the sky, and brings the two that pass and the one who comes to the pointer. Call `line.calls(…)` last: it adds their touches, with what else happens when each of the two comes by. `steamAt`, `whaleAt`, `catAt` and the like say when that is.
- Keep the way free. `TRACK`, `LANE` and `WAY` in those files say where it is, and how high.
- The lamps every place shares are group 0, so lamps for a click are group 1. `act.dim` puts a group out for a while, as the lights in `book-town.ts` go out when the cat runs by.
- On a line things are three times larger than in a round world. Faces work if the eyes are loose discs. Never use small spheres: they get an outline and look like sunglasses. Draw a screen, a sign or a robot's face with `picture` in `street.ts`, one disc for each pixel. Painted on a solid it gets ragged edges.
- In `WORLDS`, give it the kind "Across screens" and its `row`.
- A new line starts with `stage(scene, pitch)` from `line.ts` and needs three places. The tests then check it by themselves.

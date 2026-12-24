# A thinner outline, and arms and legs that move like a body's

> Part of the thirteenth ask in [lens-buddy.md](lens-buddy.md). Hidden with the rest of Lens Buddy (`LENS_BUDDY=1`).
> Study plan, started 2026-12-24.

Campton, after a day with it on the desktop: "Buddy looks like he has too thick of a white outline. Why is that? Let's do
a body and consistency and ends and flow pass. Some of his arms and legs movement look wonky."

## Why it had a white outline

Three things drew it, one in each kind of look.

| Look | What it was | Now |
| --- | --- | --- |
| Glass, matte, metal, clay | A silver light on the edge, as wide as a share of the body. So it grew with the Buddy, and on a screen at 175% it was up to 5 pixels | A hair's breadth at every size, and more than half of it the body's own colour (`render/rim.ts`) |
| Sketch and Crayon in a dark theme | Chalk that was nearly white, 2 to 3 pixels wide, doubled round the head and in a thick patch at one shoulder | About half as thick, in a lighter shade of the body's colour, once round |
| Stickers | A white edge of 6 pixels, on purpose, as a laptop sticker has | 4 pixels, and 2 on an emoji |

## Why the arms and legs looked wonky

- **An arm had two flat angles.** It could go out to the side and bend in that plane, and a hand that came in front was
  the same flat arm drawn shorter. So a hug was two stubs, and a hand at the chin had no elbow. An arm has a shoulder and
  an elbow now that each turn two ways, out and forwards (`render/body.ts`, `arms.ts`), and both bones keep their length
  from every side. A move says where a hand goes and which way the elbow points, and the angles follow.
- **Turned on the desktop it was another body.** In the studio a turned Buddy is a solid. On the desktop it was the flat
  figure with its chest squeezed to two thirds and its hips as wide as ever, which is what a run, a twirl, the moonwalk
  and a backflip looked like. It is the same body in both now.
- **Moves met badly.** A dance dropped its arms between one pose and the next, and a run never swung an arm back.

## What changed

- **All 39 moves that use arms or legs were redone** and looked at picture by picture. Hands go the short way round, an
  elbow never folds the wrong way, and a run swings each arm with the other leg.
- **Hands turn as a person's do** (`thumbWay`): thumb towards the body while the arm hangs, towards the head when it is
  up, uppermost in front of the body. A hand is flat, so edge on it looks thin.
- **To music** (`groove.ts`) its weight goes from foot to foot on the beat. Lively enough, its arms join in: fists in front
  of the chest, then from side to side, then up beside the shoulders, with a rest in between.
- **Carried and put down**: arms out with the elbows bent, the one it is pulled away from flung higher, one foot and then the
  other. Its knees take the landing.
- **One surface**: elbows, knees and ankles are one smooth turn. No ledge under a raised arm, no web between a hand and
  the leg beside it, no line across the elbow in the drawn looks, and no dark smudge under a hand in front of the belly.
- **Grey glass keeps its face.** Smoke, and an accent with no colour in it, went white all over in a dance, and its eyes
  are white. The mist is darker now, so they can be seen.
- **Moves you taught it** are kept with the new arms (23 bytes a frame in place of 21). One kept before still plays, with
  elbows that bend.

## How the desktop draws it

Two bodies are the same body: the flat figure as it is seen from the front, cheap to draw all day, and the solid, right from
every side. `seenFrom` in `render/body.ts` puts every joint of the flat one where the solid has it, at any turn.
`render/handOver.ts` says which is shown:

- Facing you, the flat one. Turned more than a few degrees, the solid.
- Clay and metal have light and shade across the whole body, where the two can be told apart, so they are the solid
  throughout. If that takes the graphics card more than 5 ms a picture, facing you is the flat one after all, and it stays
  as sharp.
- A twirl passes the front on its way. The solid stays for half a second and then goes over slowly, so nothing flickers.
- The solid is made ready 5 seconds after the Buddy appears, or when it first turns, away from the page. A card that can't do
  that keeps the flat one, which is right from every side too.

The shaders are no larger than they were: the solid still writes the figure out twice, and each limb once.

## Next

- **Wrists.** A hand is stiff at the end of its forearm. A wrist that follows a wave and catches up at the end of a swing,
  and a hand that takes a moment to turn over.
- How one move runs into another, and how each begins and ends.

## Checked

- [x] Every move, ten moments each, as the desktop draws it. The biggest poses on both figures, in a light theme, and as the
      processor draws them
- [x] The outline over one another: flat, solid and the processor's agree within a pixel or two
- [x] No hand, elbow, knee or foot jumps from one picture to the next in any move, and every bone keeps its length
      (`buddyBody.test.ts`)
- [x] The light on the edge is under a pixel wide at half its strength at every size
- [x] Every look shows its face in the middle of a dance, in both themes
- [ ] On GitHub's Windows PC (`tests/e2e/buddy.mjs`)
- [ ] On a real PC: how a twirl looks on its own graphics card

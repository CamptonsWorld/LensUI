# Legs, hands and real moves for your Buddy

> Part of the thirteenth ask in [lens-buddy.md](lens-buddy.md) ("build everything you suggest and plenty more").
> Hidden with the rest of Lens Buddy (`LENS_BUDDY=1`). Study plan, started 2026-12-24.

"Do a backflip, then take a bow." Until now its feet never left their place and its hands were always open, so it could
wave and sway but not kick, moonwalk or give you a thumbs up.

## What it can do now

53 moves, 24 of them new, each with a picture in the Moves panel.

| Part | New moves |
| --- | --- |
| Body | Backflip, Twirl, Kick, Jumping jacks, Squats, Balance, Run, Superhero |
| Dances | Moonwalk, Robot, Floss, Dab, Air guitar, Disco, Chicken dance, Twist |
| Hands | Thumbs up, Heart, Blow a kiss, Hug, Flex, Shh, Facepalm. Point has a real finger now, also where it points at something on your desktop |
| Face | Sulk |

- **One after the other**: "do a backflip then bow", "dab, then moonwalk", "wave and then go to sleep".
- **So often, or for so long**: "do ten jumping jacks", "jump three times", "hug me for ten seconds". What can be kept up is
  kept up, and what has a beat is done over. Dancing for a while is a few different dances. It does no more than twenty
  of one thing, or a minute in one go, and says so.
- **It stops when told**: "stand still", "freeze", "stop dancing", or "stop". A Buddy that is upside down lands first.
- **Two at once**: a wave goes with a dance. A move that needs all of its body takes over from another one.
- **Moves you taught it** go in a row with its own ("do the wave then a backflip"). Yours wins where the names are the
  same, and naming one says so.
- **In clips and stickers** too: the panel shows the first twelve as pictures, and **More** shows all 42. "make a sticker of
  a hug" finds any of them, and the words on a sticker choose one: "on my way" runs, "oops" is a facepalm.
- **An outfit makes an entrance**: the Astronaut moonwalks, the Hero strikes the pose, the Band plays. Put on by hand or
  by saying so. The same outfit again only gets a smile.
- **By itself** it does a little more too: playful, it dabs or gives you a thumbs up now and then; calm, it stands on one
  leg. When you carry it across the desktop its feet dangle, and a Buddy that has waited for your OK for a while taps its
  foot.

## The Moves panel

A pad of 29 word keys was about to be one of 53, a wall to read. It is one part of the Buddy at a time now, as the Outfit
panel shows one place at a time: **Body, Dances, Hands, Face, Head** and, last, what it shows while **Lens** works. Each
move is a small picture of your own Buddy in the middle of it, in your look, with its name under it. A picture says what a
move is faster than its name does. The two that look like standing still, Nod and Shake, have an arrow on them.

Pressing one plays it on the stage. The keyboard key that plays a move is in the corner of its picture. There are 30 keys
and 53 moves, so 23 have none. To the keyboard a part is one stop, and the arrows go through it.

The pictures are drawn in quiet moments once the stage is up, and kept. A flip is drawn upside down.

## How

### Hands

The mitten has the same three soft shapes as before: a palm, the fingers as one, and a thumb. Where the fingers and the
thumb go is now worked out on the CPU for both hands (`handShape` in `render/body.ts`) and handed to the drawing, instead
of two constants the shader mixes for the left hand only. Three numbers a hand say what it does: closed (0 to 1), one
finger straight, and the thumb up. A hand that holds something keeps its grip.

### Legs

A foot can leave its place: out to its side, up, and forwards, with the toes up or down. The knee that fits is worked out
in three dimensions (it bends forwards on a leg that hangs, and upwards on one held out in front), and the hips can come
down for a squat. A foot that asks for more than the leg is long comes along as far as it goes, so nothing stretches.

As long as both feet are in their place the old way is used to the letter, so every move there was looks as it did. The
new one takes over within the first centimetre of a step.

### Turning, going over and gliding

- **A turn** is added to the one by hand. A whole turn ends where it began, so hair and a cape are told about the 360
  degrees and don't whip back.
- **A flip** turns the picture round the middle of the figure: the canvas in a window, the picture in a clip. In the pixel
  look it goes in quarter turns, as games did. The light on the floor fades while it is in the air.
- **A glide** moves the figure across its picture: a moonwalk has to go somewhere.
- With Windows's animation effects off it does neither of the first two: turning the whole picture round is what
  motion-sensitive people ask not to see. The arms and legs still do the move.

### Quick limbs

Arms and legs are on springs, which makes them soft, and too slow for a robot or a guitar. A move can ask for quicker ones.

### In words

`talk/moving.ts` reads a sentence for its moves, and only takes it when every part of it is one, so "play some music and
dance" is left to the rest of the talk. A row is split where a person would pause ("then", "and", "followed by"). The
longest piece that is a move is taken each time, because a name you gave one can have an "and" in it. A row that would go
on for more than a minute gets shorter where it is longest, so what comes last still has its turn.

### The drawing

Kept as small as it is: the shaders get values in place of the constants they had, and nothing more to work out for a
pixel. The processor's drawing uses the same shapes. A turned flat figure (small pictures, and the moment before the solid
one is ready) puts a leg that is in front of the body to the side it is seen on.

## Not now

- A microphone to drop, and a heart that flies when it blows a kiss: things in its hand that leave it.
- Sitting down, a high five and a walk along the desktop come next, on the same legs.
- A cartwheel: it is wider than the window Buddy stands in on the desktop.

## Checked

- [x] Every move there was: the same joints as before, to the last digit
- [x] Both ways of drawing, side by side, for every new move, on both figures and in the drawn looks
- [x] No arm, leg or foot ever stretches, turns inside out or jumps between two frames, and none goes through the floor
      (`buddyMoves.test.tsx`)
- [x] The shaders are no larger
- [x] It fits the desktop window, and a clip or a sticker cuts nothing off: all 42 with a hat, wings, a cape or something in
      its hand. The end of a cape leaves the window for a moment in a backflip
- [x] Reduced motion: no turn, no flip
- [x] The panel with the keyboard alone, in a contrast theme, in a light theme and narrow
- [ ] On GitHub's Windows PC: a row of moves by typing it, and a dance that stops when told (`tests/e2e/buddy.mjs`, "moves")
- [ ] On a real PC: how smooth a backflip is on its own graphics card

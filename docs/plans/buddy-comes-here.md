# Come here, sit down, high five

> Part of the thirteenth ask in [lens-buddy.md](lens-buddy.md) ("build everything you suggest and plenty more").
> Hidden with the rest of Lens Buddy (`LENS_BUDDY=1`). Study plan, started 2026-12-24.

"Come here", and your Buddy walks over to your pointer. "Sit down", and it sits, on the floor or on the Dock with its legs
over the edge. "High five", and it holds up a hand until you hit it.

## Why

On the desktop your Buddy stands where you put it. To have it somewhere else you drag it, and it only ever stands. A
figure with legs that never uses them looks like a sticker.

What others do:

- [Desktop Mate](https://store.steampowered.com/app/3301060) characters sit on the taskbar and on windows, stay where you put them,
  and chase the pointer. [PC Gamer](https://www.pcgamer.com/games/to-the-dismay-of-my-colleagues-i-paid-usd15-for-this-hatsune-miku-desktop-pet-so-you-dont-have-to/)
  liked the sitting. The chasing got in the way of typing, and there was too little to do with her.
- [Neko](https://en.wikipedia.org/wiki/Neko_(software)), the cat of the 1980s, runs after the pointer and falls asleep once it has caught it. People still
  write new ones.
- [Shimeji](https://fanlore.org/wiki/Shimeji) walk where they like, climb the windows and push them about. That is funny for an afternoon.

So it goes somewhere when you ask, and never by itself. It stops beside your pointer, not under it, and it never touches the
pointer or a window.

## What you see

1. **"High five."** Its hand goes up, palm to you, and it waits. Click it, press the key in its bubble, or say it again: the
   hands meet, its hand flies back, and it grins. Leave it hanging, and after a while it looks at its hand and takes it
   down. "Fist bump" works the same way. After a high five it has a key for **Down low**, and you are too slow for that one.
   A lesson ends with a hand up for a high five.
2. **"Sit down."** It sits on the floor with its legs crossed, and stays there until you say "stand up" or ask for something that
   needs its legs. Sitting down it still waves, points, talks, holds up its sign and falls asleep.
3. **"Sit on the Dock."** It goes there and sits on the edge, with its legs hanging over the front. Clicks go through its legs, so
   every app in the Dock still works.
4. **"Come here."** It turns, walks or runs over to your pointer, and stops beside it. "Walk to the left", "go to the middle", "go to
   my other screen", "go back to your corner" and "go for a walk" work too.
5. **"Follow me."** It comes along whenever your pointer has come to rest somewhere else, until you say "stay here", pick it up, or
   go to a full screen app. While you type it stays put.

| Say | What it does |
|---|---|
| high five, give me five, up top | Holds up a hand, and waits for yours |
| fist bump, pound it | The same with a fist |
| down low | Holds it low, and takes it away |
| sit down, take a seat | Sits on the floor |
| stand up, get up | Stands |
| sit on the Dock | Sits on its edge |
| come here, come to me | Goes to your pointer |
| walk to the left, go to the top right, go to my other screen | Goes there |
| go for a walk | Some way there and back |
| follow me, stay here | Comes along, or no longer |

## How

### High five

- Three moves (`five.ts`), **High five**, **Fist bump** and **Down low**, under Hands. In a picture, a sticker or a clip the hand goes
  up and is hit.
- Live, the move stops with the hand up (`engine.ts`), for nine seconds. Asked for again while it waits, it is met. A click anywhere
  on it says "high five" for you, so there is one way through the talk for the pointer, the key and the voice. On the desktop that
  click leaves the talk box as it was.
- It is turned a little to the side for a fist and for down low, and looks at you all the same. With motion reduced it keeps that turn,
  because the hand would point at nobody without it.
- With something in both hands, a sign for example, it puts that away for the moment.
- In the bust the view steps back while a hand is out, as it does for a sign, so that the hand is in the picture.

### Sitting

- One state, as sleep is (`seat.ts`, `engine.seated`). It is a layer under everything else: hips down to the floor, knees out, ankles
  crossed. What an arm or its head does goes on top. What legs do (`offItsFeet`) is left out, so music makes it sway where it sits.
- A move that needs its legs gets it up first. Breathing together floats up from where it sits.
- The view goes down with it in the closer shots, the full one comes nearer, and on the desktop its bubble and talk box come down to its
  head. How far that is goes by the length of its legs.
- What it wears meets the floor too. A cape lies down behind it, in a squat as well. Skis and a surfboard end at the floor. A lantern and
  a pumpkin, which hang from a hand, are held up.
- Its tile in Moves says **Stand up** while it sits.
- Over an edge (`perched`) its thighs come towards you and its shins hang down. A foot swings now and then.

### Going somewhere

- Lens Core moves the window (`buddy/way.rs`), because only it knows every screen, the Dock and the pointer. A way is a few legs: across, up or
  down in one jump, and from one screen to the next through its side, where the figure fades out and in.
- Its feet go by how far the window has really moved, so they never slide. Up to about three times its own height it walks, and any
  further it runs. No way takes longer than four seconds.
- It stops with its side to the pointer, on the side it came from, all of it on the screen.
- With animation off it is there at once.
- Picked up, told to stop, or with its talk box open, it stops where it is. Something full screen puts it away as before.
- Where it stops is kept, as if you had put it there. "Follow me" isn't kept: after a restart it stands where it was last.

### Sitting on the Dock

- A fourth edge next to left, right and behind the Dock (`buddy/edge.rs`): its seat on the Dock's top line, its window just over the Dock's.
  It is kept in the same place, and goes the same way: a Dock that is hidden, moved to a side or made too small has it stand.
- Its page reports only what is over the Dock as its own, so clicks on its legs land on the Dock.

## Not now

- Sitting on top of a window. It would have to follow the window, and get up when it closes.
- Going somewhere by itself.
- Two Buddies high fiving each other.

## Checked

- [x] Every new pose in each way it is drawn, both figures, in all six shapes, with what it can wear
- [x] Sitting down and getting up from every state, and every move on top of sitting
- [x] High five: met by a click, the key, the same words again, too late, and twice
- [x] In the studio, on the desktop, with the keyboard alone, with animation off, in a contrast theme, asleep, and what a screen reader hears
- [ ] Ways: over one screen, between screens of a different scale, to a pointer in each corner, stopped halfway
- [ ] The Dock: clicks through its legs, a Dock that hides, that moves, that is too small
- [ ] On GitHub's Windows PC (`tests/e2e/buddy.mjs`)
- [ ] On a real PC

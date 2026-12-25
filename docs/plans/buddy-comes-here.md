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
   my other screen", "go back to your corner" and "go for a walk" work too. So do two things in a row: "come here and wave", "go left, then
   come back and bow", "come here and tell me a joke".
5. **"Follow me."** It comes along whenever your pointer has come to rest somewhere else, until you say "stay here", pick it up, or
   go to a full screen app. While you type it stays put.
6. **Without words.** Moves › On the desktop has four pictures: Come here, Follow me, On the Dock and Go for a walk. While it comes along, its
   menu has Stay here. Lens search and Lens Voice take "bring Buddy here", "put Buddy on the Dock", "send Buddy to the other screen" and "take Buddy
   for a walk".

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
| a bit to the left, a step back to the right | A little that way |
| move over, you're in the way | Goes to the side away from your pointer |
| go back to your corner | Bottom left, where it first came out |
| go for a walk, go for a run | Some way there and back |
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

- **Asked for a place, never by itself.** `buddy_desk_go` (`src-tauri/src/buddy/desk.rs`) takes a goal: the pointer, along with you, a part
  of the screen, a bit that way, another screen, its corner, a walk, out of your way, the Dock. `buddy/goal.rs` turns that into a
  spot, all of it on the screen, and says when there is none.
- **Beside the pointer, not under it.** It stops on the side it came from, its chest level with the pointer, near enough to touch and too
  far to be clicked by mistake. Typed into its talk box, "come here" finds the pointer on the Buddy itself. Then it says "Rest your pointer
  where you want me", and goes once the pointer has come to rest somewhere else.
- **A way is a few legs** (`buddy/way.rs`): along the floor, then up or down in one leap, because that is how a body gets about. Most ways take
  about two seconds whatever their length, so near by it walks, further off it trots, and across the screen it runs, straight into its
  leap. No way takes longer than about five.
- **Its feet stand still while they stand.** Lens Core moves the window and tells the page the legs and when they began. The page works out
  the same positions (`src/buddy/way.ts`; one list of examples holds the two together), plans every footfall from that (`src/buddy/gait.ts`)
  and draws each foot where it stands on the screen. Those feet skip the springs that soften every other move.
- **From one screen to another** it runs off the side and in at the side of the next, fading over a tenth of a second, because its window has
  another size there. Between screens of the same scale it runs straight across.
- **It stops** where it is when you pick it up, say "stop" or "stay here", or open its talk box. An open box goes along. Something full screen puts it
  away as before, and it comes back where it was going. With animation off it is there at once, and turns down a walk, which ends where it began.
- **It stands on something.** Near the floor its soles are on it: the Dock's top line, the taskbar, or the foot of the screen where neither is. Set down a
  little above that, it comes down the rest. Higher up it floats, with no shadow under its feet.
- Where it stops is kept, as if you had put it there.
- **The words** are read by its own page (`src/buddy/talk/going.ts`), with no AI. "Bring Buddy here" is turned into "come here" by Lens Core (`buddy/called.rs`)
  and goes to the same talk. "Send Buddy to Dana" is about something else, and stays with what it was. An AI brain is told which words move
  its body, and never to say that it went anywhere.

### Follow me

- It goes when the pointer has come to rest for a moment and is more than its own height away. Typing or clicking after that means you are
  at work there, so it waits until you have done nothing for a few seconds. It stays put while its talk box is open, in Do Not Disturb, in a meeting and
  on Battery saver.
- "Stay here", the same line in its menu, picking it up, or something full screen ends it. It isn't kept: after a restart it stands where
  it was last.

### Sitting on the Dock

- A fourth edge next to left, right and behind the Dock (`buddy/edge.rs`): its seat on the Dock's top line, its window just over the Dock's.
  Asked to, it goes there, hops up and sits down. Dragged there and let go with its feet on the Dock, it sits down too. "Stand up", or a
  move that needs its legs, has it stand on the Dock.
- Its page reports only what is over the Dock as its own, so clicks on its legs land on the Dock.
- **A Dock that slides away takes it along**, down to the foot of the screen, where it sits with its legs out of sight, and brings it
  back up. Peeking over the Dock does the same. Before, it was left cut off in mid-air. Magnified icons don't lift it.
- What is on its back ends at the Dock's top line: a cape is short there, and wings and a backpack stay above it.
- A Dock at the side or the top, or one too small for it, has nothing to sit on. It says which.

## Not now

- Sitting on top of a window. It would have to follow the window, and get up when it closes.
- Going somewhere by itself. It walks to a thing it was asked to show ([buddy-shows-you.md](buddy-shows-you.md)), and back.
- Two Buddies high fiving each other.

## Checked

- [x] Every new pose in each way it is drawn, both figures, in all six shapes, with what it can wear
- [x] Sitting down and getting up from every state, and every move on top of sitting
- [x] High five: met by a click, the key, the same words again, too late, and twice
- [x] In the studio, on the desktop, with the keyboard alone, with animation off, in a contrast theme, asleep, and what a screen reader hears
- [x] Ways: over one screen, between screens of a different scale, to a pointer in each corner, stopped halfway
- [x] Feet that stand still while they stand, at every size and for every shape, and no jump where one leg of a way begins and another ends
- [x] The Dock: clicks through its legs, a Dock that hides, that moves, that is too small, with everything it can wear, in all six shapes
- [x] About 200 sentences, those that mean something else among them
- [x] Sitting down and the hands on GitHub's Windows PC (`tests/e2e/buddy.mjs`)
- [x] Ways, following and the Dock there, with Windows' animations on and off
- [ ] On a real PC

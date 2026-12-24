# A sign with your words

> Part of the thirteenth ask in [lens-buddy.md](lens-buddy.md) ("build everything you suggest and plenty more").
> Hidden with the rest of Lens Buddy (`LENS_BUDDY=1`). Study plan, started 2026-12-24.

"Hold a sign that says back in five." Your Buddy holds up a card with your words on it, in both hands, and stands there
until you say "put the sign down".

## Why

Something on the desktop that stands and looks at you is the first thing anyone sees on your screen. Until now it could
only say something to you. With a sign it can say something for you: to whoever comes by your desk, to whoever is
watching your screen in a call, and in a chat, where a sticker of it holds your words up.

What others do: chat apps have a status line that nobody at your desk can see, Windows and macOS can put a message on
the lock screen, and people who stream put up a "back in 5:00" picture that counts down. The posture is the one from the
arrivals hall: a card in front of the chest, a hand at each side, the face over it.

## What you see

1. **Say it**: "hold a sign that says back in five", "write do not disturb on a sign", "make the sign say thanks",
   "what does your sign say", "put the sign down". Up to 60 letters, as large as they fit on the card.
2. **Or pick it**: Outfit › Hand has a **Sign** first among the things it can hold. Under it are Your words with a field for
   them, The time, and Your timer. The card's edge takes the look's colour or one of yours, as everything else in its hand
   does.
3. **The time, or your timer**: "hold a sign with the time" is a clock. "Hold up my timer" counts down the next Lens
   Timer that rings, and "count down ten minutes on a sign" starts one first. The sign goes down when that timer is over.
4. **Back again**: a sign about being away ("back in five", "at lunch", "BRB") comes down by itself when you are back at
   the PC, and your Buddy says so. Any other sign stays.
5. **What it held before comes back** when the sign goes down: its mug, or whatever goes with what Lens is doing.
6. **In a clip, a picture and a sticker** your words go **On a sign** or on the picture. "Make a sticker of you holding a sign
   that says thanks" does it.
7. It moves with the sign in its hands: it can dance with it, turn round with it and even flip. Peeking out from an edge
   it comes out while it holds one, or nobody could read it.

Kept with the look, so it is still there after a restart, and a Buddy you keep keeps its sign. The words never go along
when you share a Buddy (`share.ts`: a name and a look): it arrives with "Hello" on the card.

## How

- **A thing in its hand** (`wear.ts`), the first one held in both: each hand comes round a lower corner from the side, with
  the elbows at its sides, so nothing covers what is on it. `Hold.both` is the same grip as high and as low as a move
  takes it. The arms never join a move by themselves, or the card would tear: they go up and down together, and one a
  little further than the other where the move is on one side (`engine.ts` `holds`). The card is between the two hands
  wherever they go, as wide as this body holds them apart (`render/grasp.ts`).
- **The words** (`render/writing.ts`) are painted on a small canvas of their own, in Lens's font, as large as they fit over
  up to four lines, in the look's own hue made dark enough to read. An emoji keeps its colours. The graphics card gets it
  as a picture with a tiny program of its own that is only built once there is a sign, so nothing about the body's shader
  grows. The processor's drawing lays the same picture over its own.
- **Last, and as fine as the screen**: the words are drawn over the finished picture, so in big squares they can be read as well.
- **What it says** is `style.sign`: your words, the time or the timer. The words for those two are worked out as it is
  drawn (`sign.ts`). A clip or a sticker has your words on it and never a clock.
- **Asked for in words** (`talk/signs.ts`), read with no AI and before anything else in the sentence: what goes on a sign is
  your own words, so "a sign that says open the terminal" opens nothing. "Set a ten minute timer" is still Lens Timer's
  own, and "sign in to Google" is no sign.
- **Small pictures** of the moves show the sign too: from the chest up where the move alone would be a close look at the
  face (`studio/thumbs.ts`).

## Not now

- A sign for each reminder that rings: the bubble says it already.
- Pictures on a sign.

## Checked

- [x] Every look in the dark and in the light, both figures, the graphics card's drawing and the processor's
- [x] Every move, for both figures in all six shapes: the hands stay as far apart as the card is wide, at its lower corners,
      and it is never over the face (`buddySign.test.tsx`). Turned, flipped and in a hop it was looked at too
- [x] The words stand out at 4.5 to 1 or more in every look and in Windows' four contrast themes (same test)
- [x] One word, a long line, 60 letters, an emoji, Arabic and Japanese
- [x] A clip, a picture and all three stickers
- [x] In a contrast theme, and with the keyboard alone
- [x] Nobody else's words come up on it: a Buddy that is shared takes none along and brings none
- [ ] On GitHub's Windows PC
- [ ] On a real PC, from two metres away

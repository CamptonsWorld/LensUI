# Breathe with me, stretch with me

> Part of the thirteenth ask in [lens-buddy.md](lens-buddy.md) ("build everything you suggest and plenty more").
> Hidden with the rest of Lens Buddy (`LENS_BUDDY=1`). Study plan, started 2026-12-24.

"Breathe with me." Your Buddy crosses its legs, floats up off the ground and breathes at a pace you can follow: up and
bright on the way in, down and quiet on the way out. "Stretch with me" goes through eleven stretches with you, one at a
time, and "rest my eyes with me" looks away from the screen for as long as you should.

## Why

A reminder to take a break is easy to wave away, because it only says that you should. Someone who does it with you is
another matter. Lens can already remind you ("remind me to stretch every hour"), and your Buddy has arms, legs and a voice.

What others do: breathing apps show a circle that grows and shrinks, a watch taps your wrist, stretching programs play a
video of someone else. All of them take the whole screen or another device. This one is a small figure at the edge of the
screen you are at.

What is known about it:

- The NHS describes it as: sit, stand or lie, in through the nose counting steadily from 1 to 5, out through the mouth for
  the same, without a pause or holding your breath, for at least five minutes
  ([NHS](https://www.nhs.uk/mental-health/self-help/guides-tools-and-activities/breathing-exercises-for-stress/)). Five in and five out is six
  breaths a minute, the pace most of the research uses.
- Slow breathing lowers blood pressure a little and makes the heart's rhythm vary more while you do it. For stress the
  effect is small, and nobody knows yet about the long run
  ([a review of the studies](https://link.springer.com/article/10.1007/s12671-023-02294-2)). So Lens says what to do and for how
  long, and promises nothing.
- Stretches for people at a desk are held for 10 to 20 seconds, to each side, without bouncing: arms overhead, side bends,
  neck, wrists, shoulders, and up on the toes ([SafeWork NSW](https://www.safework.nsw.gov.au/resource-library/physical-health/six-simple-stretches),
  [Mayo Clinic](https://www.mayoclinic.org/healthy-lifestyle/adult-health/in-depth/office-exercise/art-20046041)). Both say to go gently, and to ask
  a doctor first with an injury.
- Eyes tire from looking near. The advice opticians give is to look at something far away for 20 seconds, every 20 minutes.

## What you see

1. **Say it**: "breathe with me", "help me calm down", "stretch with me", "stretch my neck", "rest my eyes with me". With a length
   if you like: "breathe with me for five minutes". Or press one of the three pictures under **Together**, at the top of the
   Moves panel.
2. **It says how, once**: "Sit comfortably, and breathe along with me. In through your nose, out through your mouth." Meanwhile it
   takes its place: up in the air with its legs crossed, or standing ready. It begins once that has been read or heard, or
   when you press **Start**.
3. **Then it does it with you.** Its bubble has the one thing to do now ("Breathe in"), a bar that fills as you breathe in and
   empties as you breathe out, and how long is left. If it speaks its answers it says each part as it begins, so you can
   close your eyes. A key in the bubble turns that on or off.
4. **Keys**: Stop, Pause, and Next for the stretches. Or say it: "next", "back", "again", "pause", "go on", "slower", "faster",
   "say it aloud", "be quiet", "how long is left", "stop". Esc stops it as well.
5. **Something else in between** ("turn the music down") gets its answer, and then it goes on with the breath or the stretch
   you were in, from its beginning. A pause that nobody comes back from ends after five minutes, without a word.
6. **It ends by itself** with one line, a smile, a thumbs up or a wink, and an **Again** key. The key is there after Stop too.
   Nothing is counted, kept or congratulated.
7. **A reminder of yours** to stretch, or to look away from the screen, has a key that does it with you ("remind me to stretch
   every hour").
8. **Tell the built-in brain how you are** ("I'm stressed", "my neck is stiff", "my eyes are tired") and it offers the one
   that fits. An AI you picked answers in its own words, and knows that it can offer these.

It is your mirror: "lean to your left" leans to the left of the screen, which is your left.

| | How it goes | Unless you say |
|---|---|---|
| Breathe with me | 5 in, 5 out | 2 minutes |
| Box breathing | 4 in, hold 4, 4 out, hold 4 | 2 minutes |
| 4-7-8 breathing | 4 in, hold 7, 8 out | 4 breaths |
| Take a deep breath with me | 5 in, 5 out | 3 breaths |
| Stretch with me | 11 stretches | 2 minutes |
| Stretch my neck, shoulders, wrists, back | Those of the eleven that are for it | about 1 minute |
| Rest my eyes with me | Look at something far away, then blink | 20 seconds |

Up to ten minutes. Longer than that it says that ten is its limit.

### When it is more than a hard day

People tell a small figure on their desktop things they would tell nobody else. Someone who says that they want to die, or to
hurt themselves, gets neither a joke nor a breathing exercise: "I'm glad you said that, and I'm sorry it's this hard. Don't
stay alone with it: call someone you trust, or a free helpline. findahelpline.com lists them by country. If you're in
danger, call your emergency number now." **Find a helpline** opens that page, and the line stays until you put it away
(`talk/care.ts`). The built-in brain reads this first, before games, commands and everything else, and says no more than that.
Every AI is told to be warm and direct, and to say who can help now.

[findahelpline.com](https://findahelpline.com) is run by ThroughLine and lists free helplines in over 175 countries. The
[International Association for Suicide Prevention](https://www.iasp.info/crisis-centres/) links to it. Lens opens it when the key
is pressed and never by itself. When Lens Buddy is shown, the page gets its row in `tools/privacy/hosts.json`.

## How

- **The words** (`talk/together.ts`) become a plan: what to do, for how long, and what is said as it begins.
- **One clock** (`talk/session.ts`). A session knows which step it is in and how far into it, by its own clock, which stops while
  it is paused. The words in the bubble, the bar, the voice and the body all ask it, so they can't drift apart, and a test
  can run ten minutes in no time. Each step begins when the one before it was due to end, so nothing adds up.
- **The poses** (`together.ts`) are functions of the step and the time in it. Its hips go down, its ankles come up over each
  other, and its feet turn under its legs (`render/body.ts` `kneeOf`, `FOOT_WAY`). One stretch goes over into the next by way
  of the poses between the two.
- **Its body is with you for that time** (`engine.join`). Nothing else moves it: no music, no pointing, no pointer to look at,
  no thoughts of its own. What it holds is put away and comes back afterwards. It doesn't fall asleep when the PC
  has not been touched for a while, because you have your eyes closed. Asked for a move that takes all of it, it does that, and
  the session is over. A nod or a wave goes on top. "Copy me" ends while it lasts, and its camera closes.
- **The voice is early.** A voice takes a moment to start. It times how long, and asks for each line that much before it is
  due, so "breathe in" is said as the breath begins. While your microphone is open it says nothing.
- **Read with no AI**, like its moves. "Stretch" alone is still the move, and "stop" ends the session before it means anything else.
- **On the desktop** its bubble stays up for as long as it takes. A timer that rings shows its line for five seconds, and then
  the session is back. A game or the lock screen ends it. It is drawn at 30 pictures a second at the least, because a slow
  move in few pictures looks halting.
- **Nothing is stored or sent.** No streaks, no totals, no reminders nobody asked for.

### So everyone can follow

- With animation off it takes each pose and stays in it, and the bar moves once a second. The pace is still there.
- "Slower" makes the next breath a second longer each way, "faster" a second shorter, between three and eight.
- A screen reader is told each part as it begins, unless your Buddy says it aloud.
- In a contrast theme the bar has an edge, and its fill is the theme's highlight.
- Every key works from the keyboard, and the keyboard stays where it is from one step to the next.
- Each stretch works in a chair. The one that doesn't says what to do instead.

## Not now

- A pace of your own, in seconds, and one that it remembers.
- Joining in from the phone.
- Offering a break by itself. Lens never does that: a reminder is yours to set.

## Checked

- [x] Every pose in each way it is drawn, both figures, in all six shapes, with what it can wear, and how each goes over into the next
- [x] Ten minutes of it by its own clock: every line at its time, and nothing left running afterwards (`buddyTogether.test.tsx`)
- [x] Everything that can come in between: a pause, the microphone, a command, a move, a timer, Esc, a PC that slept, the
      window closing (same test)
- [x] In a contrast theme, with animation off, with the keyboard alone, and what a screen reader is told
- [x] In the studio, on the desktop and in a narrow window
- [x] On GitHub's Windows PC (`tests/e2e/buddy.mjs`, part `together`)
- [ ] On a real PC, with the voice on and eyes closed

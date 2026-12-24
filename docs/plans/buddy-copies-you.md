# The Buddy looks at you and copies you

> Part of the thirteenth ask in [lens-buddy.md](lens-buddy.md) ("build everything you suggest and plenty more").
> Hidden with the rest of Lens Buddy (`LENS_BUDDY=1`). Study plan, started 2026-12-24.

"Copy me." You wave, it waves. You wink, it winks. You teach it your own silly dance, and later it does it on its own
when a download is done. It is the quickest way to make a Buddy yours, and there is nothing to learn first.

## What others do

- **VTuber programs** drive a figure from a webcam. [VTube Studio](https://github.com/DenchiSoft/VTubeStudio/wiki/Mediapipe-Webcam-Tracker)
  offers Google's MediaPipe for it: blinking works well, winking depends on the eye, a face turned far away is lost,
  and it asks for one look straight ahead first. [VMagicMirror](https://malaybaku.github.io/VMagicMirror/en/docs/face_tracker)
  gives the person sliders for when an eye counts as closed, because that differs from face to face.
- **Phones** (Memoji, AR Emoji) have none of that. You look at it and it does what you do.
- **Lens** already runs MediaPipe's hand and body models for camera gestures ([gestures.md](gestures.md)), and the Buddy
  in that setup copies your arms from its points (`src/buddy/mirror.ts`).

So: no sliders, no "calibrate now". It learns how your open eyes and your resting mouth look while it watches, the way
the microphone part learns the hush of the room.

## What you see

1. **Copy me** is the first key in the studio's Moves, with a camera on it. "Copy me" and "stop copying me", typed or
   said, do the same. Only a sentence that can mean nothing else opens the camera.
2. The first press opens it. Until the first look, the Buddy leans in: "Looking for you."
3. It moves as a mirror does: what is on your left is on the left of the screen. Head, both eyes, brows, smile, open
   mouth, arms and lean, and it jumps when you do. The view goes to a mirror's too, from the waist up with room for a
   raised hand, until you move it by hand or the camera is off.
4. A chip in the studio's header says **Camera on** the whole time, and pressing it is the way out. So is `Esc`. With
   only the Buddy on show the chip stays. "Can you see me?" gets a plain yes or no.
5. **Teach it a move** stands beside Copy me. 3, 2, 1, then four seconds. It does it back to you at once. Keep it under
   a name, or do it over. "Let me teach you a move called the floss" starts the same count. "Let me teach you the floss"
   might mean something else, so it asks first.
6. A move of yours is in the Moves panel above the others, and in the talk: "do the floss", "what moves do you know",
   "forget the floss". You can rename it and take it away, each with a way back. Eight fit.
7. The Buddy on the desktop does your moves too. Its camera is the studio's, so "copy me" there says so and offers the
   way in.

**Without a camera** nothing is missing but this: every move has its key, and nothing else asks for a camera.

## The rules it keeps (CAMPTON_PHILOSOPHY §7.4)

| Rule | Here |
| --- | --- |
| Off until the person turns it on, and never by an AI | Only the studio's page can ask Lens Core for it, from a press or from a sentence the person typed or said to the Buddy. No tool for an AI or an MCP client opens it. The permission WebView2 asks for is answered yes only while it is on, and is never saved |
| Used on this PC, in memory, and dropped | A frame goes into the model and is closed. What comes out is some 25 numbers (angles, how far an eye is closed). No picture is shown, kept or sent, and a test holds the page to that. Lens's log on this PC gets one line: how often it looks, and how long a look takes |
| What is kept | Only a move the person teaches it, and only its own joints: 21 numbers, fifteen times a second, for four seconds. A person can't be made out of that |
| Closes by itself | When the studio is closed, hidden or minimised, on the lock screen, when a game or anything full screen comes to the front, when a call begins, with Battery saver, and after two minutes of nobody in view. It says why, and doesn't open again by itself |
| Always visible | The chip, and the Buddy looking at you, besides the light on the camera |
| Can't act | It moves a figure. It can't click, type, answer a card or run a command |

The same watch covers the studio's other sense, how loud the room is. Until now the microphone could stay open behind a
closed studio.

## How

- **Lens Core** (`src-tauri/src/buddy/sense.rs`): `buddy_sense(what, on)`, the answer to WebView2, and a look around
  once a second while something is on. If the page doesn't let go of the camera within four seconds, its window goes.
- **The page**: `src/buddy/sight.ts` is the one file that opens a camera, and its code is only loaded then. The models
  come first, so the light on the camera goes on when there is something to look with. It reads frames as the gestures
  window does (`MediaStreamTrackProcessor`, 640 by 480), runs the face model on two in three and the small body model on
  the third, and hands on numbers. `src/buddy/mirror.ts` turns them into the pose, `BuddyEngine.mirror` puts them on.
  Lens allows no workers (`worker-src 'none'`), so it runs beside the drawing: a look takes half of the time at most,
  and on a slow PC it looks less often instead of making the Buddy stutter.
- **Nobody holds still first.** `Mirror` learns the person's open eyes, resting mouth and the way they sit while it
  watches. A camera above or beside the screen doesn't leave the Buddy looking away. One wink is told from both eyes
  shut, and jumping from sitting up straight. A hand held up with its elbow out of the picture, which at a desk is most
  of them, still lifts the arm.
- **While it copies** it blinks when the person does and starts nothing by itself. A move that is asked for goes first.
- **The model**: MediaPipe's Face Landmarker (3.7 MB, Apache-2.0), pinned by its checksum in
  `tools/gestures/fetch-model.mjs` like the other two, and only in a build with `LENS_BUDDY=1`. The dev server fetches
  the models beside itself (`tools/gestures/vite.ts`), because Lens Live runs from there and never had them.
- **Taught moves** (`src/buddy/taught.ts`): 19 parts of the pose and where it looks, a byte each, in the Buddy's note.
  One is 1.7 KB of text, so eight are a fifth of what the note may be.

## Checked

- [x] The numbers to the pose: each side, each eye, and a mirror's left and right, from made-up points
  (`src/__tests__/buddySight.test.ts`)
- [x] The real models in Chrome, on a drawn face that turns, nods, winks, smiles and talks, handed over as a camera's
  stream. Turns of 30 degrees came out as 28, a tip of 20 as 16, and every wink on its own side
- [x] The camera with made-up devices: unplugged, taken, blocked, called off while opening, a picked one that is gone
- [x] On GitHub's Windows PC with a stand-in camera (`tests/e2e/buddy.mjs`, studio-sees): it opens, the chip says so, it
  looks 16 times a second without a graphics card, the chip closes it, and Lens does when nobody can see the studio
- [ ] The other reasons in the table: a call, a game, a locked PC, Battery saver
- [x] No picture leaves the page: a test counts the files that may touch a frame, and what they may do with it
  (`src/__tests__/buddyStudio.test.ts`)
- [x] A taught move: learnt, kept, played, renamed, taken away and put back
- [ ] In a backup of Lens's settings, with the rest of the Buddy's note
- [ ] On a real PC with a real camera, in a room with a window behind the person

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
   said, do the same.
2. The first press opens the camera. Until the first look, the Buddy leans in: "Looking for you."
3. It moves as a mirror does: your left is on its left of the screen. Head, both eyes, brows, smile, open mouth, arms
   and lean.
4. A chip in the studio's header says **Camera on** the whole time, and pressing it is the way out. So is `Esc`.
5. **Teach it a move** stands beside Copy me while the camera is on. 3, 2, 1, then four seconds. It does it back to you
   at once. Keep it under a name, or do it again.
6. A move of yours is in the Moves panel with the others, and in the talk: "do the floss". You can rename it and take it
   away. Eight fit.

**Without a camera** nothing is missing but this: every move has its key, and nothing else asks for a camera.

## The rules it keeps (CAMPTON_PHILOSOPHY §7.4)

| Rule | Here |
| --- | --- |
| Off until the person turns it on, and never by an AI | Only the studio's page can ask Lens Core for it, from a press or from a sentence the person typed or said to the Buddy. No tool for an AI or an MCP client opens it. The permission WebView2 asks for is answered yes only while it is on, and is never saved |
| Used on this PC, in memory, and dropped | A frame goes into the model and is closed. What comes out is some 25 numbers (angles, how far an eye is closed). No picture is shown, kept or sent, and a test holds the page to that |
| What is kept | Only a move the person teaches it, and only its own joints: 16 numbers, fifteen times a second, for four seconds. A person can't be made out of that |
| Closes by itself | When the studio is closed, hidden or minimised, on the lock screen, when a game or anything full screen comes to the front, when a call begins, with Battery saver, and after two minutes of nobody in view. It says why, and doesn't open again by itself |
| Always visible | The chip, and the Buddy looking at you, besides the light on the camera |
| Can't act | It moves a figure. It can't click, type, answer a card or run a command |

The same watch covers the studio's other sense, how loud the room is. Until now the microphone could stay open behind a
closed studio.

## How

- **Lens Core** (`src-tauri/src/buddy/sense.rs`): `buddy_sense(what, on)`, the answer to WebView2, and a look around
  once a second while something is on. If the page doesn't let go of the camera within four seconds, its window goes.
- **The page**: `src/buddy/sight.ts` is the one file that opens a camera. It reads frames as the gestures window does
  (`MediaStreamTrackProcessor`, 640 by 480), runs the face model on each and the small body model on every second one,
  and hands on numbers. `src/buddy/mirror.ts` turns them into the pose, `BuddyEngine.mirror` puts them on.
- **The model**: MediaPipe's Face Landmarker (3.7 MB, Apache-2.0), pinned by its checksum in
  `tools/gestures/fetch-model.mjs` like the other two.
- **Taught moves** (`src/buddy/taught.ts`): the pose's own fields, a byte each, in the Buddy's note.

## Checked

- [ ] The numbers to the pose: each side, each eye, and a mirror's left and right, from made-up points
- [ ] The real models on a real face (a drawn or a public-domain one) in Chrome, with a camera made of a video file
- [ ] It closes for each reason in the table, on GitHub's Windows PC with a stand-in camera
- [ ] No picture leaves the page: the files that may touch a frame are counted by a test
- [ ] A taught move: learnt, kept, played, renamed, taken away, and in a backup
- [ ] On a real PC with a real camera, in a room with a window behind the person

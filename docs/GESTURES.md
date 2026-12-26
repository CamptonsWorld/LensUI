# Camera gestures (preview)

Lift a hand and your desktop moves with it: windows rise into the Overview, the desk slides to the next desktop, the music gets quieter as you slide a pinch down. Camera gestures are **off by default** and stay on your PC. Hand tracking runs on your PC with Google's MediaPipe Hand Landmarker, bundled with Lens. Video frames stay in memory: they're never saved, and they never leave the PC. The plan and research are in [plans/gestures.md](plans/gestures.md).

## Setting up

Turning **Camera gestures** on the first time opens the camera gestures setup, full screen
(`src/setup/feature/GesturesFlow.tsx`, docs/SETUP.md "Feature setups"). **Run setup again** in
Settings opens it any time. The pages:

1. **Camera gestures**: what it does, and that your hand is read on this PC and no picture is kept.
2. **Your camera**: the camera turns on and your hand is drawn as lines (never the video). It says
   when no camera is found, Windows blocks the camera, or another app has it, and how many checks
   a second this PC gets.
3. **Where you sit**: sit how you normally sit and hold up an open palm, still, for about a
   second. Lens saves the hand's size and place (`gestures.calibration`), and from then on answers
   only a hand about there (see "Only your hand counts" below). Settings › Hands-free ›
   Camera gestures › **Recalibrate** opens just this page.
4. **Wake Lens**, 5. **Swipes** (with the swipe direction choice), 6. **Pinch** (quick pinch, and
   pinch, hold and slide), 7. **Point and fist**: each move ticks when Lens sees it. Nothing runs
   on the PC while you try them, except pinch, hold and slide, which really changes the volume (it's
   safe, easy to undo, and the one move you can't judge from a tick).
8. **Your choices**: when the camera may be on, and how a move starts: **An open palm** (default)
   or **Always looking**.
9. **Done**: a summary. **Finish** turns gestures on with those choices and marks the setup done.
   **Skip setup** changes nothing.

## Settings

Settings › Hands-free › Camera gestures (on Lens Mobile until 2026-12-08; Voice sits on the same
page now). Old links to `mobile#gestures` still land here:

- **Camera gestures** switch: off by default. The first time, it opens the setup instead.
- **When the camera may be on**:
  - **While media plays** (default): only while music or a video is playing.
  - **Only in games**: only in the Lens Arcade and Practice.
  - **Always**: always while the PC is unlocked.

  The camera is never on while the PC is locked. Windows shows its camera light whenever Lens is watching, and Lens shows a camera chip in the Top Bar.
- **Where you sit**: **Recalibrate** (or **Set where you sit**) opens the setup's "where you sit"
  page on its own.
- **Always looking** (off by default): no open-palm wake. A hand where you sit works at once, so a
  pinch or a swipe goes straight away. Only your hand still counts, and a fist still pauses.
- **Sensitivity** (1–5): how big a move counts.
- **Swipe direction**: content follows your hand, like a trackpad. Flip it if the other way feels right.
- **Hints in the Top Bar**: once Lens is awake and you pause, the chip spells out what your hand can do. People who know the moves never see it.
- **Your gestures**: point each gesture at another action, or at Nothing to switch it off.
- **Practice** shows the hand skeleton Lens sees (never the video) and names each gesture as it's recognised. Nothing happens on your PC while you practise, except that pinch, hold and slide really changes the volume.
- While camera gestures are off, the section says so above Practice, with **Turn on**, so "nothing works" never goes unexplained.

## Gestures

Gestures are small and distinct on purpose, so they're hard to do by accident. Either hand works.

| Gesture | What it does |
|---|---|
| **Open palm to the camera, held still for 0.6 s** | Wakes Lens (not needed with Always looking). The chip in the Top Bar says Lens is watching. It stays awake while your hand is in view, and sleeps 4 s after it leaves. A hand seen from the side (on your chin, around a cup) doesn't wake it. |
| Swipe left or right | Next or previous desktop |
| Swipe up | Overview |
| Swipe down | Show the desktop |
| Pinch, quick (or held still up to 1.5 s, never slid) | Play or pause |
| Pinch, hold and slide up or down | Volume. The chip shows the level as you slide; let go to keep it. |
| Point up, held 1 s | Ask Lens by voice (when voice is on) |
| Fist, held 1 s | Stop watching: the camera turns off for 10 minutes |

The swipes, the quick pinch and the point can each run any of these instead: Overview, show the desktop, next or previous desktop, play or pause, next or previous track, mute, Search, the launcher, snip, ask Lens by voice, or nothing. That list is all a gesture can ever do. Gestures can't click, type, approve anything or run commands. After each gesture there's a 700 ms pause, so one swipe never fires twice, and your hand going back after a swipe doesn't count as the opposite swipe.

A swipe needs about a hand-width of travel, starting from a hand that was about still. A fast swipe that carries your hand out of the picture to the left, right or top still counts. A swipe down waits 0.2 s: if your hand then leaves the bottom of the picture, it was being lowered to rest, and nothing runs. If your hand sits at the edge of the view, the gesture card says "Raise your hand a little".

### Only your hand counts

A hand counts only when it looks like the person at the PC making a move:

- **Not walking past.** A hand that keeps moving one way for over a second, or keeps growing or
  shrinking (someone walking toward or away from the camera), never counts.
- **Where you sit** (once set in the setup). The hand must be between 0.6 and 1.7 times its
  calibrated size, and inside the part of the picture you used, with room to spare.

A hand that doesn't count fires nothing and doesn't wake Lens, and if Lens was awake it sleeps
within a second. If you clearly hold an open palm up where it doesn't count, the gesture card says
"Bring your hand back in front of you"; a hand passing by gets no word at all. Without a
calibration only the walking checks apply, as before.

In the Lens Arcade, and in Practice, gestures are always awake. There, your hand's left/right position steers and a pinch is the A button. Lens Says asks for swipes and pinches.

## How it works

- A hidden `gestures` window runs MediaPipe Tasks Vision (`@mediapipe/tasks-vision` 1.2.3, Apache-2.0). It uses one hand and the GPU, falling back to the CPU.
- It checks about 5 times a second while no hand is in view, and every camera frame (up to 30 a second) once a hand appears, for 2 s after it leaves, and while awake. So a move made the moment a hand comes up is seen. A webcam in low light may give only 15 frames a second.
- **Test trace.** A test build started with `LENS_GESTURE_TRACE=1` (never a normal run) appends one line per check and per event to `gesture-trace.log` next to the exe: rate, cost, pose, hand size and place, awake, why a hand didn't count, each gesture, what it ran and each volume step. Numbers only; no picture.
- The model and runtime ship inside Lens (`public/mediapipe/`). `tools/gestures/fetch-model.mjs` downloads them at build time, and beside the dev server, and checks each model against a pinned SHA-256. Lens downloads nothing at run time.
- The camera is allowed only in that window. Every other Lens window is refused camera access. The
  page may ask for the camera only after Lens has put its permission answer on the window, so the
  request never waits on a prompt nobody can see.
- **Hidden windows run late.** WebView2 slows timers in a hidden page (to once a minute after a few
  minutes), and Tauri's `backgroundThrottling` setting does nothing on Windows. So the window reads
  frames as the camera makes them (`MediaStreamTrackProcessor`) and checks the due ones, and Lens
  pushes "the camera may be on now" to it (`lens://gestures/plan`) whenever that changes, instead
  of waiting for the page to ask. Where frames can't be read directly it falls back to a timed loop.
- **One camera, always closed.** Each start has a number; a start that finishes after a stop
  closes what it opened. A missing hand model is reported once, not retried. A camera that can't
  be opened is tried again after 30 s, not every 2 s.
- **Never while locked.** Lens checks the input desktop (lock screen, sign-in, UAC) and closes the
  camera.
- **Practice** (Settings and the setup) may use the camera before gestures are on, but only while
  its window is on screen: hiding Settings stops it, and Lens drops Practice by itself if its
  window is hidden.

| Piece | Where | Tested |
|---|---|---|
| Classifier: wake, swipes, pinch, grab and slide, held poses, hysteresis, cooldown | `src/gestures/classify.ts` | `src/__tests__/gestures.test.ts` (synthetic hands) |
| Gesture names, actions and the chip's hint line | `src/gestures/catalog.ts` | |
| Camera window | `src/gestures/GesturesSurface.tsx` | `src/__tests__/featureSetup.test.ts` |
| Practice and the setup's live hand | `src/gestures/useHandFeed.ts`, `src/setup/feature/GesturesFlow.tsx` | `src/__tests__/featureSetup.test.ts` |
| When to watch, gesture → action (only from the low-risk list), volume steps, camera permission | `src-tauri/src/gestures.rs` | `cargo test gestures::` |
| Commands (`gestures_should_watch`, `gestures_fire`, `gestures_adjust`, …) | `src-tauri/src/commands/mobile.rs` | |

Not yet checked on a real PC: a real webcam through WebView2, the CPU cost, and false triggers in everyday use. That is wave 2 of the plan.

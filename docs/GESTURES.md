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
3. **Wake Lens**, 4. **Swipes** (with the swipe direction choice), 5. **Pinch** (quick pinch, and
   pinch, hold and slide with a volume preview), 6. **Point and fist**: each move ticks when Lens
   sees it. Nothing runs on the PC while you try them.
7. **Your choices**: when the camera may be on.
8. **Done**: a summary. **Finish** turns gestures on with those choices and marks the setup done.
   **Skip setup** changes nothing.

## Settings

Settings › Lens Mobile › Camera gestures:

- **Camera gestures** switch: off by default. The first time, it opens the setup instead.
- **When the camera may be on**:
  - **While media plays** (default): only while music or a video is playing.
  - **Only in games**: only in the Lens Arcade and Practice.
  - **Always**: always while the PC is unlocked.

  The camera is never on while the PC is locked. Windows shows its camera light whenever Lens is watching, and Lens shows a camera chip in the Top Bar.
- **Sensitivity** (1–5): how big a move counts.
- **Swipe direction**: content follows your hand, like a trackpad. Flip it if the other way feels right.
- **Hints in the Top Bar**: once Lens is awake and you pause, the chip spells out what your hand can do. People who know the moves never see it.
- **Your gestures**: point each gesture at another action, or at Nothing to switch it off.
- **Practice** shows the hand skeleton Lens sees (never the video) and names each gesture as it's recognised. Nothing happens on your PC while you practise.

## Gestures

Gestures are small and distinct on purpose, so they're hard to do by accident. Either hand works.

| Gesture | What it does |
|---|---|
| **Open palm to the camera, held still for 0.6 s** | Wakes Lens. The chip in the Top Bar says Lens is watching. It sleeps again after 4 s with no gesture. A hand seen from the side (on your chin, around a cup) doesn't wake it. |
| Swipe left or right | Next or previous desktop |
| Swipe up | Overview |
| Swipe down | Show the desktop |
| Pinch, quick | Play or pause |
| Pinch, hold and slide up or down | Volume. The chip shows the level as you slide; let go to keep it. |
| Point up, held 1 s | Ask Lens by voice (when voice is on) |
| Fist, held 1 s | Stop watching: the camera turns off for 10 minutes |

The swipes, the quick pinch and the point can each run any of these instead: Overview, show the desktop, next or previous desktop, play or pause, next or previous track, mute, Search, the launcher, snip, ask Lens by voice, or nothing. That list is all a gesture can ever do. Gestures can't click, type, approve anything or run commands. After each gesture there's a 700 ms pause, so one swipe never fires twice, and your hand going back after a swipe doesn't count as the opposite swipe.

In the Lens Arcade, and in Practice, gestures are always awake. There, your hand's left/right position steers and a pinch is the A button. Lens Says asks for swipes and pinches.

## How it works

- A hidden `gestures` window runs MediaPipe Tasks Vision (`@mediapipe/tasks-vision` 1.2.3, Apache-2.0). It uses one hand and the GPU, falling back to the CPU.
- It checks about 5 times a second while waiting for the wake palm, and about 15 times a second while awake.
- The model and runtime ship inside Lens (`public/mediapipe/`). `tools/gestures/fetch-model.mjs` downloads them at build time and checks the model against a pinned SHA-256. Lens downloads nothing at run time.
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

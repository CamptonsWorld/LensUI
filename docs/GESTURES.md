# Camera gestures (preview)

Lift a hand and your desktop moves with it: windows rise into the Overview, the desk slides to the next desktop, the music gets quieter as you slide a pinch down. Camera gestures are **off by default** and stay on your PC. Hand tracking runs on your PC with Google's MediaPipe Hand Landmarker, bundled with Lens. Video frames stay in memory: they're never saved, and they never leave the PC. The plan and research are in [plans/gestures.md](plans/gestures.md).

## Turning it on

Settings › Lens Mobile › Camera gestures:

- **Camera gestures** switch: off by default.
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
- The camera is allowed only in that window. Every other Lens window is refused camera access.

| Piece | Where | Tested |
|---|---|---|
| Classifier: wake, swipes, pinch, grab and slide, held poses, hysteresis, cooldown | `src/gestures/classify.ts` | `src/__tests__/gestures.test.ts` (synthetic hands) |
| Gesture names, actions and the chip's hint line | `src/gestures/catalog.ts` | |
| Camera window, Practice skeleton | `src/gestures/GesturesSurface.tsx` | parity screenshots |
| When to watch, gesture → action (only from the low-risk list), volume steps, camera permission | `src-tauri/src/gestures.rs` | `cargo test gestures::` |
| Commands (`gestures_should_watch`, `gestures_fire`, `gestures_adjust`, …) | `src-tauri/src/commands/mobile.rs` | |

Not yet checked on a real PC: a real webcam through WebView2, the CPU cost, and false triggers in everyday use. That is wave 2 of the plan.

# Camera gestures: study plan

Status: building wave 1   ·   Owner thread: [Plan webcam hand gesture controls](https://claude.ai/code/project/chan_01U1bb4JHscXAcLabA38YTYJ?thread=cmsg_01U1bb4JHscXAcLabA38YTYJLcRe6rNrJ58gBBMYWqgynU)

This plan takes over from [camera-gestures.md](camera-gestures.md), the 0.6 plan that built the preview. What ships today is in [GESTURES.md](../GESTURES.md). This file is also the handoff: the "Where it stands" section at the end is kept current after every wave.

## The ask

Campton, 2026-12-04, in full:

> And let's make sure we think about the webcam commands and telemetry and tuck that somewhere within Lens like the swiping the hand up to bring up a window, swiping hand left and right to change desktop, and then other commands that make sense, research the best commands. For the general user to make it really feel like they're controlling the computer with AI, and then build this plan out entirely, polish it in waves, deep research, and use Fable as the brain and Opus as the builders. For this part, and scan GitHub repos and do the usual thing for our feature assembly. Making this a moment to reference everything across our .mds to truly make it something special. And then having Thumbdesk as an option to build in, so we have our certain self owned plugins that's what I meant. We own them. Lens plugins is a big part of this. Lens apps, I don't know if it's different, combined together or whatever, but in the App Store, it's laid out with extreme efficiency, and our design principles such as white text, no faded text, rounded Arial, and design philosophy. So update all of our MDs, evolve along the way, recursively self-iterate, and make sure that we make all of these things truly special.

How this thread reads it:

- "Telemetry" here means what the camera senses. Nothing is reported to anyone: Lens has no telemetry, ever (IDENTITY promise, Lens Magic's four promises). Hand tracking stays on the PC.
- The plugins, Lens apps and App Store part is planned in its own thread. This plan covers only how gestures will open up to plugins later (wave 4).
- "White text, no faded text, rounded Arial" applies to the gesture screens too (see Design).

## What it's for

Someone leans back from the desk, cooks, presents or watches a film, and lifts a hand. Lens notices, shows what the hand can do, and the desktop moves with it: windows lift into the Overview, the desk slides to the next desktop, the music gets quieter as two fingers slide down. It should feel like the PC is paying attention, with no keyboard in reach and nothing to learn first. It is off until the person turns it on, the camera is on only when they said it may be, and everything happens on their PC.

## Where it starts (what 0.6 already has)

The preview from PR 206 is real and wired, but small and unproven:

| Piece | State |
|---|---|
| Hidden `gestures` window, bundled MediaPipe Hand Landmarker (WASM, 320 × 240, 5 fps asleep, 15 fps awake) | Built |
| Classifier: open palm wakes, swipes, quick pinch, point hold, fist hold, 700 ms cooldown | Built, tested with synthetic hands |
| Actions: next / previous desktop, Overview, show desktop, play / pause, voice, stop watching | Built |
| Settings › Hands-free › Camera gestures, Practice view, Top Bar camera chip | Built |
| Camera allowed only in that window; an AI can't switch gestures on (`control/catalogue.rs`) | Built |
| Real webcam, real WebView2 camera permission, CPU cost, false triggers in normal use | **Never checked on a real PC** |
| Pinch-and-slide volume, thumbs on cards, remapping, any hint of what gestures exist once awake | Not built |

Gaps a person feels today: once awake, nothing on screen says what a hand can do; the settings cards use faded text and a thin native slider (against DESIGN.md §4); single gestures can only be turned off by editing `config.json`; nothing continuous (no "grab the volume").

## Research

Two research passes ran on 2026-12-04 (shipped products and HCI papers; open-source repos). Claims marked (read) were checked against the source that day; the rest is judgement.

### Shipped products: what worked, what failed

| Product | Gestures | Lesson for Lens |
|---|---|---|
| Apple Vision Pro ([HIG](https://developer.apple.com/design/human-interface-guidelines/gestures)) (read) | Look and pinch; raised arms only for occasional use | Pinch is the comfortable, precise "do it". A gesture is never the only way to do something, and never tied to one hand. |
| Meta Quest ([best practices](https://developers.meta.com/horizon/design/hands-best-practices/)) (read) | Index and thumb pinch | Hands low, rest often, and every recognised gesture gets feedback. Bright light hurts tracking. |
| HoloLens 2 ([system gesture](https://learn.microsoft.com/en-us/windows/mixed-reality/design/system-gesture), [hand coach](https://learn.microsoft.com/en-us/windows/mixed-reality/design/hand-coach)) (read) | Palm up for Start; a "hand coach" animation after 10 s of no interaction | Teach with a short animated hand only when the person hesitates; warn against over-teaching. |
| Kinect ([NN/g review](https://www.nngroup.com/articles/kinect-gestural-ui-first-impressions/)) (read) | Wave, grip, push, dwell | Failed on no visible cues, inconsistent "back" and unclear feedback. Hints and feedback are the feature. |
| Pixel 4 Motion Sense ([Computerworld](https://www.computerworld.com/article/1619166/google-pixel-phone-motion-sense.html)) (read) | Swipe to skip, tap to pause | Needed several tries and fired by accident, so it was dropped. Reliability first, breadth later. |
| BMW Gesture Control 2015 to 2025 ([BMW Blog](https://www.bmwblog.com/2025/11/27/why-bmw-gesture-control-failed/)) (read) | Finger circle for volume, point, swipe | The knob was faster and "never guesses"; the sensing zone was hard to hit. A gesture must beat reaching for the keyboard in its moment, or nobody uses it. |
| Huawei laptop Air Gestures ([support page](https://consumer.huawei.com/en/support/content/en-us15863813)) (read) | Palm swipe up / down, left / right; palm push to pause; 10 to 60 cm from a laptop camera | The closest shipped match to Lens: palm swipes at arm's length work on a plain webcam. |
| Samsung TVs ([support page](https://www.samsung.com/in/support/tv-audio-video/how-to-use-universal-gestures-on-your-samsung-smart-tv/)) (read) | Camera swipes in 2013; moved to a watch in 2025 | Across a room a camera is weak for fine moves: big swipes and held poses only. |
| Apple video reactions ([Six Colors](https://sixcolors.com/post/2023/10/inadvertent-balloon-drops-or-the-default-conundrum/)) (read) | Thumbs up set off fireworks on calls, on by default | Never on by default, and never during a call. |

### What the research says to design around

- **Tired arms ("gorilla arm").** Mid-air input tires the shoulder fast ([Consumed Endurance, CHI 2014](https://hci.cs.umanitoba.ca/publications/details/consumed-endurance-a-metric-to-quantify-arm-fatigue-of-mid-air-interactions)) (read). Design for an elbow on the desk, the hand at chest height, and bursts of a few seconds. No gesture asks for a held arm longer than about 1 second, and nothing needs a hand cursor.
- **The Midas touch.** If every movement counts, everything fires by accident. The fix is a clutch: a deliberate pose to engage and a timeout to let go. Lens has this (open palm, 4 s), and keeps it.
- **A few gestures with strong metaphors.** People mostly forget which gesture does what, not the shape ([Nacenta et al.](https://research-repository.st-andrews.ac.uk/bitstream/10023/3486/5/NacentaKamberQiangKristensson_GestureMemorability.pdf)) (read). Eight core gestures at most, each one a physical metaphor, and remapping for people who want their own.
- **Show the options when the person hesitates.** OctoPocus-style hints, shown only after a pause, cut errors from 43 % to 27 % against a help menu ([UIST 2008](https://www.lri.fr/~mbl/FundHCI/papers/Octopocus-UIST2008.pdf)) (read). People who know the moves never see them.
- **Direction is personal.** Some people push content, some point at where they want to go ([Symmetry 2021](https://mdpi.com/2073-8994/13/10/1926)) (read). Default: content follows the hand, like a trackpad. One switch flips it.
- **The camera light isn't enough.** Only 16 % of people noticed a webcam LED unprompted; 66 % noticed an on-screen camera glyph ([Portnoff et al.](https://people.csail.mit.edu/dtl/pdf/portnoff-webcam.pdf)) (read). The Top Bar camera chip stays, always, whenever the camera is open.
- **Fairness and light.** MediaPipe's gesture model card reports F1 of 94.3 to 97.8 % across skin-tone groups but is untested in low light and motion blur ([model card](https://storage.googleapis.com/mediapipe-assets/gesture_recognizer/model_card_hand_gesture_classification_with_faireness_2022.pdf)) (read). Practice gets a "too dark" hint, and wave 2 tests in a dim room.
- **Never the only way, never one hand.** Every gesture has a key, a click or a voice way to do the same thing, and works with either hand.

### Open-source repos

READMEs and, where noted, source were read on 2026-12-04. Last-commit dates and issue threads could not be checked. Lens borrows ideas only; no code is copied in wave 1.

| Repo | Licence | What Lens takes from it |
|---|---|---|
| [ai-forever/dynamic_gestures](https://github.com/ai-forever/dynamic_gestures) | "variant of Apache-2.0" (read the file before any code use) | A moving gesture counts only if it starts in one pose, ends in another, travels far enough in hand-sizes and keeps its direction; the buffer is cleared after any match or miss. Stricter than speed alone. |
| [hukenovs/hagrid](https://github.com/hukenovs/hagrid) | Dataset CC BY-SA 4.0 variant | An explicit "no gesture" class of natural hand poses. Lens uses the idea as near-miss tests (drinking, scratching, talking). ShareAlike: don't train a shipped model on it without reading the licence. |
| [Kazuhito00/hand-gesture-recognition-using-mediapipe](https://github.com/Kazuhito00/hand-gesture-recognition-using-mediapipe), [kinivi's English fork](https://github.com/kinivi/hand-gesture-recognition-mediapipe) | Apache-2.0 | A small learned classifier over the fingertip's recent trail (circles, moving, still). Kept for wave 4's "record your own gesture". |
| [andypotato/fingerpose](https://github.com/andypotato/fingerpose) | MIT | Poses as per-finger curl and direction with weights and a score threshold, instead of yes/no rules. The model for custom gestures in wave 4. |
| [Handsfree.js](https://github.com/midiblocks/handsfree) ([pinchers](https://handsfreejs.netlify.app/ref/plugin/pinchers)) | Apache-2.0 | A pinch has three states (start, held, released), survives a few dropped frames, and remembers where it started so the travel can drive a value. This is wave 1's pinch-and-slide. |
| [xenon-19/Gesture-Controlled-Virtual-Mouse](https://github.com/xenon-19/Gesture-Controlled-Virtual-Mouse) | **GPL-3.0: ideas only** | An open palm cancels whatever is in progress; pinch travel sets volume. |
| [gazecontrol](https://pypi.org/project/gazecontrol/0.8.0/) | MIT | The closest to a desktop shell: one state machine for the hand, One Euro filtering, pinch-hold drags a window. Reference for wave 4's window grab. |
| [petehsu/LyraPointer](https://github.com/petehsu/LyraPointer), [adiarora7/openpalm](https://github.com/adiarora7/openpalm) | MIT / not stated | Open palm as the clutch and fist as rest (what Lens already does); desktop switching by gesture; a dead zone while pinching. |
| [cacoos/trackhands](https://github.com/cacoos/trackhands) | MIT | The only Tauri 2 + React + MediaPipe app found: a person-facing choice of detection rate and camera resolution. |
| [victordibia/handtrack.js](https://github.com/victordibia/handtrack.js) | MIT | Benchmark only: weaker than MediaPipe. |

Looked at and set aside: Google's Project GameFace (face only, archived 2025-09) and Ultraleap TouchFree (archived 2023).

Techniques adopted, by wave:

- **Hand-size units** for every distance (wave 1; Lens already does this for poses, now for swipes and slides too).
- **Pose-bracketed swipes and a cleared buffer** after any match (wave 1: a swipe's return stroke can't fire the opposite swipe).
- **Three-state pinch with dropout tolerance** (wave 1).
- **The [One Euro filter](https://gery.casiez.net/1euro/)** (BSD) on the palm position while sliding, tuned on a real webcam (wave 2).
- **Hard-negative tests** from real recorded hand tracks (wave 2).
- **Dwell for anything risky, pinch for continuous control.** A 12-person study ([MacKenzie, ISS 2022](https://www.yorku.ca/mack/iss2022.html)) found dwell had no errors but was slowest, and pinch was the most frustrating way to select. Lens uses holds for point and fist, and pinch for play and volume.

### The hand model

- Lens ships `@mediapipe/tasks-vision` 1.2.3 (Apache-2.0). 1.3.0 came out on 2026-12-03; move to it in wave 2 after a real-webcam check, not before.
- MediaPipe's **Gesture Recognizer** knows eight still poses (open palm, fist, pointing up, thumbs up / down, victory, "I love you") and no pinch or swipe; Google publishes no accuracy numbers for them. Decision: keep the Hand Landmarker and Lens's own rules. In wave 2, try the recognizer as a second opinion on palm, fist and point (both must agree) if false triggers show up.

### Risks found for wave 2 (the real-PC wave)

- **Hidden windows are throttled.** WebView2 slows timers in a window that isn't visible, and the gestures window is hidden. The 5 and 15 fps loop may run slower than planned on a real PC. Fixes to try: run the loop in a worker, or keep the window visible but off screen. This is the first thing to measure.
- **No software WebGL in new Chromium** (SwiftShader was removed in 141). The GPU path can fail on some PCs; the CPU fallback Lens already has must be proven.
- **The camera permission** is granted in Rust for that one window only (built), since a hidden window can't show a prompt. Unproven on a real PC.

## The gestures

Everything waits for the wake. Either hand. Eight core gestures; the rest is opt-in.

| # | Gesture | Does | Why it's natural | Ships |
|---|---|---|---|---|
| 1 | **Open palm to the camera, held 0.6 s** | Wakes Lens. The Top Bar chip opens up and shows what your hand can do. | Raise your hand to be noticed. | Built; palm-facing check in wave 1 |
| 2 | **Swipe up** | Overview: every window lifts up. Campton's "bring up a window". | Lift the windows. | Built |
| 3 | **Swipe left / right** | Next / previous desktop. Content follows the hand; one switch flips it. | Push the desk aside. | Built; flip switch in wave 1 |
| 4 | **Swipe down** | Show the desktop. | Push it all down. | Built |
| 5 | **Pinch, quick** | Play / pause. | Tap the air. | Built |
| 6 | **Pinch, hold and slide up / down** | Volume, live, with the level shown as you slide. Let go to keep it. | Grab the slider. | **Wave 1** |
| 7 | **Point up, held 1 s** | Ask Lens by voice. | "I have a question." | Built; hand-off polish in wave 3 |
| 8 | **Fist, held 1 s** | Stop watching: camera off for 10 minutes. | Close the hand, close the eye. | Built |

Opt-in, later waves:

| Gesture | Does | Notes |
|---|---|---|
| Pinch, hold and slide left / right | Previous / next track, or scrub | Wave 3. Same grab as volume, the other axis. |
| Thumbs down | Deny or dismiss the card that is showing | Wave 3. Only while a card is on screen. |
| Two fingers up, slide | Scroll the window under the pointer | Wave 3, if it tests clean. |
| Fist grab, drag, open | Move a window or snap it to an edge | Wave 4, opt-in: the most "controlling the PC" move, also the most tiring and the hardest to get right. |
| Your own | Any pose you record, mapped to any low-risk action | Wave 4. |

Decided against, and why:

- **Thumbs up to approve an approval card.** Approval takes a deliberate press (hold to confirm; AGENTS.md, VOICE_AND_STYLE §6 "nothing easy to hit by accident"). A thumbs up is something people do while talking. Thumbs may say no, never yes.
- **A hand cursor that clicks.** Tiring within a minute, and it would let a gesture click anything. Gestures stay a short list of named, low-risk actions: they can't click, type, approve or run commands.
- **Palm push to press.** Depth from one webcam is only relative; it misfires.
- **Two-hand zoom.** Jittery on a plain webcam, and needs both hands free.
- **Wave to sleep.** Looks like a swipe. Lens sleeps by itself after 4 s; the fist stops the camera.
- **On during calls.** A thumbs-up meant for a person must never reach Lens. The camera is released whenever another app wants it (wave 2).

Every gesture can be switched off or pointed at another action from this list (the "low-risk list", checked in Rust, so a config file can't smuggle in anything else): Overview, show the desktop, next / previous desktop, play / pause, next / previous track, mute, Search, the launcher, snip, ask Lens by voice, nothing.

## Gaps filled

What the ask didn't say and the feature needs.

- **Knowing what you can do.** The awake chip in the Top Bar spells out the moves ("Up: Overview · Left, right: desktops · Pinch: play"), only after a short pause, so people who know them see a quiet chip. Settings can turn hints off. Wave 2 adds the hand panel under the chip (your hand as lines, the four directions, the level while you slide).
- **Feedback for every gesture.** The chip names what happened ("Next desktop") and, while you slide, shows the level. A gesture that wasn't recognised does nothing and says nothing.
- **States.** Off · on but camera closed (waiting for music, a game, or its moment) · camera open, asleep · awake · sliding · paused for 10 minutes · no camera · camera busy · model missing. Each has one plain line in Settings and the chip.
- **When the camera may be on.** While media plays (default), only in games and Practice, always. Wave 2 adds "while I hold a key". Never while locked.
- **Calm-down (wave 2).** The camera closes for: another app using the camera (a call always wins), fullscreen games, battery saver, Remote Desktop, sleep. It comes back by itself. Same rule as the presence ladder (CAMPTON_PHILOSOPHY §7.3).
- **Settings.** One home: Settings › Hands-free › Camera gestures (Lens Mobile until 2026-12-08). Switch, when, sensitivity, swipe direction, hints, a row per gesture (action or off), Practice. Search finds it by "gesture", "webcam", "hand", "wave".
- **How it's found.** Off by default and never pushed. A row in setup's Extras (wave 3), the Guide lesson "Phone and gestures", Lens Says in the Arcade as the playful tutorial, and Lens can point people to the setting when asked. Lens can never switch it on (blocked in the control catalogue).
- **Undo.** Every action is one a key already does and is undone the same way (swipe back, pinch again). Volume shows the level and can be slid back. Nothing a gesture does is one-way.
- **Many displays.** Actions apply to the display the pointer is on (DESIGN.md P3); the chip lights on every Top Bar.
- **Reduced motion.** The chip changes text without the grow; the wave 2 panel fades.
- **Accessibility.** Either hand; sensitivity 1 to 5; wave 3 adds longer holds and steadier filtering for tremor. Never the only way to do anything.
- **Light and distance.** Practice says when the room is too dark or the hand too far. Across the room, swipes and held poses still work; pinch needs about arm's length to 1.5 m.
- **Privacy.** 320 × 240 frames, read in memory, dropped. No frame, hand position or gesture history is written to disk or sent anywhere; the gestures window has no network code and a test fails if any appears. Windows' camera light and Lens's chip are both on whenever the camera is.
- **AI tiers.** Gestures are the "free with no AI" tier: a bundled hand model and rules, no account, no tokens. "Ask Lens by voice" hands to whatever tier voice and Lens Magic are set to, and says which answered, as everywhere.
- **Lens Mobile.** The phone can't see the PC's camera and doesn't need to. Later: the phone's Remote tab shows whether gestures are on.
- **Plugins (wave 4).** A Lens plugin, ThumbDesk first, can add its own low-risk actions to the list a gesture can point at, once the plugin contract from the plugins thread exists. A plugin never gets hand positions or the camera.

## Design

Checked against DESIGN.md, VOICE_AND_STYLE §6 and CAMPTON_PHILOSOPHY §4.

- **Name:** Camera gestures. It says a camera is involved, which is the honest thing to know first.
- **Settings section:** type and space, no card per gesture. Each gesture is a plain row: a line-drawn hand glyph, the gesture's name in full white, what it does in one line at full strength, and its action picker on the right. No faded text anywhere in the section (Campton, 2026-12-04). Sensitivity is a `PillFillBar`, not a thin native slider (DESIGN.md §4).
- **The chip:** monochrome, the camera glyph, sentence-case words, tabular numbers for the level. The red camera dot is the one semantic colour (the camera is on). No glow, no pulse.
- **The hand panel (wave 2):** grows from the chip on the open spring, one shape with the Top Bar, wearing its finish. Inside: your hand as white lines (never the video), the four directions with their words, and a `PillFillBar` while you slide. The Lens orb billows once on wake: the one colour moment, used as "Lens is here".
- **Motion:** open and close tokens only; transform and opacity; nothing loops while idle.
- **Words:** lead with what the hand does. No "AI" in any of it. Lens is called Lens.

Before and after images for each wave are in `/mnt/project-files/gestures/`.

## Waves

- [ ] **Wave 1: feel and settings** (this PR). Cloud-testable, no new window.
  - Classifier: palm must face the camera to wake; pinch-and-hold becomes a grab with live vertical travel; a swipe's return stroke never fires the opposite swipe; swipe distance in hand-sizes.
  - Rust: `gestures.map` (gesture to action, checked against the low-risk list), `gestures.flip`, `gestures.hints`; new actions (next / previous track, mute, Search, launcher, snip); `gestures_adjust` for live volume.
  - UI: settings section rebuilt (rows, pickers, `PillFillBar`, full-strength text); the Top Bar chip shows hints after a pause and the level while sliding.
  - Tests: classifier unit tests with near-misses; `cargo test gestures::`; parity screenshots dark and light.
  - Done when: tests pass, voice check passes, before/after posted.
- [ ] **Wave 2: prove it on a real PC** (needs Campton's PC and webcam).
  - Real webcam through WebView2; CPU under 5 % at 15 fps; a 30-minute normal-use session with zero false actions; a dim-room pass.
  - Calm-down: release the camera to other apps, fullscreen, battery saver, Remote Desktop.
  - The hand panel under the chip; "while I hold a key" mode.
  - Recorded landmark fixtures of real swipes and near-misses (drinking, scratching, talking with hands) replace synthetic-only tests. Recorded with Campton's OK, hand points only.
- [ ] **Wave 3: Lens in the loop.**
  - Raise a hand and talk: point hands off to voice with no key, and the answer comes back by voice.
  - Thumbs down denies or dismisses the showing card. Sideways grab for tracks. Two-finger scroll if it tests clean.
  - Setup Extras row, Guide lesson refresh, Lens Says teaches the new moves, site section.
- [ ] **Wave 4: yours.**
  - Record your own gesture. Window grab and snap (opt-in). Plugin actions (ThumbDesk first). Consider a native pipeline only if CPU needs it.

## Decisions

- 2026-12-04 **decided:** "telemetry" in the ask means sensing; nothing is reported, ever.
- 2026-12-04 **decided:** stays off by default, and an AI can never switch it on.
- 2026-12-04 **decided:** thumbs up never approves an approval card. Thumbs down may deny.
- 2026-12-04 **decided:** no clicking hand cursor; gestures run named low-risk actions only.
- 2026-12-04 **decided:** one home in Settings › Lens Mobile; the name stays Camera gestures.
- 2026-12-04 **decided:** keep MediaPipe Hand Landmarker plus Lens's own rules (see Research).
- 2026-12-08 **decided:** only a hand that looks like the person at the PC counts: walking past
  (one way for over a second, or growing or shrinking) never does, and once the setup's "where you
  sit" page has run, the hand must be about its calibrated size and in its zone. Otherwise nothing
  fires, Lens doesn't wake, and an awake Lens sleeps within a second. Asked for by Campton after
  gestures fired as they walked away.
- 2026-12-08 **decided:** "Always looking" (`gestures.alwaysLooking`), off by default: no
  open-palm wake; a hand that counts is awake at once. The engagement checks still apply, a hand
  just raised into view isn't a swipe up, and a fist still pauses.
- 2026-12-08 **decided:** checks go to every frame as soon as any hand is in view (not only once
  awake), and back to 5 a second 2 s after it leaves, so a pinch made straight away still counts.
- 2026-12-08 **decided:** pinch, hold and slide really changes the volume in the setup and
  Practice; a still pinch held up to 1.5 s is a pinch; swipes need about a hand-width (from the
  test trace on a real desk: a C920 at 15–30 frames a second, the hand about 0.15 of the picture).
- **open (Campton):** default for "when the camera may be on". Today: while media plays. Always is more magical and more exposed. Recommended: keep "while media plays" until wave 2's false-trigger session is clean, then offer Always in setup.
- 2026-12-08 **decided (Campton, on the decision card):** camera gestures and voice share a new Settings page, **Hands-free** (Lens group, after Lens Mobile). Lens Mobile keeps the phone remote and the Arcade; Voice leaves Lens Magic, which keeps a one-line pointer. Old links (`mobile#gestures`, `ai#voice`) land on the new page (`MOVED_SECTIONS` in `src/settings/registry.ts`).
  - **Layout note:** it's a move, not a redesign. The page has a hero with two tiles (the Camera gestures switch, and Voice, which scrolls to its section), then the Camera gestures section exactly as it was on Lens Mobile, then the Voice card exactly as it was on Lens Magic. Lens Mobile's hero keeps a Camera gestures tile that opens Hands-free, so nobody looking in the old place is lost. The Top Bar camera chip opens Hands-free › Camera gestures; the phone chip still opens Lens Mobile.
- **open:** recording real hand tracks on Campton's PC for test fixtures (points only, no video). Needs a yes before wave 2.

## Proof

| Checked | How | Result |
|---|---|---|
| Classifier rules | `bun test src/__tests__/gestures.test.ts` | 37 pass on Windows (2026-12-08; 19 on 2026-12-04) |
| Wake, quick pinch, pinch-and-slide volume | test trace, live on Campton's PC (C920) | work (2026-12-08); swipes, point, fist: retest pending |
| Mapping and the low-risk list, volume steps | `cargo test gestures::` | 7 pass on Linux (2026-12-04) |
| Settings and chip looks | parity screenshots, dark and light | taken, in `/mnt/project-files/gestures/` |
| Real webcam, WebView2 camera permission, CPU, false triggers | **not checked on a real PC yet** (wave 2) | |

## Where it stands (handoff)

Updated 2026-12-08, later: tuned live with Campton from the test trace. Wake, quick pinch and
pinch-and-slide volume worked on the real PC (volume read back from Windows each step). Swipes,
point and fist still need a live run after the engagement gate, calibration and Always looking.

Updated 2026-12-08: fix-up and setup (branch `claude/camera-gestures-setup`).

- **Fixed:** the hidden window's checks no longer depend on page timers (frames are read as they
  arrive, and Rust pushes the plan); the camera can't be opened twice or left on after a stop; a
  missing model isn't retried every 2 s; a busy camera is retried after 30 s; the camera closes
  while the PC is locked; Practice stops when Settings is hidden (it used to keep the camera on
  behind a suspended Settings page); Practice's slide text was backwards; Practice follows the
  sensitivity; the page waits for Lens's camera permission answer before asking.
- **Built:** the camera gestures setup and tutorial (docs/GESTURES.md "Setting up"), and the same
  setup for voice. `gestures.setupDone` is new.
- **Still not checked on a real PC:** everything in wave 2 below. First: does
  `MediaStreamTrackProcessor` deliver frames in the hidden window on WebView2, and what rate does
  the setup's camera page report?


Updated 2026-12-04, end of wave 1.

- **Branch:** `claude/project-thread-pmgj8o`. Wave 1 is one PR, linked from the owner thread.
- **Done in wave 1:**
  - `src/gestures/classify.ts`: palm must face the camera to wake; a held pinch is a grab (`grab`, `drag.dy` in hand-sizes, `release`, survives 250 ms of dropped frames); the return stroke after a swipe is ignored for 1.1 s; a swipe must start and end with an open hand; swipe distance scales with hand size.
  - `src/gestures/GesturesSurface.tsx`: sends volume steps while a grab slides (a tenth of a hand-size is 2 %), and asks the chip for hints 0.6 s after waking.
  - `src/gestures/catalog.ts`: gesture rows, the action list and the chip's hint line, one source for the front end.
  - `src-tauri/src/gestures.rs`, `commands/mobile.rs`: `gestures.map`, `flip`, `hints`; the low-risk list; `gestures_adjust`; new actions.
  - Settings › Lens Mobile › Camera gestures rebuilt; the Top Bar chip shows hints, the level and what just happened.
- **Checked:** `bun test src/__tests__/gestures.test.ts` 19 pass; `cargo test gestures::` 7 pass (Linux); `control::` 43 pass; typecheck clean; `lint:voice` clean; the `lens-voice` agent's 4 fixes applied; parity screenshots dark and light in `/mnt/project-files/gestures/`.
- **Not checked:** anything on a real PC. No real webcam, no real volume or mute call (Linux stubs), no WebView2 camera permission, no CPU number, no false-trigger session. The swipe and slide distances are tuned on synthetic hands only.
- **Next (wave 2), in order:** 1. On Campton's PC, turn gestures on and open Practice: does the camera open, and how many checks a second does the hidden window really get (throttling)? 2. CPU at 15 fps. 3. Thirty minutes of normal use with "Always": count false actions. 4. Tune `REF_SIZE`, `STEP_PER_HAND`, `GRAB_MS`. 5. Calm-down rules and the hand panel.
- **Waiting on Campton:** the three open decisions above.

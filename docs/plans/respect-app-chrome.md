# Respect the app's own chrome

Lens's window buttons should add polish, not fight an app that already looks after itself. This page covers what is built and proposes what could come next in the same spirit.

| | |
|---|---|
| Status | Item 1 built (PR 40). Items 2 to 6 are **proposals** and not built. |
| Asked by | Campton, 4 December 2026: "If you notice a program has its own set of unique traffic icons, do not overlay them, and then suggest adjacent features like that." |
| Related | [WINDOW_STYLING.md](../WINDOW_STYLING.md), `src-tauri/src/caption_track.rs`, `src-tauri/src/win_caption_engine.rs` |

## 1. Apps with their own traffic lights (built)

Some apps draw their own red, yellow and green buttons, such as Electron apps with a Mac-style title bar or Lens-styled tools. Lens stacked a second set over them.

- **Detection:** `caption_track::shows_own_lights` looks at the window's top-right area (260 x 96 px at 100%). It needs a red, a yellow and a green dot in one row, in any order, each at least about 8 px across and 10 to 48 px apart. Tests also check that a plain bar, Windows' red Close hover, two dots, scattered icons and big colour blocks don't count.
- **When it looks:**
  - When the window is first measured, before Lens's buttons show.
  - Again after the window changes size.
  - On every follow read for 6 s after the window appears or changes focus, because apps paint late.
  - Only when that whole area is the window itself, so another window's Lens buttons can't be mistaken for the app's.
- **What it does:** Lens's buttons step aside for that window and stay away until it changes size, which triggers a fresh measurement. The trace logs `own lights key=…`.

## 2. Proposals

Each idea follows the same rule: when the app already handles something well, Lens leaves it alone and explains why. Each is small and can be turned off.

1. **An "Apps that keep their own buttons" list in Settings › Window styling.** It shows which open apps Lens is leaving alone and why (own traffic lights, full screen, drawn over by the app), with a toggle per app to force Lens's buttons on or off. It would be built from `OWN_LIGHTS`, plus a per-exe override in config (`windowControls.apps`).
2. **Fullscreen media and games.** Lens already hides when a window covers the monitor. It could also step aside for borderless "windowed fullscreen" players, such as a video in a browser tab that fills the window, or a game in a window, by detecting a full-window video surface or a DirectX swap chain. This keeps buttons off the picture.
3. **Themed title bars.** When an app paints a gradient or image in its title bar (Firefox themes, Spotify), Lens currently shows Windows' buttons because the bar isn't plain. Another option is "soft" buttons, painted with partial transparency so they sit naturally on any background. This only applies where the app allows it, and it would follow the same parity checks.
4. **Apps with a button bar in the title area.** Some apps (VS Code's layout controls, Teams, Office's ribbon search) put their own controls right beside the window buttons. Lens could measure the free space (`probe_caption_buttons` already asks the window) and shrink or shift its dots so they never crowd the app's own controls.
5. **Remember per app, not just per window.** Remember an app's "own lights" decision by executable, so a new window of the same app is left alone from its first frame instead of after the first look.
6. **A "Lens left this alone" hint.** The first time Lens steps aside for an app, show one quiet line in the Lens orb ("VS Code keeps its own buttons"), with a link to item 1. People then know it's on purpose, not broken.

## 3. Open questions for Campton

- Should item 1 sit in Settings by default, or only appear when Lens has actually left an app alone?
- For item 3, are soft see-through buttons on image title bars wanted, or should those apps keep Windows' own?

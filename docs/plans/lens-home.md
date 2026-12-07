# Lens Home: the full-screen Dashboard

People see it as **the Dashboard**: that name stays in every string they read. "Lens Home" is
only the code and plan name for the shared component.

Status: wave 2 of the Lens orb ([lens-menu.md](lens-menu.md) is wave 1). Built 2026-12-05, not yet
checked on a real PC.

## 1. The ask

Campton, 2026-12-05:

- A click on the top-left orb opens an **entirely full-screen, frosted-glass, Obsidian** Dashboard,
  with a few default widgets and a more expanded view of everything.
- It should feel like the full-screen Lens Browser.
- A right-click keeps the short list of quick commands, such as Shut down. Wave 1 already has them.
- The work needs a UX design wave and a polish wave.
- Look at merging the browser, the App Store and the Dashboard into one.

## 2. Decision: one shared Home, two windows

Campton picked this on 2026-12-05 from three options:

| Option | What it means | Verdict |
|---|---|---|
| **A. One shared Home, two windows** | The orb opens a full-screen Home with widgets, apps and the store. The browser's new tab shows the same Home. Web pages stay in Lens Browser. | **Chosen.** The orb opens instantly and stays light. The Home is built once and shows in both places with one look. |
| B. Everything inside Lens Browser | The orb opens Lens Browser full screen on a Home tab. | Every orb press would pay for the browser's startup and its WebView2 tabs, and a page that crashes would take the Dashboard down with it. |
| C. Keep them separate | Three places, each with its own look. | This is what Campton asked us to move away from. |

What follows from it:

- `LensHome` (`src/dashboard/LensHome.tsx`) is the one Home component. It never calls Lens itself.
  The host passes in the data and the actions, so Lens Browser can embed it as is.
- The Lens Store lives inside the Home as a section, using the same embedded `LensApps` that Lens
  Browser shows. In the Home, Add apps and Add widgets open the store right there. The Lens menu's
  "Lens Store…" row still opens it in Lens Browser.
- **Next step for the browser thread:** show `<LensHome>` on the new-tab page, using the browser's
  own actions. Leave out `onClose`, and set `section` from the browser's left pane. That work only
  touches `src/browser/**`.

## 3. UX design

- **Window.** It covers the whole monitor under the pointer, including the Top Bar and the Dock
  (Rust `screen_rect`). It is built on first open, never at start-up.
- **Glass.** Windows acrylic (`set_effects(Effect::Acrylic)`) sits under a dark Obsidian tint at
  62%. If Windows refuses (older builds, or transparency effects turned off), the page paints solid
  Obsidian (`data-glass="off"`). The page asks `dashboard_glass` when it loads and listens for
  `lens://dashboard-glass`.
- **Always Obsidian,** whatever the theme: white full-strength text, the rounded Lens font, raised
  keys and recessed pills (DESIGN.md §4.2).
- **Rail (248 px),** shaped like Lens Browser's sidebar:
  - At the top: the orb and the word Lens, then the Ask Lens pill.
  - Sections: Home, Apps, Widgets and Lens Store. The picked section is a raised key, and Up/Down
    moves between them.
  - Under Lens Store: the store's own sections (eight since the Submit section, 2026-12-07).
  - At the foot: Lens Browser and Settings.
  - Below 900 px wide, the rail shrinks to icons only.
- **Home:**
  - The time (96 px), the date, and the context strip ("Good evening · 2 unread").
  - Widgets: the desktop widgets' own components on the desktop's 152 px cells, five cells wide.
    Today is large; Music and Notes are medium; Batteries and Clock are small. Together they fill
    two rows exactly. Widgets added from the store follow them.
  - Apps: the first 12, with All apps and Add apps.
  - When `magicWaves.dashboard` is on, the Magic lanes sit at the bottom under "Today on this PC",
    with the layout picker kept.
- **Apps:** every app, with bigger icons and Find an app (every word must match). When nothing
  matches, a link points to the store.
- **Widgets:** the built-in widgets, Put widgets on the desktop, and the widgets from the store.
- **Lens Store:** the embedded store inside its own error boundary.
- **Closing:** the × at the top right, Esc, a second press of the orb, or another window taking the
  focus. Opening an app, the browser or Settings closes it.
- **Motion:** the page rises in on each open. A section change slides from the side where the
  section sits in the rail. Both use the motion tokens and stop when reduced motion is on.

## 4. Polish wave (from the screenshots)

- The widgets reflowed into a five-by-two block, so the old half-empty second row is gone.
- The cards are darker (`--lnh-card`), so white text reads on any wallpaper.
- The store fills the page with room for the ×, instead of sitting inside a framed card.
- App columns have a fixed width on the Apps page, so icons no longer drift apart on wide screens.
- The page no longer remounts on each open. Widgets keep their state, and the warm open stays
  within its 150 ms budget.

## 5. Tests

- `src/__tests__/lensHome.test.ts`: sections, the widget cells, search, the clock, the glass and
  full-screen wiring, the store inside the Home, and that `LensHome` stays free of Lens calls.
- E2E `magic-dashboard` now also checks that the window is full screen and logs the glass state.
- Screenshots: `tools/parity/lensmenu/shoot.mjs` has the scenes home, home-glass, apps, widgets,
  store and home-small.

## 6. Hand-off

- **Done:** the window, glass, rail, all four sections, tests and docs.
- **Not done:**
  - Check it on a real PC, especially acrylic on Windows 10 compared with 11, and multiple monitors.
  - Show the Home on the browser's new tab (browser thread, see §2).
  - Let people pick and arrange the Home widgets. Today they are a fixed set of five plus whatever
    they add from the store.

## Panel by default, flyout from the orb (2026-12-05)

Campton found the full-screen Home too much, and it flashed open and shut. Now:

- **Panel (default).** Home flies out of the orb as a large rounded panel under the Top Bar, at the
  top left, at most 1180 × 800 (logical px), clear of the Dock (`dashboard::panel_rect`). The Dock and
  the rest of the screen stay in view.
- **Full screen** is a switch: Settings › Dock & Bar › Top Bar › Full-screen Home
  (`topBar.homeFullScreen`).
- **Flyout.** The window is placed at its final size, clipped to a sliver at the orb, then its clip
  region opens out over ~180 ms (ease-out); Windows then rounds its corners (8 px). The page settles
  in under it (`data-flying`). Windows' "Animation effects" off skips it.
- **Closing on focus loss** now ignores Lens's own surfaces taking the foreground (Top Bar, Docks,
  pop-outs); the page's blur asks Rust (`dashboard_blurred`) instead of closing by itself. The
  flashing on CAMPTOP was another app's console windows (TribeCode's git calls) stealing the focus.

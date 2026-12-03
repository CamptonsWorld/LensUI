# Website demos polish (Campton's 3 December notes)

A study and build plan for the Lens website demo pass Campton asked for in their 12/3 notes. Kept current as
each part lands; the handoff for the next session is [docs/handoff/site-demos-polish.md](../handoff/site-demos-polish.md).

| | |
|---|---|
| Status | **In progress.** Part 1 (light switch + popout) built. Parts 2-6 being built in parallel. |
| Owner | Campton decides; agents keep this page current |
| Written | 3 December 2026, on `main` at `05bde66` |
| Branch | `claude/project-thread-l9r7r5` |
| Related | [DESIGN.md](../../DESIGN.md) §8 (ship check), §9.6 (frugal CI); [VOICE_AND_STYLE.md](../VOICE_AND_STYLE.md) §2, §3, §6, §10; memory notes `lens-site-exhibits`, `lens-site-browser-tour`, `lens-site-mobile-phone`, `lens-themes-gallery` |

## What Campton asked for (from the notes, in their words where it matters)

1. "When going light mode on the site change the dock preview demo too, it's inconsistent."
2. "Remove this popout from site": the header's appearance popover (Mode / Accent / Motion / Theme lab).
3. Browser demo bookmark tiles: "change these to their original icons, display Gmail, the Docs icon etc., and whatever
   you deem the hottest at the top", with brand image and colour instead of small minimal glyphs.
4. "Add the tabs and customization to the browser demo, maybe make it how it is during the browser setup process",
   visually paired; some icons are "too thin and pencil-like" and "the spacing is kind of whack".
5. "Show me the magic" for the browser is lacklustre: pick a feature or feature set that makes more sense, slower,
   that "highlights the area and tells you what it does".
6. Lens Mobile phones: spacing squashes text in places; add a screen where you see what's on your computer, not just
   controls. Make phone control feel like "the number one coolest thing".
7. "Looks people build": interactive when switching desktops, not still images; visually parity matched by overlaying
   the reference look on the attempt and closing the gap, without spending many tokens; each look with its own icon
   set, folders, windows and backgrounds.
8. "Lens does it" demo: way too fast and nonsensical, everything looks smashed, highlight bubbles miss their targets.
   A robust fix, dressed up and simpler.

## Plan by part

### Part 1: light switch and the popout (done)
- `docs/site/js/home.js`: the Dock flow listens for `site-theme` and swaps its base pack (Obsidian / Alabaster
  Daylight), keeping the visitor's type, finish and accent picks.
- `docs/site/js/site.js`: the appearance popover is gone; the header keeps only the Light/Dark switch. Saved accent
  choices still apply, so nobody's site changes colour under them.

### Part 2: Lens Browser demo (bookmarks, tabs, customise, icons, spacing)
- Tiles in the Lens home sidebar show real brand marks in colour (Gmail, Google Docs, YouTube, GitHub, Spotify,
  Notion, Figma, Slack…), most-used first. The app's own tiles use real site favicons; the site fixture matches.
- A tab strip / tabs list and the Customise sheet are reachable in the demo, the same steps as the browser's first-run
  setup (look, sidebar, Lens home), so the demo is a real taste of setup.
- Icon strokes at least 1.75 at 16 px; sidebar spacing on the 4 px grid; measured against the app.

### Part 3: a guided browser walkthrough replaces "Show me the magic"
- A slow tour (about 6 s a stop, pausable, step dots) that rings one real area at a time and says what it does:
  sidebar and spaces, tabs and folders, Lens home tiles, the Lens chat in the middle, the "Needs your OK" card.
- The ring is placed from the element's real rect inside the frame, so it always lands on its target.

### Part 4: Lens Mobile
- Fix squashed rows (control labels, chips, caption under the phone).
- New "Screen" view: a live mirror of the pretend PC (the demo desk), tap to click, pinch to zoom. It leads the tour.
- Built (2026-12-03): the phone now sits beside a monitor showing a small live Lens desktop (`docs/site/js/mobilepc.js`,
  plain DOM, 1280 x 800 scaled). Every message the real phone page sends reaches it through the pretend PC
  (`tools/site/mobile-demo.js` fires a `lensdemo` event and exposes `__lensDemoPC.handle`): glide moves the pointer,
  taps click windows, dock icons and Spotify's buttons, two fingers scroll, typing lands in Notes or the address bar,
  media and volume update Spotify, Lens buttons open Overview, Search, Lens Command, Lock and Snip, and Arcade games
  run on the monitor with the phone's stick. The tour leads with it (fingertips drawn on the phone's trackpad).
- Squashed text: the phone page now lays out at a real phone's 375 px and is scaled to fit, so rows no longer
  truncate or wrap; caption is one balanced line under the stage; feature cards are a wrapped row below.
- Honesty: Lens Mobile has no screen view (nothing in `src-tauri/src/mobile`, `docs/MOBILE.md` or the plans), so the
  phone does not show the screen and the copy never says it does. The screen is the monitor across the room.
- Proposal, not built: a "Screen" tab in the app that streams a small, sealed JPEG of the desktop to the phone (tap
  to click where you tap). It needs screen capture in Rust, frame pacing and a bandwidth cap; not a small change.

### Part 5: Looks people build, live
- Each look becomes a small working desktop: own wallpaper, icon set, folders, a window or two that open, move and
  close, a dock or panel. Switching looks cross-fades live.
- Visual parity: render the current still (`themescenes.js`) and the live version at 1280x800, overlay at 50 % and
  diff; fix the biggest gaps first. Budget: one overlay round per look, more only for the four featured ones.

### Part 6: "Lens does it"
- Slower (about 2.5x the old pace), fewer steps (4), a roomier desk, captions that wait for the step to finish.
- Highlight rings are drawn from the target's measured rect after it has laid out, and follow it if it moves.

## Checks
- Site check: `PARITY_PLAYWRIGHT=/opt/node22/lib/node_modules/playwright/index.mjs node tools/site/check.mjs`.
- Before/after screenshots in dark and light for every part, in the PR.
- `bun run lint:voice` and the `lens-voice` agent on the diff.
- CI: site-only change, so only the cheap checks run (DESIGN.md §9.6). No `ready` label needed.

## Study log
- 2026-12-03: plan written from Campton's notes PDF; screenshots in the PDF were the header popover (Part 2 of
  the notes) and the sidebar tile grid (Part 3).

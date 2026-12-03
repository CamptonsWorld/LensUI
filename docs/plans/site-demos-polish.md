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

### Part 2: Lens Browser demo (bookmarks, tabs, customise, icons, spacing) (built)
- The 8 tiles are pinned sites in brand colour, most-used first: Gmail, YouTube, Google Docs, Google Calendar,
  GitHub, Spotify, Notion, Figma. Every tab wears its site's icon too (Hacker News, Wikipedia, Airbnb, Reddit,
  Google, YouTube). They reach the frame as data URLs the way the core hands over real favicons: Simple Icons
  marks (CC0, vendored in `tools/site/vendor/simple-icons`) written by `writeFavicons` in `tools/site/lib/icons.mjs`
  to `media/favicons/<host>.svg`, with a backing shape filling cut-outs so they read in dark and light. The
  app's tile component is unchanged apart from a 20 px icon (was 18).
- Clicking around works: a small stand-in core in `tools/parity/browser/entry.tsx` (`__lensMock`, read by
  `mockCore.ts`) opens and closes tabs, folds folders and switches spaces; an open tab shows a quiet page with
  its icon. "Set it up your way" opens the browser's real first-run setup on the tab-style step; the picked tab
  style and theme apply on Done. Settings opens the real Make it yours sheet.
- Sidebar on the 4 px grid (`src/browser/Browser.css`, "The pane on a 4 px grid"): 32 px head, 36 px search and
  tiles, 28 px rows with no gaps, 8 px between blocks, every icon on one 16 px line. Line icons in the sidebar and
  toolbar use stroke 2.4 (2.6 for the small ones).
- Fixed on the way: the "Needs your OK" card floated off the top of the window because the Agent Space's filled
  entry transform became its containing block (`.as:has(> .lb-ok-float) { animation: none }`). Parity scenes now
  keep their local look when a stand-in command answers (`apply` in `BrowserSurface.tsx`).
- Visual goldens for the browser (tools/visual) will need a refresh from CI for the new sidebar spacing.

### Part 3: a guided browser walkthrough replaces "Show me the magic" (built)
- "Take the tour" (`browser()` in `docs/site/js/exhibits.js`): six stops (Spaces, Your sites, Tabs and folders,
  Make it yours with a theme picked live, Lens chat typed in the middle, Needs your OK), 6 to 9 s each, with Back,
  Pause, Next and step dots. Touching the browser ends it.
- The ring (`.bw-ring`) sits in the scaled stage next to the frame and is placed every frame from the union of the
  targets' `getBoundingClientRect()` inside the frame, so it lands on target at any width. Checked at 1440 and
  1024 in dark and light; `tools/site/check.mjs` asserts the ring covers the tiles and the OK card.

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
- Built (2026-12-03): `docs/site/js/themelive.js`, one small engine for all sixteen. Each look's parts are named by
  selectors (windows, title bars, close and minimise, icons, dock items, lists, switches) and stamped `data-tl`;
  the art stays drawn and inert, and a layer of clear, labelled buttons on top drives it. Icons and unmatched dock
  items open a copy of that look's own window (its own folders and chrome; Silk Bloom gets a mica window), title
  bars drag (arrow keys too), close and minimise animate to the dock, the dock brings windows back, lists and
  switches pick. Trying a desktop stops the slideshow. Reduced motion makes it all instant.
- Parity: live at rest matches the still pixel for pixel in all sixteen. The diff also caught the page's own CSS
  leaking into the art (`pre` boxes in light mode, Silk Bloom's taskbar pinned to the top by `.bar`, Meadow Blue's
  task panes by `.tp`, Dune's `.hero` glow): scenes now start from browser defaults, so light and dark match.

### Part 6: "Lens does it"
- Slower (about 2.5x the old pace), fewer steps (4), a roomier desk, captions that wait for the step to finish.
- Highlight rings are drawn from the target's measured rect after it has laid out, and follow it if it moves.
- Built (3 Dec): four steps, about 30 s a loop. 1 You say it (Lens Music playing, the real voice card hears
  "Lens, book Friday dinner for four"). 2 Lens opens the browser (the cursor glides to the Dock icon, the window
  appears only once its page has painted, then the search is typed at a person's pace). 3 It finds a table (the
  Tables page scrolls to the places; the ring rides along on Harbor & Vine). 4 You say yes (ring on Complete
  reservation, then the real approval card, `approval.html?scene=dinner-voice&bare=1`, with Lens parked beside it).
- Rings: `deskRect()` in exhibits.js measures the element inside its same-origin frame through every scale, waits
  until it is still, and `track()` re-sends it each frame while it moves. The presence layer
  (tools/site/live/surfaces/presence.tsx) gained `ms` (eased travel time), `captions` and a `track` message.
- Four roomy plan cards (title and one short line), no side column; caption bar and Pause unchanged; no hover hold.
  check.mjs asserts that each ring sits on its target and follows the scroll.

## Checks
- Site check: `PARITY_PLAYWRIGHT=/opt/node22/lib/node_modules/playwright/index.mjs node tools/site/check.mjs`.
- Before/after screenshots in dark and light for every part, in the PR.
- `bun run lint:voice` and the `lens-voice` agent on the diff.
- CI: site-only change, so only the cheap checks run (DESIGN.md §9.6). No `ready` label needed.

## Study log
- 2026-12-03: plan written from Campton's notes PDF; screenshots in the PDF were the header popover (Part 2 of
  the notes) and the sidebar tile grid (Part 3).

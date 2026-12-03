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

### Part 5: Looks people build, live
- Each look becomes a small working desktop: own wallpaper, icon set, folders, a window or two that open, move and
  close, a dock or panel. Switching looks cross-fades live.
- Visual parity: render the current still (`themescenes.js`) and the live version at 1280x800, overlay at 50 % and
  diff; fix the biggest gaps first. Budget: one overlay round per look, more only for the four featured ones.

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

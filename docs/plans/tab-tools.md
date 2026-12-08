# Tab tools: study plan

Status: building wave 1 (branch `gaps/tab-tools`, not pushed)   ·   Owner thread: Lens Browser missing-features wave, gap pass 2

## The ask

Campton, 2026-12-06: "research the feature set of every single browser out there and distill down the missing features that we don't have already, build them out, polish them, UX, UI wave".

This plan covers six rows of that research (`browser-gaps-2/research.md` on the project share): #4 select several tabs, #5 a fuller tab right-click menu, #7 save these tabs and close them, #9 read aloud that keeps up, #11 per-tab volume and boost, #21 auto-reload a tab.

## What it's for

You have twelve tabs open from a morning of research and want them out of the way without losing them, or you want two of them side by side, or you're listening to an article while you cook. Every other big browser lets you pick several tabs and act on them at once, put a quiet tutorial up to 200 %, or have a page read to you with the sentence lit. Lens did one tab at a time and read aloud with no way to pause, slow down or see where it was.

## Research

What the others ship (sources are the research file's §1 table):

| Feature | Who has it | What we took |
|---|---|---|
| Ctrl+click and Shift+click several tabs, then close, move, pin, bookmark | Chrome, Edge, Firefox; Atlas dragged a whole selection | The same two clicks in the pane and the row; one menu for the picked tabs; a drag moves them all |
| Rename a tab | Vivaldi, Arc | A field in the menu, stored per tab; an empty name brings back the page's title |
| Move to window or group ▸, New tab to the right, Close tabs to the right | Chrome, Edge | Move to space ▸, Add to folder ▸, New tab below, Close tabs below (Lens's tabs run top to bottom) |
| Saved sessions, OneTab, Workspaces | Vivaldi, Sidekick, Edge, OneTab | "Save as a folder and close": a folder of archived tabs in one step, with Undo. No new session store |
| Periodic reload | Vivaldi (also on tiles), Opera, extensions | Reload every 5 min, 15 min, 1 h or off, per tab, for this session |
| Read aloud with the sentence lit, speed, voice | Edge Read Aloud and Immersive Reader, Chrome reading mode | A player in the toolbar; the CSS Custom Highlight API lights the sentence without touching the page's DOM |
| Volume booster | Opera One (April 2026) | 0–300 % per tab through an AudioContext gain stage, made only when you move the slider |

Platform notes:
- `speechSynthesis` in WebView2 lists the Windows voices, including the Natural (online) voices. `onboundary` gives word offsets, but long utterances stall in some voices, so Lens speaks one sentence per utterance and knows where it is without boundary events.
- Windows' `speechSynthesis.pause()`/`resume()` are unreliable, so pause cancels and remembers the sentence.
- CSS Custom Highlight API (`CSS.highlights`, `Highlight`): Chromium 105+, so WebView2 has it.
- A `MediaElementSource` on media from another origin without CORS outputs silence. Such media falls back to `el.volume`, which tops out at 100 %.
- An `AudioContext` created without a user gesture can start suspended. Media is only routed once the context runs; until then `el.volume` is used and routing is tried again on the next click or key in the page.

## Gaps filled

- **Selection rules.** The first Ctrl+click also takes the open tab (every browser does this). Shift+click runs from the last picked tab, as drawn on screen. Esc, a plain click, or right-clicking a tab outside the selection lets go. Closed tabs drop out; one left is no selection.
- **Undo.** Save as a folder shows "6 tabs saved to “Research”." with Undo for 9 seconds. Undo brings the tabs back and removes the folder. Tabs that were in another folder before come back loose (open, small).
- **Bringing a saved folder back.** A saved folder shows "6 saved" in the pane; clicking its name brings the tabs back asleep. Its right-click menu has "Open saved tabs (6)".
- **Spaces have separate sign-ins.** Moving a tab to another space puts it to sleep, so it wakes in that space's profile. If it was the open tab, the most recent tab left in the old space opens.
- **Reload every** skips sleeping, archived and busy tabs (unsaved typing in the page), and doesn't wake them. Timers are frame-only and end when the window closes; the toast says so.
- **Volume** is remembered per tab (model field) and carries over to each page the tab opens. The mark shows on the tab only when it isn't 100 %. Double-click the slider for 100 %.
- **Read aloud** starts from the selection if there is one, goes paragraph by paragraph, works in the reader view (lit in the frame), on the page (lit by the page agent) and for Magic snip's Read aloud (plain text, no light). Esc stops it, Ctrl+Shift+U starts, pauses and goes on (Edge's key). Speed and voice are remembered in this browser only (localStorage).
- **Reduced motion.** The sentence scroll uses `behavior: auto` with reduced motion; the player's grow-in is off.
- **Not built, said out loud:** a drag of several tabs onto the page for side by side (split takes exactly two, from the menu), the player's sentence skip buttons (the engine has `skip`, the bar doesn't show it yet, to keep it small), and per-site volume.

## Design

Flat matte, Lens tokens, sentence case, no em dashes.

- **Picked tabs:** an accent wash (20 %) and a 1px accent rim, in the pane and the row; the open tab keeps its own look a step stronger.
- **Tab menu:** Lens's existing menu look, 248px wide. A row with ▸ opens its choices in place, with a "‹ Move to space" row back, so the menu never grows a second box off the window edge. Rename and "Save as a folder" open a field in place (Enter saves, Esc goes back). The volume row is a slider with the value in tabular figures. The menu measures itself after the first frame and moves up so it always fits; very small windows scroll it.
- **Several picked:** "3 tabs selected" as a quiet heading, then Pin, Mute sites, Put to sleep, Bookmark 3 tabs, Move to space ▸, Add to folder ▸, Side by side (exactly two), Save as a folder and close, Close 3 tabs.
- **Volume mark:** a small 1px-rimmed "150%" after the tab's name.
- **Read aloud player:** one group in the toolbar beside the address bar, never over the page (the page is a native view drawn above the frame): play or pause, stop, "3/14", speed (tap to step 0.75 → 2×), voice. The reader view's toolbar has a Read aloud chip that turns into Pause.

Screenshots (dark, 2×), on the project share in `browser-gaps-2/shots/`: `obsidian-tabs-picked.png`, `obsidian-tab-menu-full.png`, `obsidian-tab-menu-space.png`, `obsidian-tab-menu-rename.png`, `obsidian-read-aloud.png`.

## Waves

- **Wave 1 (this branch):** everything above.
  - Frame: `tabSelect.ts`, `tabTools.ts`, `readAloud.ts`, `ReadAloudBar.tsx`, `tabTools.css`, `TabMenu.tsx`, `Sidebar.tsx`, `TabStrip.tsx`, `BrowserSurface.tsx`, `Pages.tsx`.
  - Core: `Tab.custom_title` and `Tab.volume` (serde defaults), `rename_tab`, `set_volume`, `move_to_space`, `save_as_folder`, `reopen_folder`, `bookmark_tabs`; commands `browser_tab_rename`, `browser_tab_reload`, `browser_tab_volume`, `browser_tabs_to_space`, `browser_tabs_bookmark`, `browser_tabs_save_folder`, `browser_folder_reopen`, `browser_read_aloud`.
  - Page agent: ops `volume`, `readPrep`, `readMark`, `readClear`; Ctrl+Shift+U forwarded.
- **Wave 2 (open):** a `browser_tabs_batch` command so bulk actions emit once; skip buttons in the player; drag several tabs to make a split; volume remembered per site; check with the PR 98 owner that video speed and volume share one media row.

## Decisions

- 2026-12-06: Save as a folder reuses archive and folders instead of a new sessions store (research row #7's cheap version). Decided.
- 2026-12-06: ▸ choices open in place rather than as flyouts. Decided: keyboard is simpler and nothing falls off the window.
- 2026-12-06: Read aloud speaks a sentence per utterance instead of relying on `onboundary`. Decided.
- 2026-12-06: Reload every is session-only. Decided (research row #21).
- **Open:** whether volume should follow the site rather than the tab.

## Proof

- Bun: `browserTabTools.test.ts` (selection, ranges, Reload every, volume clamp and mark, folder names, close below, rename label), `browserReadAloud.test.ts` (sentence splitting, the queue from a selection, speed and voice choice, the player against a stand-in `speechSynthesis`), `browserTabMenu.test.ts` (rows for one tab, several tabs and folders; ▸ choices; words).
- Rust: `browser::tests` (old tabs load with defaults, rename, volume kept to 300 %, move to space, save as folder and bring back, bookmark several).
- Parity (`tools/parity/browser`): scenes `tabs-picked`, `tab-menu-full`, `tab-menu-space`, `tab-menu-rename`, `read-aloud`; the agent smoke test checks `readPrep`/`readMark`/`readClear` (no DOM change, starts from the selection) and `volume`.
- **Not yet checked on a real PC:** Windows voices in WebView2 (Natural voices listed, speed, a voice change mid-sentence); the page highlight on real sites; the AudioContext boost on YouTube and on cross-origin media (the fallback), and whether a suspended context ever blocks sound; moving a tab to another space and waking it signed in to that space; Reload every on a background tab; dragging a selection in the pane and the row; the tall menu on a small window.

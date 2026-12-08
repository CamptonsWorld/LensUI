# Command palette and most-recent tab switching: study plan

Status: building wave 1 (branch `gaps/palette`, not yet on a real PC)   ·   Owner thread: browser gaps pass 2

## The ask

Campton, 2026-12-06: "research the feature set of every single browser out there and distill down the missing features that we don't have already, build them out, polish them, UX, UI wave".

The research for this pass (`/mnt/project-files/browser-gaps-2/research.md`) ranked a command palette first (row #1, with row #19's `@` scopes folded in) and most-recent-first Ctrl+Tab third (row #3). This plan covers both, because they share the keyboard plumbing.

## What it's for

Someone with 30 tabs across three spaces wants the Figma tab they had this morning, or to mute the tab that started playing, or to open Settings › Privacy. Today they hunt through the sidebar or a menu. One key (Ctrl+K) now reaches every tab, page and action, and Ctrl+Tab goes straight back to the tab they were just on, which is the commonest motion while researching (two tabs, back and forth).

## Research

What the market does (sources from the research file, §1):

| Browser | What it has | Source |
|---|---|---|
| Vivaldi | Quick Commands (Ctrl+E): tabs, history, bookmarks, every menu action and settings; Command Chains; fully custom shortcuts; a visual tab cycler in a list layout, most recently used first | [Computerworld](https://www.computerworld.com/article/4148888/8-advanced-ways-vivaldi-boosts-your-productivity.html), [Vivaldi tab cycler](https://vivaldi.com/blog/list-layout-for-visual-tab-cycler/), [Vivaldi releases](https://vivaldi.com/blog/desktop/releases) |
| Arc | The command bar: tabs, actions, spaces, settings, in one box | [SlashGear](https://www.slashgear.com/1634601/best-arc-browser-features/) |
| Dia | The Arc command bar, and Ctrl+Enter in it jumps to a tab you already have open | [TechCrunch](https://techcrunch.com/2025/11/03/dias-ai-browser-starts-adding-arcs-greatest-hits-to-its-feature-set), [PiunikaWeb](https://piunikaweb.com/2026/10/16/dia-update-github-live-groups-custom-skills/) |
| Firefox | Address bar shortcuts `@tabs`, `@bookmarks`, `@history` and actions | [Firefox 2025 recap](https://www.firefox.com/en-US/blog/firefox-2025-updates/) |
| Chrome | Tab search, `@` scopes in the omnibox | [TechCrunch Feb 2026](https://www.techcrunch.com/2026/02/19/as-browser-wars-heat-up-chrome-adds-new-productivity-features/) |
| Edge, Firefox | Ctrl+Tab in recently used order as an option | research §2 row #3 |

What we learned:
- Keyboard and command power is where the productivity browsers compete (research §1, signal 1). Arc users moving before Arc stops on 22 December ask for the command bar first.
- A palette is only as good as its catalogue. Vivaldi's strength is that every action and every setting is in it; Arc's is that tabs in other spaces are found too.
- The shortcuts list should come from the same catalogue as the palette, so a key is written down once and the list can't drift.
- A quick Ctrl+Tab should toggle the last two tabs with no flash; the list only shows when you keep Ctrl down and press Tab again (Vivaldi, Windows Alt+Tab).

What Lens already had: the address bar's "Switch to tab" rows and its ranking (`nav.ts` `matchScore`, frecency in `omni/rank.ts`), Ctrl+Shift+A to filter the sidebar, and Ctrl+Tab walking the row in strip order.

## Gaps filled

- **Locked spaces stay private.** Tabs in a locked space aren't listed until the space is opened this session.
- **The page you're on isn't offered back to you** as a history or bookmark row.
- **An open tab beats a copy.** One row per page; an open tab outranks a frequently visited history row, because you came to switch.
- **Actions only when they can run.** Mute or Unmute, Pin or Unpin, never both; "Close tabs below" only with tabs below; "Ask Lens" only with the AI on.
- **Putting the tab you're on to sleep** goes to the tab you used before it first (a showing tab can't sleep).
- **Bulk closes say how to undo:** "4 tabs closed. Ctrl+Shift+T brings them back one at a time."
- **Ctrl+Tab when the release is lost:** a quick press still switches after 1.2 s if the Ctrl release never reaches Lens; Esc cancels the cycler; clicking a row in it switches.
- **The page doesn't blink away.** The palette, the shortcuts list and the cycler hide the live page (a native view), so a still of it sits underneath, dimmed.
- **Reduced motion:** the glide collapses through the motion tokens; the scrim fade and row highlight transitions are off.
- **Suggestions for later:** a setting "Ctrl+Tab goes to: last used / next in the row" (needs a `#[serde(default)]` field in `prefs.rs`); persisting the last-used order with the state; "Move tab to space…" as a second picker; command chains.

## Design

Against DESIGN.md §8 and VOICE_AND_STYLE.md §2, §3, §6, §8:

- One centred box at 12 % from the top, 640 px wide (`max-width: 100%` with a 16 px gutter), the frame's matte plate, a hairline and the same soft drop as the right-click menu. A recessed field across the top, the same small × at its right, closes on Esc and on a click outside.
- Rows are 38 px: the site's real icon (or a lucide glyph on a raised key for actions; Lens's own moves, Ask Lens and Tidy, wear the Lens orb), the title, what Enter does on the right, and the shortcut as a small raised key.
- Nothing typed: Recent tabs, Recently closed, then a few actions. `@` offers the scopes; `@tabs `, `@bookmarks `, `@history ` and `> ` turn into a chip in the field (Backspace removes it).
- The foot names the four keys once: Enter Open · Ctrl+Enter Switch to its tab · @ Tabs, bookmarks, history · > Actions.
- Ctrl+/ shows "Keyboard shortcuts" in the same box, two columns of groups, with its own filter.
- The cycler is a small list, last used first, with "Let go of Ctrl to switch" under it.
- Copy is sentence case, no exclamation marks, no em dashes, and the helper is Lens ("Ask Lens").

Screenshots (dark and light, at 2×): `/mnt/project-files/browser-gaps-2/shots/` (`obsidian-palette.png`, `obsidian-palette-search.png`, `obsidian-palette-actions.png`, `obsidian-shortcuts.png`, `obsidian-cycler.png`, and the `alabaster-daylight-*` set).

## How it's built

- `src/browser/commands.ts` (pure): the catalogue (about 45 actions plus a row per Settings pane and per space), scope parsing, row ranking (reuses `matchScore` and frecency), `planCommand` (an action as steps), `outcomeFor` (what Enter or Ctrl+Enter does) and `shortcutGroups` (the Ctrl+/ list from the same catalogue).
- `src/browser/tabOrder.ts` (pure): last-used order (`touch`, `reconcile`, `recentTabs`) and the Ctrl+Tab run (`cycleStart`, `cycleStep`, `cyclePick`).
- `src/browser/CommandPalette.tsx` and `commandPalette.css`: the palette, the shortcuts list, the cycler, and `performOutcome`, which runs a pick through the existing `api.ts` wrappers and the frame's own `combo()`.
- `BrowserSurface.tsx`: Ctrl+K, Ctrl+E and Ctrl+/ in `FRAME_KEYS` and `combo()`; Ctrl+Tab and Ctrl+Shift+Tab now go by last used, Ctrl+PgUp and Ctrl+PgDn keep the row; a keyup and blur listener ends a Ctrl+Tab run.
- `page_agent.js`: forwards Ctrl+K, Ctrl+E and Ctrl+/ like the other Lens keys, sends `ctrl-up` when Ctrl is let go after a Ctrl+Tab (only then), and has a `print` op for the palette's Print. `commands/browser.rs` allows `print` in `browser_page`.

## Waves

- [x] **Wave 1:** palette, scopes, ~45 actions, Ctrl+Enter, side-by-side picker, shortcuts list, last-used Ctrl+Tab with the cycler. Tests: `src/__tests__/browserCommands.test.ts`, `src/__tests__/browserTabOrder.test.ts`. Parity scenes: `palette`, `palette-search`, `palette-actions`, `shortcuts`, `cycler`.
- [ ] **Wave 2:** the Ctrl+Tab setting, persisted last-used order, Move to space picker, and the palette as the Guide's anchor registry (browser-plan PLAN §4.2).

## Decisions

- 2026-12-06: Ctrl+Tab goes by last used by default (research row #3); the strip order stays on Ctrl+PgUp and Ctrl+PgDn. **Open:** whether to add the setting in wave 2.
- 2026-12-06: Enter on a bookmark or history row opens it in a new tab; Ctrl+Enter switches to a tab already showing it (Dia).
- 2026-12-06: "Mute other tabs" mutes only tabs that are playing, so silent tabs don't all turn muted.

## Proof

- `bun test src/__tests__/browserCommands.test.ts src/__tests__/browserTabOrder.test.ts`: pass. The catalogue test also checks that every `combo` exists in `BrowserSurface.tsx` and that the page agent forwards the palette keys and `ctrl-up`.
- `bunx tsc --noEmit -p .`: clean. `bun run lint:voice`, `bun run lint:motion`: clean.
- Parity harness (`tools/parity/browser`): the five scenes render with no page errors, dark and light.

**Not checked on a real PC yet** (needs Windows):
- Ctrl+Tab, Ctrl+K, Ctrl+E and Ctrl+/ while a page has focus: WebView2 may keep Ctrl+Tab for itself; if so the key needs `AcceleratorKeyPressed` handling in Rust.
- The Ctrl release after the cycler shows: the page view hides under the overlay, so the release has to reach either the hidden page (`ctrl-up` from the agent) or the frame window (its keyup). The 1.2 s fallback covers only the quick press.
- The page events are polled every 300 ms, so a quick Ctrl+Tab from inside a page switches up to 0.3 s later.
- Print from the palette opens the page's own dialog once the page shows again.
- Opening and closing the palette ten times fast: no stutter, no flash on the last frame (DESIGN.md §5.0).

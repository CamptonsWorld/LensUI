# Lens Browser layouts, new tab and shareable looks

Study plan for Campton's 2026-12-06 ask: "add this type of layout to our browser customization
options... every single type of browser layout that there is, with each micro aspect under the
user's control, even in the advanced settings mode... a couple of default widgets to the new tab
area with unlimited customization", then "the full colour set, styles, themes, animated
backgrounds... share that browser look in our themes store... storing, sharing, swapping themes
that people create, whether it's a desktop, dock, background, or browser and window folder theme."

Reference: a sidebar-style browser screenshot (2026-12-06): a light inset frame around the page,
window buttons + sidebar key + back/forward/reload at the top of the sidebar, the address in the
sidebar, pinned app tiles, grouped tabs, and a "+" menu (new space, folder, note, tab).

Rules kept: the default layout does not change (tabs in the left pane + the thin tab row,
appearance.tabRow); PR 81 (tab row above/below, sidebar hover preview, address dropdown) lands
first and this builds on it. No product's names or marks: presets get Lens names.

## The model

`appearance.layout` (TS `src/browser/layout.ts`, Rust `LayoutPrefs` in `model.rs`, cleaned in
`clean_settings`). Every field defaults to what Lens does today, so old settings and the default
look are untouched.

| Field | Values | What it changes |
| --- | --- | --- |
| `preset` | lens, top, side, sidebar, compact, rail, custom | Last preset picked (shown as chosen) |
| `addressInSidebar` | bool | Back/forward/reload and the address move to the top of the left pane; the top row goes away while the pane is open |
| `pageFrame` | bool | The page sits in a framed card with a gap around it |
| `frameGap` | 0–20 px | Gap around the framed page |
| `frameRadius` | 0–20 px | Corner radius of the frame |
| `lights` | end, start | Where the window buttons sit in the pane's top row (address-in-pane only) |
| `newMenu` | bool | The pane's "+" opens a menu: new tab, folder, space, chat |
| `showBack` / `showForward` / `showReload` | bool | Each toolbar key (Advanced) |
| `showBookmark` / `showReader` | bool | Star and Reader keys (Advanced) |
| `showTiles` | bool | The pinned app tiles in the pane (Advanced) |
| `showFoot` | bool | The pane's foot keys (Advanced) |
| `advanced` | bool | Shows the Advanced block in Make it yours |

Presets (each one patches tabs, tab row, sidebar and the layout fields, never colours):

- **Lens**: today's default. Tabs in the pane and a thin row under the address bar.
- **Tabs on top**: a classic strip on top (horizontal, curved).
- **Side tabs**: tabs in the pane, address bar across the top, no tab row.
- **Sidebar**: everything in the pane (address, keys, window buttons), page in a frame. The
  reference screenshot.
- **Compact**: one row, icon tabs, compact density.
- **Icon rail**: a narrow rail of tab icons, address bar across the top.

The page frame is real geometry: `.lb-page` is what host.rs measures for the native page, so the
frame's gap and border move the page's rectangle. Native child webviews can't be rounded, so the
page is inset by `ceil(0.3 × radius)` inside the frame so its square corners never poke past
the frame's rounded edge.

## New tab

`appearance.newtab` (`src/browser/newTabPrefs.ts`, Rust `NewTabPrefs`). Sections can be shown,
hidden and reordered: mark, search, clock, note, most used, recently closed, Dashboard widgets.
Plus width, alignment, tile count, tile size, mark size, clock face (12/24 h, seconds, date,
greeting), and the note's tint. Two new Lens widgets ship on by default: **Clock** (time, date,
greeting) and **Note** (a sticky note kept on this PC, `localStorage`).

## Looks and shareable themes (wave 4–5, next PR)

- Colour sets: every browser surface token (base, raised, sunken, ink, dim, border, accent)
  editable, not only scheme + accent.
- Styles: corner roundness, border weight, key style (raised/flat), tab shape.
- Animated backdrops for the new tab (pause off screen and under reduced motion, DESIGN.md §5).
- One theme file, `*.lenstheme` (JSON, versioned), with optional parts: desktop (Lens theme),
  Dock (finish, rim), background (wallpaper/scene), browser (appearance minus private fields),
  windows/folders. Export from Make it yours and Lens themes; import by file or from the Lens
  Store's Themes section; "Your themes" library to swap between saved ones. Sharing to the store
  goes through the existing store listing flow (docs/plans/plugins.md), never auto-upload.

## Waves

1. Layout model + presets + Sidebar preset (frame, address in the pane, "+" menu). **This PR.**
2. Advanced block: every key and part on/off.
3. New tab customisation + Clock and Note widgets.
4. Looks: colour sets, styles, animated backdrops.
5. `.lenstheme` files across Lens, Your themes, store sharing.
6. Fable assessment, polish, suggestions.

## Also in this batch

- **Drag to size panes** (Campton, 2026-12-06): one grip, `src/ui/PaneGrip.tsx` (drag, arrow keys,
  double-click for the usual width). On the Lens Browser pane (saved in `sidebar.width`), the
  browser Settings list, and Lens Music's library and queue (kept per PC in browser storage).
  Next candidates: Lens Chat's list, Lens Apps' left rail, the Agent Space.
- **Lens Browser pinned on fresh installs**: already true (config.rs default pins start with
  `browser_pin()`; v5→v6 migration adds it once for older installs; unpinning sticks). No change.

## Where tabs live (2026-12-07, Campton)

Ask: keep the left pane as the standard, let people choose where tabs are (including only in the pane),
and let the address bar hide into the pane like Dia and Arc without losing anything. Default: tabs
under the address bar plus the left pane.

- Setup's tabs step is now "Where should your tabs live?": three places drawn with the pane
  (Under the address bar, Recommended; Above the address bar; Only in the pane), then Address bar
  across the top / in the pane, then pinned tabs. With the address in the pane the first two become
  one, "A row across the top". Tabs across the top with no pane (the five strip styles) moved under More.
- Nothing new in the frame: `tabRow`/`tabRowAbove` and `layout.addressInSidebar` already drew all of it
  (`addressInPane` needs the full pane open, so hiding the pane brings the address back on top).
- Make it yours: the Tab row choice reads "Where tabs live", Off is "Only in the pane".
- Parity: setup-look-sidebar, setup-look-pane-addr, place-pane-only, place-addr-pane, place-addr-pane-only.
- Open: strip styles (curved, joined) for the row while the pane is on.

## Status

- 2026-12-06: review pass done; fixes and the next wave are in [browser-layouts-assessment.md](browser-layouts-assessment.md).
- 2026-12-06: waves 1–5 built on `claude/project-thread-r9sykt` (stacked on PR 81). Parity scenes
  `layout-*` and `newtab-custom`; tests `browserLayout`, `browserNewTabPrefs`, `browserLook`,
  `paneGrip`, Rust `layout_and_new_tab_*`, `look_keeps_only_*`. Not checked on a real PC: the
  framed page's native rectangle, the address dropdown from the pane, drag-sizing over a live page.
- Sharing to the Lens Store: the store's Themes section only opens Settings today (plugins.md
  decision 2026-12-04). Listing a person's own `.lenstheme` there needs a submission flow; parked
  for the store thread.

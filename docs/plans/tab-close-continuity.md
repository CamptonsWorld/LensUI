# Tab close and continuity (2026-12-11)

ORION: "closing a browser tab opens a pinned tab accidently. scan our browser for continuity errors
like this", then "an opened pinned tab doesn't have the x to close it back to its pinned state, make
sure people have where pinned tabs are / bookmarks etc or off".

## Which tab shows after a close

`BrowserState::next_after` (src-tauri/src/browser/model.rs), mirrored by `nextAfterClose`
(src/browser/model.ts) for the website demo and the harness:

1. The other side of its split view (already on screen).
2. The tab it was opened from, when you opened it in front and came straight back (a link, Ctrl T).
   Picking any other tab forgets this, like Chrome's opener.
3. Settings › Tabs › After you close a tab: **the tab beside it** (default: the next one, else the one
   before; same folder first; never a tab inside a closed folder) or **the tab you used last**.
4. Nothing: the new tab page.

A pinned tab is never picked in 3. Before, Lens took the most recently used tab in the space, pinned
ones included, so closing a tab after a look at a pinned mail or music tab woke and loaded that tab.
The same rule now runs when a pinned tab is put away, when the open tab moves to another space, and
for "Save as a folder and close".

## Pinned tabs

- An open pinned tab has its × in the tab row and on its tile in the pane. It puts the tab back on its
  pin, asleep. Settings › Tabs › Closing a pinned tab: back to its own page (default) or keep the page.
- A middle click on a pinned tile in the icon rail closes it like everywhere else (it used to unpin).
- Pinned tabs: in the tab row, in the pane, or **hidden until open** (they stay pinned; the open one
  shows; Search tabs finds them all). Pinned side: start or end of the row.
- `pinSide` was only in the TS layout. The core's `LayoutPrefs` had no field for it, so every save
  dropped it back to "start". It is now in the core, and a test keeps the two lists equal.

## Bookmarks

- Bookmarks bar under the address bar: off (default), on new tabs, or always (`BookmarksBar.tsx`).
  It shows your own bookmarks and another browser's bar folder, oldest first, then All bookmarks.
- Bookmark tiles in the pane and the bookmark star are switches in Settings › Tabs and Make it yours
  › Layout (they were under Every control).

## Checks

- `cargo test --lib browser::tests` (11 new tests on close, opener, folders, splits, pins, settings).
- `bun test src/__tests__/browserTabClose.test.ts`.
- `node tools/parity/browser/build.mjs && node tools/parity/browser/tab-close.mjs` (Playwright).

## Looked at, no change needed

Split partner takes over; Close others / Close below skip pinned tabs; auto-archive never takes the
open tab; Ctrl Shift T brings a tab back in its place; switching space returns to the tab you were
on there (by design, like Arc). Not checked on Windows yet: restart restore and back/forward.

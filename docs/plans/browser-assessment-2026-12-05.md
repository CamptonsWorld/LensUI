# Lens Browser: functional gaps and polish assessment

_2026-12-05. Read from the code on branch `claude/browser-gaps-1796496638` (read only, nothing run on a real PC). Tags: **BUG** broken today, **GAP** Chrome/Arc/Edge users expect it and it is missing, **POLISH** works but rough. "Verify" means the code strongly suggests it but it needs one check on a Windows PC._

_Skipped because they are handled elsewhere: `go()`/tab switch clearing Settings and Store, `open_frame` hidden window, `downloads_dir`, the https-only fallback loop, the Ask-where-to-save modal, "Most used" names, the new-tab backdrop, the thin tab row, first search becoming a tab. `src/browser/SearchBox.tsx` was being edited by another session while this was written (history pool, stale-reply guard, selection by key); its line numbers are approximate (~)._

Paths: UI is `src/browser/…`, native is `src-tauri/src/browser/…` and `src-tauri/src/commands/browser.rs` (written `commands/browser.rs`).

---

## 1. Top 10 to fix next (by user impact)

| # | Tag | Where | What is wrong | Smallest fix |
| - | --- | ----- | ------------- | ------------ |
| 1 | BUG | `host.rs:358-470` (no new-window handler anywhere in `src-tauri/src/browser`) | Links with `target=_blank`, `window.open`, Ctrl+click and middle-click on a page link are never turned into Lens tabs. Nothing in Lens code handles WebView2 `NewWindowRequested`, so the engine default applies (a bare popup window outside Lens, no tab, no page agent). Sign-in popups and "open in new tab" are everyday actions. Verify. | Handle `NewWindowRequested` on each tab view (same COM pattern as `titles.rs:53-66`): `Handled = true`, then `state.open_tab(url, None, Some(tab_id))`; open in the background when the request has Ctrl/middle (use `browser_open_background`'s path). Keep real popups (`window.open` with size features) as a Glance. |
| 2 | BUG | `model.rs:68`, `:1039`; `host.rs:687-716`; `page_agent.js:410` | `tab.audible` is never set to true in native code (only `false` at `model.rs:784,1085,1250`, `host.rs:780`). The page reports `audible` in `status`, but nobody writes it. Results: background music is put to sleep after 15 minutes (the "playing" exemption at `model.rs:1039` can never fire), the speaker/mute button on a tab never shows (`Sidebar.tsx:175`), and the "a tab is playing" foot (`BrowserSurface.tsx:1003`) never shows. | In `sleep_tabs`, read `status.audible`/`playing` (already fetched at `host.rs:697`) and skip like `busy`. Then set `tab.audible` from WebView2 `IsDocumentPlayingAudioChanged` (event, no polling) and use native `IsMuted` for mute. |
| 3 | BUG | `host.rs:420-432` (`after_load` on `PageLoadEvent::Finished` only), `nav.ts:30-40` | The tab's address, title and history only update when a full document finishes loading. In-page navigation (YouTube video to video, GitHub, X, Gmail, any pushState app) leaves the address bar, the tab title, bookmarks (Ctrl+D saves the old URL), history, session restore and reopen-closed on the stale page. `status` already returns `url` and `title` (`page_agent.js:407-408`) but `navFromStatus` drops them. | Subscribe to WebView2 `SourceChanged` + `DocumentTitleChanged` (the handler in `titles.rs:56` already reads both) and write `tab.url`/`tab.title`, record the visit, emit state. Interim: have the 600 ms status poll call a small `browser_tab_seen(url,title)`. |
| 4 | BUG | `page_agent.js:920-926`, `:425-429` | The Lens right-click menu replaces the page menu everywhere except text fields, and it has no browser basics: no Open link in new tab, Copy link address, Save/Copy image, Back/Forward/Reload, Copy, Search for selection, Inspect. The only way to reach them is Shift+right-click, which nobody will find. | Add a first group that depends on the target: link (Open in new tab, Open in split, Glance, Copy link), image (Open image, Copy image address, Save image), selection (Copy, Search for "…"), page (Back, Forward, Reload, Save to Shelf). All can go through the existing event queue (`onMenu`, `BrowserSurface.tsx:830`). Add "More…" that opens the engine menu. |
| 5 | BUG | `host.rs:397-401` | `on_navigation` returns false for every scheme except http, https and about, with no hand-off. `mailto:`, `tel:`, `ms-teams:`, `zoommtg:`, `spotify:`, `magnet:` links silently do nothing, and top-level `blob:`/`data:` pages (PDF previews, exported reports) are blocked too. | Allow `blob:` and `data:` (page-initiated only). For other schemes, raise a Lens ask ("Open Mail?" Allow once / Always for this site) and call the OS opener; never from the address bar (keeps the rule at `model.rs:567`). |
| 6 | BUG | `SearchBox.tsx:~274`, `:~238`, `:~324`; `model.ts:79-91` | The assumed search can pick the wrong target (details in section 4): the first letter typed over a selected URL never completes (`next.length <= o.text.length` counts it as deleting); Enter during IME composition navigates; a row under a resting mouse pointer becomes Enter's target (`onMouseEnter` sets the selection); `readme.md`, `node.js`, `notes.txt`, `3.14`, `1.2.3` are treated as addresses; `192.168.1.1` goes to https. | Five small fixes listed in section 4, step A. |
| 7 | GAP | no `onContextMenu` anywhere in `src/browser`; `api.ts:429,435,440` | No right-click menu on tabs, bookmarks, history rows, downloads or the address bar. `tabSleep`, `spaceRemove` and `folderRemove` exist as commands but no UI calls them, so a space or a folder can never be deleted and a tab cannot be put to sleep by hand. | One shared `Menu` component. Tab: New tab below, Reload, Duplicate, Pin, Mute, Sleep, Move to space/folder, Split with, Copy link, Close, Close others, Close tabs below. Space and folder: Rename, Delete (with what happens to its tabs). Address bar: Paste and go, Copy clean link. |
| 8 | BUG | `TabStrip.tsx:105-121`, `Browser.css:1369-1378` | Horizontal tabs: tabs are `draggable` but have no `onDragOver`/`onDrop`, so they cannot be reordered (the sidebar can, `Sidebar.tsx:156-162`). The strip is `overflow: hidden` with `min-width: 56px` per tab, so past roughly 15 to 20 tabs the rest are clipped with no scroll, no shrink to icon and no overflow list. | Reuse the sidebar's drop handler (`dropIndex`), add a 2px insertion mark, let tabs shrink to icon-only below 56px, then scroll with the wheel plus a "more tabs" chevron. |
| 9 | BUG | `page_agent.js:932-937`, `BrowserSurface.tsx:1304`, `:707` | Find in page is `window.find` per keystroke: every letter jumps to the next match instead of refining the current one, no highlight of all matches, no "3 of 12", the count re-reads the whole page's `innerText` on each key (slow on long pages), replies can land out of order, iframes are not searched, Ctrl+F clears the last query (`setFind("")`), F3/Ctrl+G are not bound, closing the bar leaves the selection and does not return focus to the page. | Move to WebView2's native Find (`ICoreWebView2Find`: match count, active index, highlight all) if the pinned `webview2-com 0.39` exposes it; otherwise collapse the selection to the start before each `window.find`, debounce the count 120 ms, drop stale replies, keep the last query selected, bind F3 / Shift+F3 / Ctrl+G, call `focusPage()` on close. |
| 10 | GAP | `host.rs` (no `ContainsFullScreenElementChanged`), `BrowserSurface.tsx:154-158`, `page_agent.js:341-346` | No fullscreen: a video's fullscreen button only fills the page rectangle inside the frame, and F11 does nothing. Also missing from the shortcut sets: Ctrl+P print, Ctrl+Shift+R / Ctrl+F5 hard reload, Ctrl+K / Ctrl+E, Alt+D, F6, Ctrl+N, Ctrl+Shift+N, Ctrl+PageUp/PageDown, Ctrl+Shift+B, Ctrl+Shift+Delete, Ctrl+U, F12, Alt+Home. | On `ContainsFullScreenElementChanged`, set the frame window fullscreen and place the view over the whole window (the overlay/layout path already moves views); Esc/F11 restore. Add the missing combos to `FRAME_KEYS`, `LENS_KEYS` and `combo()`; print is `view.print()`. |

Next in line (11 to 14): back/forward history is lost when a tab sleeps (section 2.2), the page goes blank the moment you type in the address bar (2.9), settings that only reach tabs opened later (2.8), downloads matched by URL (2.3).

---

## 2. Full findings by area

### 2.1 Tabs: open, close, reopen, restore, pin, sleep, reorder

- **BUG** New-window requests are unhandled (Top 1).
- **BUG** `audible` never set; audio tabs sleep (Top 2).
- **BUG** Horizontal strip: no reorder, clipped overflow (Top 8).
- **GAP** No tab context menu; sleep, delete space, delete folder have no UI (Top 7).
- **BUG** `Sidebar.tsx:435`: middle-click on a pinned tile unpins it (`onAux={() => p.onPin(t.id, false)}`), while middle-click on a tab row closes it (`:154`) and on a bookmark tile opens it (`:438`). Three meanings for one gesture; make pinned tiles do nothing or close-and-keep-pinned (Arc resets a pinned tab to its home URL).
- **GAP** `model.rs:827` Ctrl+W closes a pinned tab like any other. Arc/Zen keep the pin and only unload it; Chrome at least does not show a close button. Suggest: Ctrl+W on a pinned tab puts it to sleep and moves to the last used tab.
- **POLISH** `nav.ts:220-232`: Ctrl+Tab and Ctrl+1…9 walk `orderedTabs` (pinned, then `order`), but the sidebar draws pinned, then folders, then loose tabs (`model.ts:22-32`). With folders, Ctrl+Tab jumps in an order the eye cannot follow. Use the drawn order from `sidebarModel`, skipping collapsed folders.
- **GAP** Ctrl+Tab is strip order only. Offer "most recently used" as a setting (Arc, Vivaldi, Edge have it); a quick Ctrl+Tab then toggles between the last two tabs.
- **POLISH** `model.rs:856-877`: reopen-closed restores URL, title, zoom and place, but not the back/forward list or form text. `CLOSED_CAP` is 25 (`model.rs:293`). Chrome keeps the list per window and restores the stack; at least say "Reopened" with the title so a wrong reopen is obvious.
- **GAP** No "close other tabs", "close tabs below", "close duplicates" outside the Lens plan, no multi-select (Shift/Ctrl+click) to move or close several tabs.
- **GAP** No drag a tab out to a new window, no second browser window at all (Ctrl+N), no private window (Ctrl+Shift+N). A private space (separate throwaway profile, cleared on close) fits the existing per-space profiles (`host.rs:368`).
- **POLISH** `Sidebar.tsx:157` tab drag has no visible insertion line between rows (only folders get `.is-drop`, `Browser.css:447`), so where the tab will land is a guess.
- **POLISH** `Sidebar.tsx:318` (icons-only mode): "Find a tab (Ctrl Shift A)" only switches to the full pane; it does not open or focus the find field.
- **POLISH** `BrowserSurface.tsx:1070,1187`: closing a tab has no undo toast ("Closed GitHub · Undo"); Ctrl+Shift+T exists but is invisible to most people.
- **POLISH** `model.rs:800-808` duplicate copies URL, title and zoom only; scroll and history are not carried (Chrome carries history).

### 2.2 Navigation: back/forward, reload/stop, errors, schemes

- **BUG** SPA address/title/history go stale (Top 3).
- **BUG** External schemes and `blob:`/`data:` are dropped (Top 5).
- **BUG** `host.rs:687-716`: sleeping a tab closes its webview, so its back/forward list is gone. Default sleep is 15 minutes (`model.rs:433`), so coming back to a tab after a coffee shows a greyed-out Back button. The 0.6 audit's P3 (`TrySuspend` first, close later) fixes it; until then, save the last N URLs per tab and offer them on a long-press of Back.
- **POLISH** `commands/browser.rs:278-281`: back, forward and stop run as page script (`history.back()`, `window.stop()`) with a 2 s wait, so a page that traps history or is busy in script can block them. Use the engine's `GoBack`/`GoForward`/`Stop` (and `CanGoBack`/`CanGoForward` with `HistoryChanged` to replace the 600 ms poll at `BrowserSurface.tsx:585-606`).
- **GAP** `BrowserSurface.tsx:1257-1258`: Back/Forward have no long-press or right-click history list, and no Ctrl/middle-click to open the previous page in a new tab. Reload has no Shift for hard reload.
- **GAP** No "Not secure" mark on http pages and no padlock/cert details: the pill shows host and path only (`BrowserSurface.tsx:1036-1046`, `model.ts:57-70`). An http login page looks the same as an https one.
- **POLISH** `model.ts:60-70`: the breadcrumb drops the query string and everything after three path parts, with no hint that more exists. Two different searches look identical in the pill. Add a trailing "…" or a dimmed "?q=…" stub.
- **POLISH** `nav.ts:59-61`, `Pages.tsx:170-174`: certificate errors offer only Go back / Try again. That is the safe default, but developers on `https://localhost` or a home NAS have no way through. Offer "Open anyway, this time" behind a held press for private-range hosts only.
- **POLISH** `commands/browser.rs:181-196`: with no live view for the active tab (crashed or still waking), Enter opens a new tab instead of reusing the current one (`current.filter(|_| !new_tab)` is `None`), leaving the dead tab behind.
- **POLISH** `BrowserSurface.tsx:955-957`: a failed `navigate` shows the raw error string in a toast (`flash(String(e))`) and leaves the loading bar on until the next poll. Use `oops("open that page")` like the rest, and clear `nav.loading` in the catch.
- **GAP** `model.rs:567-574`: `file://`, `view-source:`, `about:`, `lens://` typed in the bar become searches. Opening a local `.html` or `.pdf` (drag a file onto the window, or "Open file" Ctrl+O) is a normal browser job. Allow `file://` only from an explicit Open or a drop, never from a page.

### 2.3 Downloads

- **BUG** `host.rs:455-463`: a finished download is matched by `d.url == url && state == "downloading"`. Two downloads of the same address finish the wrong row, and a download whose URL changed through a redirect never matches, so it stays "Downloading" forever (until restart marks it cut off, `store.rs:64`).  Match on the destination path, or keep the id in a map keyed by the engine's download operation.
- **GAP** `Lists.tsx:150-167`: a running download cannot be cancelled or paused; `progress` is always `None` for engine downloads (`host.rs:448`), so the bar is indeterminate with only elapsed time. `ICoreWebView2DownloadOperation` gives bytes, total, cancel, pause and resume (already in the 0.6 audit; still open).
- **GAP** `Lists.tsx:164`: a finished file can only be shown in its folder. Add Open (double-click the row), Copy link, and drag the row out to the desktop or another app.
- **POLISH** No finished-download cue outside the list: add a short toast with Open / Show in folder, and a ring on the toolbar tray button while running (`BrowserSurface.tsx:1272-1277` shows a count only).
- **POLISH** `host.rs:449`: the list is cut to 50 with no notice; older rows vanish.

### 2.4 Address bar and suggestions (see section 4 for the plan)

- **BUG** First letter over a selected URL never completes; IME Enter navigates; hover changes Enter's target; file names and decimals read as addresses (Top 6).
- **BUG** `SearchBox.tsx:~129-132`: the history pool is fetched only once the list is open (`o.open`), and the list opens only after the text differs from the URL (`BrowserSurface.tsx:319`). So the very first keystroke still has an empty pool, which is the keystroke that matters most. Load the pool when the bar gets focus (or keep it at module level and refresh on visits).
- **BUG** `SearchBox.tsx:~156`: engine suggestions have no stale guard (history now has one). A slow reply for "yo" can replace the newer list for "you" (it still passes the `startsWith` check at `~162`).
- **POLISH** `model.rs:1409-1422`: the native history lookup is a plain "contains" on the whole query, top N by visits/age. Multi-word text ("harbor menu") and typos ("yotube") return nothing even though `matchScore` (`nav.ts:126-138`) could rank them, and for short text the 8 most-visited pages that merely contain the letters push out the host that starts with them.
- **POLISH** Native ranking (`model.rs:1417`, visits/(1+days)) and UI ranking (`omni/rank.ts:13-17`, Firefox buckets) are two different frecency formulas; the pool order and the row order disagree.
- **POLISH** `omni/rank.ts:117-119`: bundled well-known sites complete inline from two letters even when never visited. Typing a plain word that is also a site ("target", "indeed", "office", "weather", "medium", "live", "zoom") and pressing Enter goes to the site, not a search. Chrome only completes to places you have been. Keep unvisited sites as the second row with "Tab to go" until picked once.
- **GAP** `model.ts:79-91`, `model.rs:591-601`: no IDN (`münchen.de`), no IPv6 (`[::1]:3000`), no trailing-dot hosts, no single-word intranet hosts (`nas/`, `router`): all become searches. For single words add a "Go to http://nas/" second row.
- **POLISH** `BrowserSurface.tsx:1011`, `SearchBox.tsx:~437`: blur closes the box after a fixed 120 ms timer and the typed text is thrown away (`setAddress(url)` on the next open, `BrowserSurface.tsx:646,1036`). Alt+Tab away mid-typing loses the text; a blur and refocus inside 120 ms closes the box under the caret. Keep the draft per tab until Esc or navigation; cancel the timer on refocus.
- **POLISH** `BrowserSurface.tsx:1033`: the key hint inside the box is computed from the text (`classifyAddress(omni.value)`), not from the highlighted row, so it can say "Search ⏎" while a "Switch to tab" row is selected.
- **GAP** No paste-and-go (no context menu, no Ctrl+Shift+V), no "copy clean link" (strip tracking parameters), no Alt+Enter hint in the UI though the key works (`SearchBox.tsx:~240`).
- **POLISH** `SearchBox.tsx:~274`: pasted text is run through inline completion (`insertFromPaste` is longer than the old text), so a pasted partial URL can grow a tail. Skip completion for any `inputType` other than `insertText`.
- **POLISH** Suggest rows are 32px tall with 14px icons (`Browser.css:533`) while the bar is now 42px/15px (`bolder.css`); the list reads small under the bigger bar. Rows 40px, 15px title, 18px icons, URL in the secondary colour, the matched letters in medium weight.
- **GAP** No search-engine shortcut by keyword ("yt cats" then Tab), though `!bangs` exist (`nav.ts:160`). Show a chip in the box when a bang or site keyword is active.

### 2.5 Find in page, zoom

- **BUG** Find jumps per keystroke, no index, slow count (Top 9).
- **BUG** Zoom done inside the page (Ctrl+wheel, pinch, and Ctrl+Shift+= / Ctrl+_ which are in `FRAME_KEYS` at `BrowserSurface.tsx:157` but missing from `LENS_KEYS` at `page_agent.js:343`) is applied by the engine without telling Lens: `tab.zoom` and the per-site memory (`commands/browser.rs:300-307`) do not learn it, and the zoom chip (`BrowserSurface.tsx:1264-1270`) shows the old value or nothing. Listen for the controller's `ZoomFactorChanged` and write it back.
- **POLISH** `commands/browser.rs:303-307`: a new zoom is remembered for the site but other open tabs on the same site keep their old zoom until reloaded.
- **POLISH** The zoom chip only appears when zoom is not 100%; after Ctrl+0 there is no confirmation. Show the chip for 1.5 s after any change.

### 2.6 Keyboard shortcuts vs Chrome

| Works | Missing or different |
| ----- | -------------------- |
| Ctrl+T, W, Shift+T, L, R, F, D, H, Tab, Shift+Tab, 1–9, +/−/0, Alt+Left/Right, F5, Esc (stop) | Ctrl+K / Ctrl+E (search), Alt+D, F6, Ctrl+Shift+R / Ctrl+F5 / Shift+F5, Ctrl+P, Ctrl+N, Ctrl+Shift+N, Ctrl+PageUp/PageDown, Ctrl+Shift+B, Ctrl+Shift+Delete, Ctrl+Shift+D, Ctrl+U, F12 / Ctrl+Shift+I, F11, F3 / Ctrl+G, Alt+Home, Ctrl+Enter (adds .com), Ctrl+S, Ctrl+O, mouse back/forward buttons on the frame |
| Ctrl+J opens Lens (by design) | Chrome users expect Downloads there. Give Downloads Ctrl+Shift+J or show the choice in Settings. |

- **BUG** (verify) `page_agent.js:347-353` + `BrowserSurface.tsx:899-917`: shortcuts pressed while a page has focus are queued in the page and collected by a 300 ms poll. Ctrl+L then typing at once sends the first letters into the page, and nothing in native code moves keyboard focus from the page webview to the frame webview (the only focus call goes the other way, `commands/browser.rs:1512`). Handle `AcceleratorKeyPressed` on the controller natively: act at once and focus the frame. This is the audit's P2, raised here because it loses keystrokes, not just time.
- **POLISH** `BrowserSurface.tsx:924`: Esc is ignored when focus is in any input, so Esc in the find field or a Settings field cannot stop a loading page; fine, but Esc in the address bar with a completion showing needs two presses to leave (`SearchBox.tsx:~262-265`); Chrome also takes two, so keep, but restore the page URL on the first.
- **GAP** No shortcut list or cheat sheet (Ctrl+/), and tooltips do not show the keys yet (listed as "Later" in `docs/plans/browser-tooltips-bolder.md`).

### 2.7 Bookmarks, history, import

- **GAP** `Lists.tsx:29`: history loads 200 rows, no "load more", no date jump, no filter by site. Anything older than the 200 most-visited matches cannot be reached except by search. History is capped at 5,000 pages (`model.rs:10`) with no notice.
- **GAP** `Lists.tsx:52-56`: clear is "last hour" or "everything" only (Settings has more). Add today, 7 days, and "forget this site".
- **GAP** `BookmarksPanel.tsx:37-55`: a bookmark's address cannot be edited; no drag to reorder or into folders; no export to HTML; no bookmarks bar; removing is instant with no undo (`:67`).
- **POLISH** `BrowserSurface.tsx:710`: Ctrl+D toggles at once (a second press deletes the bookmark and its folder placement). Show a small pop under the star with name, folder and Remove, as every browser does.
- **POLISH** History rows have no right-click (open in new tab, copy link, forget site); Ctrl/middle-click work (`Lists.tsx:69`).

### 2.8 Settings shown vs wired

- **BUG** `host.rs:361-362,367,393`: tracker blocking for top-level pages (`block_on`, `extra`), "Always use secure connections" (`https_first`), the Global Privacy Control script (`:380`) and page marks (`:377`) are captured when a tab's webview is created. Changing them in Settings does not reach tabs already open until they sleep and wake; `apply_prefs_to_open_tabs` (`commands/browser.rs:509-518`) only re-applies engine switches and the accessibility style. Read these from `rt()` inside the closure, or say "applies to new tabs" beside each.
- **POLISH** JavaScript off, status bar, pinch zoom, swipe, passwords, autofill, tracking level, safe browsing: wired at `prefs.rs:276-308` and re-applied to open tabs. Startup mode is wired (`commands/browser.rs:56,76`). Good.
- **GAP** No per-site JavaScript/cookies/pop-ups switches in Site settings (`api.ts:402` lists camera, microphone, location, notifications, clipboard, downloads only); no "pop-ups and redirects" control at all, which matters once Top 1 lands.

### 2.9 Frame, focus, overlays

- **POLISH** (high) `BrowserSurface.tsx:565-568`: the page is a native view above the frame, so it is hidden whenever anything must draw over it. `rows.length > 0` is in that list, so the page goes blank the moment one letter is typed in the address bar, and again for menus, drags, permission cards and the stack menu. Nothing is painted in its place (`BrowserSurface.tsx:1509-1512`). Capture a still of the page (`CapturePreview`) when the overlay starts and show it dimmed under the list; or shrink the view from the top by the list's height instead of hiding it.
- **POLISH** `BrowserSurface.tsx:1307,1324`: closing Find, the address bar (Esc) or a panel does not hand keyboard focus back to the page (`focusPage()` is only used by the agent panel), so the next key press (Space to scroll, typing in the form you were in) goes nowhere.
- **POLISH** `HoverTips.tsx:60-62`: when no side fits off the page area, the fallback can place the pill over the page, where the native view covers it. Toolbar buttons at the right edge of a narrow window are the likely case. Prefer "below, shifted left" before giving up.
- **GAP** Double-click the top row to maximise and right-click it for the window menu: `data-tauri-drag-region` is set (`BrowserSurface.tsx:1251`) but verify both on Windows with the unified frame.

### 2.10 Permissions, PiP, split view

- **POLISH** `BrowserSurface.tsx:1295`: the Picture-in-picture button is always in the toolbar, disabled on pages with no video (most pages). Show it only when `nav.hasVideo`; it frees room for the larger controls.
- **POLISH** `page_agent.js:411,465`: PiP and "has video" look only at the top document, so players inside iframes (embedded YouTube, Vimeo, news sites) never light the button.
- **GAP** Split view is two tabs side by side only (`split.ts`); no top/bottom, no "open link in split" from a link (pairs with Top 4), no drag of the active tab's link onto a side.
- **POLISH** `commands/browser.rs:249-258`: mute runs a page script over the media elements present now; audio started later or inside iframes is not muted. Use the engine's `IsMuted`.

### 2.11 Accessibility

- **POLISH** `SearchBox.tsx:~324`: suggestion rows act on `onMouseDown` only and are not reachable by Tab; fine for a combobox, but the "Copy", "Open map" and "remove from history" buttons inside rows are `tabIndex={-1}` with no key (`:~340-350`) except Shift+Delete. Add the keys to the row hint.
- **POLISH** `Sidebar.tsx:134-146` tabs use `role="tab"` inside a `tablist` but every row is `tabIndex={0}`, so Tab walks every open tab. Use a roving tabindex as the strip does (`TabStrip.tsx:110`).
- **POLISH** `TabStrip.tsx:82,143`: menu items are `<li tabIndex={0}>` with Enter/Space only; no arrow keys, no Esc to close and return focus.
- **POLISH** Small text remains: 10px, 10.5px (×5) and 11px (×7) in `Browser.css`, 11.5px in `hookups.css`; `bolder.css` covers the top row, pane and Settings, not the suggestion list, find bar, downloads rows, permission cards or the split pill. One pass with a 12px floor (13px for anything read, not glanced).
- **POLISH** `page_agent.js:444-448`: the page menu hard-codes dark colours and a shadow; in the light theme it is a dark slab. Pass the frame's tokens in `menu_op` (`host.rs:558`).
- Good: reduced motion is handled in every stylesheet that animates; focus-visible rings exist on 33 selectors; labels are present on icon buttons.

### 2.12 Performance hot paths

- **POLISH** No `React.memo` anywhere in `src/browser`, and `useOmnibox` lives in `BrowserSurface` (`:316`), so every keystroke in the address bar re-renders the whole frame (sidebar, lists, Settings, chat slots). Move the address bar into its own component that owns `address`/`editing` and reports only `go`, and memo `Sidebar` and `TabStrip`.
- **POLISH** `SearchBox.tsx:~163`: `suggestions()` (instant answers, fuzzy match over the bundled site list, sort) runs on every render of the frame while the list is open, including renders caused by polls and toasts. `useMemo` on (value, pool, history, tabs, bookmarks).
- **POLISH** Three polls while the window is visible: page events every 300 ms (`BrowserSurface.tsx:901`), status every 600 ms (`:601`), shield every 1.5 s (`:552`), each a script round trip into the page. The events poll's effect depends on `tab` and `view?.live` (`:917`), which get new identities on every state event, so the timer is torn down and restarted each time. Events (audit P2) remove all three.
- **POLISH** `host.rs:204-207` + `BrowserSurface.tsx:487`: every state change sends the whole `BrowserView` (all tabs, bookmarks, settings) and replaces it in React. Send patches, or at least keep stable references for unchanged slices.
- **POLISH** `host.rs:500-556`: `after_load` makes up to five blocking script calls of 2 s each per page load on its own thread (menu, cosmetic check, cosmetic, status, scroll). Fold into one `afterLoad` op.
- **POLISH** `commands/browser.rs:409`: `browser_history_search` is a synchronous command taking the global runtime lock; it runs on every keystroke. Make it `async` with `blocking`, or better, stop calling it per keystroke (section 4).

---

## 3. Suggested features and UX ideas (ranked, short)

1. **Link menu with real choices**: Open in new tab / in split / as Glance / in another space. Lens's own strengths, one right-click away (Top 4).
2. **Tab search that is one key away** (Ctrl+Shift+A already exists): make it a centred palette over tabs, history, bookmarks and commands ("mute all", "close duplicates", "new space"), same engine as the address bar.
3. **Undo toasts everywhere**: close tab, remove bookmark, clear list, archive. Lens already has `toastAction` (`BrowserSurface.tsx:215`).
4. **Still frame under overlays** so the page never blinks away while typing (2.9).
5. **Tooltips with keys** ("Reload · Ctrl R"), and Ctrl+/ for the full list.
6. **Private space**: a space with a throwaway profile, a clear mark in the pane, wiped on close.
7. **Sound controls on the tab**: speaker icon when playing, click to mute, "mute other tabs" (needs Top 2).
8. **Back/Forward long-press list**, and Back on a tab opened from a link closes it and returns to the opener (Arc, Android Chrome).
9. **Copy clean link** (Ctrl+Shift+C): strips tracking parameters; also "Copy link to highlight" for selected text.
10. **Bookmark pop on Ctrl+D** with folder picker and "also pin".
11. **Download toast** with Open / Show in folder, and drag a finished file out of the list.
12. **Reader and Summarise from the address bar**: a small "Read" chip when the page is an article (`isPdf`/readable are already known in `status`).
13. **Site search by keyword**: type "yt" + Tab to search YouTube; show the engine as a chip.
14. **Session save**: "Save these tabs as a set" per space, reopen later (Zen workspaces, Edge collections).
15. **Peek for links from other apps** (already planned in the 0.6 audit) once new-window handling exists.
16. **Tab hover card**: title, address, memory, "sleeping since 14:02", a small still. Uses the new HoverTips timing.
17. **Scroll position and form text kept across sleep** (scroll is; add a small form snapshot), plus "this tab was asleep" fade on wake so the reload is explained.
18. **Per-site zoom, sound, JavaScript and pop-ups** in one site card from the sliders button.
19. **Print and Save as PDF** in a page menu (⋯) that also holds Find, Zoom, Reader, Cast to PiP, Save to Shelf. There is no page menu today; everything is a separate toolbar button or a shortcut.
20. **Paste and go / Paste and search** on the address bar and the new-tab box.

---

## 4. Address bar "assumed search": speed and robustness plan

### How it works now (with the in-flight pool change)

1. Each keystroke runs `onChange` (`SearchBox.tsx:~270-278`): it computes the inline completion **synchronously** from open tabs, bookmarks, the bundled site list and whatever history is on hand (the last lookup's 8 rows plus the 200-page pool).
2. Rows are built synchronously by `suggestions(value, …)` (`nav.ts:151-215`). Row 0 (or row 1 under an answer card) is "what Enter does": Go / Search / Ask for typed text plus completion.
3. Two async lookups follow: history after 30 ms (`~144`), engine suggestions after 140 ms (`~156`).
4. Enter (`~238`) acts on the highlighted row, or on the raw text when there are no rows. The UI then sends the **text** to `browser_navigate`, which classifies it again in Rust (`commands/browser.rs:170`, `model.rs:550`).

So Enter itself never waits on the network or on the core; that part is sound. The lag and the wrong targets come from what the synchronous step has to work with, and from a few rules.

### Where it lags or picks the wrong target

| # | Case | Cause | Effect |
| - | ---- | ----- | ------ |
| a | First letter after Ctrl+L / clicking the bar | `next.length <= o.text.length` marks it as deleting (`~274`); the pool is not loaded until the list opens (`~129`) | No completion on the first letter, ever; rows for it come from an empty pool |
| b | A site outside the 200-page pool and the bundled list | Completion only sees history rows already fetched for the *previous* text | Completes one keystroke late, or not at all for a fast typer: Enter searches for "myin" instead of opening myintranet.dev. Slow typing gives a different result than fast typing |
| c | Pointer resting where the list opens | `onMouseEnter` calls `setSel` (`~324`), which now also pins the row by key (`~179`) | Enter opens the hovered row, not what was typed |
| d | IME composition | Enter is not checked for `isComposing` / keyCode 229 (`~238`) | Confirming a Japanese/Chinese/Korean candidate navigates |
| e | `readme.md`, `node.js`, `notes.txt`, `v1.2.3`, `3.14` | Any `word.xx` or dotted digits is an address (`model.ts:89`, `model.rs:600`) | Opens `https://node.js` and lands on an error page |
| f | Plain words that are also sites, never visited | Bundled sites complete inline from 2 letters (`rank.ts:117`) | "target" + Enter opens target.com instead of searching |
| g | `192.168.1.1`, `10.0.0.5:8080`, `nas.local` | Only `localhost` and `127.` get http (`model.ts:88`, `model.rs:576`) | Router and NAS pages fail on https first |
| h | Engine suggestions | No stale guard (`~156`); inserted after the third place row (`nav.ts:211-214`) | Rows below the third shift when they land; an older reply can replace a newer one |
| i | Two classifiers | The UI decides the label, Rust decides the target from the raw text | Any drift between `model.ts:79` and `model.rs:550` makes Enter do something other than the row said |
| j | Whole-frame re-render per key | `useOmnibox` in `BrowserSurface`, no memo (2.12) | Typing feels heavy on slower PCs, worst with many tabs |
| k | Page-focused Ctrl+L | 300 ms poll, no native focus move (2.6) | First letters go to the page |

### Plan

**A. Five small fixes (one PR, pure UI, unit-testable in `omniRank.test.ts` / `browser.test.ts`)**

1. Deleting = `inputType` starts with `delete` or `historyUndo`; complete only for `insertText`; drop the length test (fixes a, paste).
2. Enter, arrows and Tab return early when `e.nativeEvent.isComposing || e.keyCode === 229` (fixes d).
3. Hover gets its own `hovered` state for the highlight colour; only arrow keys change Enter's target. Or ignore `mouseenter` until a real `mousemove` since the list opened (fixes c).
4. Classifier: an address needs a known TLD (bundle the IANA list, about 10 KB, or start with a deny list of file endings: md, js, ts, txt, json, py, rs, css, html, pdf, png, jpg, zip, exe…); dotted digits need exactly four parts each ≤ 255; private ranges (10., 172.16–31., 192.168., 169.254.) and `.local`/`.lan`/`.home.arpa`/`.internal` get http. When unsure, show both rows: the more likely first, the other second (fixes e, g). Mirror in `model.rs` in the same PR.
5. Stale guard for engine replies (same `asked` ref pattern as history), and append engine rows after all place rows so nothing above the fold moves (fixes h).

**B. One local index, ranked synchronously (removes the per-keystroke round trip)**

- Keep the whole history (capped at 5,000 small entries, well under 1 MB) in a module-level store in the frame: load once when the frame starts, refresh on a `lens://browser/history` event after each visit or removal (or re-read when the bar gets focus, if events wait for the audit's P2).
- Precompute per entry: lower-case host without `www.`, address without scheme, title, frecency. A prefix scan of 5,000 strings is far under 1 ms; no debounce, no timer, no IPC.
- `inlineComplete` and `suggestions` read only this store plus tabs and bookmarks. `historySearch` per keystroke goes away (keep the command for the History list).
- One frecency formula (the UI's bucketed one); delete the native one from the lookup path.
- Result: the completion and rows for a keystroke are a pure function of the text and the store, the same whether typed fast or slow (fixes b).

**C. An Enter contract**

- Resolve at key time: on Enter, compute `resolve(inputValue, pickedRowKey)` from the store right then, rather than trusting the last rendered rows. Rendered rows and the resolver share one function, so they cannot disagree.
- Async results (engine suggestions, anything later such as Lens answers) may only **append below** existing rows, are keyed, and can never become the default row or change the completion.
- Send the resolved target to the core, not the text: `navigate({ kind: "url" | "search" | "ask", value })`. Rust validates the scheme and builds the search URL, but does not re-guess (fixes i). Keep `classify_address` for links from outside (`browser_open`).
- Unvisited bundled sites never become the default: they show as the second row ("youtube.com · Tab to go") until picked once, which records a visit (fixes f). A setting can turn the eager behaviour back on.
- Test: a table of (history, keystrokes with timings, late replies) to expected Enter target, run with fake timers; include "reply arrives after Enter" and "reply for older text arrives last".

**D. Feel**

- Move the bar into its own memoised component; `useMemo` the rows; the frame no longer re-renders per key (fixes j).
- On Enter, show the target in the pill and start the loading bar at once (the bar closes at once already, `BrowserSurface.tsx:944-947`; the pill still shows the old page until the core answers).
- Engine suggestions: fire at once for the first two characters, then a trailing 80–100 ms debounce; cache the last ~50 queries so Backspace is instant; nothing is sent for text that reads as an address (already so, `~153`).
- Keep a spare hidden webview warm for the next new tab (audit P4) so Alt+Enter and Ctrl+T + Enter paint sooner.
- Native accelerator keys with a focus hand-off so Ctrl+L, Ctrl+T, Ctrl+K take the very next keystroke (fixes k).

**E. Measure**

- Add to `browser-bench`: keystroke to rows painted (target ≤ 16 ms at 5,000 history entries, 50 tabs), Enter to navigation started (target ≤ 30 ms), and a counter of "Enter target differed from the row shown" that must stay 0 in the timing tests.

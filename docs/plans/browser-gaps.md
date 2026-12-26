# Lens Browser: tab row, first search, address bar, and the gap pass

Asked 2026-12-05 by Campton:
- "For the default tabs experience in Lens browser, have them be as thin as they are in the tabs section in the left pane, but under the address bar ... and make sure that the first thing searched or gone to adds itself as a tab." Then: "its row AND left pane".
- "quicken the assumed search in the top bar, make it more robust, and do a fable assessment and polish pass ... to every aspect of the browser".

Full assessment (read-only Fable pass over the code): [browser-assessment-2026-12-05.md](browser-assessment-2026-12-05.md).

## Done in this batch
- **Tab row + left pane by default.** `appearance.tabRow` (on by default, also for saved settings) adds a 40px row under the address bar with 32px tabs, 14px names and the pane's raised open-tab key. Settings › Appearance › Tab row turns it off. The row leaves out the space switcher when the pane is open, scrolls when full, keeps the open tab in view, and tabs reorder by drag.
- **First search becomes a tab.** `goesToNewTab()` (nav.ts): no tab yet, the new tab page, the pane's Search anything, or Alt/Ctrl+Enter open a tab; Ctrl+L edits the open page in place.
- **Address bar, faster and sturdier.** A 200-page local pool gives rows and inline completion on the first keystroke; replies for older text are dropped (history and engine); the arrow-picked row is kept by key; a list opening under a resting pointer never changes Enter; Enter during IME composition is left to the input method; typing over a selection completes; `readme.md`, `node.js`, `3.14`, `v1.2.3` are searches; 192.168.x, 10.x, 172.16-31.x, `.local`, `.lan` open over http (TS and Rust classifiers mirror each other).
- **Right-click menu** on tabs (pane and row) and folders: duplicate, pin, mute, sleep, copy link, reopen closed tab, close others, close; remove folder (keeps its tabs).
- **Native (assessment top 10 #1, #2, #3, #5):** links that open a new window (target=_blank, window.open, Ctrl+click) become Lens tabs next to their opener, behind on Ctrl+click or when the page opened them on its own (rate limited); playing tabs show the speaker and never sleep while audible; the address, title and history follow in-page navigation (YouTube, GitHub, Gmail); mailto: and tel: go to Windows (rate limited).

## Needs a real-PC check
New-window links in front/behind, YouTube video-to-video address updates, the speaker button and sleep, mailto/tel hand-off, the tab row with many tabs.

## Next batches (from the assessment)
1. Page right-click menu basics (open link in new tab, copy link, save image, search selection).
2. Find in page: count, highlight, F3, focus return. Fullscreen (F11, video fullscreen) and missing Chrome shortcuts.
3. Middle-click on page links (needs an auxclick hook). Sign-in windows that open empty first and `blob:` files are done (docs/LENS_BROWSER.md, New windows); `data:` pages aren't.
4. Back/forward kept across sleep; tracker blocking/https-first applied to open tabs; downloads matched by id.
5. Address bar B/C/D: whole-history local index, an Enter contract that sends the resolved target to the core, memoised bar.
6. Delete a space (with a confirm), sleep from the row's menu, tab search across spaces.

## 2026-12-05 evening: Campton's screenshots + second Fable gap pass (PR 75)

Done:
- Imported tabs were archived within 30 s (never-opened tabs aged from 1970) and clicking one showed a page with TABS at 0. Import stamps them, never-opened tabs never auto-archive, `activate` un-archives, `repair` rescues old imports, the maintenance loop emits after archiving, and `BrowserState::settle()` keeps the on-screen page listed on every emit.
- The pane keeps the open page listed through the find filter and collapsed folders; the count includes pinned tiles; middle-click on a tile closes it.
- The new tab page is its own "New tab" pill in the row; Ctrl+W there closes that page, not the hidden tab; clicking a pane tab closes it.
- "Search anything" opens the new tab page's search. The top left shows only the Lens mark; space names never show another browser ("Imported").
- Top-row icons back to Chrome's size (17px in 34px keys); tiles 9px radius with a clear accent ring when open.

Next (ranked by the Fable pass):
1. Ctrl+J should open Downloads (it opens Lens chat today); move chat to another key.
2. Missing Chrome shortcuts: Ctrl+Shift+R, Ctrl+P, F11, F3/Ctrl+G, Ctrl+PgUp/PgDn, Alt+D/F6, Ctrl+N, Ctrl+Shift+Delete.
3. A bookmark tile opens a new tab even when that page is already open: switch to it.
4. Drag reorder lands off by the number of archived tabs (`dropIndex`, `move_tab`).
5. A pinned tile follows its page when it navigates away: keep the pinned address.
6. Glance and split partner have no clear mark in the pane/row.
7. Address bar keeps the old tab's address while the new tab page is up.
8. Then find in page, page right-click basics, fullscreen, delete a space, back/forward across sleep.

## 2026-12-05 night: gap batch 2

Done: Ctrl+J opens Downloads (Lens chat moved to Ctrl+Shift+L); Ctrl+PgUp/PgDn, Alt+D, F6, F11, Ctrl+Shift+R/Ctrl+F5, Ctrl+Shift+Delete work in the frame and on pages; a bookmark tile switches to its page when it is already open; a tab dragged to the right lands where it was dropped (the old index counted the dragged tab itself); the address bar is empty while the new tab page is up.

Still open: Ctrl+P (needs WebView2 print), F3/Ctrl+G find next, Ctrl+N (one window today), a pinned tile keeping its pinned address, Glance and split marks, then find in page, page right-click basics, delete a space, back/forward across sleep.

## 2026-12-05 late night: Campton's notes from the PC (batch 3)

Done: tabs drag into folders, reorder and split again (Tauri's file-drop handler on the frame's webview was eating HTML drag and drop on Windows); "Search anything" is a real box in the pane; the Library slides down under its button instead of replacing the pane; no "Lens Browser" wordmark under the orb; setup uses the full-fidelity orb (DESIGN.md §2.4 rule); the + sits right after the newest tab; the site mixer shows only when the site has choices or a request; picture in picture shows only while a video plays; window buttons back to 12px and centred; setup and Make it yours offer the tab row under, above or off, and setup's preview draws what the frame really does.

Check on the PC: dragging a tab into a folder and between tabs; F11; the Library drawer with many bookmarks.

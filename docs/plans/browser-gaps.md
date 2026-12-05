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
3. Middle-click on page links (needs an auxclick hook), sign-in popups that need `window.opener`, blob:/data: pages.
4. Back/forward kept across sleep; tracker blocking/https-first applied to open tabs; downloads matched by id.
5. Address bar B/C/D: whole-history local index, an Enter contract that sends the resolved target to the core, memoised bar.
6. Delete a space (with a confirm), sleep from the row's menu, tab search across spaces.

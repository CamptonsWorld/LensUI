# One right-click menu for Lens

> Status: **waves 1–2 merged** (PRs 72, 74, 2026-12-05); **wave 3 built** (branch `claude/project-thread-5fjqh7`). Owner: thread "Build one smart right-click menu for Lens". Handoff at §8.

## 1. Campton's ask (2026-12-05)

"Lens magic right click in the browser opens irrelevant things on non-selected text, and we also need to have regular right click in the browser. We need an all-in-one solution, maybe a lens flyout where it shows the lens icon and the normal right click window all across lens. And it only populates things that make sense in that window when they're clicked on properly."

What was wrong: Lens Browser's right-click showed only Lens Magic rows (Ask about this, Summarise, Explain simply, Translate, Rewrite, Extract, Add to Shelf, Copy as Markdown, Copy into context, Transcribe video, Picture in picture), the same list wherever you clicked, and the browser's own menu (Back, Reload, Copy, Open link in new tab, Save image…) was gone.

## 2. Research: what people expect where

Chrome, Edge, Firefox and Arc agree on one rule: **the menu is about the thing under the pointer**, and the page menu is what's left when nothing else is there.

| Clicked on | Chrome / Edge give | Lens gives (standard) | Lens section |
|---|---|---|---|
| **Selected text** | Copy, Search for "…", Print | Copy · Search the web for "…" | Ask about this · Explain simply · Translate · Summarise · Add to Shelf · Copy as Markdown |
| **Link** | Open in new tab / window, Save link as, Copy link address | Open link in new tab · Copy link address · Save link as… | Peek at link · Add link to Shelf |
| **Image** | Open in new tab, Save image as, Copy image, Copy image address | Open image in new tab · Save image as… · Copy image · Copy image address | Add image to Shelf |
| **Text field** | Undo, Redo, Cut, Copy, Paste, Select all, spelling | Undo · Redo · Cut · Copy · Paste · Select all | Rewrite · Translate (when text is selected) |
| **Video** | Play, Mute, Loop, Show controls, Picture in picture | Play / Pause · Mute / Unmute · Loop · Picture in picture | Transcribe video · YouTube transcript |
| **Page** (nothing else) | Back, Forward, Reload, Save as, Print, Translate, View source, Inspect | Back · Forward · Reload · Find on page… · Print… · Copy page link | Ask about this page · Summarise page · Translate page · Extract… · Add page to Shelf · Copy as Markdown · Copy into context |

Combinations add up in reading order: an image inside a link shows the image rows, then the link rows; selected text inside a link shows the selection rows, then the link rows. A password field shows Paste and Select all only, and no Lens section (Lens never reads a password field).

Left out on purpose: "Open in new window" (Lens Browser is one window with spaces), "Inspect" and "View page source" (developer tools are off in Lens Browser; Shift+right-click still shows the page's own Chromium menu for anyone who needs it), "Cast" and "Send to your devices".

## 3. The menu

- **One menu, two parts.** The standard rows first, in the order every browser uses; then a hairline and the **Lens** section, headed by the Lens mark at hero quality (DESIGN.md P11: `docs/brand/lens-logo-small.svg` as vector, never a CSS look-alike) and the word "Lens". The Lens section only appears when it has a row that fits, and its AI rows only while Lens's AI is on (Settings › Lens Magic).
- **Each row says what it acts on** when it could be read two ways: "Summarise page", "Add link to Shelf", "Copy image address".
- **Looks like Lens's other menus**: a solid matte plate (Obsidian dark, Alabaster light), 12 px corner, hairline border, 5 px padding, rows 28 px with a 7 px corner, 12 px semibold labels, Lucide line icons at 15 px, shortcuts on the right in the muted mono style (`.lens-pan-hint`). Hover and focus are a soft wash, never a glow.
- **Motion** (DESIGN.md §5.0): opens on `--lens-ease-open` over `--lens-dur-pop` (260 ms) from 0.96 scale, 6 px towards the pointer, from the corner it grew out of; closes on `--lens-ease-exit` over `--lens-dur-exit` (150 ms). Transform and opacity only. Reduced motion: instant.
- **Keyboard**: the Menu key or Shift+F10 opens it at the focused element; ↑ ↓ Home End move; Enter picks; Esc closes. Focus goes back where it was.
- **Hold right-click** still starts Magic snip (docs/plans/MAGIC_WAVES.md); a quick right-click is the menu.
- **Shift+right-click** shows the page's own Chromium menu (spelling suggestions, Inspect when developer tools are on).

## 4. How it works

- `src-tauri/src/browser/page_menu.js`: the pure part. `LensPageMenu.read(facts)` turns what was clicked into a context; `LensPageMenu.build(ctx, flags)` returns the standard groups and the Lens rows. No DOM; ASCII only (the parity harness inlines it without a charset). Tested by `src/__tests__/pageMenu.test.ts`.
- `page_agent.js` measures the facts (link, image, video, selection, editable field and its state, back/forward), draws the menu in a closed shadow root and runs the rows a page can run itself: Back, Forward, Reload, Copy, Cut, Undo, Redo, Select all, Print, Play, Mute, Loop, Picture in picture, Copy link address / image address / page link. Everything else goes to Lens through the existing event queue.
- `src/browser/pageMenu.ts` (Lens side): opens links and images in a new tab, Search the web, Save link / image (`browser_save_url`, into Downloads and the downloads list), Copy image (`browser_copy_image`: fetched and decoded by Windows, put on the clipboard as an image), Paste (`browser_paste`: Lens reads the clipboard text and the page inserts it at the remembered caret, firing the page's own paste handling first), Find on page, and the image/link Shelf rows. The AI rows keep their old route (the Ask panel's quick prompts).

## 5. Across Lens (wave 2)

Every Lens window now has the same menu, from the same catalogue (`page_menu.js`), so labels, icons and order match the browser:

- **A text field**: Undo · Redo · Cut · Copy · Paste · Select all, then **Lens** › Add to Shelf when text is selected. Password fields: Paste and Select all only.
- **Selected text**: Copy · Search the web for "…" (opens Lens Browser), then **Lens** › Add to Shelf.
- **Anywhere else**: nothing fits, so nothing opens. Before, an empty spot in Settings or a flyout showed WebView2's own Back / Refresh / Save as / Print, which don't belong in an app. The dev server (port 1420) keeps WebView2's menu there, for Inspect; Shift+right-click always shows it (spelling suggestions).
- **Surfaces with their own menu keep it**: the Dock, the launcher, the desktop row, the Shelf, notifications. They cancel the event first, and the shared menu listens in the bubble phase and steps aside.

How: `src/menu/appMenu.ts` (installed by `main.tsx`; measures the click, decides at once, runs the rows), `src/menu/appMenuModel.ts` (the app's rows from `page_menu.js`), `src/menu/AppMenuView.tsx` (loaded on the first right-click; `.lens-ctx-menu` so it wears the Dock's finish, the Lens mark through `LensMark`). Paste reads the clipboard through Lens (`menu_clipboard_text`) only when picked, then fires the field's own paste handling before inserting at the caret.

Left for later: the AI rows (Rewrite, Explain, Translate) in Lens's windows need Lens Magic to accept a piece of text to work on.

## 5b. The Dock, launcher, desktop row and Shelf (wave 3)

Their menus keep their own rows (they are the "standard" part for that thing) and swap the old **Lens ›** row, which panned sideways into a hidden list, for the same **Lens section** as everywhere else: a hairline, the Lens mark and "Lens", then the item's top Lens rows in place, so you can see them without hovering.

| Right-click | Its own rows | Lens section |
|---|---|---|
| Dock app | windows, Min · Max · Top, New window, Run as administrator, Show in File Explorer, divider, Pin to Dock / Unpin from Dock, Close | the app's Lens rows (Ask about this, Open in Lens Command) |
| Launcher app, file or folder | Open, Run as administrator (apps), Show in File Explorer, Pin to Dock (apps) | the item's Lens rows (for a file: Ask about this, Summarise, Add to Shelf…) |
| Desktop row item | Open, Pin to desktop / Put back in the row, Show in File Explorer | the item's Lens rows |
| Shelf item | Use as context, Copy, Pin, Remove | the item's Lens rows (Ask, Summarise, Explain simply, Translate…) |
| Dock background, Dock folder | Dock settings, size, edge… / Open folder, Remove | none (nothing for Lens to do) |

- At most four Lens rows show; the rest are one **More in Lens…** away (the Magic window). With Lens's AI off, the AI rows drop out and the section disappears when nothing is left.
- Picking a row opens the Magic window for that item and runs it there (unchanged from "Lens ›": same rows, same order, same pre-chosen-row safety).
- Files and folders are new Lens items (`fileItem`, `folderItem`); the backend takes them only with a path and treats them like a file or folder right-clicked in Explorer.
- Pieces: `src/magic/LensSection.tsx` (the section), `src/magic/LensContextMenu.tsx` (Shelf, launcher), `src/dock/LensMenuHost.tsx` (the Dock's seam to Magic), `src/deskrow/DeskRow.tsx`. `LensPan.tsx` and the pan are gone.

## 6. Waves

1. (this) Lens Browser: one context-aware menu with the standard rows and the Lens section.
2. (built) Lens's own windows: the same menu in text fields and on selected text, and no stray WebView2 menu where nothing fits (§5).
3. (built) The Dock, launcher, desktop row and Shelf menus in the same shape (§5b).
3b. AI rows (Rewrite, Explain, Translate) in Lens windows' text fields once Lens Magic takes text.
4. Spelling suggestions inside the Lens menu for text fields (WebView2's spellcheck through `ContextMenuRequested`), so Shift+right-click is never needed.

## 7. Tests and proof

- `src/__tests__/pageMenu.test.ts`: every kind of click gets the rows that fit and nothing else (unselected text gets the page menu, not Summarise), combinations, password fields, AI off, order.
- `tools/parity/browser/page-menu.mjs`: the real tab script in Chromium, real right-clicks on text, a selection, a link, an image, a field, a video and empty page; checks the rows and that Copy, Select all, Back and Paste work; screenshots dark and light.
- Before/after sheet: `docs/screenshots/page-menu-before-after.png`.
- Wave 2: `src/__tests__/appMenu.test.ts`; `tools/parity/appmenu/shoot.mjs` in the real frontend (a field with and without a selection, Paste, Select all by keyboard, selected text, Esc, empty space opens nothing, the Dock keeps its own menu), dark and light.
- 2026-12-07 fix (Campton: no menu on selected text in Lens Browser, Windows build): the page's own menu is cancelled only once Lens's menu is showing, so a click that breaks the menu still gets a menu, and the reason is kept (`menuStatus().error`); a blur or resize in the first 300 ms after opening (Lens or Windows settling) no longer closes it; on Trusted Types sites (YouTube, Google) the menu and the Magic snip flyout build their markup without innerHTML, so they show there too. Lens's selection bar still shows on Lens Browser pages (0.7.0, Campton 2026-12-09). Checked in `page-menu.mjs`.
- 2026-12-07 Trusted Types (found by the YouTube orb thread, PR 132): YouTube and other sites that enforce `require-trusted-types-for 'script'` make any `innerHTML` write throw, so the menu and the Magic snip flyout never showed there. `page_agent.js` now builds its markup with `setMarkup` (createElement, no innerHTML). `page-menu.mjs` checks the menu and a hold-to-snip on a page that enforces Trusted Types.
- Not yet run on a real PC: Copy image (Windows decoder), Save link / image into Downloads, Paste.

## 8. Handoff

Done: waves 1–3 as above. Open: the real-PC check (§7), waves 3b and 4.

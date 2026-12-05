# One right-click menu for Lens

> Status: **wave 1 built** (branch `claude/project-thread-5fjqh7`). Owner: thread "Build one smart right-click menu for Lens". Handoff at §8.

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

Lens's own surfaces already share `LensContextMenu` (Shelf items, `src/magic/LensContextMenu.tsx`) and the Dock and desktop have their own menus. Wave 2 gives them the same shape: item rows, a hairline, the Lens section with the mark (in place of "Lens ›" panning), built from one catalogue so the labels, icons and order match the browser. First: text fields in Lens's own windows (Settings search, Ask Lens, Notes) get Cut/Copy/Paste/Select all plus Rewrite, then the Dock, the desktop row and the Shelf.

## 6. Waves

1. (this) Lens Browser: one context-aware menu with the standard rows and the Lens section.
2. Lens's own windows: the same menu for text fields, Shelf items, Dock icons and the desktop row (§5).
3. Spelling suggestions inside the Lens menu for text fields (WebView2's spellcheck through `ContextMenuRequested`), so Shift+right-click is never needed.

## 7. Tests and proof

- `src/__tests__/pageMenu.test.ts`: every kind of click gets the rows that fit and nothing else (unselected text gets the page menu, not Summarise), combinations, password fields, AI off, order.
- `tools/parity/browser/page-menu.mjs`: the real tab script in Chromium, real right-clicks on text, a selection, a link, an image, a field, a video and empty page; checks the rows and that Copy, Select all, Back and Paste work; screenshots dark and light.
- Before/after sheet: `docs/screenshots/page-menu-before-after.png`.
- Not yet run on a real PC: Copy image (Windows decoder), Save link / image into Downloads, Paste.

## 8. Handoff

Done: wave 1 as above. Open: the real-PC check (§7), waves 2–3.

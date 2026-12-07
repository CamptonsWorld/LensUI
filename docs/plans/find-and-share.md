# Find and share in Lens Browser: study plan

Status: **building wave 1** (branch `gaps/find-share`, not yet a PR) · Owner thread: Lens Browser "missing features" wave (gap pass 2)

## The ask

Campton, 2026-12-06: "research the feature set of every single browser out there and distill down the missing features that we don't have already, build them out, polish them, UX, UI wave"

This plan covers six rows of that research (`/mnt/project-files/browser-gaps-2/research.md`, rows #2, #6, #12, #13, #17 and #18): find in page done properly, Ctrl+P, Copy link to highlight, Open link in split view, a QR code for the page, and paste and go.

## What it's for

Someone reading a long page wants to find a word and see every place it turns up, not jump blindly with each key they type. Then they want to share exactly what they found: a link that opens at the sentence, the page on their phone with no account, or the link they copied in a new tab in one move. Every other browser has done these for years. Lens didn't, and their absence is felt every day.

## Research

What the big browsers ship (sources in research.md §1: TechCrunch, the Google, Edge and Vivaldi blogs, Firefox's 2025 recap, WebKit release notes):

| Feature | Chrome / Edge | Firefox | Safari | Arc / Vivaldi / Zen | Lens before |
|---|---|---|---|---|---|
| Find in page | Count "3/12", every match highlighted (yellow), current one orange, Enter / F3 / Ctrl+G, Shift for previous, Esc closes and leaves the match selected | Same, plus Match case, Whole words, Highlight all toggle | Same, plus "Done" | Same (Chromium) | `window.find` on every key: jumped to the next match while you typed, no count of where you were, nothing highlighted, no F3 |
| Ask the page when find fails | Gemini "ask about this page" | none | none | Arc Max "Ask on Page" | a chip, but on a count that was often wrong |
| Ctrl+P | print preview | yes | yes | yes | "Print…" in the right-click menu only |
| Copy link to highlight | yes (text fragments) | yes, since 131 | yes (opens them) | Chromium ones yes | no `#:~:text=` anywhere |
| Open link in split view | Chrome 2025 split view | n/a | n/a | Vivaldi "Open link as tiled tab", Arc, Zen | split only by dragging a tab or Ctrl+Shift+S |
| QR code for this page | address bar and page menu | none | Share sheet | none | none |
| Paste and go / search | address bar menu, Ctrl+Shift+V | yes | yes | yes | no address bar menu at all |

What we learned:

- **The CSS Custom Highlight API** (`CSS.highlights`, `::highlight()`, Chromium 105+, so every WebView2 Lens runs on) paints ranges without touching the DOM. Wrapping matches in `<mark>` (what most find extensions do) breaks React and Vue pages that diff their own DOM; highlights don't. MDN: [CSS Custom Highlight API](https://developer.mozilla.org/docs/Web/API/CSS_Custom_Highlight_API).
- **Text fragments** ([WICG spec](https://wicg.github.io/scroll-to-text-fragment/)): `#:~:text=[prefix-,]start[,end][,-suffix]`. Matching is case-insensitive over rendered text, on word boundaries, and the prefix must sit in the same block as the words. `-`, `,` and `&` are syntax, so they're percent-encoded. Chrome's own generator adds context words only when the words aren't unique; we do the same.
- **QR encoders**: [Nayuki's QR Code generator](https://github.com/nayuki/QR-Code-generator) is MIT, one TypeScript file, no dependencies, and is the reference implementation many others test against. `qrcode-generator` (MIT) was the research's suggestion; Nayuki's is typed and smaller to read. Vendored, not an npm dependency (the repo has none for QR).
- **Native WebView2 find** (`ICoreWebView2Find`, 2024) would also cover iframes, but it needs a Windows build to try and shows its own UI. The page script covers the main frame now and is testable headless.

## Gaps filled

What the ask didn't say that the features need:

- **Find keeps up with the page.** A page that changes under an open find bar (infinite scroll, a chat) is walked again on the next step, and stepping carries on from the match you were on.
- **Hidden text doesn't count.** Only rendered text is searched (`checkVisibility`); script, style, form controls and Lens's own menu are skipped. A match never runs across a block boundary (Chrome's rule), but does run across inline tags (`<b>`, links).
- **Typing doesn't jump.** Refining picks the first match at or below the top of the window, so the page stays where you're reading.
- **Big pages stay quick.** At most 1000 matches are highlighted ("1 of 1000+"), and the walk stops at 60,000 text nodes.
- **Closing** clears every highlight, leaves the current match selected (Ctrl+C copies it, as in Chrome) and gives the page the keyboard back.
- **Another tab or page** closes the find bar (its highlights went with the old page).
- **Ctrl+P** works whether the page or Lens's frame has the keyboard.
- **Copy link to highlight** only appears on web pages (not file pages or Lens's own windows), and Lens shows "Link to highlight copied." The link keeps the page's own `#anchor`.
- **Open link in split view** opens the link as a new tab in the background and splits it beside the page you're on; a link that isn't a web address doesn't get the row.
- **The QR code** is black on white with the standard quiet zone in every theme, so phone cameras read it. An address too long for a comfortable code says so instead. Save writes `QR code <site>.svg` into Downloads and lists it with the downloads; Copy image puts a PNG on the clipboard.
- **Paste and go** reads the clipboard through Lens (`menu_clipboard_text`, as the menus' Paste does), and says "Paste and search" when the clipboard holds words rather than an address. Password, read-only and ordinary fields never get it.
- **AI tiers.** Everything here is No AI. "Ask about this page" shows only while Lens Magic is on.
- **Reduced motion.** The find bar and QR pop-out glide in on the open tokens and are instant with reduced motion (`glideIn`). Find scrolls instantly, as every browser does.
- **Safety.** Nothing leaves the PC. The page script only paints; it never changes the page's DOM except for one `<style>` for the highlight colours, as ad blocking does.

Suggestions for later: Whole words; a QR button in the address bar while editing (Chrome's spot; left out for now so the bar stays calm); "Save as PDF" (`PrintToPdf`, native); find inside iframes with `ICoreWebView2Find`; stacked and grid split.

## Design

Checked against DESIGN.md §8 and VOICE_AND_STYLE.md §2, §3, §6, §8.

- **Find bar** (`FindBar.tsx`): the existing bar under the toolbar. Left to right: the box, the count in tabular mono ("3 of 12", "No matches", "1 of 1000+"), "Ask about this page" when nothing matched and Lens Magic is on, Match case (a pressed-in toggle, `aria-pressed`), a hairline, previous, next, close. Every key declares a press weight. Highlights are Chrome's own colours, so pages read the same as anywhere else: every match soft yellow, the current one orange.
- **QR pop-out** (`QrPopover.tsx`): 248 px wide, top right of the page, the solid elevated surface with a hairline border and a 12 px corner (flat matte: no shadow, no blur). The code on a white tile, the site in mono under it, then Copy image and Save as raised keys. It grows from the top right corner; Esc, × or a click outside closes it. The page is a native view drawn above the frame, so a still of the page stands in while the pop-out shows (`pageStill`).
- **Menus**: the new rows use the menu catalogue's shape (`page_menu.js`) and Lucide line icons (highlighter, columns-2, qr-code). Copy link to highlight sits after Copy, Open link in split view after Open link in new tab, QR code for this page after Copy page link, Paste and go after Paste with its shortcut on the right.
- **Words**: sentence case, no exclamation marks, no em dashes. "Saved to Downloads." (the voice table's line), "QR code copied.", "Link to highlight copied.", "This address is too long for a QR code."

Screenshots (dark, deviceScaleFactor 2) in `/mnt/project-files/browser-gaps-2/shots/`: `find-bar-dark.png`, `find-none-dark.png`, `find-highlights-dark.png`, `find-far-dark.png`, `find-qr-dark.png`, `find-address-menu-dark.png`, `menu-page-dark.png`, `menu-selection-dark.png`, `menu-link-dark.png`.

## How it works

- `src-tauri/src/browser/page_find.js` (pure, ASCII, bun-tested): `search(chunks, query, { matchCase })` over text nodes with block boundaries, returning [node, offset] pairs; `step` and `label`. Injected in the tab script before the page agent (`host.rs` `PAGE_FIND_LOGIC`).
- `page_agent.js` `find`: walks visible text, builds Ranges, paints `lens-find` and `lens-find-current` with `CSS.highlights`, reveals the current match, watches for changes; `print` op; Ctrl+P handled in the page; F3, Shift+F3, Ctrl+G, Ctrl+Shift+G forwarded to Lens.
- `browser_find` gains `step`, `matchCase`, `clear`, `select`; new `browser_print`. `browser_save_texts` also takes `.svg`.
- `page_menu.js`: the new rows, and `textFragment({ url, text, before, after, page })`, the fragment builder (pure, bun-tested). The page agent gives it the words around the selection inside their block and the page's text.
- `src/browser/pageMenu.ts`: `open_link_split`, `qr_code`, `copied_highlight`. `BrowserSurface.tsx` opens the background tab and calls `split("with", …)` (split.ts machinery).
- `src/browser/qr.ts` wraps the vendored encoder (`src/browser/vendor/qrcodegen.ts`, MIT notice kept).
- `src/browser/addressMenu.ts`: the address bar's and new-tab box's right-click menu (Lens's field menu from `src/menu`, with `paste_go`) and Ctrl+Shift+V. `openAppMenu` takes caller rows and an `onClose`.

## Waves

1. **(this branch)** All six rows above, tests, parity script, screenshots, guide entry.
2. Whole words, a QR button in the address bar, Save as PDF (native), find in iframes (native find), stacked split. Needs a Windows build.

## Decisions

- 2026-12-06: page-script find with the CSS Custom Highlight API rather than native `ICoreWebView2Find`: testable headless, no DOM changes, Lens's own bar. Native can come later for iframes.
- 2026-12-06: Chrome's highlight colours in pages, not Lens's accent: pages should read the same in Lens as anywhere else, and the accent is for Lens's chrome.
- 2026-12-06: Enter with nothing found and Lens Magic on asks Lens about the page (the chip already showed ⏎).
- 2026-12-06: the find bar closes on another tab or page instead of keeping a query per tab.
- 2026-12-06: Nayuki's encoder, vendored. No npm dependency.
- 2026-12-06: the tab script's size budget in `browser/tests.rs` goes from 200 KB to 220 KB (it's 206 KB with find and text fragments).
- **Open:** a QR button in the address bar (Chrome has one while you edit); Whole words.

## Proof

- `src/__tests__/findAndShare.test.ts`: the matcher (case, white space, inline tags, block boundaries, cap, wrap, label), the fragment builder (unique, prefix, suffix, long passages, escaping, anchors), the QR code (version and size, finder squares, timing lines, quiet zone, black on white), Paste and go (address or words, menu rows).
- `src/__tests__/pageMenu.test.ts`: the new rows, where they appear and don't, and Lens's handling of them.
- `cargo test --lib -- media_dl browser::tests`: passes (`.svg` saves, tab script size).
- `tools/parity/browser/find-share.mjs` (23 checks, real Chromium): counts, highlight sets, no DOM changes, step and wrap, scroll, Match case, refine, a changing page, close leaves the match selected; the frame's "3 of 12", "No matches" with Ask, the QR pop-out and Esc, the address bar's Paste and go.
- `tools/parity/browser/page-menu.mjs` (24 checks): the new rows, Copy link to highlight copies `https://menu.test/#:~:text=Right%2Dclicking…`, Open link in split view reaches Lens.
- **Not yet checked on a real PC:** Ctrl+P's print preview in WebView2 (from the page and from the frame); F3 and Ctrl+G reaching Lens from a page; Copy image's PNG on the Windows clipboard from the frame; Save writing the .svg into Downloads; Open link in split view end to end; the address bar menu over a live page (the page hides and a still stands in); focus going back to the page after Esc.

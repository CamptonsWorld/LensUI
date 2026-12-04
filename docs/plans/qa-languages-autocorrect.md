# Study plan: QA crawl, languages and autocorrect

Campton's notes, 3 December 2026 ("Setup Process, QA Testing Environment"):

1. Every button, window and feature looked at, clicked and tested.
2. Every quick-win language on the website and in all of Lens, when convenient.
3. Autocorrect options like Word has, across Lens and Lens Browser, matching Word in quality and ease.

Website-only visual fixes from the same notes live in their own thread. This file is kept current
as the work moves; the handoff for the next session is [`docs/handoff/qa-languages-autocorrect.md`](../handoff/qa-languages-autocorrect.md).

Rules this work keeps: CAMPTON_PHILOSOPHY.md §12 (plan first), DESIGN.md §9 (QA gate) and §9.6
(frugal CI: heavy runs only with the `ready` label), VOICE_AND_STYLE.md for every word, and the
Fable pass on main (it refactors in chunks, so this work touches as few big files as it can and
batches its merges).

## 1. The QA crawl: every window, every control

### What existed

- `tests/e2e/*.mjs`: real-Windows checks (start-up, switch, snip, multidock), Windows CI only.
- `tools/robust/*.mjs`: targeted checks on the real frontend with Tauri mocked (dock layout, flyout
  close, theme switch, dock keys). Each checks one thing someone thought to check.
- `settings-apply.mjs` (in PR 2, not merged yet): Dock & Bar controls change the real Dock.
- DESIGN.md §9/§10: the manual checklist and the feature test pass, page by page.

`tools/hyper/run.mjs` (the hyper suite) flips every Settings switch and opens every surface, but
nothing walked every window and pressed everything, so a button that throws, a page that crashes or
a control that does nothing was only found by Campton.

### What it is

`tools/qa/crawl.mjs` opens every surface listed in `src/main.tsx` (so a new window is crawled
without a list to keep) in the robustness harness and presses everything: buttons, tabs, switches,
menu items, links, checkboxes, selects, sliders, text boxes. It walks depth first, so what a press
reveals (a Settings page, a menu, the next setup step) is pressed before it moves on.

For each press it records a crash (the "This part of Lens hit a problem" card, or a reload), an
error (exception, console.error, failed request, unhandled rejection), a control that did nothing
(no change on screen, no call to Lens, nothing opened; hover effects are excluded), and controls with
no screen-reader name.

Crashes and errors fail the run unless `tools/qa/known.json` lists them with a reason. Dead and
unnamed controls are a list for a person, because some controls do nothing in the harness on purpose.

Output: `tools/qa/out/report.md` and `report.json`; `--shots` adds a screenshot per window.

### Waves

- [x] 1a. Crawler, depth first, hover-aware "did nothing" check, known-problems list.
- [x] 1b. First full run (39 windows, 2,156 presses, 0 crashes): 2 errors, both harness gaps (commands the mock answered with null); mocked. Re-run of Dock and Settings: clean. Light-look run is nightly.
- [x] 1c. Nothing real to fix in the first run. Open items from its report: controls that did nothing (Lens Studio window buttons and scene list, Dashboard "Glance", Command's Shelf select, Tester Hub tabs) need a look on a real PC; windows that draw nothing at rest in the harness (approval, magic, notifications, now playing, pet, presence, snip, wallpaper) need seeded state to be crawled.
- [x] 1d. CI: robustness-job step on `ready` PRs (60 s per window) and nightly (240 s, dark and light).
- [ ] 1e. Setup walk: every path through first-run setup (each choice on each step) as its own job.
- [ ] 1f. Real-Windows follow-up: extend `settings-apply.mjs` page by page (DESIGN.md §10 scope) once PR 2 lands.

What the crawl cannot see: real Windows behaviour (window placement, taskbar, DWM), so it pairs with
the Windows E2E checks instead of replacing them.

## 2. Languages

### What existed

`src/i18n/` is a tiny dictionary layer (`useT`, `{name}` placeholders, English fallback) with drafts
for Spanish and German, a picker in Settings › Accessibility, and `EXTRACTION.md` listing about 90
Top Bar, Dock and Quick Settings strings. Almost nothing calls `t()` yet, so changing the language
changes almost nothing. The website (`tools/site/`) is English only.

### Quick-win languages

Left-to-right, large Windows user bases, fonts Windows already has, and plural rules a flat
dictionary can cope with:

| Code | Language | Notes |
| :--- | :--- | :--- |
| es | Español | draft exists |
| de | Deutsch | draft exists; long words, check widths |
| fr | Français | |
| pt-BR | Português (Brasil) | |
| it | Italiano | |
| nl | Nederlands | |
| pl | Polski | three plural forms: avoid counts in strings |
| tr | Türkçe | dotted/dotless i: never uppercase with CSS for Turkish |
| ja | 日本語 | no spaces: avoid joining strings |
| ko | 한국어 | |
| zh-CN | 简体中文 | |

Arabic and Hebrew need right-to-left layout everywhere, so they are not quick wins (later wave).

### How

- Every translation is marked draft until a speaker reviews it (the picker already says "(draft)").
- Strings move to `t()` window by window, starting with what a person sees first: setup, Top Bar,
  Dock, Quick Settings, Settings navigation and page titles, then Lens Magic and Lens Browser chrome.
- A check (`tools/i18n/check.mjs`) fails when a locale has a key English does not, a placeholder is
  missing, or a string is over 1.6 times the English length in a tight spot (Top Bar, Dock menus).
- The QA crawl runs once per language (`--locale`) and reports text that overflows its box.
- Website: a language menu in the footer, a translated copy per language built by `tools/site/build.mjs`
  from the same dictionary shape, and `hreflang` links. After the website thread merges, to avoid conflicts.

### Waves

- [x] 2a. 11 languages in the picker; `src/i18n` loads one language per window on demand and takes English text as keys; `tools/i18n/extract.mjs` + `check.mjs`; about 556 strings each (drafts by Claude, not yet checked by speakers).
- [~] 2b. Settings navigation, page headers and every Row/Section/Toggle/Select label translate. Still to wire: setup, Top Bar, Dock, Quick Settings (their slug keys are translated already), and Settings cards in src/components that don't use the building blocks.
- [ ] 2c. Website language menu and translated pages.
- [ ] 2d. Lens Magic, Lens Browser chrome, the rest of Settings.

## 3. Autocorrect like Word

### What Word does (the bar to match)

File › Options › Proofing › AutoCorrect Options:

- Correct TWo INitial CApitals; capitalize the first letter of sentences; capitalize names of days;
  correct accidental use of cAPS LOCK.
- Replace text as you type: a long built-in list (teh → the, adn → and, (c) → ©, (tm) → ™, --> → →)
  plus your own entries.
- Exceptions: abbreviations that do not end a sentence (e.g., approx., Mr.), and INitial CAps words.
- AutoFormat as you type: "straight quotes" with “smart quotes”, fractions (1/2 → ½), hyphens with
  dashes (-- → —), ordinals.
- Undo: Ctrl+Z right after a correction puts back what you typed. Word also learns: undo a correction
  of the same word twice and it stops.
- Spelling: red squiggle and suggestions on right-click.

### How Lens matches it

- `src/autocorrect/engine.ts`: pure, tested rules (no DOM). Input: the text before the caret and the
  character just typed. Output: the replacement, if any, and what to put back on undo.
- `src/autocorrect/attach.ts`: listens on text boxes in every Lens window (one call in `main.tsx`).
  Corrects when a word ends (space, punctuation, Enter). Ctrl+Z or Backspace right after puts it back.
  Skips passwords, addresses, code, search boxes and anything marked `data-autocorrect="off"`.
- Lens Browser: the same engine built into one script, injected into each tab when the setting is on
  (like the page agent in `src-tauri/src/browser/host.rs`). Skips sites that do their own correcting
  (Google Docs, Word on the web), code editors (CodeMirror, Monaco) and password fields.
- Spelling: WebView2's own spell check stays on for text boxes; Lens's right-click menu shows its
  suggestions.
- Settings › Time & Language › Typing: the same options as Word's dialog, with the replace list
  (add, edit, remove, search) and the exceptions. Off switches per option; on by default for
  capitals, replacements and smart quotes.
- English list first (about 400 entries from common-typo data), then the quick-win languages.

### Waves

- [x] 3a. Engine and tests (rules, 371-entry list, exceptions, undo, learn after two undos).
- [x] 3b. On in every Lens window; Settings › Time & Language › Typing.
- [x] 3c. Lens Browser tabs get the script when the switch is on (new tabs pick up changes); skip list; `tools/robust/autocorrect.mjs`.
- [ ] 3d. Right-click spelling suggestions in Lens's own menus; Word-parity check list run by hand (DESIGN.md §10 line) and per-language lists.

## Log

- 2026-12-03: plan written; crawler built (`tools/qa/crawl.mjs`), first full run, CI step. Autocorrect waves 3a to 3c done. Languages 2a done, 2b started.

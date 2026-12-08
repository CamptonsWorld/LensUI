# Languages in Lens Browser: learn while you browse, translate pages

Status: wave 1 built and Fable pass done (this PR) · Owner thread: "Add language learning and close browser gaps" (2026-12-06)

## The ask

Campton, 2026-12-06:

> deep research and look around for a language learning mode where people can change not only
> entire pages to other languages, but also only some of the words, and then with highlight features
> like this feature from a Google extension, or rather an extension found within Chrome, for people
> to learn languages and multi-language support, and have this within the settings wheel and not
> immediately apparent within our buttons that we currently have. But yeah, let's build out this
> feature with a Fable Pass on it there.

So: whole pages *and* a few words, highlights and a hover card like Toucan (the Chrome extension),
many languages, and it lives in Lens Browser's Settings (the gear), not on the toolbar.

## Research

Full report with sources: `/mnt/project-files/language-learning/research.md`. What shaped the build:

- **Toucan** (Babbel) swaps a handful of words per page into the language you're learning. Density
  goes from "Less" (about 5 to 7 words an article) to "Many"; there is a level; a checkmark marks a
  word learnt so it stops swapping. The hover card has the original word, pronunciation, save and
  settings. Pause per site. Its store listing says it collects website content: a local-only Lens
  beats that outright.
- **Peers:** Immersive Translate (side by side paragraphs is its default), Language Reactor (dual
  subtitles), Readlang and LingQ (click a word, save, review), Migaku (word status colours), Mate,
  and the browsers' own translators (Edge, Firefox's on-device Bergamot, Safari, Chrome's Translator
  API). Anki uses SM-2 and, since 23.10, FSRS for review.
- **The browser's Translator API isn't in WebView2** (Edge 148 has it for sites and extensions; a
  WebView2 issue reports it missing, and Edge's own translate is off in WebView2). Lens checks for
  it at run time and uses it when it appears, but can't rely on it.
- **Best on-device route: Bergamot** (Firefox Translations' engine, MPL-2.0), native in Rust, about
  17 MB per language direction, pivot through English, fastText (917 KB) for detection. A local LLM
  through Ollama is the fallback. NLLB is non-commercial only: avoid.
- **Pitfall that matters most:** wrapping or moving text nodes crashes React sites (the known Google
  Translate bug). Change text in place, skip inputs, editable areas and code, respect
  `translate="no"`, translate what's on screen first. Status colours must not rely on red/green.
- **Pronunciation offline:** Windows ships offline voices for many languages; `speechSynthesis`
  uses them. Wiktionary data (kaikki.org, CC BY-SA) has IPA and meanings for a later dictionary pack.

## What Lens does (wave 1, built)

Settings › Languages, between Accessibility and Lens on pages. No toolbar button.

**Learn a language**
- *Learn words while you browse* (off by default). On English pages a few words switch to the
  language you're learning: Spanish, French, German, Italian, Portuguese, Dutch, Polish, Turkish,
  Japanese, Korean or Chinese.
- *Level*: First words, Everyday, Stretch (three tiers of a 124-word starter list,
  `tools/learn/glossary.json`). *How many words*: A few, Some, Lots (about one in 70, 35 or 16,
  never two within 5 words, a word at most 3 times a page, 400 a page at most). The same words swap
  on every visit (a hash of the page and the text, not random).
- *Mark switched words*: dotted underline in the accent colour, a tint, or nothing.
- **The card**: point at a switched word. It shows the word, "Spanish for **morning**", and keys:
  Hear it (a Windows voice for that language, only when one exists), Save, I know it. A click on the
  word flips it to English and back, like a flash card. I know it puts that word back to English
  everywhere and stops it swapping. From the keyboard: `Alt+Shift+L` steps through the switched
  words and opens each card with the focus on its keys; `Tab` moves between them, `Esc` closes.
- *Your words*: saved words list with Remove, Show all, and Save as CSV into Downloads (Anki and
  Quizlet import it). *Words you know*: a count and Start over.
- *Not on these sites*: hosts where nothing switches or translates.

**Translate pages**
- *Pages in other languages*: Never, Offer (default), Always. Offer shows a small note at the
  bottom right of the page: "This page is in French." Translate to English · Never translate
  French · ✕. Closing it means no for that page.
- *Translate into*: your Windows language or any of the 12.
- *Show translations*: In place (text swapped, Show original undoes it) or Side by side (each
  paragraph keeps its words and gets its translation underneath, in a line with an accent rule).
- *Who translates*: Best available, This PC only, Lens Magic. Best available uses the page
  engine's own translator if WebView2 ever has one, otherwise Lens Magic with a local model first
  (the music lyric translator's rule). A cloud AI set to "Ask each time" is never used from a page:
  the note says how to allow it instead.
- The right-click "Translate page" now translates the page in place instead of opening the chat.

## How it's built

| Part | File |
|---|---|
| Starter word list (source) and its build | `tools/learn/glossary.json`, `tools/learn/build.mjs` (`--check` for CI) |
| Pure logic: tokenising, picking, case, language detection, prompt/reply, CSV | `src-tauri/src/browser/learn_logic.js` (`LensLearn`) |
| Built word list (tests and the real-browser check) | `src-tauri/src/browser/learn_words.js` (`LensLearnWords`) |
| The words a page gets: one language, up to its level, with the settings | `page_words` in `src-tauri/src/browser/learn.rs` |
| Page side: swaps, highlight, card, note, whole-page translation | `src-tauri/src/browser/learn_page.js` |
| One-time learn port, `learn` and `learnStatus` ops | `src-tauri/src/browser/page_agent.js` |
| Settings struct, repair, what the page gets | `src-tauri/src/browser/learn.rs`, field `learn` in `prefs.rs` |
| Handing settings to pages, script order | `host.rs` (`menu_op`, `page_agent_script`) |
| Reply to the page | `browser_learn` in `src-tauri/src/commands/browser.rs` |
| Frame: checks requests, asks Lens Magic, saves words | `src/browser/learn.ts`, `src/ai/askText.ts`, `BrowserSurface.tsx` |
| Settings pane | `LanguagesPane` in `src/browser/settings/SettingsPage.tsx`, lists in `panes.ts` |

- **No elements wrapped.** Swapped words are written into the text node itself
  (`CharacterData.data`, the native setter taken before page scripts run) and marked with the CSS
  Custom Highlight API (`::highlight(lens-learn)`). The card finds the word under the pointer with
  `caretRangeFromPoint`. A MutationObserver notices when a page rewrites text Lens changed, forgets
  it and looks again (tested with a page that rewrites its paragraph every 400 ms).
- **Lens's own UI** (card, note, side-by-side lines) sits in closed shadow roots, like the
  right-click menu; tooltips are never native titles.
- **The request path.** The page queues `learn_translate` / `learn_save` / `learn_known` /
  `learn_never` through the page agent's event queue (20 KB each); the frame checks every field
  (`learn.ts`), runs one translation at a time, retries a broken reply once, and answers with
  `browser_learn`. Batches are at most 40 strings or 5,000 characters; a text longer than that
  stays as it is.
- **The key.** A page can call `__lensAgent.run` itself, so language-learning settings, replies
  and actions count only with a key Lens makes when it starts and writes into the tab script
  (`learn::page_key`, `LEARN_KEY` in `page_agent.js`). Without it a page can't turn translation on
  for itself or answer for Lens. The frame also keeps words only while learning is on.

## Proof

- `bun test src/__tests__/learn.test.ts`: 24 tests (word list shape and ASCII, levels, picking is
  stable and spaced, density order, known words, per-word cap, capitals, language detection for 7
  languages, batching, prompt and reply parsing, every request check, save/know/never, the Lens
  Magic round trip with a retry, CSV, the Settings pane and the port wiring; since the Fable pass
  also verbs and names left alone, each language's column in its own script, long texts, the
  key, and settings that are off).
- `node tools/parity/browser/learn.mjs` (real Chromium, the tab script as Lens injects it): 23
  checks in dark and light (off by default; words switch in place with a highlight and no element
  added; code and inputs untouched; card by pointer; click flips; closed shadow root; turning off
  restores the page exactly; French page gets the note; Lens Magic request goes fr → en; in place
  translation and Show original; side by side; a page that rewrites its own text keeps running;
  since the Fable pass also a page without the key, the keyboard path, the card in a small window,
  I know it, removed text, asking twice, and a long page translated as it scrolls).
- Rust: `learn::tests` (defaults, repair, saved pages never reach pages, pages get only the
  language being learnt, the key, old files load).
- Screenshots: `/mnt/project-files/language-learning/shots/` (before/after article, card, note,
  translated, side by side, dark and light) and the Settings pane
  (`tools/parity/browser/shots/obsidian-settings-languages.png`).

**Not yet checked on a real PC:** WebView2's highlight rendering and `caretRangeFromPoint` on
Windows (both Chromium features, expected to match), Windows voices for Hear it, and a real Lens
Magic local model translating a long page.

## Decisions

- Off by default; no toolbar button (Campton: "within the settings wheel").
- Offer is the default for foreign pages, and the note only shows when something can translate.
- Word swaps never need a model or the network. Whole pages prefer on this PC (Lens Magic local).
- Starter list translations are Claude drafts, marked as such in `glossary.json` until a native
  speaker checks them.

## Next waves

0. **Lighter tab script**: the tab script is about 281 KB with Languages, find and tab tools (budget 290 KB in
   `browser/tests.rs`). Compact the scripts when `page_agent_script` composes them (comments and indentation are
   about 40 KB), and inject `learn_page.js` only once Languages turns something on.

1. **Bergamot on this PC** (research's top recommendation): native engine in Rust, models
   downloaded per language pair on demand (about 17 MB each), fastText detection, and word swaps on
   non-English pages and beyond the starter list (context-aware words).
2. **Review**: a short daily quiz from Your words with FSRS spacing, the card's "Quiz me", and an
   Anki-ready deck export (.apkg).
3. **Select to translate**: select a phrase, a small Translate chip with the same card.
4. **Dictionary packs**: IPA, meanings and example sentences from Wiktionary (kaikki.org, credited).
5. **Video**: dual subtitles on YouTube using the transcript code already in Lens.
6. A switched word can't carry a `lang` of its own (nothing wraps it), so a screen reader says it
   in the page's voice. Worth revisiting if the Highlight API ever takes a language.
7. New text that arrives after a page was translated (endless scroll) stays in its own language
   until Translate is asked again.

## Fable pass (2026-12-06)

A quality pass over wave 1: no new features, the in-place design kept.

**Which words switch**
- Words that are also everyday verbs ("book a demo", "train your team", "shop now") switch only
  after a word like the, a, my or of (`guard` in `glossary.json`). Names stay as they are: a
  capital mid-sentence or before another capital ("Apple", "Red Hat"). So do web addresses,
  e-mail addresses and joined words ("book.com", "e-book", "man-made"), words with accents
  ("café" no longer splits), and passages marked as another language.
- Word list: French room is "pièce" (was "chambre", a bedroom), German and Dutch different are
  "unterschiedlich" and "verschillend" ("anders" can't sit before a noun), Turkish "dükkân",
  Korean "초록색". Kept on purpose: morning and tomorrow are both "mañana" in Spanish, story and
  history both "historia"; each card names the English it stands for. Still ambiguous without
  context: memory (a recollection, not a PC's memory), ticket, table, holiday. The build now
  refuses empty entries, and a test checks each language's column is in its own script.

**Bugs**
- A page that rewrites its text (React) stopped getting words after three rewrites, because the
  per-word and per-page counts only went up. Text Lens lets go of now gives its counts back, and
  text the page removes is forgotten instead of held.
- "I know it" left the word able to flip back on a click; it is gone for good now, here and in
  other tabs. Save sent a second request on a second click, and saved the capital borrowed from
  the sentence.
- Translating twice doubled every side-by-side line. Asking again now keeps the one translation
  (and brings back Show original after its note has left).
- A reply meant for the page that was in the tab before could land on the new page (ids restarted
  at t1). Ids now start somewhere new on every load and a reply must have the asked length.
- Text longer than one ask was replaced by a translation of its first 5,000 characters.
- "Your Windows language" always meant English. A page in a language outside the 12 showed its
  code ("This page is in ru") and never translated (the frame refused 3-letter codes); "Never
  translate Russian" was dropped by the settings repair.
- The note's 9 seconds could close a newer note; it now waits while pointed at or focused. The
  offer came back on every settings change after being closed.
- "Hear it" was missing on the first card of a session (voices load late); only voices on this PC
  are used.
- Two requests in one pass (Save, then I know it) lost the first. `www.` survived in upper case
  in Not on these sites.
- The card: stays inside the window, closes when anything scrolls, when the window resizes and
  when the pointer leaves the page, says the right `lang`, and a made-up click from the page does
  nothing.

**Speed**
- One walk per page that skips whole subtrees (code, editors, SVG), instead of climbing every text
  node's ancestors; no `innerText` to tell the language. Words switch a few hundred nodes at a
  time. Highlights use static ranges and leave the page (registry and style) when nothing is
  switched.
- A long page translates what is on or near the screen, then the rest as it scrolls near, instead
  of the whole page batch after batch. A page behind another tab waits until it is looked at.
- Nothing watches the page unless words are on. Settings reach every tab on every change: a tab
  now looks at its page again only when a learning or translating setting changed, and gets only
  the known and saved words of the language being learnt.

**Settings › Languages**
- Level, How many words, Mark switched words and Hear it show once learning is on. Who translates
  says plainly that This PC only needs a translator few PCs have yet, and Level says what each step adds. Words you know counts in the
  singular too and its key is "Learn them again". The CSV opens right in Excel (UTF-8 mark).

**Left as it is**
- The tab script's size. The word list no longer rides on every page (19.6 KB saved): Lens sends
  the words of the language being learnt, up to the level, with the settings when learning is on
  (about 4 KB, `learn::page_words`). Language learning's share of the tab script is now 64.3 KB
  (`learn_logic.js` 16.2 KB, `learn_page.js` 48.1 KB). That alone doesn't bring the whole script
  under the limit in `browser::tests`
  (`magic_snip_tab_script_carries_the_logic_and_the_magic_pointer`); the next steps are dropping
  comments and indentation when the script is put together, or loading `learn_page.js` only when
  Settings › Languages turns something on. Both reach past this pass's files.
- `askText` borrows the lyric translator's wording when no AI is ready ("Lens AI", "the built-in
  assistant", `src/music/translate.ts`): worth one shared, Lens-voiced message.
- The CSV keeps its heading row, which Anki imports as a card unless told to skip it.

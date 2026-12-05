# Search box: instant answers and deep autocomplete

Video review 2026-12-04 18:57, asks 7 and 8. Campton: "if a question is asked here simple enough, like where is a country or a math problem or a direct website, it should have all that functionality, and it should have predictive text entirely built out, as deeply as you can."

Applies to the top address bar and the new-tab centre search. Both run the same engine.

## Research

### How the big browsers do it

| Browser | How suggestions are built | Instant answers | What we take |
|---|---|---|---|
| Chrome omnibox | Providers run in parallel and each scores its matches: HistoryURL (typed count, visit count, recency), HistoryQuick (word-prefix index over titles and URLs), Bookmark, Shortcuts (what you picked last time for this text), Search (engine suggest), Zero-suggest. The top match can be "inline autocompleted": the rest of the URL shows selected in the box. Calculator and unit answers come from Google's suggest server, so they need the network. | Server-side (calculator, weather, definitions, sports) | Inline completion with the selected tail; switch-to-tab rows; Shift+Delete removes a history row; the top row is always "what Enter does". |
| Firefox urlbar | `UrlbarProvider*` classes feed a muxer: `Autofill` (origins by frecency, then URLs up to the next slash), `Places` (history and bookmarks by frecency), `OpenTabs`, `SearchSuggestions`, `TabToSearch`, `QuickActions`, `Calculator`, `UnitConversion`, `TopSites`, `InputHistory`. Frecency: visits weighted by age bucket (4 days 100, 14 days 70, 31 days 50, 90 days 30, older 10) and by visit type. Calculator and unit conversion are local; picking the result copies it. | Local calculator, unit conversion, time zones (in `UnitConversion`) | Local-only answers; frecency buckets; origin-first autofill then path to the next slash; answer rows copy on pick. |
| Arc | Command bar (Ctrl+T/L) searches open tabs, pinned tabs, history and commands in one list; "Arc Max" adds AI previews. Tab-to-search for sites. | Little built in | Open tabs and history in one ranked list. |
| Brave | Chromium omnibox plus Brave Search suggest (opt-in, shown in settings with the engine's name), and `!bangs` when Brave Search is the engine. | Server-side via Brave Search | A clear opt-in that names the engine. |
| DuckDuckGo | Suggest endpoint `duckduckgo.com/ac/`; over 13,000 `!bangs` that jump to a site's own search. Instant answers on the results page. | Results page only | `!bangs` handled locally so they work with any engine. |
| Vivaldi | Address bar search nicknames ("g cats"), typed history list, and a long-standing forum request for calculator results in the bar. | None built in | Nicknames as bangs. |

### Pieces worth borrowing (and what we didn't)

- **Math parser.** `mathjs` (Apache-2.0) is complete but large (hundreds of KB) and has a long security page about what it lets expressions reach. `expr-eval` (MIT) is small but unmaintained and had a code-execution CVE in 2025 (CVE-2025-12735). Decision: a 150-line recursive-descent parser of our own (`src/browser/omni/calc.ts`): numbers, `+ - * / ^ % !`, `mod`, `of`, brackets, implied multiply, a short list of functions and constants. No `eval`, no `Function`, no property access, so nothing typed can run as code. Firefox's own `UrlbarProviderCalculator` is the same idea.
- **Units.** Factor tables per category (length, mass, volume, area, speed, time, data, energy) plus temperature formulas, after Firefox's `UnitConverterSimple` and `UnitConverterTemperature`.
- **Time zones.** The system's own zone data through `Intl.DateTimeFormat` (Firefox's `UnitConverterTimezone` does the same). No zone database shipped.
- **Countries.** A bundled 201-row atlas (ISO code, name, capital, region, land neighbours, capital's time zone), written from public facts. We didn't take `mledoze/countries` because its ODbL licence asks for share-alike on the database. A test checks every time zone is valid and every neighbour lists the other back.
- **Frecency.** Firefox's Places buckets over the visit count and last visit Lens already keeps.
- **Bangs.** 42 of the most used, in the DuckDuckGo/Kagi style. Kagi's `bangs` list is the obvious source for a bigger set later.
- **Top sites.** A bundled list of 163 well-known domains with nicknames ("yt", "twitter", "gmail"), so "youtube" offers youtube.com before there is any history.

### Most requested, across forums (Reddit r/browsers, Hacker News, Vivaldi and Zen feature requests, Firefox Connect)

Ranked by how often it comes up and how much people miss it when it's gone:

1. **Inline autocomplete that goes where I go**, not to a sponsored or bundled site. Firefox's autofill and Chrome's inline completion are the most-cited reasons people stay. (Built.)
2. **Switch to an open tab** instead of opening a copy. (Built: tab rows rank first among equals.)
3. **Remove a wrong suggestion** (Shift+Delete in Chrome, Delete in Firefox). One of the oldest Chrome requests. (Built: Shift+Delete, Delete at the end of the text, and an x on the highlighted row.)
4. **Calculator in the address bar**, without a network round trip. Repeated Vivaldi and Firefox requests until Firefox shipped it. (Built.)
5. **Unit and currency conversion.** Firefox's converter is called "half-baked" on Mozilla Connect for missing units and currencies. (Units built; currency open, it needs live rates.)
6. **Search suggestions off by default, or at least clearly labelled with who gets the keystrokes.** A privacy staple on r/browsers and HN. (Built: off by default, the setting names the engine.)
7. **Bangs and keyword search** ("!yt", Vivaldi nicknames) with any engine. (Built: bangs.)
8. **Typo tolerance** ("yotube"). (Built.)
9. **Time in a city** and **"where is" answers**. (Built.)
10. **Tab-to-search** (type "youtube.com", press Tab, search YouTube). (Open.)
11. **Search history as rows** (past searches, not just pages). (Open: Lens keeps visited pages, not typed searches.)
12. **Weather, definitions, sports scores.** (Not planned: needs a network service.)

Sources: [Firefox urlbar overview](https://firefox-source-docs.mozilla.org/browser/urlbar/overview.html), [UrlbarProviderCalculator](https://searchfox.org/firefox-main/source/browser/components/urlbar/UrlbarProviderCalculator.sys.mjs), [UrlbarProviderUnitConversion](https://arai.searchfox.org/firefox-main/source/browser/components/urlbar/UrlbarProviderUnitConversion.sys.mjs), [Chromium HistoryURL provider](https://chromium.googlesource.com/chromium/src/+/main/components/omnibox/browser/history_url_provider.cc), [Chromium omnibox history provider notes](https://www.chromium.org/omnibox-history-provider), [Firefox: maths in the address bar](https://support.mozilla.org/kb/solve-math-calculations-directly-your-firefox-addr), [Mozilla Connect: half-baked unit converter](https://connect.mozilla.org/t5/discussions/half-baked-address-bar-unit-converter/td-p/102617), [Vivaldi forum: calculator results in the address bar](https://forum.vivaldi.net/topic/90354/google-calculator-results-in-the-address-bar), [mathjs security](https://mathjs.org/docs/expressions/security.html), [CVE-2025-12735 (expr-eval)](https://nvd.nist.gov/vuln/detail/CVE-2025-12735), [kagisearch/bangs](https://awesome.ecosyste.ms/projects/github.com%2Fkagisearch%2Fbangs).

## Decisions

- **Everything local by default.** Answers, inline completion, history, bookmarks, tabs, bangs and known sites never touch the network. The one network call is the engine's suggest address, behind "Search suggestions as you type" (off by default). The setting says which engine gets the keystrokes; a custom engine gets nothing. Listed in `PRIVACY.md` and `tools/privacy/hosts.json`.
- **The answer card sits above the list, Enter keeps its meaning.** Enter still does what the key hint in the box says (go, search, ask). The card is one Up-arrow or one click away; on it Enter copies the result (sums, units, times) or opens the map (places). Firefox's way, and it never surprises someone who wanted to search.
- **Rows match what was typed.** With "yo" completed to "youtube.com", the list still matches "yo", and "Search yo" stays the second row (Chrome does the same).
- **Bundled sites only from 2 letters.** One letter completes only to places the person goes.
- **Map links open OpenStreetMap**: no account, no tracking, works for every place name.
- **Same engine, two boxes.** `useOmnibox` + `SuggestList` (the address bar) and `<SearchBox>` (any page). The new-tab page takes a `searchBox` slot, so its redesign can place the box anywhere without touching the engine.

## Built (wave 2)

| Piece | File |
|---|---|
| Calculator (safe parser) | `src/browser/omni/calc.ts` |
| Unit conversions | `src/browser/omni/units.ts` |
| Times ("time in Tokyo", "3pm new york in london") | `src/browser/omni/time.ts` |
| Country atlas ("where is Peru", "capital of Japan", "where is Lima") | `src/browser/omni/countries.ts`, `answers.ts` |
| Bangs and well-known sites | `src/browser/omni/sites.ts` |
| Frecency, typo tolerance, inline completion | `src/browser/omni/rank.ts` |
| Row building and ranking | `src/browser/nav.ts` `suggestions` |
| Hook, list and `<SearchBox>` | `src/browser/SearchBox.tsx` |
| Engine suggest (opt-in) | `src-tauri/src/browser/model.rs` `suggest_endpoint`, `parse_suggestions`; `commands/browser.rs` `browser_search_suggest`; `searchSuggest` setting |
| Setting | `src/components/BrowserCard.tsx` ("Search suggestions as you type") |
| Tests | `src/__tests__/omniAnswers.test.ts`, `omniRank.test.ts`, Rust `browser/tests.rs` |
| Parity scenes | `search-place`, `search-calc`, `search-units`, `search-inline`, `search-newtab` |

Keys: Enter acts on the highlighted row; Up/Down move; Tab takes the inline completion, then the highlighted row's address; Right or End also takes the completion; Esc drops the completion, then closes; Shift+Delete (or Delete at the end of the text) forgets a history row; Ctrl or Alt+Enter opens in a new tab.

## Open

- **Settings move.** The switch lives in the current Lens Browser settings card. The full-screen Settings (ask 9, another agent) should carry it under Search, with the same words.
- **New-tab layout.** The new-tab redesign (asks 3 and 6) should keep `searchBox={...}` and style `.lb-searchbox` / `.lb-suggest-start` to its inlaid look.
- **Currency.** Needs daily rates (ECB publishes a free daily XML). Opt-in, like suggestions.
- **Tab-to-search** for sites with a known search address (the bang list already has them).
- **Typed-search history** (Chrome's "Shortcuts" provider: what you picked last time for this text). Needs a small Rust store.
- **Bigger bang list** from Kagi's MIT list, loaded lazily.
- **Windows check.** Clipboard copy from the answer card, the inline selection in WebView2, and engine suggest over the real network.

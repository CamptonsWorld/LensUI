# Magic selection bar (plan)

Select text anywhere. When you let go of the mouse, a small Lens bar appears at the end of the selection with Cut, Copy and Paste (only when they'd work), **Magic Search**, and your own actions. Click an action, or use the global hotkey you gave it. Everything about it is customisable, and it belongs to Magic.

| | |
|---|---|
| Status | P1 (the bar) and P1.5 (Magic Search) built on `feature/selection-bar` (26 Nov 2026), off by default. In daily use on Campton's PC since; reworked on 22 Dec 2026 from what that showed (§9). Smart detection ships as a local classifier with previews (part of P2); per-app editor, drag-to-reorder and P3 are still to do. See §8 |
| Builds on | The selection bubble (`src-tauri/src/clip/uia.rs`, `clip/selection_rules.rs`, `src/command/mini/BubbleSurface.tsx`, docs/COMMAND.md §d), the one action catalogue (`src/context/actions.ts`, `actions.catalog.json`, `bridge/actions.rs`), the input service (`input.rs`), Magic and LensPan (`src/magic/`) |
| Prior art (learn only, credited) | PopClip (macOS), SnipDo (Windows), Edge's mini menu, Easydict, Raycast's selected-text commands |

## 1. What it looks like

```
  …the quarterly numbers were 12,480 USD across three regions▌
                                                             ╭──────────────────────────────────────────────────────╮
                                                             │ ✂ Cut  ⧉ Copy  ⎘ Paste │ ✦ Magic Search │ Ask  Translate ⌃⌥T  Shelf │ ⋯ │
                                                             │                         ≈ 11,830 EUR                  │
                                                             ╰──────────────────────────────────────────────────────╯
```

- **Shape.** One matte pill (hairline border, no blur, in the tones of §1.1), 8 px below the last selected line, centred on where you let go and kept over that line. It goes above the first line after selecting upwards over several lines, or when there's no room below. If that line is more than 140 px from the pointer, the bar sits by the pointer. Words are on the buttons by default (§1.1). An action with its own global hotkey shows it as a small mono hint.
- **Groups.** Clipboard (Cut, Copy, Paste) | Magic Search | your actions | ⋯ More. More pans into the full Magic action list, the same LensPan used by the right-click "Lens ›" item.
- **Inline preview line.** For content Lens recognises it shows a one-line local result (≈ conversion, = maths, colour swatch, short definition) with no click needed. It is computed locally only.
- **Motion.** It fades in and rises 4 px (the pop token, 260 ms), and fades out on the exit token (150 ms). It dims while the pointer moves off and comes back with it. After Copy or a save, the button shows a tick for 650 ms, then the bar goes. With reduced motion it just appears and goes.

### 1.1 The look since 9 Dec 2026 (Campton)

Campton's ask, after seeing another assistant's pill ("Translate · Explain · Ask …") over a web page while Lens's own bar stayed away: Copy must be there, anything else goes through Lens's own chat, the top asked-for actions in a simple bar in the Lens look, contrast with whatever is behind it, and everything adjustable in Settings.

```
  Couldn't stop looking at this so I made one▌
       ╭───────────────────────────────────────────────────────────╮
       │ ⧉ Copy │ ⌕ Search │ ◯ Ask Lens   文 Translate   ♀ Explain │ ⋯ │
       ╰───────────────────────────────────────────────────────────╯
```

- **Words on the buttons** by default (`labels: "always"`). Icons only, icons with a name on hover, and words only are the other three.
- **Which buttons, and why these.** Copy and a search are the two actions every selection pop-up has in common (Edge's mini menu, PopClip, the iOS and Android edit menus, SelectON); Translate and a look-up or explain come next, and an "ask the assistant" button is what the AI ones add. So the default bar is Copy · Search · Ask Lens · Translate · Explain · More. Paste joins it where there is something to paste into. Cut and Add to Shelf moved off the default bar (Cut is a switch under More options; Add to Shelf is in ⋯ More and can be put back on the bar).
- **Ask Lens, never another assistant's name.** Every AI action is answered by Lens: in Lens Browser by the browser's own chat panel, everywhere else by the Lens pop-out at the selection (§3.4), which is a chat thread with follow-ups. Both use the AI the person set up in Lens.
- **Drawn against the page** (`tone: "auto"`): a light bar over a dark page, a dark bar over a light one. The backend looks once at a 240 × 96 px patch of screen around the end of the selection and reduces it to "light" or "dark" (`clip::bar::backdrop_of`, the median brightness, so the text and the highlight don't swing it). Nothing of the patch is kept or sent, and it isn't looked at when the tone is anything else. The other tones: the Lens theme (the look before), always light, always dark. The two fixed tones are Obsidian and Alabaster values, text at 12:1 or better; a faint outer rim draws the edge when bar and page are the same tone.
- **Size:** small (22 px keys), regular (26 px) and large (32 px, the size before). Regular was tightened the same day: Campton found the first cut "way too big with too much whitespace".
- **One way to save, and plain names in More** (Campton, same day). Micro-save and Add to Shelf both put the text on the Shelf, so the bar lists **Save to Shelf** only (`BAR_SAME`; a bar that had Micro-save gets Save to Shelf). "Load into context" reads **Send to the AI** (`BAR_NAMES`). The catalogue and the other menus are unchanged.
- **A bar saved before this** (`lookVersion` 0): if nobody had touched its look, it takes the new one; if anything was chosen, all of it stays (`SelectionBarConfig::migrated`, `migrateLook`).

## 2. When it appears and goes away

**Appears** only after a real selection ends, which the existing bubble gesture already detects:
- a drag of at least 6 px held at least 80 ms, or
- a double or triple click,
- then UI Automation (`TextPattern.GetSelection`) confirms non-empty text, and that this gesture selected it: the press has to start on or beside the text (`clip::bar::made_by`). After a double click it waits up to 300 ms for a third.

The read runs on a worker with a 150 ms timeout, so the bar shows about 120–200 ms after release (about 300 ms or more after a double click, which waits for a third). The delay is a setting (0–600 ms).

**Doesn't appear** when:
- you have already gone on (a key, a click, a scroll, another window, or the pointer moved past the hide distance) by the time the bar is ready;
- the text was selected earlier and something else was dragged or double-clicked;
- a modifier is held;
- Magic Mouse's hold or grab took the gesture;
- the selection is in a password field, a Lens window, an elevated or protected app, or an app on the clipboard exclusion list;
- a fullscreen app, game or anti-cheat process is in front;
- the app's rules say no (`selection_rules.rs`, unchanged and still binding).

**Goes away** on:
- any key that isn't one of its hotkeys (the key still reaches the app);
- a click elsewhere, or scrolling (over More it scrolls the list);
- moving the pointer more than about 120 px (the hide distance) from both the bar and the selected text, counting the place you let go;
- the app losing focus;
- the auto-hide timer (default 4 s; can be turned off);
- Esc.

**Never steals focus.** The bar is a non-activating window, so the app keeps its caret and selection, and Cut, Copy and Paste act on the real app.

## 3. Actions

### 3.1 Built in

| Action | Shown when | How it runs |
|---|---|---|
| Cut | The element is editable (UIA `ValuePattern.IsReadOnly == false` or a `TextEditPattern` is present) | Sends Ctrl+X to the app (focus never left it) |
| Copy | Always | Sends Ctrl+C; if the app ignores it, puts the UIA text on the clipboard (plain text) |
| Paste | Editable, and the clipboard has text Lens can paste | Sends Ctrl+V. The hover preview shows the first line of what will be pasted |
| Magic Search | Always | Lens Magic Search with the selection (§3.4) |
| Your actions | Per your list | From the one action catalogue: built-ins (Ask Lens, Explain, Summarise, Translate, Rewrite, Fix grammar, Add to Shelf, Make a note, Define, Open link…) and custom prompt actions (`{selection}` templates) |

### 3.2 Smart actions (content-aware, local)

Lens classifies the selection locally (regex and parsers only, no model) and may add one smart action at the front of "your actions" plus the inline preview:

| Detected | Smart action | Inline preview |
|---|---|---|
| URL | Open in Lens Browser | domain |
| E-mail address | New e-mail (opens the default mail app) | — |
| Number with unit or currency | Convert (opens Command with the conversion) | "≈ 11,830 EUR" (rates cached daily, only if the currency feature is already on, otherwise units only) |
| Maths expression | Copy result | "= 42.5" |
| Date or time | Add to calendar (asks first) | weekday and how far away |
| Colour (#hex, rgb, hsl) | Copy as… (hex / rgb / hsl) | swatch |
| File path that exists | Show in Explorer | file name and size |
| One word | Define (offline dictionary) | first short sense |
| Text in another language | Translate (local model when available) | language name |
| Code | Explain code; Copy as a fenced block | language |

### 3.3 Hotkeys

- **No slot keys** (decided). While the bar shows, it claims no keys, so typing always reaches the app and replaces the selection as usual.
- **Direct hotkeys.** Any action can have its own global hotkey (e.g. Ctrl+Alt+T for Translate). It works on the current selection with or without the bar, reading it through the same rules. The bar shows that hotkey as a hint on the action.
- **Conflict check.** It uses the existing shortcuts sheet and `magic/conflicts.rs`, so a hotkey that clashes with Windows, Lens or the foreground app is flagged before it is saved.
- Esc hides the bar. It is only consumed while the bar is visible, and only if the app isn't in the middle of a key sequence.

### 3.4 Magic Search

Lens's own answer to "Ask Gemini" and similar: sleeker and faster, and on any selection in any app.

- **Where it opens.**
  - In Lens Browser, it opens in the browser's agentic side panel.
  - Everywhere else, it opens as a pop-out anchored to the selection: the same matte panel, about 420 × 520, which can grow to a side panel, with × and Esc.
- **What it shows, fast first:**
  1. **Quick answer.** A short, cited summary that streams in. It uses the local model when that's enough, and the configured AI otherwise, under the existing provider and consent rules.
  2. **Aggregated results.** Top web results from several sources, de-duplicated, with site, favicon and snippet, fetched through Lens Browser's search plumbing. Then matches from your own Lens data: Shelf, clipboard history, notes, recent files. Local results are found locally and never sent anywhere.
  3. **Smart cards** when they fit: definition, translation, conversion, maths, map or place, person or company basics, code docs.
- **Full functions:**
  - follow-up questions (a chat thread);
  - Open in Lens Browser;
  - open a result in a split view;
  - Copy answer (with or without sources);
  - Save to Shelf or as a note;
  - Replace the selection with the answer (only in editable text, and asks first);
  - refine the query; "search only my files";
  - Compare sources;
  - pin the pop-out;
  - drag a result to the desktop or into an app.
- **Rules.**
  - Web search and AI use only what you've enabled. The panel shows which provider answered and lists every source.
  - The selection is sent to a cloud service only when the answer comes from one, which the panel states.
  - Nothing runs in the background before you press Magic Search.
- **Also reachable from** Command ("magic search …"), Magic, the Lens › right-click item, voice ("search that"), and its own global hotkey (none by default; Ctrl+Alt+Space is Command and Ctrl+Alt+S is a tiling key, so the person picks one and the conflict checker vets it).

## 4. Customisation (Settings › Magic › Selection bar)

**Simple** (DESIGN.md §4.3; the card shows the bar itself over a dark page and a light one, and it changes as you change it):
- On/off.
- Colours: against the page, Lens theme, light, dark.
- Buttons show: icons, icons and words, words.
- Size: small, regular, large.
- Copy and Search buttons.
- Your actions: reorder; add from the catalogue or "New action…" (a prompt template); remove.

**More options** (the same page; already open in Advanced):
- Paste and Cut buttons; name a button when pointed at (icons only).
- Number of actions shown before More: 3–9.

**Where it works:**
- **Everywhere except an exclusion list** (decided default when turned on). Starting exclusions: the clipboard exclusion list (password managers), terminals and consoles (where selecting already copies), remote-desktop and VM windows, and games. "Only in these apps" is still available.
- Each app can have its own action set ("in VS Code show Explain code, Copy as block").

**Advanced:**
- **Trigger:** drag, double click, triple click; delay; minimum characters.
- **Placement:** below, above, at the pointer.
- **Hiding:** auto-hide time; how far the pointer may move away before it hides.
- **Hotkeys:** each action's direct hotkey (no slot keys).
- **Smart actions and inline previews:** on/off, per kind.
- **AI:** provider per action (local / default / Claude), shown on the action; cloud actions follow the existing consent rules.
- **Learn from use** (off by default): floats frequent actions up within your unpinned ones, using local counts only (as in `actions.ts`).

Settings go through the one settings writer and are covered by the control catalogue (so Command, voice and Claude can change them), and they export with the rest of the settings.

## 5. Safety and privacy

- **Reading text.** The selection is read only after a finished selection gesture, through `selection_rules.rs` (password fields, elevated apps, fullscreen, exclusion list, per-app rules). The text stays in the backend until an action takes it (one-shot, 60 s expiry, as today). It is never logged, never saved unless the action saves it (Shelf, note), and never sent anywhere unless the action is a cloud AI action you chose.
- **Clipboard.** Lens never sniffs the clipboard to read a selection (no synthetic Ctrl+C to read). Paste's preview reads the clipboard only while the bar is showing, honouring the "private clipboard" formats password managers set.
- **Keys sent to the app.** Cut, Copy and Paste are sent only on your click or hotkey, only to the app that owns the selection, and never into elevated apps (UIPI blocks it anyway).
- **Approvals.** Any action that sends, books, deletes or signs in still stops on the one approval card.
- **Off switch.** Off by default; turning it off stops the hook claim. Remove all covers it.

## 6. Build plan

| Phase | Scope | Size | Done when |
|---|---|---|---|
| **P1: the bar** | Replace the dot with the bar (same `bubble` window, wider, non-activating). Cut, Copy and Paste with editable detection. Magic Search button (opens the P1.5 pop-out, or until then Lens Browser's AI panel with the query). Up to 9 catalogue actions, clickable, with optional direct hotkeys. Auto-hide rules. Everywhere-minus-exclusions policy. Settings (simple and "where it works"). Hyper rows and parity scenes in light, dark and every theme pack. E2E in Notepad: select → bar → click Copy → clipboard has it → Esc hides; password field → no bar | M |
| **P1.5: Magic Search** | The pop-out and browser-panel answer described in §3.4: streamed quick answer, aggregated web and local results, smart cards, the full functions | M–L | Works in Notepad, Word and VS Code. Never appears in a password field, elevated app or game. Shows ≤ 200 ms after release on CI |
| **P2: smart and personal** | Content detection and inline previews; per-app action sets; direct hotkeys with the conflict check; More → LensPan; drag-to-reorder editor | M | Classifier unit tests (≥ 200 cases). The preview never blocks the bar's appearance (preview arrives later if slow) |
| **P3: everywhere** | Browsers: the Lens extension and Lens Browser render the same bar from the same catalogue and settings (Chromium/Edge UIA coverage checked first). Voice: "translate that", "make that a note" act on the current selection. Learn from use (opt-in) | M–L | Same bar and actions in Lens Browser, Edge and Chrome |

**Files.** These are expected; the dossier confirms them:
- `src-tauri/src/clip/uia.rs` (gesture, editable and readonly probes);
- `selection_rules.rs` (unchanged rules, new fields);
- a new `src-tauri/src/clip/smart.rs` (classifier, pure, tested);
- `src/command/mini/BubbleSurface.tsx` → `src/magic/selection/SelectionBar.tsx`;
- `src/context/actions.ts` (a "selection bar" surface);
- the Settings › Magic page;
- the control catalogue;
- the parity mock;
- `tests/e2e`.

## 7. Decisions (26 Nov 2026)

1. **The search button is Lens Magic Search** (§3.4): an aggregated, cited quick search that is better and sleeker than "Ask Gemini". It opens in Lens Browser's agentic panel, or as a pop-out in any other program.
2. **Default scope when turned on:** everywhere, minus exclusions.
3. **No slot keys.** Actions are clicked, or run with their own global hotkeys.

## 8. What was built (P1 + P1.5, `feature/selection-bar`)

| Part | Where | Notes |
|---|---|---|
| Bar rules (pure) | `src-tauri/src/clip/bar.rs` | Placement (8 px below the selection end from UIA line rectangles, flip above, clamp to the work area, DPI), Cut/Copy/Paste availability, gestures (drag, double, triple; modifiers → no bar; Magic Mouse hold-then-drag wins), hide rules (other keys pass through, Esc consumed, click elsewhere, scroll, pointer > 120 px, focus change, auto-hide). Unit-tested |
| Smart classifier (pure) | `src-tauri/src/clip/smart.rs` | URL, e-mail, colour (#hex/rgb/hsl), Windows path, maths, number + unit, currency (named, not converted), code (+ language), one word. Uses `ai::calc`. Feeds the smart action and the inline preview |
| Policy | `clip/selection_rules.rs` | Version 2: everywhere minus `STARTING_EXCLUSIONS` (terminals, consoles, remote desktop, VMs) + clipboard exclusion list + games/anti-cheat (`Refusal::Game`). `migrate()`: an untouched old file takes the new default; anything chosen is kept; someone who had the bubble on keeps the feature |
| Switch | `config.selectionBar` (`SelectionBarConfig`) | The one settings writer and the control catalogue (`selectionBar.*`; turning it on, hotkeys and web results ask first). Safe Mode can hold it off |
| Reading + hook | `clip/uia.rs` | One read: text, editable (ValuePattern/TextEditPattern), line rectangles. Mouse claim always while on; keyboard claim only while the bar shows (Esc) |
| Clipboard | `clip/win.rs` | Probe without reading (text? private?), Paste preview only on hover and never for private formats, Ctrl+X/C/V with Lens's marker to the app that had the selection (refocused if a click moved focus; never into elevated apps), Copy falls back to the UIA text when the app ignores Ctrl+C (checked through the clipboard sequence number only) |
| Window | `commands/selection_bar.rs`, `src/magic/selection/SelectionBar.tsx` | The `bubble` window, sized by its page and shown with `WS_EX_NOACTIVATE` + `SWP_NOACTIVATE`; buttons with press weights; status line for labels / Paste preview / smart preview; More lists the full selection action list |
| Magic Search | `src-tauri/src/magic_search.rs`, `commands/magic_search.rs`, `src/magic/search/*` | Pop-out `magicsearch` (420 × 520, side panel, pin, ×/Esc), grows from the bar and returns to it. Quick answer through `ai_ask` (local model first, privacy rules, consent card, provider named), web results from the aggregator below, local matches (Shelf, clipboard history, notes, recent files), smart cards, follow-ups, copy with/without sources, Shelf/note, Replace selection (approval card), refine, "Only my files". In Lens Browser it goes to the browser's side panel |
| Aggregator | `src-tauri/src/magic_search.rs` | Lens Browser has no search backend, so: DuckDuckGo's HTML results (when it is the browser's engine) + Wikipedia's REST search, through `magic_waves::widgets::fetch_checked` (https, fixed hosts, no local network, size/time caps), merged rank by rank and de-duplicated by normalised URL. Other engines get an "Open in <engine>" link. `LENS_MAGIC_SEARCH_STUB=1` (debug builds) answers from canned results |
| Entry points | Command ("magic search …", "search that"), the Magic window and Lens › panels (`magic_search` catalogue action), optional global hotkey (none by default, conflict-checked), direct hotkeys per action |
| Settings | `src/magic/selection/SelectionBarCard.tsx` | AI & Command › Selection bar: simple, where it works, advanced (no slot keys) |
| Tests | `clip/bar.rs`, `clip/smart.rs`, `selection_rules.rs`, `magic_search.rs`, `commands/selection_bar.rs`, `commands/magic_search.rs`; `src/__tests__/selectionBar.test.ts`, `magicSearch.test.ts`; parity `tools/parity/magic` (selbar*, msearch*); visual goldens `selection-bar-*`, `magic-search-*`; E2E `selection-bar` |

**9 Dec 2026, it never appeared on web pages.** On Campton's PC the log showed the bar had never once been offered: every read ended in "the focused element has no TextPattern" or "the selection was empty". Web pages (Chrome, Edge, Lens Browser tabs, Electron apps) keep focus on whatever was clicked last, often a group, while the TextPattern that knows the selection is on the document above it. The read now also asks the elements above the focused one and the one under the pointer, inside the same program only (`clip/uia.rs`, `patterns_above`, `patterns_at`); the policy is still checked before any text is read. **Check on a real PC:** select text on a page in Lens Browser, Chrome and Edge and confirm the log says "offering"; and that the read still fits its 150 ms (+250 ms once) budget.

**Deferred:** drag-to-reorder (↑/↓ for now), a per-app action-set editor (stored and honoured; Settings shows and clears them), date/time and offline-dictionary smart kinds, currency conversion, "open a result in a split view", "compare sources", voice "search that", P3 (browsers).

**Check on a real PC:** that clicking the bar never activates it (WebView2 inside a `WS_EX_NOACTIVATE` window); placement on mixed-DPI monitors; UIA line rectangles in Word, VS Code and Chromium apps; Copy's fallback in apps that ignore a synthetic Ctrl+C; the 120–200 ms show time.

## 9. Reliable and natural (22 Dec 2026)

Campton: "the select text immediate popout window is not organic and bugs constantly do robust fixing and testing and ux".

**What the log on Campton's PC showed.** 105 bars offered, 1 used. 41 were closed by a key, 28 by the pointer moving off, 25 by a click, and 14 opened in exactly the place and size of the one before: old text, still selected, offered again.

| What it did | Why | Now |
|---|---|---|
| Over a dark page the words couldn't be read | The tone set the ink, but the Dock's finish (Matte by default) painted the fill, so the bar was near-black on near-black | With a tone the bar keeps its own fill and ink (`flyoutFinish.css`); in every finish the words hold 4.5:1 or better |
| A grey box around the bar | A 48 px shadow in a 4 px edge, cut off straight; the edge also took clicks | A 12 px shadow in a 14 px edge (`EDGE`, `--sbar-edge`), and clicks pass through the edge |
| It came back for old text | Any drag or double click read whatever was still selected | `made_by`: the gesture has to be the one that selected it |
| It popped up over what you did next | Nothing cancelled a read under way (up to 2.5 s the first time) | Each gesture has a token; a key, click, scroll or window change ends it, and the window checks it again before it shows |
| It flashed on a triple click | Shown at the second click, hidden and shown at the third | It waits for the third |
| It opened far away and left at once | Placed at the end of the last line; "away" measured from the bar only | Placed by the pointer; "away" measured from the bar and the place you let go |
| It flashed on opening and vanished on closing | The window showed the full bar, then the fade began | The window is only shown or hidden while the page draws nothing |
| An old close or resize hit a new bar | Neither said which bar it was for | Both carry the bar's number |
| Wrong size on a second display at another scale | Its own placing code | The shared `place_window` |
| More opened off the screen or moved the buttons | It only grew downwards | It opens the way there is room, and the buttons stay put |

**Tests.** `clip/bar.rs` and `commands/selection_bar.rs` (rules), `src/__tests__/selectionBar.test.ts`, `tools/robust/selection-bar.mjs` (the page in Chromium: fades, bursts, late closes, More both ways, all Dock finishes; in the e2e workflow), and the E2E `selection-bar` (Notepad: typing straight after, old text, double and triple click).

**Check on a real PC:** two displays at different scales; Chrome, Lens Browser, Word and VS Code; clicks just outside the bar; that `lens.log` no longer shows two bars in a row in one place without a new selection.

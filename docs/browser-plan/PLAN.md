# Lens Browser: the plan for the sleekest, friendliest browser on Windows

December 2026. Written from three research passes (sources in full, every claim linked, in
`/mnt/project-files/browser-research/raw/`: `landscape.md`, `architecture.md`,
`guide-and-voice.md`) and checked against the code on `main` (`docs/LENS_BROWSER.md`,
`docs/BROWSER_AAA.md`). Copy follows [`docs/VOICE_AND_STYLE.md`](../VOICE_AND_STYLE.md); visuals
follow [`DESIGN.md`](../../DESIGN.md). Nothing here claims a feature that isn't built: the
"today" column says what exists, the rest is plan.

## 1. Where the world is, in six facts

1. **Arc stops working on 22 December 2026.** Its users are shopping right now. Of 228 Reddit
   threads recommending a replacement, 58 name Zen; Vivaldi and Safari get 12 each; almost nobody
   names Dia. What they miss: the sidebar with Spaces, pinned tabs, Peek / Little Arc, split view,
   folders, auto picture-in-picture.
2. **Windows is badly served.** Arc's Windows port felt laggy, Kagi cancelled Orion for Windows,
   Ladybird has no Windows build (its most-wanted issue), and Zen draws RAM complaints. A fast,
   native-feeling Arc-style browser on Windows is open ground.
3. **People are tired of AI being pushed at them.** Firefox had to add a one-click AI off switch;
   Edge's Copilot-styled redesign is mocked; Vivaldi's CEO says "people hate AI". Dia is called
   "Chrome with ChatGPT layered on top".
4. **Nobody gets the amount of choice right.** Helium is praised for opening clean with nothing to
   switch off, but is too bare (no sync is its top issue). Vivaldi overwhelms ("so many options, I
   am getting confused"). Calm defaults that reveal more as you go is the gap.
5. **The fear behind switching is being abandoned again.** Open source, local data and an import
   that undoes in one click answer it directly.
6. **No browser teaches itself.** Every AI browser points its helper at the web page. None of them
   answers "how do I make the text bigger?" by pointing at the button. The closest thing is the
   macOS Help menu, which draws an arrow at the menu item you searched for.

## 2. What Lens Browser is

**A calm browser that's part of your desktop.** It opens clean, stays light, keeps your tabs
tidy for you, and when you're stuck you can ask it how to do anything and it shows you.

Three things make it different, in this order:

1. **Spaces, peek, side by side and tidy tabs, on a window that looks like the rest of your desktop.** The sidebar, spaces, peek, split view and tidy tabs,
   on a native window with Lens's buttons, fonts and finishes. It belongs to the desktop around it.
2. **Ask how to do anything.** The Guide shows you where. "Where did my download go?" rings
   the real control. "Make this site dark" just does it, with Undo beside it.
3. **Light by design.** Sleeping tabs, one browser process, blocking on by default, Lens Magic off
   until you turn it on.

Lens on the page (Ask, Magic snip, the mini player) is one of its moves, not its identity.

## 3. Gaps in the thinking so far, filled

| Gap | Why it matters | What to do |
|---|---|---|
| Arc's shutdown date | 19 days from now, millions of people choose a new browser | Arc import is already built. Add a one-screen "Coming from Arc?" welcome that brings Spaces, pinned tabs and folders over, then a site page and a short post on r/ArcBrowser written plainly (no astroturfing) before 22 Dec |
| Passwords | The top reason people won't switch. Lens never imports passwords, by design | Turn on WebView2's own password save (`IsPasswordAutosaveEnabled`), and offer CSV import from the old browser's export, which the person makes themselves. **Decision for Campton** |
| Extensions | People will ask on day one. WebView2 loads only unpacked extensions, no Web Store | Never market extensions. Build the top three needs in (blocking, dark pages, a password manager path) and allow a curated unpacked set behind Advanced later |
| Sync | Helium's most-wanted issue; Arc users miss it | A local-first encrypted sync file in a folder the person picks (OneDrive, Dropbox): no account, no server. Phase 3 |
| Accessibility at the start | Vivaldi's setup asks "do you use a screen reader or keyboard only?" and sets things up | Add the same question to setup's Look step: text size, high contrast, keyboard-only focus. Say nothing is recorded |
| Scam pages | The most common harm for less technical people is the fake "your PC is infected" page | Guardian moment: a calm full-page notice ("This page is pretending to be Microsoft. Nothing is wrong with your PC.") with one button that closes it. Phase 2 |
| Push notifications | WebView2 has no Web Push, so web apps that rely on it feel broken | Say so honestly in the Guide's "why isn't this working" answers; long term only CEF fixes it |
| Performance numbers | "Light" is a claim until measured | Publish the memory table in `LENS_BROWSER.md` once measured on a real PC, and keep a CI budget for cold start and tab switch |
| Default browser | Nothing else counts if Lens isn't the default | A soft "Make Lens Browser your default" row after the first week of use, never in setup |

## 4. Bottom-up: how to build it

The engine decision is settled: **stay on WebView2 and own the layer that hosts the tabs.**
Forking Chromium (Helium, Thorium) or Gecko (Zen, Floorp) means rebasing every release, which
needs its own team. Ladybird has no Windows build. CEF stays a hedge only if extensions or push
become a must. Details and sources: `architecture.md` §1.

### 4.1 The foundation moves, ranked by payoff over effort

| # | Move | Effort | Gives | WebView2 / Rust APIs |
|---|---|---|---|---|
| 1 | **Spaces as profiles in one environment**, not separate user-data folders | S | One browser process instead of one per space. Big memory and startup win | `CreateCoreWebView2ControllerOptions.ProfileName`, `ICoreWebView2Profile8::Delete`, `ClearBrowsingData` |
| 2 | **Shortcuts owned by Lens**, even when a page has focus | S | Ctrl+T, L, K, W, F always work. Fixes an honest limit in `LENS_BROWSER.md` | `AcceleratorKeyPressed` (`Handled = true`), `AreBrowserAcceleratorKeysEnabled = false` |
| 3 | **Tiered sleep**: low memory target, then suspend, then destroy | S | Edge-class savings without reloading warm tabs | `MemoryUsageTargetLevel = Low`, `TrySuspend` / `Resume`, today's destroy as the last step |
| 4 | **Page snapshots** for the approval card, tab previews and tab-switch motion | S | The card shows a real picture; Peek and the tab rail can show thumbnails | `CapturePreview`; DevTools `Page.captureScreenshot` for full pages |
| 5 | **Blocking engine: Brave's adblock-rust**, precompiled lists, off the UI thread where possible | S–M | About 5 µs a request; less memory than the hand-written matcher | `adblock` crate, `AddWebResourceRequestedFilterWithRequestSourceKinds` |
| 6 | **Cosmetic filtering and scriptlets** | M | Empty ad boxes and cookie walls go too | adblock `url_cosmetic_resources`, `AddScriptToExecuteOnDocumentCreated` |
| 7 | **Native find bar and download shelf** | S | Lens-drawn Ctrl+F with real counts; downloads with bytes, speed, pause | `ICoreWebView2Find` + `SuppressDefaultFindDialog` (runtime ≥ 1.0.3405.78); `DownloadStarting`, `ICoreWebView2DownloadOperation` |
| 8 | **Overlay window for menus, address suggestions and Guide rings** over pages | M | Lens menus finally float over pages, without rewriting tab hosting | An owned, transparent, non-activating Tauri window kept above the tab webviews |
| 9 | **Instant-feeling navigation** | M | Preconnect and prerender the top address-bar match; speculation rules on search results | `<script type="speculationrules">` via init script |
| 10 | **Page agent in iframes** | S–M | Magic snip and Lens work inside embedded players, logins, checkouts | `FrameCreated`, `ICoreWebView2Frame.ExecuteScript` |
| 11 | **Password save** (see §3) | S | Removes the main switching blocker | `ICoreWebView2Settings4.IsPasswordAutosaveEnabled`, `IsGeneralAutofillEnabled` |
| 12 | **Auto-archive** idle unpinned tabs (Arc's 12 h, per space) | S | A sidebar that stays clean by itself | Lens state only (`model.rs`) |
| 13 | **Visual hosting** for tabs through `webview2-com` | L | The real fix for UI over pages, rounded page clipping, compositor-driven tab animations | `CreateCoreWebView2CompositionController`, `RootVisualTarget`, `SendMouseInput` / `SendPointerInput`. Lens must forward all input and keep UI Automation working: the biggest risk |
| 14 | **Curated unpacked extensions** behind Advanced | M | Covers the "no extensions" objection for power users | `AreBrowserExtensionsEnabled`, `AddBrowserExtension` |
| 15 | **Local-first sync file** | M | Bookmarks, spaces and settings on a second PC with no account | Encrypted JSON in a folder the person picks |

Moves 1 to 4 and 7 can land in one native-extras PR (`browser-native` feature, already planned in
`LENS_BROWSER.md`). Each needs a real-PC check; the Windows e2e runs only with the `ready` label
(DESIGN.md §9.6).

### 4.2 The Guide inside the browser

The Lens Guide already exists (`docs/GUIDE.md`): offline search, **Show me** rings, lessons, and
optional answers grounded only in Lens's help text. The browser needs it wired in, not a new one.

- **Ways in, all pulled, nothing pushed:** type a question into the address bar ("how do I…",
  "where is…", "make the text bigger"), the `?` at the foot of the sidebar plus F1, Ctrl+K, and
  right-click any Lens Browser button for **What's this?**.
- **Three answers, as buttons, in this order:** **Show me** (the default: a ring and one plain line
  on the real control, which waits for your click), **Do it for me** for safe, reversible things only
  (zoom, reopen a tab, open downloads, pin, dark mode for a site) with an Undo chip for 10 s, and
  **Tell me** (two sentences and the shortcut). Paying, sending, deleting and signing in are never
  Do it for me.
- **When it can't help:** one honest sentence and the right button ("Lens can't change your Wi-Fi.
  That's in Windows Settings." [Open Windows Settings]). No apologies, no "As an AI".
- **Build:** every browser control gets a `data-guide-id`, a plain name and synonyms in
  `src/guide/anchors.ts`; Do-it actions register a handler that returns an undo. Questions match
  that registry first (instant, offline). A model is used only for open questions and must answer
  with a registry id, so Show me can never point at something that doesn't exist (the rule the
  Guide already follows). Rings over the page use move 8's overlay window.
- **Learning without nagging:** the second time you ask the same thing, the answer adds the
  shortcut. No streaks, badges or tip pop-ups.

This PR starts it: lesson 8 is rewritten from a stale "when it ships" page into **Lens Browser in
five minutes** (import, find a tab, peek, split, tidy, get anything back, ask), so the Guide can
already answer the common browser questions.

### 4.3 Onboarding

PR 15 made setup full screen with one choice per screen. Two additions from the research:

- **No account, ever, and skip buttons at the same weight** as the main one (Arc's account wall
  is in the Deceptive Patterns hall of shame).
- **End setup with one practice question:** "Try asking: where do my downloads go?" The ring lands
  on Downloads. That moment teaches what the Guide is better than any sentence.

## 5. Ranked improvements (what to build, in order)

| # | Item | Why now | Effort |
|---|---|---|---|
| 1 | "Coming from Arc?" welcome + site page | 19 days to Arc's shutdown | S |
| 2 | Shortcuts owned by Lens (move 2) | Most visible bug for keyboard people | S |
| 3 | Spaces as profiles (move 1) + tiered sleep (move 3) | "Light" becomes true and measurable | S |
| 4 | Guide in the browser: address-bar questions, `?` button, Show me rings | The thing no other browser has | M |
| 5 | Password save + CSV import | Top switching blocker (needs Campton's call) | S |
| 6 | adblock-rust + cosmetic filtering (moves 5, 6) | Ad boxes and cookie walls vanish | M |
| 7 | Native find bar and download shelf (move 7) | Everyday polish | S |
| 8 | Peek with page snapshots (move 4) and auto-archive (move 12) | Arc's most-missed touches | S |
| 9 | Overlay window (move 8) | Menus and rings over pages | M |
| 10 | Scam-page Guardian moment, accessibility step in setup | Protects the least technical people | S–M |
| 11 | Speculation rules, iframes (moves 9, 10) | Speed and Magic snip everywhere | M |
| 12 | Visual hosting, extensions, sync (moves 13–15) | Phase 3, after real-PC data | L |

## 6. Three design directions

Mockups: [`directions.html`](directions.html) (open with `?d=a|b|c&t=dark|light`). Screenshots in
`/mnt/project-files/browser-research/directions/`. All three use Lens's window buttons on the
right (PR 15), Obsidian and Alabaster Daylight tokens, flat 1px borders and no glows.

- **A. Quiet pane.** Arc's calm, kept and finished. One left pane (the "Unify the Lens Browser
  layout" work): address at the top of the pane, essentials as icon tiles, Today and folders,
  "Tidied yesterday · 6 tabs · Bring back", spaces as dots at the foot with the `?` beside them.
  The page is an inset card. Peek opens a link as a floating card over a dimmed page.
  *For:* Arc people, the default.
- **B. Just the page.** One slim line: back, forward, tabs as pills with the address inside the
  active one, window buttons at the end. A thin icon rail on the left that grows on hover (Helium's
  67-👍 request). Everything else lives in **Ctrl+K**, which mixes Do it for me, Show me where, and tabs.
  *For:* small screens, laptops, people who live on the keyboard. Ships as **Compact**.
- **C. Simple.** (Working name; never "friendly" in copy, which would imply the others aren't.) Labelled Back and Refresh buttons, "Your tabs", Downloads as a row with
  "1 new", a big "How do I…?" at the foot. The new tab asks "Search, type an address, or ask how
  to do something", answers in plain steps, and rings the real control.
  *For:* parents, first-time PC users, anyone who finds browsers busy. Ships as **Simple**.

**Recommendation:** A as the default, B as the Compact layout, C as the Simple layout, and C's
Guide moment (answer card + ring) in all three. That's one product with three densities, the same
pattern as Dock & Bar's quick looks, not three products.

## 7. Copy direction for the browser

The rules are in `docs/VOICE_AND_STYLE.md`; the browser-specific notes proposed for its §8 are
in [`COPY.md`](COPY.md). In short: lead with calm, speed and your own desktop; call the helper
Lens; say each safety fact once, on the step that decides it; never "AI browser", "agent",
"asks before it acts" or "beside the page".

## 8. Handoff

- Research: `/mnt/project-files/browser-research/raw/*.md`.
- This plan and the mockups: `docs/browser-plan/` (copies in `/mnt/project-files/browser-research/`).
- Threads touching the browser on 3 Dec 2026: "Unify the Lens Browser layout" (left pane, no right
  pane, chat in the middle), "Simplify Lens Browser intro and window style" (PR 15: full-screen
  setup, Lens buttons on the right), "Write the Lens voice and style guide" (PR 18). Build the
  ranked items on top of those once they merge, so the layout files don't collide.
- Next session starts with item 1 (Arc welcome) and item 2 (shortcuts), then the native-extras PR.

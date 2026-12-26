# Lens Browser performance pass

Started 2026-12-07 at Campton's ask: "the ultimate browser performance pass that we could do modern day".
Rules for every wave: nothing changes how the browser looks or moves; tests are real and never repeated
when the data already exists; heavy Windows checks only with the `ready` label; no refresh on Campton's PC
without their yes.

Builds on, does not redo: `docs/BENCHMARKS.md` (CI bench + `tools/perf/vs-chrome.mjs`),
`docs/audit/browser.md` (2026-12-06 audit; this plan closes its "Speed against Chrome" items and the
lifecycle items that cost speed), `docs/plans/performance.md` (shell lag, FastWin) and
`docs/plans/architecture-assessment.md` (Waves A and B). Split tabs and pinned tabs belong to
`docs/plans/browser-layouts.md` (PR 109) and are not touched here.

## 1. What modern browsers do, and where Lens stands

Lens Browser is a frame (a React page) with one WebView2 child webview per live tab
(`src-tauri/src/browser/host.rs`). WebView2 is Chromium, so the engine already does Chromium's work inside a
page: site isolation, the V8 compile cache, the HTTP and code caches, HTTP/3, speculation rules a site
declares, and the back/forward cache. What the engine leaves to the app (Edge and Chrome do it in their own
browser code, which WebView2 does not ship) is the tab life cycle, request interception, input routing and
how many processes run. That is where Lens wins or loses against Chrome.

| Area | Chrome / Edge today | Lens before this pass | Gap |
| --- | --- | --- | --- |
| Process model | One browser process per profile; renderers by site; one GPU and one network process shared by every tab and profile. | One WebView2 user data folder per space (`profiles/space-…`). Each folder is its own browser, GPU, network and utility process tree. Lens's own UI pages are another tree. | Every extra space costs a whole process tree (estimate ~100–150 MB before any page; to measure). WebView2 can host several profiles in one folder (`ControllerOptions.ProfileName`), sharing one tree. |
| Background tabs | Chrome freezes background tabs (timers, script) after 5 minutes in Energy saver and discards under memory pressure (Memory Saver: Moderate/Balanced/Maximum). Edge "sleeping tabs" suspends (keeps the page) before it discards. | Hidden tabs ran at full speed until "sleep after" (closes the webview, loses back/forward, form text, video position) or the live-tab cap. | No middle step. A hidden tab kept timers, animations and its memory until it was closed outright. |
| Back/forward cache | On by default; Back shows the old page instantly from memory. `unload` handlers, `Cache-Control: no-store`, open connections keep a page out. | Engine default (on). Lens's page scripts add no `unload` handler. Never measured. | Unknown until measured; now in `vs-chrome.mjs`. |
| Prerender / preconnect | Omnibox prerenders the likely result; speculation rules; preconnect on hover. | None from Lens; sites' own speculation rules work. | Omnibox prerender through a hidden webview is possible later (P8). |
| Request interception | Extensions' declarativeNetRequest rules run inside the network service, off the UI thread. | A `WebResourceRequested` filter for `*` on every tab: every request (including each video segment) waited for Lens's UI thread, even with blocking and "do not track" off. | The largest fixed cost against Chrome (audit Found 18). |
| After a load | Nothing; the browser already knows. | Five script round trips per load (menu, hiding check, hiding, status, volume/scroll), each a turn of the UI thread. | Avoidable. |
| Input | Shortcuts answer within a frame. | Keys and menu choices pressed in a page were collected by a 300 ms poll (`pageEvents`), plus a 600 ms status poll. | Up to a third of a second late (audit Found 19). |
| Crashes | A dead tab shows "Aw, Snap" at once; a background tab reloads when picked. | Guessed from eight failed 300 ms polls (2.4 s+); a background tab stayed dead. | No engine signal used. |
| State on disk | Session written from a background sequence. | `state.json` pretty-printed and written under the runtime lock, sometimes from the engine's UI thread (downloads, navigation). | Disk time on the hot path (audit Found 15). |
| Start-up | Restores the active tab first, others lazily. | Already lazy: only placed tabs get a webview. | None. |

Sources: Microsoft's WebView2 docs on [performance](https://learn.microsoft.com/microsoft-edge/webview2/concepts/performance),
[TrySuspend/Resume](https://learn.microsoft.com/microsoft-edge/webview2/reference/win32/icorewebview2_3),
[multiple profiles in one user data folder](https://learn.microsoft.com/microsoft-edge/webview2/concepts/multi-profile-support)
and the [process model](https://learn.microsoft.com/microsoft-edge/webview2/concepts/process-model);
Chrome's [performance settings](https://support.google.com/chrome/answer/12929150).

## 2. The waves

### Wave 1 (this PR): the wins that need no new UI

| # | What | Where | Expected effect |
| - | ---- | ----- | --------------- |
| P1 | **Lighter request filter.** Video and audio streams (`MEDIA`) no longer go through Lens's handler; with blocking and "do not track" both off, only Lens's own addresses do. Changing either setting re-filters open tabs at once (was: only new tabs). | `blocklist/mod.rs` (`win::apply`, `refilter`, `needs_every_request`), `host::refilter_open_tabs`, `browser_settings_set` | Video playback stops waking Lens's UI thread every few seconds; with blocking off, page loads never wait on Lens. |
| P2 | **Freeze hidden tabs** (Edge's sleeping tabs, Chrome's freezing). Out of sight 5 minutes → `MemoryUsageTargetLevel = Low` + `TrySuspend`. Keeps back/forward, typed text, scroll and video position; wakes when shown (engine) or when Lens talks to it (`eval_op`). Never: on screen, sound, mini player, unsaved input, messenger web apps. Sleep (closing the webview) still happens later, as set in Settings. | `browser/freeze.rs`, `host::freeze_hidden`, `layout`, `eval_op` | Hidden tabs stop using CPU (timers, animations, polling scripts) and give memory back without losing anything. |
| P3 | **Instant crash signal.** WebView2 `ProcessFailed` (browser process or the page's renderer exited): on screen, the crashed-tab page shows now; out of sight, the dead webview is closed and the tab marked asleep, so picking it opens the page fresh. The old 8-poll guess stayed as a fallback until 0.7.7: it covered pages that were only busy, or were showing an OK and Cancel box. Now only the engine's own signal says crashed. A page that doesn't answer stays in view with a small bar, and Reload builds the page again when its engine is gone (`browser/host.rs` `revive`). | `page_events.rs` (`page_gone`, handler), `host::engine_failed`, `BrowserSurface.tsx` (`EVT_BROWSER_TAB_CRASHED`) | Crash page at once instead of 2.4 s+; background crashes heal themselves. Same page, same words. |
| P4 | **One round trip after each load** (`afterLoad` op: menu settings, hiding check, status), plus one `settle` op only when the tab has its own volume or a scroll to restore. Scroll now restores before the favicon fetch. | `page_agent.js`, `host::after_load`, `settle_op` | 5 UI-thread round trips per load → 1 (2 at most). |
| P5 | **Saves off the hot path.** `host::save` copies the state; one writer thread writes the newest copy 250 ms later. Window close and Quit flush. | `host::save`, `flush_state`, `commands/power.rs` | No disk write while the runtime lock is held or on the engine's UI thread. |
| P6 | **Back/forward cache measured** against Chrome (restored or not, Back time, the engine's reasons). | `tools/perf/vs-chrome.mjs` | Data for P8; no guessing. |

### Wave 2: input and polling (needs a Windows run to prove)

- **P7 Keys without polling.** Hook `ICoreWebView2Controller::AcceleratorKeyPressed` for Ctrl+T/W/Tab/L/F/P, F5, Alt+←/→ so they answer in a frame; menu choices by web message instead of the 300 ms `pageEvents` poll. Merge the 600 ms status poll into events (SourceChanged, NavigationCompleted, HistoryChanged already exist). Removes three timers and ~5 script round trips a second on the active tab. Care: wry also registers a `WebMessageReceived` handler; Lens's messages need their own prefix and must be ignored by Tauri's IPC (and tabs can't run commands, audit Fixed 6).
- **Status 2026-12-07:** the key half is built (branch `claude/browser-fkeys`): `src-tauri/src/browser/keys.rs` catches Chrome's shortcuts with `AcceleratorKeyPressed`, inside frames too, and tells the frame at once. Also Ctrl+F5 / Ctrl+Shift+R reload without the cache (DevTools protocol `Page.reload`), F12 / Ctrl+Shift+I/J/C open developer tools for that page, and Ctrl+N, Ctrl+Shift+W, Alt+Home, Ctrl+Shift+O. Every shortcut is listed in `src/__tests__/browserShortcuts.test.ts`. F7 (caret browsing) is not in WebView2. The menu web message and dropping the polls are still to do.
- **Status 2026-12-25:** the polls rest. A page that has said nothing new for ten seconds is asked for its status every 1.5 s instead of 0.6 s, and at once when its address or title changes. While another app is in front, the 300 ms ask for keys and menu choices goes to the page every 1.2 s. A page that changes its title or icon sends that one tab to Lens's pages, four times a second at most, where the whole state used to go each time (`page_events.rs`, `host::emit_tab`).
- **Zoom from Ctrl+wheel** seen through `ZoomFactorChanged` (audit Found 11), so the site's size is remembered without a script trip.

### Wave 3: process count (biggest memory win, needs PC traces first)

- **P8 One process tree for all spaces.** Move spaces from one user data folder each to one folder with a WebView2 profile per space (`ProfileName`). Cookies and sign-ins stay separate per profile. Needs Tauri/wry to pass `CoreWebView2ControllerOptions` (a small patch or wry's `with_profile` if it lands), a one-time move of each `profiles/space-…` folder, and a PC check that spaces stay separate (cookies, storage, permissions). Expected: one process tree less per extra space (measure first).
- **Memory pressure.** Sleep the heaviest idle tabs first when free memory is low (Chrome's Memory Saver), reading per-process memory from `GetProcessInfos`.

### Wave 4: speculative loading

- **P9 Omnibox prerender.** When the top suggestion is a site visited often, preload it in a hidden webview of the same profile and swap it in on Enter (Chrome's omnibox prerender). Costs a renderer while typing; only on AC power, never on metered networks.
- **Preconnect** to the top suggestion's origin while typing.
- **Native filter rules.** Compile the block lists to the engine's own rules when WebView2 exposes declarativeNetRequest-style filtering, so no request crosses into Lens at all.

### For the macOS milestone (after Lens 1.0)

Tauri uses WKWebView on macOS. The same ideas map as follows: freezing → WebKit already throttles hidden
views; request filtering → `WKContentRuleList` (compiled, off the main thread, the best case); crash signal →
`webViewWebContentProcessDidTerminate`; profiles → `WKWebsiteDataStore(forIdentifier:)`. Keep the life-cycle
logic in pure Rust (as `freeze.rs` is) so only the engine calls differ.

## 3. How it's measured

- **CI** (`ready` label): the existing `browser-bench` scenario (cold open, RAM 1 tab / 10 tabs, tab switch).
  No new CI jobs.
- **Campton's PC**, once, when they say go (no refresh without it): `vs-chrome.mjs` with `LENS_BENCH_CDP`
  (now also reports the back/forward cache), plus Task Manager on a frozen tab (CPU 0 %, memory down).
- `lens.log` lines to look for: `tab … frozen (out of sight 5 min)`, `the page's process ended`.

## 4. Windows checks for wave 1

1. Open 4 tabs, one a page with a clock or animation. Leave it hidden 5+ minutes: Task Manager's
   "Lens Browser" renderer for it drops to 0 % CPU; `lens.log` says it was frozen. Pick it: it shows at once,
   same scroll, Back still works.
2. Play a YouTube video in a hidden tab: it is never frozen (sound). Mute it: it may freeze after 5 minutes.
3. In a tab, open `edge://kill` (or end its renderer in the engine's task manager): the crashed-tab page shows
   at once. Do it to a hidden tab, then pick it: the page opens fresh.
4. Turn off "Block ads and trackers" and "Ask sites not to track you": pages still load, and a page still
   can't load `http://asset.localhost/…` (403). Turn blocking back on with no reload: ads are blocked again.
5. A video plays without stutter while Lens is busy (drag a window, open the Dock).
6. Change tabs and spaces quickly, then quit Lens within a second: on the next start the tabs are as left.

## 5. Status

- 2026-12-07: assessment done; wave 1 built (branch `claude/project-thread-0vb0mx`). Checked from Linux:
  `cargo check --target x86_64-pc-windows-msvc` (lib and tests), `cargo test --lib -- browser::`,
  `bunx tsc --noEmit`, browser bun tests. Not run on Windows yet: section 4.

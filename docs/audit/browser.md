# Audit: Lens Browser

2026-12-06. Scope: `src-tauri/src/browser/`, `src-tauri/src/commands/browser.rs`, `src/browser/`, the browser plans and `tools/perf/vs-chrome.mjs`. Read with `docs/plans/browser-assessment-2026-12-05.md`, which already lists the feature gaps found a day earlier; this pass looks under it (lifecycle, security, races, speed) and does not repeat it.

Nothing here changes how the browser looks or moves, except one wrong key hint (Fixed 5).

## Fixed

| # | Where | Bug | Fix | Test |
| - | ----- | --- | --- | ---- |
| 1 | `browser/filter.rs:58`, `model.rs:709` (`is_web_url`), `host.rs:460` (`on_navigation`) | A web page could send its tab to `http://tauri.localhost/…` (Lens's own app), `asset.localhost` or `ipc.localhost`. Tauri registers those in every webview it makes, tab pages included, and treats a page loaded from `tauri.localhost` as Lens itself: every app command is open to it (app commands have no ACL when the page is "local"). A link, a redirect, `window.open`, a Glance or a restored tab could all land there. | Those three names are never a web page: refused in `on_navigation` (parsed host, not string matching) and in `is_web_url`, which every other way in already goes through (open tab, new window, Glance, restore, import). | `filter::tests::lens_own_addresses_are_never_web_pages` (backslash, `user@`, trailing dot, port and look-alike forms) |
| 2 | `browser/host.rs:356` (`forget_window`) | Closing the browser window with a Glance preview open left `glance` set. The next window showed the Glance bar over nothing and `layout` hid every page until Close was pressed. `placed` and `pip_tab` also survived (a mini-player mark on a tab with no player, a pop-out attempt on the first switch), tabs kept their speaker mark, and the blocker's per-tab table was never emptied for those tabs. | One function forgets everything that pointed into the window; the per-tab notes (titles, https tries, blocked counts) go for every closed view and for the Glance. `close_glance` drops the Glance's notes too. | `host::tests::a_closed_window_leaves_nothing_pointing_into_it` |
| 3 | `browser/host.rs:772`, `:813` (`sleep_tabs`) | The sleep pass asks each candidate page for its state (up to 800 ms a tab) and then closes it, without the layout lock. Picking that tab in between showed it, then the pass closed its webview: the tab in front went blank until the next switch. Easier to hit with many tabs over the live limit. | The check "is it on screen now" and the close happen under the `LAYOUT` lock, so no layout can run between them. A tab that is on screen is skipped. | `host::tests::a_tab_on_screen_is_never_put_to_sleep` |
| 4 | `browser/store.rs:25` (`write_atomic`) | Every writer of a file shared one temp name (`history.tmp`). History is written by the 30 s pass without the runtime lock and by commands and window close with it; two at once could mix bytes, and the next start would move the file aside as unreadable (history gone). | A temp name per write (pid + counter), removed on failure. | `store::tests::writers_at_the_same_time_never_leave_a_broken_file` |
| 5 | `src/browser/BrowserSurface.tsx:1564`, `Pages.tsx:265`, `setupFlow.ts:133` | Three hints still said **Ctrl J** for Lens chat. Since 2026-12-05 Ctrl+J opens Downloads and chat is Ctrl+Shift+L, so the hint opened the wrong thing. **Visible change:** the key chip now reads "Ctrl Shift L" (a wider chip, same style). | Text only. | existing `browserGaps2.test.ts` |
| 6 | `tauri.conf.json` (`frame-ancestors`), `browser/filter.rs` (`refuse_lens_app`, `is_tab_webview`), `host.rs` (`on_web_resource_request`), `blocklist/mod.rs` (`win::attach`), `lib.rs` (the invoke handler). After Campton's decision on Found 1. | A web page could put Lens's own app in a frame inside itself (`<iframe src="http://tauri.localhost/…">`), where it ran with every command (clickjacking), or load Lens's scripts and files as its own. | Three layers. (a) `frame-ancestors 'self'` in the CSP header Tauri sends with every Lens page, in both the release and dev policies: no other site can frame Lens. Checked first: no Lens page frames another Lens page from a different origin (plug-in frames and HTML wallpapers are `asset.localhost` files with no such header; the hub, Agents and X frames are other sites; the parity harness frames its own origin). (b) In a tab webview, every request for Lens's app (`tauri.localhost`) is answered with an empty 403 through Tauri's own hook, which is certain; the tab's request hook also answers 403 for `asset.localhost` and `ipc.localhost`, which is best effort (see Found 1). (c) The invoke handler refuses every command that arrives from a tab webview (`tab-…`), whatever origin the frame has. | `filter::tests::lens_pages_cannot_be_framed_by_other_sites`, `lens_app_files_are_emptied_for_tabs`, `only_tab_webviews_are_tabs` |

Checks: `cargo test --lib -- browser::` 169 pass; `bunx tsc --noEmit` clean; `bun run lint:voice` clean; `bun test` on the browser setup/gap tests pass. `cargo check --target x86_64-pc-windows-msvc` passes (cross-check from Linux; nothing here has run on Windows).

## Found, not fixed

Ordered by how much they matter. "Win" = needs WebView2 to write and prove, so not done blind.

### Security and privacy

1. **A page can still fetch a file from `asset.localhost` if it guesses the full path (Win).** The rest of this finding is fixed (Fixed 6): Lens's app can no longer be framed or loaded inside a page, and nothing in a tab can run a command. What is left: the asset route serves `%APPDATA%\LensUI\wallpapers`, `plugin-frames` and `apps\media` to a page that knows the Windows user name and the file name. The tab's `WebResourceRequested` handler now answers 403 for those hosts, but wry's own handler answers later through a deferral (Tauri reads the file on another thread) and most likely wins. The sure fix is a small wry/Tauri patch (no asset protocol for a webview that asks for none) or Lens's own `asset` handler that checks the webview label. 0.5 day plus a PC check.
2. **The "check for unsafe sites" switch may do nothing (Win).** wry starts WebView2 with `--disable-features=…,msSmartScreenProtection` unless the app passes its own arguments (`wry/src/webview2/mod.rs:337`; `host.rs` copies the same string for the bench). `prefs::win::apply` then sets `IsReputationCheckingRequired`, which cannot turn a disabled feature back on. Tab webviews have their own data folders, so they can pass `additional_browser_args("--disable-features=msWebOOUI,msPdfOOUI")` when the switch is on. Check on a PC with a SmartScreen test page, and measure the cost per navigation first. 0.5 day.
3. **Removing a space leaves its profile on disk.** `remove_space` drops the tabs; `profiles\space-<id>` (cookies, sign-ins, cache) stays for good. If `state.json` is ever reset, new spaces count from `s1` again and inherit the old folders. Delete the folder once the engine lets go (after the last view closes; retry on the next start). 0.5 day.
4. **"Clear browsing data" skips spaces with no open tab.** `browser_clear_data` only reaches profiles that have a live webview and returns a count nobody reads closely. Open a hidden webview per space for the clear, or say plainly which spaces were not cleared. 0.5 day.
5. **A locked space is a curtain, not a lock.** Titles and addresses of its tabs are still in every state event, in history search, in `state.json`, and the profile folder is plain. With Windows Hello missing, `browser_space_lock(lock=false)` unlocks on a click. Fine as a "not over my shoulder" feature; the copy should not promise more.
6. **Site permissions are shared by all spaces.** Saved per origin in one map, so "Allow camera" in Work also holds in Personal. Key by profile if spaces are meant to be separate people.
7. **`LENS_BENCH_CDP` works in release builds.** Any process that can set an environment variable before Lens starts gets a DevTools port on every page (cookies, sessions). Local only, but gate it to tester builds.
8. **Favicon fetch checks the address after sending.** `net::fetch_inner` reads `remote_addr()` from the response, so one GET has already gone to a local-network address (https only, no cookies; low). Resolve and check before connecting, as `fetch_checked` does.
9. **Agent step URL comes from tab state.** `browser_agent_act` gates on `tab.url`, which trails the engine by one worker hop after a redirect. Read the engine's `Source` at the moment of the step.

### Lifecycle and robustness

10. **No crash or hang signal from the engine (Win).** There is no `ProcessFailed` handler. A dead renderer is guessed from eight failed 300 ms polls (2.4 s at best, and a busy page can look dead). Hook `ProcessFailed`: mark the tab crashed at once, offer Reload, and reload a background tab quietly when it is next picked. 1 day.
11. **Zoom from Ctrl+wheel or pinch is never seen (Win).** Only Lens's own Ctrl +/- path stores zoom. The engine's zoom changes the page, `tab.zoom` and the per-site memory stay old, the bar shows the wrong figure, and the engine keeps that zoom for the next site in the tab. Hook the controller's `ZoomFactorChanged` and feed `remember_zoom`. 0.5 day.
12. **A waiting permission ask outlives its tab.** Closing or sleeping the tab leaves the bar up for the rest of its 60 s. Settle and send `permission-done` from `close_view` and `sleep_tabs` (the doc comment on `AnswerSink::take` already says a closed tab does this).
13. **Settings captured when a tab is made.** `on_navigation` closes over `block_trackers`, `https_first` and the extra block list; changing them only reaches tabs opened later (already noted in the 12-05 assessment, still true). Read them from a shared atomic like `blocklist::live()`.
14. **Downloads are matched by address.** `DownloadEvent::Finished` marks the first "downloading" row with the same URL; two saves of one file can swap results. Hold the engine's download id.
15. **State is written under the runtime lock.** `save(&r)` pretty-prints all of `state.json` while holding the lock, from the pages worker on every move inside a page. The download and navigation callbacks on the UI thread wait on the same lock. Mark dirty and write from one debounced thread.
16. **Scroll is lost when the window closes.** `on_frame_closed` runs after the webviews are gone, so tabs come back at the top. Ask on `CloseRequested`, before destroy.
17. `icons.rs:145` and `browser_notes_set` still share a fixed temp name (cache and notes only; move them onto `store::write_atomic`).

### Speed against Chrome

18. **Every request crosses into Lens's UI thread (Win).** `blocklist::win::attach` adds a `WebResourceRequested` filter for `*` on every tab, also when blocking and "ask sites not to track" are both off. Each request then waits for a turn of the UI thread, the same thread that runs every Lens window. This is the largest fixed cost against Chrome, and it grows when Lens is busy. Steps: add the filter only while it is needed; leave images, media and fonts from the page's own site out of it; long term, compile the lists to the engine's own rules. 2 to 3 days with `vs-chrome.mjs` before and after.
19. **Shortcuts pressed in a page wait for a poll.** Ctrl+T, Ctrl+W, Ctrl+Tab and the right-click choices are queued in the page and collected every 300 ms, so they feel up to a third of a second late; Chrome answers in a frame. Use the controller's `AcceleratorKeyPressed` for keys and a web message for menu choices. This also removes three timers (300, 600 and 1500 ms script round trips). 2 days.
20. **After each load, up to five script round trips** (menu, hiding check, hiding, status, scroll), each with a 2 s wait, on its own thread (noted on 12-05). One `afterLoad` op.
21. **An http address costs a cancelled navigation and a thread** before the https try starts. Small; use the engine's own upgrade where it exists.

## Missing (ranked)

| # | What | Why it matters | Days |
| - | ---- | -------------- | ---- |
| 1 | **Engine crash and hang recovery** (`ProcessFailed`, auto reload, "this tab used too much memory") | Today a crash is a guess from polls; the browser process dying takes every tab in the space with no message. | 1 |
| 2 | **Sleep under memory pressure**, not only by time and count: watch free memory and per-tab use, sleep the heaviest idle tabs first; `TrySuspend` and `MemoryUsageTargetLevel = Low` for hidden tabs before closing them (keeps back/forward and form text, wakes at once) | A sleeping tab does free its webview today (`view.close()`), but it loses its history and state. Suspend first is what Edge does. | 2 |
| 3 | **Requests off the UI thread / native blocking rules** (Found 18) | The one thing that can make page loads slower than Chrome. | 3 |
| 4 | **Keys and page events without polling** (Found 19) | Shortcuts feel instant; fewer wake-ups on battery. | 2 |
| 5 | **Private space**: throwaway profile, no history, wiped on close; Ctrl+Shift+N | Expected of any browser. Profiles per space make it cheap. | 1.5 |
| 6 | **Session restore that survives a crash**: back/forward list per tab, scroll, form text; "Restore tabs" after an unclean exit; windows as well as tabs | Sleeping and restarting both drop history today. | 3 |
| 7 | **Print and Save as PDF** (`ShowPrintUI`, `PrintToPdf`), Ctrl+P from the frame as well as the page | Ctrl+P only works while the page has focus. | 1 |
| 8 | **Real find in page** (`ICoreWebView2Find`: count, highlight all, F3 / Ctrl+G) | `window.find` per keystroke (12-05 Top 9). | 1 |
| 9 | **Local crash and slow-load reporter**: engine failures, webview-ready time and load time per site kept on the PC, shown in Tester Hub | Finds regressions without sending anything out. | 1.5 |
| 10 | **Sync through Lens ID**: bookmarks, spaces, open tabs and settings, end-to-end encrypted | The main reason people stay in Chrome. | 8+ |
| 11 | **Extensions** (WebView2 `AddBrowserExtension`, unpacked MV3; start with a password manager and uBlock Lite) | Second main reason. WebView2 supports a subset. | 5+ |
| 12 | **Download manager basics**: pause, resume, cancel, progress and speed for engine downloads, dangerous-file warning | Rows show "downloading" with no bar; matched by URL. | 2 |
| 13 | **More than one window**, drag a tab out | One frame per app today. | 4 |
| 14 | **Shortcut parity**: Ctrl+P, Ctrl+G/F3, Ctrl+U, F12, Ctrl+N, Ctrl+Shift+N, Ctrl+Shift+B, Ctrl+Shift+W, Alt+Home, Ctrl+Enter (.com). Ctrl+Shift+R from the frame is a plain reload, not a hard one. | Muscle memory from Chrome. | 1 |
| 15 | **Certificate and connection info** in the site button; a Lens page for certificate errors with "Go back" first | Trust UI is the engine's default today. | 1.5 |

## Needs a Windows PC check

1. **Fixed 1 and 6:** in a tab, open `http://tauri.localhost/index.html?surface=settings` from the address bar and from a page link. Both must be refused (nothing loads). Then, on any page, in DevTools: an iframe to `http://tauri.localhost/index.html?surface=settings` must stay empty (403), `fetch("http://tauri.localhost/")` must fail, and `fetch("http://asset.localhost/<a real wallpaper path>")` shows whether Found 1 is still open (200 = open, 403 = closed by the hook). Also check every Lens surface still loads its plug-in slots, an HTML wallpaper, the messaging hub and the X widget (they frame other origins; `frame-ancestors` should not touch them).
2. **Fixed 2:** open a Glance (Alt+click a link), close the browser window, open it again: the page shows, no Glance bar.
3. **Fixed 3:** set "Keep at most" to 2 live tabs, open six, switch quickly for a minute: the tab in front never goes blank.
4. **Found 2:** with "check for unsafe sites" on, open a SmartScreen demo page. If it loads with no warning, the switch is a no-op.
5. **Found 11:** Ctrl+wheel on a page, then go to another site in the same tab: is it still zoomed, and what does the zoom figure say?
6. **Found 18:** run `tools/perf/vs-chrome.mjs` with blocking on and off while Lens is busy (drag a window, open the Dock) to see the UI-thread cost.
7. Sleeping tabs: in Task Manager, the renderer for a slept tab should go within a second or two of `view.close()`. The shared browser process for the space stays while any tab of that space is live.

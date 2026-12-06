# Audit: the desktop shell

2026-12-06. Scope: `src-tauri/src/app/`, the taskbar, wallpaper, guardian, failsafe, icon room,
cursors, hot corners, input and key hooks, the updater, the shell commands, and the pages for the
Dock, Top Bar, desktop tab, notifications, wallpaper, overview, quick settings, launcher, desktop
widgets and search. Read only (another agent owns them): `app/watcher.rs`, `app/extra_docks.rs`,
`app/fastwin.rs`, `win_caption_engine.rs`, `commands/theme.rs`, `config.rs` save paths.

Nothing here changes how Lens looks or moves. Two fixes are visible as behaviour, both restoring
what a control already promised: the tray peek lasts as long as it says, and "show desktop" puts
windows back in their old order.

Overall: this area is in good shape. No `unwrap` on IO outside tests, every OS callback is
guarded, every exit path latches the taskbar restore, the hooks have a stall watchdog. The bugs
left were at the seams between parts.

## Fixed

| # | Where | Bug | Fix | Test |
|---|---|---|---|---|
| 1 | `win_taskbar.rs:7,144`, `guardian/journal.rs:149,204`, `guardian/win.rs:365`, `guardian/mod.rs:585` | Lens hides the taskbar with Windows' own auto-hide switch and always turned it off again on the way out. A person who uses "Automatically hide the taskbar" lost their setting every time Lens quit, crashed, hung or restored at sign-in (AGENTS.md §3.2). | The first hide remembers whether auto-hide was already on. Quit, the guardian, the hang restore and the sign-in restore put that back. The flag is in the guardian journal and an updated Lens takes it over in a swap. | `win_taskbar::autohide_tests`, `guardian::journal::tests::the_persons_own_auto_hide_is_kept_when_the_taskbar_comes_back` |
| 2 | `win_taskbar.rs:90,113`, `commands/surfaces.rs:1009` | "Show system tray for a few seconds" (Dock and Top Bar) showed the taskbar for about half a second: the watcher hides any taskbar it finds visible twice a second and knew nothing of the peek. | A peek holds the taskbar shown inside `set_native_taskbar_hidden`; hides are refused until the peek's own timer lets go. | `win_taskbar::peek_tests` |
| 3 | `win_wallpaper.rs:910,938`, `app/setup.rs` (pause monitor) | When Explorer restarts it destroys its desktop layer and the Lens wallpaper window under it. Nothing put the wallpaper back until a display changed or a setting was saved, and Lens went on believing it was attached. | The pause monitor (already once a second) notices an attached window that no longer exists, forgets it and syncs the wallpaper again, every 3 s for up to a minute until it is attached. | `win_wallpaper::reattach_tests` |
| 4 | `app/signin_gate.rs:79` | The sign-in wait was timed on the wall clock. Windows often sets the time during sign-in; a jump back held the 3 s "desktop is ready" count, and Lens, until the clock caught up. | A clock that only goes forward. | `signin_gate::tests::the_wait_is_timed_on_a_clock_that_never_goes_back` |
| 5 | `app/start_ask.rs:89,170` | "Start Lens?": when the card's page was late, Lens started without asking but the hidden card window and its page stayed for the whole run. A page arriving just as the deadline passed could also put a card on screen whose buttons did nothing. | The deadline closes the card. "On screen" is claimed under the answer lock, and an answer that comes too late still closes the card. | `start_ask::tests::a_card_given_up_on_is_closed_and_never_left_on_screen` |
| 6 | `win_update.rs:280` | A failed background update check (no network at sign-in) stayed as the status in Settings for the whole run, however many later checks worked. | A later "up to date" quietly replaces old news (an error, idle, up to date). Anything in progress or ready is never replaced quietly. | `win_update::tests::an_old_failed_check_does_not_outlive_one_that_worked` |
| 7 | `win_hotcorners.rs:282` | "Show desktop" (hot corner) brought windows back front to back, so each landed on top of the one before and the stack came back upside down. | Restored back to front. | `tests/win_hotcorners.rs::show_desktop_brings_the_front_window_back_on_top` |
| 8 | `src/surfaces/NotificationOverlaySurface.tsx:67` | A toast clicked or closed under the pointer never gets a mouseleave, so it stayed "hovered" and its 800 ms check ran for good: one leaked timer per clicked toast, in a window meant to sleep. | Dismissing forgets the hover. | `src/__tests__/notificationOverlay.test.ts` |
| 9 | `src/surfaces/NotificationOverlaySurface.tsx:75` | A toast arriving while the last one was leaving was hidden with it: the "hide the window" timer did not look again. | The timer hides only if nothing is showing. | same file |
| 10 | `src/search/calc.ts:121` | The search calculator answered `-2^2` with 4. Every calculator says -4. | A sign in front applies to the whole power. `2^-1`, `2^3^2`, `(-2)^2` unchanged. | `src/__tests__/search.test.ts` (5 new cases) |

## Found, not fixed

| Where | What | Why not, and the fix |
|---|---|---|
| `app/watcher.rs:590` | The taskbar re-hide has no notion of "someone showed it on purpose" (fixed for the peek from the taskbar side, see 2). | Another agent is rebuilding the watcher. Keep the guard in `win_taskbar`. |
| `icon_room/mod.rs` (`run`, exit branch) | Icons moved clear of the Dock are put back on exit only if this run has looked at the displays. A crash, then "Start Lens?" then "Not now", leaves them moved until the next full run. The guardian does not put icons back after a crash either (it would need COM). | Small (icons sit a row away). Fix: read the displays in the exit branch when the journal has moves. 0.5 d. |
| `guardian/mod.rs` (`snapshot`) | `wallpaper_attached` covers the main screen only. A Lens killed with only another screen's wallpaper attached gets no wallpaper repaint. | Rare (the main one is attached whenever any is). One line: also true when `EXTRA_HWNDS` is not empty. |
| `commands/power.rs` (`power_action_cmd`) | Sign out, restart and shut down show the taskbar and undo window styling, then the watcher puts both back within half a second, then the session-end handler restores again. Harmless, but the taskbar flickers on the way out. | Drop the early restore and rely on the session-end handler, or hold like the peek. Needs a PC check. 0.5 d. |
| `commands/surfaces.rs` (`peek_native_taskbar_cmd`) | A sync command that sends a message to Explorer (`SHAppBarMessage`) on the main thread. A hung Explorer holds every Lens window. | Mark it `#[tauri::command(async)]`. Left because other agents are in that file. |
| `input.rs` (`foreground_blocks_input`) | Opens the foreground process and reads its path four times a second while any hook is claimed. | Cache by foreground window handle. 0.5 d. |
| `win_hotcorners.rs` (`ensure_thread`) | Polls the pointer every 40 ms while hot corners are on, moving or not. | Drive it from the mouse hook or back off while the pointer is still. 1 d. |
| `app/mainwatch.rs` | Pings the main thread every 500 ms for the whole run. | Ping only while a window is shown, or lengthen when idle. 0.5 d. |
| `win_update.rs` (`tokio_sleep`) | Each background check loop parks a blocking pool thread for 15 to 30 minutes. | Use a timer. Trivial. |
| `app/single_shell.rs` | A second launch while the first Lens is hung waits 12 s and exits silently. | Say so, or wake the guardian's "Lens isn't responding" question. 0.5 d. |
| `win_taskbar.rs` | If Explorer is not up yet, hiding records "hidden by Lens" without having hidden anything. The watcher corrects it on its next pass. | Cosmetic in the journal only. |
| `src/surfaces/NotificationOverlaySurface.tsx` | Do not disturb is read from `localStorage` in the page as well as decided in Rust (`should_show_popup`). Two sources of truth. | Let Rust decide alone. 0.5 d. |
| `src/i18n` | Only one shell page uses `useT()`. `EXTRACTION.md` lists the strings; the Dock, Top Bar, toasts, tray menu and every `aria-label` are English only. | See Missing 3. |

## Missing (ranked)

| # | What | Value | Effort (agent-days) |
|---|---|---|---|
| 1 | One "Explorer restarted" signal. `attention.rs` already hears `TaskbarCreated`; the wallpaper (fix 3), desktop widgets (3 s re-assert), the taskbar hide and the tray host each find out their own way. One event, everyone re-syncs at once. | Lens comes back whole after an Explorer crash, with fewer polls. | 2 |
| 2 | A real-PC shell soak in CI (label `ready`): kill Explorer, kill Lens, hang Lens, unplug a display, change scale, sleep and wake, sign out, each followed by "is the taskbar, wallpaper, icon layout and auto-hide as the person left it". The guardian has unit tests but no end-to-end proof. | Catches exactly the class of bug in this audit. | 4 |
| 3 | Wire i18n through the shell pages and the tray menu. | Lens reads in the person's language. | 3 |
| 4 | The guardian puts desktop icons back after a crash (it has the icon room journal on disk). | Closes the last thing a killed Lens leaves changed. | 2 |
| 5 | Display changes by event (`WM_DISPLAYCHANGE`, `WM_DPICHANGED`) instead of the 2 s display key poll. | Docks and wallpapers follow a monitor change at once. | 2 (watcher) |
| 6 | Update rollback: keep the previous build and offer "Go back" when the new one fails to start twice (the boot guard already counts). | An update can never strand a person. | 3 |
| 7 | Toast actions for more than the Spotify question (snooze, open, reply), with keyboard access. | Notifications become useful, not just visible. | 2 |
| 8 | Search calculator: currency and time zones offline tables, and results that keep full precision when copied. | Parity with Spotlight and PowerToys Run. | 2 |

## Needs a Windows PC check

1. Fix 1: turn on Windows' "Automatically hide the taskbar", start Lens with "hide the Windows
   taskbar", quit: auto-hide is still on. Same after killing Lens (guardian) and after an update
   swap. With auto-hide off, quitting still turns it off.
2. Fix 2: click "Show system tray for a few seconds": the taskbar stays 8 s, then goes.
3. Fix 3: with a Lens wallpaper on, restart Explorer (Task Manager): the wallpaper is back within
   a few seconds on every screen. If Tauri keeps the dead window's label, the sync will not
   rebuild it: then `sync_wallpaper` needs to drop a window whose handle is gone first.
4. Fix 7: three overlapping windows, hot corner "show desktop" twice: same window on top as
   before.
5. Fix 5: hard to hit by hand; check that a normal "Start Lens?" still shows, starts and closes.
6. Mixed DPI (100 % + 150 %): Dock previews, flyouts and the "Start Lens?" card land on the right
   screen at the right size. Read as correct in code (`app/place.rs` hops sizes across scales).

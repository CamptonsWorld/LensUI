# Clean start-up: nothing before the ask, the setting is the truth

Status: built on release/0.7.2 (this commit). Unit tests and source checks added; not yet tried
at a real sign-in.

## The ask (Campton, 2026-12-10)

> clean up my lens loading flow on startup, its loading some of it anyway before asking and with
> the setting off, this needs to be clean for users too and non-invasive
>
> and then the process of loading carefully instead of flashing in users face. it should be
> seamless and fast, for all machines

## What was wrong (found on CAMPTOP, Lens 0.7.1, and in the code)

1. **"Start Lens?" held back only the reveal.** `start_ask` made the reveal wait, but setup still
   ran in full behind the card: the window tracker (6 window hooks), the wallpaper (attached to the
   desktop), desktop widgets (the desktop row tucks Windows' icons away), the MCP server, the
   browser bridge, voice, timers, clipboard history, hot corners, Alt+drag, Lens's global keys
   (Alt+Space, Alt+A, Alt+`, Alt+W), the tray icon, the start-up windows and the watcher. The log
   of the last three starts shows all of it before "Setup complete", with no wait for the answer.
2. **The wallpaper and the desktop row changed the desktop early on every start**, ask or not:
   both ran in setup, seconds before the Dock and Top Bar came on screen together.
3. **"Start with Windows" off did not always mean off.** The setting only touched the `Run` entry
   when it changed. An entry left by an older Lens, another copy of Lens (Lens Live shares the
   settings) or a restored backup kept starting Lens at sign-in.
4. **Older `Run` entries had no `--autostart`.** Those starts looked like a click on the shortcut:
   no sign-in wait, no "Start Lens?", a full take-over at sign-in.
5. **An update chosen at a sign-in start asked again.** The installer starts the new Lens with the
   old one's arguments (`--autostart`), so it waited for the desktop and asked "Start Lens?" a
   second time, seconds after the person pressed Restart to update. CAMPTOP, 2026-12-10: sign-in
   10:01:10 (0.7.0), update 10:02:51, a second sign-in start of 0.7.1 at 10:02:55.

## What it does now

- **Before the answer, only the hidden pages load.** `run_setup` (app/setup.rs) does the quiet
  part: load guard, page watchers, placing the hidden Dock/Top Bar/desktop tab, the reaper, the
  taskbar/icon repair and the window styling kept for the reveal. Everything else moved into
  `start_live`, including what lib.rs used to start before setup (bridge, voice, timers, app list
  prewarm, Mission Control, the Lens Apps icon open). A normal start runs `start_live` at once; a
  start that asks runs it on the main thread after **Start**. **Not now** quits with nothing
  started.
- **The desktop changes once.** The wallpaper attaches and the desktop row starts at the reveal
  (`loadguard::on_reveal`), in the same moment as the Dock, Top Bar and taskbar. Their pages still
  load hidden before that.
- **The setting is the truth.** `autostart_guard::respect_startup_setting` runs at every start
  before the sign-in wait: with "Start with Windows" off it removes any `Run\LensUI` entry, and a
  sign-in start exits before anything (no window, no hook, no guardian). With it on, an older entry
  without `--autostart` is rewritten. Settings that can't be read change nothing.
- **An update never asks twice.** `win_update` writes `update-restart.marker` just before the
  installer runs; the next start (within 10 minutes) skips the sign-in wait and the ask, once.

## First run (Campton, 2026-12-10: "ensure our fresh user setup is the fullscreen thing and updated to match our new features and onboarding flow")

- **The setup comes first, full screen.** A fresh Lens (`onboardingCompleted` false) builds the
  setup window before every other start-up window and opens it at once, filling the whole display,
  instead of after the take-over and the other windows. The loading bar goes as it comes up
  (`app/first_setup.rs`). It covers the Windows taskbar too: while it holds the take-over, the
  setup window stays above the taskbar (`set_always_on_top`, `commands/surfaces.rs`
  `fit_setup_to_screen`), so nothing of Windows shows round it and nothing on Windows changes
  (clean-PC check, 0.7.3). Sized to the whole display without that, it went under the
  always-on-top taskbar and Back and Next were hidden (0.7.2 real-PC check). Opened again later,
  setup fills the work area as an ordinary window: a Dock or Top Bar that hides slides away from it,
  and it leaves room for one that stays (Dock Auto-hide: Never, Top Bar Auto-hide: Always show).
- **Hide the Windows taskbar is a choice.** It is Lens's default, so the "already on" rule never
  offered it; a first setup now shows it on the Choose page, ticked, tagged Changes Windows
  (`flow.ts` `ON_BY_DEFAULT`). Unticked, Finish keeps the taskbar; ticked (or Skip), it goes when
  Lens takes over. The way back: Settings › Dock & Bar, and Remove all Lens changes.
- **The take-over waits for Finish.** The reveal holds until setup is finished or skipped (or its
  window closes), so the Dock, Top Bar, wallpaper, desktop row and window styling arrive once,
  already in the colours and layout just picked. Never trapped: no setup window within 45 s and
  Lens starts as usual. The desktop tour starts 1.5 s after Finish so the Dock is on screen.
- **Updated for what's new:** How Lens works says Lens starts with Windows only if you turn it on,
  and asks first; Start Lens with Windows says the same on the Choose page; the Lens Browser page
  says sign-ins come along (Sign in with Google, passwords from Chrome or Edge). A marked slot in
  `src/setup/catalogue.ts` is kept for Lens Buddy's own setup (the Buddy thread fills it).
- Services (hotkeys, tray, MCP) still start during the first-run setup; only what shows or changes
  the desktop waits. The setup's own pages call some of them (Lens Apps, AI checks).

## Tests

- `autostart_guard`: `the_run_entry_follows_the_setting`, `reads_the_stored_start_with_windows_switch`,
  `only_a_recent_update_skips_the_ask`.
- `first_setup`: `only_a_fresh_lens_holds`, `the_hold_always_ends`.
- `setup`: `nothing_hooks_or_shows_before_start_lens_is_answered` (source check: nothing that hooks,
  registers keys, adds the tray icon, starts a service or changes the desktop comes before the ask
  in `run_setup`, or in lib.rs's setup).

## Try it on a PC

1. Settings › Start with Windows on, Ask before starting on. Sign out and in. Before pressing a
   button: no tray icon, Alt+Space does nothing, the wallpaper and desktop icons are as Windows
   left them. Press Start: one change, Dock and Top Bar and wallpaper together.
2. Not now: nothing of Lens stays (Task Manager shows no lens-ui.exe a few seconds later).
3. Start with Windows off, then add `HKCU\...\Run\LensUI` by hand pointing at lens-ui.exe
   `--autostart`. Sign in: Lens doesn't start, and the entry is gone.
4. Restart to update from a sign-in start: the new Lens comes up without asking.

## Next (not in this commit)

- Log lines have no time stamps and the installed build logs no "Sign-in:" lines through
  `eprintln!` alone: add the time to `win_crash` log capture so start-up order can be read.
- First-run profile (Light/Balanced/Full) from the beta readiness plan decides which services
  `start_live` starts on a low-end PC.

# Settings opens first time, on the right page (0.7.4)

ORION, 2026-12-14: "Sometimes the first launch of settings windows breaks, shows the wrong window,
or takes about 3 times to open."

## When Settings is built

| Setup | Settings window |
| --- | --- |
| Balanced / Full, "Create rarely used windows on demand" off | built at start-up, after the reveal (`build_lazy_windows`) |
| "Create rarely used windows on demand" on, or Light | built on the first press (`ensure_window`, first use) |
| Light, hidden for a while | closed by the reaper (`kept_page_wait`), built again on the next press |

A window is registered with Tauri before its page has mounted. Its page says it is listening
with `surface_ready_cmd` (main.tsx `ReadySignal`).

## Causes found (0.7.3 code)

1. **Several presses during a start-up build all ran.** Each press during the start-up build
   started its own waiter, and each waiter ran its press: the gear's toggle opened Settings, then
   closed it, then the next press opened it ("about 3 times").
2. **A press after a start-up build ran before the page listened.** The waiter ran as soon as the
   window was registered, not when its page was up. The page missed `lens://settings-tab` and the
   glide events.
3. **Pages of Settings were lost on first open ("wrong window").** About 20 callers (Lens Music,
   search, Lens Magic, updates, notifications, the Lens menu) do `open_surface("settings")` and then
   send `lens://settings-tab` at once. While Settings was being built, nothing was listening yet, so
   it opened on Quick settings. Two callers had a 700 ms "say it again" patch, which a slow first
   build outran. From the tray, the page was never sent on a first open.
4. **The tray showed Settings with a plain `show()`**, with no glide "pre"/"open" events and no
   surface state. A page that last closed in its see-through exit pose stayed invisible on screen,
   and Lens thought it was hidden: the next gear press "closed" it, the one after opened it.
5. **A small gap at the start-up claim.** `lazy_building` was set before `setup_building`, so a
   press in between was taken for a first-use build's and dropped.
6. **A press while the reaper (Light) was closing Settings** landed on the dying window and did
   nothing.

## Fix

- `ensure_window` keeps **one waiting press per window, latest wins** (`queued_presses`). It is
  also the lock taken before `lazy_building`/`setup_building` wherever a build is claimed or let go,
  so a press is never lost or run twice. Steps (pure, tested: `first_use_step`): Use, NotLazy,
  Queue (replace the waiting press), WaitForBuild (start-up or first-run setup build: wait for it,
  then for its page, at most 4 s), WaitForClose (reaper closing it: wait until it is gone, then the
  press builds it again), Build.
- `surfaces::watch_settings_asks` notes every `lens://settings-tab`. As soon as a Settings page's own
  listener is in place, it asks which page it missed (`settings_asked_cmd`: the last ask from the
  last 30 s, given once). This covers every caller without changing them; the 700 ms patches are
  gone. Until 0.7.7 the ask was sent again when the page reported ready instead. On a busy PC that
  was still too early: the report could overtake the listener on its way to Lens Core, and Settings
  opened on Quick settings (seen on GitHub's Windows PC, Dec 24).
- The tray's Lens Control Center, Check for updates and Report a problem go through
  `open_surface`. `then` events (update check) wait for the page.
- The reaper never closes a window that a press is waiting for.

## Test matrix (CAMPTOP, before the PR merges)

For each of: Light, Balanced, Full; and "Create rarely used windows on demand" on and off.
Quit Lens, start it, then straight away:
1. Press the Dock's gear once: Settings opens once, on Quick settings.
2. Press the gear three times quickly: it opens once and stays open.
3. Lens Music › Settings link (or search "music settings"): Settings opens on Music.
4. Tray › Check for updates: Settings opens on Help & Feedback › Updates and checks.
5. Light only: leave Settings closed for over 10 minutes (Lens then closes its page), then press the gear.

Logs: `%APPDATA%\LensUI\logs\lens.log` lines "replaces the waiting one", "did not report ready",
"asked for while it was being built".

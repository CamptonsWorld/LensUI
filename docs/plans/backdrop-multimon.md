# Backdrop on many screens: stays put, never flashes (0.7.4)

ORION, 2026-12-14: "sometimes the background image glitches too when using multiple monitors".

## What CAMPTOP showed (read-only, 2026-12-14)

- Windows 26300 (24H2+ desktop layout). Screens: (-2560,-517) 2560x1600 at 175 %, (0,0)
  1920x1080 primary, (1920,0) 1920x1080. One wallpaper window per screen, all in the WorkerW
  inside Progman, each exactly on its screen at that moment.
- Explorer keeps 13 hidden, empty top-level WorkerW windows.
- In one run the screens changed many times (a game took the primary to 1176x664 and 800x600; the
  laptop panel showed up once as 1920x1080). The host WorkerW changed 8 times.
- Every wallpaper page shares one renderer with every other Lens page (`--process-per-site`).

## Causes

1. **Offsets after a screen change.** A wallpaper is placed relative to its host's corner (the
   virtual screen's corner). When Explorer re-lays its layer out after Lens attached, every
   screen's wallpaper shifts until something attaches again.
2. **A hidden host.** The classic search ("the WorkerW after the window with the icons") runs
   first and accepts any WorkerW. On 24H2+ a hidden top-level WorkerW can sit there; a wallpaper
   parented into it is not drawn, so the Windows wallpaper shows on every screen.
3. **White flash on side screens.** The main wallpaper waited for its page before attaching; the
   other screens' windows were attached the moment they were built, showing WebView2's blank page.
   The wait also read the surface-ready set, where every wallpaper page reports as "wallpaper", so
   a side screen's page could pass for the main one.
4. **Pause lost for new windows.** The pause monitor sends only changes. A window built after the
   last change (every side screen's, after a rebuild) never heard it and drew on under a maximised
   app, while locked or idle.
5. **Main pause checked the primary screen**, not the screen the main wallpaper is on.
6. **Every sync moved every window onto itself** with a frame change and asked Explorer for its
   WorkerW twice per screen, redrawing all screens on any setting change.
7. Builds re-synced from their own threads, so two syncs could run at once.

## Fixes (`win_wallpaper.rs`, `commands/wallpaper.rs`, `WallpaperSurface.tsx`)

- `pick_host` (pure, tested): 24H2 layout first; a classic WorkerW only when visible.
  `current_host` looks without messages; `find_wallpaper_host` asks Explorer, then looks.
- `PLACED` records each attached window and its screen. `keep_in_place`, once a second from the
  pause monitor: a window whose host changed, whose host is hidden, or that moved is put back
  (`misplaced`, pure); a hidden host asks for a full sync. `Mend` backs off 2, 4, 8 … 60 s while a
  window keeps slipping, so it never fights Explorer in a loop. Each fix is logged as
  `wallpaper window …: …; put back`.
- `attach_raw` does nothing when the window is already in place in a drawn host.
- Pages report `wallpaper_ready_cmd(label)` once their state is read and rendered; both the main
  and side-screen builds wait for their own label (3 s limit) before attaching, and a sync never
  attaches a window whose build is still waiting.
- `wallpaper_pause_now_cmd(label)`: a page asks for the current pause when it starts.
- The main wallpaper pauses for its own screen (`main_origin`).
- Build threads hand their sync to `sync_wallpaper_soon` (one wallpaper thread).
- Side-screen windows lose their minimise/maximise boxes when attached, like the main one.

## Left alone

- At 175 % the wallpaper windows report DPI 96 (they live in Explorer's tree) while WebView2
  draws at 1.75; its render window is 2561x1602 inside a 2560x1600 window. Clipped by the window,
  nothing visible.
- One shared renderer: a wallpaper renderer crash takes every Lens page with it (the renderer
  watchdog reloads them). Splitting the wallpaper out needs another origin; not in this pass.
- About 2 s main-thread stalls right after a screen change (lens.log), likely the Docks' rebuild;
  for the window-placement work.

## Test on a PC

1. Lens wallpaper on, three screens. Start a game that changes resolution, quit it: no screen's
   wallpaper stays shifted or shows the Windows wallpaper for more than about a second.
2. Turn a screen off and on, or change the laptop panel's scale: no white flash on side screens.
3. Maximise an app on a side screen, then turn the wallpaper off and on: that screen's wallpaper
   comes back paused (lens.log, Smoothness probe or GPU use).
4. Change a wallpaper setting: other screens don't blink.
5. `lens.log`: look for `wallpaper window … put back`; it should show up only around screen changes.

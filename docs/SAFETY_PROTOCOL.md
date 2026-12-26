# Safety protocol: Lens in six segments

Living doc. It says what each part of Lens owns, in what order the parts start and stop, and what
happens to each one however Lens ends. [`FAILSAFE.md`](FAILSAFE.md) holds the mechanisms
(isolation, breakers, kill switches, the guardian); this page is the protocol that ties them
together. Change it in the same PR as any change to start-up, Quit or the guardian.

The promise behind it: **however Lens ends, the person gets their Windows back**: the taskbar
where they had it, their desktop icons and wallpaper, other apps' windows unchanged, no sound cut
off mid-click, no helper program left running, and no Lens window left on screen.

## 1. The segments

| # | Segment | Owns |
|---|---|---|
| 1 | Shell surfaces | Lens's own windows and their WebView2 pages: Dock, Top Bar, Settings, pop-outs, the live wallpaper window |
| 2 | Windows changes | Everything Lens changes outside itself: the taskbar (hidden, auto-hide), desktop icons, the wallpaper, other apps' window styling (see-through, recoloured, pinned, minimised for a workspace), Explorer as the shell, the sign-in restore entry, the Start menu links |
| 3 | Input hooks | Low-level keyboard and mouse hooks: the Win key, Alt+Tab, Dock numbers, tiling and app hotkeys, Alt+drag, hot corners, the selection bar, clipboard history |
| 4 | Audio and media | Lens's own sounds (earcons), the Voice microphone, spoken replies, audio and video in Lens pages |
| 5 | Services and helper programs | The MCP server, the tray host, Lens Mobile, background work, and helper programs Lens starts: whisper, ffmpeg, yt-dlp, the Claude plan CLI, transcription |
| 6 | Guardian and recovery | The guardian process and its keeper, the journal, the start-up sweep, `exits.log` and dumps, `--quit`, `--give-windows-back`, Safe Mode, the crash-loop guard |

### Segment 1: Shell surfaces

* **Isolation.** Each surface is its own WebView2 page with its own error boundary: it reloads once,
  offers Reload, and switches off after three faults (FAILSAFE §1). Every Lens window is a
  top-level window of the Lens process, so none outlives it.
* **Load.** Built hidden and click-through; revealed together once their pages report ready
  (`app/loadguard.rs`). A page that never reports ready stays hidden and is retried.
* **Unload.** `lens://leaving` fades every surface out together (150 ms), then they are hidden,
  and their pages are torn down last, just before the process exits.
* **Health check.** The liveness check reloads a page that stops answering; `app/mainwatch.rs`
  pings the main thread every 500 ms.
* **Recovery.** A WebView2 renderer that dies is reloaded; Lens keeps running. A frozen main thread:
  after 6 s (12 s while starting) every Lens window is cloaked (`app/hang_cloak.rs`) so it cannot cover the person's
  work, and uncloaked when the thread answers again. `LENS_TEST_FREEZE_UI_SECS=N` freezes the
  main thread once, 30 s after start, to test it. A start that is still building its first windows
  after 90 s ends itself and starts again (`app/start_watch.rs`, FAILSAFE §6).
* **Guardian.** Nothing to do: Lens windows end with the Lens process.
* **Kill switch.** None (the Dock and Top Bar are Lens). `windowButtons` switches off Lens frames on
  other apps' windows.
* **Tests.** `tests/e2e/failsafe.mjs` (surface throws, renderers killed), `loadguard` and
  `hang_cloak` unit tests.

### Segment 2: Windows changes

* **Isolation.** Every change is written to the journal (`guardian/journal.rs`) within a second,
  and at once for the taskbar and icons. Every kind of change has a row in the change registry
  (`changes.rs`) with its undo.
* **Load.** After the surfaces: the taskbar is hidden once the Dock is up (if the Dock never comes
  up, the taskbar comes back, B-21), and only while a guardian is confirmed watching
  (`guardian::watching`); window styling starts on the reveal. Until setup is finished or skipped,
  styling waits even if the reveal went ahead (`app/first_setup.rs`), and hiding the taskbar is
  off until the person picks it (docs/SAFETY_STANDARDS.md S4). Calls into Explorer's taskbar wait
  at most 1.5 s and use the async forms, so a frozen Explorer never holds Lens. The desktop icons,
  the wallpaper behind them, tiling and window layouts follow the same rule: a window that isn't
  answering is skipped, and one that stops halfway costs a set time, never the whole step.
* **Unload.** Window styling is reverted alongside segments 3 and 5; then the taskbar and wallpaper
  come back together; then Explorer if Lens was the shell; then the journal is marked `clean`.
* **Health check.** While a release Lens has changed anything outside itself, the sign-in restore
  entry (`RunOnce\LensUIRestore`) exists; the journal thread checks every 15 s and writes it again
  if something removed it. When Lens itself turns auto-hide on, it leaves a marker
  (`%APPDATA%\LensUI\taskbar-autohide.json`), so a later Lens never mistakes that for the
  person's own setting.
* **Recovery.** The guardian's plan (FAILSAFE §11): taskbar shown and out of auto-hide (unless the
  person had it on before Lens), icons, window styling, pins, minimised windows, wallpaper.
* **When time is short** (a crash, the end of the session) every restore step starts at once, the
  taskbar first, and Lens waits at most 4 s or 3.5 s for them.
* **Kill switches.** `taskbar`, `windowHook`, `windowButtons`, `tray`, `workspaces`.
* **Tests.** `guardian::journal`, `guardian::autohide` and `win_taskbar` unit tests;
  `tests/e2e/failsafe.mjs` (`guardian-killed`, `guardian-frozen`, `guardian-quit`).

### Segment 3: Input hooks

* **Isolation.** One owner per hook (`input::claim`); handlers run behind the breaker, which benches
  a handler after three timeouts so Windows never drops the hook for the whole PC.
* **Load.** During setup, from the saved settings; Safe Mode installs none. The global shortcuts
  (palette, widgets, Launcher, Overview) wait until setup is finished or skipped (`app/hotkeys.rs`).
* **Unload.** Released in parallel with segment 5 and the styling revert, within the 2.5 s limit.
* **Health check.** The breaker counts timeouts and panics per handler. The watchdog counts
  Windows dropping a hook, and stalls, per hook: three in ten minutes and that hook rests for five,
  leaving the device to Windows. Any gap resets half-made gestures, so a button-up or Alt-up that
  went by unheard never leaves a drag or a cycle running. Keys a protected combo let through
  (such as Ctrl+Alt+Del, Ctrl+Shift+Esc and Win+L) pass on their key-up too.
* **Recovery.** Windows removes a process's hooks when it ends, so a dead Lens holds no input.
* **Guardian.** Nothing to do.
* **Kill switches.** `keyboard`, `altDrag`, `hotCorners`, `tiling`, `appSummon`, `clipboard`,
  `selectionBar`.
* **Tests.** `guard`, `call` and `breaker` unit tests; the input soak.

### Segment 4: Audio and media

* **Isolation.** Each page has one shared sound output (`src/ui/sound/output.ts`), made on the
  first sound and suspended 1.5 s after the last, so Lens holds no Windows audio stream at rest.
  The Voice microphone opens only after Lens is on screen and never while it quits
  (`voice::mic_allowed`).
* **Load.** Last, and only on demand: a sound when one plays, the microphone when Voice listens.
* **Unload.** First. Quit stops Voice (microphone and spoken replies) before anything fades, and
  every page fades its sound out over 60 ms and closes it, pauses its media and cancels speech on
  `lens://leaving` and again when the page goes away (`pagehide`).
* **Health check.** None needed at rest: no stream is open.
* **Recovery.** Windows closes a process's audio streams when it ends. Lens changes no Windows
  audio setting on its own, so there is nothing to put back.
* **Guardian.** Nothing to do.
* **Kill switch.** None in `features.json`; Voice has its own on/off in its settings.
* **Tests.** `soundOutput.test.ts`, `quitLeaving.test.ts`, `power::tests::quit_keeps_the_safety_protocol_order`.

### Segment 5: Services and helper programs

* **Isolation.** Helper programs join a job object (`failsafe/job.rs`) that ends them when Lens
  ends, however it ends. Apps the person launches from Lens break away from it and keep running.
  The guardian is started outside it.
* **Load.** After the config, during setup; heavy work starts after the reveal.
* **Unload.** In parallel with segment 3 (`Together`), each step capped so Quit never waits more
  than 2.5 s.
* **Health check.** The breaker pauses a service after three faults a minute.
* **Recovery.** The job object; a service the breaker paused has **Turn back on** in Safety net. A job
  Windows can't start a thread for is skipped and logged (`failsafe/thread.rs`); it never ends Lens.
* **Guardian.** Nothing to do: the job object already ended the helpers.
* **Kill switches.** `mcp`, `ai`, `command`, `tray`.
* **Tests.** `failsafe::job` unit tests (every helper joins; the guardian and launched apps don't).

### Segment 6: Guardian and recovery

* **Isolation.** A separate copy of the exe, started through a launcher so it is not Lens's child.
* **Load.** First, before the config is read: the guardian starts and sweeps up after any Lens that
  died earlier (`guardian::start`).
* **Unload.** Last: the journal is marked `clean` only after everything else is back.
* **Health check.** The keeper restarts a guardian that ends while Lens runs, waiting 2, 5, 15,
  then 60 s, and never gives up; it logs how each guardian ended.
* **Recovery.** After a crash, a stuck start or a fresh start the guardian starts Lens again, at most
  twice in 10 minutes and four times in an hour, then asks (FAILSAFE §14). An update that doesn't
  start offers the version before it (FAILSAFE §6). See FAILSAFE §11, plus **Give Windows back** in the Start menu
  (`lens-ui.exe --give-windows-back`) for the person, and `lens-ui.exe --quit` for scripts.
* **Kill switch.** `LENS_NO_GUARDIAN=1`, debugging only; never in `features.json`.
* **Tests.** `guardian::*` unit tests; `tests/e2e/failsafe.mjs`.

## 2. The global order

**Start:**

1. Guardian and journal; sweep what an earlier Lens left (segment 6).
2. Config, with kill switches and Safe Mode applied.
3. Services and hooks from the saved settings (segments 5 and 3).
4. Surfaces, built hidden, revealed together (segment 1).
5. Windows changes: the taskbar once the Dock is up, styling on the reveal (segment 2).
6. Audio on demand (segment 4).

**Quit, update restart, or the end of the session:**

1. Audio: Voice stops; pages fade and close their sound (segment 4).
2. Surfaces fade (150 ms) and hide (segment 1).
3. Hooks, services, window styling and Night light let go in parallel (segments 3, 5, 2).
4. The taskbar (shown first, its auto-hide setting after) and wallpaper come back, then Explorer
   (segment 2).
5. The journal is marked `clean` (segment 6); hidden pages are torn down; Lens exits.

Surfaces fade before hooks and services let go, not after, so the person never sees a Lens window
that has stopped working; they are already invisible while the slower steps run. The unit test
`commands::power::tests::quit_keeps_the_safety_protocol_order` pins this order.

## 3. Every way Lens can end

| How Lens ends | 1 Surfaces | 2 Windows changes | 3 Hooks | 4 Audio | 5 Services, helpers | 6 Guardian |
|---|---|---|---|---|---|---|
| Quit | Fade, hide, torn down | Put back by Lens | Released | Stopped first, faded | Stopped; helpers end | Sees `clean`; nothing to do |
| Update restart | As Quit (instant swap keeps them for the new Lens) | Handed over to the new Lens | Released | Stopped first | Stopped | `handover`; acts only if the new Lens dies too |
| Panic | Panic hook hides them | Panic hook puts back the taskbar and wallpaper | Released by the hook | Stopped by the hook | Stopped; helpers end (job) | Puts back the rest from the journal |
| Native crash | End with the process | Not put back by Lens | Windows removes them | Windows closes streams | Helpers end (job) | Puts back everything; logs the exit code |
| WebView2 renderer crash | That page reloads | Unchanged | Unchanged | That page's sound stops | Unchanged | Nothing: Lens is still running |
| WebView2 browser process ends | Every page is gone; Lens switches to a fresh Lens (or quits) | Handed to the fresh Lens, or put back by Quit | Released | Gone with the pages | Stopped | `handover` or `clean` |
| Killed (Task Manager, `taskkill /F`, End process tree) | End with the process | Not put back by Lens | Windows removes them | Windows closes streams | Helpers end (job) | Puts back everything; logs "ended from outside" |
| Stuck while starting | None yet, or hidden | Put back, if anything was changed | Windows removes them | Nothing plays yet | Helpers end (job) | Puts back what is left, starts Lens again |
| Frozen | Cloaked after 6 s (12 s while starting) | Taskbar and icons back after 6 s | Windows drops a stuck hook | Streams stay until it ends | Running | Asks at 20 s; on Yes writes a dump, ends Lens, puts back everything. Opening Lens again asks the same |
| Sign-out, shut down, restart | Ended by Windows | Put back by the session-end restore | Released | Stopped | Stopped | Sees `clean` |
| Power loss | Gone | Not put back | Gone | Gone | Gone | Gone too: the sign-in entry puts everything back at the next sign-in |

## 4. Ending Lens from a script or a tool

Ask first, force last:

1. `lens-ui.exe --quit` (or `tools/dev/quit-lens.ps1`), which asks every running Lens to quit and
   waits up to 12 s (a busy PC can take that long to put everything back). Exit code 0 means none is left.
2. Only then force, and only the Lens on the desktop: `quit-lens.ps1 -Force`. Never `taskkill` by
   name, as the Claude app and the browsers run lens-ui.exe helpers of their own. The e2e suites use
   `tests/e2e/kill-lens.mjs`, which spares the installed Lens. `Fix-My-Desktop.bat` falls back to the
   name when `quit-lens.ps1` couldn't end Lens: it is there for a desktop that is stuck.

A forced kill is safe (the guardian puts things back), but it skips the fade and the sound fade.

The uninstallers follow the same order: `--quit` first, then end only this folder's
lens-ui.exe, if it is still running. **Uninstall Lens completely** (`--uninstall-completely`, docs/FAILSAFE.md §13) asks,
then quits Lens and gives Windows back before it deletes anything.

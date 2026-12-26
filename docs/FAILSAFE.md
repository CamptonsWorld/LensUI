# Failsafe engineering

One fault must never break the desktop. Lens sits where the taskbar, the Start key and Alt+Tab
used to be, so a bug in one feature cannot be allowed to take the others, or Windows itself, down
with it. This page lists every guard, what it does when it fires, and how it is tested.

The rule behind all of them: **contain the fault, hand the event back to Windows, tell the person
once, and keep the rest running.**

| § | Guard | Where | What happens when it fires |
|---|---|---|---|
| 1 | Surface isolation | `src/failsafe/`, `src/main.tsx`, `app/loadguard.rs` | The crashed window shows one line and reloads itself; three failures in a row switch that window off for the session. A window whose page dies is reloaded. |
| 2 | Window state machine | `app/surface_state.rs`, `commands/surfaces.rs` | A stale or repeated show or hide is ignored. |
| 3 | No panic across FFI | `failsafe/guard.rs`, every OS callback | The panic is caught and counted, the event goes on to Windows, the feature sits out for a minute. |
| 4 | Timeouts and retries | `failsafe/call.rs`, `commands/system.rs` | The call returns a typed error after its time limit; Lens never waits on a hung OS call. |
| 5 | Circuit breakers, kill switches, Safe Mode | `failsafe/breaker.rs`, `failsafe/features.rs` | A control that keeps hanging is paused with one notice; `features.json` or Safe Mode hold features off for a run. |
| 6 | Crash-loop guard | `failsafe/boot.rs`, `app/safe_start.rs` | Two starts that never reach "the UI is up" in five minutes: taskbar back, one question, Safe Mode. |
| 7 | Config validation | `failsafe/config_check.rs`, `config.rs` | Only the damaged values (or sections) fall back to defaults; a copy of the old file is kept. |
| 8 | Chaos tests | `tools/soak/run.mjs`, `tests/e2e/failsafe.mjs`, Rust unit tests | Each of the above is broken on purpose in CI. |
| 11 | Guardian | `guardian/` | Lens killed, crashed in native code or frozen: a separate process brings back the taskbar, desktop icons and every window Lens changed. |

Everything Lens reports stays on this PC: the session log (Tester Hub), `lens.log` and the crash
reports folder. Nothing is uploaded.

## 1. Surface isolation

Every surface (Dock, Top Bar, Settings, each flyout and overlay) is its own WebView2 window and
renders inside one error boundary, `SurfaceBoundary` in `src/main.tsx`.

When a surface throws while rendering:

1. The crash is reported (`failsafe_ui_crash`): the session log and `lens.log` get the message and
   the top of the stack, with the user name and profile path removed.
2. **First failure:** the window says "This part of Lens hit a problem. Reloading…" and reloads
   itself after 0.8 s.
3. **Second failure in a row** (within ten minutes of the last): a window offers a **Reload**
   button and waits for it. An overlay, which has nothing to click, waits 4 s and reloads once
   more.
4. **Third failure in a row:** the surface is off until Lens restarts. A window says so and offers
   **Try again**; the person is told once by a Lens notification.

Overlay surfaces (wallpaper, pointer effects, focus dimming, the notification stack, the snip
overlay, the desktop tab and the like) never show a card, and a crashed overlay asks for its own
window to be hidden, so it can never sit over the desktop as an invisible sheet that eats clicks.

A surface that runs for ten minutes without failing starts from a clean slate. There is no
shorter reset: a crash that comes back half a minute after every load still reaches the third
failure and stops, instead of reloading for ever. The count lives in the window's `sessionStorage`,
so it survives the window's own reloads and ends with Lens.

Each window speaks for itself. Another screen's Dock (`dock-<x>_<y>`), Top Bar (`topbar-N`) or
wallpaper (`wallpaper-<x>_<y>`) runs the same page as the main one, but its ready signal, heartbeat
and crash-hide carry its own window label, so it never stands in for the main screen's window.

Coach marks and the "Lens at work" twin are mounted beside the surface in their own quiet
boundaries: if one of them throws it disappears and is reported, and the surface carries on.

Uncaught errors and unhandled promise rejections go through the same reporter, limited to twelve
per ten seconds so a page stuck in an error loop cannot flood the log.

**A page that dies after it loaded.** If the WebView2 renderer behind the Dock, Top Bar or desktop
tab crashes or is killed, the window stays on screen showing nothing and no script is left to
notice. These three pages send a heartbeat every 5 s (`surface_alive_cmd`). `app/loadguard.rs`
checks it every 20 s; when a *visible* window's heartbeat has been missing for 150 s on three
checks in a row, the page is reloaded with the same backoff as a page that never loaded (3 s,
10 s, 30 s), at most three times per run. If that fails, the Windows taskbar comes back and one
message explains. The thresholds are long on purpose: a browser slows a hidden page's timers to
one a minute, and a check that itself ran late (the PC slept) judges nothing.

**When a shared renderer dies or hangs** (`app/renderer.rs`, CAMPTOP 2026-12-18 and
12-22). Lens's pages share two renderers (`app/page_share.rs`): one for the Dock, Top Bar and
desktop tab, one for Backdrop and everything else, so a heavy page can't take the Dock with it
([`plans/engine-split.md`](plans/engine-split.md)). A memory spike can still take either, and with
it every page inside. Only the Dock, Top Bar and desktop tab used to be hidden while they reloaded; the Docks on
the other screens, windows as tall as most of their screen, kept WebView2's error page or a frozen
frame. And a renderer that hangs instead of exiting can't be reloaded into: on 12-18 the three
pages stayed dead for almost seven hours while the guard reloaded them into the same stuck process.

| What fails | What Lens does |
|---|---|
| Any page's renderer exits or hangs | Its window is cloaked at once (a call to the compositor, no message to the window) and takes no clicks. It comes back when its page says it is ready again. A Dock menu that was open when the page died is closed. |
| The Dock, Top Bar or desktop tab goes quiet | WebView2 only reports a hung renderer once someone clicks into it, so the load guard watches the heartbeat too. A page that beat every 5 s and then goes 8 s without one is asked at once. If it hasn't answered after 3 s, every window of its renderer steps out of the way, unless Lens's own main thread is what's stuck. A heartbeat from any of those pages brings them all back; if the second ask goes unanswered too, the renderer is ended (next row). On CAMPTOP (12-22) a freeze used to keep the windows up for 38 s, until the guard's 20 s check. |
| An HTML wallpaper's own frame crashes | The page around it is fine, so nothing used to say so and the wallpaper stayed blank. Lens now treats it like a crash of the Backdrop page: held, then built again (§14). Any other helper process that ends is named once per page in lens.log. |
| A shared renderer hangs | Lens asks a page of the same renderer for an answer once the main thread is free. Unless it answers, Lens ends that renderer and leaves the other one running (only renderers WebView2 lists for Lens's own pages, each checked to be `msedgewebview2.exe`; never the browser process, never Lens Browser's tabs), and its pages load in a fresh one. For each renderer: a minute apart at least, three times in 30 minutes at most. |
| A page keeps crashing (3 times in 5 minutes) | It stays out of the way and is tried once more 5 minutes later. |
| The Dock, Top Bar or desktop tab still don't come back after the guard gave up | After two more quiet tries (about two minutes) Lens starts a fresh Lens (§14), at most once in 30 minutes (`pages-restart` in the guardian folder), never while an update is being built, never with under 1 GB of memory left, and only when the guardian or Lens Live will start it again. |

The tray icon has **Restart Lens**: a native menu, so it works when every page is down. With the
guardian (or Lens Live) watching it quits and a fresh Lens starts; without, it is the update swap.

## 2. Window state machine

`app/surface_state.rs` owns show and hide for every surface window:

```text
Hidden ──show──▶ Showing ──shown──▶ Shown ──hide──▶ Hiding ──hidden(gen)──▶ Hidden
                    ▲                                  │
                    └────────────── show ──────────────┘   (a show during Hiding wins)
```

Each window has its own phase and its own generation. Every accepted show or hide takes a new
generation, and the acknowledgement that finishes a hide (the page's "exit done" or the fallback
timer) must quote it. So:

* a show always wins: a hide still in flight can no longer hide a window that was just reopened;
* a second hide while closing does nothing;
* a late or repeated acknowledgement is ignored;
* a window shown or hidden by another path is settled from what the native window reports.

Before this, every window that was not on a short list shared one counter, so a show for one
window could cancel another window's hide. `glide_show_surface`, `glide_hide_surface` and
`surface_exit_done_cmd` now all go through the machine. The phases are listed in
`failsafe_status` for the Tester Hub.

## 3. No panic across FFI

A panic inside an `extern "system"` callback cannot unwind into Windows; Rust aborts the process,
with the keyboard hook installed and the taskbar possibly hidden. Every callback body now runs
inside `failsafe::guard::ffi_guard`:

* the low-level keyboard and mouse hooks (`input.rs`): a panicking handler passes the event to the
  next hook and the feature that was running is left out of dispatch for a minute, the same as a
  handler that stalled;
* window procedures (caption buttons, tray host, clipboard listeners, previews, focus dimming):
  the message goes to `DefWindowProcW`;
* WinEvent callbacks (window events, tiler, caption engine, focus dimming): the event is dropped;
* enumeration callbacks (windows, monitors): enumeration continues;
* the console control handler.

Release builds now use `panic = "unwind"` so the guards can catch. A panic **outside** a guard is
still the end of the process, exactly as before: the panic hook writes the crash report, restores
the taskbar and everything else Lens changed, and aborts. A panic inside a guard writes a crash
report for the first three per run, is counted by place (Settings › Help & Feedback › Safety net
shows the counts), and tears nothing down.

**Starting a job on its own thread.** `std::thread::spawn` panics when Windows can't start a thread,
which is what happens on a PC with no memory left, and a panic outside a guard ends Lens. Every such
job starts through `failsafe::thread` instead: `spawn(f)` skips the job and logs it once,
`start(f)` gives the handle back when there is one to wait for. A unit test
(`no_job_is_started_in_a_way_that_can_end_lens`) keeps the plain call out of `src-tauri/src`.

`win_dwm_engine.rs` and the hook DLL are owned by the agent-safety work and are not wrapped here.

## 4. Timeouts and retries

`failsafe::call` is the one way to make an OS call that can hang (COM, WMI, DDC/CI monitors, the
radio stack, PowerShell):

* `with_timeout(what, limit, f)` runs `f` on a worker thread and waits at most `limit`. The error
  is typed: `TimedOut`, `Failed`, `Busy` or `Crashed`, each with one sentence for the person.
* A call that never returns leaves its thread parked. At most two such threads exist per kind of
  call; after that new calls are refused at once (`Busy`) instead of piling up. Calls that are
  merely running at the same time (a slider being dragged) are never refused.
* `retry(what, policy, f)` is a bounded retry with backoff (`Retry::QUICK`: three tries, 150 ms
  then 450 ms; `Retry::ONCE_MORE`: two tries 80 ms apart, for sliders).
* `os_call(feature, label, what, limit, f)` adds the feature's circuit breaker (§5). An honest
  "can't" from Windows (no such device, access refused) is passed through unchanged and is never
  counted as a fault.

Applied to: volume and mute, per-app volume, screen brightness (WMI and DDC/CI, with retries),
the list of screens, the Quick Settings state probe, Wi-Fi scan, connect and disconnect, the
radio switches, the Bluetooth and Wi-Fi state reads, the Core Apps performance sampler and the
installer signature check.

## 5. Circuit breakers, kill switches and Safe Mode

**Circuit breaker.** Three faults (timeouts, crashes, stuck calls) from one feature inside a
minute pause that feature for the session. Further calls are refused with a sentence that says
so, one Lens notification is shown, and Settings › Help & Feedback › Safety net lists the feature
with **Turn back on**. A success in between starts the count again.

**Kill switches.** `%APPDATA%\LensUI\features.json` switches named features off at startup,
whatever the settings say:

```json
{ "off": ["tiling", "windowHook"] }
```

| Name | Feature |
|---|---|
| `taskbar` | Hiding the Windows taskbar |
| `windowHook` | Window styling hook |
| `keyboard` | Win key, Alt+Tab, Dock number and tiling shortcuts |
| `tray` | Tray icons in the Top Bar |
| `clipboard` | Clipboard history |
| `windowButtons` | Lens window buttons and frames |
| `tiling`, `workspaces`, `hotCorners`, `altDrag`, `appSummon` | As named |
| `mcp` | Connections from AI apps |
| `ai`, `command` | Lens AI, Lens Command |

Unknown names are ignored. The file is read once, at launch.

**Safe Mode** switches every feature in that table off for one run and installs no low-level hook
at all (`input::claim` refuses). The Dock, Top Bar, Settings and themes stay. Start it with
`lens-ui.exe --safe-mode`, from Settings › Help & Feedback › Safety net ("Start in Safe Mode next
time"), or through the crash-loop guard (§6). The start that follows an update ignores the
argument, so the new version is tried in full.

Both work by holding config values off **in memory only**. `config.json` keeps what the person
chose: every save puts the stored value back for a switch that is still held off, and a switch the
person turns on during the run keeps the new choice. "Remove all Lens changes" releases the hold
first, so what it switches off is written as off. One exception: when a first setup ends in Safe Mode,
the window buttons are saved as setup left them. Until then `config.json` held only Lens's default,
and putting that back would undo a Skip.

Limits: features with their own settings file (living wallpapers, the Magic menu, voice) are not
in the table. In Safe Mode the ones that need a hook stay off because no hook is installed; the
others keep their own switch.

## 6. Crash-loop guard

Every start is written to `%APPDATA%\LensUI\boot-guard.json` before the config is loaded or
anything is switched on. A start is marked good when a surface page has reported ready and Lens
has been up for 20 s, when Lens quits cleanly, or when its console is closed. The 20 s start with
Lens's hooks and services, so a sign-in start waiting on "Start Lens?" isn't marked yet.

**A start that gets stuck.** Setup builds the first windows one after the other on the main thread,
and a build that never comes back used to leave a Lens with no Dock and no message, which still
counted as running. `app/start_watch.rs` times the start from before the first window. After 90 s
(240 s once Windows has been short of memory in that start; time the PC slept doesn't count) it logs
the step the start is stuck on and leaves word for the guardian, which starts Lens again (§14). Then
a second process of the same exe (`--lens-guardian-end`) keeps a snapshot in the crashes folder and
ends the stuck one: a process that takes a snapshot of itself can stop on its own locks.

Two starts inside five minutes that never got the good mark, stuck ones included, mean Lens is
failing on launch. The next start then, before anything else:

1. brings the Windows taskbar back;
2. asks once, in a native message box (not a Lens window: the WebView may be what is failing):
   **Yes** starts normally, **No** starts in Safe Mode, **Cancel** does not start Lens and opens
   the crash reports folder so a report can be sent.

**Right after an update**, Yes goes back to the version before it instead (`app/go_back.rs`).
Restart to update keeps a copy of the exe it replaces in `%LOCALAPPDATA%\LensUI\previous`, and
deletes it once the new version has come up outside Safe Mode. Going back puts that exe where Lens is installed and
starts it; settings stay. The version that didn't start isn't downloaded or announced by itself
again, and **Check now** still offers it.

Answering forgets the earlier failures; the start in progress still has to prove itself, so a
Lens that keeps failing keeps asking. Development runs (`tauri dev`), which are killed on every
code change, are not counted. `LENS_SAFE_MODE_CHOICE=normal|safe|quit|back` answers the question for
unattended runs (CI sets `normal`; `back` with nothing to go back to starts normally).

**Opening Lens while it is frozen.** A second launch hands over to the running Lens and exits. When
that Lens has stopped answering, checked twice, the second launch offers to close it and start
again (`app/single_shell.rs`). Yes closes it the way the guardian's own question does (§11).

The taskbar restore also runs from the panic hook, from the console control handler, on a clean
exit, when the load guard gives up, and from `Restore-Windows-Taskbar.bat` with Lens not running.

## 7. Config validation

`load_config` never fails and never panics:

1. A file that loads is used as written.
2. Otherwise a copy is kept (`config.json.unreadable-<time>`), and values whose JSON type differs
   from the default's are replaced, path by path (`theme.borderRadius`, `dock`).
3. If the document still does not load, each top-level section is tried on top of the defaults
   and the ones that fail are replaced whole.
4. Only a file that is not JSON at all, or was written by a newer Lens, falls back to full
   defaults.

The person is told once what was reset, and the list stays in Settings › Help & Feedback ›
Safety net until Lens restarts.

## 8. Chaos tests

| Fault injected | Where | What must hold |
|---|---|---|
| A surface throws while rendering (window and overlay) | `tools/soak/run.mjs` (`failsafe`), `tests/e2e/failsafe.mjs` | Reported; reloads once; offers Reload; switches off after three; overlays show nothing and ask to be hidden; Try again starts over |
| Half of all backend calls fail or time out | `tools/soak/run.mjs` (`failsafe`, ipc-storm) | No surface crashes or goes blank |
| 5 % of backend calls fail, three seeds, eleven surfaces | `tools/soak/run.mjs` (`chaos`) | As above; a boundary takeover counts as a crash |
| `config.json` with wrong-typed values | `tests/e2e/failsafe.mjs`, `config_check` unit tests | Only those values reset; the rest survives; a copy is kept |
| `config.json` that is not JSON | same | Defaults; a copy is kept; Lens starts |
| `features.json` kill switch | `tests/e2e/failsafe.mjs`, `features` unit tests | Feature off for the run; saving does not rewrite the stored choice |
| Lens killed twice before its UI is up | `tests/e2e/failsafe.mjs`, `boot` unit tests | Third start is offered Safe Mode; hooks off; stored settings untouched; the next start is normal |
| Safe Mode question answered "quit" | same | Exits with code 0; not counted as a failure |
| Every WebView2 renderer killed | `tests/e2e/failsafe.mjs`, `loadguard` unit tests | The Lens process survives; the Dock page is reloaded |
| A page outside the Dock's renderer freezes, then crashes | `tests/e2e/failsafe.mjs` (`engine-split`), `app::page_share` unit tests | The Dock, Top Bar and desktop tab keep answering and are not reloaded; the other page comes back |
| The HKCU Run key refuses writes | `tests/e2e/failsafe.mjs` | The command reports an error; Lens keeps running |
| A first start with setup pending: the full-screen setup opens, settings are saved six times, then setup's hand-off opens the Lens Browser welcome | `tests/e2e/failsafe.mjs` (`first-run-windows`, with `LENS_E2E_FIRST_RUN_WINDOWS=1`) | Lens stays up and keeps answering through every save and after the welcome opens. Notepad is as Windows draws it while setup is open and after Skip. The cause of the old failure here was a main-thread stack overflow on a settings save in the debug build (`0xC00000FD`); Windows builds now link an 8 MB main-thread stack (`src-tauri/build.rs`) |
| A callback panics; an OS call hangs, crashes or keeps failing | `guard`, `call`, `breaker` unit tests | Caught and counted; typed error; the feature is paused after three faults; an honest error never pauses anything |
| Any order of show, hide and late acknowledgements | `surface_state` unit tests (every sequence of six requests) | The machine stays consistent; only the current hide can hide the window |
| Dev or asset server unreachable | `app/loadguard.rs`, `app/autostart_guard.rs` (B-21) | The window stays hidden and click-through, is retried with backoff; then the taskbar comes back |
| Lens killed with `taskkill /T /F` (End process tree) while it hides the taskbar and Notepad is see-through | `tests/e2e/failsafe.mjs` (`guardian-killed`), `guardian::journal` unit tests | The taskbar is back and Notepad opaque within seconds; the journal is tidied away; the guardian exits |
| Every Lens thread frozen (a debugger attaches and never answers) | `tests/e2e/failsafe.mjs` (`guardian-frozen`), `HangTracker` unit tests | The taskbar comes back while Lens is still frozen; everything else once the frozen Lens is gone |
| Lens frozen for over 6 s (`LENS_TEST_FREEZE_UI_SECS=10`, held 100 s after start) | `hang_cloak` unit tests; release build on a real PC | Every Lens window is cloaked within a second of the 6 s mark and comes back when the thread answers; a freeze under 6 s (12 s in the first 90 s) leaves them alone |
| The guardian killed, then Lens killed | `guardian::journal` unit tests (keeper never gives up); release build on a real PC | Lens starts a new guardian within 2 s; it sweeps and then puts everything back when Lens is killed |
| A helper program running when Lens is killed | `failsafe::job` unit tests | The helper ends with Lens; apps the person opened from Lens keep running |
| A Lens that died with auto-hide on, then a new Lens started | `guardian::autohide`, `guardian::journal` and `win_taskbar` unit tests | The new Lens does not take Lens's auto-hide for the person's; the taskbar comes back out of auto-hide |
| Something removes the sign-in restore entry while Lens hides the taskbar | `guardian::journal` unit tests; release build on a real PC | Lens writes it again within 15 s and logs it |
| WebView2's browser process killed (every Lens page goes with it) | `app::renderer` unit tests; release build on a real PC | Lens starts a fresh Lens the way Restart Lens does, or quits so Windows comes back; never a desktop with no Dock and no taskbar |
| Quit while a sound plays or Voice listens | `soundOutput.test.ts`, `power::tests::quit_keeps_the_safety_protocol_order` | Voice stops first; the sound fades over 60 ms and its output closes before the windows go |
| A clean Quit; an update swap to a new Lens; a swap whose new Lens dies | `tests/e2e/failsafe.mjs` (`guardian-quit`), `guardian::journal` unit tests | Nothing to do on Quit; the taskbar stays hidden while the new Lens runs; everything comes back if it is gone too |

The headless suites run on every push (`.github/workflows/e2e.yml`, job "Fluidity, visuals, a11y,
soak"). `tests/e2e/failsafe.mjs` runs on the Windows runner against the real app; it rewrites
Lens' data folder and, for one scenario, the permissions of the HKCU Run key, puts both back, and
therefore only runs on CI unless `FAILSAFE_RUN=1` is set.

### Needs a real PC

CI has no GPU session, no second monitor, no real DDC/CI screen and no sleep. Before a release,
check on hardware:

* Safe Mode question on a real sign-in (Lens set to start with Windows), all three answers.
* A hung DDC/CI monitor or a disabled audio service: the control is paused after three timeouts
  and **Turn back on** works.
* Sleep and resume, and a display unplugged, with the Dock visible: the liveness check must not
  reload a healthy page.
* Killing `msedgewebview2.exe` (the GPU process and the browser process, not only a renderer).
  Before 0.7.2 a killed browser process left the pages dead with the taskbar still hidden; Lens
  now switches to a fresh Lens (`loadguard::browser_gone`).
* A fullscreen game in front while a hook handler is benched: input must be unaffected.
* Release build size and start-up time after the move from `panic = "abort"` to `"unwind"`.

## 9. Sign-in safety

What Lens may do while Windows is signing you in, and what always gets you back to a working
desktop. Added after a report that "Start with Windows" made it hard to get in.

**Sign-in gate** (`app/signin_gate.rs`). A Lens started by "Start with Windows" (`--autostart`)
creates no window, installs no hook and leaves the taskbar alone until the desktop is ready:
Explorer's taskbar window exists and the input desktop is the normal one (not the lock screen,
the sign-in screen or a UAC prompt), both for 3 s in a row. If that never happens Lens starts
anyway after two minutes, but never while the lock or sign-in screen is up. **Hold Shift while
signing in to skip Lens for that sign-in.** A Lens started by hand does not wait.

**Keys that always reach Windows** (`input::protected_combo`). Whatever a Lens feature asks, these
pass through the keyboard hook untouched: Ctrl+Alt+Del, Ctrl+Shift+Esc, Alt+Esc, Alt+F4, Win+L,
Win+D, Win+Tab. Alt+Tab is only ever taken by the optional Lens Alt+Tab (off by default), which
falls back to Windows when its page does not answer. Every hook calls `CallNextHookEx` unless a
handler swallowed the key.

**Shell Mode is a Tester mode experiment.** Replacing Explorer as the Windows shell can leave a
person with no desktop at sign-in. The card only shows with Tester mode on, enabling it is refused
otherwise, and an override found at start-up without Tester mode is removed.

**Start-up crashes** (§6) still bring back the Windows taskbar first and ask about Safe Mode in a
native box; as the shell, the boot guard starts Explorer after two failed starts.

**The watcher cannot freeze the Dock and Top Bar in place.** Each watcher pass runs inside a panic
guard (a panic used to end the whole process). A supervisor thread watches the passes: after 2 s
without one, the Dock and Top Bar are made click-through until the watcher runs again, so a stuck
Lens can never cover other apps' buttons.

**Fix-My-Desktop.bat** removes the start-with-Windows entry, the Shell Mode override and
restarts Explorer. It is safe to run at any time.

## 10. Monitors and pop-outs

- The Dock and Top Bar are placed again whenever the monitor they belong on changes in any way
  (added or removed, resolution, scaling, work area, after sleep). They used to be placed only at
  start-up and on a setting change.
- **Follow the pointer** (Settings › Dock & Bar › Monitor): the bars stay on their monitor until
  the pointer is pushed into the top or bottom edge of another one.
- Pop-outs close by themselves: Quick Settings after 1.5 s and Settings on the Dock after 1.8 s
  with the pointer away and no keyboard focus in them; never under the pointer, never while a
  mouse button is held. Settings dragged off the Dock is a window and stays. The setting is
  `func.autoClosePopouts` (on by default).
- A move onto a monitor with other scaling is checked and done again when Windows resized the
  window on the way (B-62), and an idle Dock goes back to its place about every 2 s, also while
  auto-hidden. Pop-outs from a side Dock open on the Dock's monitor, beside the pill (B-63), and
  never taller than the room between the Top Bar and the Dock (B-64).
- **Explorer restarting** (explorer.exe crashed or was restarted): the Dock, Top Bar and Lens's
  hooks belong to Lens and stay; the attention shell hook registers again on Explorer's
  `TaskbarCreated` (B-65); the Windows taskbar that comes back with Explorer is hidden again by the
  watcher when "Hide the Windows taskbar" is on; the Dock is re-placed if the work area changed.
  E2E: `explorer-restart` in `tests/e2e/autohide.mjs`.
- **Refused calls.** Closing a pop-out, the Dock's click-through and its "menu closed" report are
  tried once more and logged when Windows or Lens Core refuses them (`src/failsafe/calls.ts`,
  `app/place.rs`); a refused click-through change is applied again on the next pass instead of
  being remembered as done.

### Stuck states: what closes each pop-out

| Way out | Dock menus, hover card, search | Live previews | Quick Settings, Widgets, Search, Launcher, Overview | Settings on the Dock | Magic window, Dashboard |
|---|---|---|---|---|---|
| Focus to another app, Alt+Tab, Win key (Start takes focus) | watcher: other app in front → closed at once (`dock_guard`) | close 260 ms after the pointer leaves the card | page `blur` → hide (retried once) | 1.8 s away and unfocused (with "Close pop-outs when the pointer leaves") | focus change → hide |
| Click outside | watcher click check | as above | page `blur`; watcher for Search | as above | focus change |
| Display sleep / resume, monitor unplugged | re-placed with the bars; menus go stale after 1.2 s (no pointer) | owner hidden or pointer unknown → closed | `blur` when focus moves | pointer unknown → closes after 1.8 s | focus change |
| Lock / unlock (Win+L) | no foreground and no pointer → stale after 1.2 s | pointer unknown → closed | `blur` | closes after 1.8 s | focus change |
| Explorer restarts | unaffected (Lens windows) | unaffected | unaffected | unaffected | unaffected |
| Dock hides | every Dock flyout and docked Settings close | closed with the Dock | — | closed | — |

Lens Command is not a pop-out: it stays open when focus leaves it, because a run or an approval
may be in progress; Esc or × closes it. The rows a browser can drive are hyper-suite checks
(`stuck:*` in `tools/hyper/run.mjs`): focus loss closes each pop-out, a refused close is tried
again, and the Dock closes its menus on blur, on the watcher's "stale" signal and when it hides.

## 11. The guardian: Windows comes back however Lens ends

`src-tauri/src/guardian/`. Lens's own exit paths (Quit, the panic hook, closing the console) put
everything back, but a Lens that is killed (Task Manager, `taskkill /F`), crashes in native code,
overflows its stack or freezes runs none of them. The guardian covers those.

**Journal.** A running Lens keeps `lens-<pid>.json` in `%LOCALAPPDATA%\LensUI\guardian`: whether it
hid the taskbar or desktop icons, which other apps' windows it made see-through or recoloured,
pinned on top or minimised for a workspace switch, and whether its live wallpaper or tray host ran.
It is rewritten within a second of a change, and at once when the taskbar or icons are hidden or
shown, or before another app's window is made see-through. Writes are whole-file-and-rename, so it is never read half written.

**The guardian process.** At start-up Lens copies its exe to `lens-guardian-<size>-<time>.exe` in
the same folder (once per build) and starts it with `--lens-guardian <pid>`. That copy never opens
a window or a web view; it waits on the Lens process. It is started through a launcher that exits
at once, so it is not Lens's child: End process tree and `taskkill /T` leave it running. When Lens
runs inside a job that forbids leaving it and ends everything in it when it closes (`cargo run` and
`tauri dev`, so Lens Live), the launcher has Explorer start the guardian instead, so it is in
Explorer's job and outlives Lens; guardian.log says when it did. Running
from a copy means it never holds `lens-ui.exe` open, so the installer, a rebuild and the
source-folder update can always replace it. If the guardian ends while Lens runs, Lens starts
another after 2, 5, 15, then every 60 s, and never gives up; it copies the exe again if the copy is
gone, and logs how the guardian ended. A new guardian first sweeps up after any Lens that died
earlier. `LENS_NO_GUARDIAN=1` starts Lens without one (debugging only).

**When Lens ends.** The guardian reads the journal:

| Journal says | Guardian does |
|---|---|
| `clean` (Quit, Restart to update, and the end of the Windows session put everything back) | Nothing; logs "quit cleanly" |
| `handover` to the updated Lens, which is running | Nothing: the new Lens keeps the taskbar hidden, so it never flashes |
| `handover`, but the new Lens is gone too | Everything below |
| `running` (killed, crashed, frozen and closed) | Shows the taskbar and takes it out of auto-hide (unless the person had auto-hide on before Lens), shows the desktop icons, makes every see-through window opaque, resets recoloured title bars, borders and corners, unpins windows Lens pinned, restores windows Lens minimised for a workspace, re-applies the Windows wallpaper and tells apps the taskbar is back so their tray icons return |
| no journal | Shows the taskbar only (the desktop icons may be hidden by the person's own Windows setting) |
| `running`, and Lens changed nothing outside itself | Still makes sure the taskbar is shown, without touching auto-hide |

The taskbar and icons are left alone when another running Lens (the updated one, mid-swap) has
them hidden. Each call into another app's window is asynchronous or skipped for a window that is
not responding, so a frozen app cannot freeze the guardian. What it did goes to
`%APPDATA%\LensUI\logs\guardian.log`.

**Why Lens ended.** The guardian records every Lens exit in `%APPDATA%\LensUI\crashes\exits.log`:
the exit code, what it means ("ended from outside" for a kill, "access violation", "stack
overflow", "fail-fast" and so on), and whether Lens put things back itself. Anything but a clean
exit also goes to `guardian.log`. Before it ends a frozen Lens on the person's Yes, it writes a
minidump to the same folder (`frozen-<time>-<pid>.dmp`, the newest three are kept).

**Auto-hide: the person's setting, not Lens's.** Lens hides the taskbar by turning Windows
auto-hide on. The first time it does that it leaves a marker, `%APPDATA%\LensUI\taskbar-autohide.json`,
and removes it when auto-hide goes off again. While the marker exists, every Lens and every guardian
knows the auto-hide is Lens's, never the person's, so a Lens that starts after one that died can't
mistake it for the person's own setting and keep it forever. Every restore path (Quit, the guardian,
the sign-in entry, the start-up sweep, Give Windows back) turns it off when the marker says Lens
turned it on. A journal written by an older Lens (version 1) that says "the person had auto-hide on"
while the taskbar was hidden is not trusted: auto-hide goes off once.

**Sign-out, shut down, restart.** Windows runs none of Lens's exit paths then: it tells every
top-level window the session is ending and ends the process. Lens keeps one hidden window on its
own thread to hear that (`guardian/session.rs`). It always agrees to the shut down, and when the
session really ends it starts every restore step at once, the taskbar first, and waits at most 3.5 s for
them (`commands::power::restore_for_session_end`), so one step stuck on another program holds up
none of the others. It marks the journal `clean` once they are done. When another program stops the
shut down, Lens has changed nothing and carries on. If Explorer is already gone the journal stays as it is and the sign-in entry
below repairs the taskbar. Closing the console of a development build runs the same restore.
Lens's own Quit runs off the main thread and logs every restore step that takes over 200 ms
("Putting things back on exit: … took N ms"). It fades every Lens window out together (150 ms,
`lens://leaving`), hides them and the tray icon, and only then puts things back: the steps that
don't depend on each other run at the same time (hooks, voice, the MCP server, previews, Alt-drag,
workspace windows, the tray host, Night light), the window styling is reverted meanwhile, and once they are done
the taskbar and the wallpaper come back together, then Explorer if Lens was the shell. The taskbar is
shown first and its auto-hide setting is put back after: Windows can take seconds over that setting,
and the log says how long it took. A step still
running after 2.5 s is left: the journal is then not marked `clean`, so the guardian finishes it
once Lens has gone. The desktop icons go back on their own thread while Lens is already hidden;
Lens waits for them (at most 2.5 s from the click) and tears its hidden pages down before it exits.

**Night light** warms the screens through their colour tables, which Windows keeps after the program
that set them has gone (`src-tauri/src/win_night_light.rs`). So the journal notes that they are warm,
and Quit, the guardian after a crash, and Remove all Lens changes put the normal colours back on every
screen. Windows drops the table itself after sleep and when a display is plugged in; one thread sets
it again, and sleeps while Night light is off. An update keeps the colours for the Lens that takes over.

**How often Lens looks at itself.** The load guard sleeps until a check is due and is woken by the
renderer that ended. The freeze watcher looks once a second while the main thread answers, and faster
from the first missed answer. The `safety-checks` number in the log's performance line counts them all
([plans/performance.md](plans/performance.md)). After sleep each check gets one round before it is
judged, on a clock that a change of date can't move.

**When Lens freezes.** Inside Lens, a watcher thread cloaks every Lens window after the main thread
has been frozen for 6 s (12 s in the first 90 s, while start-up pages are built; 3 s until 0.7.3 made
the Dock flash on every short start-up freeze), so a frozen Dock or pop-out never sits over the
person's work; they come back when it answers. The guardian checks Lens's UI thread every second or two: one of its
windows reported hung by Windows (`IsHungAppWindow`), or a ping (`WM_NULL`) that goes unanswered
for a second. The ping matters, because a thread frozen while idle has no message waiting and
Windows alone never calls it hung. 6 s into a freeze it brings the taskbar and desktop icons back and leaves a
`hung-<pid>` marker, which stops Lens's watcher thread from hiding the taskbar again. 20 s
in, it asks once: "Lens has stopped responding … Close Lens now?" Yes ends Lens and everything is
put back; No keeps waiting. When Lens answers again the marker goes, the question closes and Lens
hides the taskbar again as usual.

**A crash inside Lens** runs the same steps, all at once, for at most 4 s before the process ends.
The guardian puts back what was left.

**Next sign-in.** If the session ends or the PC loses power with Lens and its guardian gone,
Explorer starts with the taskbar still in auto-hide. While a release build has changed anything outside itself (the taskbar, icons,
other apps' windows, the wallpaper, or auto-hide by the marker) it keeps a per-user RunOnce entry, `HKCU\Software\Microsoft\Windows\CurrentVersion\RunOnce`
`LensUIRestore` = `"<guardian copy of the exe>" --restore-windows` (change registry row `crash-guardian`). The copy is in
`%LOCALAPPDATA%\LensUI\guardian`, so the entry still works when the folder Lens was started from is gone; without a copy it
points at the exe Lens runs from. Lens checks every 15 s that the entry is still
there and writes it again if not, and logs each time it sets or removes it. A clean Quit removes it; otherwise Windows runs it once at the next sign-in, and it puts back what
any journal of a Lens that is gone lists and shows the taskbar unless a running Lens has it hidden.
Every Lens start does the same sweep before it hides anything. Development builds skip the entry
(they would open a console at sign-in). Nothing here touches Shell, Winlogon, ProfileList or any
sign-in setting.

**Updates.** The instant-swap update (`source_update::restart_into_build`) marks the journal
`handover` with the new Lens's process id right after starting it, and back to `running` if the
new Lens exits during the swap. The new Lens takes over the old journal's hidden taskbar for its
first minute, so if it dies before it hides the taskbar itself, its guardian still brings it back.
Restart to update for signed releases puts everything back first and marks the journal `clean`
before the installer runs.

**Helper programs.** Programs Lens starts to do its work (whisper, ffmpeg, yt-dlp, the Claude plan
CLI, transcription) join a job object that ends them when Lens ends, however it ends
(`failsafe/job.rs`). Apps the person opens from Lens, and the guardian, are not in it. A screen
recording ended this way still plays, up to its last finished part ([SNIP.md](SNIP.md)).

**Ways out for people and scripts.**

* `lens-ui.exe --quit` asks every running Lens to quit cleanly (a named event,
  `Local\LensUI.Quit.v1`) and waits up to 12 s (a clean Quit can take several seconds on a busy PC); exit code 0 means none is left. The launch,
  build and live scripts call `tools/dev/quit-lens.ps1`, which does the same, before any
  `taskkill /F`, and the e2e suites kill only the Lens they started (`tests/e2e/kill-lens.mjs`).
* **Give Windows back** (Start menu, Lens folder; `lens-ui.exe --give-windows-back`) asks Lens to
  quit, ends it if it does not, puts back what any journal lists, shows the taskbar and desktop
  icons, repaints the wallpaper and starts Explorer if it is gone, then says so.
* **Lens in Safe Mode** (Start menu, Lens folder) starts Lens with `--safe-mode`.

Release builds add both Start menu links (change registry row `start-menu-way-out`); Remove all
Lens changes and the uninstaller take them away.

The full order in which Lens's parts start and stop, and what each does however Lens ends, is in
[SAFETY_PROTOCOL.md](SAFETY_PROTOCOL.md).

## 12. Automatic settings backups

`win_backup::run_auto_backup` runs on its own thread at every start (`app/setup.rs`). It writes
`%APPDATA%\LensUI\backups\auto\auto-YYYY-MM-DD-HHMM-v<version>.lensbackup` (UTC) when the
newest automatic backup is from another day or another Lens version, then deletes all but the
newest seven automatic backups. It is the same document as Settings › Help & Feedback › Back up
(every settings file in [ROBUSTNESS.md](ROBUSTNESS.md) §3; never training data or `agents.json`; secrets scrubbed),
so Restore reads it as is. Nothing is written until setup is finished or skipped: until then the settings
are mostly Lens's own defaults, and going back to those would undo your setup. A failure is logged and
never stops Lens.


## 13. Uninstall Lens completely

One way to take Lens off a PC and leave nothing behind: `lens-ui.exe --uninstall-completely`
(`full_uninstall.rs`). It is in the Start menu (Lens › **Uninstall Lens completely**), beside
lens-ui.exe in the install folder, and in Settings › Help & Feedback › Back up & restore. In order:

1. Asks once (Cancel is the default button), then whether to keep a settings backup in Documents.
   `--yes` skips both questions for scripts; add `--keep-backup` to keep one.
2. Asks the running Lens to quit and gives Windows back, exactly as **Give Windows back** (§11):
   only lens-ui.exe processes, never their tree, so apps started from the Dock stay open. If a Lens
   is still running after that, nothing is removed and it says so.
3. Saves the backup, if asked for. If that fails, it stops there and Lens stays installed.
4. Walks the change registry (`crate::changes`), then deletes `%APPDATA%\LensUI` (kept when an
   undo failed: its backups live there), `%LOCALAPPDATA%\LensUI`, the WebView2 data in
   `%LOCALAPPDATA%\com.lens.ui` and `%APPDATA%\com.lens.ui`, Lens's files in `%TEMP%`, the tools it
   downloaded beside lens-ui.exe and `HKCU\Software\LensUI`.
5. Writes `%TEMP%\LensUI-uninstall.log`, says what couldn't be finished (if anything), then starts
   `uninstall.exe /P /DELETEAPPDATA` and ends, so the program can be deleted. Installed from the
   .msi there is no uninstall.exe: Windows' Installed apps page opens instead.

What stays: apps installed through Lens Apps, files the person saved (snips, downloads,
.lensbackup files) and the log.

The installers do their part too, so removing Lens from Installed apps is safe on its own:

| | NSIS (.exe) | MSI |
|---|---|---|
| Running Lens | `--quit` first, then ends this folder's lens-ui.exe only if it is still running | `--quit` before Windows checks for files in use |
| Windows changes | `--remove-changes` (every row of the change registry) | `--remove-changes` (deferred, as the person) |
| Lens's data | With "Delete the application data": `%APPDATA%\LensUI`, `%LOCALAPPDATA%\LensUI`, WebView2 data, `%TEMP%` files, tools, `HKCU\Software\LensUI` | Kept (no such box); use Uninstall Lens completely |
| When a setup puts another version in | Counts as an update: the taskbar and desktop icons come back, settings and changes stay | Changes are undone, settings stay as they were |
| Hooks | `windows/hooks.nsh` | `windows/wix-uninstall.wxs` |

## 14. Backdrop and crashes

Backdrop (the live wallpaper behind the desktop icons) is the heaviest thing Lens draws: a WebGL
scene on every screen, all day. It shares a renderer with Settings and the other pages, but no longer
with the Dock and Top Bar (§1, app/page_share.rs).
Two ways it took the visual desktop down on CAMPTOP, and what Lens does now
(`src-tauri/src/backdrop_guard.rs`):

| What happened | What Lens does now |
|---|---|
| A Backdrop page's renderer failed, and the renderer watchdog reloaded it at once, into the same crash, taking the Dock and Top Bar with it each time. The dead page stayed behind the icons as a blank layer. | A Backdrop page is never reloaded in place. Backdrop is *held*: taken off every screen and its windows closed (not hidden), so the Windows wallpaper shows at once. It is built again after 10 s, after 60 s on a second failure within 15 min, and the third holds it off until Lens starts again (one notice; the setting is not changed). |
| 2026-12-15 12:06: the PC ran out of commit (`memory allocation of 4429408 bytes failed`) and Lens aborted (0xC0000409) with Backdrop on three screens. | Every 5 s the wallpaper monitor reads the commit Windows has left. Under 1.5 GB Backdrop is held (its windows closed, so their renderer and GPU memory go back) with one notice. It comes back after 3 GB have been free for a minute. |
| 2026-12-22: Lens closed eight seconds into a start (`memory allocation of 45042732 bytes failed`). A wallpaper page is read whole into Lens, once per screen, and the 5 s check came after the first build. | Before Backdrop is built, or shows another file, Lens checks there is room for three times the file on every screen on top of the 1.5 GB, and holds Backdrop when there isn't. Videos are read in small parts and count as nothing. |

Under the same 1.5 GB mark Lens gives back what it keeps only to be quick (Cleaner's map, icons,
older snips), and Lens Browser rests hidden tabs sooner, until 3 GB is free again.

After a crash the guardian puts Windows back as before (§11), then starts the same Lens exe again
(`src-tauri/src/guardian/relaunch.rs`). Not for a normal end, Task Manager, taskkill, or a frozen
Lens the person chose to close (exit codes 0 and 1); not for PowerShell's `Stop-Process`, which ends
a program with -1 (0xFFFFFFFF); not for a Lens that had already finished a
clean Quit when it ended, whatever its exit code; not while Windows is shutting down or signing
out; not for a development build (an exe under a `target` or `*-target` folder: `cargo run` and
Lens Live own it); not while another Lens runs; and at most twice in 10 minutes and four times in an
hour (`%LOCALAPPDATA%\LensUI\guardian\relaunches.txt`, written whole through a temporary file), so a
Lens that crashes at once stays closed. The guardian then says so and offers to start it. If that
count can't be read or saved, the guardian does not start Lens: an unknown count is treated as a
full one. A start the person asked for (**Restart Lens**, or Yes on that question) is never counted.

The started Lens learns why from `LENS_RELAUNCHED_AFTER_CRASH` (`crash`, `fresh`, `stuck` or
`hand`) and says it once, except after `hand`. It stays in Safe Mode if the last Lens was in it, for
that one start. The guardian first gives the WebView2 processes Lens left up to 10 s to end and then
ends them: a new Lens joins a browser process that is still up, so a stuck one would hold it too.
They are the ones that name `lens-ui.exe` as their app and whose own Lens has gone, so an engine an
earlier Lens started counts, and another app's never does. Nothing is ended while another Lens runs.
A Lens started without a guardian does the same itself, and so does one that closed a frozen Lens
to take its place (§6). The guardian log says which happened. With under 1 GB of memory
left the guardian waits first (up to 3 minutes): a Lens started into a PC with none left aborted
eight seconds in on 2026-12-22 (`memory allocation of 45042732 bytes failed`).

**When the desktop compositor or WebView2 restarts** (`src-tauri/src/app/fresh_start.rs`).
2026-12-16 the PC ran out of memory and dwm.exe crashed twice (`0xC00001AD`). Windows started a new
compositor, but Lens's see-through windows (the Dock across the bottom of each screen, the Top Bar,
the desktop layer) stopped drawing and taking clicks, and only ending Lens in Task Manager got the
screen back. Lens now reads this session's dwm.exe process id every 2 s (the toolhelp list, with
the session from `ProcessIdToSessionId`, or from the Terminal Services list when Windows won't
open dwm.exe; when only one dwm.exe runs, it is this session's). A read that fails is ignored, never
taken for a restart. Between two such reads Lens only asks whether that one process still runs, and
lists every process once a minute. Only a different compositor seen on two reads in a row is a restart; then
Lens waits 3 s, checks it isn't quitting, and starts fresh. lens.log says "Watching the desktop
compositor (dwm.exe N)" at start, so a PC where the watch can't work is visible. WebView2's browser
process ending (every Lens page gone) takes the same path. A Lens Browser tab's engine is its own
process: a tab failing never restarts Lens or reloads Lens's pages.
Instead of the update swap, which starts a second Lens beside the first one and failed to come up
in a PC out of memory that morning, Lens asks the guardian to start it again (`restart-<pid>` in the
guardian folder) and quits the normal way. A Quit that hasn't finished after 15 s ends the process.
With no guardian watching, Lens starts the new one itself, which waits up to 40 s for this one to go.
The guardian puts back what is left and then starts the new Lens: one Lens at a time, under the
same two-in-ten-minutes limit. A development build has no guardian restart: it writes the reason to
`dev-restart` in the guardian folder and quits, and `tools/live/Lens-Live.bat` starts it again (three
times an hour at most; Restart Lens isn't counted).

**When the disk is full** (`src-tauri/src/win_crash.rs`). Lens's stderr used to be lens.log
itself, and Rust's `eprintln!` panics when a write to stderr fails, so on a full disk (CAMPTOP,
2026-12-16, 27 MB free) any log line could crash Lens. stderr is now a 1 MB pipe that a `lens-log`
thread copies into lens.log. A chunk that can't be written is dropped and counted, and a note with
the count goes in once writing works again. lens.log is also set aside as lens.log.1 when it passes
4 MB while Lens runs, not only at start. A full disk also stops Windows growing the page file,
which is how the PC ran out of memory and dwm.exe crashed that day.

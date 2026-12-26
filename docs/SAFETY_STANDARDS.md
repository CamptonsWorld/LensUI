# Lens safety standards

Every Lens release, every main-channel build and every script in this repo meets these rules
before it reaches anyone's PC. They exist because on 2026-12-08 a friend's PC shut down moments
after `Launch-Lens-UI.bat` ran from a GitHub source download. Lens is a guest on someone else's
computer: it must never be the reason that computer misbehaves.

Campton's rule, 2026-12-08: **Lens works on most hardware, runs with nothing else installed, and is
all-in-one in every way.**

`node tools/safety/check.mjs` enforces what a machine can check. It runs in CI on every pull request
(the `contract` job) and fails the PR on any break. Rules a script can't check are on the release
checklist in `docs/RELEASING.md`.

## S1. Nothing else to install

- A person who downloads Lens, in any form, gets a working Lens without installing developer tools.
  The installer bootstraps WebView2 (`webviewInstallMode`), so a fresh Windows 10 or 11 needs nothing.
- The source download is for developers. Double-clicking its launcher on a PC without Bun and Rust
  installs the ready-made release (`tools/dev/get-lens.ps1`, checksum-checked); it never tries to build.
- Lens itself never needs Bun, Node, Rust, Python or a compiler at run time. A feature that needs an
  extra download (a model, a codec) asks first, says how big it is, and Lens works without it.
- If WebView2 is missing or broken, Lens says so in a plain Windows message with the fix, and exits
  cleanly. It never dies silently.

## S2. Most hardware

- Lens starts and stays usable on a 4-core, 8 GB laptop with integrated graphics, at 100 % to 200 %
  scaling, on one to three displays.
- First run builds only what is on screen (Dock, Top Bar, setup). Other windows are built when first
  used, or after setup, and never up front on a PC the Light tier picks (8 GB or less, 4 threads or
  fewer, or no graphics driver: `app/perf_tier.rs`).
- Nothing GPU-heavy runs by default: no live wallpaper, no WebGL scene, no full-screen blur. Animated
  surfaces pause when hidden, covered, on battery or with battery saver on.
- A page that keeps crashing is not reloaded forever: a few tries with a growing wait, then Lens
  stops, says what happened and keeps the rest working.

## S3. Never harm the PC

Lens, its installer and every script in this repo must never:

- shut down, restart or sign out Windows on its own. Power actions run only from a person's
  deliberate click: a confirm-first row needs a second click that is not part of a double-click and
  comes after the question has been on screen (`src/ui/powerArm.ts`). Never forced (`EWX_FORCE`).
- kill a process it did not start. Kill by process id after checking the name and path, never by a
  port number or a substring match. Explorer, Windows' own processes and security software are never
  killed, by Lens or by Lens's Force quit.
- close or restart Explorer. Recovery shows the taskbar with Windows' own calls and starts Explorer
  only when it isn't running.
- write HKLM, Winlogon (Shell, Userinit), ProfileList, or files in the profile root; and never delete a
  value it didn't write (check that it points at Lens first).
- run as administrator. Scripts refuse to run elevated; Lens never asks for elevation.
- make a call into another app's window that can wait forever. Cross-process calls use a timeout or
  the async form, and skip a window that is not responding.
- mark a process critical, raise a hard error, load a driver, or inject into other apps by default.

## S4. Ask before changing Windows

- On first run Lens changes nothing in Windows until the person finishes or skips setup: other apps'
  windows keep Windows' own frames and buttons until then (`app/first_setup.rs`), and Lens takes no
  keyboard shortcut away from other apps (`app/hotkeys.rs`). Skipping leaves those windows that way
  for good (`skipped` in `src/setup/flow.ts`); finishing lists what they get on the Done page.
  Hiding the taskbar and start-with-Windows are off until the person picks them.
- Whether other apps' windows have Windows' own frames is the person's choice alone. No theme, theme
  file or day and night schedule changes it, either way (`frameWithTheme` in `src/themes/packs.ts`).
  A desk in Lens Studio holds every look setting, this one too. It opens as a draft, and nothing changes until Apply.
- Every change to Windows has a row in `src-tauri/src/changes.rs` with an undo (`tools/changes/check.mjs`).
- The taskbar is hidden only while the crash guardian is confirmed running, and the sign-in restore
  points at a copy of Lens that outlives the folder Lens was started from.

## S5. Always a way back

- Lens killed, frozen, crashed or out of power: the guardian (or the sign-in restore) gives the
  taskbar and windows back. Two failed starts in a row ask about Safe Mode.
- `Fix-My-Desktop.bat` and `Uninstall-Lens-UI.bat` work with Lens broken, are safe to run twice, never
  close Explorer without asking, and never delete the backups Lens needs to put things back.
- Uninstall (installer or script) undoes every row in the change registry.

## S6. Building from source

- `Launch-Lens-UI.bat` and `Build-Lens-UI.bat` check for their tools first and change nothing when
  they are missing.
- A first build on a PC says what it costs (time, download, CPU, memory) and asks before it starts.
- Builds run at below-normal priority with half the processor's cores, so the PC
  stays usable and doesn't overheat.

## Known gaps (being fixed)

Found by the 2026-12-08 Fable pass and not yet up to these rules. Remove a line when it is fixed.

- If Tauri can't build Lens's first windows (for example a broken WebView2 profile), Lens stops
  with no message (S1).
- Opening apps, files and links (`ShellExecuteW`), the clipboard and a few file dialogs run on
  Lens's main thread and can wait on a slow disk or another app (S3).
- Setup work at every start (start-with-Windows, example plugins, the Lens wallpaper window) runs on
  the main thread (S2).
- `Launch-Lens-UI.bat` doesn't yet say what a first build costs or ask before it starts; it does build
  at below-normal priority on half the cores (S6).

## Release checklist (add to every release)

Each result goes in the table on the release's own page ([RELEASING.md](RELEASING.md)).

1. `node tools/safety/check.mjs` passes (CI does this).
2. Fresh Windows 11 VM or sandbox, standard account, no developer tools: install from the release
   page, run setup, Skip once and Finish once. Windows looks the same after Skip.
3. Same with WebView2 removed: Lens shows the WebView2 message (raw exe) or the installer installs it.
4. 8 GB, integrated-graphics machine (or a VM capped at 4 cores / 8 GB): first run stays responsive.
5. Kill Lens from Task Manager while the taskbar is hidden: the taskbar is back within 6 s.
6. Uninstall: every change Lens made is gone.

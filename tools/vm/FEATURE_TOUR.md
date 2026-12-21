# Feature tour on the clean VM

`test-in-vm.ps1` proves a release installs, starts and uninstalls. This tour is the by-hand pass
after it: every part a person sees on the first day, on a Windows with no GPU (the VM draws in
software, like a weak PC). Run it on a release candidate from the "clean" snapshot.

After each step, check `%APPDATA%\LensUI\logs\lens.log` for new `error`, `warn`, `panic`, `fail`
or `crash` lines, and note how many lines the step wrote. A step passes only with none.
Keep a screenshot of each step and fill in one table (feature, ok / bug / looks off,
screenshot, log lines).

Keep your own hands off the VM while it runs; input goes in through `VBoxManage` and scheduled
tasks in the signed-in session.

## 1. Install and setup

- [ ] Installer: Welcome, folder, install, finish page with "Run Lens UI" ticked.
- [ ] Setup covers the whole screen, the taskbar hidden behind it, Back and Next visible.
- [ ] All 10 steps open; each "Next" (and the Dock step's 8 inner steps) works.
- [ ] Step 5 (browser): the preview is drawn as soon as the page shows.
- [ ] Step 9 (Choose): every switch shows its group and where it lives later;
      "Hide the Windows taskbar" is ticked.
- [ ] Finish with defaults: Top Bar, Dock, your wallpaper kept, taskbar hidden, Lens Apps open.
- [ ] Run setup again from clean with "Hide the Windows taskbar" unticked: the taskbar stays,
      the Dock and windows sit above it.
- [ ] Note anything Windows puts over setup (toasts, OneDrive) and whether it covers a button.

## 2. Windows Lens opens

- [ ] Lens Apps after Finish: window buttons, Esc and Alt+F4 close it, opens clear of the bars.
- [ ] Lens Browser from the Dock: opens centred in the free space; a site loads; Ctrl+T;
      the tab right-click menu; pin a tab (where is its close button?); the sidebar's tab list.
- [ ] Settings from the Dock gear: open every page; search for "tidy", "wallpaper", "music".
- [ ] Cleaner and Studio open clear of the bars.

## 3. Top Bar and Dock

- [ ] Every Top Bar item: orb (click and right-click), apps, desktops chip, notifications,
      battery, Wi-Fi, sound, gear, clock.
- [ ] The Top Bar search pill is off by default.
- [ ] Every Dock icon: click, hover label, right-click menu.
- [ ] Every Dock style and material (Settings, Dock & Bar); the look stays the one Appearance shows.

## 4. Search and keys

- [ ] Alt+Space: a search box with focus; typing finds apps.
- [ ] The Dock's search key: same.
- [ ] Ctrl+Alt+Space: the Command box setup describes ("2+2", "snip", "/notes").
- [ ] Every box closes with one Esc and when you click away.
- [ ] Search finds Lens's own features (Lens Music, Lens Snip, a Settings page).

## 5. Desktop

- [ ] Desktop tab drawer: Tidy into a row on and off; Tuck away; Show icons.
      The wallpaper never goes black and no stale icons stay on screen.
- [ ] The Desktop tab doesn't cover a desktop icon.
- [ ] Open a normal window near the top and maximise it: the bars and the window don't overlap.
- [ ] Tile 50/50 with two windows open.

## 6. Backdrop

- [ ] Settings, Appearance, Wallpaper: the preview draws.
- [ ] Set a moving wallpaper: note total CPU and the WebView process (10 s sample).
- [ ] Open Backdrop Lab: switch through every look; no white page, no freeze; note CPU and
      how long a switch takes to show.
- [ ] Close the Lab: CPU falls back.

## 7. Leaving and coming back

- [ ] Start menu, Lens, "Give Windows back": taskbar, icons and wallpaper return, with a message.
      Start Lens again: it comes back the same.
- [ ] Start menu, Lens, "Lens in Safe Mode".
- [ ] Sign out and in.
- [ ] Restart Windows (a real restart, not a VM reset), default install: Lens stays off.
- [ ] Turn on "Start Lens with Windows" and restart: the "Start Lens?" card, then Start Lens
      brings back the same desktop.
- [ ] Optional: a VM reset (power cut) while Lens runs; Lens must still start afterwards and its
      files in `%APPDATA%\LensUI` must be readable.

## 8. Idle

- [ ] Leave the desktop idle 2 minutes: same windows, same Lens process, no new log lines
      beyond the periodic `[Lens Perf]` line.

# Lens 0.7.6: the one that stays up

Status: proposed 2026-12-22, waiting for Campton's pick. Campton asked: "do what you think is best more
changes are being made suggest dev direction".

## Why stability first

On 2026-12-22 Campton reported that Lens still blocks the lower half of the screen when memory and
CPU spike, with no way to reset it. 0.7.5 fixes the case where Windows' display engine restarts.
The case where Lens's own web engine dies or freezes is still open, and new features would run on
that same engine.

## What goes in, in merge order

One at a time, each through the full Windows check.

1. **The nightly passes** (this plan's PR): Magic Start's list holds no headings, so the nightly can
   publish the main build again.
2. **#195**: a Quit before the take-over takes nothing over, and a see-through window is recorded at once.
3. **#196**: dead or frozen Lens pages step aside and come back, and **Restart Lens** sits in the tray.
   Needs a try on a real PC under memory pressure first: CI can't stand in for it.
4. **Engine split**: the Dock, Top Bar and desktop tab run apart from the heavier pages, so one of
   those failing can't take the desktop with it. Built on #196.
5. **Notifications**: no hidden window over the desktop, smooth, no hold to accept.
6. **Window buttons on VS Code**: a click on green can land on VS Code's own Close while it repaints
   its title bar (seen once in CI, [0.7.5 plan](release-0.7.5.md)).

## Done when

- Seven nightly runs in a row pass on `main`.
- Lens stays up for a week on Campton's PC with no blocked screen, or comes back by itself each time.

## After it

- **0.8**: fast PC control together with **Pause agents** and a real **Undo**. An agent that moves
  quickly needs a stop that lasts and a way back before it ships.
- Buddy, Chat and Forum stay hidden until each has its own finished pass.
- Older open pull requests (#113, #116, #118, #126, #128, #147, #150, #152, #179, #186) all conflict
  with `main`. Each gets one decision after 0.7.6: bring it up to date or close it.

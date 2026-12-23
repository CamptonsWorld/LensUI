# Lens 0.7.6: stays up, and moves fast

Status: agreed 2026-12-22. Campton asked: "do what you think is best more changes are being made
suggest dev direction". Offered stability first, fast PC control first, or both, Campton picked
**Both at the same time**.

Later that day Campton decided that 0.7.5 won't be published on its own ("we aint shipping 7.5 we
working on 7.6 and no deadlines"). Everything in it is already in 0.7.6, so 0.7.6 is the next version
people get.

## How both land side by side

- Two lanes, one version, one branch: `release/0.7.6`. Each pull request belongs to one lane and
  targets that branch. #196 and #197 went in together because one is built on the other; the full
  Windows check then runs on the combined branch, and nothing reaches `main` without it.
- Fast PC control stays behind a build flag until **Pause agents** and a real **Undo** work with it.
  An agent that moves quickly needs a stop that lasts and a way back. Until then its code can land
  without anyone seeing it (CLAUDE.md, rule 5).
- When both lanes change the same file, the stability change merges first and the other lane updates.
- The version ships when both lanes are done. There is no date.
- The changelog has one 0.7.6 section, with 0.7.5's in it, since nobody outside got 0.7.5. Its date
  goes in on release day. New work adds to that section, not to Unreleased.
- Merging into `main` and publishing each wait for Campton's yes.

## Why stability can't wait

On 2026-12-22 Campton reported that Lens still blocks the lower half of the screen when memory and
CPU spike, with no way to reset it. 0.7.5 fixes the case where Windows' display engine restarts.
The case where Lens's own web engine dies or freezes is still open, and new features would run on
that same engine.

## Lane 1: stability, in merge order

1. **The nightly passes** (this plan's PR): Magic Start's list holds no headings, so the nightly can
   publish the main build again.
2. **#195**: a Quit before the take-over takes nothing over, and a see-through window is recorded at once.
3. **#196**: dead or frozen Lens pages step aside and come back, and **Restart Lens** sits in the tray.
   Needs a try on a real PC under memory pressure first: CI can't stand in for it.
4. **Engine split**: the Dock, Top Bar and desktop tab run apart from the heavier pages, so one of
   those failing can't take the desktop with it. Built on #196.
5. **Notifications**: no hidden window over the desktop, smooth, no hold to accept.
6. **Window buttons on VS Code**: a click on green can land on VS Code's own Close while it repaints
   its title bar (seen once in CI, [0.7.5 plan](release-0.7.5.md)). Lens's buttons now go on taking
   clicks for up to half a second ([how](../WINDOW_STYLING.md#window-buttons-never-trail-their-window)).

7. **Games on the clicked screen**: a game opens, and comes back, on the screen whose Dock was
   clicked ([plan](games-on-the-clicked-screen.md)). Needs a try with Rocket League on CAMPTOP.

## Lane 2: fast PC control

1. The engine, behind its flag.
2. **Pause agents**: a stop that lasts until the person lifts it, and reaches agents that went quiet.
   Built, [conduct-lens.md](conduct-lens.md) §3; needs a try on a real PC.
3. **Undo** for what an agent changed. Built, same plan §4; needs a try on a real PC.
   **Save as routine** keeps a finished run. Built, same plan §5, on in Lens Live; needs a try on a real PC.
4. The flag comes off once all three pass a try on a real PC.

## Released on 2026-12-23

Campton asked to ship 0.7.6 as quickly as possible, so it goes out before the list below is finished.
Seven green nightlies, a week on Campton's PC and the tries there become follow-ups for the next fix
release. The changelog says which fixes haven't been tried on a real PC, and fast PC control stays
behind its flag. Before publishing: the full Windows check on the release branch, then the signed
installers on clean Windows (`release-check.yml`).

## Done when (now the follow-up list)

- Each of these has been tried on Campton's PC: Pause agents across a restart, Undo all, a game opened
  from a side screen's Dock (then drop "Not yet tried with a real game" from the changelog), the
  selection bar in Chrome, Lens Browser and Word, and a freeze with two engines.
- Seven nightly runs in a row pass on `main`.
- Lens stays up for a week on Campton's PC with no blocked screen, or comes back by itself each time.

## After it

- Buddy, Chat and Forum stay hidden until each has its own finished pass.
- Older open pull requests (#113, #116, #118, #126, #128, #147, #150, #152, #179, #186) all conflict
  with `main`. Each gets one decision after 0.7.6: bring it up to date or close it.

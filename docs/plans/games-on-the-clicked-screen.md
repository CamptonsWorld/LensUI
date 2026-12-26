# Games open on the clicked screen (0.7.6)

Status: built, not yet tried with a real game. Campton, 2026-12-22: "opening games still jumps to
wrong screen and changes resolution it should open on the screen the dock is clicked on".

## Why it still happened

- 0.7.4 stopped Lens disturbing a game that is already running
  ([windows under games](windows-under-games.md)). Nothing told a game which screen to open on:
  Lens started it with a plain "open", and Windows or the game picked the screen.
- CAMPTOP, 2026-12-22 (lens.log, `TASystemSettings.ini`): Rocket League runs `Fullscreen=True`,
  `Borderless=False` at 1920x1080. On the 2560x1600 laptop screen that switches the resolution. On
  either 1920x1080 screen there is nothing to switch.
- No game is pinned to the Dock there. Steam is, so the click that counts can be Steam's, a while
  before the game shows (its window came up 26 s into the game's own start).
- Players report no Rocket League setting for the screen, only changing the main display
  ([Steam thread, 2019](https://steamcommunity.com/app/252950/discussions/0/1640915206440477831)).

## What Lens does

1. **A normal open names the screen.** `launch_path` passes the pointer's screen to Windows
   (`SEE_MASK_HMONITOR`). Apps that leave their spot to Windows open there. Windows ignores it for
   apps that choose their own spot, and it doesn't reach a game started by Steam or Epic
   ([how Windows picks](https://devblogs.microsoft.com/oldnewthing/20121126-00/?p=5993)).
2. **A new game's window goes to the clicked screen.** `app/launch_screen.rs` remembers the click for
   3 minutes (a game or launcher) or 1 minute (anything else). The game's first window is moved
   there, up to 3 times while it loads, until it has stayed 3 seconds.
3. **A minimised game comes back on the clicked Dock's screen.** Its saved spot is moved before it is
   restored.

A game picks the screen its window is on when it goes full screen, so a window placed first should
take full screen to the right screen too. That is the part only a real game can prove.

Opening something else meanwhile doesn't change the screen: only a click that opened this game, its
launcher, or a shortcut to it counts. A window you drag stays where you put it.

## What Lens can't do

- Choose the resolution. That is the game's setting; Borderless never switches the screen.
- Move a game that already holds a screen in exclusive full screen: that minimises it. Lens leaves
  it and says so in lens.log. Minimise it, then click it on the other screen's Dock.
- Move a game that runs as administrator while Lens doesn't.

## Limits kept

No hooks, injection or overlays. Anti-cheat programs, and apps set to be left alone, are never moved.

## Test

- Pure: `app::launch_screen` (5), `tests::win_rules` table.
- On CAMPTOP, Rocket League in full screen at 1920x1080:
  1. Click Steam on the right screen's Dock, press Play: the game opens on the right screen and no
     screen changes size.
  2. Alt-Tab out, click Rocket League on the main screen's Dock: it comes back on the main screen.
  3. Same on the laptop screen in Borderless: no resolution change.
  4. lens.log has a `Game RocketLeague.exe: ...` line for each.

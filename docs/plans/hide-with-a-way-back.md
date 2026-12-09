# Anything you hide has a way back (plan and audit)

_2026-12-08. Asked for in testing: "when the hide icon was pressed in the music in the dock area there's no way to get it back … sometimes hiding it pops it back up on the next song instead of staying hidden. Make sure there's an easy way back." Then: find flaws like that across Lens and fix them._

## The rule

Whatever you can hide, dismiss or remove in Lens:

1. **Stays hidden** until you bring it back. No timer, song change, restart or second window undoes it behind your back.
2. **Has a way back you can find**, ideally in the same spot you hid it from, and always in Settings or the right-click menu of the thing that held it.
3. **Removing something you set up** (a widget with your city, a note) offers Undo for a few seconds (VOICE_AND_STYLE §6, P7).

## The music mini player (the reported bug)

Before: the Hide key (`MiniPlayer.tsx`) set `hiddenFor = trackKey` in component state. So it came back on the next song (by design: "Hide until the next song"), came back whenever the Dock re-mounted it, and while hidden there was nothing in the Dock to click. Settings › Music › Mini player "Hidden" was the only lasting hide, and nothing pointed there.

Now:
- Hide folds the pill to **one small note key in the same spot** (`.lm-mini-folded`, sunk like the pill, accent when playing). Click it to show the player again.
- Folded is saved in `miniPrefs.folded` (localStorage `lens.music.mini`, shared by every Lens window), so it stays folded across songs, restarts, the Dock and the Top Bar.
- **Dock right-click menu**: Hide the music player / Show the music player (whenever Music is on). If the player was set to Hidden in Settings, Show puts it back in the Dock.
- **Settings › Music › Mini player**: a "Hidden for now · Show it" row while folded; picking In the Dock or In the Top Bar also shows it.

## The audit

Every hide, dismiss, close and remove in `src/` that a person can reach, checked for a way back and for staying hidden.

| Where | What hides | Before | Now |
|---|---|---|---|
| Dock / Top Bar music pill | Hide key | Back on next song; nothing to click meanwhile | Folds to a note; Dock menu + Settings way back; saved |
| Lens Magic tips ("What can I do here?") | × on a tip | Gone for good; Settings › Guide "Reset progress" was disabled unless lessons had been started, and also wiped lesson progress | "Show N tips you hid" under the tips; Settings › Guide "Show N hidden tips" (keeps lessons; keeps the "Hide all tips" switch and offers of tours you already took) |
| First-time hints (`ui/Hint.tsx`) | × on a hint | Gone for good (one-time by design) | Same "Show hidden tips" brings them back |
| Dashboard cards | Dismiss × | No way back until the Dashboard closed | Footer: "Bring back N cards you dismissed" |
| What's New | × on a highlight | "Show them again" only once every card was hidden | Shown as soon as one is hidden |
| Desktop widgets | Remove Widget | Widget and its settings (city, note…) gone; re-add from the gallery from scratch | Undo for 8 s puts it back where it was, settings and all |
| Lens Browser New Tab "Most used" | × on a tile | Already had Unhide all | No change |
| Wallpaper Switcher | Hide (H) | Already had a Hidden filter | No change |
| Shelf | Remove | Already had Undo | No change |
| Music sources deny list | Hide | Already listed with × to remove | No change |
| Dock menu toggles (previews, Windows taskbar, lock) | Toggle rows | Label flips, same row turns it back | No change |
| Notifications, toasts, Cleaner/Chat notices | Dismiss | Transient by nature; the source keeps the item | No change |
| Lens Browser sidebar | Hide sidebar | Its key stays; owned by the Lens Browser thread | Not touched here |
| Pets "Hide behind it" | A pet behaviour, not a hide | n/a | Not touched (Pets thread) |

## Checked

- `tsc --noEmit` clean; `bun test src/__tests__` 3026 pass; `lint:voice` clean; motion-lint unchanged.
- New tests: `musicMini.test.tsx` (folded face; saved, not per song), `hints.test.ts` (show hidden tips, what stays closed), `dashboardM1.test.ts` (restore).
- Not yet tried on a real PC: the folded key's look in each Dock style and the Top Bar, and the Dock menu row.

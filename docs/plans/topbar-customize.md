# Top Bar customization and UI fidelity (0.7.3)

Asked by ORION, 2026-12-12: "more top dock customization plus visual parity and full fidelity and
continuity of u.i, remember how the lens music in the dock was crushed before", then "add the
ability to customize the invisibility ring for the top dock from the mouse, and then other extreme
built-out functionality with this direction", and the Dock/Settings flashing, closing itself and
sitting wrong (robustness).

"Top dock" read as the Top Bar. A Dock placed at the top edge is covered by the fidelity check
(every style at the top edge) but gets no settings of its own here.

## Built

**Top Bar settings** (`topBar.*`, Rust `config::TopBarConfig`, older files load with the old
behaviour):

| Setting | Range | Default | Where |
|---|---|---|---|
| `hiddenItems` | ids in `src/topbar/items.ts` | none | More options › On the bar (chips, Show all) |
| `clockFormat` | datetime · time | datetime | More options › Clock |
| `clockHours` | auto · 12 · 24 | auto | More options › Hours |
| `clockPosition` | right · center | right | More options › Clock place |
| `haloSize` | 24–96 px | 46 | More options › Ring size |
| `haloStrength` | 30–100 % | 72 | More options › See-through |
| `haloEdge` | on · off | on | More options › Ring edge |
| `revealZone` | 1–24 px | 4 (was fixed) | More options › Reveal zone (`watcher::topbar_zones`, every display) |
| `stayZone` | 0–60 px | 10 (was fixed) | More options › Stay zone |
| `edge` | "" (Dock's) or a rim id | "" | More options › Rim |

Simple gets one card, **Top Bar**: Off · Full width · Floating pill, over a live preview drawn from
the person's own choices (parts, clock, ring). Quick settings can't be taken off: it holds the way
back to everything else (P12). The bar's keys grow with its height (`controlSize`).

**Robustness** (from CAMPTOP's lens.log, 2026-12-12, read-only):
- Settings first open: a press while Settings is still being built is queued, latest press wins
  (`setup::first_use_step`, docs/plans/settings-first-open.md); the Dock's gear stays lit through the 3 s visibility check while
  Settings is on its way (`settingsOwner::reconcileSettingsOpen`).
- Freeze cloak waits 6 s (12 s in the first 90 s) instead of 3 s (`hang_cloak`): the real freezes
  were 2.5–5.6 s at start-up and made every Lens window vanish and return.
- Another display's Dock keeps its last good pill for 1.5 s when the report drops out
  (`extra_docks::pill_or_recent`), so it no longer hides under the pointer after a reveal.
- A Dock menu stays while the pointer is on it even if Windows hands the front to another window;
  it closes once the pointer leaves (`watcher::dock_guard_at`).
- lens.log now says when Settings is built (and how long its page took), when a press joined a
  build, and why Settings closed.

**Fidelity guard:** `tools/robust/fidelity.mjs` (docs/TESTING.md › Fidelity), in the robustness
job of e2e.yml. It found and this change fixes: the music player under the Split Dock's system
pill (1366 wide, or 54 px icons), and the Top Bar's music player over the Desktops strip at
1024–1280 wide. With the 0.7.2 music fix taken out it fails 12 of 12 bar-style music renders.

## Not done yet (next)

- The Dock windows are far larger than the Dock (1920×760 on the main screen, 2560×1330 on the
  left one). That is how flyouts fit, but it is the likely reason the Dock seems to sit over or
  under windows wrongly at times; shrinking it to the Dock plus a hover margin is a bigger change.
- The Windows taskbar came back once while set to hidden, with the Dock over it.
- Start-up freezes themselves (wallpaper attach, desktop widgets host, page builds on the main
  thread) still happen; only their effect is softened.
- lens.log lines carry no timestamps.
- config.json had both `topBar` and `topbar` keys on CAMPTOP.
- Per-app Top Bar rules, per-display reveal zones and gestures were suggested as further build-out.

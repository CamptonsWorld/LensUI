# Settings overhaul: study plan

Status: **built, in review** (branch `claude/settings-overhaul`) · Owner thread: "Overhaul Lens settings"

## The ask

ORION, 2026-12-08: "We need a settings analysis and overhaul … so that we can squash all of the bugs. Make sure the settings wheel doesn't disappear. Move the settings wheel to the bottom left if you haven't already." In the same message: "Tabs disappearing when changing tabs mode" and "Sometimes opening icons only changes the browser screen."

## What it's for

You change a setting once and it stays changed. Nothing you pick in one window is undone by another, a slider you drag doesn't make the browser stutter, and the gear that opens settings is always on screen, in the same corner.

## What we found

Lens's own settings (Lens Settings, the Control Center) were already saved as changes: a window sends only the fields it edited and the backend merges them (`save_config_patch_cmd`, `src/hooks/configPatch.ts`, `settingsStick.test.ts`). Lens Browser's settings were not. Four places (the browser's frame, the Lens Browser card in Lens Settings, Saved themes, the first-open setup) each kept a copy of every browser setting and sent the whole copy on any change (`browser_settings_set`).

| # | What went wrong | Why |
|---|---|---|
| 1 | A change made in one window was quietly undone by another: a tabs layout, a site's zoom, a saved word, a link rule, an imported search engine | The other window saved its older whole copy |
| 2 | Picking a tabs mode or "icons only" flicked back and forth, and tabs could vanish for a moment | News from the browser (a tab's title changed) arrived mid-save carrying the old settings, and the frame showed it |
| 3 | Dragging a slider or colour made the browser heavy | One save per tick, saves ran side by side out of order, and every save republished the blocklist, re-applied engine settings to every tab, refiltered every tab and re-sent the page menu (up to a second a tab) |
| 4 | The left pane snapped back when dragged wide | The frame allowed 200 to 440 (default 272), the backend clamped to 380 (default 248) |
| 5 | The settings gear disappeared | It lived in the pane's top row and foot: gone with the address in the pane and the foot off, with the pane tucked away, and with tabs on top. With the foot on there were two |
| 6 | Appearance › Reset wiped your look on one click, missed some settings, and showed key hints (R, Enter) that did nothing | No confirm, a partial list of defaults |
| 7 | Settings › Reset also cleared the words you saved while learning a language | Reset replaced everything except rules |
| 8 | A select box showed its first choice when the real value wasn't in its list (zoom, sleep, archive); the Lens Settings card listed five search engines of seven and showed DuckDuckGo for your own engine | Boxes built from fixed lists |
| 9 | Searching settings couldn't find most of Appearance, AI or Import | Their search words were three or four each |

## What we built

**Changes, not copies.** `browser_settings_patch` (Rust: `src-tauri/src/browser/settings_patch.rs`) merges a partial settings object into the current one under one lock, so saves apply in the order they arrive. Objects merge field by field; lists and three maps whose keys come and go (`siteZoom`, `permissionDefaults`, `appearance.look.colors`) are replaced whole so a removed entry stays removed. `browser_settings_set` stays for old callers and now shares the same path.

**A change does only its own work.** `settings_patch::effects(old, new)` says which follow-up work a change needs: the blocklist, engine settings on open tabs, the window frame, the page menu. A colour or layout change now touches no tab.

**One save at a time.** `src/browser/settingsSave.ts`: `diffSettings` works out what changed, `createSaver` queues it (a burst inside 80 ms goes as one save, the next waits for the last to come back), and `overlayView` keeps a window's unconfirmed changes on top of any news from the browser. A failed save says so and reloads the real settings. The frame, the Lens Browser card, Saved themes and setup all use it.

**The gear, always, bottom left.** One gear at the bottom left of the left pane in every shape of it (full foot, slim row, icon rail, the floating peek). When no pane is on show (tabs on top, or the pane tucked away) the gear sits in the top row before the window buttons. The pane's top-right gear is gone. The parity check for the peek now fails if the foot has no gear.

**The smaller fixes.** One width range and default for the pane on both sides (a test keeps them equal). Appearance › Reset asks first ("Put all of Appearance back?") and resets everything in Appearance. Settings › Reset keeps saved words. Select boxes show the real value. The Lens Settings card shares the browser's lists of engines and times. Settings search knows what's inside Appearance, AI and Import.

## How we check it

- `src/__tests__/browserSettingsSave.test.ts`: what a change contains, order and bursts, news mid-save, failure, Reset, and that the two sides agree (the whole-map list, the pane's width).
- Rust unit tests in `settings_patch.rs`: merge, whole maps, a refused patch, effects per change, Reset.
- Parity scenes `sidebar`, `sidebar-stack`, `layout-*`, `peek`, `tips-foot`, `settings`, `settings-horizontal`: a gear in every one.

## Left for later

- The same whole-copy saves exist in smaller stores: Music (`music_config_set`), Cleaner (`cleaner_settings_set`), safety settings (`agentsafe_settings_set`), Lens Apps (`apps_settings_set`). Each has one window writing it today, so nothing is lost yet; they should move to changes when a second writer appears.
- `appearance.layout.preset` isn't updated when Tab position, Tab row or Sidebar is changed by hand. Nothing reads it for behaviour (the picker uses `matchingPreset`), so it's cosmetic.
- "Address in the pane" has no effect with tabs on top or the icon rail; the control could say so or hide.
- Clear data › "Saved passwords" only clears Lens's own store on "All time".
- The first-open setup's preview look lives beside the saved settings while setup is open.

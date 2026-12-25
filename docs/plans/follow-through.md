# Follow-through: study plan

Status: building wave 1 · Owner thread: "Make Lens settings persist across updates" (Lens Desktop project)

Follow-through means every choice a person makes in Lens is kept, shown as they made it, and can be
got back, whatever happens between two starts: a restart, a crash, an update, a dev build and then
stable again, a rollback, two windows open at once, another screen plugged in, a new PC.

This is the guide for any code that saves something a person chose. §3 is the short version.

## The ask

Campton, 2026-12-04:

> Desktop backgrounds are failing to save through iterations of lens. Make sure that we have follow
> through and consistency measures all across lens for our users, and then a strong deep think with
> the Fable agent to then program understandings for these follow through mechanics, user ease, and
> more.

## What it's for

People set Lens up once: a wallpaper they love, a Dock that fits their hands, widgets where their
eyes go. Every update Lens ships is a chance to lose that. If a person has to set their desktop up
again after an update, Lens has broken its main promise ("calm, yours"), and they stop updating.
Follow-through makes updates safe to take, and makes dev builds safe for Campton to run beside
stable.

## 1. What happened to the wallpaper

Read from Campton's own `%APPDATA%\LensUI` on 2026-12-04 (read only, nothing changed):

- `wallpaper.json` said `"scene": "space"`. "space" is a 3D scene from a dev build that never
  reached main. `wallpaper.json.bak-space` beside it shows the scene before was `"backdrop"` with a
  custom Backdrop Lab look (Moon Sea), and that look was still saved under `sceneOptions.backdrop`.
- Main and stable don't know "space". `effectiveScene` in `src/surfaces/WallpaperSurface.tsx`
  turned an unknown scene into "" (show the picture file), the file was empty, so the desktop
  showed no Lens wallpaper at all. The choice was on disk the whole time; Lens just couldn't show it.

That is one case of a wider pattern. Each one below is a way a choice was lost between versions.

| # | How a choice was lost | Where | Fixed in wave 1 |
|---|---|---|---|
| L1 | A scene from a newer build shows nothing in an older one | `WallpaperSurface.tsx` `effectiveScene` | Yes: `ownScene` falls back to the last scene this build has, then the Backdrop Lab look |
| L2 | An older build drops fields a newer build saved, then writes the file without them | every `serde` settings struct (no unknown-field keeping) | Yes for `config.json` and the 17 stores on `keep` |
| L3 | `config.json` from a newer build (higher `configVersion`) was replaced with **defaults** | `config.rs` `load_config` + `win_backup.rs` `migrate_config_value` | Yes: `read_newer_config` loads it; `keep_newer_fields` keeps its fields and version |
| L4 | One unreadable value reset the **whole** file, and the next save wrote the loss | ~37 stores used "read it or start over" | 17 moved to `keep::load` (per-value repair, copy aside); 20 left on a ratchet |
| L5 | A crash during a save left half a file, which then loaded as defaults | stores using a plain `fs::write` | Yes for stores on `keep` (write beside, rename over) |
| L6 | `magic.json` was written by two parts of Lens with different shapes, each erasing the other's fields | `magic/mod.rs` (gesture settings) and `ai/magic.rs` (routines and skills) | Yes: `keep::save` keeps the other's keys |
| L7 | A window holding an old copy saves it whole and rolls back another window's change | wallpaper windows send `{...state.settings, ...patch}` | Partly: `recentScenes` is rebuilt from disk; patch saves are wave 2 |
| L8 | `sanitize` drops values a newer build understands (unknown widget kinds, an unknown `screens` mode) and the next save writes the loss | `magic_waves/desktop_widgets.rs` `sanitize_items`, `win_wallpaper.rs` `sanitize_settings` | Wave 2 |
| L9 | Choices kept in WebView `localStorage` belong to the page origin: the dev server and the release app don't share them, backups don't carry them | `src/studio/backdrop/store.ts` (My presets, history) and ~20 others | Guard test for the origin; moving to disk is wave 3 |

## 2. What wave 1 changed

- **`src-tauri/src/keep.rs`**, one way to load and save a settings file:
  - `keep::load::<T>(path)`: a missing file is the defaults; a value this build can't use resets
    only that value (the same per-value repair `config.json` has, `failsafe/config_check.rs`);
    a file that isn't JSON is copied aside as `<name>.unreadable-<ms>` before defaults are used.
  - Since 0.7.7 both sit on **`src-tauri/src/keep/file.rs`**, one rule for every store that moves to
    it (Lens Browser's state, window rules, notifications, timers, clipboard history and the Shelf
    use it directly). Only "no such file" means defaults. Any other read error is tried again for
    about a second, and the file is not saved over until it has been read. A damaged file is set
    aside under a name of its own and the last good copy (`<name>.bak`) is used, with one line to
    the person. Lists a person clears either write that copy with every save or keep none.
  - `keep::save(path, &value)`: written beside the file and renamed over it; keys on disk that
    this build doesn't know are kept. "Doesn't know" means the key isn't in `T::default()`.
    Objects whose default is empty (maps like `perScreen`, blobs like `sceneOptions`) belong to the
    value being saved, so an entry the person removed stays removed.
- **Stores moved to `keep`**: wallpaper, wallpaper library, music, voice, Magic gesture settings,
  Magic routines and skills, updates, Snip, Cleaner, bridge, Explorer menu actions, transcription,
  presence, night light, window styling, widgets, desktop widgets, clipboard settings.
- **`config.json` from a newer Lens** is read, not reset, and a copy is kept once as
  `config.json.from-config-v<N>`. Saving keeps its unknown fields and its higher `configVersion`,
  so the newer build doesn't run its migrations twice over values it already moved.
- **The wallpaper remembers the scenes before this one** (`recentScenes`, newest first, at most 4,
  rebuilt from disk on every save so a stale window can't roll it back). A build without the
  chosen scene shows the first remembered scene it has, then the Backdrop Lab look, and only then
  the picture file. On Campton's PC this brings Moon Sea back on main as soon as this merges.
- **Tests**: `src-tauri/src/tests/keep.rs` (upgrade keeps every wallpaper choice, an older Lens
  keeps what a newer one saved, removed entries stay removed, one bad value resets only itself,
  Magic's two halves share a file, config from a newer Lens keeps the person's settings, config
  keeps choices through the migrations, a ratchet over stores not yet on `keep`), and
  `src/__tests__/wallpaperFollowThrough.test.ts` (scene fallback, app identifier and URL scheme
  pinned).

## 3. The rules for future code

These are the follow-through rules. A PR that saves something a person chose follows all of them.

0. **Only the person erases a choice.** A load, a sanitize, a migration or an older build may decline
   to show a value, but never writes that loss back. What Lens shows this run and what is stored are
   two things.
1. **Save through one door.** Settings beside `config.json` load with `keep::load` and save with
   `keep::save`. `config.json` saves only through `config::save_config`. The ratchet test fails a
   new store that reads with `unwrap_or_default()`.
2. **Never trade a choice for a default.** A value Lens can't use resets only itself, in memory,
   and the file as it was is kept beside it. A whole file is never replaced with defaults while it
   still holds readable choices.
3. **Keep what you don't understand.** Fields, kinds and modes from a newer Lens stay on disk
   untouched. Show something sensible now (a fallback), and the newer build finds them again.
4. **Show the nearest thing the person chose, never nothing.** When a choice can't be honoured
   in this build (missing scene, missing file, missing screen), fall back to their previous choice,
   then to their own related choice, and only then to Lens's default.
5. **Save the change, not the copy.** A window sends the fields it changed (`save_config_patch_cmd`
   for `config.json`). Whole-copy saves from windows are being retired store by store.
6. **Migrate forward, once, with a way back.** A shape change is a numbered step in the store's
   migration list, run once, marked in the file, backed up first, and announced once with Undo if
   anything visible changed (the model is `backdrop_migration.rs`). Never "if it looks old, reset".
7. **One home per file.** Two modules never write the same file with different structs. If they
   must, both go through `keep::save` and the file is listed in this plan.
8. **The browser is not a home for choices.** Anything a person would miss after a reinstall
   (presets, layouts, pinned things) lives in `%APPDATA%\LensUI`, not `localStorage`. The app
   identifier `com.lens.ui` and the `http` scheme never change (both pinned by a test), because
   either change empties every page's storage.
9. **Prove it with yesterday's files.** Every store change adds a test that loads a file as the
   previous release wrote it and checks each choice survives.
10. **Agents use the same door.** Lens Magic, the control plane and MCP clients change settings
    through the same commands, so rules 1 to 6 hold for them with no extra code.

## 4. User ease: what the person sees

Today, when follow-through works, the person sees nothing, which is right. These are the moments
where Lens should speak (each needs the voice check before it ships):

- **A choice is waiting for a newer Lens.** One quiet line in Settings beside the control, not a
  toast: "Your Space wallpaper needs a newer Lens. Showing Moon Sea for now." No action needed.
- **A file had to be repaired.** Today `config.json` repairs say so once. `keep` repairs only log.
  Wave 2 routes them to the same one-time notice and to the Tester Hub.
- **Getting something back.** The copies Lens keeps (`.unreadable-*`, `.from-config-v*`,
  `backups/`) are invisible to most people. A Settings › About "Restore earlier settings" list,
  newest first, would turn them into one click (Could, wave 3).

## 5. Gaps filled

- Multi-display: per-screen wallpaper choices are keyed by the screen's corner (`screen_key`), so
  they survive re-plugging but not moving a screen. A screen that's gone keeps its entry.
- Safe Mode: `save_config` still keeps the person's stored values for switches Safe Mode holds off,
  and now also keeps a newer Lens's fields.
- Backups (`.lensbackup`) carry the files on disk, so moving stores off `localStorage` (rule 8) is
  also what makes them travel to a new PC.
- Reduced motion, phones and AI tiers are unaffected: this plan changes no surface.

## 6. Fable deep think

A Fable review of this branch (2026-12-04, read only) checked the code paths above and added
these. Line numbers are from the branch as reviewed.

**Principles it added**, folded into §3: a choice is only erased by the person (a load, sanitize,
migration or older build may decline to show a value but never writes that loss back); what Lens
shows and what is stored are two things (sanitize makes this run's value, the stored value changes
only when the person edits that field); every save is a patch merged under one lock against what
is on disk now.

**Must**

| Finding | Evidence | Fix | Wave |
|---|---|---|---|
| Backups leave out the wallpaper, wallpaper library, music, Magic, widgets and desktop widgets, so moving PCs loses the desktop | `win_backup.rs` `build_backup` | **Fixed in 0.7.7**: `win_backup::STORES` lists the settings files a backup holds, restore puts them back and Lens reads them again (test `every_file_lens_keeps_is_decided`) | 2 |
| Backup export failed outright on a config from a newer Lens | `build_backup` called `migrate_config_value(cfg)?` | **Fixed in wave 1**: exported as it is, with its own version (test `a_backup_after_a_dev_build_still_exports`) | 1 |
| Sanitize on load turns "can't show" into "erased": a newer `fit`, `screens`, per-screen `show`, `fps`, or widget kind is reset and then saved | `win_wallpaper.rs` `sanitize_settings`, `desktop_widgets.rs` `sanitize_items`; `keep_unknown` guards unknown keys, not unknown values | Merge patches into the raw disk document; sanitize only the patched fields and the returned view; carry unknown list items through | 2 |
| Six frontend callers save the wallpaper as a whole copy | `WallpaperCard.tsx`, `PlaygroundCard.tsx`, `LivingThemesRow.tsx`, `studio/backdrop/apply.ts`, `SetupWizard.tsx`, `wallpapers/api.ts` | `patch_wallpaper_settings_cmd` over a generic `keep::patch`, like `configPatch.ts` | 2 |
| Read-change-write isn't under one lock: `save_settings` reads `prev` outside `keep`'s lock, and `set_measured_accent` can roll back a scene change made in between | `win_wallpaper.rs` `save_settings`, `set_measured_accent` | `keep::update(path, \|doc\| ..)` holding the lock across all three | 2 |
| Agent writes are whole structs | `control/lens.rs` (wallpaper, window styling, pointer effects, clipboard) | Route the control plane through the patch commands | 2 |
| Backdrop Lab "My presets" can be erased by an older build (undecodable codes are filtered, then the filtered list is written back) and live in `localStorage` | `studio/backdrop/store.ts` `loadMine`, `saveMine`, `removeMine` | Move to `backdrops.json` through `keep`, import `localStorage` once, keep undecodable entries | 3 |

**Should**

- Other things people make that live in `localStorage`: calendar events (`CalendarClockPane.tsx`),
  Living Themes settings and location (`playground/living/settings.ts`), Quick tiles layout
  (`QuickPage.tsx`), chats (`chat/store.ts`, `browser/chats.ts`), dashboard memory. Move in that
  order (wave 3).
- The stores left on the ratchet, and about 30 direct `fs::write` sites to settings-like files that
  skip the atomic write (wave 2).
- The 0.6 migration notice is held in memory only, so a quit before the Dock asks loses it; its
  backup is a plain write and Undo reads it with `unwrap_or_default`. Persist "notice pending" in
  the store (wave 2).
- Per-screen choices are keyed by the screen's corner; rearranging screens orphans them and the cap
  of 16 drops by key order, not age. Store the monitor's device identity beside the corner (wave 3).
- `sceneOptions` over 32 KB is replaced with `{}`, losing every scene's options. Refuse the save and
  keep the disk value instead (wave 2).
- The `.unreadable-*` and `.from-config-v*` copies pile up and nothing offers them back. Cap them per
  file and list them in the restore screen (wave 3).

**Could**

- Setup can't wipe choices (`skipAll` only sets the seen markers; `applyChoices` touches only picked
  fields), but its wallpaper step is a whole-copy save. It rides the patch command (wave 2).
- `recentScenes` only helps for scenes chosen after this ships; `ownScene`'s Backdrop Lab fallback
  covers the cases before it.

**User ease it proposed**, added to §4: "Keep <fallback>" beside the waiting line; a save that
failed says so at the control and the control returns to the stored value; backups say what they
hold, and restore says what it couldn't use and that it kept it; after an update, What's new says
"everything you set up is as you left it" only when a start-up self-check confirms it.

## 7. Waves

- [x] **Wave 1 (this PR):** `keep.rs`; 17 stores moved; config from a newer Lens kept, and backups
  export it; wallpaper scene fallback with `recentScenes`; upgrade tests; ratchet; this plan.
- [ ] **Wave 2:** `keep::update` and `keep::patch` under one lock; `patch_wallpaper_settings_cmd`
  for the six frontend callers, Setup and the control plane (L7); stored vs shown values in the
  sanitizers (L8); refuse oversized `sceneOptions`; ~~a store registry that feeds backup (wallpaper,
  music, Magic, widgets into `.lensbackup`)~~ (done in 0.7.7); persisted migration notices; `keep` repairs reach the
  one-time notice; the rest of the ratchet; golden fixtures of real data folders from each release
  plus the dev "space" case, including a newer to older to newer round trip.
- [ ] **Wave 3:** Backdrop Lab presets and other lasting `localStorage` choices move to disk with a
  one-time import (L9); "Restore earlier settings" in Settings; the quiet "waiting for a newer
  Lens" line.

## 8. Decisions

- 2026-12-04: a newer Lens's settings are read, never reset, and saving keeps its fields and its
  higher `configVersion` (decided, wave 1).
- 2026-12-04: unknown-field keeping is judged against the type's default value; empty-default
  objects belong to the value being saved (decided, wave 1).
- **Open:** whether "waiting for a newer Lens" lines show for dev-only features at all, or only for
  features that reached a release (the voice check leans to release-only: a dev-only name such as
  "Space" would confuse stable users). The line follows one pattern: say what's waiting and what
  Lens shows meanwhile, in one line, with no action.

## 9. Proof

- `cargo test --lib keep` (10 tests plus the ratchet) and the full Rust unit suite pass in the
  cloud container; `bun test src/__tests__/wallpaperFollowThrough.test.ts`; `bunx tsc --noEmit`.
- Not checked on a real PC yet: Campton's wallpaper coming back as Moon Sea on the next main build;
  a dev build then stable again keeping `config.json`.

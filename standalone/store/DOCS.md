# Lens Apps: how it works

The bottom doc. [README.md](README.md) says what Lens Apps is; this says how it's built, where each piece lives, and how it plugs into the rest of Lens. Written for builders and for AI agents working on the code.

## Shape

```
Lens Apps window ("apps")                          one React surface (src/apps/)
 ├─ left rail    StoreNav · STORE_SECTIONS          Overview · Apps · Plugins · Games · Wallpapers · Themes · Library
 ├─ apps         catalog/apps/catalog.json          installed by Lens's apps core through winget or a verified GitHub release
 ├─ plugins      catalog/plugins/catalog.json       Add · Turn on · On · Fix, through win_plugins.rs
 └─ extras       src/store/extras.ts                games, looks, wallpapers: open the place in Lens that uses them
Plugin slots     Top Bar · Dock · Widget Drawer     one sandboxed iframe per plugin, src/plugins/host.ts
```

- **Apps and plugins stay two things in one store.** Apps are Windows programs from `catalog/apps/`; plugins are HTML widgets from `catalog/plugins/`. The reasons are in [`docs/plans/plugins.md`](docs/plans/plugins.md).
- **One list of sections.** `src/store/sections.ts` feeds both the Lens Apps rail and Lens Browser's left pane, so names, order and icons can't drift.
- **Plugins never touch the system.** Each runs in `<iframe sandbox="allow-scripts">` loaded from its own file through the asset protocol (not `srcdoc`, which would inherit the window's CSP), with a CSP that allows no network, no frames and no workers. The only way out is `postMessage`, checked against the manifest's permissions, capped at 16 KB and rate-limited.
- **Rust never runs plugin code.** `win_plugins.rs` validates manifests, installs files (at most 200 files, 2 MB each, 8 MB total, no `..` or absolute paths, staged then swapped in whole), and hands the entry HTML to the page. Every plugin installs switched off.
- **Approvals are signed.** `launch-apps` and `open-urls` need a per-app or per-site approval. Grants are signed with HMAC-SHA256 under a key kept with Windows DPAPI, so a hand-edited `plugins-state.json` can't grant itself access.
- **Files.** `%APPDATA%\LensUI\plugins\<id>\`, `plugin-data\<id>.json` (storage, kept across reinstalls), `plugin-frames\` and `plugins-state.json`.
- **No ranking.** Lens has no telemetry, so Picks (`src/store/picks.ts`) are chosen by hand.

The person's guides are [`docs/LENS_APPS.md`](docs/LENS_APPS.md) (apps) and [`docs/PLUGINS.md`](docs/PLUGINS.md) (the plugin format). The plan and its waves are [`docs/plans/plugins.md`](docs/plans/plugins.md). The sections and adding plugins from the store haven't been run on a real PC yet.

## Map of the code

### Store (`src/store/`)

| File | Job |
|---|---|
| `sections.ts` | The seven sections, shared by the Lens Apps rail and Lens Browser's left pane |
| `StoreNav.tsx`, `store-nav.css` | The left rail: one row per section, the Library's update count, arrow keys; one row on top in a narrow window |
| `model.ts` | Pure plugin logic: status, the pill (Add, Turn on, On, Fix), search, the Library, the words for what a plugin can reach, catalogue checks |
| `types.ts` | The store's view of a plugin: the catalogue row joined with its manifest and file, and who stands behind it |
| `usePluginsController.ts` | The state behind the Plugins section and the Library's plugin rows: what's on this PC, the one plugin being worked on, errors in plain words |
| `storeUi.ts` | Small shared helpers: deep-link parameters, the maker line, errors in plain words |
| `extras.ts` | What Games, Themes and Wallpapers list, built from what Lens really ships |
| `picks.ts` | Picks for the Overview, chosen by hand |
| `firstParty.generated.ts` | The bundled Campton plugins, generated from `catalog/plugins/catalog.json` so Add works offline (do not edit) |
| `glyphs.ts`, `PluginIcon.tsx` | Plugin icons drawn like Lens's own app icons, never a letter tile |

### Plugins (`src/plugins/`)

| File | Job |
|---|---|
| `host.ts` | The sandbox host: the plugin CSP, building each plugin's document, and the bridge that answers `lens.request` with permission checks |
| `sdk.ts` | The script at the top of every plugin document: `lens.request`, `lens.on`, `lens.theme`; removes WebRTC |
| `types.ts` | Manifest, permissions and slots, mirroring `win_plugins.rs` |
| `install.ts` | Reads a folder or a `.zip` in the page and hands the files to Rust |
| `zip.ts` | A small, defensive `.zip` reader: stored and deflate only, no encrypted or zip64 archives, capped sizes |
| `gallery.ts` | Reads a theme gallery index file; only entries that carry their theme inline can be applied |
| `ThemeSharingCard.tsx` | Export your look as a `.lenstheme`, import one, open a gallery file |
| `plugins.css` | Plugin slots and the manager, theme tokens only |

### Host (`src-tauri/src/win_plugins.rs`)

| Part | Job |
|---|---|
| Manifests | `validate_manifest`, `parse_manifest`: id, slot, permissions, sizes, refresh interval |
| Install | `prepare_install`, `install_into`, `safe_rel_path`: the file rules above, staged and swapped |
| State and approvals | On/off, `request_approval`, `resolve_approval`, `revoke_grants`, signed grants (`sign_grants`, `apply_grant_integrity`) with a DPAPI-protected key |
| Frames | `write_plugin_frame`: writes an enabled plugin's composed document for the asset protocol |
| Storage | `storage_get`, `storage_set`: 64 keys, 4 KB a value, 32 KB in all |
| Examples | Copies the bundled examples, switched off, on first run |
| Theme files | The native Save as dialog for `.lenstheme` export |

### Catalogue (`catalog/`)

| File | Job |
|---|---|
| `apps/catalog.json` | The 53 apps: pitch, licence, publisher, install source, media, setup recipes (generated by `tools/apps/make_catalog.py` in Lens) |
| `apps/schema.json` | The JSON Schema every app entry is checked against |
| `plugins/catalog.json` | The plugin listings: category, tagline, icon, trust and maker |

## Seams: where the store meets the rest of Lens

Lens Apps imports a few things that belong to all of Lens. They are copied into this repo exactly, so nothing dangles, but they are Lens's to change:

| Seam | From | Why the store needs it |
|---|---|---|
| What the store lists | `src/arcade/`, `src/themes/`, `src/playground/`, `src/studio/backdrop/` | Lens Arcade games, featured looks, living wallpapers, Backdrop Lab presets |
| Theme files | `src/themes/lenstheme.ts`, `src/studio/backdrop/apply.ts` | Export and import a `.lenstheme` |
| Icons | `src/icons/lensApps.ts` | The tile plugin icons share with Lens's own apps |
| Settings types | `src/types/` and what they import (`src/command/`, `src/autocorrect/`, `src/music/`, `src/components/`, `src/dock/`, `src/utils/`) | The shape of Lens's settings |
| Toasts, errors, crash safety | `src/ui/oops.ts`, `src/ui/toastBus.ts`, `src/failsafe/` | Plain-words errors and shared call guards |
| AI contract | `src/ai/contract.ts` | Shared types |

Some pieces stay in Lens and aren't carried, because nothing here imports them:

- **The app installer:** `src-tauri/src/apps/` (winget, GitHub releases, checksums, setup recipes) and `src-tauri/src/commands/apps.rs`.
- **The plugin commands:** `src-tauri/src/commands/plugins.rs`, the Tauri commands over `win_plugins.rs`.
- **The plugin bundler:** `tools/plugins/build-catalog.mjs`. The plugins themselves (`plugins/`) are carried.
- **The plugin slots and manager:** `src/components/PluginSlot.tsx`, `src/components/PluginManagerCard.tsx`, and Lens Browser's `src/browser/StoreBoundary.tsx`.

`MIRROR.json` lists every carried file and the Rust modules the host reaches. The Rust host is part of Lens's single crate today, so the copy here reads correctly but doesn't build on its own yet. Turning these seams into a small shared kit and a host that opens only the store is wave 3 of the [standalone repos plan](https://github.com/CamptonsWorld/LensUI/blob/main/docs/plans/standalone-repos.md).

## Tests

The store's tests live in Lens (`src/__tests__/store.test.ts`, `storeSections.test.ts`, `storeUi.test.ts`, `pluginHost.test.ts`, and `apps*.test.ts` for the app catalogue), plus the Rust tests in `win_plugins.rs`. `store.test.ts` fails if the bundled plugins are out of date or a plugin reaches for a file, a web address or more than it lists. They run on every Lens change before this repo is rebuilt.

## For AI agents

Work in [Lens](https://github.com/CamptonsWorld/LensUI), not here. Read its `AGENTS.md` (the safety contract), `DESIGN.md` and `docs/VOICE_AND_STYLE.md` before changing a screen. `LENS_FOR_AGENTS.md` describes everything Lens does.

- One sandbox for every plugin and no native code: a new permission goes in `win_plugins.rs`, `src/plugins/types.ts`, `src/plugins/host.ts` and `docs/PLUGINS.md` together.
- After changing `catalog/plugins/catalog.json` or a bundled plugin, run `node tools/plugins/build-catalog.mjs` and `bun test src/__tests__/store.test.ts` in Lens.
- After changing the app list, edit `tools/apps/make_catalog.py`, run it, and run `bun test src/__tests__/apps.test.ts`.
- Credit every app's maker. ArtCraft and WordCraft are storytold's.

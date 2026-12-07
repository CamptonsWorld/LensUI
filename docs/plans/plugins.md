# Lens plugins and the store: study plan

| | |
|---|---|
| Status | **Wave 1 and wave 1.5 (sections) built** on `claude/project-thread-7skr4p`, in review. Not yet run on a real PC. |
| Owner | Campton decides; the thread "Build Lens plugins and App Store" keeps this page current |
| Written | 4 December 2026, on `main` at `83d6363` |
| Related | [docs/PLUGINS.md](../PLUGINS.md) (the plugin format today), [docs/LENS_APPS.md](../LENS_APPS.md) (the app catalogue), [docs/apps/THUMBDESK.md](../apps/THUMBDESK.md), [DESIGN.md](../../DESIGN.md) §1, §2, §3.7, §8, [VOICE_AND_STYLE.md](../VOICE_AND_STYLE.md), CAMPTON_PHILOSOPHY.md §2 (rules 5, 7, 8), §12 |
| Handoff | [§9](#9-handoff) on this page |

How to keep it current: every new plugin or store idea goes into [§8 Study log](#8-study-log) with its date, then the
plan below changes to match. Decisions go in §7 with Campton's answer.

---

## 1. The ask

Campton, 4 December 2026 (the plugin part of a longer message; webcam gestures have their own thread):

> And then having Thumbdesk as an option to build in, so we have our certain self owned plugins that's what I meant. We
> own them. Lens plugins is a big part of this. Lens apps, I don't know if it's different, combined together or
> whatever, but in the App Store, it's laid out with extreme efficiency, and our design principles such as white text,
> no faded text, rounded Arial, and design philosophy. So update all of our MDs, evolve along the way, recursively
> self-iterate, and make sure that we make all of these things truly special.

And earlier the same day, about Lens Browser:

> we want an all-in-one browser that includes our App Store and app visibility thing to navigate Lens so that people
> can get Artcraft, WordCraft, Thumbdesk, and more of everything that we talk about on the website, as well as a tour
> and information area and complete dashboard widget area that syncs with the overall widgets for the desktop.

Campton, 4 December 2026, with an App Store screenshot (a left rail of sections, a feature with one button, a row of
categories, a row of top items, and a short ranked list with one feature card on the right):

> use this as inspiration. I think we should have the Lens browser have the left side pane transition into the tabs for
> the App Store, including plugins, games, wallpapers, themes, whatever is relevant to Lens, and in this organized way.

We take the screenshot's organisation, not its look: Lens stays flat matte Obsidian with full-strength text, and since
Lens has no telemetry nothing is ranked by popularity (the curated list is called "Picks").

## 2. What it's for

Someone opens the store to make their desktop do one more thing. In ten seconds they should see what is on offer, know
whether it is a program or an addition to Lens, see what it can reach, and have it running with one press. Anything
they add can be switched off or removed just as fast. Campton's own things (ThumbDesk, Lens's own plugins) sit at the
front, clearly marked as ours.

## 3. What exists today (found on `main`)

Lens already has both halves, built separately:

| | Lens Apps | Lens Plugins |
|---|---|---|
| What | 51 programs for Windows: ArtCraft's suite, ThumbDesk, Krita, Blender, Ollama and more | Small sandboxed widgets for the Top Bar, the Dock and the Widget Drawer |
| How it arrives | winget, or a GitHub release Lens checks (SHA-256, signature) | A folder or `.zip` picked by hand; four examples copied in on first run, off |
| Where you find it | Its own window, Settings › Lens Apps, `/apps`, `lens://apps` | A card deep in Settings, with no browsing |
| Safety | One confirmation with source, licence and size; an audit log | No network, no files, a short permission list, a yes per app or per site |
| Code | `src/apps/`, `src-tauri/src/apps/`, `catalog/apps/catalog.json` | `src/plugins/`, `src-tauri/src/win_plugins.rs`, `plugins/examples/` |

The gap: plugins cannot be discovered, there are only four, none is presented as ours, and the two halves share
nothing a person can see.

## 4. Research

Sources are listed at the end of this section. What each taught us:

| System | What it does | What we take |
|---|---|---|
| **Raycast** | One `package.json`; each command has a mode (view, no-view, menu-bar) and an interval; one GitHub monorepo, every submission a reviewed PR; no opaque binaries, no analytics | Contribution points with modes. Review by PR. Store page: icon, one line, what it adds, screenshots, changelog |
| **VS Code** | Declarative `contributes` plus activation events; extensions have the app's full rights; trust comes from signing, verified publishers and a block list | Declarative manifest, lazy loading. **Not** the full-rights model |
| **Obsidian** | A `community-plugins.json` registry in a repo; files fetched from the GitHub release whose tag is the version; Restricted Mode on by default; once off, plugins can do anything and Obsidian says it cannot limit them | A registry file in git. Off by default. **Not** all-or-nothing rights |
| **Zed** | Wasm modules behind a narrow, typed interface; the registry only points at repos; CI builds each one | A narrow API on purpose. The store builds or pins, it never takes a binary on trust |
| **Kunkun** (Tauri) | iframe, worker-template and headless commands; `category:action` permissions shown at install, with enforcement admittedly unfinished | Three shapes of contribution. **Never** show a permission the host does not enforce |
| **Spacedrive** | Wasm sandbox; any file action an extension proposes needs the person's yes | Proposals plus approval, the same rule Lens Magic follows |
| **PowerToys Command Palette** | Extensions are separate programs found through winget by a tag; apps and extensions share one catalogue | One catalogue, kind shown by a label |
| **Flow Launcher** | `plugins.json`; after the first PR, new releases are pulled every 3 hours with no hash and no review | **Never** auto-apply an unreviewed new version |
| **Windhawk** | Mods compiled in CI, injected into other programs | **Never** native injection for third parties |
| **Apple App Store** | Privacy labels on the page, before Get | Say what a plugin can reach before the button, not after |

Where the mature ones agree: a declarative manifest with contribution points; a registry in git where each entry is a
reviewed change; pinned or built releases; permissions shown before install; a badge for the maker and a way to pull
a bad entry. Lens's plugin sandbox already enforces everything it shows, which is the part most of them got wrong.

Sources: developers.raycast.com/information/manifest · code.visualstudio.com/docs/configure/extensions/extension-runtime-security ·
obsidian.md/help/plugin-security · zed.dev/blog/zed-decoded-extensions · kunkun-docs.pages.dev/extensions/security/permissions ·
v2.spacedrive.com/extensions/introduction · learn.microsoft.com/windows/powertoys/command-palette/extensibility-overview ·
github.com/Flow-Launcher/Flow.Launcher.PluginsManifest · ramensoftware.com/?p=3261 · developer.apple.com/support/app-privacy-on-the-app-store ·
v2.tauri.app/plugin/updater

## 5. Design

### 5.1 Apps and plugins: two things, one store

**Recommendation: keep them two things and put them in one store.** The difference is real and a person can feel it:

| | App | Plugin |
|---|---|---|
| In one line | A program on your PC | Something added to Lens |
| Runs | In its own window, with or without Lens | Inside the Top Bar, the Dock, the Widget Drawer or a dashboard |
| The button | **Get** (then Open) | **Add** (then a switch) |
| Can reach | Whatever a Windows program can | Only what its page lists, enforced by Lens |
| Gone when | You uninstall it | You switch it off; Remove deletes it |

Merging them into one word would hide the one fact that matters for safety (a plugin is fenced in, an app is not).
Two stores would break "one way to do each thing". So: one window, still called **Lens Apps** (the family name in
IDENTITY §2). Wave 1 had three tabs (**Apps · Plugins · Library**); wave 1.5 turned them into seven sections in a left
rail (§5.4). Search covers both. Every plugin row says where it shows
up, so nobody has to learn the word "plugin" to understand it.

### 5.2 Who made it

| Badge | Meaning | Wave |
|---|---|---|
| **Made by Campton** | Ours. Ships inside Lens, in the same signed release | 1 |
| **Checked by Lens** | Someone else's. Read by us, pinned to a commit and a SHA-256 in a signed registry | 3 |
| **From a file** | Added by hand on this PC. Lens has not read it | 1 (exists) |

**ThumbDesk is ours** (github.com/orionopenwow/ThumbDesk, MIT) and goes on the "Made by Campton" shelf. **ArtCraft and
WordCraft are storytold's projects** in today's catalogue (github.com/storytold), so the store features them as apps
and credits their maker; it does not call them ours (philosophy rule 10, honest claims). **Decided by Campton, 4 December 2026: "give cred to
storytold."** The ArtCraft section names storytold as the maker, and every ArtCraft app page credits them.

### 5.3 What a plugin can be (manifest v2, wave 2)

Today a plugin is one widget in one slot. Version 2 keeps every v1 file loading and adds `contributes`:

```json
{
  "manifest": 2,
  "id": "thumbdesk",
  "name": "ThumbDesk for Lens",
  "version": "1.0.0",
  "author": "Campton",
  "description": "Shows when your controller is driving the desktop.",
  "permissions": ["notifications"],
  "requiresApp": "thumbdesk",
  "contributes": {
    "widgets":  [{ "id": "status", "slot": "dock", "entry": "status.html", "size": "small", "refreshIntervalMs": 6000 }],
    "commands": [{ "id": "controller", "title": "Controller mode", "keywords": ["gamepad"], "entry": "command.html", "mode": "no-view" }],
    "panels":   [{ "id": "side", "title": "ThumbDesk", "entry": "panel.html", "where": "browser" }],
    "tools":    [{ "name": "controller_status", "description": "Whether a controller is connected", "entry": "tool.html" }]
  }
}
```

| Contribution | Where it shows | Runs as | Wave |
|---|---|---|---|
| `widgets` | Top Bar, Dock, Widget Drawer, the dashboard in Lens Browser (same slot, one stored state) | The sandboxed frame that exists today | 1 (v1 form), 2 |
| `commands` | Command and Search | The same frame, hidden; returns a result or opens a small view | 2 |
| `panels` | Lens Browser's side pane | The same frame, larger | 3 |
| `tools` | Offered to Lens Magic and MCP clients | The same frame; every call passes the same permission checks and the approval card | 3 |
| built-in companions | A first-party feature whose code is in Lens (ThumbDesk's Dock badge and controller card), listed as a plugin with a switch | Lens's own code, behind one settings key | 2 |

Rules that do not bend:

1. **One sandbox for everything third-party.** No native code, no injection, no sidecar. Wasm is the only door we would
   open later, and only behind the same bridge.
2. **A permission that is shown is enforced** in the host and again in Rust, as today.
3. **Plugins are data to Lens Magic.** A tool's output never becomes an instruction; a tool that sends, pays, deletes
   or installs stops on the approval card.
4. **Off by default, one switch.** Adding from the store turns a plugin on because the person just asked for it;
   nothing else ever turns one on.
5. **A new version is a new review.** Updates come with Lens (ours) or as a registry change (checked). Nothing
   refreshes itself from the network.
6. **A built-in companion owns no state of its own:** its switch writes the one settings key the feature already has.

### 5.4 The store, laid out

"Extreme efficiency" means the answer is on the row, not behind a click.

- **Rows, not posters, for plugins.** 66 px high, two columns at 1024 px: tile icon (the Lens app tile, §3.7), then three
  short lines (name, what you get, and two facts in plain words: where it shows and what it can reach), then the
  pill. Nothing on a row is cut off at that width.
- **Sections, in a left rail.** Seven, in this order: **Overview · Apps · Plugins · Games · Wallpapers · Themes ·
  Library**, from one list (`src/store/sections.ts`, `STORE_SECTIONS`) that the window and Lens Browser both draw.
  The rail (`src/store/StoreNav.tsx`) is 184 px: icon and label per row, the selected row in the accent fill the old
  selected tab used, the Library row with the update count, arrows to move, Home and End. Below 760 px of window the
  same rows lie in one scrollable line on top. There is no tab strip any more: one way to move.
- **Overview** (`src/apps/Overview.tsx`). A feature (ThumbDesk: "Made by Campton", its name, one line, its Get or Open
  pill, its real thumbnail), Browse tiles into Apps, Plugins, Games, Wallpapers and Themes with their counts,
  "Plugins made by Campton" and a row of four looks, each with See all. At 900 px of page a 300 px right column holds
  **Picks** (five apps and plugins chosen by hand, `src/store/picks.ts`; never "trending", Lens counts nothing) and a
  Lens Arcade card with Play on each game. The "Made by Campton" shelf moved here from the top of Apps.
- **Games.** Lens Arcade's three games in the Arcade's own words (`ARCADE_GAMES`, shared with the Arcade's picker).
  Play opens the Arcade on that game through `open_arcade_cmd`, as Settings › Lens Mobile does. The catalogue has no
  games, so there is no catalogue block.
- **Wallpapers.** Three doors (the Wallpaper picker, Backdrop Lab, Settings › Appearance › Customise), the nine living
  wallpapers by name and line, and twelve Backdrop Lab presets as flat bands of their own colours. Applying a
  wallpaper needs the picker's or the Lab's window and their Undo, so the store opens them and applies nothing.
- **Themes.** The twelve featured looks, each a miniature desktop painted from its own pack (the gallery's
  `PackPreview`) with its one-line character. The gallery's apply-with-Undo (`chooseTheme` + `applyFeaturedLook`)
  needs the window's settings, which this window doesn't hold, so each look says **Open in Settings** and opens
  Settings › Appearance › Choose a theme. No second way to write settings.
- **Before the button.** A plugin that needs nothing adds in one press. One that needs something opens the same
  anchored pop-out the app pills use, listing each thing in plain words, with **Add** as the one main button.
- **After.** The pill becomes a switch (On). The ⋯ menu holds Turn off, Remove and Details. Undo is the same switch.
- **Detail page.** What it adds and where; what it can reach, line by line; the maker and the badge; the version;
  where its files are. A live preview of the real plugin is wave 2 (it needs the frame policy checked on a real PC).
- **Library.** Plugins on this PC sit under the apps: on, off, to fix.
- **Text is full-strength.** Campton's rule: white text, no faded text. Hierarchy comes from size and weight, never
  from grey. This applies to the whole store, including the existing app pages.
- **Type** is Lens's rounded face (`--font-sans`, Arial Rounded first), sentence case, tabular numbers.
- **Colour** only on what is on or selected, through the accent tokens. Third-party app icons keep their colours.
- **Keys:** `/` searches, arrows move, Enter opens, Ctrl+Enter is the pill, Esc goes back.

### 5.5 How Lens Browser uses it

Agreed with the thread "Make Lens Browser load pages fast" on 4 December 2026:

- The browser's hub embeds `<LensApps />` and never builds a second catalogue or card style. It touches only
  `src/browser/**`. Since wave 1.5 its left pane becomes the store's sections:
  - `<LensApps chrome="embedded" section={id} onSection={setId} />`: no rail and no title block; the host owns the
    section. Without `section` the store keeps its own (`initialView`), and `onSection` still reports changes.
  - The host draws its rows from `STORE_SECTIONS` (`id`, `label`, `icon` as a Lucide name, `Icon` as the component),
    or reuses `<StoreNav section onSection badges />`.
  - `useStoreBadges()` returns `{ library }`, the update count published by the mounted `<LensApps>` (one controller,
    no copy of its state). It reads 0 until the store has loaded.
  - `sectionFromView(v)` maps old view names and `view=` values (`discover` → `apps`, `updates` → `library`).
  - `initialApp`, `initialPlugin`, `initialQuery` and every key in §5.4 work in both chromes.
- Its dashboard renders `<PluginSlot slot="widgets">`, the Widget Drawer's slot, so a widget added in the store shows
  on the desktop and in the browser with one switch and one stored state. No separate dashboard slot for now.
- Each catalogue row carries `size` (`small` or `wide`) as a grid hint.
- Deep links: `?surface=apps&view=<section>&app=<id>&plugin=<id>` (any section id; `discover`, `updates` still
  work) and `lens://apps`.

## 6. Waves

| Wave | Scope | Done when | State |
|---|---|---|---|
| **1** | This plan. Store model (`src/store/`), plugin catalogue (`catalog/plugins/`), a bundler so Add works offline, more plugins of our own, the Plugins tab, the shelf, plugin rows, the confirm pop-out, the detail page, plugins in the Library, full-strength text across the store, tests, parity scenes, docs. No Rust changes. | Merged with the full Windows check; parity scenes in light and dark | built, in review |
| **1.5** | Sections: a left rail with Overview, Apps, Plugins, Games, Wallpapers, Themes and Library; the Overview (feature, Browse, Picks, Lens Arcade card); `section`/`onSection`/`chrome` for Lens Browser's left pane; `useStoreBadges`; parity scenes `overview`, `games`, `themes`, `wallpapers`, `embedded` | Merged with wave 1; the browser's pane draws the same sections | built, in review |
| **2** | Manifest v2 in Rust and TypeScript (`contributes.widgets`, `commands`), built-in companions (ThumbDesk as a switch), live preview on the detail page, Settings' plugin card folded into the store, store entries in Command and Search | Run on Campton's PC | planned |
| **3** | Signed registry for checked plugins (commit plus SHA-256, the updater's key), `panels` and `tools`, a developer guide and `lens plugin new`, a pull switch for bad entries | First outside plugin listed | planned |
| **4** | Website "Plugins" section fed by the same catalogue, a share link per plugin, a full QA pass | Live on the site | planned |

Builders: Fable plans, integrates and reviews; Opus agents build each wave's parts from narrow briefs.

## 7. Decisions

| Date | Decision | State |
|---|---|---|
| 2026-12-04 | Apps and plugins stay two things, shown in one store (three tabs in wave 1, seven sections since 1.5) | **Recommended**, awaiting Campton |
| 2026-12-04 | The store's sections are Overview, Apps, Plugins, Games, Wallpapers, Themes and Library, in a left rail, shared with Lens Browser's left pane | Built from Campton's App Store reference |
| 2026-12-04 | Themes and Wallpapers open the places that apply them (Settings, the picker, Backdrop Lab) instead of applying from the store | Decided (one way to write settings, Undo stays where it is) |
| 2026-12-04 | The store keeps the name Lens Apps | **Recommended** |
| 2026-12-04 | ThumbDesk is first-party; ArtCraft and WordCraft are featured apps credited to storytold | **Decided** (Campton: "give cred to storytold") |
| 2026-12-04 | One sandbox for all third-party plugins; no native code | Decided (IDENTITY promises, AGENTS.md) |
| 2026-12-04 | Lens Browser embeds the store and the widgets slot; it builds neither | Agreed with the browser thread |
| 2026-12-04 | The Weather example is a developer sample, not a store listing, until it shows real weather | Decided (honest claims) |
| | Whether third-party plugins may ever reach the network (a per-site allow list) | **Open**, wave 3 |
| | Tips for plugin makers (IDENTITY "How it stays free") | **Open**, after a registry exists |

## 8. Study log

- 2026-12-07: store refresh (showcase, drawn thumbnails, category colour, plugin cards, Submit, requests on the Feedback dashboard) has its own plan: [store-refresh.md](store-refresh.md). §5.4's colour line is widened there (§5.2): colour inside thumbnails and one tint per card.
- 2026-12-04: Thread opened. Found Lens Apps and Lens Plugins already on `main`, built apart. Researched Raycast,
  VS Code, Obsidian, Zed, Kunkun, Spacedrive, PowerToys, Flow Launcher, Windhawk and Apple's labels. Wrote this plan.
- 2026-12-04: Ideas parked for later waves: plugin settings (`preferences`), a "Works with Lens" line on apps that
  bring recipes, plugin packs (a desk set in one press), plugins a pet can use, gesture plugins once camera gestures
  land, a "Try it" sample run on the detail page, per-plugin CPU budget shown in the Library.
- 2026-12-04: Campton sent an App Store screenshot: sections in a left rail, Lens Browser's left pane turning into them.
  Built wave 1.5. Found: the Arcade's game list lived inside its surface (now `ARCADE_GAMES` in `src/arcade/games.ts`,
  shared); the theme gallery applies through `chooseTheme` with the window's settings, which Lens Apps doesn't hold,
  so Themes opens Settings; wallpapers apply only in the picker and Backdrop Lab. Parked: applying a look from the
  store once Settings exposes an apply-with-Undo command other windows can call; a deep link that opens Backdrop Lab on
  one preset; live preview tiles for the living wallpapers (they need a canvas each); Picks that change with the
  season; catalogue games once there are open-source games worth listing.

## 9. Handoff

- Branch: `claude/project-thread-7skr4p`. Plan: this file.
- Regenerate the bundle after touching a plugin or `catalog/plugins/catalog.json`: `node tools/plugins/build-catalog.mjs`.
- Tests: `bun test src/__tests__/store.test.ts src/__tests__/apps.test.ts src/__tests__/appsLibrary.test.ts src/__tests__/pluginHost.test.ts`.
- Screens: `node tools/parity/apps/build.mjs && node tools/parity/apps/shoot.mjs` (the sectioned scenes shoot at
  1180 px wide; the rest at 1024).
- Not yet checked on a real PC: Add from the store (it calls `install_plugin_files_cmd` then `set_plugin_enabled_cmd`).

## 10. Proof

Wave 1, 4 December 2026:

- `bun test src/__tests__`: 2369 pass, 0 fail. New: `store.test.ts` (the model, the catalogue, every bundled
  plugin's limits, no outside addresses, no faded text, only the requests its page lists) and `storeUi.test.ts`.
- `tsc --noEmit`, `lint:voice` and `lint:motion` pass.
- Parity scenes in Obsidian and Alabaster Daylight: `home`, `plugins`, `plugins-confirm`, `plugin-detail`,
  `plugins-search`, `library-plugins`, plus every earlier Lens Apps scene, all rendering with no page errors.
- Each new plugin was run at its own size against a stand-in for the Lens bridge, including refused and timed-out
  requests, with no script errors.
- **Not checked on a real PC:** Add from the store, Fix over a broken folder, the refresh after a change, Arial
  Rounded rendering, and the row layout in WebView2.
- Found along the way: `tools/apps/make_catalog.py` no longer reproduces `catalog/apps/catalog.json` (it writes
  52 apps and drops fields). The storytold credit was added to the JSON by hand; the generator needs its own fix.
Wave 1.5 (sections), 4 December 2026:

- `bun test src/__tests__`: all pass. New: `storeSections.test.ts` (the seven sections and their order, old view
  names, deep links, arrow wrap, the published badge, every Pick id real, Games, Themes and Wallpapers built from
  `ARCADE_GAMES`, `FEATURED_LOOKS`, `LIVING_PAINTERS` and `PRESETS`, weighted buttons of three words or fewer, flat
  styles). `tsc --noEmit`, `lint:voice` and `lint:motion` pass.
- Parity scenes `overview`, `games`, `themes`, `wallpapers` and `embedded` at 1180 px, every earlier scene at
  1024 px, in Obsidian and Alabaster Daylight, all with no page errors. Copies in the project files under
  `plugins-store/after-sections/`.
- **Not checked on a real PC:** Play opening the Arcade, Open in Settings landing on Appearance › Choose a theme,
  the picker and Backdrop Lab opening from the store, the rail's sticky position in WebView2.
- Not in wave 1: raised keys on the store's pills. The raised-key styles are in open PRs (44, 49), not on `main`;
  the store's pills pick them up once those land.

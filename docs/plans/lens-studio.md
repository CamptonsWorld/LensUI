# Lens Studio: the everything editor (study plan)

Status: built (waves S1 to S5, first pass), not yet run on a real PC; owner chose "Build it as designed" 2026-12-09 · Owner thread: "Build an everything editor for desktops" (Lens Desktop project) · Mock-up: https://claude.ai/artifact/2nnkkUpLaC2xtg1tJQZbzT

## The ask

Owner, 2026-12-09:

> lets also build out a mega dock, theme, desktop, window, icons, everything editor with our sleek ui principles and new program creation md docs referenced, people should be able to create fantastic desktops and link their a.i to it to help create, tweak etc with every setting, a simple and advanced mode

## What it's for

Today a look is spread over Settings › Appearance (Customise rows), Settings › Dock & Bar, the Dock's finish picker, Quick settings › Theme, Backdrop Lab and the Wallpaper picker in the Studio window, and the Lens Browser's Appearance tab. Each works; together they make "build me a fantastic desktop" a hunt. Lens Studio puts every part of a desktop's look in one window, on one draft, with one live preview, and lets the person's AI work on that same draft.

It is the M5 "Lens Studio" wave of [MAGIC_WAVES.md](MAGIC_WAVES.md) §4.5, built on the M0 scaffold already in `src/studio/v2/`.

## Name

**Lens Studio.** The Studio window already exists (Backdrop Lab and the Wallpaper picker, `src/studio/StudioSurface.tsx`); it grows into the editor instead of a second window appearing (CAMPTON_PHILOSOPHY §2.8, one way to do each thing). A saved whole look is a **desk** ("My desk", "Night coding"), saved as a `.lenstheme` file with a `desk` part (see Files).

## What exists already (build, don't rebuild)

| Piece | Where | Used for |
|---|---|---|
| Draft with undo/redo (100 steps), never applied until Apply | `src/studio/v2/draft.ts`, `StudioShell.tsx` | Every Studio edit |
| Settings catalogue: every look setting with a name, range, capability and level | `src-tauri/src/control/catalogue.rs` | Advanced list, Lens Magic, outside AIs |
| MCP control: `lens_list_settings`, `lens_get`, `lens_set`, `lens_apply_preset`, `lens_undo`, snapshots, grants, audit | `src-tauri/src/control/` | AI link |
| Theme packs, looks, layouts (theme may offer a layout, never apply it) | `src/themes/packs.ts`, `looks/`, `layouts.ts` (liquid-glass patch) | Looks part |
| `.lenstheme` file with optional parts (theme, dock, browser, backdrop) | `src/themes/lenstheme.ts` | a desk = the same file with a `desk` part |
| Dock styles, finishes, presets, previews | `src/dock/styles.ts`, `finishes.ts`, `presets.ts`, `DockStylePreview.tsx` | Dock & bar part |
| Backdrop Lab, Wallpaper picker | `src/studio/backdrop/`, `src/wallpapers/` | Desktop part |
| Customise rows (frames, icons, shapes, fonts, pointer) | `src/themeux/` | Windows, Icons & pointer, Colour & type parts |
| Simple/Advanced switch | `settingsMode`, `src/settings/simple/` | Studio follows the same switch |
| Site parity build of Dock and Top Bar | `tools/parity/` | The live preview |

## The window

- **Header:** Lens Studio · desk name · draft state; Simple | Advanced (the same `settingsMode`); Undo, Redo; *Compare with now* (hold to see the live desktop); one primary button, **Apply to my desktop**; Lens window buttons.
- **Rail (left), nine parts:** Looks · Desktop · Dock & bar · Windows · Lens Chat · Icons & pointer · Colour & type · Motion & sound · Save & share. Under it, **Your desks** (switch in one click) and *Save as a new desk*.
- **Live preview (centre):** the real Dock, Top Bar and a Lens window drawn by the parity build with the draft's values, on the chosen screen's size and wallpaper. Clicking anything in the preview opens its settings. Theme edits never move anything (DESIGN §2.1).
- **Settings (right):** Simple cards or the Advanced list for the selected part.
- **Lens Magic (bottom right):** the Ask box (below).

## Simple and Advanced (DESIGN §4.3, P8)

- **Simple** shows each part's few big choices as picture cards and chips (Dock: shape, finish, size; Looks: whole looks; Colour: accent swatches). Four tests for Simple hold: a first-timer finishes without help, nothing needs a word they don't know, every card shows what it does, one switch undoes it.
- **Advanced** is the catalogue: every setting for that part, with its plain name, value, range, *Show setting names* (`dock.style`), *Only changed*, *All screens / this screen*, and Reset per row. A search box finds any setting across parts.
- Move, don't remove: every Simple choice is also in Advanced; nothing in Advanced is hidden from search.
- A test fails if a catalogue setting with capability `ChangeLook` has no part in Studio.

## Parts and what each covers

| Part | Simple | Advanced adds |
|---|---|---|
| Looks | Whole looks (theme packs + community + saved desks); offered layout as a button with Undo | Per-surface overrides, schedule (light/dark through the day) |
| Desktop | Wallpaper (Windows, pictures, Backdrop Lab), widgets on/off, desktop row | Backdrop code, per-screen wallpaper, widget placement, icon room |
| Dock & bar | Shape, finish, size, edge | Magnify, auto-hide, margins, separators, running mark, Top Bar modules, per screen |
| Windows | Button style and side, corners | Frames, borders, other apps' windows (off until allowed), caption rules |
| Lens Chat | Chat theme (25 looks or follow the desktop), my bubble colour, bubbles, density, text size, backdrop (`MAKER_SIMPLE`) | Font, tails, avatars, times, group colours, backdrop dim, sounds, custom colours (`MAKER_MORE`); per-chat looks |
| Icons & pointer | App tile look, folder colour, pointer style | Tile shape, Lens app icon set, pointer size, trail, effects |
| Colour & type | Accent, accent strength, light/dark | Glass opacity, blur, roundness, font, interface scale, contrast, custom CSS (asks first) |
| Motion & sound | Animation (follow Windows / less / full), sounds on/off | Dock feel, choreography speeds |
| Save & share | Save desk, send as file, gallery | Pick which parts a file carries, licence field |

Pets stay out until the owner says they are tested.

### Lens Chat looks (owner, 2026-12-09)

The owner asked for every Lens instant messaging theme customisation to live in Studio too. The chat theme model belongs to the forum/chat work (`src/chat/themes/chatThemes.ts`, docs/CHAT_THEMES.md): a chat look is the optional `chat` part of `.lenstheme`, written with `chatPart(look)` and read with `chatFromPart(raw, cur)`. Studio's Lens Chat part edits that same `ChatLook` (stored in `lens.chat.looks.v1`); Simple shows `MAKER_SIMPLE`, Advanced adds `MAKER_MORE`, and the value lists (`BUBBLES`, `DENSITIES`, `FONTS`, `BACKDROPS`, `AVATARS`, `TIMES`, `SOUNDS`, `TEXT_SIZE`) feed catalogue entries `chat.*` under `ChangeLook`, so Lens Magic and outside AIs can change them too. Lens Chat's own theme maker stays and opens the same look; new chat options added there show up in Studio through those lists.

## Lens Magic in Studio

- Uses the engine chosen in Settings › AI; works with no AI through recipes ("warmer", "more contrast", "match my wallpaper" are rules) and climbs tiers only when needed (CAMPTON_PHILOSOPHY tiers, with a badge for the tier that answered).
- Answers with a short **change list** (setting → value, in plain words) and *Show me*: the list goes onto the draft as one undo step, each line undoable on its own. It can look at the preview (a still of the preview, not the screen) to check contrast and balance.
- Never presses Apply.

## Your own AI (outside apps)

New MCP tools beside the existing ones, all gated by the existing grants (`ChangeLook`), logged in the audit log:

- `lens_studio_open` — open Studio on a part.
- `lens_studio_draft` — read the draft (values + what changed).
- `lens_studio_propose` — put a change list on the draft; Studio shows a card "Claude Code wants to change your draft" with *Show on preview* / *Not now* / *Always allow look changes from this app*.
- Not built yet: `lens_studio_snapshot` (a PNG of the preview) and `lens_desk_save` / `lens_desk_list`. The three above cover open, read and suggest; saving a desk stays the person's.

As built: `lens_studio_propose` takes look settings only (catalogue `ChangeLook`, low risk, allowed values; never `theme.customCss`) plus `chat.<key>` keys that Studio checks with Lens Chat's own rules (`chatFromPart`). Studio filters an AI's changes again (`fromAI` in `src/studio/editor/model.ts`), so Lens Magic and outside AIs can't set a careful setting even by accident. Studio reports its draft to Lens Core a moment after each edit (`studio_report_draft`); an ask made while the window is still being built waits in Lens Core (`studio_take_pending`). Code: `src-tauri/src/commands/studio.rs`, tools in `src-tauri/src/control/tools.rs`.

Outside AIs work on the draft, not the live desktop. `lens_set` keeps working as today for people who already use it. Lens never runs programs or touches files for an AI (`win_mcp.rs` rule).

## Files

A desk is a `.lenstheme` v1 file (in `%APPDATA%\LensUI\themes\`, through the existing theme file commands) with a `desk` part, `{ v: 1, values: { "<setting path>": value, "chat.<key>": value } }`, plus the optional `chat` part Lens Chat reads. One format, not a second file type: every look setting is a path in the Lens Control catalogue, so a desk carries all of them without new parts per area. Data only, never executables; every value is checked by the catalogue's schema (or Lens Chat's own rules) on open and anything else is left out; opening shows it as a draft first. Plain `.lenstheme` files keep opening. Code: `src/studio/editor/desks.ts`.

## Waves

1. **S1 Shell and Simple:** Studio window with rail, header, live preview (Dock, bar, window), draft + Apply through the one settings writer, Simple cards for Looks, Dock & bar, Colour & type. Settings' Appearance rows get *Open in Studio*.
2. **S2 Advanced:** catalogue-driven list, search, setting names, per screen, the coverage test.
3. **S3 Lens Magic:** change lists, recipes with no AI, preview still for checking.
4. **S4 Outside AI:** the six MCP tools, the proposal card, grants and audit.
5. **S5 The rest:** Desktop, Windows, Icons & pointer, Motion & sound parts; desks; a gallery later.

## Checks

- Unit: `src/__tests__/lensStudio.test.ts` (catalogue coverage, draft checks, a look never moves the Dock, recipes pass the checks, AI answers, desks, Lens Chat options); `studio_tools_suggest_and_never_apply` in `src-tauri/src/control/tests.rs`.
- Rig: `node tools/parity/studio/build.mjs && node tools/parity/studio/shoot.mjs` shoots every part (Simple, some Advanced, a light theme) at 1280×820 and fails on page errors. `STUDIO_SCENES=part:mode:preset,…` picks scenes.
- Rust: `cargo test --lib control::` for the new tools (on CAMPTOP).
- Voice: lens-voice agent + `bun run lint:voice`.
- Real PC: Apply on two screens, DPI 125/150 %, undo after Apply, an outside AI proposal from Claude Code.

## Open questions

- Should Settings › Appearance shrink to quick picks + *Open in Studio*, or keep its rows too? (Plan: keep rows, add the button; revisit after S2.)
- Gallery hosting: local files only until a Lens server exists (see the forum thread's server decision).

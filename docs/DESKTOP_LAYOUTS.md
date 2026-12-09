# Desktop layouts

A **layout** is where things sit: the Dock, the Top Bar, the clock and tray, and the window buttons.
A **theme** is what things look like: colours, materials, type. They are two separate choices.

- Picking a theme never moves anything.
- A layout never changes a colour, a font, a finish, your pinned apps or your wallpaper.
- A look can offer its layout as one button on the Current theme card ("Classic Windows layout"),
  with Undo. It is never applied for you.

Settings › Dock & Bar opens with **Desktop layout**: six miniatures drawn from each layout's own
values. One click applies it; Undo sits under the row. If you have arranged things by hand since,
none is marked and the card says so.

## The six

| Layout | Top Bar | Dock | Clock and tray | Open apps | Window buttons |
|---|---|---|---|---|---|
| **Lens** | On | Floating, centred | Top Bar when it is on (auto) | Line under the icon | Right: minimise, maximise, close |
| **Mac-style** | On | Floating, centred, grows a little under the pointer | Top Bar | Dot | Left: close, minimise, maximise |
| **Windows-style** | Off | Taskbar, apps centred, Launcher first | Right end of the taskbar | Line | Right |
| **Classic Windows** | Off | Taskbar, Launcher at the far left, apps with their names | Right end of the taskbar | Line | Right |
| **Linux-style** | On | Floating, steps aside for windows and comes back at the bottom edge | Top Bar | Dot | Right |
| **Linux panel** | Off | One full-width panel, apps from the left | Right end of the panel | Line | Right |

Each evokes a desk people know with Lens's own parts. No other system's logos, icons, wallpapers or
fonts are used, and the names say "-style" because that is what they are.

## What a layout sets

Exactly these settings (`LAYOUT_KEYS` in `src/themes/layouts.ts`), and the Dock style's own icon
size when the style changes, as picking that style does:

`topBar.enabled`, `dock.style`, `dock.position`, `dock.alignment`, `dock.systemArea`,
`dock.magnification`, `dock.indicator`, `dock.showLabels`, `dock.autoHide`,
`windowControls.position`, `windowControls.order`.

"Which layout is on" is a plain comparison of those values (`activeLayout`), so nothing extra is
saved and an older Lens reads the same settings.

## Looks and their layouts

| Look or theme | Offers |
|---|---|
| Bevel 95, Meadow Blue, Sky Glass | Classic Windows |
| Silk Bloom, Windows Mesh | Windows-style |
| Gel Candy, Dune Studio, Sequoia Frost | Mac-style |
| Neon Tiles, Frost Glass, Quiet Hills | Linux-style |
| Ember Terminal | Linux panel |

## Window buttons that match

Window buttons have a look (the theme's) and a side and order (the layout's).

- The Windows looks and Bevel 95 use **Windows-style** buttons (`windowControls.style: "caption"`):
  square minimise, maximise and close with line glyphs and a red close. Bevel 95 draws them as small
  grey raised boxes, Meadow Blue as blue gel squares with a red close, Sky Glass as one glass strip
  with a wide red pane, Silk Bloom flat.
- Over other apps, Windows already draws those buttons, so with this style Lens paints nothing over
  them (`caption_paint::keeps_native_buttons`). Lens's own windows draw them in the page.
- Mac-style puts traffic lights on the left, close first. The left is used only where a title bar is
  free there; apps with tabs or tools in the title bar keep their buttons on the right
  (docs/WINDOW_STYLING.md, "which side").
- Lens Browser places its window buttons by its own frame setting.

## What the audit found (2026-12-08)

Before this, every Windows and retro look showed a Mac-style Top Bar above a centred taskbar and
traffic-light window buttons, because a theme rightly never moves the Dock or the bar and there was
no layout to offer. Bevel 95 with Classic Windows now reads as what it is: no top bar, a grey raised
taskbar from the left with app names, the clock in the corner, grey caption boxes. One real bug
surfaced: app names on gel taskbar tiles (Meadow Blue, Gel Candy) were white on white; they take the
tile's ink now.

## Where it lives

| File | What it holds |
|---|---|
| `src/themes/layouts.ts` | `DESKTOP_LAYOUTS`, `applyLayout`, `activeLayout`, `LAYOUT_KEYS` |
| `src/themeux/LayoutPicker.tsx` | The card and the miniatures (`LayoutMini`) |
| `src/themeux/ThemeTab.tsx` `LookFinishRow` | The look's layout offer, with Undo |
| `src/themes/packs.ts` `layout` | Which layout a pack offers |
| `src/components/TrafficLights.tsx`, `src/styles/global.css` | Windows-style caption buttons and each look's version |
| `src-tauri/src/caption_paint.rs`, `win_caption_engine.rs` | Lens leaves Windows' own buttons alone with that style |

## Tests and pictures

- `src/__tests__/desktopLayouts.test.ts`: each layout sets only its keys and is recognised; no two
  are the same; applying any theme leaves the layout as it was; packs only name real layouts; the
  Windows looks use Windows-style buttons.
- `node tools/parity/layouts/shoot.mjs` draws each look on its layout as a whole desk.
- Needs a real PC before release: `cargo check` and `cargo test caption_paint` (the Rust change is
  two lines and a unit test), Mac-style's left buttons on a few real apps, and Linux-style's Dock
  stepping aside.

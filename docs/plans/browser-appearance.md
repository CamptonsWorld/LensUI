# Lens Browser Appearance: every control changes what it names

Campton's ask of 2026-12-09: the Appearance tab "doesn't change the right colors and its confusing".
Two jobs, in that order: make every control truthfully change what it names, then make the tab
read simply (DESIGN P8, Simple first, depth on demand).

Status: built on `claude/integration-max` (tip bdc2716). Keep this file current.

## 1. What was wrong (audit)

Each control was turned alone, with a loud colour, under a dark and a light Lens theme, and the
frame was screenshotted (`?appearance=<JSON>` on the parity harness).

| Control | What it said | What it did |
|---|---|---|
| Light / Dark | The browser's scheme | Changed the words only. The frame stayed as Lens had it: Light under a dark Lens theme was dark words on a dark frame, Dark under a light one was light words on a light frame. |
| Themes | A tinted browser, per the picture | Changed the accent and the new tab's backdrop. Paper and Daylight (light themes) had the Light problem above. |
| Accent (the big colour field) | The browser's colour | Nothing on the frame. Only switches and picked rows inside Settings. |
| Frame | The sidebar and top bar | Painted them, but the words did not follow: a pale frame kept white words. |
| Pages | Pages | Painted the new tab and the wells of segmented controls. |
| Text | Text | Set one of five text weights. Tab titles and the address stayed. |
| Quiet text | Quiet text | The same, for one weight. |
| Cards and menus, Lines | As named | Worked. |

Why: `--lb-plate` (the frame), `--lens-ink` and `--lens-shade-k` were not part of the browser's
scheme tokens, light-only rules keyed on the window's `data-scheme`, and the look colours each set
one variable with nothing derived from it.

The tab itself was one long card: an unlabelled colour field and scheme switch, new tab options
mixed with tab options, and a Tab position control that repeated the tab mode picker.

## 2. What was built

### One palette (`src/browser/palette.ts`)

`browserPalette(appearance, lensSurfaces)` returns the CSS variables for the browser's root, in
this order:

1. Lens's theme (nothing set: the browser paints nothing of its own).
2. The browser's own Light or Dark: a full set, frame and ink included.
3. The theme's `frame` colour (`StockTheme.frame`, `themes.ts`), while the theme's scheme holds.
4. Your colours. **Frame** seeds everything else through `paletteFrom` (pages, cards, hover, four
   weights of text, lines), light or dark by `toneOf`. **Pages** and **Cards** replace their own
   surface. **Text** sets every weight and the ink. **Quiet text** and **Lines** replace their own.

Text that would not read (4.5:1) on the frame, the cards or your page colour is left out, as before.
The palette's `tone` is written as `data-lb-scheme` and `lb-scheme-<tone>` on the root, and
light-only rules follow it. The accent's tokens (`accentLook.ts`) are computed on the palette's
frame and cards, so an accent always reads on what it sits on. `look.ts` keeps validation and
classes; `lookVars` is gone.

### The accent shows on the frame

With an accent of your own (class `lb-own-accent`), the tab you're on and the loading bar wear it
(`frameLook.css`). Following Lens keeps the matte key, as DESIGN.md has it.

### The tab

Three cards, each with one line saying what it changes:

* **Theme**: Follow Lens / Light / Dark, the gallery (each picture is a tiny browser drawn from the
  theme's real frame, page and accent), and a way to Lens themes.
* **Accent**: Follow Lens, eight colours, Your own (opens the colour field).
* **Layout**: the presets.

Under **More options** (`settings/simple/MoreOptions`, remembered in `lb.look.more`): Your colours
(each row says what it paints, from `COLOR_LINES`), Texture and type, Tabs, Sidebar and window,
New tab page, Your looks, and Reset Appearance with a confirm. The repeated Tab position control
is gone; the tab mode picker does it.

No setting was removed or renamed in storage. No Rust or IPC change.

## 3. How it is checked

* `src/__tests__/browserPalette.test.ts`: the order above, readable words (4.5:1) for both schemes,
  every stock theme and a spread of frame colours, Text and Lines rules, the tab's order.
* `node tools/parity/browser/appearance.mjs` (after `build.mjs`): turns 11 choices in the real
  frame under a dark and a light Lens theme, reads the painted colours back, and fails when the
  frame is the wrong tone, a named colour did not land, or words fall under 4.5:1. Shots go to
  `tools/parity/browser/shots/appearance/`.
* Harness: `?appearance=<JSON>` lays fields over a scene's Appearance; `?more=0|1` folds or opens
  More options (open by default everywhere but the `settings` scene).
* Not yet checked on a real PC: the look with see-through frames over a live wallpaper, and the
  site pages' own colours beside a tinted frame.

## 4. Left for later

* Lens and Obsidian have no frame of their own: they wear the neutral Light or Dark set.
* The setup's theme step shares the gallery and the colour rows, and shows them without the cards.
* Tab colours by site were not re-checked against tinted and pale frames.
* A theme's frame could also tint the pages of sites that follow the browser's scheme.

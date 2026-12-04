# Desktop row: study plan

Status: building wave 1   ·   Owner thread: "Build the desktop folder shelf" (Lens Desktop project)

## The ask

Campton, 2026-12-04:

> During setup and as a suggested default, have a new folder and icon organizational array. Out of the way of the top bar and the bottom bar, a sleek list of folders, apps, images, documents, and others on the desktop that sort of collapse into the top left, but still under the top dock, and then across from left to right in, sleek, but not too sleek, and with enough room and in our stylistic array and the Windows icons, and then flyouts featuring the folders, apps, icons, documents, whatever is relevant to that area in our smooth animation way, with the ability to still pin things to the desktop if the user doesn't want those things organized. But again, during the setup process, this is completely optional and is also an option featured in our desktop sorting thing, combiner, magic button. And it is a new feature of Lens.

## What it's for

A desktop that has filled up with downloads, screenshots and shortcuts becomes a wall of icons the wallpaper hides behind. The desktop row folds all of it into one calm row at the top left, under the Top Bar and away from the Dock: Folders, Apps, Images, Documents, Other. Each one opens a flyout with the real Windows icons. The few things someone wants at hand stay loose on the desktop, pinned. Nothing on disk changes, so it is safe to try and one switch to undo.

## Name

"Desktop row". Not "shelf": Lens already has the Shelf (the standing clipboard) and the Edge Shelf, and a third shelf would confuse people and agents. Not "Stacks" (macOS's name for its own feature). "Desktop row" says what it is and where it lives. **Open:** Campton may prefer another name; it's one string in a few places.

## Research

- **macOS Stacks** (Finder › Use Stacks): groups desktop files by kind into piles that fan open. Learned: grouping by kind is the version people understand without setup; a pile needs a visible count and a preview of what's in it.
- **Stardock Fences** (paid, Windows): boxed regions on the desktop that hold icons, with "roll up" and rules. Learned: rules by type cover most people; boxes all over the desktop get busy, which is the opposite of what Campton asked for. Lens already has a fences-like view in the Desktop drawer's Groups.
- **Windows itself**: the desktop is Explorer's `SHELLDLL_DefView` list. It can be hidden and shown for the session without touching files or the registry (Lens already does this for the Desktop tab's "Tuck away"). There is no supported way to hide single icons without changing the files (the Hidden attribute shows in Explorer too), so pinned items are drawn by Lens instead.
- **Inside Lens**: the Desktop tab and drawer (`src/surfaces/desktop/`), Organise (moves with preview and a journal), "Keep icons clear of the Dock" (`icon_room`), and the desktop widgets host (`commands/desktop_widgets.rs`): one see-through window just above the wallpaper and below every app, click-through except over what the page reports, hidden for fullscreen apps and protected games. The row joins that host instead of adding a window (CAMPTON_PHILOSOPHY §2.8, one way to do each thing).

## Gaps filled

- **Safety.** No file is moved, renamed or deleted, ever, by the row. Windows' own icons are hidden with the existing session-only switch: Lens shows them again on exit, after a crash (the guardian), from the tray item, from the Desktop drawer's "Show icons", and from Remove all Lens changes (new registry row `desktop-row`). Off by default; setup suggests it on a first run, where the person sees the switch and the live preview before Finish. Skip setup and nothing changes.
- **Pinned items.** Right-click › Pin to desktop. Lens draws them as loose tiles under the row (double-click opens, like Windows). Right-click › Put back in the row. Pins are paths in `func.desktopRowPins`; a pin whose file has gone is simply not drawn.
- **Where it sits.** Below the Top Bar (or at the top when the bar is off or always hidden), clear of a Dock on the left or top edge. Widgets move down under the row's band and right of the pinned column when both are on.
- **Kinds.** Folders; Apps (shortcuts, `.url`, and `.exe` files that aren't installers); Images; Documents (documents and code); Other (media, archives, installers, anything else). An empty kind isn't shown.
- **Closing.** The host window is click-through away from the row, so it can't see a click on the desktop. The host now tells the page when the pointer leaves (`lens://deskwidgets-pointer`), and the flyout closes 0.7 s later. Opening an item, choosing the same key again, or a fullscreen app also closes it.
- **Fresh list.** The desktop list is read when the row appears, every 5 s while it can be seen, and whenever a flyout opens. It pauses while the host is hidden.
- **Reduced motion.** The plate, tiles and menus don't animate; the flyout still appears and leaves (collapsed to 1 ms by the motion tokens).
- **How it's found.** Setup › Make your desktop › Desktop icons; the Desktop drawer's switch; Organise › Simple (the way to tidy without moving anything); `lens_set func.desktopRow` for agents.
- **AI tiers.** Wave 1 is No AI (rules by kind). Lens Magic suggestions come later (wave 3).

## Design

- One matte plate (solid base, hairline, faint top highlight), raised keys inside it: a lighter luminance step, a lit top edge, a darker foot, press weight medium. White text in the rounded face, tabular counts in a small pill.
- Each key shows a fan of its first three real Windows icons (thumbnails for pictures), so you can tell what's in it before opening.
- The flyout drops 8 px from its key on `--lens-ease-open` over `--lens-dur-open`, grows from 0.96, and closes softly (`--lens-ease-close`). It is as wide as its items need, up to five across, with 40 px icons and two-line names. Tiles rise in on `--lens-dur-pop`.
- Pinned tiles look like Windows' desktop icons: 44 px icon, white label with a dark text shadow so it reads on any wallpaper, a soft wash on hover.
- Screenshots: `node tools/robust/build.mjs && node tools/parity/deskrow/shoot.mjs` (dark and light, a flyout, the item menu, pins). Setup: `node tools/parity/build.mjs && node tools/parity/setup/studio.mjs` (step "icons").

## Waves

**Wave 1 (this PR).** The setting and its Remove all row; the desktop host runs for widgets or the row, with separate hit lists; the row, flyouts, menu and pinned tiles; setup step (suggested on a first setup); the Desktop drawer switch and Organise › Simple; LENS_FOR_AGENTS; unit tests (kinds, pins, placement, setup, the no-file-moves guard) and a Rust test for the host rule; screenshots. Done when merged with the full Windows check green.

**Wave 2: feel.**
- Drag an item out of a flyout onto the desktop to pin it, and drag a pinned tile back onto a key to put it back; drag pins anywhere, positions remembered per display.
- Open-on-hover after the first click (like a menu bar), arrow keys between keys.
- The flyouts wear the Dock's finish and rim (`FINISH_SURFACES`, DESIGN §3.9) and pass the finishes contrast audit.
- A trailing key that opens the Desktop drawer (search, Organise, groups).
- A real Windows end-to-end scenario: turn on, icons hidden, flyout opens over the desktop, turn off, icons back.

**Wave 3: smarter.**
- Custom keys from the drawer's groups (a "Uni" key, a "Client work" key), and the order of keys.
- Folder peek: a folder in the Folders flyout opens its contents in place.
- A watcher event instead of the 5 s poll.
- Lens Magic: "What should stay on my desktop?" suggests pins from names (the person's AI, names only, nothing sent without the switch), shown as a preview to approve.
- Every display gets its own row when the Dock is on every display.

## Decisions

- 2026-12-04: name "Desktop row" (see Name). **Open** for Campton.
- 2026-12-04: lives in the desktop widgets host window, not a new window.
- 2026-12-04: off by default in config; setup suggests it on a first setup (Campton's "suggested default"), shown with a live preview and listed on the Done page before Finish.
- 2026-12-04: pinned items are drawn by Lens; Windows' icons stay hidden as a whole while the row is on. No file attributes are touched.
- 2026-12-04: `.exe` files named like installers go in Other, not Apps.

## Proof

- `bun test src/__tests__/deskRow.test.ts` (kinds, pins, placement, setup Finish, and a guard that the row's code calls nothing that moves files).
- `cargo test --lib` for `desktop_widgets` (host runs for widgets or the row), control (catalogue in sync) and changes.
- `node tools/changes/check.mjs` passes.
- Screenshots from the harness on sample data (above).
- **Not yet checked on a real PC**: icons hiding and coming back with the row, pointer pass-through around the row, and the flyout closing when the pointer leaves. These need the full Windows check and a look on Campton's PC.

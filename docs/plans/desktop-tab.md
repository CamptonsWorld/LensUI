# Desktop tab: move it anywhere, and a drawer that comes out of it

Status: built, not yet checked on a real PC   ·   Owner thread: "Make the Desktop button movable" (Lens Desktop project)

## The ask

ORION, 2026-12-08, with a crop of the Desktop tab showing an old Windows frame behind its corner:

> window glitch, give it more functionality like grabbing moving, etc make sure that works, it snaps to screen or can float etc and the animation out of it makes more intuitive sense

## What was there

The tab (`src/surfaces/DesktopFolderSurface.tsx`, `src-tauri/src/app/desktop_folder.rs`) could already be dragged on the screen Lens is on: it stuck to the left or right side from 140 px away, to the top or bottom from 24 px, floated anywhere else, and remembered its place as fractions of the screen. The tray's "Show desktop icons and the Desktop tab" put it back. The drawer slid in from the side and the items flew out of the tab, but the drawer itself appeared at full size, so it wasn't plain where it came from.

## The frame glitch

The crop shows Windows' classic frame (pale border, ghost caption buttons) round the tab's window. That is the glitch the frame guard fixes for every Lens window (`src-tauri/src/app/frame_guard.rs`, PR 144, docs/plans/window-frame-guard.md): the tab window is frameless, not resizable and has no shadow, so the guard treats it as a desktop surface and never lets it get caption bits or a border back, through every drag, resize into the drawer and change of screen. A test pins that (`the_desktop_tab_is_a_surface_with_no_frame`). Nothing else is needed on this window.

## Behaviour

- **Drag anywhere on the tab.** A press that moves 5 px is a drag; a shorter one is a click. While it's carried it floats above app windows; when dropped it goes back to the desktop layer (under every app, just above the wallpaper).
- **Any screen.** The tab follows the cursor onto any screen, at that screen's size (scaling is handled by `place_window`'s step across). The screen is remembered by its top-left; Lens's own screen is saved as "no screen", so the tab follows Lens if Lens moves. If the saved screen is unplugged, the tab shows on Lens's screen at the same spot, and goes back when the screen does.
- **Sticks or floats.** Left and right sides pull from 140 px, top and bottom from 24 px (unchanged). Mid-drag the tab lights the side it will stick to, so there's no surprise on release. Hold **Shift** when dropping to leave it exactly where it is.
- **Keys.** With the tab focused: Left and Right stick it to that side or pull it off its side, Up and Down step it a tenth of the screen, Home puts it back.
- **Way back.** "Put the tab back" in the drawer's footer, shown only once it was moved; the tray item as before.
- **Opening.** The drawer unfolds out of the tab: it starts as the tab's own shape in the tab's place and opens out to full size while the items fly out of the tab. Closing is the same in reverse: items fly back in, the drawer folds back into the tab, then the window shrinks round it. The tab's arrow points the way the drawer opens (towards the middle of the screen) and leans that way on hover. It is sky blue while the desktop icons are out, grey when they're tucked away (the colour carried that meaning before; the direction did too, which made it point the wrong way half the time).
- **Reduced motion.** No unfold or fold, no arrow lean; the tab goes straight to its place after a drop or a key instead of gliding.

## Proof

- `cargo test --lib desktop_folder` (snap preview matches the drop, screens, scaled grab, keys, old saved file still reads) and `cargo test --lib frame_guard`.
- `node tools/robust/build.mjs && node tools/robust/desktop-tab.mjs`: open/close cycles, drags with the lit side, keys, the unfold starting as the tab, Put the tab back, with and without reduced motion.
- **Not yet checked on a real PC:** carrying it across two screens with different scaling, the desktop layer after a drop, and the frame staying gone with PR 144 in the build.

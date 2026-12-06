# Browser layouts: assessment, polish and next wave (2026-12-06)

A review pass over PR 85 after the scaffold landed. Plan: [browser-layouts.md](browser-layouts.md).

## Fixed in this pass

- **Lens Music grid.** The library and queue grips took a grid cell, so the panes were pushed into
  the wrong columns. The grips are now absolutely placed in the panes' cells, centred in the gap.
- **Queue width with no library.** The usual width is 320 px there and 300 px otherwise; the grip now
  follows the right one, so the first drag no longer jumps. `usePaneWidth` keeps the usual width
  until you drag, so a pane whose usual width changes with the view stays right.
- **Grips.** They sit just inside the pane's edge, so the native page can't cover half of one; live
  redraws happen once a frame; a drag that loses the pointer (Alt+Tab) keeps where it got to.
- **Flat buttons** keep focus rings and picked states.
- **Saving a look under a theme's name** adds the browser part to that theme instead of replacing it.
- **Colours.** Text or quiet text too close to the page colour (under 3:1) is left out, so the
  browser can't become unreadable. The Lines style now wins over a Lines colour (none hides it,
  bold colours the strong line).
- **Applying a theme** says so when its Lens Browser look didn't go on.
- **Note** saves on every keystroke (nothing lost when you leave the page) and follows other windows.
- **+ menu** fits a narrow pane, Up and Down move through it, Escape returns to the + button.
- **Address in the pane:** suggestions open toward the window when the pane is on the right; the
  window button side choice is hidden for a right-hand pane (they stay at the corner).

## Still open (small)

- With the address in the pane, the pane's top row leaves little room to drag the window (worst
  with two or more spaces). Option: a spare drag strip above the row.
- The framed page shows the page colour as a thin ring around dark sites at large corner radii.
  Option: cap the radius near 14 px or tint the ring.
- Colour pickers and sliders save on every move; they could draw live and save on release.
- Clock: take 12/24-hour from the locale. Clock and Note are on by default for existing profiles
  too; Campton's call whether they stay on.
- After using a look, the old stock theme still shows as chosen.
- Applying a shared theme also sets the Dock and the browser layout; see wave idea 1.

## Next wave, by value

1. **Choose the parts** when saving or applying a theme (Desktop, Dock, Browser layout, Browser
   colours, Wallpaper), with a preview and Undo.
2. **Contrast-checked colours:** derive the secondary, hover and strong-line colours from the six
   picks, warn below AA, and a keyboard "reset look".
3. **Arrange the toolbar and pane by dragging** (move or remove any button) instead of switches.
4. **Themes store:** signed `.lenstheme` with author, version and thumbnail; one-click install;
   drop a file on the window to import.
5. **Looks per space** that swap with the space.
6. **New tab grid:** resizable widgets, more of them (weather, tasks, shortcuts), image or video
   backdrops, a note per space.
7. **One pane-sizing hook** for every Lens pane, with snap points and drag-past-minimum to collapse.
8. **Day and night looks**, and "make a look from my wallpaper".

## Round 2 (Campton's comments on the new tab screenshot, 2026-12-05)

Built: Clock, Note and widgets below the shortcuts; Now playing from any space (never a locked
one) and clickable; setup's soft light across the whole new tab; your picture at the top of the
pane with a You menu that holds the foot's keys (foot off by default; `layout.badge` picks picture
or Lens mark; `src/browser/you.ts` is where Lens ID plugs in); hold or right-click + for "Start
something new" (`NewLauncher.tsx`). A Fable review followed; its fixes are in.

Next: hold on the pane's other + buttons (icon rail, New menu), a launcher shortcut, hide Reopen
and Paste when there's nothing to use, the picture at the top of the icon rail, and the error
page's coloured glow to match the new tab.

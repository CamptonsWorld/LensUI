# Handoff: Lens Browser layouts, looks and shareable themes

Thread "Add every browser layout as an option" (2026-12-06). Branch `claude/project-thread-r9sykt`
on CamptonsWorld/LensUI, stacked on PR 81 (`claude/browser-notes3-1796513260`). Plan:
`docs/plans/browser-layouts.md`.

## Done (pushed)
- 6 layout presets + every part as a switch (`src/browser/layout.ts`, `LayoutPanel.tsx`, `layout.css`).
  Sidebar preset = Campton's screenshot: address/keys/window buttons in the pane, framed page, + menu.
- New tab: Clock + Note widgets, sections show/hide/reorder, width, place, tiles, mark size (`newTabPrefs.ts`, `NewTabWidgets.tsx`, `Pages.tsx`).
- Colours (6 surfaces), flat/raised keys, line weight, 3 moving backdrops (`look.ts`, `themes.ts`).
- `.lenstheme` gains optional `dock` and `browser` parts (`src/themes/lenstheme.ts`, `src/browser/lookFile.ts`); Your looks in Make it yours (`BrowserLooks.tsx`); Lens themes' Saved themes carries and applies the browser look.
- Drag-to-size panes (`src/ui/PaneGrip.tsx`): browser pane, browser Settings list, Lens Music library + queue.
- Rust: `LayoutPrefs`, `NewTabPrefs`, `LookPrefs` in `src-tauri/src/browser/model.rs`, cleaned in repair_settings; 12 backdrops.

## Not verified
- Rust compiled only in CI (no gdk here). Real PC: framed page rectangle, pane address dropdown, grips over a live page, moving backdrops' cost.

## Next
- Fable assessment, polish and suggestions wave (Campton asked for it at the end of the scaffold).
- Store listing for people's own themes (store thread).
- Rebase onto main once PR 81 merges.

Screens: /mnt/project-files/browser-layouts/*.png

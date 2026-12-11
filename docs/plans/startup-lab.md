# Startup Lab: try the Lens start without touching your Lens

Status: built 2026-12-10 next to the clean start-up work (docs/plans/clean-startup.md).

## The ask (Campton, 2026-12-10)

> testing an isolated startup process to check flow, outside of anything running right now in a
> hotfixable window

## What it is

`tools/startup-lab/Startup-Lab.bat` opens a window with a pretend 1920 × 1080 Windows screen and
plays one Lens start on it with the **real Lens pages** (`src/`): the "Start Lens?" card, the
loading bar (`public/boot.html`), the full-screen first-run setup, then the Dock, Top Bar, desktop
tab and wallpaper. The backend is the parity harness mock (`tools/parity/mock`), so nothing runs
for real: no hooks, keys, tray icon, services or desktop changes.

- **Hot fix:** it is a Vite dev server. Save a file in `src/` and the page on the pretend screen
  updates in place. Replay plays the start again.
- **Every case:** pick who starts Lens (new person, returning, right after Restart to update), how
  (at sign-in or from the shortcut), Start with Windows, Ask before starting, a slow PC and a light
  or dark look. **Check every case** plays all 25 by itself, pressing the buttons, and lists any
  rule that broke.
- **One backend per run:** each Lens page on the pretend screen is its own window, as in real Lens,
  and they share one pretend backend for the run (`&lab=<run>`, the Startup Lab block at the end of
  `tools/parity/mock/core.ts`): the saved config, the Lens wallpaper, Lens Browser's and Lens Music's
  settings. So what setup's Finish writes is what the sample desktop wears, and **Check every case**
  also runs a new person through setup with non-default picks and checks the Dock and Top Bar after
  Finish. The panel names the commit it is playing; starting the Lab closes Lab windows left from an
  earlier start.
- **What Lens has done:** a light per thing Lens starts (hooks, keys, tray, services, wallpaper,
  desktop row, Dock and Top Bar) with the time it came on. A light that comes on before the answer
  to "Start Lens?" turns red.
- **Isolated:** its own port (1431, not Lens's 1420/1421), its own Edge profile
  (`%LOCALAPPDATA%\LensStartupLab`), no lens-ui.exe, no `%APPDATA%\LensUI`. Safe next to an
  installed Lens or Lens Live.

## The rules it checks (flow.mjs `judge`)

1. A sign-in start with Start with Windows off shows and starts nothing.
2. With "Start Lens?" up, nothing else of Lens runs or shows. Not now leaves nothing behind.
3. A first run shows the setup full screen first and takes over only after Finish or Skip.
4. The take-over is one moment: Dock, Top Bar, wallpaper and desktop row together, none blank.
5. No page errors.

## What it can't check

The order of what starts is **copied from the Rust** into `tools/startup-lab/flow.mjs` (each line
names the Rust function). The Lab plays that copy; it can't catch a Rust bug. When the Rust start
order changes, change `flow.mjs` with it. The check on the real exe is a run in Windows Sandbox
(`tools/fresh`, `Lens-Fresh.bat` with the build dropped into `tools/fresh/drop`), which samples the
real first launch a frame a second.

## Files

| File | What |
|---|---|
| `tools/startup-lab/Startup-Lab.bat` / `.ps1` | Opens the Lab window (bun install on first run). |
| `tools/startup-lab/index.html`, `stage.js`, `stage.css` | The Lab window. |
| `tools/startup-lab/surface.html` | One Lens page, as its own window loads it. |
| `tools/startup-lab/flow.mjs` | The start order and rules, from the Rust. |
| `tools/startup-lab/check.mjs` | Plays every case headless (`bun run lab:startup:check`). |
| `tools/startup-lab/vite.config.mjs` | The dev server: real `src/`, mocked Tauri, port 1431. |

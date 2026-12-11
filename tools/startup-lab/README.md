# Lens Startup Lab

Double-click `Startup-Lab.bat`. A window opens with a pretend Windows screen that plays a Lens
start with the real Lens pages. Edit `src/` and the pages update at once. Nothing touches the Lens
running on this PC. Details: [docs/plans/startup-lab.md](../../docs/plans/startup-lab.md).

`bun run lab:startup:check` plays every case headless and fails on a broken rule.

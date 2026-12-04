# Handoff: Pet lab and roaming (Lens Pets wave 6)

Plan: [docs/plans/pets.md §11](../plans/pets.md). Branch `claude/project-thread-ls09qb`. Campton's ask (2026-12-04): a pet
testing environment on one of their desktops; the pet jumps on the Dock, goes behind it, around everything, over
any overlay if chosen; the Lens orb roams too. Setup / AI sign-in / bring-your-own-AI went to a separate planning thread.

## State

- [x] Engine (`src/pets/life/behaviour.ts`): `behind` state, `tuck` / `tucked` intents (walk under or drop off the
      Dock, wait, peek over the rim, pop up onto it), `leapTo` (a hop down to a lower floor isn't caught on the
      way), `command()` for moves on demand (`PET_COMMANDS`, `FORCE_MS`). Tests: `src/__tests__/petsRoam.test.ts`.
- [x] Settings: `pet.layer` (free, front, top) and `pet.roamer` (pet, orb) in config.rs, types, catalogue.
- [x] Rust (`src-tauri/src/pets/lab.rs`, `win.rs`): `pet_layer` (z-order around the Dock's HWND; Over everything
      re-raises every 2 s), Pet lab mode (pet window on the lab's display, capture exclusion lifted, lab panel
      counts as furniture, leaves lab mode if the panel is gone), `pet_do`, `pet_lab_open/set/close/state/peek`.
- [x] MCP `lens_pet_do` (tools.rs, lens.rs, safety, presence, tests, win_mcp instructions, catalogue.json by hand).
- [x] Pet window (`PetSurface.tsx`): pet://do, pet://lab, map overlay (SVG), orb body (`.pet-orb` + LensCloud),
      asks for its layer when `behind` changes.
- [x] Pet lab panel (`src/surfaces/PetLabSurface.tsx`, window `petlab`), Settings › Pets rows (Who roams, Layer,
      Open Pet lab).
- [x] Docs: PETS.md (Where it goes, Pet lab), MCP.md, pet.md §8, LENS_FOR_AGENTS.md.
- [x] Screenshots: `node tools/parity/build.mjs && node tools/parity/pets/lab.mjs <dir>`; copies in
      `/mnt/project-files/pets-lab/`.
- [ ] Rust not compiled in the cloud (no GTK): CI does the first build. Watch `pets/lab.rs`, `pets/win.rs`
      (SetWindowPos / GetWindow signatures), `control/tools.rs`.
- [ ] `src/control/catalogue.json` was edited by hand: if `export_catalogue` fails, take the file from the
      CATALOGUE-BEGIN/END block in the CI log.
- [ ] Not run on a real PC. Test list below.

- [x] Campton's review (2026-12-04): the orb is now the site's hero art in two layers (`HERO_GLASS_URL` billows and
      drifts in hue behind the still bezel `HERO_FRAME_URL`, src/browser/heroLogo.ts); never spins (DESIGN.md §2.4).
      The Pet lab panel was redesigned: the pet in the header, displays drawn as they sit, moves in groups with
      icons and a lit "playing" state, Who roams as picture cards, a line under Layer and How lively.

- [x] Wave 7 (Campton, 2026-12-04, plan §12): the lab is a live demo of the pet on a Dock with three "Where it
      roams" cards (On the Dock / Along the bottom / Everywhere) and "What it tells you" (Nothing / From Lens /
      Everything); every move and setting folded under For testing. Pet hides with the Dock (`pet://dock` from the
      watcher). Bubbles for Lens notifications and apps asking for attention.

## Test on Campton's PC

1. Settings › Pets › Open Pet lab. The panel opens on your second monitor and the pet moves there; the map shows.
2. Press each move. Behind the Dock: the pet drops behind the Dock, its ears peek over, then it pops up onto it.
3. Win+Shift+S while the lab is open: the pet is in the screenshot. Close the lab, try again: it isn't.
4. Layer: Over everything, then open the Lens Magic pop-out: the pet stays above it (within 2 s). In front: the pet
   never goes behind the Dock.
5. Who roams: Lens orb. It rolls, hops, squashes on landing.
6. From Claude Code with Lens connected: `lens_pet_do` `{"move":"tuck"}`.
7. On the Dock, Dock auto-hide on overlap: maximise a window; the Dock slides away and the pet goes with it.
8. What it tells you: Show me in the lab; start a Lens timer; with Everything, get a chat message in an app that
   flashes its taskbar button.

## Next

- Translations for the new Settings strings (strings.json is regenerated; the 11 language files fall back to English).
- Peek height is half the pet's height over the Dock's rim; check it against the real Dock styles (floating vs taskbar).
- Intuitive creation inside Lens setup belongs to the onboarding plan.

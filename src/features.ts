// Features that are built but not shipped yet. Each is compiled in, but every way in stays hidden
// until its flag is on, so turning one on is a build setting, not a code change.
//
// Lens Pets (docs/plans/pets.md, "Release gate"): hidden until the feature is complete and tested
// on a real PC. Build or run with LENS_PETS=1 to see them (Vite sets __LENS_PETS__; Rust reads the
// same variable in src-tauri/src/pets/mod.rs, `pets::available`). To ship Pets, make both default
// to on.
export const PETS_ON: boolean = typeof __LENS_PETS__ !== "undefined" && __LENS_PETS__ === true;

// Lens Forum and Lens Chat between people (docs/plans/lens-forum.md, docs/plans/lens-chat-people.md,
// "Release gate"): hidden until the Lens server is live and both have been used on real PCs.
// Build or run with LENS_COMMUNITY=1 to see them (Vite sets __LENS_COMMUNITY__).
export const COMMUNITY_ON: boolean = typeof __LENS_COMMUNITY__ !== "undefined" && __LENS_COMMUNITY__ === true;

// Lens Arcade (docs/MOBILE.md › Lens Arcade, docs/plans/lens-mobile-control.md, "Arcade release
// gate"): hidden for now, at Campton's ask on 2026-12-09. Build or run with LENS_ARCADE=1 to see it
// (Vite sets __LENS_ARCADE__; Rust reads the same variable in src-tauri/src/commands/mobile.rs,
// `arcade_available`). To ship it again, make both default to on.
export const ARCADE_ON: boolean = typeof __LENS_ARCADE__ !== "undefined" && __LENS_ARCADE__ === true;

// "Set up with Lens" after an install in Lens Apps (docs/LENS_APPS.md, "Setup"): the checklist writes
// down "Open in", voice phrases and the rest, but nothing reads them yet, so it stays hidden until
// something does. Build or run with LENS_APP_SETUP=1 to see it (Vite sets __LENS_APP_SETUP__). To
// ship it, make this default to on.
export const APP_SETUP_ON: boolean = typeof __LENS_APP_SETUP__ !== "undefined" && __LENS_APP_SETUP__ === true;

// Save as routine (docs/plans/conduct-lens.md §5): on in Lens Live, hidden in builds until it has
// been tried on a real PC. Build with LENS_SAVE_RUN=1 to see it (Vite sets __LENS_SAVE_RUN__). Lens
// Core keeps and runs saved runs either way, so turning it off loses nothing. To ship it, make this
// default to on.
export const SAVE_RUN_ON: boolean = typeof __LENS_SAVE_RUN__ !== "undefined" && __LENS_SAVE_RUN__ === true;

// Worlds in Backdrop Lab (docs/plans/splat-worlds.md, "Release gate"): small 3D scenes in front of a
// look. On in Lens Live, hidden in builds until they are finished. Build with LENS_WORLDS=1 to see
// them (Vite sets __LENS_WORLDS__). With the switch off, a look that carries a world keeps it and is
// drawn without it, and builds leave the world files out. To ship them, make this default to on.
export const WORLDS_ON: boolean = typeof __LENS_WORLDS__ !== "undefined" && __LENS_WORLDS__ === true;

// Lens Buddy (docs/plans/lens-buddy.md, "Release gate"): the studio window and its page in
// Settings. Hidden until the feature is complete and tested on a real PC, and stricter than Pets:
// their code is only compiled when LENS_BUDDY=1 is set for the dev server or a build (Vite sets
// __LENS_BUDDY__; src/main.tsx and src/settings/pages/index.ts leave them out otherwise). Rust
// reads the same variable (src-tauri/src/buddy.rs, `buddy::available`). To ship the Buddy, make
// both default to on.
export const BUDDY_ON: boolean = typeof __LENS_BUDDY__ !== "undefined" && __LENS_BUDDY__ === true;

// Lens working in other apps (docs/plans/fast-pc-control.md, "Release gate"): hidden until Pause
// agents and Undo work with it and it has been tried on a real PC. Build or run with
// LENS_PC_CONTROL=1 to see it (Vite sets __LENS_PC_CONTROL__; Rust reads the same variable in
// src-tauri/src/pc/mod.rs, `pc::available`). To ship it, make both default to on.
export const PC_CONTROL_ON: boolean = typeof __LENS_PC_CONTROL__ !== "undefined" && __LENS_PC_CONTROL__ === true;

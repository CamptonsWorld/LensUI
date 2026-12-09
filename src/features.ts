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

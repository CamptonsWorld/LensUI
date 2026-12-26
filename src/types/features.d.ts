// Set by vite.config.ts from LENS_PETS=1 at build or dev-server time (docs/plans/pets.md, "Release
// gate"). Bundlers that don't define it (test rigs) see it as undeclared, so read it through
// src/features.ts.
declare const __LENS_PETS__: boolean;
// Set from LENS_COMMUNITY=1 the same way (docs/plans/lens-forum.md, "Release gate").
declare const __LENS_COMMUNITY__: boolean;
// Set from LENS_ARCADE=1 the same way (src/features.ts, ARCADE_ON).
declare const __LENS_ARCADE__: boolean;
declare const __LENS_APP_SETUP__: boolean;
// Set by vite.config.ts: on for the dev server, or from LENS_SAVE_RUN=1 (src/features.ts, SAVE_RUN_ON).
declare const __LENS_SAVE_RUN__: boolean;
// Set by vite.config.ts: on for the dev server, or from LENS_WORLDS=1 (src/features.ts, WORLDS_ON).
declare const __LENS_WORLDS__: boolean;
// Set from LENS_PC_CONTROL=1 the same way (src/features.ts, PC_CONTROL_ON).
declare const __LENS_PC_CONTROL__: boolean;
// Set by vite.config.ts from LENS_BUDDY=1 (docs/plans/lens-buddy.md, "Release gate"). Read it
// through src/features.ts, except in src/main.tsx, where the bare test lets the bundler drop the
// surface and its chunk.
declare const __LENS_BUDDY__: boolean;

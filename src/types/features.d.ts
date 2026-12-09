// Set by vite.config.ts from LENS_PETS=1 at build or dev-server time (docs/plans/pets.md, "Release
// gate"). Bundlers that don't define it (test rigs) see it as undeclared, so read it through
// src/features.ts.
declare const __LENS_PETS__: boolean;
// Set from LENS_COMMUNITY=1 the same way (docs/plans/lens-forum.md, "Release gate").
declare const __LENS_COMMUNITY__: boolean;

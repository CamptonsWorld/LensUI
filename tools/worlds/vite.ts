// Builds hide the worlds of Backdrop Lab until they are finished (src/features.ts, WORLDS_ON), and
// leave their files out as well: public/worlds is about 100 MB. Lens Live's page server has them.
import { rmSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Plugin } from "vite";

export function hiddenWorlds(shown = process.env.LENS_WORLDS === "1"): Plugin {
  let outDir = "";
  return {
    name: "lens-hidden-worlds",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      if (!shown) rmSync(join(outDir, "worlds"), { recursive: true, force: true });
    },
  };
}

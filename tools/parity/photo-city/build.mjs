// Bundles tools/parity/photo-city/entry.ts into ./out, with the baked photo layers next to it.
import { build } from "esbuild";
import { cpSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "out");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await build({ entryPoints: [join(here, "entry.ts")], bundle: true, outdir: out, format: "esm", logLevel: "warning", define: { "import.meta.env.DEV": "false" } });
cpSync(join(here, "../../../public/wallpapers"), join(out, "wallpapers"), { recursive: true });
writeFileSync(
  join(out, "index.html"),
  `<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="icon" href="data:,"><style>html,body{margin:0;background:#000;overflow:hidden}canvas{display:block}</style></head><body><div id="root"></div><script type="module" src="entry.js"></script></body></html>`
);
console.log(`[parity:photo-city] built into ${out}`);

// Bundles tools/parity/backdrop/entry.tsx (Backdrop Lab + engine checks) into ./out.
// LENS_WORLDS=1 adds the worlds, which builds hide for now (docs/plans/splat-worlds.md).
import { build } from "esbuild";
import { cpSync, readdirSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "out");
const worlds = process.env.LENS_WORLDS === "1";
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await build({
  entryPoints: [join(here, "entry.tsx")],
  bundle: true,
  outdir: out,
  format: "esm",
  splitting: true,
  jsx: "automatic",
  loader: { ".css": "css" },
  alias: {
    "@tauri-apps/api/core": join(here, "mockCore.ts"),
    "@tauri-apps/api/event": join(here, "../mock/event.ts"),
    "@tauri-apps/api/window": join(here, "../mock/window.ts"),
  },
  define: { "process.env.NODE_ENV": '"production"', __LENS_WORLDS__: String(worlds) },
  logLevel: "warning",
});
if (worlds) cpSync(join(here, "../../../public/worlds"), join(out, "worlds"), { recursive: true });
const css = readdirSync(out).filter((f) => f.endsWith(".css"));
writeFileSync(
  join(out, "index.html"),
  `<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="icon" href="data:,">${css.map((c) => `<link rel="stylesheet" href="${c}">`).join("")}<style>html,body{margin:0}</style></head><body><div id="root"></div><script type="module" src="entry.js"></script></body></html>`
);
console.log(`[parity:backdrop] built into ${out}`);

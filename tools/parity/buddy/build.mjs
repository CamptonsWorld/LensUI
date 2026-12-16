// Bundles tools/parity/buddy/entry.tsx (the Lens Buddy studio on mocked Lens Core) into out/.
//
//   node tools/parity/buddy/build.mjs             the harness the screenshots use (out/harness.html)
//   node tools/parity/buddy/build.mjs --preview   a live page to open in any browser (out/preview/index.html)
// Both also build the show (out/show.html, out/preview/show.html): just the Buddy, full screen, for
// recording (show.tsx), and the desktop mock-up (out/desk.html: the Buddy as Lens's body on a Lens
// desktop, desk.tsx).
import { build } from "esbuild";
import { readdirSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const preview = process.argv.includes("--preview");
const out = join(here, "out", preview ? "preview" : "");
if (!preview) rmSync(join(here, "out"), { recursive: true, force: true });
else rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

await build({
  // The studio, and (for screenshots only) the sheets of Buddies side by side.
  entryPoints: preview ? [join(here, "entry.tsx"), join(here, "show.tsx"), join(here, "desk.tsx")] : [join(here, "entry.tsx"), join(here, "gallery.tsx"), join(here, "show.tsx"), join(here, "desk.tsx")],
  bundle: true,
  outdir: out,
  format: "esm",
  jsx: "automatic",
  minify: preview,
  loader: { ".css": "css" },
  alias: {
    // The shared mock, with "open the studio" answered by the page itself (core.ts).
    "@tauri-apps/api/core": join(here, "core.ts"),
    "@tauri-apps/api/event": join(here, "../mock/event.ts"),
    "@tauri-apps/api/window": join(here, "../mock/window.ts"),
  },
  define: { "process.env.NODE_ENV": '"production"', __BUDDY_PREVIEW__: String(preview), __LENS_PETS__: "false", __LENS_BUDDY__: "true" },
  logLevel: "warning",
});
const css = readdirSync(out).filter((f) => f === "entry.css");
// What the preview is, in plain words, for anyone (or any search) that meets the page without Lens.
const about = preview
  ? `<meta name="claude:search" content="A live preview of Lens Buddy: a soft figure with bright eyes that wears the Lens cloud, named by you. Give it a body, hair, sixteen looks and twenty-six things to wear, turn it all the way round, play its moves and the reel, talk to it by typing or by voice with Claude as the brain, switch between every Lens theme, and see the Lens Buddy page in Settings. It runs in a browser with Lens itself mocked.">`
  : "";
const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lens Buddy</title>${about}<link rel="icon" href="data:,">${css.map((c) => `<link rel="stylesheet" href="${c}">`).join("")}<style>html,body,#root{height:100%;margin:0}</style>`;
writeFileSync(
  join(out, preview ? "index.html" : "harness.html"),
  `<!DOCTYPE html><html lang="en"><head>${head}</head><body><div id="root"></div><script type="module" src="entry.js"></script></body></html>`,
);
writeFileSync(
  join(out, "show.html"),
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lens Buddy show</title><link rel="icon" href="data:,"><link rel="stylesheet" href="show.css"><style>html,body,#root{height:100%;margin:0}</style></head><body><div id="root"></div><script type="module" src="show.js"></script></body></html>`,
);
writeFileSync(
  join(out, "desk.html"),
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lens Buddy on the desktop</title><link rel="icon" href="data:,"><link rel="stylesheet" href="desk.css"><style>html,body,#root{height:100%;margin:0}</style></head><body><div id="root"></div><script type="module" src="desk.js"></script></body></html>`,
);
if (!preview) {
  writeFileSync(
    join(out, "gallery.html"),
    `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Lens Buddy sheets</title><link rel="icon" href="data:,"><link rel="stylesheet" href="gallery.css"><style>html,body,#root{height:100%;margin:0}</style></head><body><div id="root"></div><script type="module" src="gallery.js"></script></body></html>`,
  );
}
console.log(`[parity:buddy] built into ${out}`);

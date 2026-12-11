#!/usr/bin/env node
// Copies TribeCode's website designer into public/site-studio/ for Lens Browser's Site studio
// (docs/plans/site-studio.md). TribeCode is MIT, by the same owner; every copied script and style
// sheet gets a header naming where it came from, and its licence and credits travel with it.
//
//   node tools/site-studio/vendor.mjs /path/to/TribeCode
//
// Only what the designer needs in its no-server mode is copied: the model, the designer, its
// in-frame helper, the Style and Check tools, the element tools, moving backgrounds, the HTML
// importer, the 25 offered templates (not the retired ones, which only reopen older TribeCode
// designs) and the bundled fonts. Lens's own files there (index.html, lens-*.js, lens-studio.css)
// are not touched.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, "../../public/site-studio");
const SRC = process.argv[2];
if (!SRC || !existsSync(join(SRC, "app/ui/sitedesigner.js"))) {
  console.error("Usage: node tools/site-studio/vendor.mjs /path/to/TribeCode");
  process.exit(1);
}
const UI = join(SRC, "app/ui");
let commit = "unknown";
try {
  commit = execSync("git rev-parse --short HEAD", { cwd: SRC }).toString().trim();
} catch {
  // Not a git checkout: the header says "unknown".
}

/** Scripts and style sheets, as TribeCode's app/ui has them. Order matters only in index.html. */
export const SCRIPTS = [
  "icons.js", "fontlib.js", "designflow-data.js", "sitefx.js", "sitecfg.js", "sitefxui.js", "siteimport.js",
  "sitestudio.js", "siteparts.js", "sitedesigner.js", "sitedesigner-frame.js",
];
export const STYLES = ["sitedesigner.css", "sitestudio.css", "sitefxui.css", "siteparts.css"];
const DIRS = ["sitefx", "assets/site-fonts"];

const header = (file, css) => {
  const lines = [
    `Vendored into Lens from TribeCode (https://github.com/CamptonsWorld/TribeCode), app/ui/${file} at ${commit}.`,
    "MIT License, Copyright (c) 2026 CamptonsWorld and TribeCode contributors. Full text: LICENSE-TribeCode.txt",
    "beside this file; credits for the work TribeCode builds on: NOTICE-TribeCode.txt. Refresh with",
    "tools/site-studio/vendor.mjs; Lens's changes live in lens-shim.js and lens-studio.css, not here.",
  ];
  return css ? `/* ${lines.join("\n   ")} */\n` : lines.map((l) => `// ${l}`).join("\n") + "\n";
};

for (const f of [...SCRIPTS, ...STYLES, "sitetpl", ...DIRS]) rmSync(join(OUT, f), { recursive: true, force: true });
mkdirSync(join(OUT, "sitetpl/thumbs"), { recursive: true });

for (const f of [...SCRIPTS, ...STYLES]) writeFileSync(join(OUT, f), header(f, f.endsWith(".css")) + readFileSync(join(UI, f), "utf8"));
for (const d of DIRS) cpSync(join(UI, d), join(OUT, d), { recursive: true });
// three.js keeps its own licence header first, unchanged.
// Templates: the catalogue without the retired entries, and each offered template with its thumb.
const cat = JSON.parse(readFileSync(join(UI, "sitetpl/catalog.json"), "utf8"));
cat.templates = cat.templates.filter((t) => !t.retired);
writeFileSync(join(OUT, "sitetpl/catalog.json"), JSON.stringify(cat, null, 1) + "\n");
for (const t of cat.templates) {
  cpSync(join(UI, `sitetpl/${t.id}.json`), join(OUT, `sitetpl/${t.id}.json`));
  const thumb = t.thumb && join(SRC, "app/ui", t.thumb);
  if (thumb && existsSync(thumb)) cpSync(thumb, join(OUT, t.thumb));
}
cpSync(join(SRC, "LICENSE"), join(OUT, "LICENSE-TribeCode.txt"));
cpSync(join(SRC, "NOTICE"), join(OUT, "NOTICE-TribeCode.txt"));

const size = (p) => {
  let n = 0;
  for (const e of readdirSync(p, { withFileTypes: true })) n += e.isDirectory() ? size(join(p, e.name)) : readFileSync(join(p, e.name)).length;
  return n;
};
console.log(`[site-studio] vendored TribeCode ${commit} into public/site-studio (${(size(OUT) / 1024).toFixed(0)} KB with Lens's own files)`);

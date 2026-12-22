// Builds the Lens Buddy studio for the website: docs/site/js/buddystudio.js and
// docs/site/css/buddystudio.css, from tools/buddy/site/studio.tsx (the app's own studio with the
// website's talk). js/buddy.js loads them once the first figure is drawn.
//
//   node tools/buddy/site/build.mjs           build
//   node tools/buddy/site/build.mjs --check   fail if the built files are not what the sources give
import { build } from "esbuild";
import { ROOT, SITE_STUDIO } from "./config.mjs";
import { scopeCss } from "./scope.mjs";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const root = ROOT;

const out = await build({ ...SITE_STUDIO, write: false, outdir: join(root, "docs/site/js"), entryNames: "buddystudio" });
const files = {
  [join(root, "docs/site/js/buddystudio.js")]: out.outputFiles.find((f) => f.path.endsWith(".js")).contents,
  [join(root, "docs/site/css/buddystudio.css")]: new TextEncoder().encode(scopeCss(out.outputFiles.find((f) => f.path.endsWith(".css")).text)),
};
const { writeFileSync } = await import("node:fs");
let stale = false;
for (const [path, bytes] of Object.entries(files)) {
  const name = path.slice(root.length + 1).replace(/\\/g, "/");
  const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
  console.log(`[buddy:site] ${name}: ${kb(bytes.length)} minified, ${kb(gzipSync(bytes).length)} gzip`);
  if (process.argv.includes("--check")) {
    let had = null;
    try {
      had = readFileSync(path);
    } catch {}
    if (!had || !had.equals(Buffer.from(bytes))) {
      console.error(`[buddy:site] ${name} is out of date: run node tools/buddy/site/build.mjs`);
      stale = true;
    }
  } else writeFileSync(path, bytes);
}
if (stale) process.exit(1);

// Builds the Buddy into one plain script for pages that are not the Lens app: the Lens website
// (docs/site/js/lensbuddy.js) and the Lens Mobile page on the phone
// (src-tauri/src/mobile/page/lensbuddy.js). Run it after changing src/buddy:
//   node tools/buddy/build.mjs          writes both files
//   node tools/buddy/build.mjs --check  fails when either file is out of date
// The script is plain ASCII and names no address on the internet: the phone page's rules
// (src-tauri/src/mobile/mod.rs) and this file both check it.
import { build } from "esbuild";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const result = await build({
  entryPoints: [join(root, "tools/buddy/entry.ts")],
  bundle: true,
  format: "iife",
  minify: true,
  charset: "ascii",
  target: "es2020",
  platform: "browser",
  write: false,
  legalComments: "none",
  define: { "process.env.NODE_ENV": '"production"', __LENS_PETS__: "false", __LENS_BUDDY__: "true" },
  logLevel: "warning",
});
const js = `// GENERATED from src/buddy by tools/buddy/build.mjs. Edit src/buddy, then run it again.\n${result.outputFiles[0].text}`;
// eslint-disable-next-line no-control-regex
if (/[^\x00-\x7f]/.test(js)) throw new Error("[buddy] the script must be plain ASCII");
if (/https:\/\//.test(js)) throw new Error("[buddy] the script must not name an address on the internet");
if (/style="/.test(js)) throw new Error("[buddy] the script must not write inline styles");

const targets = ["docs/site/js/lensbuddy.js", "src-tauri/src/mobile/page/lensbuddy.js"];
let stale = 0;
for (const t of targets) {
  const f = join(root, t);
  if (process.argv.includes("--check")) {
    if (!existsSync(f) || readFileSync(f, "utf8") !== js) {
      console.error(`[buddy] ${t} is out of date: run node tools/buddy/build.mjs`);
      stale++;
    }
  } else {
    writeFileSync(f, js);
    console.log(`[buddy] wrote ${t} (${(js.length / 1024).toFixed(1)} KB)`);
  }
}
process.exit(stale ? 1 : 0);

// A contact sheet per cut: one small still from late in every slide, tiled into out/sheets/<cut>.png.
// The quickest way to review a whole cut (and what the review pass reads).
//   npm run sheet              -> every cut
//   npm run sheet -- browser   -> one cut
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { browserExecutable } from "./browser.mjs";

const here = dirname(fileURLToPath(import.meta.url));
execFileSync("node", [join(here, "assets.mjs")], { stdio: "inherit" });
const serveUrl = await bundle({ entryPoint: join(here, "../src/index.ts"), publicDir: join(here, "../public") });
const { build } = await import("esbuild");
const tmpCuts = join(here, "../out/cuts.mjs");
await build({ entryPoints: [join(here, "../src/cut/cuts.ts")], bundle: true, format: "esm", outfile: tmpCuts, logLevel: "error" });
const { CUTS } = await import(pathToFileURL(tmpCuts).href + "?v=" + Date.now());
const only = process.argv[2];
const out = join(here, "../out/sheets");
mkdirSync(out, { recursive: true });
for (const cut of CUTS.filter((c) => !only || c.id === only)) {
  const composition = await selectComposition({ serveUrl, id: `Cut-${cut.id}`, inputProps: { id: cut.id, sound: false }, browserExecutable });
  const dir = join(out, cut.id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  let at = 0;
  const files = [];
  for (const [i, s] of cut.slides.entries()) {
    const frame = at + Math.max(0, Math.round(s.frames * 0.7));
    at += s.frames;
    const file = join(dir, `${String(i).padStart(2, "0")}.png`);
    await renderStill({ serveUrl, composition, frame, output: file, scale: cut.width > 1200 ? 0.25 : 0.2, inputProps: { id: cut.id, sound: false }, browserExecutable, chromiumOptions: { gl: "swangle" } });
    files.push(file);
  }
  const cols = cut.width > 1200 ? 6 : 9;
  execFileSync("ffmpeg", ["-v", "error", "-y", "-pattern_type", "glob", "-i", join(dir, "*.png"), "-vf", `tile=${cols}x${Math.ceil(files.length / cols)}:padding=6:color=0x222222`, "-frames:v", "1", join(out, `${cut.id}.png`)]);
  console.log(join(out, `${cut.id}.png`), `${files.length} slides`);
}
process.exit(0);

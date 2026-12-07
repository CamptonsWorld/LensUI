// Fast look at the film without rendering video: one half-size PNG per scene (or the scenes named).
//   npm run stills                 -> out/stills/<scene>.png at each scene's "hero" frame
//   npm run stills -- browser 150  -> just that scene at frame 150
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { browserExecutable } from "./browser.mjs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
execFileSync("node", [join(here, "assets.mjs")], { stdio: "inherit" });

// The frame that best shows each scene once everything has landed.
const HERO = { open: 90, docks: 120, settings: 100, themes: 60, browser: 175, store: 110, magic: 110, wallpapers: 180, end: 70 };
const [only, frameArg] = process.argv.slice(2);
const jobs = only ? [[only, Number(frameArg ?? HERO[only] ?? 60)]] : Object.entries(HERO);

const serveUrl = await bundle({ entryPoint: join(here, "../src/index.ts"), publicDir: join(here, "../public") });
const out = join(here, "../out/stills");
mkdirSync(out, { recursive: true });
for (const [id, frame] of jobs) {
  const composition = await selectComposition({ serveUrl, id: `Scene-${id}`, inputProps: { id }, browserExecutable });
  const file = join(out, `${id}${only ? `-${frame}` : ""}.png`);
  await renderStill({ serveUrl, composition, frame, output: file, scale: 0.5, inputProps: { id }, chromiumOptions: { gl: "swangle" }, browserExecutable });
  console.log(file);
}

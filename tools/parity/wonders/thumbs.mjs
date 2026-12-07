// Draws the card stills for the interactive wallpapers into public/wallpapers/interactive/<id>.jpg
// (512x288, what the Wallpaper picker shows before the scene runs). Needs out/ (build.mjs).
//   node tools/parity/wonders/build.mjs && node tools/parity/wonders/thumbs.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..");
const dest = join(root, "public", "wallpapers", "interactive");
mkdirSync(dest, { recursive: true });
// One good moment per scene: time, cursor and a click where it shows the interaction.
const SHOTS = {
  "wonder-glass": "t=6&mx=0.45&my=0.5",
  "wonder-coral": "t=10&mx=0.5&my=0.5",
  "wonder-rain": "t=5&path=swirl&loops=1",
  "wonder-sea": "t=4&mx=0.6&my=0.3&click=0.45,0.78&after=1.2",
  "wonder-peaks": "t=3&mx=0.65&my=0.5&opt=hour:gold",
  "wonder-fireflies": "t=6&mx=0.55&my=0.65",
  "wonder-fluid": "t=4&path=swirl&loops=3",
  "wonder-paper-mesh": "t=4",
  "wonder-paper-liquid-metal": "t=4",
  "wonder-paper-gem-smoke": "t=4",
  "wonder-paper-smoke-ring": "t=4",
  "wonder-paper-god-rays": "t=4",
  "wonder-paper-warp": "t=4",
};
const tmp = join(here, "shots", "thumbs");
const args = Object.entries(SHOTS).map(([id, q]) => `${id}?${q}`);
execFileSync("node", [join(here, "shoot.mjs"), ...args], { stdio: "inherit", env: { ...process.env, WONDERS_OUT: tmp, WONDERS_W: "1024", WONDERS_H: "576" } });
for (const f of readdirSync(tmp)) {
  const id = Object.keys(SHOTS).find((k) => f.startsWith(k + "-t"));
  if (!id || !f.endsWith(".png")) continue;
  // 512x288 JPEG via ffmpeg (installed on CI images and in the cloud container).
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", join(tmp, f), "-vf", "scale=512:288:flags=lanczos", "-q:v", "4", join(dest, `${id}.jpg`)]);
}
console.log(`[wonders] stills in ${dest}`);

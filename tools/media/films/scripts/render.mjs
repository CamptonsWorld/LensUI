// Renders the film.
//   npm run preview                 -> out/lens-hero-preview.mp4 (1080p, lighter encode, so the logo stays sharp) + .gif (640 wide, no sound)
//   npm run render                  -> out/lens-hero.mp4 (1920x1080, for real use)
//   npm run preview -- browser      -> just one scene, out/scene-browser-preview.mp4
//   npm run preview -- cut:tour     -> one of the five cuts (src/cut/cuts.ts), out/cut-tour-preview.mp4
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { browserExecutable } from "./browser.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const [mode = "preview", scene] = process.argv.slice(2);
const final = mode === "final";
execFileSync("node", [join(here, "assets.mjs")], { stdio: "inherit" });

const cut = scene?.startsWith("cut:") ? scene.slice(4) : null;
const id = cut ? `Cut-${cut}` : scene ? `Scene-${scene}` : "Hero";
const inputProps = cut ? { id: cut, sound: true } : scene ? { id: scene } : { sound: true };
const serveUrl = await bundle({ entryPoint: join(here, "../src/index.ts"), publicDir: join(here, "../public") });
const composition = await selectComposition({ serveUrl, id, inputProps, browserExecutable });
const out = join(here, "../out");
mkdirSync(out, { recursive: true });
const name = cut ? `cut-${cut}` : scene ? `scene-${scene}` : "lens-hero";
const file = join(out, `${name}${final ? "" : "-preview"}.mp4`);
let last = -1;
await renderMedia({
  serveUrl,
  composition,
  inputProps,
  codec: "h264",
  outputLocation: file,
  scale: 1,
  crf: final ? 18 : 25,
  browserExecutable,
  chromiumOptions: { gl: "swangle" },
  onProgress: ({ progress }) => {
    const p = Math.floor(progress * 10);
    if (p !== last) console.log(`${p * 10} %`), (last = p);
  },
});
console.log(file);
if (!final) {
  const gif = file.replace(/\.mp4$/, ".gif");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", file, "-vf", `fps=12,scale=${composition.width > composition.height ? 640 : 360}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, gif]);
  console.log(gif);
}

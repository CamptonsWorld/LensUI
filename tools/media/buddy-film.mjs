// Records the Lens Buddy show (tools/parity/buddy/show.tsx) as a smooth video, frame by frame.
//
// The cloud has no graphics card, so a live screen recording would stutter. Instead the page runs on
// Playwright's fake clock: each frame the clock moves exactly 1/fps of a second, the Buddy draws that
// moment, and the frame is saved. The show takes its time only from BuddyView's frame callback, so the
// result is the same motion a real PC shows live, at a steady 30 or 60 fps.
//
//   node tools/parity/buddy/build.mjs --preview          (builds out/preview/show.html)
//   node tools/media/buddy-film.mjs --name buddy-show-16x9 --w 1920 --h 1080
//   node tools/media/buddy-film.mjs --name buddy-show-9x16 --w 1080 --h 1920
//   node tools/media/buddy-film.mjs --name clip --from 13.6 --seconds 9 --query "captions=0"
//
// Options: --w --h (output pixels), --scale (device pixel ratio, default 1.5: the page is laid out at
// w/scale by h/scale), --fps (30), --from (seconds into the show), --seconds (default: to the end, 66),
// --query (extra show options, e.g. "captions=0&bg=black&who=iris"), --out (folder), --keep (keep frames).
// Writes <out>/<name>.mp4 (H.264, yuv420p, faststart: ready for X/Twitter and YouTube).
import { createServer } from "node:http";
import { readFile, mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../..");
const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const W = Number(arg("w", 1920)), H = Number(arg("h", 1080)), SCALE = Number(arg("scale", 1.5));
const FPS = Number(arg("fps", 30)), FROM = Number(arg("from", 0));
const SECONDS = Number(arg("seconds", (process.argv.includes("desk.html") ? 70 : 66) - FROM));
const NAME = arg("name", "buddy-show"), QUERY = arg("query", "");
// --page desk.html records the desktop mock-up (tools/parity/buddy/desk.tsx) instead of the show.
const PAGE = arg("page", "show.html");
const DESK = PAGE.startsWith("desk");
const OUT = resolve(arg("out", join(repo, "tools/media/out")));
const root = join(repo, "tools/parity/buddy/out/preview");
if (!existsSync(join(root, PAGE))) throw new Error("Build first: node tools/parity/buddy/build.mjs --preview");
const frames = join(OUT, `${NAME}-frames`);
await rm(frames, { recursive: true, force: true });
await mkdir(frames, { recursive: true });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer(async (req, res) => {
  const file = join(root, normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)));
  if (!file.startsWith(root)) return res.writeHead(403).end();
  try {
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const pw = process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : "playwright";
const { chromium } = await import(pw);
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: Math.round(W / SCALE), height: Math.round(H / SCALE) }, deviceScaleFactor: SCALE });
page.on("pageerror", (e) => console.error("pageerror", e.message));
// Time stands still unless this script moves it.
await page.clock.install({ time: 0 });
await page.clock.pauseAt(1000);
// hud=1 gives the show's own clock as text; it is hidden from the picture and read here.
await page.goto(`http://127.0.0.1:${server.address().port}/${PAGE}?loop=0&hud=1&at=${FROM}${QUERY ? "&" + QUERY : ""}`);
// The tester's readouts stay out of the picture: the show's time, the desk's scene keys and plan numbers.
await page.addStyleTag({ content: ".bshow-hud,.bdesk-scenes,.bdesk-feat{visibility:hidden!important}" });
// The show says its time (hud=1); the desk marks its current scene once its clock has moved.
const showTime = () =>
  DESK
    ? page.evaluate((from) => (document.querySelector(".bdesk-scene[aria-current]") ? from + 1 : from), FROM)
    : page.evaluate(() => Number.parseFloat(document.querySelector(".bshow-hud")?.textContent ?? "NaN"));
// The shaders compile in real time. Nudge the clock until the show's time moves: it only starts once
// the Buddy can be drawn.
const started = Date.now();
while (!((await showTime()) > FROM)) {
  if (Date.now() - started > 240000) throw new Error("the show never started (no WebGL 2?)");
  await page.clock.runFor(16);
  await page.waitForTimeout(150);
}
const total = Math.round(SECONDS * FPS);
const step = 1000 / FPS;
const t0 = Date.now();
for (let i = 0; i < total; i++) {
  await page.clock.runFor(step);
  await page.screenshot({ path: join(frames, `f${String(i).padStart(5, "0")}.png`), caret: "hide" });
  if (i % 60 === 0) console.log(`[buddy-film] ${NAME} ${i}/${total} frames, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
await browser.close();
server.close();
const mp4 = join(OUT, `${NAME}.mp4`);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(frames, "f%05d.png"),
  "-vf", `scale=${W}:${H}:flags=lanczos`, "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4]);
if (!process.argv.includes("--keep")) await rm(frames, { recursive: true, force: true });
console.log(`[buddy-film] wrote ${mp4}`);

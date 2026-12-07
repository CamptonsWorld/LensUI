// Idle cost of Lens's always-on pages (docs/plans/performance.md).
//
// Opens each surface of the parity harness (tools/parity/build.mjs) in Chromium, lets it settle,
// then watches it sit still for a while and reports what it still does with nobody touching it:
//   anims   running CSS/Web animations (each one keeps the page compositing every frame)
//   raf/s   requestAnimationFrame callbacks per second
//   frames  frames the page actually produced per second (CDP "Frames" counter)
//   cpu ms/s main-thread task time per second (CDP TaskDuration)
//   style/s style recalculations per second, layout/s layouts per second
//   timers  setInterval timers armed (count, and the fastest period)
// A page that is truly idle shows 0 anims, 0 raf/s, ~0 frames and well under 5 cpu ms/s.
//
// Usage: node tools/parity/build.mjs && node tools/perf/idle.mjs [--out=dir] [--secs=8] [surface ...]
// Default surfaces: the windows that are on screen all day.
import { createServer } from "node:http";
import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { extname, join, normalize, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split("=")[1];
const outDir = resolve(opt("out", join(here, "../parity/out")));
const secs = Number(opt("secs", 8));
const surfaces = args.filter((a) => !a.startsWith("--"));
const list = surfaces.length ? surfaces : ["dock", "topbar", "desktopfolder", "notifications", "deskwidgets", "wallpaper"];

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".wasm": "application/wasm", ".webp": "image/webp" };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = join(outDir, path || "harness.html");
  if (!file.startsWith(outDir) || !existsSync(file)) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

// Counts rAF callbacks and armed intervals from the first script on.
const probe = () => {
  const w = window;
  w.__idle = { raf: 0, timers: new Map() };
  const raf = w.requestAnimationFrame.bind(w);
  w.requestAnimationFrame = (cb) => raf((t) => { w.__idle.raf++; cb(t); });
  const si = w.setInterval.bind(w);
  const ci = w.clearInterval.bind(w);
  w.setInterval = (fn, ms, ...rest) => { const id = si(fn, ms, ...rest); w.__idle.timers.set(id, Number(ms) || 0); return id; };
  w.clearInterval = (id) => { w.__idle.timers.delete(id); return ci(id); };
};

const browser = await chromium.launch({ args: ["--enable-gpu-rasterization", "--ignore-gpu-blocklist"] });
const rows = [];
for (const surface of list) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.addInitScript(probe);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await page.goto(`${base}/harness.html?surface=${surface}`, { waitUntil: "load" });
  await page.waitForTimeout(3000); // settle: entrance motion, first fetches
  const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const a = await metrics();
  const raf0 = await page.evaluate(() => window.__idle.raf);
  await page.waitForTimeout(secs * 1000);
  const b = await metrics();
  const info = await page.evaluate(() => ({
    raf: window.__idle.raf,
    anims: document.getAnimations().filter((x) => x.playState === "running").map((x) => x.animationName || x.constructor.name),
    timers: [...window.__idle.timers.values()],
  }));
  const per = (k) => (b[k] - a[k]) / secs;
  const fastest = info.timers.length ? Math.min(...info.timers) : null;
  rows.push({
    surface,
    anims: info.anims.length,
    animNames: [...new Set(info.anims)].slice(0, 6).join(" "),
    rafPerS: +((info.raf - raf0) / secs).toFixed(1),
    framesPerS: +per("Frames").toFixed(1),
    cpuMsPerS: +(per("TaskDuration") * 1000).toFixed(1),
    stylePerS: +per("RecalcStyleCount").toFixed(1),
    layoutPerS: +per("LayoutCount").toFixed(1),
    timers: info.timers.length,
    fastestTimerMs: fastest,
    heapMB: +(b.JSHeapUsedSize / 1048576).toFixed(1),
  });
  await page.close();
}
await browser.close();
server.close();

const head = ["surface", "anims", "raf/s", "frames/s", "cpu ms/s", "style/s", "layout/s", "timers", "fastest", "heap MB", "running animations"];
console.log(head.join("\t"));
for (const r of rows) console.log([r.surface, r.anims, r.rafPerS, r.framesPerS, r.cpuMsPerS, r.stylePerS, r.layoutPerS, r.timers, r.fastestTimerMs ?? "-", r.heapMB, r.animNames].join("\t"));
const json = opt("json", "");
if (json) {
  mkdirSync(dirname(resolve(json)), { recursive: true });
  writeFileSync(resolve(json), JSON.stringify({ secs, at: new Date().toISOString(), rows }, null, 2));
}

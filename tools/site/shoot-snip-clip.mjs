// Makes the Lens Snip clip and stills (docs/media/snip.mp4, snip.webp, poster-snip.webp) from the real
// thing: the real Lens Snip (live/app/snip.html) over a picture of the real Lens desk with the real Lens
// Browser open on it, both taken from the built site. Run after a site build:
//   node tools/site/build.mjs && node tools/site/shoot-snip-clip.mjs
// SITE_URL=http://127.0.0.1:8765 uses a server that is already up.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const site = resolve(here, "../../docs/site"), media = resolve(here, "../../docs/media"), cache = join(here, ".cache/snip-clip");
await mkdir(cache, { recursive: true });
const { chromium } = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".json": "application/json", ".woff2": "font/woff2" };
let server = null, base = process.env.SITE_URL;
if (!base) {
  server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
    try { const body = await readFile(join(site, path)); res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  }).listen(0);
  base = `http://localhost:${server.address().port}`;
}
const VW = 1280, VH = 800;
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: VW, height: VH }, colorScheme: "dark" });
page.on("pageerror", (e) => console.log("[snip-clip] page error:", e.message));

// 1. The desk: the site's own demo desk at 1:1, with the Lens Browser on the sample restaurant page.
const DESK = `<!doctype html><html data-theme="dark"><head><base href="${base}/"><link rel="stylesheet" href="css/site.css"><style>html,body{margin:0;background:#09090b;overflow:hidden}</style></head><body><div id="h" style="width:${VW}px"></div>
<script type="module">
import { createDesk, getPacks, appUrl } from "./js/desk.js";
const d = createDesk(document.getElementById("h"), { layout: [["browser", 0.05, 0.03]], designW: ${VW}, hint: false, running: ["browser"] });
d.setPack((await getPacks()).find((p) => p.id === "obsidian"));
const w = d.byApp("browser");
w.frame.src = appUrl("browser.html?site=1&scene=frame", "obsidian");
window.__win = () => { const r = w.el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); };
</script></body></html>`;
await page.route(`${base}/__snipdesk.html`, (r) => r.fulfill({ contentType: "text/html", body: DESK }));
await page.goto(`${base}/__snipdesk.html`);
await page.waitForFunction(() => window.__win, null, { timeout: 20000 });
await page.waitForTimeout(6000);
const win = await page.evaluate(() => window.__win());
const deskPng = join(cache, "desk.png");
await page.screenshot({ path: deskPng });
console.log("[snip-clip] desk window", win.join(","));

// 2. The scenes: the real Lens Snip over that picture. The selection sits on the page's lead card.
const SEL = (process.env.SNIP_SEL || `${win[0] + 298},${win[1] + 157},440,270`);
await page.route(`${base}/__snipdesk.png`, async (r) => r.fulfill({ contentType: "image/png", body: await readFile(deskPng) }));
const shots = [];
for (const scene of ["select", "studio-plain", "studio", "studio-frame"]) {
  await page.goto(`${base}/live/app/snip.html?scene=${scene}&preset=obsidian&desk=${encodeURIComponent(`${base}/__snipdesk.png`)}&win=${win.join(",")}&sel=${SEL}`);
  await page.waitForTimeout(2200);
  const f = join(cache, `${scene}.png`);
  await page.screenshot({ path: f });
  shots.push(f);
}
await browser.close();
server?.close();

// 3. The clip: each state held, with short crossfades (as tools/media/record.mjs "frames" clips do).
const HOLD = [1.5, 1.1, 1.6, 1.6], FADE = 0.3;
const ins = shots.flatMap((f, i) => ["-loop", "1", "-t", String(HOLD[i] + FADE), "-i", f]);
let chain = "", last = "[0:v]", at = 0;
for (let i = 1; i < shots.length; i++) { at += HOLD[i - 1]; chain += `${last}[${i}:v]xfade=transition=fade:duration=${FADE}:offset=${at.toFixed(2)}[x${i}];`; last = `[x${i}]`; }
execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...ins, "-filter_complex", `${chain}${last}format=yuv420p[v]`, "-map", "[v]", "-r", "30", "-c:v", "libx264", "-crf", "26", "-preset", "slow", "-movflags", "+faststart", "-an", join(media, "snip.mp4")]);
const still = (src, out, w, h) => execFileSync("python3", ["-c", "import sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGB').resize((int(sys.argv[3]), int(sys.argv[4])), Image.LANCZOS).save(sys.argv[2], 'WEBP', quality=84, method=6)", src, out, String(w), String(h)]);
still(shots[2], join(media, "poster-snip.webp"), 768, 480);
still(shots[2], join(media, "snip.webp"), 960, 600);
console.log("[snip-clip] wrote snip.mp4, snip.webp, poster-snip.webp");

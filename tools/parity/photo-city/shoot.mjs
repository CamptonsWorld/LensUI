// Photo City stills across one day (docs/plans/photo-city.md). Run build.mjs first.
// Env: PARITY_PLAYWRIGHT (path to playwright/index.mjs when not installed here), PHOTO_CITY_OUT (default ./shots), W, H, LAT, LON, DAY (YYYY-MM-DD, local noon picks the date).
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "out");
const shots = process.env.PHOTO_CITY_OUT || join(here, "shots");
await mkdir(shots, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".webp": "image/webp" };
const server = createServer(async (req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = join(root, p);
  if (!file.startsWith(root)) return res.writeHead(403).end();
  try {
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const { chromium } = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const W = Number(process.env.W || 1920), H = Number(process.env.H || 1080);
const lat = process.env.LAT || "51.5", lon = process.env.LON || "-0.1";
const day = process.env.DAY || "2026-06-21";
const times = (process.env.TIMES || "04:20,07:00,12:30,19:45,20:50,21:25,22:30,02:30").split(",");
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && errs.push(m.text()));
await page.goto(`${base}/index.html?lat=${lat}&lon=${lon}&weather=${process.env.WEATHER || "clear"}&iso=${day}T12:00:00Z`);
await page.waitForFunction(() => window.ready);
await page.waitForFunction(() => window.__photoReady === true, null, { timeout: 30000 });
for (const t of times) {
  const iso = `${day}T${t}:00Z`;
  const ms = await page.evaluate((i) => { const t0 = performance.now(); window.render(i); return performance.now() - t0; }, iso);
  await page.waitForTimeout(150);
  await page.screenshot({ path: join(shots, `city-${t.replace(":", "")}.png`) });
  console.log(iso, `${ms.toFixed(1)} ms`);
}
if (errs.length) console.log("console:", errs.join("\n"));
await browser.close();
server.close();

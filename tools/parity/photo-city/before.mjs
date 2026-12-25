// Before/after stills: the old pixel City Night (the painter, as previews draw it) beside the photo.
// Env as shoot.mjs; writes before-<time>.png into PHOTO_CITY_OUT.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "out");
const shots = process.env.PHOTO_CITY_OUT || join(here, "shots");
await mkdir(shots, { recursive: true });
const server = createServer(async (req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = join(root, p);
  if (!file.startsWith(root)) return res.writeHead(403).end();
  try {
    res.writeHead(200, { "content-type": { ".html": "text/html", ".js": "text/javascript" }[extname(file)] || "application/octet-stream" }).end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const { chromium } = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const browser = await chromium.launch();
const W = Number(process.env.W || 1920), H = Number(process.env.H || 1080);
const day = process.env.DAY || "2026-06-21";
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.goto(`http://127.0.0.1:${server.address().port}/index.html?preview=1&lat=${process.env.LAT || "51.5"}&lon=${process.env.LON || "-0.1"}&iso=${day}T12:00:00Z`);
await page.waitForFunction(() => window.ready);
for (const t of (process.env.TIMES || "12:30,20:50,22:30").split(",")) {
  await page.evaluate((i) => window.render(i), `${day}T${t}:00Z`);
  await page.waitForTimeout(100);
  await page.screenshot({ path: join(shots, `before-${t.replace(":", "")}.png`) });
}
await browser.close();
server.close();

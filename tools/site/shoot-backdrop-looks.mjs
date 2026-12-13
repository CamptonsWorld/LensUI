// Makes a still of every Backdrop Lab look (docs/media/backdrop/<id>.webp and looks.json). The home page
// shows these where the live Lab stays off: weak or software graphics, or after graphics were lost.
// Each is drawn by the Lab's own renderer from the look's starting state. Run after a site build:
//   node tools/site/build.mjs && node tools/site/shoot-backdrop-looks.mjs
// SITE_URL=http://127.0.0.1:8765 uses a server that is already up.
import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const site = resolve(here, "../../docs/site"), out = resolve(here, "../../docs/media/backdrop"), cache = join(here, ".cache/backdrop-looks");
await mkdir(out, { recursive: true }); await mkdir(cache, { recursive: true });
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
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
await page.goto(`${base}/live/app/backdrop.html?stills=1`);
await page.waitForFunction(() => window.__lensStill && window.__lensLooks, null, { timeout: 30000 });
const looks = await page.evaluate(() => window.__lensLooks);
for (const l of looks) {
  const url = await page.evaluate((id) => window.__lensStill(id, 640, 400), l.id);
  const png = join(cache, `${l.id}.png`);
  await writeFile(png, Buffer.from(url.split("base64,")[1], "base64"));
  execFileSync("python3", ["-c", "import sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2], 'WEBP', quality=78, method=6)", png, join(out, `${l.id}.webp`)]);
}
await browser.close(); server?.close();
await writeFile(join(out, "looks.json"), JSON.stringify(looks.map(({ id, name, family }) => ({ id, name, family })), null, 1) + "\n");
console.log(`[backdrop-looks] ${looks.length} looks in ${out}`);

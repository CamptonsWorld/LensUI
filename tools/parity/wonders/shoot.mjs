// Screenshots of the interactive wallpapers. Needs out/ (build.mjs).
//   node tools/parity/wonders/shoot.mjs [id[?query]] ...   (default: every wonder)
// Env: WONDERS_OUT (default tools/parity/wonders/shots), WONDERS_W / WONDERS_H (1600x900).
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const shots = process.env.WONDERS_OUT || join(here, "shots");
await mkdir(shots, { recursive: true });
const { chromium } = await import("playwright");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".webp": "image/webp" };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = join(here, path);
  if (!file.startsWith(here)) return res.writeHead(403).end();
  try {
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const W = Number(process.env.WONDERS_W || 1600), H = Number(process.env.WONDERS_H || 900);
const list = process.argv.slice(2);
let failed = 0;
for (const item of list) {
  const [id, query = ""] = item.split("?");
  const name = (process.env.WONDERS_NAME || id + (query ? "-" + query.replace(/[^a-z0-9.]+/gi, "_") : "")).slice(0, 90);
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const t0 = Date.now();
  await page.goto(`${base}/out/index.html?scene=${id}&${query}`);
  try {
    await page.waitForFunction(() => window.ready, null, { timeout: 240000 });
    await page.screenshot({ path: join(shots, `${name}.png`) });
    console.log(`${name}: ${Date.now() - t0} ms${errors.length ? "  ERR " + errors.join(" | ") : ""}`);
  } catch (e) {
    failed++;
    console.log(`${name}: FAILED ${errors.join(" | ")} ${e.message.split("\n")[0]}`);
  }
  await page.close();
}
await browser.close();
server.close();
process.exit(failed ? 1 : 0);

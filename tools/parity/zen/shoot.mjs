// Zen scenes screenshots and checks (docs/plans/zen-creator.md §Proof). Needs ./out (build.mjs).
// Fails on a page error, a scene that doesn't draw, or a blank (one-colour) frame.
// Env: PARITY_PLAYWRIGHT, ZEN_OUT (default ./shots), ZEN_UI=1 to also shoot the Studio tab.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const shots = process.env.ZEN_OUT || join(here, "shots");
await mkdir(shots, { recursive: true });
const { chromium } = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".svg": "image/svg+xml" };
const root = join(here, "out");
const server = createServer(async (req, res) => {
  const p = normalize(join(root, decodeURIComponent(new URL(req.url, "http://x").pathname)));
  if (!p.startsWith(root)) return res.writeHead(403).end();
  try {
    const body = await readFile(p.endsWith("/") || p === root ? join(root, "index.html") : p);
    res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const presets = (process.env.ZEN_PRESETS || "floating-isles,dusk-isles,night-isle,blossom-garden,snow-peaks,lagoon").split(",");
let failed = 0;
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
for (const id of presets) {
  for (const quality of (process.env.ZEN_QUALITY || "balanced").split(",")) {
    await page.goto(`${base}index.html?preset=${id}&quality=${quality}&t=6`);
    await page.waitForFunction(() => window.__zen?.ready, null, { timeout: 60000 });
    const info = await page.evaluate(() => window.__zen);
    const spread = await page.evaluate(() => {
      const c = document.querySelector("canvas");
      const s = document.createElement("canvas");
      s.width = 64;
      s.height = 36;
      const x = s.getContext("2d");
      x.drawImage(c, 0, 0, 64, 36);
      const d = x.getImageData(0, 0, 64, 36).data;
      let min = 255, max = 0;
      for (let i = 0; i < d.length; i += 4) {
        const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
        min = Math.min(min, l);
        max = Math.max(max, l);
      }
      return max - min;
    });
    const bad = info.error || spread < 20 || errors.length;
    if (bad) failed++;
    console.log(`[zen] ${id} ${quality}: ${bad ? "FAIL" : "ok"} triangles=${info.triangles} ms=${info.ms?.toFixed(1)} contrast=${spread.toFixed(0)}${info.error ? " " + info.error : ""}${errors.length ? " " + errors.join(" | ") : ""}`);
    errors.length = 0;
    await page.screenshot({ path: join(shots, `${id}-${quality}.png`) });
  }
}
if (process.env.ZEN_UI) {
  // Dark only: the harness has no theme provider, so a light pack only flips text colours.
  for (const preset of ["obsidian"]) {
    const p2 = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    p2.on("pageerror", (e) => (failed++, console.log(`[zen] ui error: ${e}`)));
    await p2.goto(`${base}index.html?ui=1&view=zen&preset=${preset}`);
    await p2.waitForFunction(() => window.__zen?.ready, null, { timeout: 60000 });
    await p2.waitForTimeout(1500);
    await p2.screenshot({ path: join(shots, `studio-${preset}.png`) });
    await p2.close();
  }
}
await browser.close();
server.close();
console.log(failed ? `[zen] ${failed} failed` : "[zen] all scenes drew");
process.exit(failed ? 1 : 0);

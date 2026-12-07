// Screenshots every Lens Apps scene in each preset, fails on page/console errors.
// Env: PARITY_CHROME (Chromium path), PARITY_PLAYWRIGHT (playwright module path), PARITY_OUT (copy shots there).
import { createServer } from "node:http";
import { readFile, mkdir, copyFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "out");
const shots = join(here, "shots");
await mkdir(shots, { recursive: true });
const pw = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
// A CommonJS build of playwright arrives as the default export.
const { chromium } = pw.chromium ? pw : pw.default;
const SCENES = { home: 1520, hover: 900, "popover-winget": 760, "popover-release": 760, run: 760, installing: 1000, setup: 820, detail: 1080, "detail-suite": 1080, search: 900, category: 760, settings: 900, library: 900, "library-empty": 760, "library-error": 760, "update-all": 900, "library-updated": 900, "detail-gallery": 1080, "detail-freeware": 1080, "detail-nopics": 900, "detail-appflowy": 1080, plugins: 900, "plugins-confirm": 760, "plugin-detail": 760, "plugins-search": 700, "library-plugins": 1300, overview: 860, games: 700, themes: 820, wallpapers: 840, embedded: 900, submit: 900, "showcase-2": 420, "showcase-3": 420, "showcase-4": 420, "showcase-5": 420 };
// The sectioned scenes are shot at 1180 px so the rail, the page and the Overview's right column all fit.
const WIDTHS = { submit: 1180, "showcase-2": 1180, "showcase-3": 1180, "showcase-4": 1180, "showcase-5": 1180, overview: 1180, games: 1180, themes: 1180, wallpapers: 1180, embedded: 1180 };
const PRESETS = (process.env.PARITY_PRESETS || "obsidian,alabaster-daylight").split(",");
// PARITY_SCENES=home,library shoots only those scenes.
const ONLY = process.env.PARITY_SCENES ? new Set(process.env.PARITY_SCENES.split(",")) : null;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".mp4": "video/mp4", ".webm": "video/webm" };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = join(here, path);
  if (!file.startsWith(out)) {
    if (process.env.PARITY_DEBUG) console.log("403", req.url);
    return res.writeHead(403).end();
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.PARITY_CHROME ? { executablePath: process.env.PARITY_CHROME } : {});
let failed = 0;
for (const preset of PRESETS) {
  for (const [scene, h] of Object.entries(SCENES)) {
    if (ONLY && !ONLY.has(scene)) continue;
    const page = await browser.newPage({ viewport: { width: Number(process.env.PARITY_WIDTH || WIDTHS[scene] || 1024), height: h }, deviceScaleFactor: 1 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && !/favicon/.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
    await page.goto(`${base}/out/harness.html?scene=${scene}&preset=${preset}`);
    await page.waitForTimeout(scene === "hover" ? 2900 : 1500);
    const name = `${preset}-${scene}.png`;
    // showcase-N: the Overview's showcase turned to slide N, shot on its own.
    const slide = /^showcase-(\d)$/.exec(scene);
    if (slide) {
      await page.locator(".la-show-dot").nth(Number(slide[1]) - 1).click();
      await page.mouse.move(1, 1);
      await page.waitForTimeout(700);
      await page.locator(".la-show").screenshot({ path: join(shots, name) });
    } else await page.screenshot({ path: join(shots, name), fullPage: true });
    if (process.env.PARITY_OUT) {
      await mkdir(process.env.PARITY_OUT, { recursive: true });
      await copyFile(join(shots, name), join(process.env.PARITY_OUT, name));
    }
    if (errors.length) failed++;
    console.log(`${errors.length ? "FAIL" : "ok  "} ${preset} ${scene}${errors.length ? "\n      " + errors.join("\n      ") : ""}`);
    await page.close();
  }
}
await browser.close();
server.close();
console.log(`[parity:apps] ${failed ? `${failed} scene(s) failed` : "all scenes rendered cleanly"}`);
process.exit(failed ? 1 : 0);

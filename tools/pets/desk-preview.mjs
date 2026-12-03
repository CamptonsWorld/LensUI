// Lens Pets desk preview: the real PetSurface (src/surfaces/PetSurface.tsx) on a fake desktop (a Dock along
// the bottom, a Top Bar, two windows), bundled with `bun build` and shot with Playwright at 2x.
//
//   node tools/pets/desk-preview.mjs [outDir]        (default /mnt/project-files/pets/)
//
// States: passive idle on the Dock's rim, lively walking on a window top, thinking, asking (Speech on, the
// bubble and the "Needs your OK" mark), and the pet's menu open. Each is saved as desk-<state>.png (a close-up
// around the pet) plus desk-overview.png (the whole fake desktop).
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const outDir = process.argv[2] || "/mnt/project-files/pets/";
mkdirSync(outDir, { recursive: true });

const VIEW = { width: 1280, height: 720 };
const WORLD = {
  label: "pet-main", width: VIEW.width, height: VIEW.height, scale: 2,
  work: { x: 0, y: 0, w: VIEW.width, h: VIEW.height },
  dock: { x: 390, y: 652, w: 500, h: 56 },
  topBar: { x: 0, y: 0, w: VIEW.width, h: 30 },
  windows: [{ x: 70, y: 170, w: 540, h: 380 }, { x: 700, y: 120, w: 500, h: 320 }],
};
const SETTINGS = {
  enabled: true, level: "passive", active: "biscuit", magicBody: true, pauseOnBattery: true,
  walkOn: { dock: true, topbar: true, windows: true }, zoom: 0, sounds: false, displays: "home", speech: false,
};

// ---------------------------------------------------------------- bundle
const build = mkdtempSync(join(tmpdir(), "lens-pet-desk-"));
execFileSync("bun", ["build", join(here, "desk-preview-entry.tsx"), "--outdir", build, "--target", "browser", "--format", "esm",
  "--define", "process.env.NODE_ENV=\"production\"", "--define", "__LENS_ADMIN__=false"], { cwd: root, stdio: "inherit" });
const css = existsSync(join(build, "desk-preview-entry.css")) ? '<link rel="stylesheet" href="desk-preview-entry.css">' : "";
writeFileSync(join(build, "index.html"), `<!doctype html><html><head><meta charset="utf-8">${css}
<style>
  #desk { position: fixed; inset: 0; background: #1d2430; overflow: hidden; font-family: "Segoe UI", system-ui, sans-serif; }
  #desk .win { position: absolute; background: #f4f4f5; border: 1px solid #d4d4d8; border-radius: 10px; overflow: hidden; }
  #desk .win .bar { height: 34px; background: #e4e4e7; display: flex; align-items: center; gap: 6px; padding: 0 12px; font-size: 12px; color: #3f3f46; }
  #desk .win .bar i { width: 11px; height: 11px; border-radius: 50%; background: #a1a1aa; display: inline-block; }
  #desk .win .bar span { margin-left: 8px; font-weight: 600; }
  #desk .topbar { position: absolute; background: #09090b; border-bottom: 1px solid rgb(255 255 255 / 0.1); }
  #desk .dock { position: absolute; background: #0b0b0e; border: 1px solid rgb(255 255 255 / 0.14); border-radius: 18px; }
</style></head><body><div id="desk"></div><div id="root"></div>
<script>window.__petWorld = ${JSON.stringify(WORLD)};</script>
<script type="module" src="desk-preview-entry.js"></script></body></html>`);

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  const p = join(build, decodeURIComponent((req.url || "/").split("?")[0]).replace(/^\/$/, "/index.html"));
  if (!p.startsWith(build) || !existsSync(p)) return void res.writeHead(404).end();
  res.writeHead(200, { "content-type": types[p.slice(p.lastIndexOf("."))] || "application/octet-stream" }).end(readFileSync(p));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/`;

// ---------------------------------------------------------------- shoot
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: 2 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto(url);
await page.waitForFunction(() => window.__pet?.ready);
await page.waitForTimeout(300);

const send = (event, payload) => page.evaluate(([e, p]) => window.__pet.emit(e, p), [event, payload]);
const lastHit = () => page.evaluate(() => window.__pet.hits[window.__pet.hits.length - 1] ?? null);
const settings = (extra) => send("pet://settings", { ...SETTINGS, ...extra });
const world = () => send("pet://world", WORLD);
const presence = (state, step) => page.evaluate(([s, st]) => window.__pet.emit("lens-magic:presence", { state: s, step: st, at: Date.now() }), [state, step]);

async function shot(name, around = true) {
  const h = await lastHit();
  const file = join(outDir, `desk-${name}.png`);
  if (around && h && h.w > 0) {
    const cx = h.x + h.w / 2, cy = h.y + h.h / 2;
    const w = 420, hh = 260;
    const x = Math.max(0, Math.min(VIEW.width - w, cx - w / 2)), y = Math.max(0, Math.min(VIEW.height - hh, cy - hh / 2 - 30));
    await page.screenshot({ path: file, clip: { x, y, width: w, height: hh } });
  } else await page.screenshot({ path: file });
  console.log(`[desk-preview] ${file}  hit ${h ? `${Math.round(h.x)},${Math.round(h.y)} ${h.w}x${h.h}${h.held ? " held" : ""}` : "none"}`);
  return h;
}

await settings({ level: "passive" });
await world();
await page.waitForTimeout(1500);
const idle = await shot("passive-dock");
await shot("overview", false);
if (!idle || Math.round(idle.y + idle.h) !== WORLD.dock.y) console.warn(`[desk-preview] expected the feet on the Dock rim (y ${WORLD.dock.y}), got ${idle && idle.y + idle.h}`);

// Lively: carry the pet onto the first window's top, let go, and wait until it walks.
await settings({ level: "lively" });
await page.waitForTimeout(200);
let h = await lastHit();
await page.mouse.move(h.x + h.w / 2, h.y + h.h / 2);
await page.mouse.down();
for (let i = 1; i <= 12; i++) await page.mouse.move(h.x + h.w / 2 + ((300 - h.x) * i) / 12, h.y + h.h / 2 + ((90 - h.y) * i) / 12);
await page.waitForTimeout(120);
const held = await lastHit();
if (!held?.held) console.warn("[desk-preview] the pet was not reported as held while dragged");
await page.mouse.up();
await page.waitForTimeout(900);
const landed = await lastHit();
if (Math.round(landed.y + landed.h) !== WORLD.windows[0].y) console.warn(`[desk-preview] expected to land on the window top (y ${WORLD.windows[0].y}), got ${landed.y + landed.h}`);
let walking = false;
for (let i = 0; i < 300 && !walking; i++) {
  const a = await lastHit();
  await page.waitForTimeout(70);
  const b = await lastHit();
  walking = a && b && Math.round(a.y + a.h) === WORLD.windows[0].y && Math.abs(b.x - a.x) >= 1;
}
await page.waitForTimeout(60);
if (!walking) console.warn("[desk-preview] the pet didn't walk within ~25 s; the shot shows it standing");
await shot("lively-window");

// Thinking, where it stands.
await presence("thinking", "Reading the page");
await page.waitForTimeout(700);
await shot("thinking");

// Asking, with Speech on: the bubble and the mark.
await settings({ level: "lively", speech: true });
await presence("waiting", "Snapping Edge to the left");
await page.waitForTimeout(700);
await shot("asking");

// The menu: a click on the pet (no drag), then the double-click window and the glide.
await presence("idle");
await settings({ level: "passive", speech: false });
await page.waitForTimeout(400);
h = await lastHit();
await page.mouse.click(h.x + h.w / 2, h.y + h.h / 2);
await page.waitForTimeout(280 + 600);
const menuHit = await shot("menu");
if (menuHit && (menuHit.w > 512 || menuHit.h > 512 || menuHit.w <= h.w)) console.warn(`[desk-preview] menu hit rect looks wrong: ${JSON.stringify(menuHit)}`);
const rows = await page.$$eval(".pet-menu-item", (els) => els.map((e) => e.textContent));
console.log(`[desk-preview] menu rows: ${rows.join(" | ")}`);

// Hidden: full screen draws nothing and clears the rect.
await send("pet://env", { fullscreen: true, game: false, locked: false, presenting: false, dnd: false, meeting: false, focus: false, onBattery: false, batterySaver: false, reducedMotion: false, idleMs: 0 });
await page.waitForTimeout(500);
const gone = await lastHit();
console.log(`[desk-preview] hidden: last hit ${JSON.stringify(gone)}`);

if (errors.length) console.warn(`[desk-preview] page errors:\n  ${errors.join("\n  ")}`);
await browser.close();
server.close();

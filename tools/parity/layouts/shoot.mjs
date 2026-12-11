// Desktop layouts and Liquid glass, as whole desks (docs/DESKTOP_LAYOUTS.md, docs/LIQUID_GLASS.md).
//
// For each case it draws a 1600×900 Lens desk from the real surfaces: the wallpaper, the Top Bar
// (when the layout has one), the Dock in the layout's style, Settings › Dock & Bar (the layout
// picker), Quick settings and a Lens Browser window with its window buttons. Liquid cases get the
// real glass still: src/themes/glass/liquid.ts is bundled and run in each page on the wallpaper
// picture, placed where that surface sits on the desk, exactly as the wallpaper window does it.
//
//   node tools/robust/build.mjs && node tools/parity/backdrop/build.mjs && node tools/parity/layouts/shoot.mjs
//   LAYOUTS_ONLY=liquid-dune,bevel-95   a subset;  LAYOUTS_OUT=<dir>
// Env: ROBUST_PLAYWRIGHT (path to a playwright module).
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { serve, launch, openSurface, setConfig } from "../../robust/lib.mjs";
import { lookConfig } from "../looks/config.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const shots = process.env.LAYOUTS_OUT || join(here, "shots");
mkdirSync(shots, { recursive: true });

const { build } = await import("esbuild");
const bundle = async (entry, name, opts = {}) => {
  const outfile = join(here, `out-${name}.js`);
  await build({ entryPoints: [join(root, entry)], bundle: true, outfile, logLevel: "warning", ...opts });
  return outfile;
};
const mod = async (entry, name) => import(pathToFileURL(await bundle(entry, name, { format: "esm" })).href + "?v=" + Date.now());
const { allPacks } = await mod("src/themes/packs.ts", "packs");
const { DESKTOP_LAYOUTS } = await mod("src/themes/layouts.ts", "layouts");
const { DOCK_STYLES } = await mod("src/dock/styles.ts", "styles");
// The glass still maker, as a page script (window.LensGlass).
const glassJs = readFileSync(await bundle("src/themes/glass/liquid.ts", "liquid", { format: "iife", globalName: "LensGlass" }), "utf8");

const CASES = [
  { id: "liquid-obsidian", pack: "obsidian", wall: "look-dune-dusk", layout: "lens", finish: "liquid" },
  { id: "liquid-dune", pack: "look-dune-studio", layout: "mac", finish: "liquid" },
  { id: "liquid-daylight", pack: "alabaster-daylight", wall: "look-meadow", layout: "mac", finish: "liquid" },
  { id: "liquid-frost-glass", pack: "look-frost-glass", layout: "linux", finish: "liquid" },
  { id: "liquid-off", pack: "obsidian", wall: "look-dune-dusk", layout: "lens", finish: "liquid", still: false },
  { id: "bevel-95", pack: "look-bevel-95", layout: "windows-classic" },
  { id: "meadow-blue", pack: "look-meadow-blue", layout: "windows-classic" },
  { id: "sky-glass", pack: "look-sky-glass", layout: "windows-classic" },
  { id: "silk-bloom", pack: "look-silk-bloom", layout: "windows" },
  { id: "gel-candy", pack: "look-gel-candy", layout: "mac" },
  { id: "quiet-hills", pack: "look-quiet-hills", layout: "linux" },
  { id: "ember-terminal", pack: "look-ember-terminal", layout: "linux-panel" },
];
const ONLY = (process.env.LAYOUTS_ONLY || "").split(",").filter(Boolean);
const cases = CASES.filter((c) => !ONLY.length || ONLY.includes(c.id));
const W = 1600, H = 900;

const robust = await serve();
const backdrop = await serve([join(root, "tools/parity/backdrop/out")]);
const browser = await launch();
const b64 = (buf) => `data:image/png;base64,${buf.toString("base64")}`;

/** The config a layout sets (src/themes/layouts.ts applyLayout), as the body of `(c) => …`. */
function layoutConfig(l) {
  const size = DOCK_STYLES.find((s) => s.id === l.dock.style)?.recommendedIconSize;
  return `c.topBar.enabled = ${l.topBar}; Object.assign(c.dock, ${JSON.stringify(l.dock)}); ${size ? `c.dock.iconSize = ${size};` : ""} Object.assign(c.windowControls, ${JSON.stringify(l.buttons)});`;
}

async function wallpaper(id, base) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  const page = await ctx.newPage();
  if (id) {
    await page.goto(`${backdrop.base}/index.html?scene=frame&id=${encodeURIComponent(id)}&w=${W}&h=${H}&t=4`);
    await page.waitForFunction(() => window.result, null, { timeout: 15000 }).catch(() => {});
  } else await page.setContent(`<body style="margin:0;background:${base}"></body>`);
  const buf = await page.screenshot();
  await ctx.close();
  return buf;
}

/** One surface wearing the case, as a transparent PNG; `at` is where it sits on the desk. */
async function surface(c, pack, layout, wall, name, { width, height, at, query = "", config = "", after } = {}) {
  const page = await openSurface(browser, robust.base, { surface: name, preset: pack.id, width, height, query, reducedMotion: true, fixedTime: "2026-12-01T16:20:00", settle: 700 });
  await setConfig(page, new Function("c", lookConfig(pack) + layoutConfig(layout) + `c.dock.finish = ${JSON.stringify(c.finish || "classic")}; c.dock.edge = "none";` + config));
  if (c.finish === "liquid" && c.still !== false) {
    // What the wallpaper window does (WallpaperSurface.tsx), with this window placed at `at` on the screen.
    await page.addScriptTag({ content: glassJs });
    await page.evaluate(async ({ src, at, W, H }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const still = window.LensGlass.makeGlassStill(img, { x: -at[0], y: -at[1], w: W, h: H });
      window.LensGlass.saveGlassStill(still);
      window.dispatchEvent(new Event("resize"));
    }, { src: b64(wall), at, W, H });
  }
  await page.waitForTimeout(350);
  if (after) await after(page);
  await page.waitForTimeout(150);
  const buf = await page.screenshot({ omitBackground: true });
  if (page.problems.errors.length) console.warn(`[layouts] ${c.id} ${name}:`, page.problems.errors.slice(0, 3).join(" | "));
  await page.context().close();
  return buf;
}

async function compose(path, html, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  await page.setContent(`<!doctype html><html><body style="margin:0;width:${width}px;height:${height}px;overflow:hidden;position:relative;background:#111">${html}</body></html>`);
  await page.waitForTimeout(100);
  const buf = await page.screenshot({ path });
  await ctx.close();
  return buf;
}

for (const c of cases) {
  const t0 = Date.now();
  const pack = allPacks().find((p) => p.id === c.pack);
  const layout = DESKTOP_LAYOUTS.find((l) => l.id === c.layout);
  if (!pack || !layout) throw new Error(`unknown pack or layout in ${c.id}`);
  const wall = await wallpaper(c.wall || pack.look?.wallpaper, pack.base || "#101014");
  const top = layout.topBar ? 34 : 0;
  const S = (name, at, size, extra = {}) => surface(c, pack, layout, wall, name, { width: size[0], height: size[1], at, ...extra });
  const [topbar, dock, settings, qs, win] = await Promise.all([
    layout.topBar ? S("topbar", [0, 0], [W, 34]) : null,
    S("dock", [0, H - 300], [W, 300]),
    S("settings", [40, top + 30], [700, 500], { after: async (pg) => { await pg.locator(".cc-nav-btn", { hasText: /Dock & Bar/ }).first().click().catch(() => {}); await pg.waitForTimeout(300); } }),
    S("quicksettings", [W - 360, top], [360, 420]),
    S("browser", [640, top + 440], [700, 340]),
  ]);
  const layer = (buf, x, y, w, h) => (buf ? `<img src="${b64(buf)}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px">` : "");
  await compose(join(shots, `${c.id}.png`),
    `<img src="${b64(wall)}" style="position:absolute;inset:0;width:${W}px;height:${H}px">` +
      layer(settings, 40, top + 30, 700, 500) +
      layer(win, 640, top + 440, 700, 340) +
      layer(qs, W - 360, top, 360, 420) +
      layer(dock, 0, H - 300, W, 300) +
      layer(topbar, 0, 0, W, 34),
    W, H);
  console.log(`[layouts] ${c.id} ${Date.now() - t0} ms`);
}
await browser.close();
robust.close();
backdrop.close();
console.log(`[layouts] ${cases.length} desks → ${shots}`);

// Draws the film's Lens shots from the real frontend (robust and parity harnesses), so the film
// shows today's Lens: every Dock style in the default Matte finish, the retro looks (Bevel 95,
// Gel Candy, Sky Glass, Phosphor) as whole desks, and the Linux Suite theme packs.
// Writes public/shots/*.webp (committed, so the film renders without the harnesses).
//
// From the repo root, once:  bun install && node tools/robust/build.mjs && node tools/parity/build.mjs && node tools/parity/backdrop/build.mjs
// Then:                      cd tools/media/films && npm run shoot
// Needs playwright resolvable from the repo (cloud: ln -s /opt/node-tools/node_modules/playwright* node_modules/).
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../../..");
const out = join(here, "../public/shots");
const tmp = join(tmpdir(), "lens-films-shoot");
mkdirSync(out, { recursive: true });
mkdirSync(tmp, { recursive: true });
const ffmpeg = (args) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "inherit" });
const webp = (png, file, width, q = 84) => ffmpeg(["-i", png, "-vf", `scale=${width}:-2:flags=lanczos`, "-c:v", "libwebp", "-quality", String(q), join(out, file)]);

// 1. Dock styles, default Matte finish, transparent, at 2x.
const { serve, launch, openSurface, setConfig } = await import(join(root, "tools/robust/lib.mjs"));
const src = readFileSync(join(root, "src/dock/styles.ts"), "utf8");
const STYLES = [...src.split("export const DOCK_STYLES")[1].split("];")[0].matchAll(/id: "([a-z]+)",\s*label: "([^"]+)"/g)].map((m) => [m[1], m[2]]);
const robust = await serve();
const browser = await launch();
for (const [style] of STYLES) {
  const page = await openSurface(browser, robust.base, { surface: "dock", width: 1280, height: 200, reducedMotion: true, fixedTime: "2026-12-07T09:41:00", settle: 900, deviceScaleFactor: 3 });
  await setConfig(page, new Function("c", `c.dock.style = ${JSON.stringify(style)}; c.dock.finish = "matte";`));
  await page.waitForTimeout(500);
  const png = join(tmp, `dock-${style}.png`);
  writeFileSync(png, await page.screenshot({ omitBackground: true }));
  await page.context().close();
  webp(png, `dock-${style}.webp`, 3840, 90);
  console.log("dock", style);
}
writeFileSync(join(out, "dock-styles.json"), JSON.stringify(STYLES));

// 2. Built-in looks and theme packs as whole 1080p desks: the look's wallpaper, Top Bar, Dock, Settings
// and a Lens app, each surface drawn by the real frontend at 1.25x so it stays crisp full screen.
const { loadLookPacks, lookConfig, lookDockConfig } = await import(join(root, "tools/parity/looks/config.mjs"));
const LOOKS = ["look-bevel-95", "look-gel-candy", "look-sky-glass", "look-phosphor", "look-neon-tiles", "look-frost-glass"];
const PACKS = ["catppuccin-mocha", "tokyo-night", "hyprland-neon", "gruvbox-warm"];
const lookPacks = (await loadLookPacks()).filter((p) => LOOKS.includes(p.id));
const packsSrc = await (async () => {
  const { build } = await import("esbuild");
  const f = join(tmp, "packs.mjs");
  await build({ entryPoints: [join(root, "src/themes/packs.ts")], bundle: true, format: "esm", outfile: f, logLevel: "error", external: ["react"] });
  return (await import(f)).THEME_PACKS;
})();
const themePacks = packsSrc.filter((p) => PACKS.includes(p.id));
const backdrop = await serve([join(root, "tools/parity/backdrop/out")]);
const b2 = await launch();
const VW = 1536, VH = 864, DPR = 1.25;
const b64 = (buf) => `data:image/png;base64,${buf.toString("base64")}`;
async function surf(pack, name, { width, height, query = "", config = "", after } = {}) {
  const page = await openSurface(b2, robust.base, { surface: name, preset: pack.id, width, height, query, reducedMotion: true, fixedTime: "2026-12-07T09:41:00", settle: 700, deviceScaleFactor: DPR });
  await setConfig(page, new Function("c", lookConfig(pack) + (pack.look ? lookDockConfig(pack) : 'c.dock.finish = "matte";') + config));
  await page.waitForTimeout(350);
  if (after) await after(page);
  await page.waitForTimeout(150);
  const buf = await page.screenshot({ omitBackground: true });
  await page.context().close();
  return buf;
}
async function wall(pack) {
  const id = pack.look?.wallpaper;
  if (!id) return null;
  const ctx = await b2.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DPR });
  const page = await ctx.newPage();
  await page.goto(`${backdrop.base}/index.html?scene=frame&id=${encodeURIComponent(id)}&w=${VW}&h=${VH}&t=4`);
  await page.waitForFunction(() => window.result, null, { timeout: 15000 }).catch(() => {});
  const buf = await page.screenshot();
  await ctx.close();
  return buf;
}
for (const pack of [...lookPacks, ...themePacks]) {
  const style = pack.dockStyle === "slim" ? "floating" : pack.dockStyle || "floating";
  const [w, topbar, dock, settings, app] = await Promise.all([
    wall(pack),
    surf(pack, "topbar", { width: VW, height: 34 }),
    surf(pack, "dock", { width: VW, height: 300, config: `c.dock.style = ${JSON.stringify(style)};` }),
    surf(pack, "settings", { width: 760, height: 500, after: async (pg) => { await pg.locator(".cc-nav-btn", { hasText: /Appearance/ }).first().click().catch(() => {}); await pg.waitForTimeout(300); } }),
    surf(pack, "coreapp", { width: 360, height: 470, query: "app=calculator" }),
  ]);
  const bg = w ? `<img src="${b64(w)}" style="position:absolute;inset:0;width:${VW}px;height:${VH}px">` : `<div style="position:absolute;inset:0;background:${pack.base}"></div>`;
  const L = (buf, x, y, ww, hh) => `<img src="${b64(buf)}" style="position:absolute;left:${x}px;top:${y}px;width:${ww}px;height:${hh}px">`;
  const ctx = await b2.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DPR });
  const page = await ctx.newPage();
  await page.setContent(`<body style="margin:0;width:${VW}px;height:${VH}px;overflow:hidden;position:relative">${bg}${L(settings, 120, 110, 760, 500)}${L(app, 940, 150, 360, 470)}${L(dock, 0, VH - 300, VW, 300)}${L(topbar, 0, 0, VW, 34)}</body>`);
  await page.waitForTimeout(150);
  const png = join(tmp, `desk-${pack.id}.png`);
  await page.screenshot({ path: png });
  await ctx.close();
  webp(png, `desk-${pack.id}.webp`, 1920, 88);
  console.log("desk", pack.id);
}
await b2.close();
backdrop.close();
console.log("shots →", out);
process.exit(0);

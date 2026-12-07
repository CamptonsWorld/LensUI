// The README and website showcase: stills of Lens's default look and two tours, all drawn from the
// real Lens frontend (robust harness + Lens Browser parity scenes) with the backend mocked.
//
//   docs/media/showcase/*.webp   stills: the default desk, Settings, Lens Browser views
//   docs/media/dock-tour.*       every Dock style, then every finish (mp4, gif, webp poster)
//   docs/media/browser-tour.*    Lens Browser layouts, tab styles, themes and tools
// Both tours are added to docs/media/clips.json, so tools/site/gen-readme.mjs can use them.
//
// Build first:
//   node tools/robust/build.mjs && node tools/parity/browser/build.mjs
//   PARITY_PRESETS=obsidian node tools/parity/browser/shoot.mjs      (the browser scenes it reads)
// Then:  node tools/media/showcase.mjs        (ROBUST_PLAYWRIGHT=<playwright module> in the cloud)
// Needs ffmpeg with libx264 and libwebp on PATH.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { serve, launch, openSurface, setConfig } from "../robust/lib.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const media = join(root, "docs/media");
const stills = join(media, "showcase");
const tmp = join(here, ".tmp/showcase");
const browserShots = join(root, "tools/parity/browser/shots");
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
mkdirSync(stills, { recursive: true });

const ffmpeg = (args) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: "inherit" });
const b64 = (buf, type = "png") => `data:image/${type};base64,${buf.toString("base64")}`;
const WALL = readFileSync(join(media, "looks/look-dune-dusk.webp"));
const TIME = "2026-12-07T09:41:00";

// Lists read from source, so the tour can't drift from what ships.
const src = (p) => readFileSync(join(root, p), "utf8");
const STYLES = [...src("src/dock/styles.ts").split("export const DOCK_STYLES")[1].split("];")[0].matchAll(/id: "([a-z]+)",\s*label: "([^"]+)"/g)].map((m) => [m[1], m[2]]);
const FINISHES = [...src("src/dock/finishes.ts").matchAll(/\{ id: "([a-z]+)", label: "([^"]+)", family: "([a-z]+)"/g)].map((m) => [m[1], m[2], m[3]]);

const robust = await serve();
const browser = await launch();

async function surface(name, { width, height, config, after, query = "", scale = 1 }) {
  const page = await openSurface(browser, robust.base, { surface: name, width, height, query, reducedMotion: true, fixedTime: TIME, settle: 900, deviceScaleFactor: scale });
  if (config) await setConfig(page, new Function("c", config));
  await page.waitForTimeout(350);
  if (after) await after(page);
  await page.waitForTimeout(200);
  const buf = await page.screenshot({ omitBackground: true });
  if (page.problems.errors.length) console.warn(`[showcase] ${name}:`, page.problems.errors.slice(0, 3).join(" | "));
  await page.context().close();
  return buf;
}

async function compose(path, html, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  await page.setContent(`<!doctype html><html><body style="margin:0;width:${width}px;height:${height}px;overflow:hidden;position:relative;background:#09090b;font:600 15px 'Segoe UI',system-ui,sans-serif">${html}</body></html>`);
  await page.waitForTimeout(120);
  const buf = await page.screenshot({ path });
  await ctx.close();
  return buf;
}
const toWebp = (png, out, width) => ffmpeg(["-i", png, "-vf", `scale=${width}:-2:flags=lanczos`, "-c:v", "libwebp", "-quality", "82", out]);
const layer = (buf, x, y, w, h, extra = "") => `<img src="${b64(buf)}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${extra}">`;
const wall = (w, h) => `<img src="${b64(WALL, "webp")}" style="position:absolute;inset:0;width:${w}px;height:${h}px;object-fit:cover">`;
// The label on each tour frame: a flat matte chip (DESIGN.md: 1px border, no shadow).
const chip = (kicker, name) =>
  `<div style="position:absolute;left:24px;top:22px;display:flex;gap:10px;align-items:baseline;padding:8px 14px;border-radius:10px;background:#0b0b0d;border:1px solid #2a2a30;color:#fafafa;font-size:17px"><span style="color:#a1a1aa;font-weight:500;font-size:14px">${kicker}</span>${name}</div>`;
const browserShot = (scene) => {
  const f = join(browserShots, `obsidian-${scene}.png`);
  if (!existsSync(f)) throw new Error(`missing ${f}: run PARITY_PRESETS=obsidian node tools/parity/browser/shoot.mjs first`);
  return readFileSync(f);
};

// ---- stills ----------------------------------------------------------------------------------
const W = 1440, H = 900;
const topbar = await surface("topbar", { width: W, height: 34 });
const dock = await surface("dock", { width: W, height: 300 });
const desk = await compose(join(tmp, "desk.png"),
  wall(W, H) +
    layer(browserShot("newtab-custom"), 150, 70, 1140, 681, "border-radius:12px;border:1px solid #2a2a30;box-sizing:border-box") +
    layer(dock, 0, H - 300, W, 300) +
    layer(topbar, 0, 0, W, 34),
  W, H);
toWebp(join(tmp, "desk.png"), join(stills, "desk-default.webp"), 1440);

const openTab = (label) => async (pg) => { await pg.locator(".cc-nav-btn", { hasText: label }).first().click().catch(() => {}); await pg.waitForTimeout(500); };
for (const [id, label] of [["settings-dock", /Dock & Bar/], ["settings-appearance", /Appearance/]]) {
  const buf = await surface("settings", { width: 1000, height: 680, after: openTab(label) });
  writeFileSync(join(tmp, `${id}.png`), buf);
  toWebp(join(tmp, `${id}.png`), join(stills, `${id}.webp`), 1000);
}
for (const scene of ["newtab-custom", "layout-sidebar", "newtab-glow", "customise", "split", "palette"]) {
  toWebp(join(browserShots, `obsidian-${scene}.png`), join(stills, `browser-${scene}.webp`), 1280);
}

// ---- tours -----------------------------------------------------------------------------------
async function tour(id, frames, { hold = 1.1, fade = 0.3, width }) {
  const dir = join(tmp, id);
  mkdirSync(dir, { recursive: true });
  const files = [];
  for (const [i, f] of frames.entries()) {
    const p = join(dir, `${String(i).padStart(2, "0")}.png`);
    await compose(p, f.html, f.w, f.h);
    files.push(p);
  }
  const inputs = files.flatMap((f) => ["-loop", "1", "-t", String(hold + fade), "-i", f]);
  let graph = "", last = "[0:v]";
  files.slice(1).forEach((_, i) => {
    graph += `${last}[${i + 1}:v]xfade=transition=fade:duration=${fade}:offset=${((i + 1) * hold + i * fade).toFixed(2)}[x${i}];`;
    last = `[x${i}]`;
  });
  const total = files.length * hold + (files.length - 1) * fade + fade;
  const mp4 = join(media, `${id}.mp4`), gif = join(media, `${id}.gif`), poster = join(media, `${id}.webp`);
  ffmpeg([...inputs, "-filter_complex", `${graph}${last}fps=30,scale=${width}:-2:flags=lanczos,format=yuv420p[out]`, "-map", "[out]", "-t", total.toFixed(2), "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-movflags", "+faststart", "-an", mp4]);
  for (const [gw, fps] of [[720, 10], [640, 8], [560, 8], [480, 6]]) {
    ffmpeg(["-i", mp4, "-vf", `fps=${fps},scale=${gw}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, gif]);
    if (statSync(gif).size <= 2.5 * 1024 * 1024) break;
  }
  ffmpeg(["-i", files[0], "-vf", `scale=${Math.min(width, 960)}:-2`, "-c:v", "libwebp", "-quality", "75", poster]);
  return { seconds: +total.toFixed(1), mp4: statSync(mp4).size, gif: statSync(gif).size, poster: statSync(poster).size };
}

// Dock: each style in the default Matte finish, then each finish on the Floating Dock. Drawn at
// 2x on a narrow desk so the Dock fills the frame.
const DW = 1640, DH = 380;
const dockFrames = [];
const dockFrame = async (config, kicker, name) => {
  const buf = await surface("dock", { width: DW / 2, height: DH / 2, config, scale: 2 });
  dockFrames.push({ w: DW, h: DH, html: `<img src="${b64(WALL, "webp")}" style="position:absolute;left:0;bottom:0;width:${DW}px;height:${Math.round((DW * 9) / 16)}px;object-fit:cover">${layer(buf, 0, 0, DW, DH)}${chip(kicker, name).replace("font-size:17px", "font-size:26px").replace("font-size:14px", "font-size:21px")}` });
};
for (const [style, label] of STYLES) await dockFrame(`c.dock.style = ${JSON.stringify(style)}; c.dock.finish = "matte";`, "Style", label);
const FAMILY = { everyday: "Everyday", glass: "Glass", bold: "Bold", materials: "Materials" };
for (const [finish, label, family] of FINISHES) await dockFrame(`c.dock.style = "floating"; c.dock.finish = ${JSON.stringify(finish)};`, `${FAMILY[family]} finish`, label);

// Lens Browser: layouts, tab styles, looks, then tools.
const BROWSER = [
  ["layout-lens", "Layout", "Lens (default)"], ["layout-top", "Layout", "Tabs on top"], ["layout-side", "Layout", "Side tabs"], ["layout-sidebar", "Layout", "Sidebar"], ["layout-compact", "Layout", "Compact"], ["layout-rail", "Layout", "Icon rail"],
  ["tabs-curved", "Tab style", "Curved"], ["tabs-joined", "Tab style", "Joined"], ["tabs-compact", "Tab style", "Compact"], ["tabs-dynamic", "Tab style", "Dynamic"],
  ["newtab-custom", "New tab", "Clock, note and your sites"], ["newtab-aurora", "Theme", "Aurora"], ["newtab-paper", "Theme", "Paper"], ["newtab-glow", "Moving backdrop", "Glow"], ["setup-theme", "Themes", "Twelve built in"], ["customise", "Make it yours", "Every colour"],
  ["palette", "Tool", "Command palette"], ["split", "Tool", "Split view"], ["reader", "Tool", "Reader"], ["agent", "Lens Magic", "Lens does a task for you"],
];
const BW = 1440, BH = 860;
const browserFrames = BROWSER.map(([scene, kicker, name]) => ({ w: BW, h: BH, html: layer(browserShot(scene), 0, 0, BW, BH) + chip(kicker, name).replace("left:24px;top:22px", "right:24px;bottom:22px") }));

const results = {
  "dock-tour": { title: `Every Dock style and finish: ${STYLES.length} styles, ${FINISHES.length} finishes`, ...(await tour("dock-tour", dockFrames, { hold: 0.9, fade: 0.25, width: 1280 })) },
  "browser-tour": { title: "Lens Browser: layouts, tab styles, themes and tools", ...(await tour("browser-tour", browserFrames, { hold: 1.5, fade: 0.3, width: 1280 })) },
};

// Add the tours to clips.json (replacing earlier runs), so the README and site can use them.
const clipsPath = join(media, "clips.json");
const clips = JSON.parse(readFileSync(clipsPath, "utf8")).filter((c) => !results[c.id]);
for (const [id, r] of Object.entries(results)) clips.push({ id, title: r.title, gallery: "showcase", kind: "frames", seconds: r.seconds, mp4: r.mp4, gif: r.gif, poster: r.poster });
writeFileSync(clipsPath, JSON.stringify(clips, null, 2) + "\n");

await browser.close();
robust.close();
for (const [id, r] of Object.entries(results)) console.log(`[showcase] ${id} ${r.seconds}s  gif ${Math.round(r.gif / 1024)} KB  mp4 ${Math.round(r.mp4 / 1024)} KB`);
console.log(`[showcase] stills → ${stills}`);

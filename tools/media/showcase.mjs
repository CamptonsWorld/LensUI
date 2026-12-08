// The README and website showcase: stills of Lens's default look and two tours, all drawn from the
// real Lens frontend (robust harness + Lens Browser parity scenes) with the backend mocked.
//
//   docs/media/showcase/*.webp   stills: the default desk, Settings, Lens Browser views
//   docs/media/dock-tour.*       hover, quick looks, every Dock style, finish and rim, finer settings
//   docs/media/browser-tour.*    Lens Browser layouts, tab styles, themes, a moving backdrop, tools
//   docs/media/pointer-tour.*    all six pointer families, light and dark (drawn by the Windows code)
//   docs/media/showcase/mobile.webp  Lens Mobile on four tabs
// Every reel follows docs/media/GIF_STANDARD.md (tools/media/lib/reel.mjs).
// Both tours are added to docs/media/clips.json, so tools/site/gen-readme.mjs can use them.
//
// Build first:
//   node tools/robust/build.mjs && node tools/parity/browser/build.mjs
//   PARITY_PRESETS=obsidian node tools/parity/browser/shoot.mjs      (the browser scenes it reads)
//   node tools/site/build.mjs                                         (Lens Mobile reads docs/site/mobile)
// Then:  node tools/media/showcase.mjs        (ROBUST_PLAYWRIGHT=<playwright module> in the cloud)
// Needs ffmpeg with libx264 and libwebp, and rustc (for the pointers), on PATH.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { serve, launch, openSurface, setConfig } from "../robust/lib.mjs";
import { encodeReel, still, sequence } from "./lib/reel.mjs";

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

// ---- reels (docs/media/GIF_STANDARD.md) -------------------------------------------------------
const shot = (name) => join(tmp, `${name}.png`);
const FAMILY = { everyday: "Everyday", glass: "Glass", bold: "Bold", materials: "Materials" };
const PRESETS = [...src("src/dock/presets.ts").matchAll(/\{ id: "([a-z]+)", label: "([^"]+)", line: "([^"]+)", style: "([a-z]+)", finish: "([a-z]+)", edge: "([a-z]+)" \}/g)].map((m) => ({ id: m[1], label: m[2], line: m[3], style: m[4], finish: m[5], edge: m[6] }));
const EDGES = [...src("src/dock/finishes.ts").split("DOCK_EDGES")[1].matchAll(/\{ id: "([a-z]+)", label: "([^"]+)"/g)].map((m) => [m[1], m[2]]).filter(([id]) => id !== "none");
const CHIP_CSS = "position:fixed;z-index:2147483647;display:flex;gap:8px;align-items:baseline;padding:6px 12px;border-radius:9px;background:#0b0b0d;border:1px solid #2a2a30;color:#fafafa;font:600 14px 'Segoe UI',system-ui,sans-serif;white-space:nowrap";
/** Puts the wallpaper behind a transparent surface and a label chip over it, inside the page itself. */
async function dress(page, { wall = true, chipAt = "left:12px;top:10px" } = {}) {
  await page.evaluate(({ wallUrl, css }) => {
    if (wallUrl) {
      const d = document.createElement("div");
      d.style.cssText = `position:fixed;inset:0;z-index:-1;pointer-events:none;background:url(${wallUrl}) center bottom / cover`;
      document.body.prepend(d);
      document.documentElement.style.background = "#09090b";
    }
    const c = document.createElement("div");
    c.id = "sc-chip";
    c.style.cssText = css;
    document.body.append(c);
  }, { wallUrl: wall ? b64(WALL, "webp") : null, css: `${CHIP_CSS};${chipAt}` });
}
const label = (page, kicker, name) => page.evaluate(([k, n]) => { document.getElementById("sc-chip").innerHTML = `<span style="color:#a1a1aa;font-weight:500;font-size:12.5px">${k}</span>${n}`; }, [kicker, name]);

// Dock: hover, quick looks, every style, every finish, every rim, then the finer settings. One live
// page at 2x, re-dressed between frames, so each frame is the real Dock and the hover is real.
async function dockReel() {
  const page = await openSurface(browser, robust.base, { surface: "dock", width: 620, height: 170, reducedMotion: false, fixedTime: TIME, settle: 900, deviceScaleFactor: 2 });
  await dress(page);
  // The window card that opens on a long hover would cover the sweep; the reel is about the Dock itself.
  await page.addStyleTag({ content: ".dock-hover-card { display: none !important; }" });
  const clips = [];
  let n = 0;
  const frame = async (config, kicker, name, hold = 1.0) => {
    await setConfig(page, new Function("c", `c.dock.magnification = "off"; c.dock.showLabels = false; c.dock.iconSpacing = "normal"; c.dock.indicator = "line"; c.dock.iconSizes = {}; c.dock.edge = "none"; ${config}`));
    await label(page, kicker, name);
    await page.mouse.move(2, 2);
    await page.waitForTimeout(420);
    const f = shot(`dock-${String(n++).padStart(3, "0")}`);
    await page.screenshot({ path: f });
    clips.push(still(f, hold));
  };
  // 1. The real hover: magnification follows the pointer across the Dock.
  await setConfig(page, (c) => { c.dock.style = "floating"; c.dock.finish = "matte"; c.dock.magnification = "classic"; c.dock.magnificationRange = 2; });
  await label(page, "Hover", "Magnification");
  await page.waitForTimeout(500);
  const items = page.locator(".dock-item-wrap");
  const count = await items.count();
  const box = async (i) => { const b = await items.nth(i).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const [a, z] = [await box(0), await box(count - 1)];
  const seq = [];
  const steps = 60;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    await page.mouse.move(a[0] - 30 + (z[0] - a[0] + 60) * e, a[1] + 4);
    await page.waitForTimeout(28);
    const f = shot(`dock-hover-${String(i).padStart(3, "0")}`);
    await page.screenshot({ path: f });
    seq.push(f);
  }
  clips.push(sequence(seq, 30));
  // 2. Quick looks, 3. styles, 4. finishes, 5. rims, 6. finer settings.
  for (const p of PRESETS) await frame(`c.dock.style = "${p.style}"; c.dock.finish = "${p.finish}"; c.dock.edge = "${p.edge}";`, "Quick look", p.label, 1.2);
  for (const [style, name] of STYLES) await frame(`c.dock.style = "${style}"; c.dock.finish = "matte";`, "Style", name);
  for (const [finish, name, family] of FINISHES) await frame(`c.dock.style = "floating"; c.dock.finish = "${finish}";`, `${FAMILY[family]} finish`, name, 0.8);
  for (const [edge, name] of EDGES) await frame(`c.dock.style = "floating"; c.dock.finish = "slate"; c.dock.edge = "${edge}";`, "Rim", name, 0.9);
  await frame(`c.dock.style = "floating"; c.dock.finish = "matte"; c.dock.showLabels = true;`, "Labels", "App names");
  await frame(`c.dock.style = "floating"; c.dock.finish = "matte"; c.dock.iconSpacing = "roomy"; c.dock.iconSizes = { floating: 52 };`, "Size", "Bigger icons, roomy spacing");
  await frame(`c.dock.style = "floating"; c.dock.finish = "matte"; c.dock.indicator = "dot";`, "Running apps", "Dot");
  await frame(`c.dock.style = "floating"; c.dock.finish = "matte";`, "Default", "Floating and Matte", 1.4);
  if (page.problems.errors.length) console.warn("[showcase] dock:", page.problems.errors.slice(0, 3).join(" | "));
  await page.context().close();
  return clips;
}

// Lens Browser: layouts, tab styles, looks (with a moving backdrop, really moving), then tools.
const BROWSER_LAYOUTS = [
  ["layout-lens", "Layout", "Lens (default)"], ["layout-top", "Layout", "Tabs on top"], ["layout-side", "Layout", "Side tabs"], ["layout-sidebar", "Layout", "Sidebar"], ["layout-compact", "Layout", "Compact"], ["layout-rail", "Layout", "Icon rail"],
  ["tabs-curved", "Tab style", "Curved"], ["tabs-joined", "Tab style", "Joined"], ["tabs-compact", "Tab style", "Compact"], ["tabs-dynamic", "Tab style", "Dynamic"], ["customise", "Make it yours", "Every colour"],
];
const BROWSER_LOOKS = [
  ["newtab-custom", "New tab", "Clock, note and your sites"], ["newtab-aurora", "Theme", "Aurora"], ["newtab-paper", "Theme", "Paper"], "drift", ["setup-theme", "Themes", "Twelve built in"],
  ["palette", "Tool", "Command palette"], ["split", "Tool", "Split view"], ["reader", "Tool", "Reader"], ["agent", "Lens Magic", "Lens does a task for you"],
];
async function browserReel(BROWSER) {
  const BW = 1440, BH = 860;
  const chipHtml = (k, n) => `<div style="${CHIP_CSS.replace("position:fixed", "position:absolute")};right:22px;bottom:20px;font-size:17px;padding:8px 14px"><span style="color:#a1a1aa;font-weight:500;font-size:14px">${k}</span>${n}</div>`;
  const parity = await serve([join(root, "tools/parity/browser")]);
  const clips = [];
  for (const [i, item] of BROWSER.entries()) {
    if (item === "drift") {
      // A moving backdrop: the real new tab with its animation stepped frame by frame (sped up 8x).
      const ctx = await browser.newContext({ viewport: { width: BW, height: BH } });
      const page = await ctx.newPage();
      await page.goto(`${parity.base}/out/harness.html?scene=newtab-drift&preset=obsidian`);
      await page.waitForTimeout(1500);
      await dress(page, { wall: false, chipAt: "right:22px;bottom:20px;font-size:17px;padding:8px 14px" });
      await label(page, "Moving backdrop", "Drift");
      const seq = [];
      for (let k = 0; k < 40; k++) {
        await page.addStyleTag({ content: `.lb-newtab[data-backdrop]::before { animation-play-state: paused !important; animation-delay: -${(k * 1.2).toFixed(2)}s !important; }` });
        await page.waitForTimeout(16);
        const f = shot(`browser-drift-${String(k).padStart(3, "0")}`);
        await page.screenshot({ path: f });
        seq.push(f);
      }
      clips.push(sequence(seq, 30));
      await ctx.close();
      continue;
    }
    const [scene, k, n] = item;
    const f = shot(`browser-${scene}`);
    await compose(f, layer(browserShot(scene), 0, 0, BW, BH) + chipHtml(k, n), BW, BH);
    clips.push(still(f, 1.5));
  }
  parity.close();
  return clips;
}

// Pointers: all six families, light and dark, drawn by the same code Windows gets
// (tools/media/cursors/render.rs → src-tauri/src/win_cursors.rs). The busy pointer spins.
async function pointerReel() {
  const cdir = join(tmp, "cursors");
  execFileSync("rustc", ["--edition", "2021", "--cfg", "lens_standalone", "-O", join(here, "cursors/render.rs"), "-o", join(tmp, "render-cursors")], { stdio: "inherit" });
  execFileSync(join(tmp, "render-cursors"), [cdir], { stdio: "inherit" });
  const FAMS = [...src("src/cursors/types.ts").matchAll(/\{ id: "([a-z]+)", label: "([^"]+)", blurb: "([^"]+)" \}/g)].map((m) => [m[1], m[2], m[3]]);
  const ROLES = [["arrow", "Arrow"], ["hand", "Link"], ["ibeam", "Text"], ["wait", "Busy"], ["move", "Move"], ["no", "Not allowed"]];
  const png = (name) => b64(readFileSync(join(cdir, `${name}.png`)));
  const W2 = 1280, H2 = 720;
  const clips = [];
  for (const [fam, name, blurb] of FAMS) {
    const seq = [];
    for (let k = 0; k < 24; k++) {
      const row = (tone, bg, fg) => `<div style="display:flex;justify-content:space-around;align-items:center;padding:26px 30px 18px;background:${bg}">${ROLES.map(([r, lbl]) => `<div style="display:grid;justify-items:center;gap:10px;width:120px"><img src="${png(r === "wait" ? `${fam}-${tone}-wait-${String(k % 12).padStart(2, "0")}` : `${fam}-${tone}-${r}`)}" style="width:96px;height:96px;image-rendering:${fam === "retro" ? "pixelated" : "auto"}"><span style="color:${fg};font:500 14px 'Segoe UI',system-ui,sans-serif">${lbl}</span></div>`).join("")}</div>`;
      const f = shot(`ptr-${fam}-${String(k).padStart(2, "0")}`);
      await compose(f,
        wall(W2, H2) +
          `<div style="position:absolute;left:120px;right:120px;top:200px;border:1px solid #2a2a30;border-radius:18px;overflow:hidden;background:#0b0b0d">` +
          `<div style="padding:22px 30px 16px;display:flex;align-items:baseline;gap:14px;color:#fafafa"><b style="font:700 28px 'Segoe UI',system-ui,sans-serif">${name}</b><span style="color:#a1a1aa;font:500 17px 'Segoe UI',system-ui,sans-serif">${blurb}</span></div>` +
          row("dark", "#e9e9ec", "#3f3f46") + row("light", "#131316", "#a1a1aa") + `</div>` +
          `<div style="${CHIP_CSS.replace("position:fixed", "position:absolute")};left:24px;bottom:22px;font-size:16px;padding:8px 14px"><span style="color:#a1a1aa;font-weight:500;font-size:13px">Pointer family</span>${FAMS.findIndex((x) => x[0] === fam) + 1} of ${FAMS.length}</div>`,
        W2, H2);
      seq.push(f);
    }
    clips.push(sequence(seq, 15));
  }
  return clips;
}

const reels = {
  "dock-tour": { title: `Every Dock style, finish and rim: ${STYLES.length} styles, ${FINISHES.length} finishes, ${EDGES.length} rims`, clips: await dockReel() },
  "browser-tour": { title: "Lens Browser: six layouts, tab styles and your colours", clips: await browserReel(BROWSER_LAYOUTS) },
  "browser-looks": { title: "Lens Browser: new tab, themes, a moving backdrop and the built-in tools", clips: await browserReel(BROWSER_LOOKS) },
  "pointer-tour": { title: "All six pointer families, light and dark", clips: await pointerReel() },
};
const results = {};
for (const [id, r] of Object.entries(reels)) results[id] = { title: r.title, ...encodeReel({ id, clips: r.clips, outDir: media, tmp }) };

// Lens Mobile: the real phone page (from the built site, docs/site/mobile) on four tabs.
{
  const site = await serve([join(root, "docs/site")]);
  const phones = [];
  for (const tab of ["desk", "agents", "apps", "remote"]) {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(`${site.base}/mobile/index.html`);
    await page.waitForTimeout(1200);
    await page.evaluate((t) => window.__lensMobile?.setTab(t), tab);
    await page.waitForTimeout(1000);
    phones.push(await page.screenshot());
    await ctx.close();
  }
  site.close();
  const MW = 1800, MH = 1000, pw = 360, ph = Math.round((pw * 852) / 393), gap = (MW - 4 * pw) / 5;
  await compose(shot("mobile"), wall(MW, MH) + phones.map((buf, i) => `<div style="position:absolute;left:${Math.round(gap + i * (pw + gap)) - 9}px;top:${Math.round((MH - ph) / 2) - 9}px;padding:8px;border-radius:52px;background:#0b0b0d;border:1px solid #2a2a30">${layer(buf, 0, 0, pw, ph, "position:static;display:block;border-radius:44px")}</div>`).join(""), MW, MH);
  toWebp(shot("mobile"), join(stills, "mobile.webp"), 1600);
}

// Add the tours to clips.json (replacing earlier runs), so the README and site can use them.
const clipsPath = join(media, "clips.json");
const clips = JSON.parse(readFileSync(clipsPath, "utf8")).filter((c) => !results[c.id]);
for (const [id, r] of Object.entries(results)) clips.push({ id, title: r.title, gallery: "showcase", kind: "reel", seconds: r.seconds, mp4: r.mp4, gif: r.gif, poster: r.poster });
writeFileSync(clipsPath, JSON.stringify(clips, null, 2) + "\n");

await browser.close();
robust.close();
for (const [id, r] of Object.entries(results)) console.log(`[showcase] ${id} ${r.seconds}s  gif ${Math.round(r.gif / 1024)} KB at ${r.gifWidth}px ${r.gifFps} fps  mp4 ${Math.round(r.mp4 / 1024)} KB`);
console.log(`[showcase] stills → ${stills}`);

// No seam while a Dock pop-out moves (DESIGN.md §5.0.2). Campton saw a white line between the Dock
// and Settings / the search shelf while they unfolded and when clicking fast; the end-state check in
// dock-layout.mjs never saw it because it only looks once everything has settled. This slows every
// animation 10× and checks each frame while opening, closing and toggling fast:
//   - search: the strip across the shelf/Dock joint shows no line (same test as dock-layout's seam);
//   - Settings on the Dock: the Dock's own top rows (under Settings' bottom edge) stay its fill, no
//     border or highlight line, from the moment Settings shows until it has folded away.
//
//   node tools/robust/build.mjs && node tools/robust/dock-seam-motion.mjs
import { serve, launch, openSurface } from "./lib.mjs";

const RATE = 0.1;
const server = await serve();
const browser = await launch();
const decoder = await (await browser.newContext()).newPage();
const fails = [];

async function pixels(page, clip) {
  const png = (await page.screenshot({ clip })).toString("base64");
  return decoder.evaluate(async (b64) => {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = "data:image/png;base64," + b64; });
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const x = c.getContext("2d"); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, img.width, img.height).data;
    const out = [];
    for (let i = 0; i < d.length; i += 4) out.push([d[i], d[i + 1], d[i + 2]]);
    return { w: img.width, h: img.height, px: out };
  }, png);
}
const diff = (a, b) => Math.max(...[0, 1, 2].map((k) => Math.abs(a[k] - b[k])));

async function slow(page) {
  const c = await page.context().newCDPSession(page);
  await c.send("Animation.enable");
  await c.send("Animation.setPlaybackRate", { playbackRate: RATE });
}

/** Search: a 1 px column across the joint, 4 px either side, at three points along it. */
async function searchFrame(page, tag) {
  const g = await page.evaluate(() => {
    const p = document.querySelector(".dock-pill")?.getBoundingClientRect();
    const d = document.querySelector(".dock-launcher-drawer:not(.is-closing)")?.getBoundingClientRect();
    if (!p || !d || d.height < 20) return null;
    const lo = Math.max(p.left, d.left) + 16, hi = Math.min(p.right, d.right) - 16;
    return { at: Math.round(p.top), xs: [lo, (lo + hi) / 2, hi].map(Math.round) };
  });
  if (!g) return;
  for (const x of g.xs) {
    const { px } = await pixels(page, { x, y: g.at - 4, width: 1, height: 9 });
    // Only judge a joint the shelf already covers: its row above must be the shelf, not the desktop.
    const ends = [px[0], px[1], px[7], px[8]];
    const avg = [0, 1, 2].map((k) => ends.reduce((a, p) => a + p[k], 0) / ends.length);
    const worst = Math.max(...px.slice(2, -2).map((p) => diff(p, avg)));
    if (worst > 12 && diff(px[0], px[8]) <= 12) fails.push(`${tag}: line at the shelf/Dock joint (x ${x}, ${worst} off the fill)${process.env.SEAM_DEBUG ? " " + px.map((p) => p[0]).join(",") : ""}`);
  }
}

/** Settings on the Dock: the Dock's top row against its fill a few rows down, along the middle. */
async function settingsFrame(page, tag) {
  const g = await page.evaluate(() => {
    const p = document.querySelector(".dock-pill")?.getBoundingClientRect();
    return p && { x: Math.round(p.left + 40), w: Math.round(p.width - 80), y: Math.round(p.top) };
  });
  if (!g) return;
  const { w, px } = await pixels(page, { x: g.x, y: g.y, width: g.w, height: 6 });
  let worst = 0;
  for (let x = 0; x < w; x += 7) worst = Math.max(worst, diff(px[x], px[5 * w + x]), diff(px[w + x], px[5 * w + x]));
  if (worst > 12) fails.push(`${tag}: line along the Dock's top edge under Settings (${worst} off the fill)`);
}

for (const [preset, scheme] of [["obsidian", "dark"], ["alabaster-daylight", "light"]]) {
  for (const style of ["floating", "unified", "taskbar"]) {
    // ---- search shelf ----
    const page = await openSurface(browser, server.base, { surface: "dock", preset, colorScheme: scheme, width: 1600, height: 760, settle: 900 });
    await page.evaluate((style) => { const c = JSON.parse(JSON.stringify(window.__lensConfig())); c.dock.style = style; c.dock.autoHide = false; window.__lensSetConfig(c); window.__lensEmit("lens://config-updated", c); }, style);
    await page.waitForTimeout(500);
    await slow(page);
    const glass = page.locator(".dock-search-mag-btn").first();
    const frames = async (tag, ms) => { const end = Date.now() + ms; let i = 0; while (Date.now() < end) await searchFrame(page, `${preset} ${style} search ${tag} f${i++}`); };
    await glass.click(); await page.mouse.move(2, 2);
    await frames("opening", 4000);
    await glass.click(); await page.mouse.move(2, 2);
    await frames("closing", 2500);
    for (let i = 0; i < 5; i++) { await glass.click(); await page.waitForTimeout(90); }
    await page.mouse.move(2, 2);
    await frames("fast toggles", 4000);
    await page.context().close();

    // ---- Settings joined to the Dock (the Dock's side of the joint) ----
    if (style === "taskbar") continue; // the Taskbar style opens Settings like the Start menu, not joined
    const dock = await openSurface(browser, server.base, { surface: "dock", preset, colorScheme: scheme, width: 1600, height: 200, settle: 900 });
    await dock.evaluate((style) => { const c = JSON.parse(JSON.stringify(window.__lensConfig())); c.dock.style = style; c.dock.autoHide = false; window.__lensSetConfig(c); window.__lensEmit("lens://config-updated", c); }, style);
    await dock.waitForTimeout(500);
    await slow(dock);
    // Settings' real close glide is --lens-dur-close; the Dock holds the joint that long (a timer, so
    // stretch the token to cover the slowed frames below).
    await dock.evaluate(() => document.documentElement.style.setProperty("--lens-dur-close", "2000ms"));
    const set = (on) => dock.evaluate((on) => { window.__lensVisible = { settings: on }; window.__lensEmit("lens://settings-open", on); }, on);
    const sframes = async (tag, ms) => { const end = Date.now() + ms; let i = 0; while (Date.now() < end) await settingsFrame(dock, `${preset} ${style} Settings ${tag} f${i++}`); };
    await set(true);
    await sframes("opening", 3000);
    // Closing: Settings folds away over --lens-dur-close (2 s at this rate); the joint must hold meanwhile.
    await set(false);
    await sframes("closing", 1800);
    for (let i = 0; i < 6; i++) { await set(i % 2 === 0); await dock.waitForTimeout(80); }
    await set(true);
    await sframes("fast toggles", 2500);
    await dock.context().close();
  }
}
await browser.close();
server.close();
if (fails.length) {
  console.log(`[dock-seam-motion] ${fails.length} frame(s) with a seam:\n  ${fails.join("\n  ")}`);
  process.exit(1);
}
console.log("[dock-seam-motion] no seam in any frame: search and Settings, opening, closing and fast toggles, dark and light");

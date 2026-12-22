// Screenshots the Lens orb at the top left (docs/plans/lens-menu.md): the Top Bar, the Lens menu
// (and with Restart armed), and the Dashboard it opens, in a dark and a light theme. Fails on page
// errors or missing parts. Run after `node tools/parity/build.mjs`.
// Output: tools/parity/lensmenu/shots (or $LENSMENU_SHOTS).
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "out");
const shots = process.env.LENSMENU_SHOTS || join(here, "shots");
await mkdir(shots, { recursive: true });
const { chromium } = await import(process.env.ROBUST_PLAYWRIGHT || "playwright");

const PRESETS = (process.env.PARITY_PRESETS || "obsidian,alabaster-daylight").split(",");
const SCENES = [
  { id: "topbar", surface: "topbar", size: [1280, 44], expect: [".topbar-left > .lob-btn:first-child .lob-orb"], absent: [".lmg-topbar-btn", ".mdb-topbar-btn"] },
  { id: "menu", surface: "lensmenu", size: [248, 395], expect: ['.lnm [role="menuitem"]', '.lnm-row:has-text("Ask Lens") .lens-cloud', '.lnm-row:has-text("Shut down…")'] },
  { id: "topbar-paused", surface: "topbar", size: [1280, 44], query: "&paused=1", expect: [".lob-btn.is-paused .lob-pause"] },
  { id: "menu-paused", surface: "lensmenu", size: [248, 395], query: "&paused=1", expect: ['.lnm-row:has-text("Resume agents")'] },
  { id: "menu-armed", surface: "lensmenu", size: [248, 395], click: '.lnm-row:has-text("Restart…")', expect: ['.lnm-row.is-armed:has-text("Click again to restart")'] },
  // Lens Home, the full-screen Dashboard (docs/plans/lens-home.md). "glass" lays a desktop behind
  // it, blurred the way Windows' acrylic does, to show the frosted look; the others are solid.
  { id: "home", surface: "dashboard", size: [1440, 900], expect: [".lnh-ask", ".lnh-time", '.lnh-widget[data-kind="today"]', ".lnh-app img", '.lens-raised:has-text("Add apps")', ".mdb-close"], absent: [".mdb-lanes"] },
  { id: "home-glass", surface: "dashboard", size: [1440, 900], glass: true, expect: ['.lnh-window[data-glass="on"]', ".lnh-time"] },
  { id: "apps", surface: "dashboard", size: [1440, 900], click: '.lnh-tab:has-text("Apps")', expect: ['.lnh-apps.is-big .lnh-app img', ".lnh-find input"] },
  { id: "widgets", surface: "dashboard", size: [1440, 900], click: '.lnh-tab:has-text("Widgets")', expect: ['.lnh-widget[data-kind="music"]', '.lnh-empty:has-text("No store widgets yet")'] },
  { id: "store", surface: "dashboard", size: [1440, 900], click: '.lnh-tab:has-text("Lens Store")', wait: 1500, expect: [".lnh-subtab.is-active", ".lnh-store"] },
  { id: "home-small", surface: "dashboard", size: [1280, 720], expect: [".lnh-time"] },
];
const WALL = `data:image/webp;base64,${(await readFile(join(here, "..", "..", "..", "docs", "media", "looks", "look-meadow.webp"))).toString("base64")}`;
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2" };
const srv = createServer(async (q, r) => {
  const p = normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  try {
    r.writeHead(200, { "content-type": T[extname(p)] || "application/octet-stream" }).end(await readFile(join(out, p)));
  } catch {
    r.writeHead(404).end();
  }
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch();
const report = [];
const scale = Number(process.env.SHOT_SCALE || 2);
for (const preset of PRESETS) {
  for (const sc of SCENES) {
    const pg = await browser.newPage({ viewport: { width: sc.size[0], height: sc.size[1] }, deviceScaleFactor: scale });
    const errors = [];
    pg.on("pageerror", (e) => errors.push(e.message));
    await pg.goto(`${base}/harness.html?surface=${sc.surface}&preset=${preset}${sc.query ?? ""}`);
    await pg.waitForTimeout(1200);
    if (sc.glass)
      await pg.evaluate((wall) => {
        const d = document.createElement("div");
        d.style.cssText = `position:fixed;inset:-40px;z-index:-1;background:url(${wall}) center/cover;filter:blur(30px) saturate(1.2)`;
        document.body.prepend(d);
        document.querySelector(".lnh-window")?.setAttribute("data-glass", "on");
      }, WALL);
    if (sc.click) await pg.locator(sc.click).first().click({ timeout: 3000 }).catch((e) => errors.push(`click: ${e.message.slice(0, 80)}`));
    if (sc.wait) await pg.waitForTimeout(sc.wait);
    await pg.mouse.move(0, 0);
    await pg.waitForTimeout(400);
    for (const sel of sc.expect) if (!(await pg.locator(sel).count())) errors.push(`missing ${sel}`);
    for (const sel of sc.absent ?? []) if (await pg.locator(sel).count()) errors.push(`should not show ${sel}`);
    await pg.screenshot({ path: join(shots, `${preset}-${sc.id}.png`) });
    report.push({ preset, scene: sc.id, ok: !errors.length, errors });
    console.log(`${errors.length ? "FAIL" : "ok  "} ${preset} ${sc.id}${errors.length ? " " + errors.join(" | ") : ""}`);
    await pg.close();
  }
}
await browser.close();
srv.close();
await writeFile(join(shots, "report.json"), JSON.stringify(report, null, 2));
if (report.some((r) => !r.ok)) process.exit(1);

// Screenshots of the Pet lab and the pet roaming (docs/plans/pets.md §11), dark and light, at 2×.
// Run after `node tools/parity/build.mjs`:
//   ROBUST_PLAYWRIGHT=/opt/node22/lib/node_modules/playwright/index.mjs node tools/parity/pets/lab.mjs [outDir]
// Fails on any page error or a Settings page crash.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "out");
const shots = process.argv[2] || join(here, "shots");
await mkdir(shots, { recursive: true });
const pwPath = process.env.ROBUST_PLAYWRIGHT;
const { chromium } = pwPath ? await import(pathToFileURL(pwPath).href) : createRequire(import.meta.url)("playwright");
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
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
let failed = 0;

/** A stand-in desktop behind the see-through pet window: wallpaper, two windows and the Top Bar, and a Dock drawn
 *  over the page (the real Dock window sits above the pet's when the pet is behind it). Rects match the mock's
 *  pet_world. */
const desktop = async (pg) => {
  await pg.evaluate(() => {
    const w = innerWidth, h = innerHeight;
    const box = (x, y, bw, bh, css, z = -1) => {
      const d = document.createElement("div");
      d.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:${bw}px;height:${bh}px;z-index:${z};pointer-events:none;${css}`;
      document.body.appendChild(d);
    };
    box(0, 0, w, h, "background:#14161c");
    box(0, 0, w, 32, "background:#1d2028;border-bottom:1px solid #2a2e38");
    box(80, Math.round(h * 0.3), Math.round(w * 0.32), Math.round(h * 0.42), "background:#20232c;border:1px solid #333845;border-radius:10px");
    box(Math.round(w * 0.62), Math.round(h * 0.18), Math.round(w * 0.3), Math.round(h * 0.36), "background:#20232c;border:1px solid #333845;border-radius:10px");
    box(Math.round(w * 0.3), h - 76, Math.round(w * 0.4), 64, "background:#262a34;border:1px solid #3a3f4c;border-radius:18px", 5);
  });
};
const doMove = (m, wait = 1600) => async (pg) => {
  await desktop(pg);
  await pg.evaluate((mv) => globalThis.__lensEmit?.("pet://do", { move: mv }), m);
  await pg.waitForTimeout(wait);
};

async function shot(name, query, { w = 1440, h = 900, act } = {}) {
  const pg = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  const errors = [];
  pg.on("pageerror", (e) => errors.push(e.message));
  pg.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
  await pg.goto(`${base}/harness.html?${query}`);
  await pg.waitForTimeout(1400);
  if (act) await act(pg);
  await pg.screenshot({ path: join(shots, `${name}.png`) });
  if (errors.length || (await pg.locator(".sh-crash").count())) {
    failed++;
    console.log("FAIL", name, errors.join(" | "));
  } else console.log("ok  ", name);
  await pg.close();
}

const LAB = "surface=petlab&pets=1&petActive=ember&petLab=1&petLevel=lively";
for (const [theme, preset] of [
  ["dark", "obsidian"],
  ["light", "alabaster-daylight"],
]) {
  await shot(`lab-panel-${theme}`, `${LAB}&preset=${preset}`, { w: 400, h: 640, act: (pg) => pg.waitForTimeout(1800) });
}
// Each card's demo, a moment in.
for (const reach of ["dock", "bottom", "everywhere"]) {
  await shot(`lab-reach-${reach}`, `${LAB}&preset=obsidian&petReach=${reach}`, { w: 400, h: 640, act: (pg) => pg.waitForTimeout(3200) });
}
// On the Dock while the Dock is hidden: the pet went with it.
await shot("lab-reach-dock-hidden", `${LAB}&preset=obsidian&petReach=dock`, { w: 400, h: 640, act: (pg) => pg.waitForTimeout(5800) });
// The sample bubble, the orb, and the testing part open.
await shot("lab-sample", `${LAB}&preset=obsidian&petReach=bottom`, {
  w: 400,
  h: 640,
  act: async (pg) => {
    await pg.getByRole("button", { name: "Preview" }).click();
    await pg.waitForTimeout(700);
  },
});
await shot("lab-orb", `${LAB}&preset=obsidian&petRoamer=orb&petReach=dock`, { w: 400, h: 640, act: (pg) => pg.waitForTimeout(2600) });
await shot("lab-testing", `${LAB}&preset=obsidian`, {
  w: 400,
  h: 1100,
  act: async (pg) => {
    await pg.locator(".plab-more summary").click();
    await pg.waitForTimeout(400);
  },
});
await shot("lab-panel-dark-away", "surface=petlab&preset=obsidian&petLab=1", { w: 400, h: 640 });
const pet = "surface=pet&preset=obsidian&pets=1&petActive=ember&petLevel=lively&petLab=1";
await shot("roam-map-home", pet, { act: desktop });
// Tucking: the pause behind the Dock is 2-5 s, then the head peeks over the rim and it pops up; three frames a second.
{
  const pg = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await pg.goto(`${base}/harness.html?${pet}`);
  await pg.waitForTimeout(1400);
  await doMove("tuck", 600)(pg);
  for (let i = 1; i <= 16; i++) {
    await pg.screenshot({ path: join(shots, `roam-tuck-${i}.png`) });
    await pg.waitForTimeout(300);
  }
  await pg.close();
  console.log("ok   roam-tuck-1..16");
}
await shot("roam-fall", pet, { act: doMove("fall", 260) });
const orb = "surface=pet&preset=obsidian&pets=1&petActive=ember&petLevel=lively&petLab=1&petRoamer=orb";
await shot("orb-home", orb, { act: desktop });
await shot("orb-hop", orb, { act: doMove("fall", 300) });
await shot("orb-walk", orb, { act: doMove("walk", 1200) });

await browser.close();
srv.close();
process.exit(failed ? 1 : 0);

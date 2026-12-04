// Screenshots of the Pet maker (every step) and the pet chat, dark and light, at 2× (docs/plans/pets.md §10).
// Run after `node tools/parity/build.mjs`:
//   node tools/parity/pets/maker.mjs [outDir]
// Fails on any page error.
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

async function shot(name, query, { w = 1440, h = 900, act } = {}) {
  const pg = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  const errors = [];
  pg.on("pageerror", (e) => errors.push(e.message));
  pg.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
  await pg.goto(`${base}/harness.html?${query}`);
  await pg.waitForTimeout(1200);
  if (act) await act(pg);
  await pg.screenshot({ path: join(shots, `${name}.png`) });
  if (errors.length) {
    failed++;
    console.log("FAIL", name, errors.join(" | "));
  } else console.log("ok  ", name);
  await pg.close();
}

const step = (label) => async (pg) => {
  await pg.locator(".pmk-dot", { hasText: label }).click();
  await pg.waitForTimeout(700);
};

for (const [theme, preset] of [
  ["dark", "obsidian"],
  ["light", "alabaster-daylight"],
]) {
  const q = `surface=petmaker&preset=${preset}&pets=1&petActive=ember`;
  await shot(`maker-${theme}-start`, q);
  for (const s of ["Shape", "Colours", "Details", "Personality", "Meet"]) await shot(`maker-${theme}-${s.toLowerCase()}`, q, { act: step(s) });
  const c = `surface=petchat&preset=${preset}&pets=1&petActive=ember&petChat=1&mcp=on`;
  await shot(`chat-${theme}`, c, { w: 360, h: 500 });
}
await shot("chat-dark-empty", "surface=petchat&preset=obsidian&pets=1&petActive=ember", { w: 360, h: 500 });
await shot("maker-dark-narrow", "surface=petmaker&preset=obsidian&pets=1&petActive=ember", { w: 900, h: 760, act: step("Details") });

await browser.close();
srv.close();
process.exit(failed ? 1 : 0);

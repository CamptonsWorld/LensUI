// Runs every start in Startup Lab headless and fails if any breaks a rule (flow.mjs judge), with a
// screenshot of each case's key moments. Starts its own Lab server unless LENS_LAB_URL is set.
//
//   node tools/startup-lab/check.mjs          (needs playwright: npm i --no-save playwright)
//   ROBUST_PLAYWRIGHT=/path/to/playwright node tools/startup-lab/check.mjs
import { createServer } from "vite";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const shots = process.env.LAB_SHOTS || join(here, "shots");
mkdirSync(shots, { recursive: true });
const { chromium } = await import(process.env.ROBUST_PLAYWRIGHT || "playwright");

let server = null;
let url = process.env.LENS_LAB_URL;
if (!url) {
  process.env.LENS_LAB_PORT ||= "1439";
  server = await createServer({ configFile: join(here, "vite.config.mjs"), logLevel: "warn" });
  await server.listen();
  url = `http://127.0.0.1:${process.env.LENS_LAB_PORT}/tools/startup-lab/`;
}
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const labErrors = [];
page.on("pageerror", (e) => labErrors.push(e.message));
await page.goto(url);
await page.waitForFunction(() => window.lab);

// Moments worth a look, one picture each: the card, the first-run setup, Lens up.
const moments = [
  ["card", { who: "returning", how: "signin", runOnStartup: true, askOnStartup: true }, "iframe[title=startask]:not(.hidden)"],
  ["first-run-setup", { who: "new", how: "signin", runOnStartup: true, askOnStartup: true }, "iframe[title=setup]:not(.hidden)"],
];
for (const [name, sc, sel] of moments) {
  await page.evaluate((sc) => { window.__m = window.lab.playOne({ ...sc, speed: "fast", preset: "obsidian", slowmo: 1 }); }, sc);
  await page.waitForSelector(sel, { timeout: 30000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(shots, `${name}.png`) });
}

const rows = await page.evaluate(() => window.lab.playAll());
await page.screenshot({ path: join(shots, "lens-up.png") });
let failed = 0;
for (const r of rows) {
  const tag = `${r.who.padEnd(9)} ${r.how.padEnd(8)} run:${r.runOnStartup ? "on " : "off"} ask:${r.askOnStartup ? "on " : "off"} ${r.answer.padEnd(6)}`;
  if (r.bad.length) failed++;
  console.log(`${r.bad.length ? "FAIL" : "ok  "} ${tag} ${r.bad.join("; ")}`);
}
if (labErrors.length) { failed++; console.log(`Lab page errors: ${labErrors.join(" | ")}`); }
console.log(`${rows.length - failed}/${rows.length} clean. Shots: ${shots}`);
await browser.close();
await server?.close();
process.exit(failed ? 1 : 0);

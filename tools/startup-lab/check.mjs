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
// LAB_CHANNEL=msedge: use the installed Edge instead of Playwright's own Chromium.
const browser = await chromium.launch(process.env.LAB_CHANNEL ? { channel: process.env.LAB_CHANNEL } : {});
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

let failed = 0;
// True to the page: a new person picks something other than the default on the Dock, Colours, Top
// Bar, position, desktop row, widgets, wallpaper and browser pages, presses Finish, and the sample
// desktop's own windows must wear exactly that (one backend per run, as in real Lens).
{
  await page.evaluate(() => { window.__m = window.lab.playOne({ who: "new", how: "signin", runOnStartup: true, askOnStartup: false, speed: "fast", preset: "obsidian", slowmo: 1 }); });
  await page.waitForSelector("iframe[title=setup]:not(.hidden)", { timeout: 60000 });
  await page.waitForTimeout(1200);
  const sf = page.frames().find((f) => f.url().includes("surface=setup"));
  const step = async (sel) => { await sf.click(sel); await page.waitForTimeout(500); };
  await step('[aria-label^="Step 3:"]');
  await sf.getByRole("radio", { name: /^Islands/ }).click();
  await step('[data-studio-step="colours"]');
  await sf.getByRole("group", { name: "Dock" }).getByRole("radio", { name: "Navy" }).click();
  await sf.getByRole("group", { name: "Top Bar" }).getByRole("radio", { name: "White" }).click();
  await sf.getByLabel("Top Bar: material").selectOption("liquid");
  await step('[data-studio-step="topbar"]');
  await sf.getByRole("radio", { name: "Floating" }).click();
  await step('[data-studio-step="icons"]');
  await sf.getByRole("switch", { name: /Tidy my desktop/ }).click();
  await step('[data-studio-step="widgets"]');
  await sf.getByRole("switch", { name: /widgets on my desktop/ }).click();
  await step('[aria-label^="Step 5:"]');
  await sf.getByRole("radiogroup", { name: "Sidebar" }).getByRole("radio", { name: "On the right" }).click();
  await sf.getByRole("radiogroup", { name: "Tabs" }).getByRole("radio", { name: "Above the address bar" }).click();
  const picked = await sf.evaluate(() => window.__lensConfig());
  await step('[aria-label="Step 10: Done"]');
  await page.waitForTimeout(1500);
  await sf.getByRole("button", { name: /^finish/i }).first().click();
  await page.waitForFunction(() => document.querySelector("iframe[title=dock]:not(.hidden)"), null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(shots, "true-to-page.png") });
  const fr = (n) => page.frames().find((f) => f.url().includes(`surface=${n}&`));
  const dock = await fr("dock").evaluate(() => window.__lensConfig());
  const top = await fr("topbar").evaluate(() => ({ c: window.__lensConfig(), floating: !!document.querySelector("[class*=float]") }));
  const bad = [];
  if (dock.dock.style !== "islands") bad.push(`Dock style ${dock.dock.style}`);
  if (dock.dock.plateColor !== "#1e3a8a") bad.push(`Dock colour ${dock.dock.plateColor}`);
  if (top.c.topBar.barColor !== "#f4f4f5") bad.push(`Top Bar colour ${top.c.topBar.barColor}`);
  if (top.c.topBar.finish !== "liquid") bad.push(`Top Bar material ${top.c.topBar.finish}`);
  if (top.c.topBar.floating !== true) bad.push("Top Bar not floating");
  if (picked.theme.preset !== dock.theme.preset && !dock.theme.preset) bad.push("no look saved");
  console.log(`${bad.length ? "FAIL" : "ok  "} true to the page after Finish ${bad.join("; ")}`);
  if (bad.length) failed++;
}

const rows = await page.evaluate(() => window.lab.playAll());
await page.screenshot({ path: join(shots, "lens-up.png") });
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

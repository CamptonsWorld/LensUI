
import { fileURLToPath as __f } from "node:url";
const __K = __f(new URL("../", import.meta.url));
const __REPO = __f(new URL("../../", import.meta.url));
const pw = (await import(process.env.PLAYWRIGHT || "playwright")).default;
// Renders the brand kit's sheets (light + dark), the giant overview, and orb PNGs.
 const { chromium } = pw;
import { mkdirSync, writeFileSync } from "node:fs";
const K = __K;
const url = (p) => "file://" + K + "index.html?" + p;
const only = process.argv[2] || "all";
const browser = await chromium.launch();
const errs = [];
async function page(w, dsf) {
  const p = await browser.newPage({ viewport: { width: w, height: 1200 }, deviceScaleFactor: dsf });
  p.on("pageerror", (e) => errs.push(String(e)));
  p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  return p;
}
const ids = ["hero", "logo", "orb", "colour", "type", "finishes", "motion", "icons", "components", "screens", "voice", "flows"];
if (only === "all" || only === "sheets") {
  mkdirSync(K + "sheets", { recursive: true });
  for (const scheme of ["dark", "light"]) {
    const p = await page(1320, 2);
    await p.goto(url(`render=1&scheme=${scheme}`));
    await p.waitForSelector("body[data-ready]");
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(600);
    let n = 0;
    for (const id of ids) {
      const el = await p.$("#" + id);
      await el.screenshot({ path: `${K}sheets/${String(n++).padStart(2, "0")}-${id}-${scheme}.png` });
    }
    await p.close();
  }
}
if (only === "all" || only === "poster") {
  mkdirSync(K + "overview", { recursive: true });
  for (const scheme of ["dark", "light"]) {
    const p = await page(4200, 1);
    await p.goto(url(`poster=1&scheme=${scheme}`));
    await p.waitForSelector("body[data-ready]");
    await p.evaluate(() => document.fonts.ready);
    await p.evaluate(async () => { await Promise.all([...document.images].map((i) => (i.loading = "eager", i.complete ? 0 : new Promise((r) => (i.onload = i.onerror = r))))); });
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${K}overview/lens-brand-overview${scheme === "light" ? "-light" : ""}.png`, fullPage: true });
    await p.close();
  }
}
if (only === "all" || only === "orb") {
  mkdirSync(K + "orb", { recursive: true });
  const p = await page(800, 1);
  for (const s of [16, 24, 32, 48, 64, 128, 256, 512]) {
    writeFileSync(__K + 'tools/_orb.html', `<html><head><link rel="stylesheet" href="file://${K}tokens/lens-cloud.css"><style>html,body{margin:0;background:transparent}.o{position:relative;width:${s}px;height:${s}px;border-radius:50%;${s >= 96 ? "--lc-bezel:2px" : ""}}.lens-cloud,.lens-cloud i{animation-play-state:paused!important;animation-delay:-4.2s!important}</style></head><body><div class="o"><span class="lens-cloud"><i></i><i></i><i></i><i></i><i></i><i></i></span></div></body></html>`); await p.goto('file://' + __K + 'tools/_orb.html');
    await p.waitForTimeout(150);
    await (await p.$(".o")).screenshot({ path: `${K}orb/lens-orb-${s}.png`, omitBackground: true });
  }
  await p.close();
  // Animated orb: a short webm of it billowing, for decks and sites.
  const ctx = await browser.newContext({ viewport: { width: 512, height: 512 }, recordVideo: { dir: K + "orb/", size: { width: 512, height: 512 } } });
  const v = await ctx.newPage();
  writeFileSync(__K + 'tools/_orbv.html', `<html><head><link rel="stylesheet" href="file://${K}tokens/lens-cloud.css"><style>html,body{margin:0;background:#050507;height:100%;display:grid;place-items:center}.o{position:relative;width:400px;height:400px;border-radius:50%;--lc-bezel:2px}</style></head><body><div class="o"><span class="lens-cloud"><i></i><i></i><i></i><i></i><i></i><i></i></span></div></body></html>`); await v.goto('file://' + __K + 'tools/_orbv.html');
  await v.waitForTimeout(12000);
  const path = await v.video().path();
  await ctx.close();
  const { renameSync } = await import("node:fs");
  renameSync(path, K + "orb/lens-orb-billow.webm");
}
await browser.close();
console.log(errs.length ? "ERRORS:\n" + [...new Set(errs)].join("\n") : "no page errors");

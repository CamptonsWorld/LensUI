// "Start Lens?" (src/startask, src-tauri/src/app/start_ask.rs): the card in a spread of Dock
// finishes, dark and light, next to the loading bar it replaces at sign-in. Writes
// tools/parity/startask/shots/*.png and a before/after sheet.
//
//   node tools/robust/build.mjs && node tools/parity/startask/shoot.mjs
//   FINISHES=matte,paper PRESETS=obsidian                     # subsets
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { serve, launch, openSurface, setConfig, here as robustDir, root } from "../../robust/lib.mjs";

const shots = join(robustDir, "../parity/startask/shots");
mkdirSync(shots, { recursive: true });
const only = (env, list) => (process.env[env] ? process.env[env].split(",") : list);
const FINISHES = only("FINISHES", ["matte", "classic", "slate", "paper", "brushed", "porcelain", "neon", "liquid"]);
const PRESETS = only("PRESETS", ["obsidian", "alabaster-daylight"]);
const DESK = { obsidian: "#2a3038", "alabaster-daylight": "#c9ced6" };

const server = await serve();
const browser = await launch();
let failed = 0;
const cards = [];

for (const preset of PRESETS) {
  const colorScheme = preset.includes("daylight") ? "light" : "dark";
  for (const finish of FINISHES) {
    const page = await openSurface(browser, server.base, {
      surface: "startask", preset, width: 380, height: 236, reducedMotion: true, colorScheme, deviceScaleFactor: 2,
    });
    await setConfig(page, new Function("c", `c.dock.finish='${finish}'; c.dock.edge='none';`));
    await page.addStyleTag({ content: `html,body{background:${DESK[preset]} !important}` });
    await page.waitForTimeout(250);
    const file = join(shots, `startask-${preset}-${finish}.png`);
    await page.screenshot({ path: file });
    cards.push({ preset, finish, file });
    const errs = [...page.problems.errors, ...(await page.collectRejections())];
    if (errs.length) { failed++; console.log(`FAIL ${preset} ${finish}: ${errs[0]}`); }
    const n = await page.locator(".sask").count();
    if (!n) { failed++; console.log(`FAIL ${preset} ${finish}: no card`); }
    await page.context().close();
  }
}

// Before: the loading bar that used to come up at sign-in (public/boot.html), mid-load.
const before = {};
for (const preset of PRESETS) {
  const colorScheme = preset.includes("daylight") ? "light" : "dark";
  const ctx = await browser.newContext({ viewport: { width: 380, height: 236 }, colorScheme, deviceScaleFactor: 2, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.setContent(readFileSync(join(root, "public/boot.html"), "utf8"));
  await page.addStyleTag({ content: `html,body{background:${DESK[preset]} !important}` });
  await page.evaluate(() => { window.lensBoot.show(); window.lensBoot.steps([true, false, false], false); });
  await page.waitForTimeout(300);
  before[preset] = join(shots, `before-bootbar-${preset}.png`);
  await page.screenshot({ path: before[preset] });
  await ctx.close();
}

// The sheet: before on the left, the card in Matte (the default) on the right, then the finishes.
const img = (f) => `data:image/png;base64,${readFileSync(f).toString("base64")}`;
const cell = (src, label) => `<figure><img src="${src}"><figcaption>${label}</figcaption></figure>`;
const rows = PRESETS.map((p) => {
  const matte = cards.find((c) => c.preset === p && c.finish === "matte");
  return `<h2>${p}</h2><div class="ba">${cell(img(before[p]), "Before: the loading bar comes up on its own")}${matte ? cell(img(matte.file), "After: Start Lens? in the Dock finish (Matte)") : ""}</div>
  <div class="grid">${cards.filter((c) => c.preset === p).map((c) => cell(img(c.file), c.finish)).join("")}</div>`;
}).join("");
const ctx = await browser.newContext({ viewport: { width: 1640, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
await page.setContent(`<style>body{margin:24px;background:#111214;color:#e8e8ea;font:14px "Segoe UI",system-ui,sans-serif}
h1{font-size:20px;margin:0 0 12px}h2{font-size:15px;margin:22px 0 10px;color:#a0a0a8}
.ba{display:flex;gap:16px}.grid{display:grid;grid-template-columns:repeat(4,380px);gap:12px;margin-top:14px}
figure{margin:0}img{width:380px;height:236px;border-radius:10px;display:block}figcaption{margin-top:6px;color:#a0a0a8;font-size:12px}</style>
<h1>Start Lens? at sign-in</h1>${rows}`);
await page.screenshot({ path: join(shots, "sheet.png"), fullPage: true });
await ctx.close();

await browser.close();
server.close?.();
console.log(failed ? `${failed} failures` : `startask ok (${cards.length} cards)`);
process.exit(failed ? 1 : 0);

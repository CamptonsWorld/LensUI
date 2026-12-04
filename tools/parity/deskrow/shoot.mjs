// Screenshots of the desktop row (docs/plans/desktop-row.md) on a sample desktop.
//   node tools/robust/build.mjs && node tools/parity/deskrow/shoot.mjs [outDir]
// (in the cloud: ROBUST_PLAYWRIGHT=/opt/node22/lib/node_modules/playwright/index.mjs)
// The host window is see-through, so each shot paints a plain stand-in wallpaper behind it.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { serve, launch, openSurface, here as robustHere } from "../../robust/lib.mjs";

const out = process.argv[2] || join(robustHere, "../parity/deskrow/shots");
mkdirSync(out, { recursive: true });
const server = await serve();
const browser = await launch();
const errors = [];
const WALL = "radial-gradient(1200px 700px at 78% 30%, #3b2a6b 0%, transparent 60%), radial-gradient(900px 600px at 20% 85%, #0f4c5c 0%, transparent 60%), linear-gradient(160deg, #0b1020, #141a33)";

async function open({ preset = "obsidian", pins = 0, size = [1600, 900] } = {}) {
  const p = await openSurface(browser, server.base, { surface: "deskwidgets", preset, width: size[0], height: size[1], query: `row=1&rowpins=${pins}&magic=off`, settle: 1200, deviceScaleFactor: 2 });
  await p.addStyleTag({ content: `html.dwg-page, html.dwg-page body { background: ${WALL} !important; }` });
  p.shot = async (file, clip) => {
    await p.waitForTimeout(500);
    await p.screenshot({ path: join(out, `${file}.png`), clip });
    if (p.problems.errors.length) errors.push(`${file}: ${p.problems.errors.join(" | ")}`);
  };
  return p;
}

let p = await open();
await p.shot("01-row-dark", { x: 0, y: 0, width: 1000, height: 300 });
await p.click('[data-row-kind="apps"]');
await p.shot("02-apps-flyout-dark", { x: 0, y: 0, width: 1000, height: 420 });
await p.click('[data-row-kind="documents"]');
await p.click(".drw-tile", { button: "right" });
await p.shot("03-item-menu-dark", { x: 0, y: 0, width: 1000, height: 420 });
await p.close();

p = await open({ pins: 3 });
await p.click('[data-row-kind="folders"]');
await p.shot("04-pins-and-folders-dark", { x: 0, y: 0, width: 1000, height: 560 });
const hits = await p.evaluate(() => window.__rowHits);
console.log("hit rects reported:", JSON.stringify(hits?.rects?.length ?? 0));
await p.close();

p = await open({ preset: "alabaster-daylight", pins: 1 });
await p.click('[data-row-kind="images"]');
await p.shot("05-images-flyout-light", { x: 0, y: 0, width: 1000, height: 420 });
await p.close();

await browser.close();
server.close();
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`shots in ${out}`);

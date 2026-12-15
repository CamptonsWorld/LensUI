// Sweeps the Buddy through every move, Lens state, pointer look and arm pose at several turns, and
// fails if the figure ever comes apart: a head off its neck, an arm off its shoulder, a held thing
// floating free. Each frame is read back and its pieces counted; a whole Buddy is one piece.
//
//   bun run buddy:app (or buddy:play)   first, so the studio is at 127.0.0.1:5181/studio/
//   node tools/parity/buddy/sweep.mjs [out-folder] [--turns 0,1.57,3.14] [--moves hello,cheer] [--keep]
//
// --keep saves every frame into the out folder (default: only the ones that failed).
// Env: SWEEP_BASE (another address), PARITY_PLAYWRIGHT (a playwright to use).
// It runs a real browser window: the round body is drawn on the graphics card.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : fallback;
};
const out = args[0] && !args[0].startsWith("--") ? args[0] : "sweep-out";
const keep = args.includes("--keep");
const base = process.env.SWEEP_BASE ?? "http://127.0.0.1:5181";
const turns = flag("turns", "0,0.6,1.57,2.6,3.14,4.2").split(",").map(Number);
const moves = flag("moves", "hello,point,shrug,cheer,dance,bow,jump,stretch,tilt,nod,shake,lookAround,think,listen,sleep").split(",");
const STATES = ["loading", "searching", "enter"];
const LOOKS = ["-1_-1", "1_-1", "-1_1", "1_1", "0_-1.5"];
mkdirSync(out, { recursive: true });

const { chromium } = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const browser = await chromium.launch({ headless: false });
const page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
// A plain look in a plain colour, so the figure stands clear of the stage.
await page.goto(`${base}/studio/?material=matte&palette=mono`);
await page.waitForFunction(() => performance.getEntriesByName("lens-buddy:first-figure").length > 0, null, { timeout: 120000 });
// The round body is made the first time the Buddy is turned.
await page.evaluate(() => (window.buddyEngine.turn = { x: 1, y: 0 }));
await page.waitForFunction(() => performance.getEntriesByName("lens-buddy:round-ready").length > 0, null, { timeout: 120000 });

/** Large separate pieces in a picture, the way a person would see them: the floor's pool and specks don't count. */
const piecesIn = (png) =>
  page.evaluate(async (b64) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    // The bottom tenth is the floor and its shadow; the right edge is the view keys' column.
    const w = img.width - 70;
    const h = Math.floor(img.height * 0.9);
    const c = new OffscreenCanvas(w, h).getContext("2d");
    c.drawImage(img, 0, 0);
    const px = c.getImageData(0, 0, w, h).data;
    const bg = [px[0], px[1], px[2]];
    const on = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) on[i] = Math.abs(px[i * 4] - bg[0]) + Math.abs(px[i * 4 + 1] - bg[1]) + Math.abs(px[i * 4 + 2] - bg[2]) > 60 ? 1 : 0;
    // Close one-pixel cracks, so only a real gap splits a piece.
    const shut = new Uint8Array(on);
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) if (!on[y * w + x] && ((on[y * w + x - 1] && on[y * w + x + 1]) || (on[(y - 1) * w + x] && on[(y + 1) * w + x]))) shut[y * w + x] = 1;
    const seen = new Uint8Array(w * h);
    const big = [];
    for (let i = 0; i < w * h; i++) {
      if (!shut[i] || seen[i]) continue;
      let size = 0;
      let top = h;
      let bottom = 0;
      const stack = [i];
      seen[i] = 1;
      while (stack.length) {
        const j = stack.pop();
        size++;
        const y = (j / w) | 0;
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        for (const k of [j - 1, j + 1, j - w, j + w]) if (k >= 0 && k < w * h && shut[k] && !seen[k] && Math.abs((k % w) - (j % w)) <= 1) {
          seen[k] = 1;
          stack.push(k);
        }
      }
      if (size > 400 && bottom - top > 30) big.push(size);
    }
    return big.sort((a, b) => b - a);
  }, png.toString("base64"));

const canvas = page.locator(".bst-stage canvas").first();
const broken = [];
let frames = 0;
for (const turn of turns) {
  for (const what of [...moves, ...STATES.map((s) => `state:${s}`), ...LOOKS.map((l) => `look:${l}`)]) {
    await page.evaluate(
      ({ turn, what }) => {
        const e = window.buddyEngine;
        e.show(null);
        e.attend(null, "pointer");
        e.turn = { x: turn, y: 0 };
        if (what.startsWith("look:")) {
          const [x, y] = what.slice(5).split("_").map(Number);
          e.attend({ x, y }, "pointer");
        } else if (what.startsWith("state:")) e.show(what.slice(6));
        else e.perform(what);
      },
      { turn, what },
    );
    // Three moments of each: its start, its middle and near its end.
    for (const wait of [250, 450, 600]) {
      await page.waitForTimeout(wait);
      const png = await canvas.screenshot();
      frames++;
      // Coming in, the Buddy fades up from nothing: too faint to count until it is there.
      const pieces = what === "state:enter" ? [] : await piecesIn(png);
      const name = `${turn.toFixed(2)}-${what.replace(":", "_")}-${frames}.png`;
      if (pieces.length > 1) broken.push(`${name}: ${pieces.length} pieces (${pieces.slice(0, 4).join(", ")} px)`);
      if (keep || pieces.length > 1) (await import("node:fs")).writeFileSync(join(out, name), png);
    }
  }
}
await browser.close();
console.log(`${frames} frames at ${turns.length} turns, ${broken.length} came apart`);
for (const line of broken) console.log(`  ${line}`);
for (const e of errors) console.log(`  page error: ${e}`);
process.exit(broken.length || errors.length ? 1 : 0);

// The turn strip: the Buddy held at one moment and drawn every few degrees through a full circle,
// for a person to scan and for a check that it turns smoothly. Each run is one picture (a row of
// frames per ask) and one line of numbers per frame.
//
//   node tools/parity/buddy/turn/strip.mjs <out-folder> --grid [--turn 35] [--light]
//        every material in every set of colours, and every ready look, at one turn: one picture each
//   node tools/parity/buddy/turn/strip.mjs <out-folder> [--step 10] [--asks idle,hello@1.1,cheer@0.9]
//        [--who ray,iris] [--shapes drawn,small,tall] [--shot full|bust] [--check]
//
// --check fails when neighbouring frames jump: the outline's overlap with the one before falls far
// below its neighbours', its area or width leaps, it comes apart, or it has holes inside its outline.
// Env: PARITY_PLAYWRIGHT (a playwright to use), PARITY_CHROME (a browser for it, when its own is missing). It runs a real browser window: the graphics card draws.
import { build } from "esbuild";
import { createServer } from "node:http";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : fallback;
};
const out = args[0] && !args[0].startsWith("--") ? args[0] : "turn-out";
mkdirSync(out, { recursive: true });
const step = Number(flag("step", "10"));
const asks = flag("asks", "idle,hello@1.1,cheer@0.9,think@1.2,dance@1.5").split(",");
const whos = flag("who", "ray,iris").split(",");
const shapes = flag("shapes", "drawn").split(",");
const shot = flag("shot", "full");
const material = flag("material", "matte");
const palette = flag("palette", "mono");
const scale = Number(flag("scale", "1"));
const check = args.includes("--check");
const turns = flag("turns", "") ? flag("turns", "").split(",").map(Number) : [];
if (!turns.length) for (let d = 0; d < 360; d += step) turns.push(d);

const js = await build({
  entryPoints: [join(here, "page.ts")], bundle: true, write: false, format: "esm", target: "es2022",
  loader: { ".css": "empty" }, define: { "process.env.NODE_ENV": '"production"' }, logLevel: "error",
});
const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#111"><script type="module" src="/page.js"></script>`;
const server = createServer((q, res) => {
  if (q.url === "/page.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(js.outputFiles[0].text);
  res.writeHead(200, { "content-type": "text/html" }).end(html);
}).listen(0, "127.0.0.1");
await new Promise((k) => server.once("listening", k));
const base = `http://127.0.0.1:${server.address().port}/`;

const { chromium } = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const browser = await chromium.launch({ headless: false, executablePath: process.env.PARITY_CHROME || undefined });
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto(base);
await page.waitForFunction(() => typeof window.strip === "function");

if (args.includes("--grid")) {
  const turn = Number(flag("turn", "35"));
  const light = args.includes("--light");
  const kinds = await page.evaluate(() => window.KINDS);
  const cell = { w: Math.round(150 * scale), h: Math.round(300 * scale) };
  const rows = [
    ...kinds.materials.map((m) => ({ name: m, cells: kinds.palettes.map((p) => ({ label: p, material: m, palette: p })) })),
    { name: "looks", cells: kinds.looks.map((l) => ({ label: l.id, material: l.material, palette: l.palette })) },
  ];
  for (const who of whos) {
    const pics = [];
    for (const row of rows) {
      const line = [];
      for (const c of row.cells) {
        const [f] = await page.evaluate((ask) => window.strip(ask), { who, shape: shapes[0], move: "idle", at: 0, shot, material: c.material, palette: c.palette, turns: [turn], w: cell.w, h: cell.h, light });
        line.push({ png: f.png, label: `${row.name === "looks" ? "" : row.name + " "}${c.label}` });
      }
      pics.push(line);
    }
    const png = await page.evaluate(async ({ pics, cell, light }) => {
      const cols = Math.max(...pics.map((r) => r.length));
      const c = new OffscreenCanvas(cols * cell.w, pics.length * (cell.h + 16));
      const g = c.getContext("2d");
      g.fillStyle = light ? "#f1f1f4" : "#141418";
      g.fillRect(0, 0, c.width, c.height);
      g.font = "12px sans-serif";
      for (let r = 0; r < pics.length; r++)
        for (let i = 0; i < pics[r].length; i++) {
          const img = await createImageBitmap(await (await fetch(pics[r][i].png)).blob());
          g.drawImage(img, i * cell.w, r * (cell.h + 16) + 16);
          g.fillStyle = light ? "#333" : "#bbb";
          g.fillText(pics[r][i].label, i * cell.w + 4, r * (cell.h + 16) + 12);
        }
      const b = await c.convertToBlob({ type: "image/png" });
      const bytes = new Uint8Array(await b.arrayBuffer());
      let text = "";
      for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(text);
    }, { pics, cell, light });
    writeFileSync(join(out, `grid-${who}-${turn}${light ? "-light" : ""}.png`), Buffer.from(png, "base64"));
  }
  console.log(errors.join("\n") || "grid drawn");
  await browser.close();
  server.close();
  process.exit(0);
}

const W = Math.round((shot === "bust" ? 200 : 150) * scale), H = Math.round((shot === "bust" ? 220 : 300) * scale);
const trouble = [];
const lines = [];
for (const who of whos)
  for (const shape of shapes)
    for (const a of asks) {
      const [move, at] = a.split("@");
      const name = `${who}-${shape}-${move}${at ? "@" + at : ""}-${shot}-${material}-${palette}`;
      const frames = await page.evaluate((ask) => window.strip(ask), {
        who, shape, move, at: Number(at ?? 0), shot, material, palette, turns, w: W, h: H,
      });
      // One picture: the frames in rows of 12, each with its angle.
      const png = await page.evaluate(async ({ frames, W, H }) => {
        const cols = Math.min(12, frames.length), rows = Math.ceil(frames.length / cols);
        const c = new OffscreenCanvas(cols * W, rows * (H + 16));
        const g = c.getContext("2d");
        g.fillStyle = "#e9e9ee";
        g.fillRect(0, 0, c.width, c.height);
        g.font = "12px sans-serif";
        for (let i = 0; i < frames.length; i++) {
          const x = (i % cols) * W, y = Math.floor(i / cols) * (H + 16);
          const img = await createImageBitmap(await (await fetch(frames[i].png)).blob());
          g.drawImage(img, x, y + 16);
          g.fillStyle = frames[i].flag ? "#c00" : "#333";
          g.fillText(`${frames[i].turn}°`, x + 4, y + 12);
        }
        const b = await c.convertToBlob({ type: "image/png" });
        const bytes = new Uint8Array(await b.arrayBuffer());
        let text = "";
        for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(text);
      }, { frames: markJumps(frames), W, H });
      writeFileSync(join(out, `${name}.png`), Buffer.from(png, "base64"));
      for (const f of frames) {
        lines.push(`${name}\t${f.turn}\tarea ${f.area}\twidth ${f.width}\tiou ${f.iou.toFixed(3)}\tpieces ${f.pieces}\tholes ${f.holeCount} (${f.holes} px)${f.flag ? "\t<< " + f.flag : ""}`);
        if (f.flag) trouble.push(`${name} at ${f.turn}°: ${f.flag}`);
      }
    }
const compileMs = await page.evaluate(() => window.compileMs);
writeFileSync(join(out, "numbers.tsv"), lines.join("\n") + "\n");
console.log(`${lines.length} frames; shaders ready in ${Math.round(compileMs)} ms`);
if (trouble.length) console.log(trouble.join("\n"));
else console.log("every turn smooth");
if (errors.length) console.log(errors.join("\n"));
await browser.close();
server.close();
if (check && (trouble.length || errors.length)) process.exit(1);

/**
 * Marks a frame that jumps. Turned a few degrees at a time, the outline changes smoothly: a frame's
 * area and width sit near halfway between its neighbours', and its overlap with the one before is
 * about what its neighbours have. A pop is a frame that breaks from both sides at once.
 */
function markJumps(frames) {
  const n = frames.length;
  frames[0].iou = n > 2 ? Math.min(frames[1].iou, frames[n - 1].iou) : 1;
  for (let i = 0; i < n; i++) {
    const f = frames[i], p = frames[(i - 1 + n) % n], q = frames[(i + 1) % n];
    const why = [];
    if (f.pieces > 1) why.push(`${f.pieces} pieces`);
    // A body broken into blocks or missing parts leaves holes inside its outline.
    // (A gap shut in between an arm and the body is one or two holes, not many, nor a big share.)
    if (f.holeCount > 4 || f.holes > 0.15 * f.area) why.push(`${f.holeCount} holes inside the outline (${f.holes} px)`);
    const area = Math.abs(f.area - (p.area + q.area) / 2) / Math.max(1, f.area);
    // Side on, the outline is at its narrowest and turns back: a corner in the curve, not a pop.
    const side = Math.abs(((f.turn % 180) + 180) % 180 - 90) <= 5;
    if (area > (side ? 0.1 : 0.05)) why.push(`area off its neighbours by ${(area * 100).toFixed(0)}%`);
    const width = Math.abs(f.width - (p.width + q.width) / 2);
    if (width > Math.max(5, 0.12 * f.width)) why.push(`width off its neighbours by ${width.toFixed(0)} px`);
    const usual = [frames[(i - 2 + n) % n].iou, frames[(i + 2) % n].iou, frames[(i + 3) % n].iou].sort((a, b) => a - b)[1];
    if (f.iou < usual - 0.08) why.push(`outline jumps (overlap ${f.iou.toFixed(2)}, usually ${usual.toFixed(2)})`);
    f.flag = why.join(", ");
  }
  return frames;
}

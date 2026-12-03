// Screenshots the Agent Space gallery: both skins × presets. Fails on page errors, a missing part,
// or anything spilling out of a panel. Run after `node tools/parity/agentspace/build.mjs`.
// Env: PARITY_PRESETS, ROBUST_PLAYWRIGHT, SHOT_SCALE.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "out");
const shots = join(here, "shots");
await mkdir(shots, { recursive: true });
const { chromium } = await import(process.env.ROBUST_PLAYWRIGHT || "playwright");
const PRESETS = (process.env.PARITY_PRESETS || "obsidian,alabaster-daylight").split(",");
const SKINS = ["matte", "workroom", "workroom-pet"];
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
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
for (const preset of PRESETS) {
  for (const skin of SKINS) {
    const pg = await browser.newPage({ viewport: { width: 1744, height: 640 }, deviceScaleFactor: Number(process.env.SHOT_SCALE || 1) });
    await pg.emulateMedia({ reducedMotion: "reduce" });
    const errors = [];
    pg.on("pageerror", (e) => errors.push(e.message));
    await pg.goto(`${base}/harness.html?skin=${skin.replace("-pet", "")}&preset=${preset}${skin.endsWith("-pet") ? "&pet=1" : ""}`);
    await pg.waitForTimeout(500);
    for (const sel of [".as-goal", ".as-step", ".as-ok", ".as-answer", ".as-teach", ".as-steer", ".as-keep", ".as-extra-actions", ...(skin.startsWith("workroom") ? [".as-room-strip"] : [".as-orb"])])
      if (!(await pg.locator(sel).count())) errors.push(`missing ${sel}`);
    errors.push(...(await pg.evaluate(() => {
      const bad = [];
      for (const card of document.querySelectorAll(".as")) {
        const cr = card.getBoundingClientRect();
        for (const el of card.querySelectorAll("*:not(.as-room-strip)")) {
          const r = el.getBoundingClientRect();
          if (r.width && (r.right > cr.right + 1 || r.left < cr.left - 1)) bad.push(`overflow: ${el.className || el.tagName}`);
        }
      }
      return bad.slice(0, 5);
    })));
    await pg.screenshot({ path: join(shots, `${preset}-${skin}.png`), fullPage: true });
    console.log(`${errors.length ? "FAIL" : "ok  "} ${preset} ${skin}${errors.length ? " " + errors.join(" | ") : ""}`);
    if (errors.length) failed++;
    await pg.close();
  }
}
await browser.close();
srv.close();
process.exit(failed ? 1 : 0);

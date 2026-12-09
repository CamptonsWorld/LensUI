// Screenshots every page of the camera gestures and voice setups (docs/SETUP.md, "Feature setups")
// in a dark and a light theme, and fails on page errors. Run after `node tools/parity/build.mjs`.
// Output: tools/parity/featuresetup/shots (or $FEATURE_SHOTS).
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "out");
const shots = process.env.FEATURE_SHOTS || join(here, "shots");
await mkdir(shots, { recursive: true });
const { chromium } = await import(process.env.ROBUST_PLAYWRIGHT || "playwright");

const PRESETS = (process.env.PARITY_PRESETS || "obsidian,alabaster-daylight").split(",");
const FLOWS = {
  gestures: ["welcome", "camera", "sit", "wake", "swipes", "pinch", "holds", "choices", "done"],
  calibrate: ["sit", "done"],
  voice: ["welcome", "engine", "mic", "start", "try", "say", "done"],
};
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
let failed = false;
for (const preset of PRESETS) {
  for (const [flow, expected] of Object.entries(FLOWS)) {
    const pg = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    pg.on("pageerror", (e) => errors.push(e.message));
    pg.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    await pg.goto(`${base}/harness.html?surface=featuresetup&flow=${flow}&preset=${preset}`);
    await pg.waitForTimeout(900);
    const seen = [];
    for (let i = 0; i < expected.length; i++) {
      seen.push(await pg.locator(".wiz").getAttribute("data-setup-page").catch(() => null));
      await pg.waitForTimeout(700);
      await pg.screenshot({ path: join(shots, `${preset}-${flow}-${i + 1}-${expected[i]}.png`) });
      if (i < expected.length - 1) await pg.locator("[data-wiz-next]").click();
    }
    if (JSON.stringify(seen) !== JSON.stringify(expected)) errors.push(`pages ${seen.join(",")} != ${expected.join(",")}`);
    console.log(`${preset} ${flow}: ${errors.length ? errors.join(" | ") : "ok"}`);
    if (errors.length) failed = true;
    await pg.close();
  }
}
await browser.close();
srv.close();
process.exit(failed ? 1 : 0);

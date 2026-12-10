// Screenshots every page of Lens setup (docs/SETUP.md) — first launch and the "What's new" path —
// in a dark and a light theme, and fails on page errors or a page that doesn't render.
// Run after `node tools/parity/build.mjs`. Output: tools/parity/setup/shots (or $SETUP_SHOTS).
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "out");
const shots = process.env.SETUP_SHOTS || join(here, "shots");
await mkdir(shots, { recursive: true });
const { chromium } = await import(process.env.ROBUST_PLAYWRIGHT || "playwright");

const PRESETS = (process.env.PARITY_PRESETS || "obsidian,alabaster-daylight").split(",");
const FLOWS = {
  first: ["welcome", "basics", "desktop", "wallpaper", "browser", "music", "apps", "ai", "features", "done"],
  // An update from before 0.6.0 is offered the new extra (Use Lens Snip for screenshots) and the
  // features added to setup in 0.7.0, on one Choose page.
  update: ["whatsnew", "features", "done"],
};
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };

const srv = createServer(async (q, r) => {
  const p = normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  // Setup's demos are the real Lens windows in public/setup-live (tools/setup-live/build.mjs).
  for (const dir of [out, join(here, "..", "..", "..", "public")]) {
    try {
      const body = await readFile(join(dir, p));
      return r.writeHead(200, { "content-type": T[extname(p)] || "application/octet-stream" }).end(body);
    } catch {
      /* try the next folder */
    }
  }
  r.writeHead(404).end();
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${srv.address().port}`;
const browser = await chromium.launch();
const report = [];
for (const preset of PRESETS) {
  for (const [flow, expected] of Object.entries(FLOWS)) {
    const pg = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    pg.on("pageerror", (e) => errors.push(e.message));
    pg.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    await pg.goto(`${base}/harness.html?surface=setup&preset=${preset}&setup=${flow}`);
    await pg.waitForTimeout(900);
    const seen = [];
    for (let i = 0; i < expected.length; i++) {
      const page = await pg.locator(".wiz").getAttribute("data-setup-page").catch(() => null);
      seen.push(page);
      // Full screen: the footer (Back / progress / Next) sits at the bottom of the window.
      const foot = await pg.locator(".wiz-foot").boundingBox().catch(() => null);
      if (!foot || foot.y + foot.height < 800 - 60) errors.push(`footer not at the bottom on ${page} (${foot ? Math.round(foot.y + foot.height) : "missing"})`);
      await pg.waitForTimeout(350);
      await pg.screenshot({ path: join(shots, `${preset}-${flow}-${i + 1}-${page}.png`) });
      // Build your Dock has its own Next under the choices (the footer's steps aside there): it walks
      // the 8 steps, and on the last one moves on to the next page.
      if (page === "desktop") for (let k = 0; k < 7; k++) await pg.locator("[data-studio-next]").click();
      if (i < expected.length - 1) await pg.locator(page === "desktop" ? "[data-studio-next]" : "[data-wiz-next]").click();
    }
    if (JSON.stringify(seen) !== JSON.stringify(expected)) errors.push(`pages ${seen.join(",")} != ${expected.join(",")}`);
    // Skip setup must close it without writing anything but the seen markers (checked in unit tests).
    await pg.locator("[data-setup-skip]").click();
    await pg.waitForTimeout(200);
    // Skip hides the window and the page gets ready for the next open: "Run setup again" (Welcome).
    await pg.waitForTimeout(300);
    const after = await pg.locator(".wiz").getAttribute("data-setup-page").catch(() => null);
    if (after && after !== "welcome") errors.push(`Skip setup did not close it (still on ${after})`);
    report.push({ preset, flow, pages: seen, ok: errors.length === 0, errors });
    console.log(`${errors.length ? "FAIL" : "ok  "} ${preset} ${flow} ${seen.join(" > ")}${errors.length ? " " + errors.join(" | ") : ""}`);
    await pg.close();
  }
}
await browser.close();
srv.close();
await writeFile(join(shots, "report.json"), JSON.stringify(report, null, 2));
const failed = report.filter((r) => !r.ok).length;
console.log(`[setup] ${report.length - failed}/${report.length} clean`);
process.exit(failed ? 1 : 0);

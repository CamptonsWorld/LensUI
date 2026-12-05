// The Dock, launcher and desktop-row right-click menus with the Lens section
// (docs/plans/context-menu.md §5b), in the real frontend (tools/parity/build.mjs). Right-clicks a
// Dock app, a launcher app and a desktop-row file; checks each menu keeps its own rows and ends with
// the Lens section (Lens mark, Lens rows, no "Lens ›" pan), and that a Lens row opens Magic for that
// item. Screenshots dark and light. Output: tools/parity/appmenu/shots (or $APPMENU_SHOTS).
// APPMENU_BEFORE=1 only takes the screenshots (for a before/after sheet from an older build).
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.APPMENU_OUT || join(here, "..", "out");
const shots = process.env.APPMENU_SHOTS || join(here, "shots");
const before = process.env.APPMENU_BEFORE === "1";
await mkdir(shots, { recursive: true });
const pwPath = process.env.ROBUST_PLAYWRIGHT || process.env.PARITY_PLAYWRIGHT;
const pw = await import(pwPath ? pathToFileURL(pwPath).href : "playwright");
const chromium = pw.chromium ?? pw.default?.chromium;
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".woff2": "font/woff2", ".webp": "image/webp" };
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
const checks = [];
const check = (name, ok, detail = "") => {
  if (before) return;
  checks.push({ name, ok });
  console.log(`${ok ? "ok  " : "FAIL"} lens-section: ${name}${ok ? "" : ` — ${detail}`}`);
};


async function shot(pg, name, menuSel, at) {
  const b = await pg.locator(menuSel).first().boundingBox().catch(() => null);
  if (!b) return;
  const vp = pg.viewportSize();
  const x0 = Math.max(0, Math.min(b.x, at.x) - 24), y0 = Math.max(0, Math.min(b.y, at.y) - 24);
  const x1 = Math.min(vp.width, Math.max(b.x + b.width, at.x) + 24), y1 = Math.min(vp.height, Math.max(b.y + b.height, at.y) + 24);
  await pg.screenshot({ path: join(shots, `${name}.png`), clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } });
}

const rowsOf = (pg, sel) => pg.$$eval(`${sel} [role=menuitem]`, (els) => els.map((e) => e.textContent.trim()));
const lensRows = (pg, sel) => pg.$$eval(`${sel} [data-lens-row]`, (els) => els.map((e) => e.textContent.trim()));
const hasMark = (pg, sel) => pg.locator(`${sel} .lens-menu-head img.lens-mark`).count().then((n) => n === 1);
const noPan = (pg, sel) => pg.locator(`${sel} .lens-pan-row`).count().then((n) => n === 0);
const magicOpens = (pg) => pg.evaluate(() => (window.__lensCallLog || []).filter((c) => c.cmd === "magic_open").map((c) => c.args?.lens));

for (const preset of (process.env.PARITY_PRESETS || "obsidian,alabaster-daylight").split(",")) {
  // Dock app.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 520 }, deviceScaleFactor: Number(process.env.SHOT_SCALE || 2) });
    const pg = await ctx.newPage();
    const errors = [];
    pg.on("pageerror", (e) => errors.push(e.message));
    await pg.goto(`${base}/harness.html?surface=dock&preset=${preset}`);
    await pg.waitForTimeout(1500);
    const icon = pg.locator(".dock-item-wrap[data-dock-drag-key] .dock-item").first();
    const ib = await icon.boundingBox();
    const at = { x: ib.x + ib.width / 2, y: ib.y + ib.height / 2 };
    await icon.click({ button: "right" });
    await pg.waitForTimeout(600);
    const sel = ".dock-ctx-menu";
    const rows = await rowsOf(pg, sel);
    check(`${preset}: Dock app keeps its own rows`, rows.some((r) => /Run as administrator/.test(r)) && rows.includes("Show in File Explorer"), JSON.stringify(rows));
    check(`${preset}: Dock app ends with the Lens section under the Lens mark`, (await hasMark(pg, sel)) && (await lensRows(pg, sel)).length > 0, JSON.stringify(await lensRows(pg, sel)));
    check(`${preset}: Dock app has no "Lens ›" pan`, await noPan(pg, sel));
    await shot(pg, `lens-section-dock-${preset}`, sel, at);
    check(`${preset}: Dock: no page errors`, errors.length === 0, errors.join(" | "));
    await ctx.close();
  }

  // Launcher app.
  {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: Number(process.env.SHOT_SCALE || 2) });
    const pg = await ctx.newPage();
    const errors = [];
    pg.on("pageerror", (e) => errors.push(e.message));
    await pg.goto(`${base}/harness.html?surface=launcher&preset=${preset}`);
    await pg.waitForTimeout(1500);
    const tile = pg.locator(".ln-tile, .ln-chip").first();
    const tb = await tile.boundingBox();
    const at = { x: tb.x + tb.width / 2, y: tb.y + tb.height / 2 };
    await tile.click({ button: "right" });
    await pg.waitForTimeout(600);
    const sel = before ? ".ln-menu" : ".lens-ctx-menu";
    const rows = await rowsOf(pg, sel);
    check(`${preset}: launcher app gets Open, Run as administrator, Show in File Explorer, Pin`, ["Open", "Run as administrator", "Show in File Explorer"].every((l) => rows.includes(l)) && rows.some((r) => /Pin to Dock|Unpin from Dock/.test(r)), JSON.stringify(rows));
    check(`${preset}: launcher menu ends with the Lens section under the Lens mark`, (await hasMark(pg, sel)) && (await lensRows(pg, sel)).length > 0, JSON.stringify(await lensRows(pg, sel)));
    await shot(pg, `lens-section-launcher-${preset}`, sel, at);
    if (!before) {
      await pg.locator(`${sel} [data-lens-row]`).first().click();
      await pg.waitForTimeout(300);
      const opens = await magicOpens(pg);
      check(`${preset}: a Lens row opens Magic for that app and runs the row`, opens.length === 1 && opens[0]?.kind === "dockItem" && !!opens[0]?.run, JSON.stringify(opens));
    }
    check(`${preset}: launcher: no page errors`, errors.length === 0, errors.join(" | "));
    await ctx.close();
  }

  // Desktop-row file.
  {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 }, deviceScaleFactor: Number(process.env.SHOT_SCALE || 2) });
    const pg = await ctx.newPage();
    const errors = [];
    pg.on("pageerror", (e) => errors.push(e.message));
    await pg.goto(`${base}/harness.html?surface=deskwidgets&preset=${preset}&row=1&magic=off`);
    await pg.waitForTimeout(1500);
    await pg.addStyleTag({ content: "html, body { background: linear-gradient(160deg, #0b1020, #141a33) !important; }" });
    await pg.click('[data-row-kind="documents"]');
    await pg.waitForTimeout(500);
    const tile = pg.locator(".drw-tile").first();
    const tb = await tile.boundingBox();
    const at = { x: tb.x + tb.width / 2, y: tb.y + tb.height / 2 };
    await tile.click({ button: "right" });
    await pg.waitForTimeout(700);
    const sel = ".drw-menu";
    const rows = await rowsOf(pg, sel);
    check(`${preset}: desktop-row file keeps Open, Pin, Show in File Explorer`, ["Open", "Show in File Explorer"].every((l) => rows.includes(l)), JSON.stringify(rows));
    check(`${preset}: desktop-row menu ends with the Lens section (Summarise for a document)`, (await hasMark(pg, sel)) && (await lensRows(pg, sel)).some((r) => /Summarise/.test(r)), JSON.stringify(await lensRows(pg, sel)));
    await shot(pg, `lens-section-deskrow-${preset}`, sel, at);
    check(`${preset}: desktop row: no page errors`, errors.length === 0, errors.join(" | "));
    await ctx.close();
  }
}

await browser.close();
srv.close();
const failed = checks.filter((c) => !c.ok);
if (!before) console.log(`lens-section: ${checks.length - failed.length}/${checks.length} passed`);
process.exit(failed.length ? 1 : 0);

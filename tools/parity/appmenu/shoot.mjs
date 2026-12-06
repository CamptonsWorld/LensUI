// The right-click menu in Lens's own windows (docs/plans/context-menu.md, wave 2), in the real
// frontend (tools/parity/build.mjs). Right-clicks a text field in Settings (empty, with a word
// selected), selected text, empty space, and a Dock icon; checks the rows, runs Copy, Paste and
// Select all, and that the Dock keeps its own menu. Screenshots dark and light.
// Run after `node tools/parity/build.mjs`. Output: tools/parity/appmenu/shots (or $APPMENU_SHOTS).
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "out");
const shots = process.env.APPMENU_SHOTS || join(here, "shots");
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
  checks.push({ name, ok });
  console.log(`${ok ? "ok  " : "FAIL"} appmenu: ${name}${ok ? "" : ` — ${detail}`}`);
};

const rows = (pg) => pg.$$eval(".lens-app-menu .lens-pan-item", (els) => els.map((e) => ({ id: e.dataset.id, label: e.textContent.trim(), disabled: e.disabled })));
const open = (pg) => pg.locator(".lens-app-menu").count().then((n) => n > 0);
async function shot(pg, name, preset, at) {
  const b = (await pg.locator(".lens-app-menu").count()) ? await pg.locator(".lens-app-menu").boundingBox() : null;
  if (!b) return;
  const vp = pg.viewportSize();
  const x0 = Math.max(0, Math.min(b.x, at.x) - 28), y0 = Math.max(0, Math.min(b.y, at.y) - 28);
  const x1 = Math.min(vp.width, Math.max(b.x + b.width, at.x) + 28), y1 = Math.min(vp.height, Math.max(b.y + b.height, at.y) + 28);
  await pg.screenshot({ path: join(shots, `appmenu-${name}-${preset}.png`), clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } });
}

for (const preset of (process.env.PARITY_PRESETS || "obsidian,alabaster-daylight").split(",")) {
  const pg = await browser.newPage({ viewport: { width: 1100, height: 760 }, deviceScaleFactor: Number(process.env.SHOT_SCALE || 2) });
  const errors = [];
  pg.on("pageerror", (e) => errors.push(e.message));
  // A page with a field, a paragraph and empty space, inside a real Lens window (the Dock's finish
  // and theme tokens come from the surface).
  await pg.goto(`${base}/harness.html?surface=settings&preset=${preset}`);
  await pg.waitForTimeout(1500);
  await pg.evaluate(() => {
    const box = document.createElement("div");
    box.id = "amtest";
    box.style.cssText = "position:fixed;left:40px;top:40px;width:420px;padding:16px;z-index:5;user-select:text;background:var(--lens-pack-base,#111);border-radius:12px";
    box.innerHTML = '<input id="amfield" class="lens-pill-input" value="teh quick brown fox" style="width:360px"><p id="ampara" style="margin:14px 0 0;font-size:13px">Lens keeps your desktop calm.</p>';
    document.body.appendChild(box);
  });
  const field = await pg.locator("#amfield").boundingBox();
  const at = { x: field.x + 14, y: field.y + field.height / 2 };

  // A field with a word selected.
  await pg.evaluate(() => { const f = document.getElementById("amfield"); f.focus(); f.setSelectionRange(0, 3); });
  await pg.mouse.click(at.x, at.y, { button: "right" });
  await pg.waitForTimeout(400);
  let r = await rows(pg);
  check(`${preset}: field with a word selected gets Undo…Select all and Add to Shelf`, r.map((x) => x.id).join() === "undo,redo,cut,copy,paste,select_all,shelf_add", JSON.stringify(r));
  check(`${preset}: the Lens section has the Lens mark`, (await pg.locator(".lens-app-menu-head img.lens-mark").count()) === 1);
  await shot(pg, "field", preset, at);
  // Paste over the selection.
  await pg.evaluate(() => (window.__lensClipboard = "the"));
  await pg.locator('.lens-app-menu [data-id="paste"]').click();
  await pg.waitForTimeout(450);
  const v = await pg.$eval("#amfield", (f) => f.value);
  check(`${preset}: Paste replaces the selection`, v === "the quick brown fox", v);
  check(`${preset}: the menu closes after a pick`, !(await pg.locator(".lens-app-menu").isVisible().catch(() => false)));

  // Empty field: Cut and Copy greyed, no Lens section.
  await pg.evaluate(() => { const f = document.getElementById("amfield"); f.focus(); f.setSelectionRange(3, 3); });
  await pg.mouse.click(at.x + 40, at.y, { button: "right" });
  await pg.waitForTimeout(400);
  r = await rows(pg);
  check(`${preset}: field without a selection greys Cut and Copy`, r.find((x) => x.id === "cut")?.disabled && r.find((x) => x.id === "copy")?.disabled && !r.some((x) => x.id === "shelf_add"), JSON.stringify(r));
  // Select all with the keyboard: End, Enter.
  await pg.keyboard.press("End");
  await pg.keyboard.press("Enter");
  await pg.waitForTimeout(200);
  const sel = await pg.$eval("#amfield", (f) => [f.selectionStart, f.selectionEnd, f.value.length]);
  check(`${preset}: Select all (picked with End, Enter) selects the whole field`, sel[0] === 0 && sel[1] === sel[2], JSON.stringify(sel));

  // Selected text on the page.
  await pg.mouse.click(1000, 700);
  await pg.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById("ampara")); getSelection().removeAllRanges(); getSelection().addRange(r); });
  const para = await pg.locator("#ampara").boundingBox();
  const pat = { x: para.x + 30, y: para.y + para.height / 2 };
  await pg.mouse.click(pat.x, pat.y, { button: "right" });
  await pg.waitForTimeout(400);
  r = await rows(pg);
  check(`${preset}: selected text gets Copy, Search the web and Add to Shelf`, r.map((x) => x.id).join() === "copy,search_web,shelf_add", JSON.stringify(r));
  await shot(pg, "selection", preset, pat);
  await pg.keyboard.press("Escape");
  await pg.waitForTimeout(450);
  check(`${preset}: Esc closes it`, !(await pg.locator(".lens-app-menu").isVisible().catch(() => false)));

  // Empty space: nothing fits, so no menu (and WebView2's own is cancelled).
  await pg.evaluate(() => getSelection().removeAllRanges());
  // Listen first and wait for that to land: a listener set up alongside the click can miss it.
  await pg.evaluate(() => { window.__amCancelled = "no event"; addEventListener("contextmenu", (e) => setTimeout(() => (window.__amCancelled = e.defaultPrevented), 0), { once: true }); });
  await pg.mouse.click(1000, 700, { button: "right" });
  await pg.waitForFunction(() => window.__amCancelled !== "no event", null, { timeout: 4000 }).catch(() => {});
  const cancelled = await pg.evaluate(() => window.__amCancelled);
  await pg.waitForTimeout(300);
  const shown = await pg.locator(".lens-app-menu").isVisible().catch(() => false);
  check(`${preset}: empty space opens no menu and cancels the stray one`, cancelled === true && !shown, JSON.stringify({ cancelled, shown }));
  check(`${preset}: no page errors`, errors.length === 0, errors.join(" | "));
  await pg.close();
}

// The Dock keeps its own menu (it cancels the event first).
{
  const pg = await browser.newPage({ viewport: { width: 1280, height: 140 } });
  await pg.goto(`${base}/harness.html?surface=dock&preset=obsidian`);
  await pg.waitForTimeout(1500);
  const icon = pg.locator(".dock-item, [data-dock-item], .dock-app").first();
  if (await icon.count()) {
    await icon.click({ button: "right" });
    await pg.waitForTimeout(400);
    check("dock: an icon's right-click is the Dock's own menu, not this one", !(await open(pg)));
  } else check("dock: found an icon to right-click", false);
  await pg.close();
}

await browser.close();
srv.close();
const failed = checks.filter((c) => !c.ok);
console.log(`appmenu: ${checks.length - failed.length}/${checks.length} passed`);
process.exit(failed.length ? 1 : 0);

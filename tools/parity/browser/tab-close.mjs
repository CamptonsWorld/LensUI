// Closing a tab never lands on a pinned tab, an open pinned tab has its ×, and the pinned tabs /
// bookmarks bar choices draw (2026-12-11, ORION: "closing a browser tab opens a pinned tab
// accidently"). Run after build.mjs. Env: PARITY_PLAYWRIGHT, TAB_CLOSE_OUT (folder for shots).
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "out");
const shots = process.env.TAB_CLOSE_OUT || join(here, "shots", "tab-close");
await mkdir(shots, { recursive: true });
const { chromium } = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer(async (req, res) => {
  const file = join(here, normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, ""));
  if (!file.startsWith(out)) return res.writeHead(403).end();
  try { res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(await readFile(file)); } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/out/harness.html`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const open = async (q) => { await page.goto(`${base}?${q}`); await page.waitForSelector(".lb-root"); await page.waitForTimeout(400); };
const active = () => page.evaluate(() => globalThis.__lensBrowserView?.state.activeTab);
const life = (id) => page.evaluate((x) => globalThis.__lensBrowserView?.state.tabs.find((t) => t.id === x)?.life, id);
const look = (a) => `appearance=${encodeURIComponent(JSON.stringify(a))}`;
const fails = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) fails.push(what); };

// 1. Tabs on top, a pinned tab used last and asleep: close the open tab.
await open(`scene=frame&pinned=1&${look({ tabsLayout: "horizontal", tabStyle: "curved" })}`);
await page.screenshot({ path: join(shots, "1-top-before-close.png"), clip: { x: 0, y: 0, width: 1280, height: 120 } });
await page.click('.lb-strip [role="tab"].is-active .lb-tab-x');
await page.waitForTimeout(300);
const after = await active();
check(after !== "t1" && after !== "t2", `close lands on ${after}, not a pinned tab`);
check((await life("t2")) === "sleeping", "the pinned tab used last stays asleep");
await page.screenshot({ path: join(shots, "2-top-after-close.png"), clip: { x: 0, y: 0, width: 1280, height: 120 } });

// 2. Open a pinned tab: it has a ×, and the × puts it back on its pin.
await page.click('.lb-strip [data-tab-id="t1"]');
await page.waitForTimeout(300);
check((await page.locator('.lb-strip [data-tab-id="t1"] .lb-tab-x').count()) === 1, "an open pinned tab has its ×");
await page.screenshot({ path: join(shots, "3-open-pinned-has-x.png"), clip: { x: 0, y: 0, width: 1280, height: 120 } });
await page.click('.lb-strip [data-tab-id="t1"] .lb-tab-x');
await page.waitForTimeout(300);
const t1 = await page.evaluate(() => globalThis.__lensBrowserView.state.tabs.find((t) => t.id === "t1"));
check(t1.pinned && t1.life === "sleeping", "its × puts it back: still pinned, asleep");
check(!["t1", "t2"].includes(await active()), "and moves on to a tab that isn't pinned");

// 2b. The default row under the address: an open pinned tab's × sits at its right edge, like any tab's.
await open("scene=frame&pinned=1");
await page.click('.lb-strip [data-tab-id="t1"]');
await page.waitForTimeout(300);
const edge = await page.evaluate(() => {
  const gap = (id) => { const t = document.querySelector(`.lb-strip [data-tab-id="${id}"]`); const x = t?.querySelector(".lb-tab-x"); if (!t || !x) return null; const a = t.getBoundingClientRect(), b = x.getBoundingClientRect(); return a.right - b.right; };
  return { pinned: gap("t1"), plain: gap("t9") };
});
check(edge.pinned !== null && edge.plain !== null && Math.abs(edge.pinned - edge.plain) < 1, `an open pinned tab's × is in the normal spot (${edge.pinned?.toFixed(1)} px from the edge, others ${edge.plain?.toFixed(1)})`);

// 3. Side tabs with pinned tabs in the pane: the open pin's tile has a × too.
await open(`scene=frame&pinned=1&${look({ tabsLayout: "vertical", tabRow: false })}`);
await page.click('.lb-side .lb-pinrow [data-tab-id="t1"]');
await page.waitForTimeout(300);
check((await page.locator('.lb-side .lb-pinrow [data-tab-id="t1"] .lb-htile-x').count()) === 1, "an open pinned tile in the pane has its ×");
await page.hover('.lb-side .lb-pinrow [data-tab-id="t1"]');
await page.waitForTimeout(250);
await page.screenshot({ path: join(shots, "4-pane-pinned-tile-x.png"), clip: { x: 0, y: 0, width: 340, height: 300 } });
await page.click('.lb-side .lb-pinrow [data-tab-id="t1"] .lb-htile-x');
await page.waitForTimeout(300);
check(!["t1", "t2"].includes(await active()), "the tile's × moves on to a tab that isn't pinned");

// 4. Pinned tabs hidden until open, and the bookmarks bar.
await open(`scene=frame&pinned=1&${look({ tabsLayout: "horizontal", tabStyle: "curved", layout: { pins: "hidden", bookmarksBar: "always" } })}`);
check((await page.locator('.lb-strip [data-tab-id="t1"]').count()) === 0, "hidden pinned tabs leave the row");
check((await page.locator(".lb-bmbar .lb-bmbar-item").count()) >= 4, "the bookmarks bar shows your bookmarks");
await page.screenshot({ path: join(shots, "5-hidden-pins-bookmarks-bar.png"), clip: { x: 0, y: 0, width: 1280, height: 140 } });

// 5. Settings › Tabs: Closing tabs, Pinned tabs and bookmarks.
await open("scene=settings-tabs");
await page.screenshot({ path: join(shots, "6-settings-tabs.png"), fullPage: false });

// 6. Make it yours › Layout parts.
await open(`scene=layout-customise`);
const box = page.locator(".lb-pins-marks").first();
if (await box.count()) { await box.scrollIntoViewIfNeeded(); await box.screenshot({ path: join(shots, "7-make-it-yours-pins.png") }); }
check((await box.count()) > 0, "Make it yours › Layout has Pinned tabs and bookmarks");

check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(" | ")}` : ""}`);
await browser.close();
server.close();
if (fails.length) { console.log(`${fails.length} failed`); process.exit(1); }
console.log("all ok");

// Find and share in a real Chromium (Lens Browser's pages are WebView2, which is Chromium)
// (docs/plans/find-and-share.md). Two parts:
// 1. The tab script as Lens injects it, on a fixture page: find in page highlights every match with
//    the CSS Custom Highlight API, counts them, steps and wraps, follows Match case, keeps up with
//    a page that changes, never touches the page's DOM, and clears on close leaving the match selected.
// 2. The frame (run build.mjs first): the find bar's "3 of 12", nothing found with Lens on, the QR
//    code pop-out, and the address bar's menu with Paste and go.
// Screenshots (deviceScaleFactor 2) go to shots/find-*.png, or FIND_OUT when set.
// Env: PARITY_CHROME, PARITY_PLAYWRIGHT, FIND_OUT, FIND_SCHEME=light.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const shots = process.env.FIND_OUT || join(here, "shots");
await mkdir(shots, { recursive: true });
const pw = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const chromium = pw.chromium ?? pw.default?.chromium;
const src = join(here, "../../../src-tauri/src/browser");
const scheme = process.env.FIND_SCHEME === "light" ? "light" : "dark";
const tabScript = ["magic_snip.js", "page_menu.js", "page_find.js", "page_agent.js"].map((f) => join(src, f));
const script = (await Promise.all(tabScript.map((f) => readFile(f, "utf8")))).join("\n");

const bg = scheme === "light" ? "#ffffff" : "#18181b", fg = scheme === "light" ? "#18181b" : "#e4e4e7";
const para = (n) => `<p>Harbor &amp; Vine is the seafood place on the harbor front. Table ${n} looks out over the harbor, and the <b>Harbor</b> menu changes daily.</p>`;
const PAGE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Harbor &amp; Vine</title>
<style>body{margin:0;padding:28px 40px;font:16px/1.6 Arial,sans-serif;background:${bg};color:${fg}} h1{font-size:26px;margin:0 0 12px} .hidden{display:none} #spacer{height:1400px} #app p{margin:0 0 12px}</style>
</head><body>
<h1>Harbor &amp; Vine</h1>
<div id="app">${[1, 2, 3].map(para).join("")}</div>
<p class="hidden">harbor harbor harbor (hidden: never counted)</p>
<div id="spacer"></div>
<p id="far">The last harbor table is down here.</p>
</body></html>`;

const browser = await chromium.launch(process.env.PARITY_CHROME ? { executablePath: process.env.PARITY_CHROME } : {});
const checks = [];
const check = (name, ok, detail = "") => {
  checks.push({ name, ok });
  console.log(`${ok ? "ok  " : "FAIL"} find: ${name}${ok ? "" : ` (${detail})`}`);
};

// ---- 1. The page ----
{
  const ctx = await browser.newContext({ viewport: { width: 900, height: 560 }, deviceScaleFactor: 2, colorScheme: scheme });
  await ctx.addInitScript({ content: script });
  await ctx.route("https://find.test/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: PAGE }));
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("https://find.test/");
  let nonce = 1;
  const agent = async (cmd) => JSON.parse(await page.evaluate(([n, c]) => window.__lensAgent.run(n, JSON.stringify(c)), [nonce++, cmd])).data;
  const sizes = () => page.evaluate(() => [CSS.highlights.get("lens-find")?.size ?? 0, CSS.highlights.get("lens-find-current")?.size ?? 0]);
  const before = await page.evaluate(() => document.body.innerHTML);

  let r = await agent({ op: "find", text: "harbor" });
  // 4 per paragraph x 3, the heading, and the far one; the hidden paragraph doesn't count.
  check("counts every visible match", r.total === 14 && r.index === 1, JSON.stringify(r));
  check("paints every match and the current one", JSON.stringify(await sizes()) === "[14,1]", JSON.stringify(await sizes()));
  check("the page's DOM is untouched (no <mark> wrapping, React-safe)", (await page.evaluate(() => document.body.innerHTML)) === before);
  await page.screenshot({ path: join(shots, `find-highlights-${scheme}.png`), clip: { x: 0, y: 0, width: 900, height: 330 } });
  r = await agent({ op: "find", text: "harbor", step: true });
  check("Enter moves to 2 of 14", r.index === 2, JSON.stringify(r));
  r = await agent({ op: "find", text: "harbor", step: true, back: true });
  r = await agent({ op: "find", text: "harbor", step: true, back: true });
  check("Shift+Enter from the first wraps to the last", r.index === 14, JSON.stringify(r));
  const y = await page.evaluate(() => scrollY);
  check("the current match is scrolled into view", y > 600, String(y));
  await page.screenshot({ path: join(shots, `find-far-${scheme}.png`), clip: { x: 0, y: 0, width: 900, height: 330 } });
  r = await agent({ op: "find", text: "harbor", step: true });
  check("and Enter from the last wraps to the first", r.index === 1, JSON.stringify(r));
  r = await agent({ op: "find", text: "Harbor", matchCase: true });
  check("Match case: only \"Harbor\"", r.total === 7, JSON.stringify(r));
  r = await agent({ op: "find", text: "harbor front" });
  check("refines as you type, across white space", r.total === 3, JSON.stringify(r));
  r = await agent({ op: "find", text: "brunch" });
  check("nothing found: 0, and no highlights left", r.total === 0 && JSON.stringify(await sizes()) === "[0,0]", JSON.stringify(r));
  // The page changes under the bar: the next step walks it again.
  await agent({ op: "find", text: "harbor" });
  await page.evaluate(() => { const p = document.createElement("p"); p.textContent = "A new harbor table."; document.getElementById("app").prepend(p); });
  await page.waitForTimeout(50);
  r = await agent({ op: "find", text: "harbor", step: true });
  check("a page that changed is searched again on the next step", r.total === 15, JSON.stringify(r));
  r = await agent({ op: "find", clear: true, select: true });
  const sel = await page.evaluate(() => String(getSelection()));
  check("closing clears the highlights and leaves the match selected", JSON.stringify(await sizes()) === "[0,0]" && /harbor/i.test(sel), `${JSON.stringify(await sizes())} "${sel}"`);
  check("no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// ---- 2. The frame (the parity harness) ----
{
  const out = join(here, "out");
  const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
    const file = join(here, path);
    if (!file.startsWith(out)) return res.writeHead(403).end();
    try {
      res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(await readFile(file));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const preset = scheme === "light" ? "alabaster-daylight" : "obsidian";
  const open = async (scene) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2, colorScheme: scheme });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${base}/out/harness.html?scene=${scene}&preset=${preset}`);
    await page.waitForTimeout(900);
    return { page, errors };
  };
  const around = async (page, sel, pad = 16, extra = {}) => {
    const b = await page.locator(sel).first().boundingBox();
    const x = Math.max(0, b.x - pad - (extra.left ?? 0)), y0 = Math.max(0, b.y - pad - (extra.top ?? 0));
    return { x, y: y0, width: Math.min(1280 - x, b.width + pad * 2 + (extra.left ?? 0) + (extra.right ?? 0)), height: Math.min(760 - y0, b.height + pad * 2 + (extra.top ?? 0) + (extra.bottom ?? 0)) };
  };

  let { page, errors } = await open("find");
  const count = (await page.locator(".lb-find-count").textContent())?.trim();
  check("frame: the find bar says 3 of 12", count === "3 of 12", count);
  check("frame: Match case is a pressed-in toggle", (await page.locator('[aria-label="Match case"]').getAttribute("aria-pressed")) === "false");
  await page.screenshot({ path: join(shots, `find-bar-${scheme}.png`), clip: await around(page, ".lb-find", 0, { top: 70, bottom: 150 }) });
  check("frame: no errors (find)", errors.length === 0, errors.join(" | "));
  await page.close();

  ({ page, errors } = await open("find-none"));
  const none = (await page.locator(".lb-find-count").textContent())?.trim();
  check("frame: nothing found says No matches and offers Ask about this page", none === "No matches" && (await page.getByText("Ask about this page").count()) === 1, none);
  await page.screenshot({ path: join(shots, `find-none-${scheme}.png`), clip: await around(page, ".lb-find", 0, { top: 70, bottom: 40 }) });
  await page.close();

  ({ page, errors } = await open("qr"));
  check("frame: the QR pop-out draws a code", (await page.locator(".lb-qr-code path").count()) === 1);
  const qrButtons = (await page.locator(".lb-qr-actions button").allInnerTexts()).map((t) => t.trim()).join("|");
  check("frame: Copy image and Save", qrButtons === "Copy image|Save", qrButtons);
  await page.screenshot({ path: join(shots, `find-qr-${scheme}.png`), clip: await around(page, ".lb-qr", 24, { top: 60 }) });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  check("frame: Esc closes the QR pop-out", (await page.locator(".lb-qr").count()) === 0);
  check("frame: no errors (qr)", errors.length === 0, errors.join(" | "));
  await page.close();

  // The address bar's menu: right-click the box while editing.
  ({ page, errors } = await open("frame"));
  await page.locator(".lb-addr-view").first().click();
  await page.waitForTimeout(300);
  await page.locator('.lb-addr input[aria-label="Address"]').click({ button: "right" });
  await page.waitForTimeout(500);
  const rows = await page.locator(".lens-app-menu .lens-pan-label").allTextContents();
  check("frame: the address bar's menu has Paste and go after Paste", rows.join("|").includes("Paste|Paste and go|Select all"), rows.join("|"));
  await page.screenshot({ path: join(shots, `find-address-menu-${scheme}.png`), clip: await around(page, ".lens-app-menu", 20, { top: 40, left: 120 }) });
  check("frame: no errors (address menu)", errors.length === 0, errors.join(" | "));
  await page.close();
  server.close();
}

await browser.close();
const failed = checks.filter((c) => !c.ok);
console.log(`find: ${checks.length - failed.length}/${checks.length} passed (${scheme})`);
process.exit(failed.length ? 1 : 0);

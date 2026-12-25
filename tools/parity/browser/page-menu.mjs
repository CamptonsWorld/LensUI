// Lens Browser's right-click menu in a real Chromium (Lens Browser's pages are WebView2, which is
// Chromium): the tab script as Lens injects it, real right-clicks on the page, unselected text,
// selected text, a link, an image, an image in a link, a text field, a password field and a video.
// Checks the rows each one gets, runs Copy, Select all, Copy link address and a keyboard pick, and
// that a site with its own menu keeps it. Screenshots go to shots/menu-*.png (docs/plans/context-menu.md).
// Also the find-and-share rows: Copy link to highlight (and the link it copies), Open link in split
// view and QR code for this page (docs/plans/find-and-share.md).
// Env: PARITY_CHROME, PARITY_PLAYWRIGHT, MENU_SCHEME=light, MENU_BEFORE=<old page_agent.js> (the "before" shot).
import { readFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { busyPage, tryAgain } from "./busy-page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const shots = join(here, "shots");
await mkdir(shots, { recursive: true });
const pw = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const chromium = pw.chromium ?? pw.default?.chromium;
const src = join(here, "../../../src-tauri/src/browser");
const scheme = process.env.MENU_SCHEME === "light" ? "light" : "dark";
const before = process.env.MENU_BEFORE;
const mark = "data:image/svg+xml;base64," + Buffer.from(await readFile(join(here, "../../../docs/brand/lens-logo.svg"))).toString("base64");
// The key Lens writes into the tab script and sends with what only Lens may ask for.
const KEY = "parity-key";
const agentJs = before ? await readFile(before, "utf8") : (await readFile(join(src, "page_agent.js"), "utf8")).replace('"" /*__LENS_MARK__*/', JSON.stringify(mark)).replace('"" /*__LENS_LEARN_KEY__*/', JSON.stringify(KEY));
const tabScript = [await readFile(join(src, "magic_snip.js"), "utf8"), await readFile(join(src, "page_menu.js"), "utf8"), await readFile(join(src, "page_find.js"), "utf8"), agentJs].join("\n");

const PHOTO = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="180" viewBox="0 0 280 180"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc4f5"/><stop offset="1" stop-color="#f7d9a8"/></linearGradient></defs><rect width="280" height="180" fill="url(#s)"/><circle cx="215" cy="48" r="22" fill="#fff3b0"/><path d="M0 140 L70 90 L120 125 L180 70 L280 135 L280 180 L0 180 Z" fill="#3d6b4f"/></svg>`;
const bg = scheme === "light" ? "#ffffff" : "#18181b", fg = scheme === "light" ? "#111" : "#e4e4e7";
const PAGE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Menu fixture</title>
<style>
  body{margin:0;font:16px/1.5 Arial,sans-serif;background:${bg};color:${fg}}
  section{position:absolute;box-sizing:border-box;padding:8px}
  #text{left:20px;top:20px;width:520px} #sel{left:20px;top:150px;width:520px}
  #link{left:20px;top:250px;width:520px} a{color:#3b82f6}
  #photo{left:20px;top:320px} #photo img{width:280px;height:180px;display:block}
  #linked{left:330px;top:320px} #linked img{width:160px;height:100px;display:block}
  #form{left:600px;top:20px;width:400px} input,textarea{font:15px Arial;padding:6px;width:320px;display:block;margin:6px 0}
  #video{left:600px;top:240px} video{width:400px;height:220px;background:#333;display:block}
  #own{left:600px;top:500px;width:300px;height:60px;background:#7c3aed22}
</style></head><body>
<section id="text"><p>Lens is a calm desktop for Windows. It adds a dock, a top bar, a launcher and themes, and keeps an AI helper off until you turn it on.</p></section>
<section id="sel"><p id="pick">Right-clicking selected words gives Copy and Search the web.</p></section>
<section id="link"><p>See <a id="guide" href="https://menu.test/guide">the Lens guide</a> for more.</p></section>
<section id="photo"><img id="cat" src="https://menu.test/cat.svg" alt="Hills at sunset"></section>
<section id="linked"><a href="https://menu.test/gallery"><img id="thumb" src="https://menu.test/cat.svg" alt="Gallery"></a></section>
<section id="form"><input id="name" value="Campton"><input id="pw" type="password" value="hunter2"><textarea id="note">teh quick brown fox</textarea></section>
<section id="video"><video id="vid" muted loop></video></section>
<section id="own">A site with its own menu</section>
<script>document.getElementById("own").addEventListener("contextmenu",(e)=>{e.preventDefault();window.__own=(window.__own||0)+1;});</script>
</body></html>`;

const browser = await chromium.launch(process.env.PARITY_CHROME ? { executablePath: process.env.PARITY_CHROME } : {});
const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 }, locale: "en-US", deviceScaleFactor: 2, colorScheme: scheme });
await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "https://menu.test" });
await ctx.addInitScript({ content: tabScript });
await ctx.route("https://menu.test/**", (route) => {
  const u = route.request().url();
  if (u.endsWith("/cat.svg")) return route.fulfill({ status: 200, contentType: "image/svg+xml", body: PHOTO });
  // A page that enforces Trusted Types, as YouTube does: any innerHTML write from a script throws.
  if (u.endsWith("/tt")) return route.fulfill({ status: 200, contentType: "text/html", headers: { "content-security-policy": "require-trusted-types-for 'script'" }, body: PAGE.replace(/<script>[\s\S]*?<\/script>/, "") });
  return route.fulfill({ status: 200, contentType: "text/html", body: PAGE });
});
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto("https://menu.test/");
await page.waitForTimeout(200);

let nonce = 1;
const agent = async (cmd) => JSON.parse(await page.evaluate(([n, c]) => window.__lensAgent.run(n, c), [nonce++, JSON.stringify({ key: KEY, learnKey: KEY, ...cmd })])).data;
const checks = [];
const check = (name, ok, detail = "") => {
  checks.push({ name, ok });
  console.log(`${ok ? "ok  " : "FAIL"} menu: ${name}${ok ? "" : ` — ${detail}`}`);
};
const center = async (sel) => { const b = await page.locator(sel).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
async function rightClick(x, y) {
  await page.mouse.click(10, 740); // close anything open
  await page.mouse.move(x, y);
  await page.mouse.click(x, y, { button: "right" });
  await page.waitForTimeout(320);
  return agent({ op: "menuStatus" });
}
// The menu and the spot it was opened from, with a margin of page around them.
const shot = async (name, at) => {
  const r = (await agent({ op: "menuStatus" })).rect || { x: at.x, y: at.y, w: 240, h: 420 };
  const x0 = Math.max(0, Math.min(r.x, at.x) - 28), y0 = Math.max(0, Math.min(r.y, at.y) - 28);
  const x1 = Math.min(1100, Math.max(r.x + r.w, at.x) + 28), y1 = Math.min(760, Math.max(r.y + r.h, at.y) + 28);
  return page.screenshot({ path: join(shots, `menu-${before ? "before-" : ""}${name}-${scheme}.png`), clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } });
};

if (before) {
  // The old menu, for the before/after sheet: the same list on unselected text.
  const p = await center("#text p");
  await page.mouse.click(p.x, p.y, { button: "right" });
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(shots, `menu-before-text-${scheme}.png`), clip: { x: p.x - 28, y: p.y - 28, width: 300, height: 480 } });
  await browser.close();
  process.exit(0);
}

// The page and unselected text: page rows, no selection rows.
let p = { x: 800, y: 620 };
let s = await rightClick(p.x, p.y);
check("empty page: Back, Forward, Reload first", s.open && JSON.stringify(s.last.groups[0]) === '["back","forward","reload"]', JSON.stringify(s.last));
check("empty page: Find, Print, Copy page link, QR code for this page", JSON.stringify(s.last.groups[1]) === '["find","print","copy_page_link","qr_code"]', JSON.stringify(s.last));
await shot("page", p);
p = await center("#text p");
s = await rightClick(p.x, p.y);
check("unselected text is the page menu (no Explain or Rewrite)", s.last.title === "Page" && !s.last.lens.includes("explain") && !s.last.lens.includes("rewrite"), JSON.stringify(s.last));

// Selected text.
await page.keyboard.press("Escape");
await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById("pick")); getSelection().removeAllRanges(); getSelection().addRange(r); });
p = await center("#pick");
await page.mouse.move(p.x, p.y);
await page.mouse.click(p.x, p.y, { button: "right" });
await page.waitForTimeout(320);
s = await agent({ op: "menuStatus" });
check("selected text: Copy and Search the web, Lens rows about it", s.last.title === "Selection" && s.last.groups[0][0] === "copy" && s.last.lens[0] === "ask", JSON.stringify(s.last));
await shot("selection", p);
await page.keyboard.press("Escape");
await page.waitForTimeout(200);
check("Esc closes the menu", !(await agent({ op: "menuStatus" })).open);
// Lens or Windows settling as the menu opens (a bar stepping aside, the tab taking focus) blurs the
// page for a moment: the menu stays (Campton, 2026-12-07: no menu on selected text).
await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById("pick")); getSelection().removeAllRanges(); getSelection().addRange(r); });
await page.mouse.click(p.x, p.y, { button: "right" });
await page.evaluate(() => dispatchEvent(new Event("blur")));
await page.waitForTimeout(120);
check("selected text: a blur as the menu opens doesn't close it", (await agent({ op: "menuStatus" })).open);
await page.waitForTimeout(400);
await page.evaluate(() => dispatchEvent(new Event("blur")));
await page.waitForTimeout(120);
check("a blur later still closes it", !(await agent({ op: "menuStatus" })).open);
// If the menu can't be drawn for this click, the page's own menu shows instead of nothing.
// (Hold-to-snip off: on Linux the menu event comes on press and waits for the release; Windows
// sends it after the release, which is the path checked here.)
await agent({ op: "menu", on: true, magic: false });
await page.evaluate(() => {
  const rects = Range.prototype.getClientRects;
  Range.prototype.getClientRects = function () { Range.prototype.getClientRects = rects; throw new Error("test: menu broke"); };
  window.__nativeMenu = null;
  addEventListener("contextmenu", (e) => { window.__nativeMenu = !e.defaultPrevented; }, { once: true });
  const r = document.createRange(); r.selectNodeContents(document.getElementById("pick")); getSelection().removeAllRanges(); getSelection().addRange(r);
});
await page.mouse.click(p.x, p.y, { button: "right" });
await page.waitForTimeout(200);
s = await agent({ op: "menuStatus" });
const native = await page.evaluate(() => window.__nativeMenu);
check("a menu that breaks leaves the page's own menu (never no menu), and says why", !s.open && native === true && /menu broke/.test(s.error), JSON.stringify({ open: s.open, native, error: s.error.slice(0, 60) }));
await agent({ op: "menu", on: true, magic: true });
await page.keyboard.press("Escape");
// Copy through the keyboard: open again, Down to Copy, Enter.
await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById("pick")); getSelection().removeAllRanges(); getSelection().addRange(r); });
await page.mouse.click(p.x, p.y, { button: "right" });
await page.waitForTimeout(320);
await page.keyboard.press("ArrowDown");
await page.keyboard.press("Enter");
await page.waitForTimeout(150);
const clipText = await page.evaluate(() => navigator.clipboard.readText().catch((e) => "ERR " + e));
check("Copy (picked with ↓ Enter) puts the selection on the clipboard", clipText.startsWith("Right-clicking selected words"), clipText);
check("the selection is still there after the menu closed", (await page.evaluate(() => String(getSelection()))).startsWith("Right-clicking"));
await page.evaluate(() => getSelection().removeAllRanges());

// Copy link to highlight (docs/plans/find-and-share.md): the third row on selected text.
await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById("pick")); getSelection().removeAllRanges(); getSelection().addRange(r); });
await page.mouse.click(p.x, p.y, { button: "right" });
await page.waitForTimeout(320);
s = await agent({ op: "menuStatus" });
check("selected text: Copy, Copy link to highlight, Search the web", JSON.stringify(s.last.groups[0]) === '["copy","copy_link_highlight","search_web"]', JSON.stringify(s.last));
await agent({ op: "events" });
await page.keyboard.press("ArrowDown");
await page.keyboard.press("ArrowDown");
await page.keyboard.press("Enter");
await page.waitForTimeout(150);
const frag = await page.evaluate(() => navigator.clipboard.readText().catch((e) => "ERR " + e));
check("Copy link to highlight copies a text fragment link", frag === "https://menu.test/#:~:text=Right%2Dclicking%20selected%20words%20gives%20Copy%20and%20Search%20the%20web.", frag);
check("and tells Lens, for the note", (await agent({ op: "events" })).some((e) => e.action === "copied_highlight"));
await page.evaluate(() => getSelection().removeAllRanges());

// A link.
p = await center("#guide");
s = await rightClick(p.x, p.y);
check("link: Open in new tab, Open in split view, Copy link address, Save link as", JSON.stringify(s.last.groups[0]) === '["open_link_tab","open_link_split","copy_link","save_link"]', JSON.stringify(s.last));
await shot("link", p);
// Copy link address.
await page.keyboard.press("ArrowDown");
await page.keyboard.press("ArrowDown");
await page.keyboard.press("ArrowDown");
await page.keyboard.press("Enter");
await page.waitForTimeout(150);
check("Copy link address copies the address", (await page.evaluate(() => navigator.clipboard.readText())) === "https://menu.test/guide");
// Open link in new tab goes to Lens.
await rightClick(p.x, p.y);
await page.keyboard.press("ArrowDown");
await page.keyboard.press("Enter");
await page.waitForTimeout(100);
const evs = await agent({ op: "events" });
check("Open link in new tab goes to Lens with the address", evs.some((e) => e.action === "open_link_tab" && e.linkUrl === "https://menu.test/guide"), JSON.stringify(evs));
// Open link in split view goes to Lens too (it opens the tab beside this one).
await rightClick(p.x, p.y);
await page.keyboard.press("ArrowDown");
await page.keyboard.press("ArrowDown");
await page.keyboard.press("Enter");
await page.waitForTimeout(100);
const evs2 = await agent({ op: "events" });
check("Open link in split view goes to Lens with the address", evs2.some((e) => e.action === "open_link_split" && e.linkUrl === "https://menu.test/guide"), JSON.stringify(evs2));

// An image, and an image in a link.
p = await center("#cat");
s = await rightClick(p.x, p.y);
check("image: Open, Save, Copy image, Copy image address", JSON.stringify(s.last.groups[0]) === '["open_image_tab","save_image","copy_image","copy_image_url"]', JSON.stringify(s.last));
await shot("image", p);
p = await center("#thumb");
s = await rightClick(p.x, p.y);
check("image in a link: image rows, then link rows", s.last.groups.length === 2 && s.last.groups[1][0] === "open_link_tab", JSON.stringify(s.last));

// A text field.
await page.click("#note");
await page.evaluate(() => { const t = document.getElementById("note"); t.focus(); t.setSelectionRange(0, 3); });
// On the selected word: a right-click elsewhere in a field moves the caret, as in every browser.
p = await page.locator("#note").boundingBox().then((b) => ({ x: b.x + 14, y: b.y + 15 }));
await page.mouse.click(p.x, p.y, { button: "right" });
await page.waitForTimeout(320);
s = await agent({ op: "menuStatus" });
check("text field with a selection: Undo/Redo, Cut/Copy/Paste/Select all, Lens Rewrite", s.last.title === "Text field" && s.last.groups[1].join() === "cut,copy,paste,select_all" && s.last.lens[0] === "rewrite", JSON.stringify(s.last));
await shot("field", p);
await page.keyboard.press("Escape");
// Paste: Lens hands the clipboard text back to the page (op "paste").
await page.evaluate(() => { const t = document.getElementById("note"); t.focus(); t.setSelectionRange(0, 3); });
await page.mouse.click(p.x, p.y, { button: "right" });
await page.waitForTimeout(320);
await agent({ op: "paste", text: "the" });
const note = await page.evaluate(() => document.getElementById("note").value);
check("Paste puts the text in where the selection was", note === "the quick brown fox", note);
// Select all in a field.
await page.mouse.click(10, 740);
await page.mouse.click(p.x, p.y, { button: "right" });
await page.waitForTimeout(320);
await page.keyboard.press("End");
await page.keyboard.press("Enter");
await page.waitForTimeout(100);
const selAll = await page.evaluate(() => { const t = document.getElementById("note"); return [t.selectionStart, t.selectionEnd, t.value.length]; });
check("Select all selects the whole field", selAll[0] === 0 && selAll[1] === selAll[2], JSON.stringify(selAll));
// Password field.
p = await center("#pw");
s = await rightClick(p.x, p.y);
check("password field: no Copy, no Cut, no Lens section", !s.last.groups.flat().includes("copy") && s.last.lens.length === 0, JSON.stringify(s.last));

// A video.
p = await center("#vid");
s = await rightClick(p.x, p.y);
check("video: Play, Unmute, Stop looping, Picture in picture", JSON.stringify(s.last.labels.slice(0, 4)) === '["Play","Unmute","Stop looping","Picture in picture"]', JSON.stringify(s.last));
await shot("video", p);

// A site with its own menu keeps it.
p = await center("#own");
const opened = (await agent({ op: "menuStatus" })).opened;
await page.mouse.click(10, 740);
await page.mouse.click(p.x, p.y, { button: "right" });
await page.waitForTimeout(250);
s = await agent({ op: "menuStatus" });
check("a site's own menu wins (Lens stays out)", s.opened === opened && (await page.evaluate(() => window.__own)) === 1, JSON.stringify(s));

// Near the bottom-right corner the menu flips to stay on screen.
s = await rightClick(1090, 750);
check("opens inside the window at the corner", s.open);

// On a page that enforces Trusted Types (YouTube): the menu and the Magic flyout are built
// without innerHTML, so they still show (coordinator, 2026-12-07: no Lens menu on YouTube).
await page.goto("https://menu.test/tt");
await page.waitForTimeout(200);
const enforced = await page.evaluate(() => { try { document.createElement("div").innerHTML = "<b>x</b>"; return false; } catch (_) { return true; } });
check("the Trusted Types page really refuses innerHTML", enforced);
await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById("pick")); getSelection().removeAllRanges(); getSelection().addRange(r); });
p = await center("#pick");
await page.mouse.click(p.x, p.y, { button: "right" });
await page.waitForTimeout(320);
s = await agent({ op: "menuStatus" });
check("Trusted Types page: selected text gets the menu with the Lens section", s.open && s.last && s.last.title === "Selection" && s.last.lens.length > 0 && !s.error, JSON.stringify({ open: s.open, last: s.last, error: s.error }));
await shot("trusted-types", p);
await page.keyboard.press("Escape");
await page.waitForTimeout(200);
p = await center("#text p");
await page.mouse.move(p.x, p.y);
await page.mouse.down({ button: "right" });
await page.waitForTimeout(560);
await page.mouse.up({ button: "right" });
await page.waitForTimeout(400);
const ms = await agent({ op: "magicStatus" });
check("Trusted Types page: hold right-click opens the Magic flyout", ms.open && !!ms.flyout, JSON.stringify({ open: ms.open, armed: ms.armed, phase: ms.phase }));
await page.keyboard.press("Escape");

// Lens acts on what the person presses, and nothing else.
const PRESS = `<!DOCTYPE html><title>Press fixture</title><style>a{position:absolute;left:40px;top:40px;font:16px/20px Arial}input{position:absolute;left:40px;top:300px;width:240px}</style>
<a id="guide" href="https://menu.test/guide">the Lens guide</a><input id="name" value="Campton"><script>(${busyPage})();document.getElementById("guide").addEventListener("click",(e)=>e.preventDefault());</script>`;
await ctx.route("https://menu.test/press", (route) => route.fulfill({ status: 200, contentType: "text/html", body: PRESS }));
await page.goto("https://menu.test/press");
await page.waitForTimeout(200);
{
  const lensOnly = "the menu runs only what a person presses";
  // ("focus" only says which side of a split view was pressed: a real press sends it anywhere.)
  const waiting = async () => (await agent({ op: "events" })).filter((e) => e.action !== "focus");
  await waiting();
  // Events a script makes: right-click, the shortcuts, Alt+click, a long press, and a held right button.
  const made = await page.evaluate(async () => {
    const link = document.getElementById("guide");
    const at = { bubbles: true, cancelable: true, composed: true, clientX: 60, clientY: 50 };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const right = new MouseEvent("contextmenu", { ...at, button: 2 });
    link.dispatchEvent(right);
    const menu = !!document.querySelector("lens-menu");
    for (const init of [{ key: "l", ctrlKey: true }, { key: "Tab", ctrlKey: true }, { key: "F12" }, { key: "F3" }, { key: "d", altKey: true }]) document.body.dispatchEvent(new KeyboardEvent("keydown", { ...at, ...init }));
    document.body.dispatchEvent(new KeyboardEvent("keyup", { ...at, key: "Control" }));
    link.dispatchEvent(new MouseEvent("click", { ...at, altKey: true }));
    link.dispatchEvent(new PointerEvent("pointerdown", { ...at, pointerType: "touch" }));
    await wait(600);
    link.dispatchEvent(new PointerEvent("pointerdown", { ...at, button: 2 }));
    await wait(500);
    link.dispatchEvent(new PointerEvent("pointerup", { ...at, button: 2 }));
    await wait(100);
    return { menu, magic: !!document.querySelector("lens-magic"), cancelled: right.defaultPrevented };
  });
  check(`${lensOnly}: an event it makes opens nothing`, !made.menu && !made.magic && !made.cancelled, JSON.stringify(made));
  const none = await waiting();
  check(`${lensOnly}: an event it makes sends Lens nothing`, none.length === 0, JSON.stringify(none));

  // The real menu, open: nothing the page can reach leads to a row.
  const link = await center("#guide");
  await page.mouse.click(link.x, link.y, { button: "right" });
  await page.waitForTimeout(60);
  const reach = await page.evaluate(() => {
    const host = document.querySelector("lens-menu");
    if (!host) return null;
    const inner = [];
    for (const k in host) { let v; try { v = host[k]; } catch (_) { continue; } if (v instanceof Node && v.getRootNode() instanceof ShadowRoot) inner[inner.length] = k; }
    for (const a of [...document.getAnimations(), ...host.getAnimations({ subtree: true })]) if (a.effect && a.effect.target && a.effect.target !== host) inner[inner.length] = "animation";
    let internals = false;
    try { internals = !!host.attachInternals().shadowRoot; } catch (_) { /* refused */ }
    for (const t of ["mousedown", "mouseup", "click"]) host.dispatchEvent(new MouseEvent(t, { bubbles: true, composed: true }));
    host.click();
    host.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, composed: true }));
    host.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, composed: true }));
    return { own: Object.keys(host).length + Object.getOwnPropertyNames(host).length, shadow: host.shadowRoot, inner, internals };
  });
  check(`${lensOnly}: its element gives nothing away`, !!reach && reach.own === 0 && reach.shadow === null && !reach.inner.length && !reach.internals, JSON.stringify(reach));
  await page.waitForTimeout(250);
  const mid = await agent({ op: "menuStatus" });
  check(`${lensOnly}: the menu is still open and nothing was sent`, mid.open && (await waiting()).length === 0, JSON.stringify(mid));

  // The person presses "Open link in new tab". Lens hears exactly that, and only Lens can collect it.
  await page.mouse.click(mid.rect.x + 60, mid.rect.y + 20);
  await page.waitForTimeout(250);
  const asked = await page.evaluate(() => {
    const out = [];
    for (const cmd of [{ op: "events" }, { op: "events", key: "" }, { op: "events", key: "x" }, { op: "menu", on: false, magic: false }]) out[out.length] = window.__lensAgent.run(1, cmd);
    try { window.__lensMarkEvent("explain", { text: "x" }); } catch (_) { /* refused */ }
    return out;
  });
  const sent = await waiting();
  check(`${lensOnly}: a real press sends Lens the row that was pressed`, sent.length === 1 && sent[0].action === "open_link_tab" && sent[0].linkUrl === "https://menu.test/guide", JSON.stringify(sent));
  check(`${lensOnly}: a page asking for the choices gets none and takes none`, !asked.join("").includes("open_link_tab"), JSON.stringify(asked));

  // Paste, from the keyboard this time.
  const field = await center("#name");
  await page.mouse.click(field.x, field.y);
  await page.mouse.click(field.x, field.y, { button: "right" });
  await page.waitForTimeout(320);
  const rows = (await agent({ op: "menuStatus" })).last;
  await waiting();
  for (const id of ["undo", "redo", "paste"]) if (rows.groups.flat().includes(id)) await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(250);
  const pasted = await waiting();
  check(`${lensOnly}: Paste comes from the person's key, once`, pasted.length === 1 && pasted[0].action === "paste", JSON.stringify(pasted));

  // What the page saw go past while all that was drawn and pressed, and what it can call again.
  const after = await page.evaluate(tryAgain);
  check(`${lensOnly}: none of its nodes or choices pass through the page`, after.length === 0, after.join(", "));
  const last = await waiting();
  check(`${lensOnly}: nothing is left for it to call`, last.length === 0, JSON.stringify(last));
}

// The keyboard and a finger open and work the menu too.
await page.goto("https://menu.test/");
await page.waitForTimeout(200);
for (const keys of ["ContextMenu", "Shift+F10"]) {
  await page.mouse.click(10, 740);
  await page.focus("#guide");
  await agent({ op: "events" });
  await page.keyboard.press(keys);
  await page.waitForTimeout(320);
  s = await agent({ op: "menuStatus" });
  const open = s.open;
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  const got = await agent({ op: "events" });
  check(`${keys} opens the menu, and Enter runs a row`, open && got.some((e) => e.action === "open_link_tab"), JSON.stringify({ open, last: s.last, got }));
}
{
  const cdp = await ctx.newCDPSession(page);
  p = await center("#guide");
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await page.mouse.click(p.x, p.y, { button: "right" });
  await page.waitForTimeout(320);
  s = await agent({ op: "menuStatus" });
  await agent({ op: "events" });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: s.rect.x + 60, y: s.rect.y + 20 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(400);
  const got = await agent({ op: "events" });
  check("a tap runs a row", s.open && got.some((e) => e.action === "open_link_tab"), JSON.stringify({ open: s.open, got }));
}

check("no page errors", errors.length === 0, errors.join(" | "));
await browser.close();
const failed = checks.filter((c) => !c.ok);
console.log(`menu: ${checks.length - failed.length}/${checks.length} passed (${scheme})`);
process.exit(failed.length ? 1 : 0);

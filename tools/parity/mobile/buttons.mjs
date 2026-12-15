// Every button on the Lens Mobile phone page, tapped one by one in a headless phone, with the
// website's pretend PC (tools/site/mobile-demo.js) on the other end of the sealed link. Each tap
// must send the PC something (or be one of the page's own controls, listed below), and the page
// must log no errors. Also writes a screenshot of every tab, portrait, and Desk sideways.
//   ROBUST_PLAYWRIGHT=/opt/node22/lib/node_modules/playwright/index.mjs node tools/parity/mobile/buttons.mjs [outdir]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../..");
const src = path.join(root, "src-tauri/src/mobile/page");
const out = path.resolve(process.argv[2] || path.join(here, "buttons"));
fs.mkdirSync(out, { recursive: true });
const pwPath = process.env.ROBUST_PLAYWRIGHT;
const { chromium } = pwPath ? await import(pathToFileURL(pwPath).href) : createRequire(import.meta.url)("playwright");

// The page as the website serves it (tools/site/build.mjs): the demo PC loads first.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lens-mobile-buttons-"));
for (const f of ["seal.js", "mobile.js", "mobile.css", "icon.svg"]) fs.copyFileSync(path.join(src, f), path.join(dir, f));
fs.copyFileSync(path.join(root, "tools/site/mobile-demo.js"), path.join(dir, "demo.js"));
const html = fs
  .readFileSync(path.join(src, "index.html"), "utf8")
  .replace(/<link rel="manifest"[^>]*>\n?/, "")
  .replace(/(href|src)="\/(?!\/)/g, '$1="')
  .replace('<script src="seal.js">', '<script src="demo.js"></script>\n<script src="seal.js">');
fs.writeFileSync(path.join(dir, "index.html"), html);
const url = pathToFileURL(path.join(dir, "index.html")).href;

// Buttons that only change the page itself (no message to the PC is expected).
const LOCAL = /^(desktypebtn|deskchrome|chatsend|clsend|clcopy|clread|opensheet|closesheet|showtour|tournext|tourskip|homescreen|msleep)$|data-mod=|data-seg=|data-cl=/;
// Not tapped: Forget unpairs the phone, and a game opens the controller (tested by shoot.mjs).
const SKIP = /^forget$|data-game=/;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.addInitScript(() => {
  const iv = setInterval(() => {
    const P = window.WebSocket && window.WebSocket.prototype;
    if (P && P.handle && !P.__tapped) {
      const h = P.handle;
      P.handle = function (m) { (window.__sent ||= []).push(m); return h.apply(this, arguments); };
      P.__tapped = 1;
      clearInterval(iv);
    }
  }, 5);
});
const fresh = async (tab) => {
  await page.goto(url);
  await page.waitForTimeout(600);
  await page.evaluate((t) => window.__lensMobile.setTab(t), tab);
  await page.waitForTimeout(250);
};

let failed = 0;
const tabs = ["desk", "chat", "agents", "apps", "claude", "pad", "keys", "media", "play"];
for (const tab of tabs) {
  await fresh(tab);
  await page.screenshot({ path: path.join(out, `${tab}.png`) });
  const buttons = await page.evaluate((t) => [...document.querySelectorAll(`#tab-${t} button`)].map((b, i) => ({ i, key: b.id || [...b.attributes].filter((a) => a.name.startsWith("data-")).map((a) => `${a.name}=${a.value}`).join(" "), label: (b.getAttribute("aria-label") || b.textContent || "").trim().replace(/\s+/g, " ").slice(0, 36) })), tab);
  for (const b of buttons) {
    if (SKIP.test(b.key)) continue;
    await fresh(tab);
    // Slides live behind the Slides switch.
    if (tab === "media" && /slide|show|Black|Back/.test(b.label)) await page.click('[data-seg="slides"]');
    const at = await page.evaluate(([t, i]) => {
      window.__sent = [];
      const el = document.querySelectorAll(`#tab-${t} button`)[i];
      if (!el || !el.offsetParent) return null;
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, [tab, b.i]);
    if (!at) continue; // shown only in another state (sideways rail, the open controller)
    await page.touchscreen.tap(at.x, at.y);
    await page.waitForTimeout(250);
    const sent = (await page.evaluate(() => window.__sent || [])).filter((m) => !/^(ping|frame|agents|list|hello)$/.test(m.t));
    const ok = sent.length > 0 || LOCAL.test(b.key);
    if (!ok) failed++;
    console.log(`${ok ? "PASS" : "FAIL"} ${tab.padEnd(6)} ${b.label.padEnd(36)} ${sent.map((m) => JSON.stringify(m)).join(" ").slice(0, 90)}`);
  }
}

// Closing a window from its X: the PC is asked, and the row goes.
await fresh("apps");
const before = await page.locator("#winlist .win").count();
await page.locator("#winlist .winx").first().tap();
await page.waitForTimeout(400);
const closeSent = await page.evaluate(() => (window.__sent || []).some((m) => m.t === "win" && m.a === "close"));
const after = await page.locator("#winlist .win").count();
const closeOk = closeSent && after === before - 1;
if (!closeOk) failed++;
console.log(`${closeOk ? "PASS" : "FAIL"} apps   close a window from its X (${before} -> ${after})`);

// The gear: Simple and Advanced hold the same settings, the phone's look changes the page, and a
// change to the PC's look is asked of the PC and can be undone.
await fresh("apps");
const step = async (ok, what) => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"} gear   ${what}`); };
await page.tap("#opensheet");
await step(await page.locator("#sadv").isHidden(), "Simple opens with More options closed");
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(out, "gear-simple.png") });
await page.tap("#smore");
await step(await page.locator("#sadv").isVisible(), "More options opens the rest in place");
await page.tap('#smode [data-mode="advanced"]');
await step((await page.locator("#sadv").isVisible()) && (await page.locator("#smore").isHidden()), "Advanced is the same sheet with More options open");
await page.locator("#sadv").scrollIntoViewIfNeeded();
await page.screenshot({ path: path.join(out, "gear-advanced.png") });
await page.evaluate(() => document.getElementById("sbody").scrollTo(0, 0));
await page.tap('#plook [data-look="light"]');
await step(await page.evaluate(() => document.documentElement.classList.contains("light")), "Light paints the phone light");
await page.screenshot({ path: path.join(out, "gear-light.png") });
await page.tap('#plook [data-look="dark"]');
await page.tap('#paccent [data-c="#34D399"]');
await step((await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim())) === "#34D399", "the phone's accent follows the swatch");
await page.evaluate(() => { window.__sent = []; document.getElementById("sbody").scrollTo(0, 0); });
await page.tap('#pcpacks [data-pack="nord-frost"]');
await page.waitForTimeout(300);
await step(await page.evaluate(() => window.__sent.some((m) => m.t === "look" && m.k === "pack" && m.v === "nord-frost")), "picking a theme asks the PC for it");
await step((await page.locator("#pcpack").textContent()) === "Nord Frost", "the PC's answer shows as the theme in use");
await step(await page.locator("#toastundo").isVisible(), "the change offers Undo");
await page.tap("#toastundo");
await page.waitForTimeout(300);
await step(await page.evaluate(() => window.__sent.some((m) => m.t === "look" && m.k === "undo")), "Undo asks the PC to put it back");
await step((await page.locator("#pcpack").textContent()) === "Obsidian", "and the theme is back");
await page.tap('#pstart [data-start="chat"]');
await page.reload();
await page.waitForTimeout(600);
await step((await page.evaluate(() => document.body.dataset.tab)) !== "", "the page opens after a reload");

// Lens Music on the Media tab.
await fresh("media");
await page.tap("#mlyrics");
await page.waitForTimeout(700);
await step((await page.locator("#lyrlines p").count()) > 3, "Lyrics shows the words");
await step((await page.locator("#lyrlines p.on").count()) === 1, "and lights the line being sung");
await page.screenshot({ path: path.join(out, "media-lyrics.png") });
await page.tap("#msleep");
await page.tap('#msleeppick [data-min="30"]');
await page.waitForTimeout(300);
await step((await page.locator("#msleeplabel").textContent()).includes("min"), "the sleep timer shows on its key");

// Claude mode: the pretend Claude app (mobile-demo.js) is open but not in front.
const cstep = async (ok, what) => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"} claude ${what}`); };
await fresh("desk");
await cstep(await page.locator("#clcard").isHidden(), "no Claude card while Claude isn't in front");
await page.evaluate(() => window.__lensDemoPC.handle({ t: "claude", a: "open" }));
await page.waitForTimeout(500);
await cstep((await page.evaluate(() => document.body.dataset.tab)) === "claude", "Claude coming to the front turns the phone into Claude mode");
await cstep(await page.locator(".tabs").isHidden(), "and Lens Mobile's own tabs step aside");
await cstep((await page.locator("#clchats .win").count()) === 4, "the chats are listed");
await page.screenshot({ path: path.join(out, "claude-list.png") });
await page.tap("#clback");
await page.waitForTimeout(300);
await cstep((await page.evaluate(() => document.body.dataset.tab)) === "desk" && (await page.locator("#clcard").isHidden()), "Back goes home, and Not now holds until Claude leaves the front");
await page.evaluate(() => window.__lensMobile.setTab("apps"));
await page.waitForTimeout(200);
await page.tap("#clapp");
await page.waitForTimeout(400);
await cstep((await page.evaluate(() => document.body.dataset.tab)) === "claude", "the Claude key on Apps opens Claude mode");
await page.evaluate(() => { window.__sent = []; });
await page.locator("#clchats .winmain").nth(1).tap();
await page.waitForTimeout(400);
await cstep(await page.evaluate(() => window.__sent.some((m) => m.t === "claude" && m.a === "go")), "tapping a chat opens it in Claude");
await page.tap('#clseg [data-cl="chat"]');
await page.fill("#clin", "Add a dessert");
await page.tap("#clsend");
await page.waitForTimeout(300);
await cstep(await page.evaluate(() => window.__sent.some((m) => m.t === "claude" && m.a === "send" && m.s === "Add a dessert")), "Send types the message into Claude");
await cstep(await page.locator("#clstop").isVisible(), "Stop shows while Claude works");
await page.screenshot({ path: path.join(out, "claude-chat-busy.png") });
await page.waitForTimeout(1400);
await cstep(await page.locator("#clstop").isHidden(), "and goes when Claude is done");
await page.screenshot({ path: path.join(out, "claude-chat.png") });
await page.tap('#clseg [data-cl="needs"]');
await page.waitForTimeout(200);
await cstep((await page.locator("#clasks .clask").count()) === 1, "Needs you shows what Claude waits for");
await page.screenshot({ path: path.join(out, "claude-needs.png") });
await page.locator("#clasks .clask button.primary").tap();
await page.waitForTimeout(400);
await cstep(await page.evaluate(() => window.__sent.some((m) => m.t === "claude" && m.a === "press")), "Allow presses Claude's own button");
await cstep((await page.locator("#clasks .clask").count()) === 0, "and the card goes");

// Desk sideways.
await page.setViewportSize({ width: 852, height: 393 });
await fresh("desk");
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(out, "desk-sideways.png") });

await browser.close();
fs.rmSync(dir, { recursive: true, force: true });
if (errors.length) { failed++; console.log("FAIL page errors:", errors.slice(0, 5)); }
console.log(failed ? `${failed} failed` : "all buttons answered", "- shots in", out);
process.exit(failed ? 1 : 0);

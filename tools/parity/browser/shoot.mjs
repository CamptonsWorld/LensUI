// Screenshots Lens Browser scenes × presets, smoke-tests the injected page agent, and writes a
// contact sheet per preset. Env: PARITY_CHROME, PARITY_PLAYWRIGHT, PARITY_OUT (copy shots there),
// PARITY_SCALE (device pixel ratio, 1 by default).
import { createServer } from "node:http";
import { readFile, mkdir, writeFile, copyFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { busyPage, tryAgain } from "./busy-page.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "out");
const shots = join(here, "shots");
await mkdir(shots, { recursive: true });
const { chromium } = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");
const AAA = ["reader", "newtab", "newtab-empty", "suggest", "loading", "error-dns", "error-cert", "error-offline", "history", "downloads", "downloads-empty", "import-pick"];
const ONLY = process.env.PARITY_SCENES?.split(",");
const ALL_SCENES = ["make", "doc", "doc-outline", "doc-empty", "menu-tab", "tips-top", "tips-foot", "tips-tile", "sidebar", "sidebar-stack", "sidebar-many", "sidebar-plan", "sidebar-stack-plan", "sidebar-right", "frame", "agent", "approval", "transcript", "address", "customise", "settings", "profile", "settings-import", "settings-horizontal", "settings-privacy", "settings-sites", "settings-downloads", "settings-access", "settings-languages", "settings-search", "settings-extras", "settings-about", "import", "ai", "ai-hookups", "timeline", "results", "aioff", "horizontal", "locked", "presentation", ...AAA, "split", "split-drop", "tab-pair", "shield", "shield-off", "import-arc",
  "tabs-vertical", "tabs-curved", "tabs-joined", "tabs-compact", "tabs-dynamic", "tabs-merged", "tabs-customise",
  "setup-welcome", "setup-tour", "setup-tour-colour", "newtab-aurora", "newtab-drift", "newtab-glow", "newtab-paper", "newtab-small", "tabs-tint", "setup-import", "setup-look", "setup-look-sidebar", "setup-theme", "setup-theme-light", "setup-privacy", "setup-ai", "setup-done",
  "search-place", "search-calc", "search-units", "search-inline", "search-newtab", "peek", "peek-leave", "addr-open", "setup-passwords", "signins",
  "palette", "palette-search", "palette-actions", "shortcuts", "cycler", "find", "find-none", "qr",
  "tabs-picked", "tab-menu-full", "tab-menu-space", "tab-menu-rename", "read-aloud",
  "layout-lens", "layout-top", "layout-side", "layout-sidebar", "layout-compact", "layout-rail", "layout-sidebar-plus", "layout-customise", "newtab-custom", "newtab-look", "you-menu", "launcher", "pins", "pin-menu", "split-four", "setup-look-more", "setup-theme-more", "setup-newtab", "newtab-rain", "launcher-google", "settings-google", "settings-google-off", "setup-google"];
const SCENES = ONLY ? ALL_SCENES.filter((s) => ONLY.includes(s)) : ALL_SCENES;
const SIZES = { presentation: [1440, 1720], "ai-hookups": [1440, 1560] };
const PRESETS = (process.env.PARITY_PRESETS || "obsidian,alabaster-daylight").split(",");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = join(here, path);
  if (!file.startsWith(out) && !file.startsWith(shots)) return res.writeHead(403).end();
  try {
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.PARITY_CHROME ? { executablePath: process.env.PARITY_CHROME } : {});
const report = [];

for (const preset of PRESETS) {
  for (const scene of SCENES) {
    const [vw, vh] = SIZES[scene] ?? [1440, 860];
    const page = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: Number(process.env.PARITY_SCALE || process.env.PARITY_DPR) || 1 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && !/favicon/.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
    await page.goto(`${base}/out/harness.html?scene=${scene}&preset=${preset}`);
    await page.waitForTimeout(800);
    // Hover tooltips: rest the pointer on a control and wait for the pill.
    const HOVER = { "tips-top": '[aria-label="Reload"], [aria-label^="Reload"]', "tips-foot": ".lb-side-foot .lb-foot-btn", "tips-tile": ".lb-htile" };
    if (scene === "layout-sidebar-plus") {
      await page.locator('.lb-side [aria-label="New"]').first().click();
      await page.waitForTimeout(300);
      if (!(await page.locator(".lb-plus-menu").count())) errors.push("the + menu did not open");
    }
    if (scene === "launcher-google") {
      const plus = page.locator(".lb-strip-new").first();
      const b = await plus.boundingBox();
      if (b) {
        await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
        await page.waitForTimeout(700);
        if (!(await page.locator(".lb-launch .lb-launch-tiles.is-google .lb-launch-tile").count())) errors.push("no Google tiles in the + list");
        if ((await page.locator('.lb-launch [aria-description*="opened lately"]').count()) !== 3) errors.push("not three recent Google files");
        await page.screenshot({ path: new URL(`./shots/${preset}-launcher-google-open.png`, import.meta.url).pathname });
      } else errors.push("no + in the tab row");
    }
    if (scene === "settings-google") {
      await page.locator(".lbs-more > summary").first().click();
      await page.waitForTimeout(200);
      await page.screenshot({ path: new URL(`./shots/${preset}-settings-google-more.png`, import.meta.url).pathname });
    }
    if (scene === "launcher") {
      const plus = page.locator(".lb-strip-new").first();
      const b = await plus.boundingBox();
      if (!b) errors.push("no + in the tab row");
      else {
        // Resting the pointer on + opens it (2026-12-07, Campton: hover, not a hold).
        await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
        await page.waitForTimeout(700);
        if (!(await page.locator(".lb-launch").count())) errors.push("resting on + did not open Start something new");
        if (!(await page.locator(".lb-launch .lb-launch-tile").count())) errors.push("no Lens apps in the + list");
        const first = await page.locator(".lb-launch [role=menuitem]").nth(1).getAttribute("class");
        if (!/lb-launch-item/.test(first ?? "")) errors.push("New tab and Chat aren't first");
        await page.screenshot({ path: new URL(`./shots/${preset}-launcher-open.png`, import.meta.url).pathname });
        // Wandering off folds it away.
        await page.mouse.move(Math.max(20, b.x - 500), b.y + 400, { steps: 4 });
        await page.waitForTimeout(900);
        const left = await page.locator(".lb-launch").count();
        if (left) errors.push(`the + list stayed after the pointer left (${await page.locator(".lb-launch").first().getAttribute("class")})`);
        // Right-click opens it too, and it stays until a click away.
        await plus.click({ button: "right" });
        await page.waitForTimeout(500);
        if (!(await page.locator(".lb-launch").count())) errors.push("right-click on + did not open the list");
      }
    }
    if (scene === "you-menu") {
      await page.locator(".lb-side .lb-hspace.is-you").first().click();
      await page.waitForTimeout(300);
      if (!(await page.locator(".lb-you-menu").count())) errors.push("the You menu did not open");
      if (!(await page.locator(".lb-you-menu", { hasText: "Settings" }).count())) errors.push("no Settings in the You menu");
    }
    if (scene === "layout-sidebar" && !(await page.locator(".lb-side .lb-side-addr .lb-addr").count())) errors.push("no address in the pane");
    if (scene === "addr-open") {
      await page.locator(".lb-addr-view").first().click();
      await page.waitForTimeout(500);
      if (!(await page.locator("#lb-suggest [role='option'], #lb-suggest li").count())) errors.push("no drop-down when the address bar was clicked");
    }
    if (scene === "peek") {
      await page.locator('[aria-label="Hide sidebar"]').first().click();
      await page.waitForTimeout(300);
      const show = page.locator('[aria-label="Show sidebar"]').first();
      const sb = await show.boundingBox();
      await show.hover();
      await page.waitForTimeout(700);
      if (!(await page.locator(".lb-peek").count())) errors.push("no hover preview of the pane");
      const keep = page.locator('.lb-peek [aria-label="Keep the pane open"]').first();
      if (!(await keep.count())) errors.push("no Keep the pane open key in the floating pane");
      else if (sb) {
        // The pane opens with its keep-open key under the pointer (2026-12-07, Campton).
        const under = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("[aria-label]")?.getAttribute("aria-label"), [sb.x + sb.width / 2, sb.y + sb.height / 2]);
        if (under !== "Keep the pane open") errors.push(`the pointer lands on "${under}", not Keep the pane open`);
      }
      // The gear sits at the bottom left of the pane, floating or docked (2026-12-08, Campton).
      if (!(await page.locator('.lb-peek .lb-side-foot [aria-label="Browser settings"]').count())) errors.push("no settings gear at the foot of the pane");
      // A click inside (the You button) must act, not dock the pane.
      const you = page.locator(".lb-peek .lb-hspace").first();
      if (await you.count()) {
        await you.click();
        await page.waitForTimeout(250);
        if (!(await page.locator(".lb-peek .lb-space-menu").count())) errors.push("a click in the floating pane did not reach its button");
      }
    }
    if (scene === "peek-leave") {
      // Leaving, the floating pane slides out (never snaps away), then goes.
      await page.locator('[aria-label="Hide sidebar"]').first().click();
      await page.waitForTimeout(300);
      await page.locator('[aria-label="Show sidebar"]').first().hover();
      await page.waitForTimeout(700);
      await page.mouse.move(900, 500);
      await page.waitForTimeout(330);
      if (!(await page.locator(".lb-peek.is-leaving").count())) errors.push("the floating pane did not slide out when the pointer left");
      await page.screenshot({ path: new URL(`./shots/obsidian-peek-leave-mid.png`, import.meta.url).pathname });
      await page.waitForTimeout(600);
      if (await page.locator(".lb-peek").count()) errors.push("the floating pane stayed after sliding out");
    }
    if (scene === "pins") {
      // Pinned tabs live in the tab row under the address bar, as just their icons.
      if ((await page.locator(".lb-strip .lb-stab.is-pinned.is-icon").count()) < 2) errors.push("pinned tabs aren't icons in the tab row");
      if (await page.locator(".lb-side .lb-pinrow").count()) errors.push("pinned tabs also drawn in the pane");
      const pin = page.locator(".lb-strip .lb-stab.is-pinned.is-icon").first();
      if (await pin.count()) {
        const before = (await pin.boundingBox())?.width ?? 0;
        await pin.hover();
        await page.waitForTimeout(450);
        await page.screenshot({ path: new URL(`./shots/obsidian-pins-hover.png`, import.meta.url).pathname });
        const grown = page.locator(".lb-strip .lb-stab.is-pinned:not(.is-icon)").first();
        const after = (await grown.boundingBox())?.width ?? 0;
        if (!(after > before + 20)) errors.push(`a hovered pin didn't open out to its name (${before}px to ${after}px)`);
        await page.mouse.move(5, 500);
        await page.waitForTimeout(450);
      }
    }
    if (scene === "pin-menu") {
      const tile = page.locator(".lb-strip .lb-stab.is-pinned.is-sleeping").first();
      if (await tile.count()) await tile.click({ button: "right" });
      else errors.push("no pinned tab to right-click");
      await page.waitForTimeout(500);
      if (!(await page.locator(".lb-ctxmenu", { hasText: "Close (stays pinned)" }).count())) errors.push("a pinned tab's menu doesn't say it stays pinned");
      if (!(await page.locator(".lb-ctxmenu", { hasText: "Unpin" }).count())) errors.push("no Unpin in a pinned tab's menu");
    }
    if (scene === "setup-look-more" || scene === "setup-theme-more") {
      const more = page.locator(".lb-setup-more summary").first();
      if (await more.count()) { await more.click(); await page.waitForTimeout(300); }
      else errors.push("no More in this setup step");
      if (scene === "setup-look-more" && !(await page.locator(".lb-setup-more .lb-presets").count())) errors.push("More doesn't hold the layouts");
      if (scene === "setup-look-more" && !(await page.locator('[aria-label="Pinned tabs"]').count())) errors.push("no pinned tabs choice in setup");
      if (scene === "setup-theme-more" && !(await page.locator(".lb-setup-more .lb-backdrops, .lb-setup-more [aria-label*=ackdrop]").count())) errors.push("no backdrop picker under More");
    }
    if (scene === "setup-newtab" && !(await page.locator(".lb-setup-newtab [aria-label^='Show ']").count())) errors.push("the new tab step has no parts to switch");
    if (scene === "newtab-rain" && (await page.locator('.lb-newtab-stage[data-weather="rain"] .lb-nt-sky').count()) !== 1) errors.push("a rainy day doesn't colour the new tab");
    if (scene === "split-four") {
      if ((await page.locator(".lb-split-mock").count()) !== 4) errors.push("a four-tab split doesn't show four pages");
      if ((await page.locator(".lb-strip .lb-stab.is-split").count()) !== 4) errors.push("not every tab in the split is marked in the tab row");
    }
    if (scene === "menu-tab") {
      const el = page.locator(".lb-side .lb-tab").nth(1);
      if (await el.count()) await el.click({ button: "right" });
      else errors.push("no tab row to right-click");
      await page.waitForTimeout(500);
    }
    // Tab tools (docs/plans/tab-tools.md): right-click a picked tab, or a lone one, then open a row in place.
    const TAB_MENU = { "tabs-picked": ["t2"], "tab-menu-full": ["t9"], "tab-menu-space": ["t9", "Move to space"], "tab-menu-rename": ["t2", "Rename tab"] };
    if (TAB_MENU[scene]) {
      const [id, row] = TAB_MENU[scene];
      const el = page.locator(`.lb-side [data-tab-id="${id}"]`).first();
      if (await el.count()) await el.click({ button: "right" });
      else errors.push(`no tab ${id} to right-click`);
      await page.waitForTimeout(400);
      if (!(await page.locator(".lb-ctxmenu").count())) errors.push("no tab menu");
      if (scene === "tabs-picked" && !(await page.locator(".lb-ctxmenu-head", { hasText: "3 tabs selected" }).count())) errors.push("the menu isn't for the 3 picked tabs");
      if (row) {
        await page.locator(".lb-ctxmenu-item", { hasText: row }).first().click();
        await page.waitForTimeout(300);
      }
    }
    if (scene === "read-aloud" && !(await page.locator(".lb-ra").count())) errors.push("no read aloud player");
    if (HOVER[scene]) {
      const el = page.locator(HOVER[scene]).first();
      if (await el.count()) await el.hover();
      else errors.push(`no control for ${scene}`);
      await page.waitForTimeout(900);
    }
    const name = `${preset}-${scene}.png`;
    await page.screenshot({ path: join(shots, name) });
    report.push({ preset, scene, ok: errors.length === 0, errors, file: name });
    console.log(`${errors.length ? "FAIL" : "ok  "} ${preset} ${scene}${errors.length ? "\n      " + errors.join("\n      ") : ""}`);
    await page.close();
  }
  const cells = SCENES.map((s) => `<figure><img src="../shots/${preset}-${s}.png"><figcaption>${s}</figcaption></figure>`).join("");
  await writeFile(join(out, `sheet-${preset}.html`), `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#111;color:#bbb;font:12px system-ui"><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px">${cells}</div><style>figure{margin:0}img{width:100%;display:block;border-radius:6px}figcaption{padding:4px 2px}</style></body></html>`);
  const sheet = await browser.newPage({ viewport: { width: 2400, height: 900 } });
  await sheet.goto(`${base}/out/sheet-${preset}.html`);
  await sheet.waitForTimeout(400);
  await sheet.screenshot({ path: join(shots, `contact-${preset}.png`), fullPage: true });
  await sheet.close();
}

// ---- Page-agent smoke test: the real injected script on a hostile page ----
const checks = [];
const check = (name, ok, detail = "") => { checks.push({ name, ok, detail }); console.log(`${ok ? "ok  " : "FAIL"} agent: ${name}${ok ? "" : ` — ${detail}`}`); };
{
  const page = await browser.newPage();
  await page.goto(`${base}/out/agent-page.html`);
  const run = (nonce, cmd) => page.evaluate(([n, c]) => JSON.parse(window.__lensAgent.run(n, JSON.stringify(c))), [nonce, cmd]);
  const r1 = await run(11, { op: "snapshot" });
  check("agent can't be replaced by the page", r1.nonce === 11 && r1.ok && typeof r1.data === "object", JSON.stringify(r1).slice(0, 120));
  const snap = r1.data;
  check("snapshot lists interactive elements", snap.elements.length >= 6, String(snap.elements.length));
  check("snapshot sees the password field", snap.hasPasswordField === true);
  check("notes pick up the fee", snap.notes.some((n) => /\$25/.test(n)), JSON.stringify(snap.notes));
  const submit = snap.elements.find((e) => e.text === "Complete reservation");
  const signin = snap.elements.find((e) => e.text === "Sign in");
  const party = snap.elements.find((e) => e.name === "party");
  check("submit button is reported in a form", submit && submit.inForm && submit.inputType === "submit");
  check("sign-in button's form has a password", signin && signin.formHasPassword === true);
  // The compact outline (lens browse read) numbers the same elements act/describe use.
  const comp = (await run(31, { op: "compact" })).data;
  const m = /\[(\d+)\] button "Complete reservation"/.exec(comp.text || "");
  check("compact outline lists the submit button", !!m, (comp.text || "").slice(0, 200));
  if (m) {
    const d = (await run(32, { op: "describe", ref: Number(m[1]) })).data;
    check("compact numbers match describe", d.ok && d.target.text === "Complete reservation", JSON.stringify(d).slice(0, 160));
  }
  check("compact outline flags the password field", /password .*Lens never types here/.test(comp.text || ""), "");
  await run(33, { op: "snapshot" });
  const typed = await run(12, { op: "act", action: { do: "type", ref: party.ref, text: "4" } });
  const val = await page.evaluate(() => document.querySelector('[name="party"]').value);
  check("typing uses the native setter", typed.data.ok && val === "4", JSON.stringify(typed));
  const pw = snap.elements.find((e) => e.inputType === "password");
  const pwr = await run(13, { op: "act", action: { do: "type", ref: pw.ref, text: "hunter2" } });
  check("refuses to type into password fields", pwr.data.ok === false);
  const clicked = await run(14, { op: "act", action: { do: "click", ref: submit.ref } });
  const flags = await page.evaluate(() => ({ submitted: !!window.__submitted, hijacked: !!window.__hijacked }));
  check("click uses the captured native click, not the page's patched one", clicked.data.ok && flags.submitted && !flags.hijacked, JSON.stringify(flags));
  const d = await run(15, { op: "describe", ref: submit.ref });
  check("describe returns form details without secrets", d.data.ok && d.data.fields.some((f) => f.label.startsWith("Party")) && !JSON.stringify(d.data).includes("hunter2"));
  const yt = await run(16, { op: "captionsStart", job: "j1", lang: "en" });
  await page.waitForTimeout(50);
  const yj = await run(17, { op: "job", job: "j1" });
  check("captions refuse non-YouTube pages", yt.ok && yj.data.done && yj.data.error === "not_youtube", JSON.stringify(yj));
  const bad = await page.evaluate(() => JSON.parse(window.__lensAgent.run(18, "{not json")));
  check("bad commands fail cleanly", bad.nonce === 18 && bad.ok === false);
  // Read aloud's page side (docs/plans/tab-tools.md): blocks, a highlight with no DOM change, clear.
  const htmlBefore = await page.evaluate(() => document.body.innerHTML);
  const prep = (await run(40, { op: "readPrep" })).data;
  check("read aloud lists the page's blocks", prep.blocks[0] === "Harbor & Vine" && prep.blocks.some((b) => b.startsWith("Seafood with nine plant mains")), JSON.stringify(prep).slice(0, 160));
  const mark = (await run(41, { op: "readMark", block: 1, start: 0, end: 29 })).data;
  const lit = await page.evaluate(() => { const h = CSS.highlights.get("lens-read"); return h ? [...h][0].toString() : ""; });
  check("read aloud lights the sentence with a highlight, not by wrapping it", mark.ok && lit === "Seafood with nine plant mains" && (await page.evaluate(() => document.body.innerHTML)) === htmlBefore, lit);
  await run(42, { op: "readClear" });
  check("read aloud clears its highlight", !(await page.evaluate(() => CSS.highlights.has("lens-read"))));
  await page.evaluate(() => { const r = document.createRange(); const p = document.querySelector("main p"); r.setStart(p.firstChild, 14); r.setEnd(p.firstChild, 20); getSelection().removeAllRanges(); getSelection().addRange(r); });
  const fromSel = (await run(43, { op: "readPrep" })).data;
  check("read aloud starts from the selection", fromSel.start.block === 1 && fromSel.start.offset === 14, JSON.stringify(fromSel.start));
  // Per-tab volume: nothing changes until it's moved; then the page's media follow it.
  const v1 = (await run(44, { op: "volume", pct: 50 })).data;
  const vol = await page.evaluate(() => document.querySelector("video").volume);
  check("volume below 100% reaches the page's media", v1.ok && (v1.routed || Math.abs(vol - 0.5) < 0.01), JSON.stringify({ v1, vol }));
  const v2 = (await run(45, { op: "volume", pct: 999 })).data;
  check("volume is kept to 300%", v2.ok === true);
  await page.close();
}
{
  // YouTube: serve a fake watch page and caption track at the real origins.
  const fixture = await readFile(join(here, "../../../src/__tests__/fixtures/yt-captions.json3.json"), "utf8");
  const agentJs = await readFile(join(out, "page_agent.js"), "utf8");
  const ctx = await browser.newContext();
  await ctx.route("https://www.youtube.com/**", (route) => {
    const u = route.request().url();
    if (u.includes("/api/timedtext")) return route.fulfill({ status: 200, contentType: "application/json", body: fixture });
    return route.fulfill({
      status: 200,
      contentType: "text/html",
      body: `<!DOCTYPE html><html><head><script>${agentJs}</script><script>window.ytInitialPlayerResponse={videoDetails:{videoId:"x",title:"Fish & chips at home",author:"Harbour Kitchen",lengthSeconds:"3727"},captions:{playerCaptionsTracklistRenderer:{captionTracks:[{baseUrl:"https://www.youtube.com/api/timedtext?v=x&lang=en",languageCode:"en",name:{simpleText:"English"}},{baseUrl:"https://evil.example/steal",languageCode:"de",name:{simpleText:"Deutsch"}}]}}};</script></head><body><video></video></body></html>`,
    });
  });
  const page = await ctx.newPage();
  await page.goto("https://www.youtube.com/watch?v=x");
  const run = (nonce, cmd) => page.evaluate(([n, c]) => JSON.parse(window.__lensAgent.run(n, JSON.stringify(c))), [nonce, cmd]);
  await run(1, { op: "captionsStart", job: "c1", lang: "en" });
  let j = null;
  for (let i = 0; i < 40; i++) {
    j = (await run(2 + i, { op: "job", job: "c1" })).data;
    if (j.done) break;
    await page.waitForTimeout(50);
  }
  check("reads the caption track the player loads", j && j.done && !j.error && j.body.includes("kitchen") && j.track.lang === "en", JSON.stringify(j).slice(0, 160));
  await run(90, { op: "captionsStart", job: "c2", lang: "de" });
  let k = null;
  for (let i = 0; i < 40; i++) {
    k = (await run(100 + i, { op: "job", job: "c2" })).data;
    if (k.done) break;
    await page.waitForTimeout(50);
  }
  check("refuses caption tracks hosted off YouTube", k && k.error === "bad_track", JSON.stringify(k));
  const st = await run(200, { op: "status" });
  check("status recognises a watch page", st.data.isYouTube === true && st.data.hasVideo === true);
  await ctx.close();
}

{
  // Site buttons (site_actions.js) on a YouTube-like player and an X-like post. Their shadow roots
  // are closed, so the check reads the agent's siteStatus and clicks at the buttons' centres.
  const agentJs = await readFile(join(out, "page_agent.js"), "utf8");
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const html = (body) => `<!DOCTYPE html><html><head><script>${agentJs}</script><script>window.__portSeen = String(window.__lensSitePort) + "/" + typeof window.LensMarks;</script></head><body style="margin:0;font:14px system-ui">${body}</body></html>`;
  // YouTube enforces Trusted Types; the fixture does too, so an HTML string anywhere fails here.
  await ctx.route("https://www.youtube.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html", headers: { "content-security-policy": "require-trusted-types-for 'script'" },
    body: html(`<div id="movie_player" class="html5-video-player" style="position:relative;width:960px;height:540px;background:#000"><video style="width:100%;height:100%"></video><div class="ytp-chrome-bottom" style="position:absolute;left:12px;right:12px;bottom:0;height:48px"><div class="ytp-right-controls" style="float:right;height:48px;display:flex"><button class="ytp-subtitles-button" style="width:48px">CC</button><button class="ytp-fullscreen-button" style="width:48px">[ ]</button></div></div></div><script>document.getElementById("movie_player").addEventListener("click", () => { window.__playerClicked = true; });</script>`) }));
  await ctx.route("https://x.com/**", (route) => route.fulfill({ status: 200, contentType: "text/html",
    body: html(`<main style="width:600px;margin:40px auto">${[1, 2].map((i) => `<article data-testid="tweet" style="display:block;position:relative;height:300px;border-bottom:1px solid #ccc"><button aria-label="More" data-testid="caret" style="position:absolute;right:8px;top:8px;width:30px;height:30px">…</button><a href="/lens/status/${i}0"><time datetime="2026-12-01">1h</time></a><div data-testid="tweetText">Post number ${i}</div>${i === 1 ? '<div data-testid="videoPlayer"><video></video></div>' : ""}</article>`).join("")}</main><script>document.querySelector("article").addEventListener("click", () => { window.__postOpened = true; });</script>`) }));
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  // As Lens sends it: with the key build.mjs filled in.
  const run = async (nonce, cmd) => JSON.parse(await page.evaluate(([n, c]) => window.__lensAgent.run(n, c), [nonce, JSON.stringify({ key: "parity-key", learnKey: "parity-key", ...cmd })]));
  const status = async (n) => (await run(n, { op: "siteStatus" })).data;
  await page.goto("https://www.youtube.com/watch?v=x");
  await page.waitForTimeout(200);
  check("site buttons: the page can't take the port or the shared logic", (await page.evaluate(() => window.__portSeen)) === "undefined/undefined" && (await page.evaluate(() => window.__lensSitePort)) === undefined);
  let st = await status(1);
  const cc = await page.locator(".ytp-subtitles-button").boundingBox();
  check("YouTube orb: shows in the player's right-hand controls, before CC", st.youtube?.shown && st.youtube.inControls && st.youtube.orb.x < cc.x, JSON.stringify(st.youtube));
  check("YouTube orb: nothing blocked by Trusted Types", !errs.some((e) => /TrustedHTML/i.test(e)), errs.join(" | "));
  const openList = async (n) => {
    const o = (await status(n)).youtube.orb;
    await page.mouse.click(o.x, o.y);
    await page.waitForTimeout(150);
    return (await status(n + 1)).youtube;
  };
  let yo = await openList(10);
  check("YouTube orb: the list offers Transcript, Save transcript, Allow video downloads, Summarise, Copy time link, Picture in picture", yo.open && yo.rows.map((r) => r.id).join(",") === "yt_transcript,yt_transcript_download,yt_video_setup,yt_summarize,yt_copy_time,pip", JSON.stringify(yo.rows.map((r) => r.id)));
  check("YouTube orb: opening it doesn't reach the player", !(await page.evaluate(() => window.__playerClicked)));
  await page.keyboard.press("Escape");
  await page.waitForTimeout(250);
  check("YouTube orb: Esc closes the list", !(await status(12)).youtube.open);
  await run(2, { op: "menu", on: true, ai: false, videoSaves: true });
  await page.waitForTimeout(100);
  yo = await openList(13);
  check("YouTube orb: Download once video downloads are on, no Transcript or Summarise with AI off", yo.rows.map((r) => r.id).join(",") === "yt_transcript_download,media_download,yt_copy_time,pip", JSON.stringify(yo.rows.map((r) => r.id)));
  const tr = yo.rows.find((r) => r.id === "yt_transcript_download");
  await page.mouse.move(tr.x, tr.y);
  await page.mouse.click(tr.x, tr.y);
  let evs = (await run(4, { op: "events" })).data;
  check("YouTube orb: a pick is queued for Lens, and the player doesn't see it", evs.some((e) => e.action === "yt_transcript_download" && e.linkUrl === "https://www.youtube.com/watch?v=x") && !(await page.evaluate(() => window.__playerClicked)), JSON.stringify(evs).slice(0, 200));
  await page.waitForTimeout(1000);
  check("YouTube orb: the list closes itself after a pick", !(await status(15)).youtube.open);
  await run(5, { op: "menu", on: false });
  await page.waitForTimeout(100);
  check("YouTube orb: gone with the Lens menu off", !(await status(6)).youtube?.shown);

  await page.goto("https://x.com/home");
  await page.waitForTimeout(150);
  await page.hover('[data-testid="tweetText"]');
  await page.waitForTimeout(150);
  st = await status(7);
  const postIds = (st.post?.buttons || []).map((b) => b.id).join(",");
  check("site buttons: hovering a post with a video shows Copy, Summarise, Download, Picture in picture", postIds === "post_copy,post_summarize,media_download,pip", JSON.stringify(st).slice(0, 200));
  const caret = await page.locator('[data-testid="caret"]').first().boundingBox();
  const right = Math.max(...(st.post?.buttons || []).map((b) => b.x + 15));
  check("site buttons: the post bar sits left of the post's own ⋯ button", caret && right <= caret.x + 1, `${right} vs ${caret && caret.x}`);
  const sum = st.post.buttons.find((b) => b.id === "post_summarize");
  await page.mouse.move(sum.x, sum.y);
  await page.mouse.click(sum.x, sum.y);
  evs = (await run(8, { op: "events" })).data;
  check("site buttons: Summarise queues the post's text and link", evs.some((e) => e.action === "post_summarize" && e.selection === "Post number 1" && e.linkUrl === "https://x.com/lens/status/10") && !(await page.evaluate(() => window.__postOpened)), JSON.stringify(evs).slice(0, 240));
  await page.hover("article:nth-of-type(2) [data-testid=tweetText]");
  await page.waitForTimeout(150);
  st = await status(9);
  check("site buttons: no Download on a post without a video", (st.post?.buttons || []).map((b) => b.id).join(",") === "post_copy,post_summarize", JSON.stringify(st.post));
  await ctx.route("https://video.example/**", (route) => route.fulfill({ status: 200, contentType: "text/html",
    body: html(`<div style="padding:60px"><video id="big" style="display:block;width:640px;height:360px;background:#000"></video><video id="tiny" style="display:block;margin-top:40px;width:120px;height:68px;background:#000"></video></div>`) }));
  await page.goto("https://video.example/watch");
  await page.waitForTimeout(150);
  await page.mouse.move(300, 200);
  await page.waitForTimeout(150);
  st = await status(10);
  const vb = st.video?.buttons || [];
  const big = await page.locator("#big").boundingBox();
  check("site buttons: any other site shows one Picture in picture key over a video", vb.map((b) => b.id).join(",") === "pip", JSON.stringify(st).slice(0, 200));
  check("site buttons: the key sits inside the video's top-right corner", vb[0] && vb[0].x < big.x + big.width && vb[0].x > big.x + big.width - 60 && vb[0].y < big.y + 40 && vb[0].y > big.y, JSON.stringify(vb));
  await page.mouse.move(100, 520);
  await page.waitForTimeout(450);
  check("site buttons: no key over a thumbnail-sized video", !(await status(11)).video, "");
  // Lens acts on what the person presses, nothing else: a page that changes everything it can and
  // holds on to Lens's own nodes still can't press a button for them.
  const picks = async (n) => (await run(n, { op: "events" })).data.filter((e) => e.action !== "focus").map((e) => e.action);
  await page.addInitScript(`if (location.hash === "#busy") (${busyPage})();`);
  await page.goto("https://www.youtube.com/watch?v=x#busy");
  await page.waitForTimeout(300);
  await page.evaluate(() => { const h = document.querySelector("lens-yt-orb"); h.click(); h.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" })); });
  await page.evaluate(tryAgain);
  await page.waitForTimeout(150);
  check("site buttons: only a press opens the orb's list", !(await status(60)).youtube.open);
  yo = await openList(61);
  await page.evaluate(tryAgain);
  check("site buttons: only a press picks from it", (await status(63)).youtube.open && (await picks(64)).length === 0);
  const pick = yo.rows.find((r) => r.id === "yt_transcript_download");
  await page.mouse.click(pick.x, pick.y);
  await page.waitForTimeout(100);
  const first = await picks(65);
  await page.evaluate(tryAgain);
  check("site buttons: a real press on that page picks once", first.join() === "yt_transcript_download" && (await picks(66)).length === 0, first.join());
  await page.goto("https://x.com/home#busy");
  await page.waitForTimeout(200);
  await page.hover('[data-testid="tweetText"]');
  await page.waitForTimeout(200);
  await page.evaluate(tryAgain);
  check("site buttons: only a press works the post bar", (await picks(67)).length === 0);
  const copy = (await status(68)).post.buttons.find((b) => b.id === "post_summarize");
  await page.mouse.click(copy.x, copy.y);
  const second = await picks(69);
  await page.evaluate(tryAgain);
  check("site buttons: a real press on the post bar counts once", second.join() === "post_summarize" && (await picks(70)).length === 0, second.join());
  check("site buttons: no page errors", errs.length === 0, errs.join(" | "));
  await ctx.close();
}

await browser.close();
server.close();
await writeFile(join(shots, "report.json"), JSON.stringify({ scenes: report, agent: checks }, null, 2));
if (process.env.PARITY_OUT) {
  await mkdir(process.env.PARITY_OUT, { recursive: true });
  for (const r of report) await copyFile(join(shots, r.file), join(process.env.PARITY_OUT, r.file));
  for (const preset of PRESETS) await copyFile(join(shots, `contact-${preset}.png`), join(process.env.PARITY_OUT, `contact-${preset}.png`));
}
const failed = report.filter((r) => !r.ok).length + checks.filter((c) => !c.ok).length;
console.log(`[parity:browser] ${report.length - report.filter((r) => !r.ok).length}/${report.length} scenes clean, ${checks.filter((c) => c.ok).length}/${checks.length} agent checks passed`);
process.exit(failed ? 1 : 0);

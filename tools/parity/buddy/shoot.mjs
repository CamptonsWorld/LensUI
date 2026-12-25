// Screenshots Lens Buddy on the parity harness and fails on any page or console error.
//
//   The studio      every scene below, in each theme pack named in PARITY_PRESETS
//   The sheets      Buddies side by side (bodies, looks, hair, things to wear, moves), in one dark
//                   and one light pack
//
// One contact sheet per pack goes next to the pictures. Build first: node tools/parity/buddy/build.mjs
// Env: PARITY_CHROME, PARITY_PLAYWRIGHT, PARITY_PRESETS (comma separated pack ids),
//      PARITY_ONLY (comma separated scene or sheet names, to shoot a few).
//
// The Buddy is drawn with WebGL 2. Headless Chrome has no graphics card, so it is asked for its
// software renderer; a missing renderer shows up here as the studio's own "can't be drawn" message.
// Time is held in every still, so a picture is the same every run. The Settings page runs its own
// Buddy, so that scene is shot with motion reduced: it stands still there too, between blinks.
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "out");
const shots = join(here, "shots");
await mkdir(shots, { recursive: true });
const { chromium } = await import(process.env.PARITY_PLAYWRIGHT ? pathToFileURL(process.env.PARITY_PLAYWRIGHT).href : "playwright");

const DESK = { width: 1280, height: 800 };
/** name, query, viewport, [calm], [what to ask it first], [the key to press first, by its label] */
const SCENES = [
  // The studio, panel by panel.
  ["studio", "scene=still", DESK],
  ["iris", "scene=still&who=iris", DESK],
  ["wear", "scene=still&tab=wear&shot=bust&on=cap,glasses,scarf,cape,mug", DESK],
  ["moves", "scene=wave&tab=moves", DESK],
  ["talk", "scene=thinking&tab=talk&shot=bust", DESK],
  ["talk-tall", "scene=still&tab=talk&shot=bust", { width: 1280, height: 1500 }],
  ["more", "scene=still&tab=more", DESK],
  // Wave 3: the shape panel on a ready shape, things in colours of their own, sharing, a turned figure.
  ["shape", "scene=still&tab=shape&shape=sturdy", DESK],
  ["shape-small", "scene=still&tab=shape&shape=small&who=iris", DESK],
  ["tints", "scene=still&tab=wear&shot=bust&on=beanie,shades,scarf,backpack,balloon&tint=head:blue,neck:gold,back:green,hand:red", DESK],
  ["share", "scene=still&tab=share", DESK],
  ["turned", "scene=still&turn=0.9&on=cap,cape", DESK],
  // The small one on the desktop: standing, talking, and pointing at what Lens is on.
  ["desk", "view=desk&scene=still", { width: 300, height: 440 }],
  ["desk-open", "view=desk&scene=still&open=1", { width: 300, height: 440 }],
  ["desk-menu", "view=desk&scene=still&menu=1", { width: 300, height: 440 }],
  ["desk-music", "view=desk&scene=music", { width: 300, height: 440 }],
  ["desk-carried", "view=desk&scene=carried", { width: 300, height: 440 }],
  ["desk-left", "view=desk&scene=point:-1,-0.5", { width: 300, height: 440 }],
  ["desk-right", "view=desk&scene=point:1,0.2", { width: 300, height: 440 }],
  // A question about Lens, with "Show me" and "Do it for me": on the desktop, then in the studio.
  ["desk-ask", "view=desk&scene=still&open=1", { width: 300, height: 440 }, false, "how do I make the Dock bigger"],
  ["ask", "scene=still&shot=bust&open=1", DESK, false, "how do I make the Dock bigger"],
  // What it remembers, and the switch that puts it on the desktop.
  ["memory", "scene=still&tab=talk&shot=bust&memory=You like tea|Your cat is called Pixel", { width: 1280, height: 1700 }],
  ["more-desk", "scene=still&desk=1", DESK, false, "", "Studio settings: how lively, following the pointer"],
  ["settings-desk", "scene=still&view=settings&desk=1&memory=You like tea|Your cat is called Pixel", { width: 1100, height: 1700 }, true],
  // What it does.
  ["thinking", "scene=thinking&shot=close", DESK],
  ["working", "scene=working", DESK],
  ["waiting", "scene=waiting", DESK],
  ["asleep", "scene=asleep&shot=bust", DESK],
  ["smile", "scene=smile&shot=close", DESK],
  ["wink", "scene=wink&shot=bust", DESK],
  ["turn", "scene=turn&shot=bust", DESK],
  ["dance", "scene=dance", DESK],
  ["cheer", "scene=cheer&who=iris", DESK],
  ["bow", "scene=bow", DESK],
  // Looks: one of each material that is not glass.
  ["obsidian-look", "scene=still&wear=obsidian", DESK],
  ["chrome-look", "scene=turn&wear=chrome&shot=bust", DESK],
  ["clay-look", "scene=smile&wear=petal&who=iris&shot=bust", DESK],
  ["hologram-look", "scene=still&wear=hologram&who=iris", DESK],
  ["line-look", "scene=wave&wear=blueprint", DESK],
  // The Accent look with the pack's own accent, then with a colour picked on the Color Wheel.
  ["accent-look", "scene=turn&wear=accent", DESK],
  ["accent-blue", "scene=still&wear=accent&accent=2563eb", DESK],
  ["accent-yellow", "scene=smile&wear=accent&accent=facc15&shot=bust", DESK],
  // The Claude plan brain's two steps, as Lens finds them: nothing there yet, there but not signed in, ready.
  ["plan-get", "scene=still&tab=talk&brain=claude-plan&plan=get", DESK],
  ["plan-signin", "scene=still&tab=talk&brain=claude-plan&plan=signin", DESK],
  ["plan-ready", "scene=still&tab=talk&brain=claude-plan&plan=ready", DESK],
  // Lens Buddy in Settings: wide, then at the size the Settings window opens at, with the plan brain chosen.
  ["settings", "scene=still&view=settings", { width: 1280, height: 1400 }, true],
  ["settings-plan", "scene=still&view=settings&brain=claude-plan&plan=signin", { width: 720, height: 2140 }, true],
  // A narrow window: one column, with the stage and the tabs held at the top.
  ["narrow", "scene=still", { width: 560, height: 900 }],
  ["narrow-wear", "scene=still&tab=wear&shot=bust", { width: 420, height: 860 }],
];
/** name, query. Each is tools/parity/buddy/gallery.tsx with a sheet chosen. */
const SHEETS = [
  ["sheet-bodies", "sheet=bodies"],
  ["sheet-looks", "sheet=looks"],
  ["sheet-looks2", "sheet=looks2"],
  ["sheet-colours", "sheet=colours"],
  ["sheet-hair", "sheet=hair"],
  ["sheet-head", "sheet=head"],
  ["sheet-face", "sheet=face"],
  ["sheet-body", "sheet=body"],
  ["sheet-hand", "sheet=hand"],
  ["sheet-moves", "sheet=moves"],
  ["sheet-moods", "sheet=moods"],
  // Every hat, over the hair that tests it hardest: none, the two that stand up, and a turned head.
  ...[1, 2, 3].flatMap((n) => [
    [`sheet-hats-${n}`, `sheet=hats&who=ray&page=${n}`],
    [`sheet-hats-bun-${n}`, `sheet=hats&who=iris&hair=bun&page=${n}`],
    [`sheet-hats-waves-${n}`, `sheet=hats&who=iris&hair=waves&page=${n}`],
    [`sheet-hats-turned-${n}`, `sheet=hats&who=iris&hair=long&turn=0.8&page=${n}`],
  ]),
  // Everything it can wear, place by place: from the front, then the things on its body turned round.
  ...[["head", 4], ["face", 2], ["neck", 2], ["back", 2], ["hand", 3]].flatMap(([slot, pages]) =>
    Array.from({ length: pages }, (_, i) => [`sheet-${slot}-${i + 1}`, `sheet=things&slot=${slot}&page=${i + 1}`])),
  ...[["neck", 2], ["back", 2], ["hand", 3]].flatMap(([slot, pages]) =>
    Array.from({ length: pages }, (_, i) => [`sheet-${slot}-${i + 1}-round`, `sheet=things&slot=${slot}&page=${i + 1}&spin=140`])),
];
const SHEET_VIEW = { width: 1600, height: 1000 };
const PRESETS = (process.env.PARITY_PRESETS || "obsidian,alabaster-daylight,midnight").split(",");
/** The sheets are about the Buddy, not the window around it: one dark pack and one light one. */
const SHEET_PRESETS = PRESETS.filter((p) => p === "obsidian" || p === "alabaster-daylight");
const ONLY = (process.env.PARITY_ONLY || "").split(",").map((s) => s.trim()).filter(Boolean);
const wanted = (name) => !ONLY.length || ONLY.includes(name);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = join(here, path);
  if (!file.startsWith(out) && !file.startsWith(shots)) return res.writeHead(403).end();
  try {
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }).end(await readFile(file));
  } catch (e) {
    res.writeHead(404).end(String(e?.code ?? "not found"));
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({
  ...(process.env.PARITY_CHROME ? { executablePath: process.env.PARITY_CHROME } : {}),
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});

let failed = 0;
let taken = 0;
/** Opens one page, waits until it has drawn, takes its picture and reports what went wrong on it. */
async function shoot(file, address, viewport, calm = false, ask = "", press = "") {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, ...(calm ? { reducedMotion: "reduce" } : {}) });
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  // A software renderer reads its own pictures back slowly and says so: that is the machine, not the page.
  page.on("console", (m) => m.type() === "error" && !/favicon|GPU stall/.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`));
  await page.goto(address);
  // What the picture is of has to be there first: the studio, the Lens Buddy page in Settings
  // (Settings opens on another page and is then sent to this one), or a sheet.
  const subject = address.includes("gallery.html") ? ".bg-sheet" : address.includes("view=settings") ? ".bdy" : address.includes("view=desk") ? ".dbd" : ".bst";
  await page.waitForSelector(subject, { timeout: 30000 }).catch(() => errors.push(`nothing matching ${subject} came on screen`));
  // Small pictures of each look arrive one at a time; a sheet draws up to eleven Buddies. Give both
  // the time a software renderer needs, and no longer than that.
  await page
    .waitForFunction(() => [...document.querySelectorAll(".bst-look-pic")].every((pic) => pic.querySelector("img")), null, { timeout: 30000 })
    .catch(() => errors.push("the small pictures of the looks never finished drawing"));
  await page.waitForTimeout(address.includes("gallery.html") ? 2500 : 900);
  // The Buddy must actually be on screen: a page that fell back to its message is a failure here.
  if (await page.locator(".buddy-view-trouble").count()) errors.push("the Buddy could not be drawn (no WebGL 2 in this browser)");
  if (press) {
    await page.getByRole("button", { name: press }).click();
    await page.waitForTimeout(500);
  }
  if (ask) {
    await page.locator(".bst-talk-box").first().fill(ask);
    await page.keyboard.press("Enter");
    await page.waitForSelector(".bst-bubble-do button", { timeout: 15000 }).catch(() => errors.push("the answer never came with its keys"));
    await page.waitForTimeout(500);
  }
  // The Buddy's own time is held by the page. Lens's cloud in the header keeps billowing, so the
  // picture is taken with page animations held too (as tools/parity/mission and finishes do): the
  // same build then gives the same picture, run after run.
  await page.screenshot({ path: join(shots, file), animations: "disabled", caret: "hide" });
  await page.close();
  taken++;
  if (errors.length) failed++;
  return errors;
}
const report = (errors, preset, name) => console.log(`${errors.length ? "FAIL" : "ok  "} ${preset} ${name}${errors.length ? "\n      " + errors.join("\n      ") : ""}`);

for (const preset of PRESETS) {
  const done = [];
  for (const [name, query, viewport, calm, ask, press] of SCENES.filter(([name]) => wanted(name))) {
    report(await shoot(`${preset}-${name}.png`, `${base}/out/harness.html?${query}&preset=${preset}`, viewport, calm, ask, press), preset, name);
    done.push(name);
  }
  if (SHEET_PRESETS.includes(preset)) {
    for (const [name, query] of SHEETS.filter(([name]) => wanted(name))) {
      report(await shoot(`${preset}-${name}.png`, `${base}/out/gallery.html?${query}&preset=${preset}`, SHEET_VIEW), preset, name);
      done.push(name);
    }
  }
  if (!done.length) continue;
  const cells = done.map((name) => `<figure><img src="../shots/${preset}-${name}.png"><figcaption>${name}</figcaption></figure>`).join("");
  await writeFile(join(out, `contact-${preset}.html`), `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#111;color:#bbb;font:12px system-ui"><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px;align-items:start">${cells}</div><style>figure{margin:0}img{width:100%;display:block;border-radius:6px}figcaption{padding:4px 2px}</style></body></html>`);
  const sheet = await browser.newPage({ viewport: { width: 2000, height: 900 } });
  await sheet.goto(`${base}/out/contact-${preset}.html`);
  await sheet.waitForTimeout(600);
  await sheet.screenshot({ path: join(shots, `contact-${preset}.png`), fullPage: true });
  await sheet.close();
}
await browser.close();
server.close();
if (failed) {
  console.error(`[parity:buddy] ${failed} of ${taken} picture(s) failed`);
  process.exit(1);
}
console.log(`[parity:buddy] ${taken} pictures, clean. Shots in ${shots}`);

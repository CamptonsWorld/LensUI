// The selection bar's page (src/magic/selection/SelectionBar.tsx) in a real Chromium, with this file
// playing Lens Core: it sends the events the backend sends, answers selection_bar_fit, and looks at
// what is drawn at every step. The window may only be shown, moved or hidden while the page draws
// nothing (otherwise an old or full bar flashes), a late "hide" never closes a newer bar, More opens
// the way there is room without moving the buttons, and the shadow ends inside the window.
//
//   node tools/robust/build.mjs && node tools/robust/selection-bar.mjs [out-dir for screenshots]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DOCK_FINISH_IDS, FINISH_INK } from "../parity/finishes/scenes.mjs";
import { serve, launch, openSurface } from "./lib.mjs";

const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const server = await serve();
const browser = await launch();
const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures.push(what);
};

const show = (seq, o = {}) => ({ seq, chars: 40, app: "C:\\x\\chrome.exe", category: "browser", cut: false, copy: true, paste: false, pastePreview: false, editable: false, smart: null, backdrop: "dark", ...o });
const core = () => {
  // How solid the pill is right now, whatever is animating it.
  const drawn = () => {
    const el = document.querySelector(".sbar");
    return el ? Number(getComputedStyle(el).opacity) * Number(getComputedStyle(el.parentElement).opacity) : 0;
  };
  const log = [];
  window.__drawn = drawn;
  window.__selbar = {
    log, drawn, moreUp: false, shown: true, delay: 0,
    async fit(a) {
      if (this.delay) await new Promise((r) => setTimeout(r, this.delay));
      log.push({ what: "fit", ...a, drawn: drawn() });
      return { shown: this.shown, above: false, moreUp: this.moreUp };
    },
    gone(a) { log.push({ what: "gone", ...a, drawn: drawn() }); return null; },
    hide(a) { log.push({ what: "hide", ...a }); return null; },
    run(a) { log.push({ what: "run", ...a }); return "Copied."; },
  };
};

async function open(opts = {}) {
  const page = await openSurface(browser, server.base, { surface: "bubble", width: 700, height: 420, settle: 900, init: core, ...opts });
  // Words that don't end on a whole pixel, whatever font this machine has.
  await page.addStyleTag({ content: ".sbar-label { letter-spacing: 0.013px; }" });
  // The mock answers selection_bar_state with a sample, which starts a bar: put it away first.
  await page.evaluate(() => window.__lensEmit("lens://selection/bar-hide", { seq: 1, reason: "test" }));
  await page.waitForTimeout(350);
  await page.evaluate(() => window.__selbar.log.splice(0));
  return page;
}
/** How far the pill's shadow reaches past it. */
const reach = (p) => p.locator(".sbar").evaluate((el) => Math.max(...getComputedStyle(el).boxShadow.split(/,(?![^(]*\))/).filter((s) => !s.includes("inset")).map((s) => {
  const [x, y, blur, spread] = s.match(/-?[\d.]+px/g).map(parseFloat);
  return Math.max(Math.abs(x), Math.abs(y)) + blur + spread;
})));
/** The contrast of a button's words against what the pill is really painted with. */
const contrast = (p) => p.evaluate(() => {
  const rgb = (c) => { const x = new OffscreenCanvas(1, 1).getContext("2d"); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
  const lum = (c) => { const [r, g, b] = rgb(c).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const [a, b] = [lum(getComputedStyle(document.querySelector(".sbar-label")).color), lum(getComputedStyle(document.querySelector(".sbar")).backgroundColor)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
});
const send = (p, name, payload) => p.evaluate(([n, v]) => window.__lensEmit(n, v), [`lens://selection/${name}`, payload]);
const log = (p) => p.evaluate(() => window.__selbar.log.splice(0));
const drawn = (p) => p.evaluate(() => window.__drawn());
const pic = (p, name) => (shots ? p.screenshot({ path: join(shots, `${name}.png`), omitBackground: true }) : null);

{
  const p = await open();
  await send(p, "bar", show(10));
  await p.waitForTimeout(30);
  const early = await drawn(p);
  await p.waitForTimeout(420);
  let l = await log(p);
  check(l.length === 1 && l[0].what === "fit" && l[0].drawn === 0, "the window is placed while the bar is invisible");
  check(early < 0.9, `it fades in (${early.toFixed(2)} after 30 ms)`);
  check((await drawn(p)) === 1, "and ends solid");
  const box = await p.evaluate(() => {
    const [root, pill] = [document.querySelector(".sbar-root").getBoundingClientRect(), document.querySelector(".sbar").getBoundingClientRect()];
    return { edge: pill.left - root.left, w: pill.width, h: pill.height };
  });
  check(l[0]?.width === Math.ceil(box.w) && l[0]?.height === Math.ceil(box.h), "it reports the pill, not the window");
  check((await reach(p)) <= box.edge, `the shadow (${await reach(p)} px) ends inside the window's ${box.edge} px edge`);
  check((await contrast(p)) > 7, `the words stand out on the bar over a dark page (${(await contrast(p)).toFixed(1)}:1)`);
  await pic(p, "open");

  await send(p, "bar-near", false);
  await p.waitForTimeout(350);
  check(Math.abs((await drawn(p)) - 0.45) < 0.01, "it steps back when the pointer leaves");
  await pic(p, "far");
  await send(p, "bar-near", true);
  await p.waitForTimeout(350);
  check((await drawn(p)) === 1, "and comes back with it");

  // Closing: fades first, and the window goes only once nothing is drawn.
  await send(p, "bar-hide", { seq: 10, reason: "click" });
  await p.waitForTimeout(60);
  const mid = await drawn(p);
  check(mid > 0 && mid < 1, `it fades out (${mid.toFixed(2)} after 60 ms)`);
  await p.waitForTimeout(300);
  l = await log(p);
  check(l.length === 1 && l[0].what === "gone" && l[0].seq === 10 && l[0].drawn === 0, "the window goes once nothing is drawn");

  // A new selection during the fade takes the window over; the old fade doesn't take it away.
  await send(p, "bar", show(11));
  await p.waitForTimeout(400);
  await log(p);
  await send(p, "bar-hide", { seq: 11, reason: "click" });
  await p.waitForTimeout(40);
  await send(p, "bar", show(12));
  await p.waitForTimeout(500);
  l = await log(p);
  const fit = l.find((x) => x.what === "fit" && x.seq === 12);
  check(fit?.drawn === 0, "a new selection mid-fade: the window moves while empty");
  check((await drawn(p)) === 1, "and the new bar is up");
  await send(p, "bar-hide", { seq: 11, reason: "late" });
  await p.waitForTimeout(300);
  check((await drawn(p)) === 1, "a late hide for the old bar is ignored");

  // Twenty-one selections as fast as events come: one bar, the last one.
  for (let i = 20; i < 41; i++) {
    await send(p, "bar", show(i));
    if (i % 3 === 0) await send(p, "bar-hide", { seq: i, reason: "click" });
    await p.waitForTimeout(i % 5 ? 8 : 90);
  }
  await p.waitForTimeout(500);
  l = await log(p);
  check((await drawn(p)) === 1 && (await p.locator(".sbar").count()) === 1, "a burst of selections ends with one solid bar");
  check(l.filter((x) => x.what !== "hide").every((x) => x.drawn === 0), "and the window never moved or went while something was drawn");

  // Closed before the window had answered.
  await send(p, "bar-hide", { seq: 40, reason: "click" });
  await p.waitForTimeout(350);
  await log(p);
  await p.evaluate(() => (window.__selbar.delay = 120));
  await send(p, "bar", show(50));
  await p.waitForTimeout(30);
  await send(p, "bar-hide", { seq: 50, reason: "click" });
  await p.waitForTimeout(400);
  l = await log(p);
  check((await p.locator(".sbar").count()) === 0 && l.at(-1)?.what === "gone", "closed before it was up: nothing is left drawn");

  // Refused by Lens Core (the person went on).
  await p.evaluate(() => Object.assign(window.__selbar, { delay: 0, shown: false }));
  await send(p, "bar", show(51));
  await p.waitForTimeout(300);
  check((await p.locator(".sbar").count()) === 0, "refused: nothing is drawn");

  // Copy: a tick, then it goes.
  await p.evaluate(() => (window.__selbar.shown = true));
  await send(p, "bar", show(52));
  await p.waitForTimeout(400);
  await log(p);
  const before = await p.locator(".sbar").evaluate((el) => el.offsetWidth);
  await p.getByRole("button", { name: "Copy" }).click();
  await p.waitForTimeout(300);
  check((await p.locator(".sbar-btn.is-done").count()) === 1 && (await p.getByRole("status").first().textContent()) === "Copied", "Copy shows a tick");
  check((await p.locator(".sbar").evaluate((el) => el.offsetWidth)) === before, "without changing the bar's width");
  await pic(p, "copied");
  await p.waitForTimeout(600);
  check((await log(p)).some((x) => x.what === "hide" && x.reason === "action"), "then the bar closes itself");
  if (p.problems.errors.length) check(false, p.problems.errors.join("\n"));
  await p.context().close();
}

for (const up of [false, true]) {
  // More, with room below and without. The window is the pill plus 28 px, as Lens Core sizes it.
  const p = await open();
  await p.evaluate((v) => (window.__selbar.moreUp = v), up);
  await send(p, "bar", show(60));
  await p.waitForTimeout(400);
  const size = await p.locator(".sbar").evaluate((el) => [el.offsetWidth + 28, el.offsetHeight + 28]);
  await p.setViewportSize({ width: size[0], height: size[1] });
  await p.waitForTimeout(100);
  const fromEdge = () => p.locator(".sbar-row").evaluate((el, u) => (u ? innerHeight - el.getBoundingClientRect().bottom : el.getBoundingClientRect().top), up);
  const at = await fromEdge();
  await log(p);
  await p.getByRole("button", { name: "More actions" }).click();
  const l = await log(p);
  await p.setViewportSize({ width: size[0], height: (l.find((x) => x.what === "fit")?.height ?? 300) + 28 });
  await p.waitForTimeout(400);
  check(Math.abs((await fromEdge()) - at) < 1, `More opens ${up ? "up" : "down"}: the buttons stay where they were`);
  const inside = await p.locator(".sbar").evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 13 && r.bottom <= innerHeight - 13; });
  check(inside, "and all of it is inside the window");
  await pic(p, up ? "more-up" : "more-down");
  await p.context().close();
}

{
  // Every Dock finish, over a dark page, a light one and one Lens couldn't read (the theme's colours).
  const p = await open();
  const bad = [];
  let seq = 100;
  for (const id of DOCK_FINISH_IDS) for (const rim of ["", "de-on de-razor"]) for (const backdrop of ["dark", "light", null]) {
    const ink = FINISH_INK[id];
    await p.evaluate(([f, r, i]) => { document.body.className = `lens-fx ${f === "classic" ? "" : "df-on"} df-${f} ${i === "theme" ? "" : `df-ink-${i}`} ${r}`; }, [id, rim, ink]);
    await send(p, "bar", show(++seq, { backdrop }));
    await p.waitForFunction((n) => window.__selbar.log.some((x) => x.what === "fit" && x.seq === n) && document.querySelector(".sbar-label"), seq);
    const [r, c] = [await reach(p), await contrast(p)];
    if (r > 14 || c < 4.5) bad.push(`${id}${rim ? " + rim" : ""} over ${backdrop ?? "unknown"}: shadow ${r} px, words ${c.toFixed(1)}:1`);
  }
  check(!bad.length, `all ${DOCK_FINISH_IDS.length} Dock finishes: readable words, a shadow that fits${bad.length ? `\n     ${bad.join("\n     ")}` : ""}`);
  await p.context().close();
}

{
  const p = await open({ reducedMotion: true });
  await send(p, "bar", show(70));
  await p.waitForTimeout(120);
  check((await drawn(p)) === 1, "reduced motion: it is simply there");
  await send(p, "bar-hide", { seq: 70, reason: "key" });
  await p.waitForTimeout(150);
  check((await log(p)).at(-1)?.what === "gone", "and simply gone");
  await p.context().close();
}

await browser.close();
server.close();
if (failures.length) {
  console.error(`[selection-bar] ${failures.length} failed`);
  process.exit(1);
}
console.log("[selection-bar] all good");

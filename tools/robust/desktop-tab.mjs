// The Desktop tab (src/surfaces/DesktopFolderSurface.tsx), run through what broke for a person:
// open → Condense → close must always bring the tab back, fully visible (a held fade on a shared
// DOM node once made it vanish and the next drawer open blank); a drag must never open the drawer
// and must hand the move to the backend (start → move… → end); a press that barely moves is a
// click; the tab's look follows the edge it sits on; mid-drag it lights the side it will stick to;
// the arrow points where the drawer opens; the drawer unfolds out of the tab (not under reduced
// motion); keys move it and "Put the tab back" sends it home. Many cycles, with and without reduced
// motion.
//
//   node tools/robust/build.mjs && node tools/robust/desktop-tab.mjs
import { serve, launch, openSurface } from "./lib.mjs";

const CYCLES = 8;
const server = await serve();
const browser = await launch();
const failures = [];
const fail = (run, msg) => failures.push(`${run}: ${msg}`);

const state = (p) =>
  p.evaluate(() => {
    const op = (el) => (el ? Number(getComputedStyle(el).opacity) : null);
    const host = document.querySelector(".df-tab-host");
    const tab = document.querySelector(".df-tab");
    const drawer = document.querySelector(".df-drawer");
    const tiles = [...document.querySelectorAll(".df-tile, .df-row")];
    const r = tab?.getBoundingClientRect();
    return {
      host: op(host),
      hostInline: host ? host.getAttribute("style")?.match(/(opacity|transform)\s*:[^;]*/g) ?? [] : null,
      tab: op(tab),
      tabBox: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
      edge: host?.getAttribute("data-edge") ?? null,
      drawer: op(drawer),
      drawerInline: drawer ? drawer.getAttribute("style")?.match(/(opacity|transform)\s*:[^;]*/g) ?? [] : null,
      tiles: tiles.length,
      tilesFaded: tiles.filter((t) => Number(getComputedStyle(t).opacity) < 0.99).length,
    };
  });
const calls = (p, from) => p.evaluate((n) => (window.__lensCallLog || []).slice(n).map((c) => ({ cmd: c.cmd, args: c.args })), from);
const mark = (p) => p.evaluate(() => (window.__lensCallLog || []).length);

/** The tab is back and fully drawn: the bug was a tab at opacity 0 that still "existed". */
async function expectTab(p, run, when) {
  const s = await state(p);
  if (s.drawer !== null) return fail(run, `${when}: the drawer is still showing`);
  if (s.host === null || s.tab === null) return fail(run, `${when}: no tab rendered`);
  if (s.host < 0.99 || s.tab < 0.99) fail(run, `${when}: tab drawn at opacity ${s.host}/${s.tab} (invisible)`);
  if (s.hostInline.length) fail(run, `${when}: a leftover pose on the tab: ${s.hostInline.join("; ")}`);
  if (!s.tabBox || s.tabBox.w < 40 || s.tabBox.h < 40) fail(run, `${when}: tab is ${JSON.stringify(s.tabBox)}`);
}

async function expectDrawer(p, run, when) {
  const s = await state(p);
  if (s.drawer === null) return fail(run, `${when}: the drawer did not open`);
  if (s.drawer < 0.99) fail(run, `${when}: drawer drawn at opacity ${s.drawer} (blank)`);
  if (s.drawerInline.some((d) => /opacity:\s*0(\.|;|$)/.test(d))) fail(run, `${when}: a leftover fade on the drawer: ${s.drawerInline.join("; ")}`);
  if (s.tiles < 1) fail(run, `${when}: no desktop items in the drawer`);
  if (s.tilesFaded) fail(run, `${when}: ${s.tilesFaded} item(s) still mid-flight / see-through`);
}

const center = async (p, sel) => {
  const b = await p.locator(sel).first().boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

for (const reducedMotion of [false, true]) {
  const run = reducedMotion ? "reduced-motion" : "motion";
  const p = await openSurface(browser, server.base, { surface: "desktopfolder", width: 420, height: 640, query: "dfitems=1", reducedMotion, settle: 1200 });
  await expectTab(p, run, "at start");

  for (let i = 0; i < CYCLES; i++) {
    const c = await center(p, ".df-tab");
    await p.mouse.click(c.x, c.y);
    await p.waitForTimeout(900);
    await expectDrawer(p, run, `cycle ${i + 1} open`);
    // Condense / Show icons, as the person did.
    const toggle = p.locator(".df-drawer button", { hasText: /Condense|Show Icons|Tuck away|Show icons/i }).first();
    if (await toggle.count()) await toggle.click();
    else fail(run, `cycle ${i + 1}: no Condense button`);
    await p.waitForTimeout(200);
    await expectDrawer(p, run, `cycle ${i + 1} after Condense`);
    // Close it three different ways.
    const how = i % 3;
    if (how === 0) await p.locator(".lens-flyout-close").first().click();
    else if (how === 1) await p.keyboard.press("Escape");
    else await p.evaluate(() => window.__lensEmit?.("lens://desktopfolder-collapse", true));
    await p.waitForTimeout(900);
    await expectTab(p, run, `cycle ${i + 1} after closing (${["×", "Escape", "another flyout"][how]})`);
  }

  // Closing twice in a row, and opening straight after closing, never wedges it.
  {
    const c = await center(p, ".df-tab");
    await p.mouse.click(c.x, c.y);
    await p.waitForTimeout(700);
    await p.keyboard.press("Escape");
    await p.evaluate(() => window.__lensEmit?.("lens://desktopfolder-collapse", true));
    await p.waitForTimeout(900);
    await expectTab(p, run, "after a double close");
    const c2 = await center(p, ".df-tab");
    await p.mouse.click(c2.x, c2.y);
    await p.waitForTimeout(900);
    await expectDrawer(p, run, "reopened after a double close");
    await p.keyboard.press("Escape");
    await p.waitForTimeout(900);
    await expectTab(p, run, "closed again");
  }

  // Drags along several paths: never opens the drawer; the backend gets start, moves, one end.
  const paths = [
    [[40, 0]],
    [[0, 120]],
    [[-30, -30], [60, 10]],
    [[200, 0], [-200, 0]],
    [[6, 0]],
  ];
  for (const path of paths) {
    const c = await center(p, ".df-tab");
    const from = await mark(p);
    await p.mouse.move(c.x, c.y);
    await p.mouse.down();
    let x = c.x;
    let y = c.y;
    for (const [dx, dy] of path) {
      for (let k = 1; k <= 8; k++) await p.mouse.move(x + (dx * k) / 8, y + (dy * k) / 8);
      x += dx;
      y += dy;
      await p.waitForTimeout(60);
    }
    // Hold still mid-drag: the page keeps the drag alive (the backend ends silent drags).
    await p.waitForTimeout(250);
    const mid = await state(p);
    if (mid.edge !== "free") fail(run, `drag ${JSON.stringify(path)}: tab not in its dragging look (edge=${mid.edge})`);
    // The backend says where it would stick (the mock: left); the tab lights that side.
    const lit = await p.evaluate(() => document.querySelector(".df-tab-host")?.getAttribute("data-snap"));
    if (lit !== "left") fail(run, `drag ${JSON.stringify(path)}: no lit edge mid-drag (data-snap=${lit})`);
    await p.mouse.up();
    await p.waitForTimeout(400);
    const log = (await calls(p, from)).filter((c) => c.cmd === "desktop_folder_drag_cmd").map((c) => c.args.phase);
    const starts = log.filter((ph) => ph === "start").length;
    const moves = log.filter((ph) => ph === "move").length;
    const ends = log.filter((ph) => ph === "end" || ph === "cancel").length;
    if (starts !== 1 || ends !== 1) fail(run, `drag ${JSON.stringify(path)}: phases ${JSON.stringify(log.slice(0, 6))}… (${starts} start, ${ends} end)`);
    if (moves < 5) fail(run, `drag ${JSON.stringify(path)}: only ${moves} move(s) sent while held`);
    if (log.at(-1) !== "end") fail(run, `drag ${JSON.stringify(path)}: last phase ${log.at(-1)}`);
    await expectTab(p, run, `after drag ${JSON.stringify(path)}`);
    const after0 = await p.evaluate(() => document.querySelector(".df-tab-host")?.getAttribute("data-snap"));
    if (after0) fail(run, `drag ${JSON.stringify(path)}: lit edge left on after the drop`);
    // Nothing keeps calling after release.
    const after = await mark(p);
    await p.waitForTimeout(300);
    const late = (await calls(p, after)).filter((c) => c.cmd === "desktop_folder_drag_cmd");
    if (late.length) fail(run, `drag ${JSON.stringify(path)}: ${late.length} drag call(s) after release`);
  }

  // A press that moves under the slop is a click: it opens the drawer, no drag.
  {
    const c = await center(p, ".df-tab");
    const from = await mark(p);
    await p.mouse.move(c.x, c.y);
    await p.mouse.down();
    await p.mouse.move(c.x + 2, c.y + 1);
    await p.mouse.up();
    await p.waitForTimeout(900);
    if ((await calls(p, from)).some((c) => c.cmd === "desktop_folder_drag_cmd")) fail(run, "a 2 px wobble started a drag");
    await expectDrawer(p, run, "after a wobbly click");
    await p.keyboard.press("Escape");
    await p.waitForTimeout(900);
  }

  // The look follows the edge the backend reports, and the drawer opens from that side.
  for (const edge of ["right", "free", "left"]) {
    await p.evaluate((e) => window.__lensEmit?.("lens://desktopfolder-layout", { edge: e }), edge);
    await p.waitForTimeout(200);
    const s = await state(p);
    if (s.edge !== edge) fail(run, `edge ${edge}: tab shows ${s.edge}`);
    await expectTab(p, run, `edge ${edge}`);
    const c = await center(p, ".df-tab");
    await p.mouse.click(c.x, c.y);
    await p.waitForTimeout(900);
    await expectDrawer(p, run, `opened at edge ${edge}`);
    const de = await p.evaluate(() => document.querySelector(".df-drawer")?.getAttribute("data-edge"));
    if (de !== edge) fail(run, `edge ${edge}: drawer opened as ${de}`);
    await p.keyboard.press("Escape");
    await p.waitForTimeout(900);
    await expectTab(p, run, `closed at edge ${edge}`);
  }

  // The arrow points the way the drawer opens.
  for (const [edge, opens, icon] of [["right", "left", "lucide-chevron-left"], ["left", "right", "lucide-chevron-right"], ["free", "left", "lucide-chevron-left"]]) {
    await p.evaluate(([e, o]) => window.__lensEmit?.("lens://desktopfolder-layout", { edge: e, opens: o, snap: "", home: e === "left" }), [edge, opens]);
    await p.waitForTimeout(150);
    const cls = await p.evaluate(() => document.querySelector(".df-tab-arrow")?.getAttribute("class") ?? "");
    if (!cls.includes(icon)) fail(run, `edge ${edge}: arrow is "${cls}", want ${icon}`);
  }

  // The drawer unfolds out of the tab: in its first frames it's clipped down to the tab's face.
  {
    await p.evaluate(() => window.__lensEmit?.("lens://desktopfolder-layout", { edge: "left", opens: "right", snap: "", home: false }));
    await p.waitForTimeout(150);
    const c = await center(p, ".df-tab");
    await p.mouse.click(c.x, c.y);
    await p.waitForTimeout(40);
    const clip = await p.evaluate(() => {
      const d = document.querySelector(".df-drawer");
      return d ? getComputedStyle(d).clipPath : null;
    });
    const unfolding = !!clip && clip !== "none" && !/inset\(0px( 0px)*( round 12px)?\)/.test(clip);
    if (!reducedMotion && !unfolding) fail(run, `the drawer didn't start as the tab (clip ${clip})`);
    if (reducedMotion && unfolding) fail(run, `reduced motion still unfolds (clip ${clip})`);
    await p.waitForTimeout(900);
    await expectDrawer(p, run, "after unfolding");
    // Moved tab: the drawer offers the way back, and it asks for "home".
    const from = await mark(p);
    const back = p.locator(".dfo-tab-home");
    if (!(await back.count())) fail(run, "no Put the tab back after the tab was moved");
    else {
      await back.click();
      await p.waitForTimeout(200);
      const moved = (await calls(p, from)).filter((x) => x.cmd === "desktop_folder_move_cmd").map((x) => x.args.to);
      if (moved.join() !== "home") fail(run, `Put the tab back sent ${JSON.stringify(moved)}`);
      if (await p.locator(".dfo-tab-home").count()) fail(run, "Put the tab back still shown once the tab is home");
    }
    await p.keyboard.press("Escape");
    await p.waitForTimeout(900);
    await expectTab(p, run, "after folding back");
  }

  // Keys move it: off the left side, along, back home. Never opens the drawer.
  {
    await p.evaluate(() => window.__lensEmit?.("lens://desktopfolder-layout", { edge: "left", opens: "right", snap: "", home: true }));
    await p.waitForTimeout(150);
    await p.locator(".df-tab").focus();
    const from = await mark(p);
    for (const k of ["ArrowRight", "ArrowDown", "ArrowUp", "Home"]) {
      await p.keyboard.press(k);
      await p.waitForTimeout(120);
    }
    const sent = (await calls(p, from)).filter((x) => x.cmd === "desktop_folder_move_cmd").map((x) => x.args.to);
    if (sent.length !== 4 || sent[0] !== "free" || sent[3] !== "home") fail(run, `keys sent ${JSON.stringify(sent)}`);
    await expectTab(p, run, "after moving it with keys");
  }

  if (p.problems.errors.length) fail(run, `page error: ${p.problems.errors[0]}`);
  if (p.problems.rejections.length) fail(run, `unhandled rejection: ${p.problems.rejections[0]}`);
  await p.context().close();
}

await browser.close();
server.close();
if (failures.length) {
  console.log(`[desktop-tab] ${failures.length} problem(s):\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log("[desktop-tab] open/condense/close cycles, drags, snap hints, keys, the unfold and edges all held up");

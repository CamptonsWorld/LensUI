// Pop-outs open ready (docs/plans/quick-menu.md): Quick settings waits see-through before its first
// open, a close right behind an open stays closed, a pane opened again shows its last answers at
// once, and the Top Bar opens it only for a pointer that came to the button.
//
//   node tools/robust/build.mjs && node tools/robust/popouts-ready.mjs
import { serve, launch, openSurface } from "./lib.mjs";

const GLIDE = "lens://surface-glide";
const SLOW_MS = 1200;
const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures.push(what);
};

const server = await serve();
const browser = await launch();
try {
  const p = await openSurface(browser, server.base, {
    surface: "quicksettings",
    init: (() => {
      window.__lensAnswers = { surface_rests_closed_cmd: () => true };
    }),
  });
  const opacity = () => p.evaluate(() => Number(getComputedStyle(document.querySelector(".qs-panel")).opacity));
  const send = (...states) =>
    p.evaluate(([e, all]) => all.forEach((state) => window.__lensEmit(e, { label: "quicksettings", state, gen: 1 })), [GLIDE, states]);

  check((await opacity()) === 0, "built and hidden: it waits see-through, so the first open never flashes");
  await send("pre", "open");
  await p.waitForTimeout(500);
  check((await opacity()) === 1, "it opens");
  await send("pre", "open", "closing");
  await p.waitForTimeout(500);
  check((await opacity()) === 0, "closed right after it opened: it stays closed");

  // Windows takes its time from here on.
  await send("pre", "open");
  await p.evaluate((ms) => {
    const slow = (v) => () => new Promise((r) => setTimeout(() => r(v), ms));
    Object.assign(window.__lensAnswers, {
      get_wifi_cmd: slow({ available: true, reason: "", radioOn: true, connectedSsid: "Home 5G", networks: [] }),
      get_bluetooth_cmd: slow({ available: true, reason: "", radioOn: true, devices: [] }),
      list_brightness_cmd: slow([{ id: "a", name: "Screen", supported: true, level: 70 }]),
    });
  }, SLOW_MS);
  const show = async (tab) => {
    await p.evaluate((t) => window.__lensEmit("lens://qs-tab", { tab: t, anchor: "top-right" }), tab);
    await p.waitForTimeout(150);
    return p.evaluate(() => document.querySelector(".qs-body").innerText);
  };
  for (const tab of ["network", "quick"]) {
    await show(tab);
    await p.waitForTimeout(SLOW_MS + 200);
  }
  for (const tab of ["network", "quick"]) {
    const waits = (await show(tab)).match(/Checking…|Reading[^\n]*/g) ?? [];
    check(waits.length === 0, `${tab} opened again shows what it knew at once${waits.length ? ` (${waits.join(", ")})` : ""}`);
  }
  check(p.problems.errors.length === 0, `no page errors ${p.problems.errors[0] ?? ""}`);
  await p.context().close();

  const bar = await openSurface(browser, server.base, { surface: "topbar" });
  const box = await bar.locator('[aria-label="Quick settings"]').boundingBox();
  const asked = (cmd, phase) =>
    bar.evaluate(([c, ph]) => window.__lensCallLog.some((x) => x.cmd === c && (!ph || x.args.phase === ph)), [cmd, phase]);
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await bar.mouse.move(x, y); // one event: to the page, the button came to the pointer
  await bar.waitForTimeout(700);
  check(await asked("surface_warm_cmd"), "the pointer on the button wakes the page");
  check(!(await asked("qs_hover_cmd", "open")), "a bar that slides in under a still pointer opens nothing");
  await bar.mouse.move(x + 4, y);
  await bar.waitForTimeout(500);
  check(await asked("qs_hover_cmd", "open"), "a pointer that moves onto the button and rests opens it");
  await bar.context().close();
} finally {
  await browser.close();
  server.close();
}
if (failures.length) {
  console.error(`[popouts-ready] ${failures.length} failed`);
  process.exit(1);
}
console.log("[popouts-ready] all good");

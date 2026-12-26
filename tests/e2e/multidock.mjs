// Real-Windows test for "Every display": the Docks on the other displays (dock-<x>_<y>,
// src-tauri/src/app/extra_docks.rs) follow every hide setting, live, the way the main Dock does.
//
// CI runners have one screen, so this suite starts the E2E build with LENS_E2E_EXTRA_DOCK=1: Lens
// then lists the main display a second time and gives it an extra Dock of its own. That Dock is a
// real extra Dock (its own window, page, pill report, auto-hide pass and click-through), only on
// the same screen as the main one. Each step reads that page's `.is-hidden` and moves the real
// cursor (tools/e2e/desk.ps1).
//
// Run on Windows after the E2E build (same setup as tests/e2e/run.mjs):
//   node tests/e2e/multidock.mjs                 # E2E_ONLY=extra-overlap,extra-lost-report for a subset
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { join, resolve } from "node:path";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

process.env.LENS_E2E_EXTRA_DOCK = "1";
import { startLens, surfaces, invoke, setConfig, quit, sleep } from "./lens.mjs";

const root = resolve(import.meta.dirname, "../..");
const outDir = join(root, "tests/e2e/out");
mkdirSync(outDir, { recursive: true });
const ONLY = (process.env.E2E_ONLY || "").split(",").filter(Boolean);

// ---- desktop helper --------------------------------------------------------------------------
const desk = spawn("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(root, "tools/e2e/desk.ps1")], { stdio: ["pipe", "pipe", "inherit"] });
const deskLines = createInterface({ input: desk.stdout });
const waiting = [];
deskLines.on("line", (l) => waiting.shift()?.(l));
function d(cmd) {
  return new Promise((res, rej) => {
    waiting.push((l) => {
      try { res(JSON.parse(l)); } catch { rej(new Error(`desk: ${l}`)); }
    });
    desk.stdin.write(cmd + "\n");
  });
}

// ---- Dock pages by window label ----------------------------------------------------------------
// Every Dock window loads the same page (surface=dock), so `surfaces(s).dock` may be either one:
// tell them apart by the window label Tauri gives the page.
async function dockPages(s) {
  const out = {};
  for (const p of s.browser.contexts().flatMap((c) => c.pages())) {
    let surface = null;
    try { surface = new URL(p.url()).searchParams.get("surface"); } catch {}
    if (surface !== "dock" || p.isClosed()) continue;
    const label = await p.evaluate(() => window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label ?? null).catch(() => null);
    if (label) out[label] = p;
  }
  return out;
}
async function extraDock(s, ms = 30000) {
  for (let t0 = Date.now(); Date.now() - t0 < ms; await sleep(300)) {
    const pages = await dockPages(s);
    const label = Object.keys(pages).find((l) => l.startsWith("dock-"));
    if (label) {
      const p = pages[label];
      const ready = await p.evaluate(() => !!document.querySelector(".dock-pill")).catch(() => false);
      if (ready) return { label, p };
    }
  }
  return null;
}
async function state(p) {
  const pageHidden = await p.evaluate(() => {
    const pill = document.querySelector(".dock-pill");
    return pill ? pill.classList.contains("is-hidden") : null;
  }).catch(() => null);
  return { shown: pageHidden === false, pageHidden };
}
async function expectWithin(label, read, want, ms, diag) {
  const t0 = Date.now();
  let last;
  while (Date.now() - t0 <= ms) {
    last = await read();
    if (last.shown === want) return Date.now() - t0;
    await sleep(50);
  }
  throw new Error(`${label}: expected ${want ? "shown" : "hidden"} within ${ms} ms, got ${JSON.stringify(last)}${diag ? "\n" + diag() : ""}`);
}
async function expectStays(label, read, want, ms, diag) {
  const t0 = Date.now();
  while (Date.now() - t0 <= ms) {
    const st = await read();
    if (st.shown !== want) throw new Error(`${label}: expected to stay ${want ? "shown" : "hidden"}, got ${JSON.stringify(st)} after ${Date.now() - t0} ms${diag ? "\n" + diag() : ""}`);
    await sleep(100);
  }
}

let SCREEN = { x: 0, y: 0, w: 1920, h: 1080 };
const mid = () => [Math.round(SCREEN.x + SCREEN.w / 2), Math.round(SCREEN.y + SCREEN.h / 2)];
// The extra Dock's own decisions, as Lens writes them ("dock-0_0: hide=overlap covered=true ...").
let LABEL = "";
let S = null;
const decisions = () => {
  const lines = S.logs.join("").split("\n").filter((l) => LABEL && l.includes(`${LABEL}: hide=`)).slice(-8);
  return lines.length ? "      Lens decided:\n        " + lines.join("\n        ") : "      Lens logged no decision for that Dock";
};

/** "When windows overlap" before Notepad opens. Something on the runner (its terminal) may already
 *  cover the bottom of the screen; the Dock must come back to that state once Notepad is gone, as
 *  autohide.mjs › topbar-overlap-maximised does for the Top Bar. */
async function overlapBaseline(x) {
  await d(`move ${mid().join(" ")}`);
  await sleep(1500);
  const shown = (await state(x.p)).shown;
  if (!shown) console.log("      (another window already covers the bottom of the screen: the Dock starts hidden)");
  return shown;
}

const SCENARIOS = [
  {
    id: "extra-built",
    title: "With two displays, the second one gets its own Dock, and Lens logs its hide decisions",
    async run(s, x) {
      if (!x) throw new Error("no Dock was built for the second display (LENS_E2E_EXTRA_DOCK=1)");
      await setConfig(s, (c) => { c.dock.autoHide = "never"; c.dock.position = "bottom"; });
      await expectWithin("shown", () => state(x.p), true, 3000, decisions);
      if (!S.logs.join("").includes(`${x.label}: hide=`)) throw new Error(`no "${x.label}: hide=" decision line in Lens's log`);
    },
  },
  {
    id: "extra-never",
    title: "Never hide: the second display's Dock stays out, even over a maximised window",
    async run(s, x) {
      await setConfig(s, (c) => { c.dock.autoHide = "never"; });
      await d("notepad max");
      await d(`move ${mid().join(" ")}`);
      await expectStays("never, over a maximised window", () => state(x.p), true, 2500, decisions);
    },
  },
  {
    id: "extra-always",
    title: "Always hide: the second display's Dock hides when the pointer is away, its edge reveals it, leaving hides it",
    async run(s, x) {
      await d(`move ${mid().join(" ")}`);
      await setConfig(s, (c) => { c.dock.autoHide = "always"; c.dock.position = "bottom"; });
      await d(`move ${mid().join(" ")}`);
      await expectWithin("idle", () => state(x.p), false, 3000, decisions);
      await d(`move ${mid()[0]} ${SCREEN.y + SCREEN.h - 1}`);
      await expectWithin("reveal at the edge", () => state(x.p), true, 2000, decisions);
      await d(`move ${mid().join(" ")}`);
      await expectWithin("leave", () => state(x.p), false, 3000, decisions);
      // A settings save that doesn't touch hiding keeps it hidden.
      await setConfig(s, (c) => { c.theme.preset = "alabaster-daylight"; });
      await expectStays("after a settings save", () => state(x.p), false, 2500, decisions);
    },
  },
  {
    id: "extra-overlap",
    title: "When windows overlap: a maximised window hides the second display's Dock; closing it brings the Dock back",
    async run(s, x) {
      await d(`move ${mid().join(" ")}`);
      await setConfig(s, (c) => { c.dock.autoHide = "overlap"; c.dock.position = "bottom"; });
      const baseline = await overlapBaseline(x);
      await d("notepad max");
      await d(`move ${mid().join(" ")}`);
      await expectWithin("maximised window", () => state(x.p), false, 3500, decisions);
      await d("notepad close");
      await expectWithin("Notepad closed: back to how it was", () => state(x.p), baseline, 3500, decisions);
    },
  },
  {
    id: "extra-lost-report",
    title: "When windows overlap, with the page's pill report lost or stale: the second display's Dock still hides over a maximised window",
    async run(s, x) {
      await d(`move ${mid().join(" ")}`);
      await setConfig(s, (c) => { c.dock.autoHide = "overlap"; c.dock.position = "bottom"; });
      const baseline = await overlapBaseline(x);
      await d("notepad max");
      await d(`move ${mid().join(" ")}`);
      await expectWithin("maximised window", () => state(x.p), false, 3500, decisions);
      // A hidden Dock doesn't report (its pill is slid off), so these stand until it shows again.
      // No report at all (lost to a reload or a refused call):
      await invoke(x.p, "set_dock_pill_rect_cmd", { x: 0, y: 0, w: 0, h: 0 });
      await expectStays("no pill report", () => state(x.p), false, 2500, decisions);
      // A report from the window it had before Windows rescaled it (below its window now):
      const h = await x.p.evaluate(() => window.innerHeight);
      await invoke(x.p, "set_dock_pill_rect_cmd", { x: 200, y: h + 600, w: 500, h: 64 });
      await expectStays("stale pill report", () => state(x.p), false, 2500, decisions);
      // And it comes back to how it was once Notepad is gone (the page then reports again).
      await d("notepad close");
      await expectWithin("Notepad closed: back to how it was", () => state(x.p), baseline, 3500, decisions);
    },
  },
  {
    id: "extra-live-switch",
    title: "Changing the hide setting applies to the second display's Dock at once, both ways",
    async run(s, x) {
      await d(`move ${mid().join(" ")}`);
      await setConfig(s, (c) => { c.dock.autoHide = "always"; });
      await expectWithin("always", () => state(x.p), false, 3000, decisions);
      await setConfig(s, (c) => { c.dock.autoHide = "never"; });
      await expectWithin("switched to never", () => state(x.p), true, 1500, decisions);
      await setConfig(s, (c) => { c.dock.autoHide = "always"; });
      await expectWithin("switched back to always", () => state(x.p), false, 3000, decisions);
    },
  },
  {
    id: "extra-every-display",
    title: "Turning Every display off closes the second display's Dock; turning it on builds it again",
    async run(s, x) {
      await setConfig(s, (c) => { c.func.targetMonitor = "primary"; });
      let gone = false;
      for (let t0 = Date.now(); Date.now() - t0 < 6000 && !gone; await sleep(250)) gone = !(x.label in (await dockPages(s)));
      if (!gone) throw new Error(`${x.label} still open ${6000} ms after Every display was turned off`);
      await setConfig(s, (c) => { c.func.targetMonitor = "cursor"; });
      const back = await extraDock(s, 12000);
      if (!back) throw new Error("no Dock for the second display after Every display was turned on again");
      x.p = back.p;
      await setConfig(s, (c) => { c.dock.autoHide = "always"; });
      await d(`move ${mid().join(" ")}`);
      await expectWithin("rebuilt Dock follows always hide", () => state(x.p), false, 3500, decisions);
    },
  },
];

// ---- runner ---------------------------------------------------------------------------------
const results = [];
SCREEN = await d("screen");
let s;
try {
  s = await startLens();
  S = s;
  const t0Built = Date.now();
  while (!s.logs.join("").includes("Start-up windows") && Date.now() - t0Built < 90000) await sleep(250);
  await sleep(2000);
  const any = surfaces(s).dock;
  const appVersion = JSON.parse(readFileSync(join(root, "src-tauri/tauri.conf.json"), "utf8")).version;
  await setConfig(s, (c) => { c.onboardingCompleted = true; c.setupSeenVersion = appVersion; c.func.targetMonitor = "cursor"; });
  for (const f of ["setup", "settings", "palette", "quicksettings", "launcher", "widgets"]) await invoke(any, "hide_surface", { label: f }).catch(() => {});
  await sleep(800);
  const original = await invoke(any, "get_config");
  const x = await extraDock(s);
  LABEL = x?.label ?? "";
  console.log(`      extra Dock: ${x ? x.label : "none"}`);
  for (const sc of SCENARIOS) {
    if (ONLY.length && !ONLY.includes(sc.id)) continue;
    const t0 = Date.now();
    try {
      if (!x && sc.id !== "extra-built") throw new Error("skipped: no Dock for the second display");
      await sc.run(s, x);
      results.push({ id: sc.id, title: sc.title, status: "pass", ms: Date.now() - t0 });
      console.log(`ok   ${sc.id}: ${sc.title}`);
    } catch (e) {
      results.push({ id: sc.id, title: sc.title, status: "fail", ms: Date.now() - t0, error: String(e.message || e) });
      console.log(`FAIL ${sc.id}: ${sc.title}\n      ${String(e.message || e).replace(/\n/g, "\n      ")}`);
      await x?.p.screenshot({ path: join(outDir, `multidock-${sc.id}.png`) }).catch(() => {});
    } finally {
      await d("notepad close").catch(() => {});
      const p = surfaces(s).dock;
      if (p) await invoke(p, "save_config_cmd", { newConfig: original }).catch(() => {});
      await sleep(600);
    }
  }
} catch (e) {
  results.push({ id: "session", status: "fail", error: String(e.stack || e) });
  console.log(`FAIL session: ${e.stack || e}`);
} finally {
  if (s) await quit(s);
  desk.stdin.end();
}
writeFileSync(join(outDir, "multidock.json"), JSON.stringify(results, null, 2));
const failed = results.filter((r) => r.status !== "pass");
console.log(`\nmultidock: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);

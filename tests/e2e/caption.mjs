// Window buttons on real windows (docs/WINDOW_STYLING.md, "Lens sets the colour, then paints").
//
// Starts the E2E build of Lens with window buttons on, opens real apps on the Windows runner
// (classic apps, Chrome, Edge and Firefox in light, dark and private windows, VS Code when the job
// installed it) and checks, active and inactive:
//   1. Visual: every app gets Lens's buttons, and every overlay on screen matches the real title
//      bar beside it on every row: its background differs by at most 2 per channel (no strip, no
//      lines, no missing border).
//   2. Motion (never a stale frame): the window is moved and resized by code, dragged by its
//      title bar with the real mouse, maximised, restored, snapped and stacked under and over
//      another window, while tools/e2e/caption.ps1 samples it every millisecond or so. Lens's
//      buttons must never stay visible out of place (not flush with the window's corner, or not
//      directly above it) for longer than STALE_MS, must be away for the whole of a drag, and
//      must be back in place within SETTLE_MS of the window coming to rest.
//   3. Function: the real cursor clicks each dot: yellow minimises, green maximises and green
//      again restores, red closes the window.
// Writes tests/e2e/out/caption-report.json and a screenshot of every failure.
//
// Run on Windows after the E2E build: node tests/e2e/caption.mjs
import { spawn, execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { startLens, page, setConfig, quit, sleep } from "./lens.mjs";

const root = resolve(import.meta.dirname, "../..");
const outDir = join(root, "tests/e2e/out");
mkdirSync(outDir, { recursive: true });
const TOL = 2;
const SAMPLE_MS = 2500; // per app per state
const APPEAR_MS = 3000; // a classic app's buttons appear within this
const STALE_MS = 40; // longest a visible overlay may be out of place (about two frames)
const SETTLE_MS = 900; // back in place this soon after the window comes to rest
// Apps that draw their own title bar repaint it themselves after a resize (VS Code shows a blank
// light frame for ~700 ms after a maximise on a slow runner) and Lens's buttons wait for the new
// colour, Windows' own showing meanwhile. Nothing is ever out of place; it just takes longer.
const SETTLE_APP_DRAWN_MS = 1500;
const appDrawn = (cls) => /^(Chrome_WidgetWin_|MozillaWindowClass)/.test(cls || "");
const traceFile = join(outDir, "caption-trace.log");
process.env.LENS_CAPTION_TRACE = traceFile;
try { writeFileSync(traceFile, ""); } catch {}
// The engine's lines about one window (`key=<hwnd>`), since the trace had `from` lines.
const traceLines = () => { try { return readFileSync(traceFile, "utf8").trim().split("\n"); } catch { return []; } };
const traceFor = (win, from, max = 30) => {
  // Reads are traced once per change, so a window's last read may come before `from`.
  const all = traceLines();
  const mine = all.slice(Math.max(0, from - 400)).filter((l) => new RegExp(`key=${win}(?!\\d)`).test(l) && !l.includes("slow sync"));
  for (const l of mine.slice(-max)) console.log(`       trace: ${l}`);
};

function helper() {
  const p = spawn("powershell", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", join(root, "tools/e2e/caption.ps1")], { stdio: ["pipe", "pipe", "inherit"] });
  const lines = createInterface({ input: p.stdout });
  const waiting = [];
  lines.on("line", (l) => waiting.shift()?.(l));
  const call = (cmd) =>
    new Promise((res, rej) => {
      waiting.push((l) => {
        try {
          const v = JSON.parse(l);
          v.error ? rej(new Error(`caption.ps1 ${cmd}: ${v.error}`)) : res(v);
        } catch {
          rej(new Error(`caption.ps1: ${l}`));
        }
      });
      p.stdin.write(cmd + "\n");
    });
  call.close = () => { try { p.stdin.end(); p.kill(); } catch {} };
  return call;
}

const pf = process.env["ProgramFiles"] || "C:\\Program Files";
const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
const first = (...paths) => paths.find((p) => existsSync(p));
const profile = () => mkdtempSync(join(tmpdir(), "lens-cap-"));

const chromium = (extra = []) => () => ["--no-first-run", "--no-default-browser-check", `--user-data-dir=${profile()}`, ...extra, "--new-window", "about:blank"];
const chromeExe = first(join(pf, "Google/Chrome/Application/chrome.exe"), join(pf86, "Google/Chrome/Application/chrome.exe"));
const edgeExe = first(join(pf86, "Microsoft/Edge/Application/msedge.exe"), join(pf, "Microsoft/Edge/Application/msedge.exe"));
const firefoxExe = first(join(pf, "Mozilla Firefox/firefox.exe"), join(pf86, "Mozilla Firefox/firefox.exe"));
const codeExe = process.env.CODE_EXE && existsSync(process.env.CODE_EXE) ? process.env.CODE_EXE : null;
// [name, exe, args, window class to find it by (apps that hand off to another process), image to end]
const APPS = [
  ["Notepad", "notepad.exe", [], null, null],
  ["Registry Editor", "regedit.exe", [], null, "regedit.exe"],
  // Through `start`, so Windows always gives it a console window of its own (spawned straight from
  // a detached Node process, conhost sometimes ran without one and the window never appeared).
  ["Console", "cmd.exe", ["/c", "start", "Lens caption test", "conhost.exe", "cmd.exe", "/k", "title Lens caption test"], "ConsoleWindowClass", null],
  ["System Information", "msinfo32.exe", [], null, "msinfo32.exe"],
  ["Chrome", chromeExe, chromium(), "Chrome_WidgetWin_1", "chrome.exe"],
  ["Chrome dark", chromeExe, chromium(["--force-dark-mode", "--enable-features=WebUIDarkMode"]), "Chrome_WidgetWin_1", "chrome.exe"],
  ["Chrome incognito", chromeExe, chromium(["--incognito"]), "Chrome_WidgetWin_1", "chrome.exe"],
  ["Edge", edgeExe, chromium(), "Chrome_WidgetWin_1", "msedge.exe"],
  ["Edge InPrivate", edgeExe, chromium(["--inprivate"]), "Chrome_WidgetWin_1", "msedge.exe"],
  ["Firefox", firefoxExe, () => ["-new-instance", "-profile", profile(), "about:blank"], "MozillaWindowClass", "firefox.exe"],
  ["Firefox private", firefoxExe, () => ["-new-instance", "-profile", profile(), "-private-window", "about:blank"], "MozillaWindowClass", "firefox.exe"],
  ["VS Code", codeExe, () => ["--new-window", "--user-data-dir", profile(), "--extensions-dir", profile(), "--disable-workspace-trust"], "Chrome_WidgetWin_1", "Code.exe"],
];

const results = [];
const failures = [];
const fail = (msg) => { failures.push(msg); console.log(`FAIL ${msg}`); };

const h = helper();
let s;
let anchor; // a second window to make the app under test inactive
try {
  s = await startLens();
  await page(s, "dock");
  await setConfig(s, (cfg) => {
    cfg.windowControls = { ...cfg.windowControls, enabled: true, customTitleBars: true, position: "top-right", order: "yellow-green-red" };
  });
  await sleep(1500);

  // The anchor: a Notepad in the lower half, so the app under test can lose focus to it.
  const anchorProc = spawn("notepad.exe", [], { detached: true, stdio: "ignore" });
  for (let i = 0; i < 40 && !anchor; i++) { anchor = (await h(`find ${anchorProc.pid}`)).hwnd || undefined; if (!anchor) await sleep(250); }
  if (anchor) await h(`place ${anchor} 120 470 620 220`);

  const overlayOf = async (win) => (await h("scan")).overlays.find((o) => o.target === win);
  const waitState = async (win, ok, ms) => {
    let st;
    for (let t0 = Date.now(); Date.now() - t0 < ms; await sleep(100)) { st = await h(`state ${win}`); if (ok(st)) return st; }
    return null;
  };
  const waitOverlay = async (win, ms) => {
    for (let t0 = Date.now(); Date.now() - t0 < ms; await sleep(120)) { const o = await overlayOf(win); if (o) return o; }
    return null;
  };
  // A dot's centre on screen (caption_paint::button_centres: 58, 38 and 18 px in from the right
  // edge at 96 DPI; order yellow, green, red).
  const dot = (o, dpi, k) => ({ x: Math.round(o.x + o.w - [58, 38, 18][k] * (dpi / 96)), y: Math.round(o.y + o.h / 2) });

  for (const [name, exe, argsOrFn, cls, image] of APPS) {
    if (!exe) { console.log(`skip ${name}: not installed on this runner`); results.push({ name, skipped: true }); continue; }
    const args = typeof argsOrFn === "function" ? argsOrFn() : argsOrFn;
    let proc, win = 0;
    // A slow runner sometimes drops a browser's first launch (no window at all); launch once more.
    for (let attempt = 0; attempt < 2 && !win; attempt++) {
      if (attempt) { try { execFileSync("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { stdio: "ignore" }); } catch {} console.log(`note ${name}: no window after 25 s, launching again`); }
      proc = spawn(exe, typeof argsOrFn === "function" && attempt ? argsOrFn() : args, { detached: true, stdio: "ignore" });
      for (let t0 = Date.now(); !win && Date.now() - t0 < 25000; await sleep(300)) {
        win = (await h(`find ${proc.pid}`)).hwnd || (cls ? (await h(`findclass ${cls}`)).hwnd : 0);
      }
    }
    if (!win) { fail(`${name}: its window never appeared`); continue; }
    await h(`place ${win} 120 60 760 380`);
    await sleep(600);
    const info = await h(`info ${win}`);
    const traceFrom = traceLines().length;
    const r = { name, class: info.class, states: {}, clicks: {} };
    const shot = async (o, tag) => h(`shot ${join(outDir, `caption-${name.replace(/\W+/g, "-")}-${tag}.png`)} ${o.x - 220} ${o.y - 4} ${o.w + 240} ${o.h + 12}`).catch(() => {});

    // 1. Visual, active then inactive.
    // The pointer goes somewhere empty first: left over the last app's Close (same place on
    // screen), it made Windows show its "Close" tooltip over the title bar this test compares
    // the buttons with.
    await h("move 960 300");
    for (const state of ["active", "inactive"]) {
      await h(`front ${state === "active" ? win : anchor}`);
      const t0 = Date.now();
      let seenAt = null;
      let worst = 0;
      let bad = 0;
      let samples = 0;
      while (Date.now() - t0 < APPEAR_MS + SAMPLE_MS) {
        const o = await overlayOf(win);
        samples++;
        if (o) {
          if (seenAt === null) seenAt = Date.now() - t0;
          // An app can repaint its title bar any time (a late theme or inactive colour); Lens then
          // hides its buttons within one follow read. A mismatch counts when the very next look,
          // straight after, still shows it; a one-look one is printed as a note.
          let persists = o.badRows > 0;
          if (persists) {
            const again = await overlayOf(win);
            persists = !!again && again.badRows > 0;
            if (!persists) console.log(`note ${name} (${state}): one look had ${o.badRows} rows off by up to ${o.worst} (overlay #${o.overlayRgb}, title bar #${o.titleRgb}); the next look straight after was ${again ? "clean" : "without buttons"}`);
          }
          if (!persists) worst = Math.max(worst, o.badRows > 0 ? 0 : o.worst);
          else worst = Math.max(worst, o.worst);
          if (persists && bad++ === 0) {
            fail(`${name} (${state}): ${o.badRows} of ${o.rows} overlay rows differ from the title bar by up to ${o.worst} (row ${o.worstRow}: overlay #${o.overlayRgb}, title bar #${o.titleRgb}; strip ${o.stripRuns})`);
            traceFor(win, traceFrom);
            await shot(o, state);
          }
        }
        if (seenAt !== null && Date.now() - t0 - seenAt >= SAMPLE_MS) break;
        await sleep(120);
      }
      r.states[state] = { overlay: seenAt !== null, appearedMs: seenAt, worst, samples };
      if (seenAt === null) { fail(`${name} (${state}): Lens's buttons never appeared (${info.class})`); traceFor(win, traceFrom); }
      console.log(`${seenAt === null ? "FAIL" : "ok  "} ${name} ${state}: ${seenAt === null ? "no buttons" : `buttons in ${seenAt} ms, worst row difference ${worst}`}`);
    }

    // 2. Motion: never a stale frame.
    {
      await h("move 960 300");
      await h(`front ${win}`);
      await h(`place ${win} 120 60 900 400`);
      await sleep(900);
      const motion = {};
      const check = (label, v, { drag = false } = {}) => {
        motion[label] = v;
        if (v.skipped) { console.log(`skip ${name} ${label}: no plain title bar point to drag`); return; }
        const bad = [];
        if (v.maxStaleMs > STALE_MS) bad.push(`out of place for ${v.maxStaleMs} ms (${v.firstStale})`);
        if (drag && v.moved === false) bad.push("the drag didn't move the window");
        const settleBudget = appDrawn(info.class) ? SETTLE_APP_DRAWN_MS : SETTLE_MS;
        if (v.settleMs < 0 || v.settleMs > settleBudget) bad.push(v.settleMs < 0 ? "not back in place after the window came to rest" : `back in place only after ${v.settleMs} ms`);
        if (bad.length) {
          fail(`${name} ${label}: ${bad.join("; ")}`);
          // The engine's own account of that moment.
          try {
            const lines = readFileSync(traceFile, "utf8").trim().split("\n").filter((l) => { const t = Number(l.split(" ")[0]); return t >= v.tick0 - 300 && t <= v.tick1; });
            for (const l of lines.slice(0, 40)) console.log(`       trace ${Number(l.split(" ")[0]) - v.tick0} ms: ${l.slice(l.indexOf(" ") + 1)}`);
          } catch {}
        }
        console.log(`${bad.length ? "FAIL" : "ok  "} ${name} ${label}: longest out of place ${v.maxStaleMs} ms, back in ${v.settleMs} ms (${v.samples} samples, ${v.stale} stale)`);
      };
      check("move by code", await h(`movewatch ${win} 9 4 24`));
      check("resize by code", await h(`sizewatch ${win} 8 3 16`));
      await h(`place ${win} 120 60 900 400`);
      await sleep(700);
      check("drag with the mouse", await h(`dragwatch ${win} 10 5 24`), { drag: true });
      await h(`place ${win} 120 60 900 400`);
      await sleep(700);
      check("maximise", await h(`statewatch ${win} max`));
      check("restore", await h(`statewatch ${win} restore`));
      check("snap left", await h(`statewatch ${win} left`));
      check("snap right", await h(`statewatch ${win} right`));
      await h(`place ${win} 120 60 900 400`);
      await sleep(700);
      if (anchor) {
        // The anchor overlaps the window's top-right corner: the overlay must stay directly above
        // its own window (under the anchor) and come back on top with it.
        const fi = await h(`info ${win}`);
        await h(`place ${anchor} ${fi.r - 320} ${fi.y - 20} 420 240`);
        check("under and over another window", await h(`zwatch ${win} ${anchor}`));
        await h(`place ${anchor} 120 470 620 220`);
      }
      r.motion = motion;
      await h(`place ${win} 120 60 760 380`);
      await sleep(700);
    }

    // 3. Function: click each dot with the real cursor.
    await h(`front ${win}`);
    const click = async (k, label, ok, ms = 2500) => {
      const mark = traceLines().length;
      const o = await waitOverlay(win, 3000);
      if (!o) {
        r.clicks[label] = "no buttons to click";
        fail(`${name}: no buttons to click for ${label} (${JSON.stringify(await h(`state ${win}`))})`);
        // Everything the engine did meanwhile, any window (the reason may be another window).
        for (const l of traceLines().slice(Math.max(0, mark - 20), mark + 60)) console.log(`       trace: ${l}`);
        return false;
      }
      const st0 = await h(`state ${win}`);
      const p = dot(o, st0.dpi || 96, k);
      await h(`click ${p.x} ${p.y}`);
      const st = await waitState(win, ok, ms);
      r.clicks[label] = st ? "ok" : "no effect";
      if (!st) { fail(`${name}: clicking ${label} did nothing`); await shot(o, `click-${label}`); }
      return !!st;
    };
    if (await click(0, "minimise", (st) => st.iconic)) {
      await h(`restore ${win}`);
      await waitState(win, (st) => !st.iconic, 2000);
      await h(`front ${win}`);
      await sleep(400);
    }
    if (await click(1, "maximise", (st) => st.zoomed)) {
      await sleep(600);
      await click(1, "restore", (st) => !st.zoomed);
      await sleep(400);
    }
    await click(2, "close", (st) => !st.exists || !st.visible, 5000);
    console.log(`     ${name} clicks: ${Object.entries(r.clicks).map(([k, v]) => `${k} ${v}`).join(", ")}`);
    results.push(r);

    try { execFileSync("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { stdio: "ignore" }); } catch {}
    if (image) { try { execFileSync("taskkill", ["/IM", image, "/T", "/F"], { stdio: "ignore" }); } catch {} }
    if (name === "Console") { try { execFileSync("taskkill", ["/FI", "WINDOWTITLE eq Lens caption test*", "/T", "/F"], { stdio: "ignore" }); } catch {} }
    await sleep(600);
  }

} catch (e) {
  fail(`the run stopped: ${e.message}`);
} finally {
  try { execFileSync("taskkill", ["/IM", "notepad.exe", "/F"], { stdio: "ignore" }); } catch {}
  h.close();
  if (s) await quit(s);
}

writeFileSync(join(outDir, "caption-report.json"), JSON.stringify({ results, failures }, null, 2));
if (failures.length) {
  // The engine's own account of its decisions (LENS_CAPTION_TRACE), last lines.
  try {
    const lines = readFileSync(traceFile, "utf8").trim().split("\n");
    console.log(`--- window-button engine trace (last 120 of ${lines.length} lines; full file in caption-trace.log) ---`);
    console.log(lines.slice(-120).join("\n"));
  } catch {}
}
const ran = results.filter((r) => !r.skipped);
const shown = ran.filter((r) => r.states?.active?.overlay && r.states?.inactive?.overlay).length;
const clicked = ran.filter((r) => Object.values(r.clicks || {}).every((v) => v === "ok") && Object.keys(r.clicks || {}).length === 4).length;
console.log(`[e2e:caption] ${ran.length} apps (${results.length - ran.length} not installed): buttons on ${shown}, every click worked on ${clicked}; ${failures.length} failure(s)`);
process.exit(failures.length ? 1 : 0);

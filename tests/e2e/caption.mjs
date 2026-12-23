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
//      must be back in place within SETTLE_MS of the window coming to rest. Browsers and VS Code
//      repaint their title bar up to ~1.3 s after a maximise; Lens then steps aside on purpose
//      (the engine traces "hide (title bar repainted)") and must be back within REPAINT_BACK_MS of
//      each such repaint, so a late app repaint isn't counted against Lens but a slow return is.
//   3. Function: the real cursor clicks each dot: yellow minimises, green maximises and green
//      again restores, red closes the window.
//   4. The gap: a title bar the app draws fades when its window comes to the front, and Lens's
//      buttons are out of sight for that moment. The app's own Close reaches under Lens's green, so
//      a click on green right then must still be Lens's (it maximises) and never close the window.
// Shared runners are noisy, so a failed motion check, click or app launch is tried once more and
// only fails when the second try fails too (both are printed). A colour mismatch fails when it
// outlasts the engine's own follow read (caption_track::follow_gap_ms) plus its reaction time.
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
const REPAINT_BACK_MS = 400; // back this soon after stepping aside for an app's title-bar repaint
// How long after an app repaints its title bar Lens may still show the old colour: its next follow
// read (caption_track::follow_gap_ms: every 60 ms for 2 s after the window appears or its focus
// changes, every 150 ms to 6 s, then every second), the read itself on the reader thread (20-110 ms
// on CI) and one hide. `age` is counted from the test's own focus change, which can be later than
// the engine's, so it is looked up a second older.
const REACT_MS = 300;
const followGap = (age) => (age + 1000 < 2000 ? 60 : age + 1000 < 6000 ? 150 : 1000);
const traceFile = join(outDir, "caption-trace.log");
process.env.LENS_CAPTION_TRACE = traceFile;
try { writeFileSync(traceFile, ""); } catch {}
// The engine's lines about one window (`key=<hwnd>`), since the trace had `from` lines.
const traceLines = () => { try { return readFileSync(traceFile, "utf8").trim().split("\n"); } catch { return []; } };
// The engine's hides and shows for one window between two ticks: [{t, kind: "hide"|"show", why}].
const hidesAndShows = (win, t0, t1) =>
  traceLines()
    .map((l) => { const m = l.match(new RegExp(`^(\\d+) (hide|show) key=${win}(?!\\d)(?: \\(([^)]*)\\))?`)); return m && { t: Number(m[1]), kind: m[2], why: m[3] || "" }; })
    .filter((e) => e && e.t >= t0 && e.t <= t1);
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
    // On a fresh profile (caption.yml runs this suite alone) Lens leaves other apps' windows alone
    // until setup is done (app/first_setup.rs), window buttons included.
    cfg.onboardingCompleted = true;
    cfg.windowControls = { ...cfg.windowControls, enabled: true, customTitleBars: true, position: "top-right", order: "yellow-green-red" };
  });
  await sleep(1500);

  // The anchor: a Notepad in the lower half, so the app under test can lose focus to it.
  const anchorProc = spawn("notepad.exe", [], { detached: true, stdio: "ignore" });
  for (let i = 0; i < 40 && !anchor; i++) { anchor = (await h(`find ${anchorProc.pid}`)).hwnd || undefined; if (!anchor) await sleep(250); }
  if (anchor) await h(`place ${anchor} 120 470 620 220`);
  // Without the engine every check below fails one by one for a quarter of an hour: say it once.
  for (let i = 0; i < 60 && !traceLines().some((l) => l.includes("key=")); i++) await sleep(250);
  if (!traceLines().some((l) => l.includes("key="))) throw new Error("the window-button engine never looked at a window (is setup finished?)");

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
    // A browser on a fresh profile now and then never shows its first window on a busy runner:
    // end it and start it once more before calling it a failure.
    let proc;
    let win = 0;
    for (let attempt = 0; attempt < 2 && !win; attempt++) {
      if (attempt) {
        console.log(`note ${name}: its window didn't appear in 25 s; starting it once more`);
        try { execFileSync("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { stdio: "ignore" }); } catch {}
        if (image) { try { execFileSync("taskkill", ["/IM", image, "/T", "/F"], { stdio: "ignore" }); } catch {} }
        await sleep(1000);
      }
      const args = typeof argsOrFn === "function" ? argsOrFn() : argsOrFn;
      proc = spawn(exe, args, { detached: true, stdio: "ignore" });
      for (let t0 = Date.now(); !win && Date.now() - t0 < 25000; await sleep(300)) {
        win = (await h(`find ${proc.pid}`)).hwnd || (cls ? (await h(`findclass ${cls}`)).hwnd : 0);
      }
    }
    if (!win) { fail(`${name}: its window never appeared (twice)`); continue; }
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
      let sawRows = false;
      let panels = 0;
      while (Date.now() - t0 < APPEAR_MS + SAMPLE_MS) {
        const o = await overlayOf(win);
        samples++;
        if (o) {
          if (seenAt === null) seenAt = Date.now() - t0;
          if (o.panel) panels++;
          // An app can repaint its title bar any time (a late theme or inactive colour); Lens then
          // hides its buttons within one follow read. A mismatch counts when it is still there once
          // that read and its reaction are due; a shorter one is printed as a note.
          let persists = o.badRows > 0;
          if (persists) {
            const lookedAt = Date.now();
            const due = lookedAt + followGap(lookedAt - t0) + REACT_MS;
            // What was beside and under the buttons right then, so the log alone says what differed.
            let seen = null;
            if (!sawRows) { sawRows = true; seen = (await h(`rows ${o.x - 60} ${o.y - 2} ${o.w + 60} ${o.h + 14}`)).rows; }
            let again;
            do { await sleep(25); again = await overlayOf(win); } while (again && again.badRows > 0 && Date.now() < due);
            persists = !!again && again.badRows > 0;
            if (seen) {
              console.log(`       ${name} (${state}) from 60 px left of the buttons, 2 px above them:`);
              for (const l of seen) console.log(`       row ${l}`);
              if (again) console.log(`       last look: ${again.badRows} of ${again.rows} rows off by up to ${again.worst} (row ${again.worstRow}: overlay #${again.overlayRgb}, title bar #${again.titleRgb}; strip ${again.stripRuns})`);
            }
            if (!persists) console.log(`note ${name} (${state}): a look had ${o.badRows} rows off by up to ${o.worst} (overlay #${o.overlayRgb}, title bar #${o.titleRgb}); ${Date.now() - lookedAt} ms later it was ${again ? "clean" : "without buttons"}`);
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
      // Every look through a panel would leave the colour itself unchecked.
      if (panels) console.log(`note ${name} (${state}): in ${panels} of ${samples} looks the app had a panel over its title bar beside the buttons; there they had to be one even colour`);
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
      // What's wrong with one watch ([] when nothing), and a note when Lens stepped aside for the
      // app's own title-bar repaints after it was first back.
      const judge = (v, drag) => {
        const bad = [];
        let note = "";
        if (v.maxStaleMs > STALE_MS) bad.push(`out of place for ${v.maxStaleMs} ms (${v.firstStale})`);
        if (drag && v.moved === false) bad.push("the drag didn't move the window");
        if (v.settleMs < 0 || v.settleMs > SETTLE_MS) {
          // Back in time at first, then away again: fine only when every later hide was the
          // engine stepping aside for a title-bar repaint and it came back quickly each time.
          const firstOk = v.firstBackMs >= 0 && v.firstBackMs <= SETTLE_MS && v.endTick > 0;
          const events = firstOk ? hidesAndShows(win, v.endTick + v.firstBackMs - 20, v.tick1) : [];
          const hides = events.filter((e) => e.kind === "hide");
          const repaints = hides.filter((e) => e.why === "title bar repainted");
          const otherHide = hides.find((e) => e.why !== "title bar repainted" && e.why !== "sync");
          const slow = repaints.find((r) => { const back = events.find((e) => e.kind === "show" && e.t > r.t); return back ? back.t - r.t > REPAINT_BACK_MS : v.tick1 - r.t > REPAINT_BACK_MS; });
          if (firstOk && repaints.length && !otherHide && !slow) {
            note = `; first back in ${v.firstBackMs} ms, then stepped aside for ${repaints.length} title-bar repaint(s) by the app`;
          } else {
            bad.push(v.settleMs < 0 ? "not back in place after the window came to rest" : `back in place only after ${v.settleMs} ms`);
            if (slow) bad.push(`back more than ${REPAINT_BACK_MS} ms after the app repainted its title bar`);
            else if (otherHide) bad.push(`stepped aside again (${otherHide.why})`);
          }
        }
        return { bad, note };
      };
      const engineTrace = (v) => {
        try {
          const lines = readFileSync(traceFile, "utf8").trim().split("\n").filter((l) => { const t = Number(l.split(" ")[0]); return t >= v.tick0 - 300 && t <= v.tick1; });
          for (const l of lines.slice(0, 40)) console.log(`       trace ${Number(l.split(" ")[0]) - v.tick0} ms: ${l.slice(l.indexOf(" ") + 1)}`);
        } catch {}
      };
      const line = (v) => `longest out of place ${v.maxStaleMs} ms, back in ${v.settleMs} ms (${v.samples} samples, ${v.stale} stale)`;
      // Runs one watch; when it fails, sets the window up again and runs it once more. Only a
      // second failure fails the test (a real regression fails both).
      const check = async (label, run, again, { drag = false } = {}) => {
        let v = await run();
        motion[label] = v;
        if (v.skipped) { console.log(`skip ${name} ${label}: no plain title bar point to drag`); return; }
        let { bad, note } = judge(v, drag);
        if (bad.length) {
          console.log(`note ${name} ${label}: first try ${bad.join("; ")}; ${line(v)}; trying once more`);
          engineTrace(v);
          await again();
          v = await run();
          motion[label] = { ...v, firstTry: motion[label] };
          if (v.skipped) { fail(`${name} ${label}: the second try found no plain title bar point to drag`); return; }
          ({ bad, note } = judge(v, drag));
          if (bad.length) { fail(`${name} ${label} (second try): ${bad.join("; ")}`); engineTrace(v); }
        }
        console.log(`${bad.length ? "FAIL" : "ok  "} ${name} ${label}: ${line(v)}${note}`);
      };
      const placed = async () => { await h(`place ${win} 120 60 900 400`); await sleep(700); };
      await check("move by code", () => h(`movewatch ${win} 9 4 24`), placed);
      await check("resize by code", () => h(`sizewatch ${win} 8 3 16`), placed);
      await placed();
      await check("drag with the mouse", () => h(`dragwatch ${win} 10 5 24`), placed, { drag: true });
      await placed();
      await check("maximise", () => h(`statewatch ${win} max`), placed);
      await check("restore", () => h(`statewatch ${win} restore`), async () => { await placed(); await h(`statewatch ${win} max`); });
      await check("snap left", () => h(`statewatch ${win} left`), placed);
      await check("snap right", () => h(`statewatch ${win} right`), placed);
      await placed();
      if (anchor) {
        // The anchor overlaps the window's top-right corner: the overlay must stay directly above
        // its own window (under the anchor) and come back on top with it.
        const fi = await h(`info ${win}`);
        const overlap = async () => { await h(`place ${anchor} ${fi.r - 320} ${fi.y - 20} 420 240`); };
        await overlap();
        await check("under and over another window", () => h(`zwatch ${win} ${anchor}`), async () => { await placed(); await overlap(); await h(`front ${win}`); await sleep(500); });
        await h(`place ${anchor} 120 470 620 220`);
      }
      r.motion = motion;
      await h(`place ${win} 120 60 760 380`);
      await sleep(700);
    }

    // 3. Function: click each dot with the real cursor.
    await h(`front ${win}`);
    // One click on a dot; a click that found no buttons or did nothing is tried once more (the
    // pointer moved away and back), and only a second miss fails.
    const click = async (k, label, ok, ms = 2500) => {
      let why = "";
      for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt) {
          console.log(`note ${name}: ${why} on the first try; trying once more`);
          await h("move 960 300");
          await sleep(400);
        }
        const o = await waitOverlay(win, 3000);
        if (!o) { why = `no buttons to click for ${label}`; traceFor(win, traceFrom, 15); continue; }
        const st0 = await h(`state ${win}`);
        if (attempt && ok(st0)) { r.clicks[label] = "ok"; return true; } // the first click landed late
        const p = dot(o, st0.dpi || 96, k);
        await h(`click ${p.x} ${p.y}`);
        const st = await waitState(win, ok, ms);
        if (st) { r.clicks[label] = "ok"; return true; }
        why = `clicking ${label} did nothing`;
        await shot(o, `click-${label}${attempt ? "-again" : ""}`);
      }
      r.clicks[label] = why.startsWith("no buttons") ? "no buttons to click" : "no effect";
      fail(`${name}: ${why} (twice)`);
      return false;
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
    // 4. The gap after a focus change, on title bars the app draws (Lens sets the others' colour,
    // so those buttons never leave).
    if (anchor && cls && cls !== "ConsoleWindowClass") {
      const st0 = await h(`state ${win}`);
      const g = await h(`gapclick ${win} ${anchor} ${Math.round(38 * ((st0.dpi || 96) / 96))}`);
      if (!g.gap) {
        console.log(`note ${name}: its buttons never left after the focus change, so there was no gap to click in`);
        r.gap = "none";
      } else {
        const st = await waitState(win, (x) => !x.exists || !x.visible || x.zoomed, 2500);
        r.gap = g.under !== "LensNativeCaptionOverlay" ? "reached the app" : st?.exists && st.visible && st.zoomed ? "ok" : "no effect";
        if (r.gap !== "ok") {
          fail(`${name}: a click on green ${g.after} ms after a focus change, while Lens's buttons were out of sight: ${r.gap} (under the pointer: ${g.under}; window ${st && !(st.exists && st.visible) ? "closed" : "still there"})`);
          traceFor(win, traceFrom, 15);
        } else console.log(`ok   ${name} gap: green clicked ${g.after} ms after the focus change, unseen, still maximised`);
        if (st?.zoomed) { await h(`restore ${win}`); await waitState(win, (x) => !x.zoomed, 2000); await sleep(600); }
      }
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

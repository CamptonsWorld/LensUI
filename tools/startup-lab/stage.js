// Startup Lab stage: plays one Lens start on the pretend screen with the real Lens pages, in the
// order flow.mjs gives (copied from the Rust). The pages are the same src/ files Lens builds from,
// so an edit shows here at once (Vite hot reload). See docs/plans/startup-lab.md.
import { plan, LIVE, AT_REVEAL, GUARDED, PAGE_DEADLINE_MS, NEVER_SHOWN_LIMIT_MS, BOOT_MIN_ON_SCREEN_MS, scenarios, judge } from "./flow.mjs";

const $ = (s) => document.querySelector(s);
const screen = $("#screen");
const layers = $("#layers");
const W = 1920;
const H = 1080;
const SLOW_EXTRA_MS = 4000;
const REVEAL_BUDGET_MS = 20000;

// ----------------------------------------------------------------------------------- the screen
function fit() {
  const wrap = $(".stagewrap");
  const s = Math.min((wrap.clientWidth - 8) / W, (wrap.clientHeight - 40) / H);
  screen.style.transform = `scale(${s})`;
  screen.style.margin = `${(H * s - H) / 2}px ${(W * s - W) / 2}px`;
}
addEventListener("resize", fit);
fit();

// ----------------------------------------------------------------------------------- the form
function readForm() {
  const f = (n) => document.querySelector(`[name=${n}]:checked`)?.value;
  const c = (n) => document.querySelector(`[name=${n}]`).checked;
  return {
    who: f("who"),
    how: f("how"),
    runOnStartup: c("runOnStartup"),
    askOnStartup: c("askOnStartup"),
    speed: f("speed"),
    preset: $("[name=preset]").value,
    slowmo: Number($("[name=slowmo]").value),
    perf: $("[name=perf]").value,
  };
}
const saved = JSON.parse(localStorage.getItem("startup-lab.form") || "null");
if (saved) {
  for (const [k, v] of Object.entries(saved)) {
    const el = document.querySelector(`[name=${k}]`);
    if (!el) continue;
    if (el.type === "radio") document.querySelector(`[name=${k}][value="${v}"]`)?.click();
    else if (el.type === "checkbox") el.checked = v;
    else el.value = v;
  }
}
// Shows a case on the form while "Check every case" plays it, without starting another run.
function showForm(s) {
  for (const k of ["who", "how"]) { const el = document.querySelector(`[name=${k}][value="${s[k]}"]`); if (el) el.checked = true; }
  for (const k of ["runOnStartup", "askOnStartup"]) document.querySelector(`[name=${k}]`).checked = s[k];
}
document.querySelector(".controls").addEventListener("change", () => {
  localStorage.setItem("startup-lab.form", JSON.stringify(readForm()));
  void play();
});

// ----------------------------------------------------------------------------------- one run
class Cancelled extends Error {}
let current = null;

class Run {
  constructor(s, opts = {}) {
    this.s = s;
    this.auto = opts.auto || null; // { answer: "start" | "notnow" } for unattended checks
    this.quiet = !!opts.quiet;
    this.slowmo = opts.auto ? 1 : s.slowmo || 1;
    this.t0 = performance.now();
    // Each run is a fresh PC: its own shared config, wallpaper and settings (sessionStorage by id).
    this.id = Date.now().toString(36);
    this.dead = false;
    this.frames = {};
    this.readyAt = {};
    this.r = { lit: [], litBeforeAnswer: [], everShown: [], answer: null, revealed: false, revealMoments: 0, revealedBeforeSetupDone: false, setupFullScreen: false, blankAtReveal: [], pageErrors: [] };
    this.answered = false;
    this.setupDone = false;
  }
  now() { return (performance.now() - this.t0) / this.slowmo; }
  check() { if (this.dead) throw new Cancelled(); }
  async sleep(ms) {
    await new Promise((r) => setTimeout(r, ms * this.slowmo));
    this.check();
  }
  async until(test, timeoutMs, everyMs = 50) {
    const end = performance.now() + timeoutMs * this.slowmo;
    while (!test()) {
      if (performance.now() > end) return false;
      await this.sleep(everyMs);
    }
    return true;
  }
  log(text, kind = "") {
    if (this.quiet) return;
    const li = document.createElement("li");
    li.className = kind;
    li.innerHTML = `<b>${(this.now() / 1000).toFixed(1)}s</b><span></span>`;
    li.lastChild.textContent = text;
    $("#log").append(li);
    li.scrollIntoView({ block: "nearest" });
  }
  light(id) {
    if (this.r.lit.includes(id)) return;
    this.r.lit.push(id);
    const early = this.p.ask && !this.answered && LIVE.some((l) => l.id === id);
    if (early) this.r.litBeforeAnswer.push(id);
    const li = document.querySelector(`#lights [data-id=${id}]`);
    if (li && !this.quiet) {
      li.className = early ? "early" : "on";
      li.querySelector("small").textContent = `${(this.now() / 1000).toFixed(1)}s`;
    }
  }
  // A Lens window: the real page, hidden until Lens would show it (like a Tauri window built hidden).
  frame(name, rect, query = "") {
    const f = document.createElement("iframe");
    f.className = "hidden";
    f.title = name;
    Object.assign(f.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h}px`, zIndex: rect.z || 1 });
    // &lab=<run>: this run's windows share one backend (tools/parity/mock/core.ts, Startup Lab block).
    f.src = name === "boot" ? "/boot.html" : `./surface.html?surface=${name}&preset=${this.s.preset}&lab=${this.id}${this.s.perf ? "&perf=" + this.s.perf : ""}${query ? "&" + query : ""}`;
    f.dataset.name = name;
    layers.append(f);
    this.frames[name] = f;
    return f;
  }
  calls(name, cmd) {
    try {
      return (this.frames[name]?.contentWindow?.__lensCallLog || []).filter((c) => c.cmd === cmd);
    } catch {
      return [];
    }
  }
  // A page is ready when its own ReadySignal fires (surface_ready_cmd), plus the slow-PC delay.
  pageReady(name) {
    if (this.readyAt[name] == null && this.calls(name, "surface_ready_cmd").length) this.readyAt[name] = this.now();
    return this.readyAt[name] != null && this.now() - this.readyAt[name] >= (this.s.speed === "slow" ? SLOW_EXTRA_MS : 0);
  }
  show(name) {
    const f = this.frames[name];
    if (!f) return;
    f.classList.remove("hidden");
    if (!this.r.everShown.includes(name)) this.r.everShown.push(name);
  }
  remove(name) {
    this.frames[name]?.remove();
    delete this.frames[name];
  }
  collectErrors() {
    for (const [name, f] of Object.entries(this.frames)) {
      try {
        for (const e of f.contentWindow?.__labErrors || []) this.r.pageErrors.push(`${name}: ${e}`);
      } catch {}
    }
  }
  stop() {
    this.dead = true;
  }
}

function resetScreen() {
  layers.replaceChildren();
  screen.classList.remove("deskrow", "taskbar-hidden");
  $("#screenNote").textContent = "";
}
function resetPanels() {
  $("#log").replaceChildren();
  $("#lights").innerHTML = [...LIVE, ...AT_REVEAL].map((l) => `<li data-id="${l.id}" title="${l.file}">${l.label}<small></small></li>`).join("");
}

async function startLive(run) {
  for (const l of LIVE) run.light(l.id);
  run.log(run.p.ask ? "Now Lens starts its hooks, keys, tray icon and services." : "Lens starts its hooks, keys, tray icon and services (this start doesn't ask).");
}

async function bootShow(run) {
  if (run.frames.boot) return;
  const b = run.frame("boot", { x: (W - 340) / 2, y: (H - 132) / 2, w: 340, h: 132, z: 6 });
  run.bootShownAt = null;
  await new Promise((r) => b.addEventListener("load", r, { once: true }));
  run.check();
  // boot.rs page_loaded: on screen once painted, unless Lens already took over.
  if (run.r.revealed || run.bootFinished) return;
  run.show("boot");
  run.bootShownAt = run.now();
  try { b.contentWindow.lensBoot?.show(); } catch {}
  run.log("The loading bar is on screen (pages still loading).");
}
function bootSteps(run) {
  try {
    run.frames.boot?.contentWindow?.lensBoot?.steps(GUARDED.map((g) => run.pageReady(g)), false);
  } catch {}
}
async function bootFinish(run) {
  run.bootFinished = true;
  const b = run.frames.boot;
  if (!b) return;
  if (run.bootShownAt != null) {
    const held = run.now() - run.bootShownAt;
    if (held < BOOT_MIN_ON_SCREEN_MS) await run.sleep(BOOT_MIN_ON_SCREEN_MS - held);
    try { b.contentWindow.lensBoot(100, true); } catch {}
    await run.sleep(420);
  }
  run.remove("boot");
}

async function playOne(s, opts = {}) {
  current?.stop();
  const run = new Run(s, opts);
  current = run;
  resetScreen();
  if (!opts.quiet) resetPanels();
  const p = (run.p = plan(s));
  if (opts.auto) showForm(s);
  try {
    run.log(s.how === "signin" ? "Windows signs in and starts Lens (lens-ui.exe --autostart)." : "You open Lens from its shortcut.");
    if (s.who === "update") run.log("This is the new Lens, started by the installer after Restart to update.");
    if (p.exit) {
      run.log(p.exit, "end");
      $("#screenNote").textContent = "Windows as it was. Lens didn't start.";
      await run.sleep(600);
      return finish(run);
    }
    if (s.how === "signin" && !s.askOnStartup && s.who !== "new") run.log("Ask before starting is off: no card.");
    if (s.who === "update" && s.how === "signin") run.log("An update was chosen a moment ago: it doesn't ask again.");

    // run_setup's quiet part: the guarded pages and the wallpaper page load hidden.
    run.frame("wallpaper", { x: 0, y: 0, w: W, h: H, z: 1 });
    run.frame("desktopfolder", { x: 0, y: (H - 96) / 2, w: 88, h: 96, z: 3 });
    run.frame("dock", { x: 0, y: H - 150, w: W, h: 150, z: 4 });
    run.frame("topbar", { x: 0, y: 0, w: W, h: 34, z: 4 });
    run.log("Lens loads its Dock, Top Bar and desktop tab out of sight.");

    if (p.ask) {
      run.frame("startask", { x: (W - 380) / 2, y: (H - 236) / 2, w: 380, h: 236, z: 8 }, "");
      run.log('Lens asks first: the "Start Lens?" card is built hidden.');
      const drew = await run.until(() => run.calls("startask", "start_ask_ready").length, PAGE_DEADLINE_MS);
      if (drew) {
        run.show("startask");
        run.log('"Start Lens?" is on screen. Nothing else of Lens is running or visible.');
        if (run.auto) {
          await run.sleep(300);
          const doc = run.frames.startask.contentDocument;
          const btn = [...doc.querySelectorAll(".sask-actions button")].find((b) => (run.auto.answer === "start") === /start/i.test(b.textContent));
          btn?.click();
        } else run.log("Your turn: press Start Lens or Not now on the card.", "you");
        await run.until(() => run.calls("startask", "start_ask_answer").length, 10 * 60 * 1000);
        const a = run.calls("startask", "start_ask_answer")[0].args;
        run.answered = true;
        run.r.answer = a.start ? "start" : "notnow";
        run.log(a.start ? `You pressed Start Lens${a.stopAsking ? " (and Start without asking next time)" : ""}.` : "You pressed Not now.", "you");
        await run.sleep(160);
        run.remove("startask");
        if (!a.start) {
          for (const n of Object.keys(run.frames)) run.remove(n);
          run.log("Lens quits. Nothing was started or changed.", "end");
          $("#screenNote").textContent = "Windows as it was.";
          return finish(run);
        }
      } else {
        run.answered = true;
        run.r.answer = "gaveup";
        run.log("The card never drew, so Lens starts without asking (start_ask.rs PAGE_DEADLINE).", "bad");
        run.remove("startask");
      }
    } else {
      void bootShow(run);
    }

    await startLive(run);

    if (p.firstSetup) {
      const setup = run.frame("setup", { x: 0, y: 0, w: W, h: H, z: 9 }, "setup=first");
      run.log("First run: the setup comes first. Lens holds the take-over until Finish.");
      const up = await run.until(() => run.pageReady("setup"), NEVER_SHOWN_LIMIT_MS);
      if (up) {
        run.show("setup");
        run.r.setupFullScreen = setup.offsetWidth === W && setup.offsetHeight === H;
        await bootFinish(run);
        run.log("The setup is on screen, full screen.");
        if (run.auto) {
          await run.sleep(300);
          setup.contentDocument.querySelector("[data-setup-skip]")?.click();
        } else run.log("Your turn: go through the setup, or Skip setup.", "you");
        await run.until(() => run.calls("setup", "hide_surface").some((c) => c.args?.label === "setup") || !run.frames.setup, 60 * 60 * 1000);
        run.log("Setup finished. Lens takes over now.", "you");
      } else {
        run.log("The setup never came up, so Lens takes over anyway (first_setup.rs 45 s).", "bad");
      }
      run.setupDone = true;
      run.remove("setup");
    } else run.setupDone = true;

    // loadguard::reveal_when_ready: after an ask, pages still loading bring the bar up.
    if (!GUARDED.every((g) => run.pageReady(g))) {
      if (p.ask || p.firstSetup) void bootShow(run);
      run.log("Waiting for pages to finish loading.");
    }
    await run.until(() => {
      bootSteps(run);
      return GUARDED.every((g) => run.pageReady(g));
    }, REVEAL_BUDGET_MS);
    await bootFinish(run);

    // The reveal: one moment, everything together.
    run.r.blankAtReveal = GUARDED.filter((g) => !run.pageReady(g));
    if (p.firstSetup && !run.setupDone) run.r.revealedBeforeSetupDone = true;
    for (const n of ["wallpaper", "desktopfolder", "dock", "topbar"]) run.show(n);
    screen.classList.add("deskrow", "taskbar-hidden");
    for (const l of AT_REVEAL) run.light(l.id);
    run.r.revealed = true;
    run.r.revealMoments = 1;
    run.log("Lens takes over in one step: Dock, Top Bar, wallpaper and desktop row together.", "end");
    await run.sleep(500);
    return finish(run);
  } catch (e) {
    if (e instanceof Cancelled) return null;
    run.log(`Lab problem: ${e.message}`, "bad");
    throw e;
  }
}

function finish(run) {
  run.collectErrors();
  const bad = judge(run.s, run.p, run.r);
  if (!run.quiet) {
    const v = $("#verdict");
    v.hidden = false;
    v.className = `verdict ${bad.length ? "bad" : "ok"}`;
    v.textContent = bad.length ? `Problems:\n- ${bad.join("\n- ")}` : "Clean: every rule held for this start.";
  }
  return { s: run.s, plan: run.p, result: run.r, bad };
}

async function play() {
  $("#verdict").hidden = true;
  return playOne(readForm());
}

async function playAll() {
  const base = readForm();
  const rows = [];
  for (const sc of scenarios()) {
    const s = { ...base, ...sc, slowmo: 1 };
    const p = plan(s);
    const answers = p.ask ? ["start", "notnow"] : ["start"];
    for (const answer of answers) {
      const out = await playOne(s, { auto: { answer }, quiet: false });
      if (!out) return rows; // replaced by another run
      rows.push({ ...sc, answer: p.ask ? answer : "-", bad: out.bad });
    }
  }
  showForm(base);
  const failed = rows.filter((r) => r.bad.length);
  const v = $("#verdict");
  v.hidden = false;
  v.className = `verdict ${failed.length ? "bad" : "ok"}`;
  v.textContent = failed.length
    ? `${failed.length} of ${rows.length} cases broke a rule:\n` + failed.map((r) => `- ${r.who}, ${r.how}, run ${r.runOnStartup ? "on" : "off"}, ask ${r.askOnStartup ? "on" : "off"}, ${r.answer}: ${r.bad.join("; ")}`).join("\n")
    : `All ${rows.length} cases clean.`;
  return rows;
}

$("#play").addEventListener("click", () => void play());
$("#playall").addEventListener("click", async (e) => {
  e.target.disabled = true;
  try { await playAll(); } finally { e.target.disabled = false; }
});
window.lab = { playOne, playAll, plan, scenarios };
resetPanels();
void play();

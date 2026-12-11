// Start-up smoke (DESIGN.md "Quality assurance"): starts the real Lens exe a few times and fails
// unless every start takes over the desktop cleanly (loading bar, then the Dock, Top Bar and
// desktop tab together, every page ready) within the time budget.
//
//   node tests/e2e/startup.mjs                     debug E2E build (src-tauri/target/debug)
//   LENS_EXE=src-tauri/target/release/lens-ui.exe node tests/e2e/startup.mjs   the build that ships
//
// It reads Lens's own log only (stderr for a debug build, %APPDATA%\LensUI\logs\lens.log for a
// release build), so it needs no DevTools port and runs on the exact exe the main channel
// publishes. One of the starts runs with every CPU core busy, like a PC compiling an update
// (Campton's PC, 2026-12-01: an update compile made the load guard give up on the Dock and Top
// Bar and bring the Windows taskbar back). That start may be slower, but must never give up.
//
// The first start of a fresh build is judged apart from the rest ("first start of this build").
// Windows can take a long time to hand a new exe its first instruction on a busy runner: on
// 2026-12-03 "start 1" took 33.6 s against the 20 s budget while Lens's own log said it was ready
// in 1.8 s and starts 2 and 3 took under 5 s. So the first start gets the budget for Lens's own
// part (first line of output to takeover) and a longer limit for the whole thing; the normal
// starts after it keep the full budget from the moment the exe starts. Every start, the first
// included, must be clean. Baseline on CI (2026-12-10, debug build): normal starts 3.0 to 11.8 s,
// busy start 19.8 s.
//
// Env: LENS_EXE, STARTUP_RUNS (default 3 normal starts), STARTUP_BUDGET_MS (default 20000: the
// Dock and Top Bar must report ready this long after the exe starts), STARTUP_BUSY_BUDGET_MS
// (default 60000), STARTUP_BUSY=0 to skip the busy start, STARTUP_COLD_BUDGET_MS (default 60000:
// the whole first start), STARTUP_COLD=0 to skip the first-start pass (then start 1 is the cold one),
// STARTUP_FRESH=1 to begin with a Lens that has never been set up (the release gate).
//
// A Lens that has never been set up opens its setup first and takes over the desktop only after
// Finish (docs/plans/clean-startup.md). With STARTUP_FRESH=1 the gate first checks exactly that
// (the setup-first line in Lens's own log, nothing going wrong), then marks setup as finished in
// config.json, as on a returning person's PC, and every start after it must take over the desktop
// as before. A debug E2E build never holds for setup (it has a DevTools port), so it skips this.
import { spawn, execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync, mkdirSync, appendFileSync, renameSync } from "node:fs";
import { cpus } from "node:os";
import { join, resolve } from "node:path";
import { killTestLens } from "./kill-lens.mjs";
import { Worker } from "node:worker_threads";
import { judgeStart } from "./startup-judge.mjs";

const root = resolve(import.meta.dirname, "../..");
const EXE = resolve(process.env.LENS_EXE || join(root, "src-tauri/target/debug/lens-ui.exe"));
const RUNS = Number(process.env.STARTUP_RUNS || 3);
const BUDGET = Number(process.env.STARTUP_BUDGET_MS || 20000);
const BUSY_BUDGET = Number(process.env.STARTUP_BUSY_BUDGET_MS || 60000);
const BUSY = process.env.STARTUP_BUSY !== "0";
const COLD = process.env.STARTUP_COLD !== "0";
const COLD_BUDGET = Number(process.env.STARTUP_COLD_BUDGET_MS || 60000);
const LOG = join(process.env.APPDATA || "", "LensUI", "logs", "lens.log");
const CONFIG = join(process.env.APPDATA || "", "LensUI", "config.json");
const FRESH = process.env.STARTUP_FRESH === "1";
const FRESH_LIMIT = 60000;
// app::first_setup: a Lens that has never been set up shows its setup before the desktop.
const SETUP_FIRST = /First run: the setup comes first; Lens takes over the desktop after Finish\./;
const OUT = join(root, "tests/e2e/out");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Lines that mean a start went wrong, even if the Dock came up in the end.
const BAD = [
  /did not load; keeping it hidden/,
  /stopped answering/,
  /The load guard gave up/,
  /Could not watch the (dock|topbar) page/,
  /panicked at/,
  /The start-up bar could not open/,
];
// The moment Lens takes over the desktop (app::loadguard reveal): every page ready, shown together.
const READY = /Lens takes over the desktop after ([\d.]+)s \((\d+) of (\d+) pages ready\)/;

function logSize() {
  try { return statSync(LOG).size; } catch { return 0; }
}
function logSince(offset) {
  try { return readFileSync(LOG).subarray(offset).toString("utf8"); } catch { return ""; }
}
function killLens() {
  killTestLens({ tree: false });
}

function busyCpu() {
  const code = "const end = Date.now() + 120000; while (Date.now() < end) { Math.sqrt(Math.random()); }";
  return cpus().map(() => new Worker(code, { eval: true }));
}

async function start(label, budget, cold = false) {
  killLens();
  await sleep(1500);
  const offset = logSize();
  const out = [];
  const t0 = Date.now();
  const proc = spawn(EXE, [], {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, LENS_SAFE_MODE_CHOICE: "normal" },
  });
  proc.stdout.on("data", (b) => out.push(String(b)));
  proc.stderr.on("data", (b) => out.push(String(b)));
  let readyMs = null;
  let firstLineMs = null;
  let reportedMs = null;
  let partial = null;
  const text = () => out.join("") + logSince(offset);
  // Wait past the budget too, so a slow start is reported with its real time.
  const whole = cold ? Math.max(budget, COLD_BUDGET) : budget;
  const limit = Math.max(whole * 2, whole + 30000);
  while (Date.now() - t0 < limit) {
    if (proc.exitCode !== null) break;
    const now = text();
    if (firstLineMs === null && now.trim()) firstLineMs = Date.now() - t0;
    const m = READY.exec(now);
    if (m) {
      readyMs = Date.now() - t0;
      reportedMs = Math.round(Number(m[1]) * 1000);
      partial = m[2] !== m[3] ? `${m[2]} of ${m[3]} pages ready` : null;
      break;
    }
    await sleep(100);
  }
  // Let the load guard finish its first look, so a page that dies right after start is caught.
  if (readyMs !== null) await sleep(5000);
  const all = text();
  const bad = all.split(/\r?\n/).filter((l) => BAD.some((re) => re.test(l)));
  const exited = proc.exitCode;
  killLens();
  const { ok, ownMs, problems: why } = judgeStart({ cold, readyMs, firstLineMs, reportedMs, partial, bad, exited, budget, coldBudget: COLD_BUDGET, limit });
  // Where the time went: Windows getting the exe going, then Lens itself.
  const split = readyMs === null ? "" : ` (first line of output after ${firstLineMs ?? readyMs} ms, Lens's own part ${ownMs} ms)`;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}: ${readyMs === null ? "never ready" : `${readyMs} ms`}${split}${why.length ? `\n    ${why.join("\n    ")}` : ""}`);
  if (!ok) console.log(`---- log tail (${label}) ----\n${all.split(/\r?\n/).slice(-60).join("\n")}\n----`);
  return { label, ok, cold, readyMs, firstLineMs, ownMs, budget, wholeBudget: cold ? COLD_BUDGET : budget, problems: why };
}

// A Lens that has never been set up: its setup comes first, and nothing goes wrong meanwhile.
async function freshOpensSetup() {
  killLens();
  await sleep(1500);
  const offset = logSize();
  const out = [];
  const t0 = Date.now();
  const proc = spawn(EXE, [], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, LENS_SAFE_MODE_CHOICE: "normal" } });
  proc.stdout.on("data", (b) => out.push(String(b)));
  proc.stderr.on("data", (b) => out.push(String(b)));
  const text = () => out.join("") + logSince(offset);
  let seenMs = null;
  while (Date.now() - t0 < FRESH_LIMIT && proc.exitCode === null) {
    if (SETUP_FIRST.test(text())) { seenMs = Date.now() - t0; break; }
    await sleep(100);
  }
  if (seenMs !== null) await sleep(5000);
  const all = text();
  const bad = all.split(/\r?\n/).filter((l) => BAD.some((re) => re.test(l)));
  const exited = proc.exitCode;
  killLens();
  const why = [];
  if (seenMs === null) why.push(`no "setup comes first" line within ${FRESH_LIMIT} ms`);
  if (exited !== null) why.push(`Lens exited (code ${exited})`);
  why.push(...bad);
  const ok = why.length === 0;
  console.log(`${ok ? "PASS" : "FAIL"} a fresh Lens opens its setup first${seenMs === null ? "" : `: after ${seenMs} ms`}${why.length ? `\n    ${why.join("\n    ")}` : ""}`);
  if (!ok) console.log(`---- log tail (fresh Lens) ----\n${all.split(/\r?\n/).slice(-60).join("\n")}\n----`);
  return { label: "a fresh Lens opens its setup first", ok, cold: false, readyMs: null, firstLineMs: null, ownMs: null, budget: FRESH_LIMIT, wholeBudget: FRESH_LIMIT, problems: why };
}

// Setup finished, as on a returning person's PC: every other setting stays as the fresh Lens
// wrote it (config::load_config saves its defaults on a first start).
function markSetUp() {
  const version = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
  let cfg;
  try { cfg = JSON.parse(readFileSync(CONFIG, "utf8")); } catch (e) {
    console.log(`FAIL marking setup as finished: no readable ${CONFIG} after the fresh start (${e.message})`);
    process.exit(1);
  }
  cfg.onboardingCompleted = true;
  cfg.setupSeenVersion = version;
  writeFileSync(CONFIG, JSON.stringify(cfg, null, 2));
}

if (!existsSync(EXE)) {
  console.error(`No Lens exe at ${EXE}. Build it first.`);
  process.exit(2);
}
console.log(`Start-up smoke: ${EXE}\n  ${COLD ? `the first start of this build (Lens's own part within ${BUDGET} ms, ${COLD_BUDGET} ms in all), then ` : ""}${RUNS} normal start(s) within ${BUDGET} ms${BUSY ? `, one with every core busy within ${BUSY_BUDGET} ms` : ""}`);

const results = [];
if (FRESH) {
  // The gate runs on a clean runner; anywhere else, a config already there is kept beside it.
  if (existsSync(CONFIG)) renameSync(CONFIG, `${CONFIG}.before-startup-smoke-${Date.now()}`);
  results.push(await freshOpensSetup());
  markSetUp();
}
if (COLD) results.push(await start("first start of this build", BUDGET, true));
for (let i = 1; i <= RUNS; i++) results.push(await start(`start ${i}`, BUDGET));
if (BUSY) {
  const workers = busyCpu();
  try {
    results.push(await start("start with every core busy", BUSY_BUDGET));
  } finally {
    await Promise.all(workers.map((w) => w.terminate()));
  }
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "startup.json"), JSON.stringify({ exe: EXE, results }, null, 2));
const times = results.filter((r) => r.readyMs !== null).map((r) => `${r.label}: ${(r.readyMs / 1000).toFixed(1)} s`);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `### Start-up smoke\n\n| Start | Ready | Lens's own part | Budget | Result |\n|---|---|---|---|---|\n${results
      .map((r) => `| ${r.label} | ${r.readyMs === null ? "never" : `${(r.readyMs / 1000).toFixed(1)} s`} | ${r.ownMs === null ? "" : `${(r.ownMs / 1000).toFixed(1)} s`} | ${r.cold ? `${(r.budget / 1000).toFixed(0)} s for Lens's own part, ${(r.wholeBudget / 1000).toFixed(0)} s in all` : `${(r.budget / 1000).toFixed(0)} s`} | ${r.ok ? "pass" : `FAIL: ${r.problems.join("; ")}`} |`)
      .join("\n")}\n`,
  );
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${failed.length ? `${failed.length} of ${results.length} starts failed.` : "Every start was clean."} ${times.join(", ")}`);
process.exit(failed.length ? 1 : 0);

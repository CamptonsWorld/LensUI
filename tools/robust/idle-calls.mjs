// Idle-call budget: opens every Lens window (every surface in src/main.tsx) in the robustness
// harness, leaves it alone, and counts the calls it makes to Lens (the mocked invoke). A window
// that nobody touches should only poll on a timer, a few times a second at most.
//
// Why: a React effect that sets state its own dependencies read re-runs itself forever. In the real
// app that is a hot IPC loop: the window burns a CPU core and every other window's calls queue
// behind it. Lens Arcade did this (tens of thousands of `mobile_players` calls a second, and a
// frozen window on a game press); no other check noticed, because nothing crashes.
//
//   node tools/robust/build.mjs && node tools/robust/idle-calls.mjs [--surface arcade,dock] [--limit 20]
//
// Fails if any window makes more than --limit calls a second (default 20) while idle, or stops
// answering (its main thread is stuck).
import { serve, launch, openSurface } from "./lib.mjs";
import { allSurfaces } from "../qa/crawl.mjs";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const only = arg("surface", "").split(",").filter(Boolean);
const limit = Number(arg("limit", "20"));
const WATCH_MS = 3000;

const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(undefined), ms))]);

const server = await serve();
const browser = await launch();
const failures = [];
for (const surface of only.length ? only : allSurfaces()) {
  let page;
  try {
    page = await within(openSurface(browser, server.base, { surface, settle: 2500 }), 20_000);
    if (!page) {
      failures.push(`${surface}: did not open within 20 s`);
      continue;
    }
    const before = await within(page.evaluate(() => window.__lensCalls.length), 5000);
    await page.waitForTimeout(WATCH_MS);
    const calls = await within(page.evaluate(() => window.__lensCalls.slice()), 5000);
    if (before === undefined || calls === undefined) {
      failures.push(`${surface}: stopped answering while idle (main thread stuck)`);
      continue;
    }
    const idle = calls.slice(before);
    const perSec = idle.length / (WATCH_MS / 1000);
    const top = Object.entries(idle.reduce((m, c) => ((m[c] = (m[c] || 0) + 1), m), {}))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([c, n]) => `${c} ×${n}`)
      .join(", ");
    const bad = perSec > limit;
    if (bad) failures.push(`${surface}: ${perSec.toFixed(0)} calls/s while idle (${top})`);
    console.log(`${bad ? "FAIL" : "ok  "} ${surface.padEnd(16)} ${perSec.toFixed(1).padStart(8)} calls/s${top ? `  ${top}` : ""}`);
  } catch (e) {
    failures.push(`${surface}: ${String(e).slice(0, 200)}`);
  } finally {
    if (page) await within(page.context().close(), 3000);
  }
}
await within(browser.close(), 5000);
server.close();
if (failures.length) {
  console.log(`\n[idle-calls] ${failures.length} window(s) over budget:\n` + failures.map((f) => `  - ${f}`).join("\n"));
  process.exit(1);
}
console.log(`\n[idle-calls] every window stays under ${limit} calls/s while idle`);
process.exit(0);

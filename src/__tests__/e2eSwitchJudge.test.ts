// The cold-start rules of tests/e2e/switch.mjs (tests/e2e/switch-judge.mjs). "After the switch"
// used to count from the log line "Lens takes over the desktop"; Lens places the Dock after that
// line (up to 3 s on a busy main thread) and only then fades the loading bar, so a busy start
// failed with the loading bar "still on screen". It now counts from the Dock on screen.
import { describe, expect, test } from "bun:test";
// @ts-ignore plain JS test rig
import { DOCK_AFTER_TAKEOVER_MS, SETTLE_MS, judgeColdStart } from "../../tests/e2e/switch-judge.mjs";

const ALLOWED = new Set(["Lens Dock", "Lens Top Bar", "Lens Desktop Folder", "Lens setup"]);
const REVEAL = 10_000;
const win = (title: string) => `42|0,0,10,10|${title}`;
/** One sample every 100 ms from 5 s before the log line to 8 s after; `at(ms after the line)` names the windows. */
function run(at: (ms: number) => string[]) {
  const samples = [];
  for (let ms = -5000; ms <= 8000; ms += 100) samples.push({ t: REVEAL + ms, lens: at(ms).map(win) });
  return judgeColdStart(samples, REVEAL, ALLOWED);
}
const surfaces = ["Lens Dock", "Lens Top Bar", "Lens Desktop Folder"];

describe("switch.mjs: judging a cold start", () => {
  test("a quick start: loading bar, then the three surfaces", () => {
    const r = run((ms) => (ms < 0 ? ["Lens"] : ms < 400 ? ["Lens", ...surfaces] : surfaces));
    expect(r.problems).toEqual([]);
    expect(r.extra).toEqual([]);
    expect(r.after.length).toBeGreaterThan(20);
  });

  test("a busy start: the Dock comes 2.4 s after the log line and the bar fades after it", () => {
    // The old rule looked from 1.5 s after the log line and found "Lens" there.
    const r = run((ms) => (ms < 2400 ? ["Lens"] : ms < 2900 ? ["Lens", ...surfaces] : surfaces));
    expect(r.problems).toEqual([]);
    expect(r.extra).toEqual([]);
    expect(r.dockAfterMs).toBe(2400);
  });

  test("a loading bar that stays after the Dock is up still fails", () => {
    const r = run((ms) => (ms < 500 ? ["Lens"] : ms < 500 + SETTLE_MS + 400 ? ["Lens", ...surfaces] : surfaces));
    expect(r.extra).toEqual(["Lens"]);
  });

  test("any other window after the switch fails, and empty-titled helper windows don't count", () => {
    expect(run((ms) => (ms < 0 ? ["Lens"] : [...surfaces, "Lens Settings", ""])).extra).toEqual(["Lens Settings"]);
  });

  test("a Dock that comes too late, or never, fails", () => {
    const late = run((ms) => (ms < DOCK_AFTER_TAKEOVER_MS + 500 ? ["Lens"] : surfaces));
    expect(late.problems).toEqual([`the Dock came on screen ${DOCK_AFTER_TAKEOVER_MS + 500} ms after Lens said it took over (limit ${DOCK_AFTER_TAKEOVER_MS} ms)`]);
    const never = run(() => ["Lens"]);
    expect(never.problems).toEqual(["the Dock never came on screen after Lens said it took over"]);
    expect(never.after).toEqual([]);
  });

  test("anything but the loading bar before the switch fails", () => {
    const r = run((ms) => (ms < -1000 ? ["Lens", "Lens Dock"] : ms < 0 ? ["Lens"] : surfaces));
    expect(r.problems).toEqual(["shown before Lens took over: Lens Dock"]);
  });

  test("a sampler that stopped before the switch settled is a failure, not a pass", () => {
    const samples = [{ t: REVEAL - 1000, lens: [win("Lens")] }, { t: REVEAL + 100, lens: surfaces.map(win) }];
    expect(judgeColdStart(samples, REVEAL, ALLOWED).problems).toEqual(["no samples of the screen after the switch, so nothing after it was checked"]);
  });
});

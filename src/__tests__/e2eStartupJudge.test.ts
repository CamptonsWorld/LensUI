// The start-up smoke's rules (tests/e2e/startup-judge.mjs). The first start of a fresh build used
// to fail the 20 s budget on a busy runner (33.6 s, while Lens's own log said 1.8 s). It is now
// judged on Lens's own part, with a longer limit for the whole start; nothing else got easier.
import { describe, expect, test } from "bun:test";
// @ts-ignore plain JS test rig
import { judgeStart, lensOwnMs } from "../../tests/e2e/startup-judge.mjs";

const BUDGET = 20000;
const base = { budget: BUDGET, coldBudget: 60000, limit: 90000 };

describe("start-up smoke: judging one start", () => {
  test("the 2026-12-03 case: a new exe that Windows was slow to start passes as the first start", () => {
    const r = judgeStart({ ...base, cold: true, readyMs: 33600, firstLineMs: 31000, reportedMs: 1800 });
    expect(r.ok).toBe(true);
    expect(r.ownMs).toBe(2600);
  });

  test("the same numbers on a normal start still fail: the budget there counts from the exe starting", () => {
    const r = judgeStart({ ...base, readyMs: 33600, firstLineMs: 31000, reportedMs: 1800 });
    expect(r.ok).toBe(false);
    expect(r.problems).toEqual(["ready after 33600 ms, over the 20000 ms budget"]);
  });

  test("a first start where Lens itself is slow fails, by either clock", () => {
    const slowSinceFirstLine = judgeStart({ ...base, cold: true, readyMs: 26000, firstLineMs: 1000, reportedMs: 3000 });
    expect(slowSinceFirstLine.ok).toBe(false);
    expect(slowSinceFirstLine.problems[0]).toBe("Lens itself took 25000 ms to start, over the 20000 ms budget");
    const slowByItsOwnLog = judgeStart({ ...base, cold: true, readyMs: 26000, firstLineMs: 25900, reportedMs: 21000 });
    expect(slowByItsOwnLog.ok).toBe(false);
  });

  test("a first start has a limit for the whole thing too", () => {
    const r = judgeStart({ ...base, cold: true, readyMs: 61000, firstLineMs: 59000, reportedMs: 1800 });
    expect(r.ok).toBe(false);
    expect(r.problems[0]).toContain("over the 60000 ms limit for the first start of a build");
  });

  test("no output before the takeover line: Lens's own log line is the measure", () => {
    expect(lensOwnMs({ readyMs: 5000, firstLineMs: null, reportedMs: 1800 })).toBe(1800);
    expect(lensOwnMs({ readyMs: 5000, firstLineMs: 5000, reportedMs: null })).toBe(0);
    expect(lensOwnMs({ readyMs: null, firstLineMs: null, reportedMs: null })).toBeNull();
  });

  for (const cold of [false, true]) {
    describe(cold ? "the first start" : "a normal start", () => {
      const fast = { ...base, cold, readyMs: 4000, firstLineMs: 500, reportedMs: 1800 };
      test("fast and clean passes", () => {
        expect(judgeStart(fast)).toEqual({ ok: true, ownMs: 3500, problems: [] });
      });
      test("a bad log line fails it however fast it was", () => {
        const r = judgeStart({ ...fast, bad: ["  [Lens UI] The load guard gave up on dock  "] });
        expect(r.ok).toBe(false);
        expect(r.problems).toEqual(["log: [Lens UI] The load guard gave up on dock"]);
      });
      test("taking over with a page missing fails", () => {
        expect(judgeStart({ ...fast, partial: "2 of 3 pages ready" }).problems).toEqual(["Lens took over the desktop with only 2 of 3 pages ready"]);
      });
      test("an early exit fails", () => {
        expect(judgeStart({ ...fast, exited: 1 }).problems).toEqual(["Lens exited early (code 1)"]);
      });
      test("never ready fails", () => {
        const r = judgeStart({ ...base, cold, readyMs: null });
        expect(r.ok).toBe(false);
        expect(r.problems).toEqual(["Lens never took over the desktop within 90000 ms"]);
      });
    });
  }

  test("the smoke runs the first start apart and keeps the normal budget for the rest", async () => {
    const src = await Bun.file(new URL("../../tests/e2e/startup.mjs", import.meta.url)).text();
    expect(src).toContain('if (COLD) results.push(await start("first start of this build", BUDGET, true));');
    expect(src).toContain("for (let i = 1; i <= RUNS; i++) results.push(await start(`start ${i}`, BUDGET));");
    expect(src).toContain('process.env.STARTUP_BUDGET_MS || 20000');
  });
});

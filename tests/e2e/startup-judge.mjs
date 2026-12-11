// The pass/fail rules of the start-up smoke (tests/e2e/startup.mjs), kept free of processes and
// files so src/__tests__/e2eStartupJudge.test.ts can check them on any machine.

/**
 * How long Lens itself took to start, in ms: from its first line of output to the takeover, or
 * the time its own log line reports ("takes over the desktop after 1.8s"), whichever is longer.
 * The time before the first line belongs to Windows (reading and scanning a new exe).
 */
export function lensOwnMs({ readyMs, firstLineMs, reportedMs }) {
  if (readyMs === null) return null;
  const sinceFirstLine = firstLineMs === null ? 0 : Math.max(0, readyMs - firstLineMs);
  return Math.max(sinceFirstLine, reportedMs ?? 0);
}

/**
 * Judges one start.
 *
 * A normal start: ready within `budget` ms of the exe starting.
 * The first start of a fresh build (`cold: true`): Windows may take a long time to hand the exe
 * its first instruction (33.6 s on a busy runner, 2026-12-03, while Lens's own log said 1.8 s).
 * That wait is not Lens's, so the cold start has `budget` for Lens's own part and `coldBudget`
 * for the whole thing. Everything else is the same for both: no early exit, every page ready,
 * no bad line in the log.
 *
 * @returns {{ ok: boolean, ownMs: number | null, problems: string[] }}
 */
export function judgeStart({ cold = false, readyMs, firstLineMs = null, reportedMs = null, partial = null, bad = [], exited = null, budget, coldBudget = budget, limit }) {
  const problems = [];
  const ownMs = lensOwnMs({ readyMs, firstLineMs, reportedMs });
  if (exited !== null) problems.push(`Lens exited early (code ${exited})`);
  if (readyMs === null) problems.push(`Lens never took over the desktop within ${limit} ms`);
  else if (!cold && readyMs > budget) problems.push(`ready after ${readyMs} ms, over the ${budget} ms budget`);
  else if (cold) {
    if (ownMs > budget) problems.push(`Lens itself took ${ownMs} ms to start, over the ${budget} ms budget`);
    if (readyMs > coldBudget) problems.push(`ready after ${readyMs} ms, over the ${coldBudget} ms limit for the first start of a build`);
  }
  if (partial) problems.push(`Lens took over the desktop with only ${partial}`);
  for (const l of bad) problems.push(`log: ${l.trim()}`);
  return { ok: problems.length === 0, ownMs, problems };
}

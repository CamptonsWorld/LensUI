// The cold-start rules of tests/e2e/switch.mjs, kept free of processes and files so
// src/__tests__/e2eSwitchJudge.test.ts can check them on any machine.
//
// A sample is { t, lens: ["pid|L,T,R,B|title", ...] } (tests/e2e/winprobe.ps1 sample).

/** Lens's own limit for putting the Dock on screen once it says it takes over (loadguard.rs WINDOW_CALL_LIMIT), and a second to spare. */
export const DOCK_AFTER_TAKEOVER_MS = 4000;
/** After the Dock is on screen, the loading bar's fade (boot.rs FADE, 420 ms) must be long over. */
export const SETTLE_MS = 1500;

const titleOf = (entry) => entry.split("|").slice(2).join("|");
const titles = (sample) => sample.lens.map(titleOf).filter((t) => t.trim() !== "");

/**
 * Splits a cold start's samples into before and after the switch.
 *
 * The switch is the first sample with the Dock on screen, not the moment the log line "Lens
 * takes over the desktop" is read: Lens writes that line, then places the Dock (up to 3 s when
 * its main thread is busy), then fades the loading bar. Counting from the log line, a busy start
 * failed with "Lens" (the loading bar) still on screen 1.5 s later, though the Dock had only just
 * appeared. The loading bar still has to go: it may not be on screen `SETTLE_MS` after the Dock.
 *
 * @param {{ t: number, lens: string[] }[]} samples
 * @param {number} revealAt when the log line was read
 * @param {Set<string>} allowedAfter window titles that may be on screen after the switch
 */
export function judgeColdStart(samples, revealAt, allowedAfter) {
  const problems = [];
  const before = samples.filter((x) => x.t < revealAt - 300);
  const early = [...new Set(before.flatMap(titles).filter((t) => t !== "Lens"))];
  if (early.length) problems.push(`shown before Lens took over: ${early.join(", ")}`);

  const dock = samples.find((x) => x.t >= revealAt - 300 && titles(x).includes("Lens Dock"));
  const dockAfterMs = dock ? Math.max(0, dock.t - revealAt) : null;
  if (!dock) problems.push("the Dock never came on screen after Lens said it took over");
  else if (dockAfterMs > DOCK_AFTER_TAKEOVER_MS) problems.push(`the Dock came on screen ${dockAfterMs} ms after Lens said it took over (limit ${DOCK_AFTER_TAKEOVER_MS} ms)`);

  const after = dock ? samples.filter((x) => x.t > dock.t + SETTLE_MS) : [];
  if (dock && !after.length) problems.push("no samples of the screen after the switch, so nothing after it was checked");
  const unexpected = (t) => !allowedAfter.has(t);
  const extra = [...new Set(after.flatMap(titles).filter(unexpected))];
  return { problems, early, dockAfterMs, after, extra, unexpected };
}

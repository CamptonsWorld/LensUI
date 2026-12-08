// The minimise / restore pulse (src/dock/hooks/useMinimizePulse.ts). Its end used to be one timer
// per change of the window list, cancelled by the next change. Minimising a window also moves
// focus, so the list changes again inside the pulse: the class stayed on for good and that
// window's icon never pulsed again.
import { describe, expect, test } from "bun:test";
import { PULSE_MS, createPulses, minimizeChanges } from "../dock/hooks/useMinimizePulse";

/** A clock the test moves by hand. */
function fakeTimers() {
  let now = 0;
  let seq = 0;
  const due = new Map<number, { at: number; fn: () => void }>();
  return {
    set: (fn: () => void, ms: number) => {
      due.set(++seq, { at: now + ms, fn });
      return seq;
    },
    clear: (id: number) => void due.delete(id),
    advance(ms: number) {
      now += ms;
      for (const [id, t] of [...due]) {
        if (t.at <= now) {
          due.delete(id);
          t.fn();
        }
      }
    },
    pending: () => due.size,
  };
}

function pulsesUnderTest() {
  const timers = fakeTimers();
  let active = new Set<number>();
  const pulses = createPulses((update) => (active = update(active)), PULSE_MS, timers);
  return { timers, pulses, active: () => [...active].sort() };
}

describe("minimise / restore pulse", () => {
  test("only a window whose minimised state changed pulses", () => {
    const seen = new Map([[1, false], [2, true]]);
    const { next, changed } = minimizeChanges(seen, [
      { hwnd: 1, isMinimized: true },
      { hwnd: 2, isMinimized: true },
      { hwnd: 3, isMinimized: true }, // new window: nothing to compare with
    ]);
    expect(changed).toEqual([1]);
    expect([...next]).toEqual([[1, true], [2, true], [3, true]]);
  });

  test("a pulse ends by itself", () => {
    const t = pulsesUnderTest();
    t.pulses.start([7]);
    expect(t.active()).toEqual([7]);
    t.timers.advance(PULSE_MS);
    expect(t.active()).toEqual([]);
  });

  test("another window changing during a pulse does not leave the first one pulsing", () => {
    const t = pulsesUnderTest();
    t.pulses.start([7]);
    t.timers.advance(100);
    t.pulses.start([9]); // the list changed again inside the first pulse
    t.timers.advance(PULSE_MS - 100);
    expect(t.active()).toEqual([9]);
    t.timers.advance(100);
    expect(t.active()).toEqual([]);
    expect(t.timers.pending()).toBe(0);
  });

  test("the same window changing twice pulses for one full length from the second change", () => {
    const t = pulsesUnderTest();
    t.pulses.start([7]);
    t.timers.advance(300);
    t.pulses.start([7]);
    t.timers.advance(PULSE_MS - 1);
    expect(t.active()).toEqual([7]);
    t.timers.advance(1);
    expect(t.active()).toEqual([]);
  });

  test("stopping drops every pending end", () => {
    const t = pulsesUnderTest();
    t.pulses.start([1, 2, 3]);
    t.pulses.stop();
    expect(t.timers.pending()).toBe(0);
  });

  test("the hook keeps no end that the next list change cancels", () => {
    const src = require("node:fs").readFileSync(require("node:path").join(import.meta.dir, "../dock/hooks/useMinimizePulse.ts"), "utf8") as string;
    const hook = src.slice(src.indexOf("export function useMinimizePulse"));
    expect(hook).toContain("pulses.start(changed)");
    expect(hook).not.toContain("setTimeout");
  });
});

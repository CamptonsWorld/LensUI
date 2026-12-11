// Minimise / restore pulse (dock.minimizeFeedback): when a window's minimised state changes, its
// Dock icon pulses once. Transform only; off with reduced motion.
import { useEffect, useRef, useState } from "react";
import type { RunningWindow } from "../../types/lens";
import { prefersReducedMotion } from "../model";

/** How long an icon wears the pulse class (the CSS animation runs 440 ms). */
export const PULSE_MS = 460;

/** Pure: the windows whose minimised state changed since `prev`, and the state to remember. */
export function minimizeChanges(
  prev: ReadonlyMap<number, boolean>,
  windows: readonly Pick<RunningWindow, "hwnd" | "isMinimized">[],
): { next: Map<number, boolean>; changed: number[] } {
  const next = new Map<number, boolean>();
  const changed: number[] = [];
  for (const w of windows) {
    next.set(w.hwnd, w.isMinimized);
    const before = prev.get(w.hwnd);
    if (before !== undefined && before !== w.isMinimized) changed.push(w.hwnd);
  }
  return { next, changed };
}

export interface Pulses {
  /** These windows pulse now; each one stops after `ms`, whatever happens meanwhile. */
  start(hwnds: readonly number[]): void;
  /** Drops every pending end (the page is going away). */
  stop(): void;
}

/**
 * The pulsing set, with one end per window. The end used to be one timer per list change, cancelled
 * by the next change: minimising a window also moves focus, so a second change arrives well inside
 * the pulse, the class was never taken off again and that window's icon never pulsed a second time.
 */
export function createPulses(
  onChange: (update: (cur: Set<number>) => Set<number>) => void,
  ms = PULSE_MS,
  timer: { set: (fn: () => void, ms: number) => number; clear: (id: number) => void } = {
    set: (fn, t) => window.setTimeout(fn, t),
    clear: (id) => window.clearTimeout(id),
  },
): Pulses {
  const ends = new Map<number, number>();
  return {
    start(hwnds) {
      if (hwnds.length === 0) return;
      onChange((cur) => new Set([...cur, ...hwnds]));
      for (const h of hwnds) {
        const running = ends.get(h);
        if (running !== undefined) timer.clear(running);
        ends.set(
          h,
          timer.set(() => {
            ends.delete(h);
            onChange((cur) => {
              if (!cur.has(h)) return cur;
              const n = new Set(cur);
              n.delete(h);
              return n;
            });
          }, ms),
        );
      }
    },
    stop() {
      ends.forEach((id) => timer.clear(id));
      ends.clear();
    },
  };
}

export function useMinimizePulse(runningWindows: RunningWindow[], on: boolean): Set<number> {
  const [pulseHwnds, setPulseHwnds] = useState<Set<number>>(() => new Set());
  const minimizedRef = useRef<Map<number, boolean>>(new Map());
  const [pulses] = useState(() => createPulses(setPulseHwnds));
  useEffect(() => () => pulses.stop(), [pulses]);
  useEffect(() => {
    const { next, changed } = minimizeChanges(minimizedRef.current, runningWindows);
    minimizedRef.current = next;
    if (!on || changed.length === 0 || prefersReducedMotion()) return;
    pulses.start(changed);
  }, [runningWindows, on, pulses]);
  return pulseHwnds;
}

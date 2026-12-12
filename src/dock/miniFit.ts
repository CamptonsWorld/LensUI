// The music player never sits on top of the apps or runs off the screen (ORION 2026-12-12: the pill
// covered the app icons on a narrow Taskbar). The Dock measures itself and steps the player down
// until everything fits: its usual place, then the empty side of a centred bar, then a short pill
// (cover, play, next), then one small key. Once on the empty side it stays there while it is short. It steps back up when the screen or the Dock changes.
import { useLayoutEffect, useRef, useState } from "react";

/** 0 as set · 1 moved to the bar's empty side · 2 short pill · 3 one key. */
export type MiniFit = 0 | 1 | 2 | 3;

export interface FitBox { start: number; end: number }

/** True when any part runs past the screen on the Dock's long axis, or two parts overlap. */
export function isTight(parts: FitBox[], screen: number, slack = 1): boolean {
  const boxes = parts.filter((p) => p.end - p.start > 2);
  for (const p of boxes) if (p.start < -slack || p.end > screen + slack) return true;
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (boxes[i].start < boxes[j].end - slack && boxes[j].start < boxes[i].end - slack) return true;
    }
  }
  return false;
}

/** The next step down. `canSwap` is a centred, horizontal bar with the player at the tray's end;
 *  a side Dock's column is already short, so it goes straight to the one key. */
export function nextFit(fit: MiniFit, canSwap: boolean, vertical: boolean): MiniFit {
  if (fit === 0 && canSwap) return 1;
  if (fit < 2 && !vertical) return 2;
  return 3;
}

const MINI = ".lm-mini-dock, .lm-mini-col, .lm-mini-folded-dock";

export interface MiniFitArgs { on: boolean; vertical: boolean; canSwap: boolean; sig: string }

/** Measure the Dock after each layout and return how far the player has to step down. Called at
 *  the top of the Dock (before it has its settings); the Dock fills `args.current` each render. */
export function useMiniFit(pillRef: React.RefObject<HTMLElement | null>): { fit: MiniFit; args: React.MutableRefObject<MiniFitArgs> } {
  const [fit, setFit] = useState<MiniFit>(0);
  const [, setView] = useState("");
  const args = useRef<MiniFitArgs>({ on: false, vertical: false, canSwap: false, sig: "" });
  const seen = useRef("");
  const fitRef = useRef<MiniFit>(0);
  fitRef.current = fit;
  const check = useRef(() => {});
  check.current = () => {
    const pill = pillRef.current;
    const { on, vertical, canSwap, sig } = args.current;
    if (!on || !pill) {
      if (pill?.dataset.splitShift) { delete pill.dataset.splitShift; pill.style.translate = ""; }
      if (fitRef.current !== 0) setFit(0);
      return;
    }
    // Something about the Dock or the screen changed: try the full player again first.
    const key = `${sig}|${window.innerWidth}x${window.innerHeight}`;
    if (seen.current !== key) { seen.current = key; if (fitRef.current !== 0) { setFit(0); return; } }
    const mini = pill.querySelector<HTMLElement>(MINI);
    if (!mini) return;
    const box = (el: Element | null): FitBox | null => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return vertical ? { start: r.top, end: r.bottom } : { start: r.left, end: r.right };
    };
    const sysBox = [...pill.querySelectorAll(".dock-sys")].reduce<FitBox | null>((acc, el) => {
      const b = box(el);
      if (!b || b.end - b.start <= 2) return acc;
      return acc ? { start: Math.min(acc.start, b.start), end: Math.max(acc.end, b.end) } : b;
    }, null);
    // Split draws the tray and clock as a second pill at the far end. On a narrow screen the centred
    // Dock would run under it, so the Dock first slides toward the start by the overlap (as far as the
    // screen edge allows); only what is still covered makes the player step down.
    const stage = pill.closest(".dock-stage");
    const splitEl = stage?.querySelector(".dock-split-pill") ?? null;
    if (splitEl) watched.current?.ro?.observe(splitEl); // observing twice is a no-op
    const splitBox = box(splitEl);
    const was = parseFloat(pill.dataset.splitShift ?? "0") || 0;
    let shift = 0;
    const pillBox = box(pill);
    if (splitBox && pillBox && splitBox.end - splitBox.start > 2) {
      const start = pillBox.start + was, end = pillBox.end + was; // where the Dock sits unshifted
      shift = Math.round(Math.max(0, Math.min(end + 8 - splitBox.start, start - 8)));
    }
    if (shift !== was) {
      pill.dataset.splitShift = String(shift);
      pill.style.translate = shift ? (vertical ? `0 ${-shift}px` : `${-shift}px 0`) : "";
    }
    const moved = (b: FitBox | null) => (b ? { start: b.start + was - shift, end: b.end + was - shift } : null);
    const parts = [moved(box(pill.querySelector(".dock-icons-row"))), moved(box(mini)), moved(sysBox), splitBox].filter((b): b is FitBox => !!b);
    const screen = vertical ? window.innerHeight : window.innerWidth;
    if (fitRef.current < 3 && isTight(parts, screen)) setFit(nextFit(fitRef.current, canSwap, vertical));
  };
  // Watch the Dock itself: the player loads after the Dock, a song title changes its width, and a
  // new Dock type redraws the bar. The watchers follow the bar element whenever it is replaced.
  const watched = useRef<{ el: HTMLElement; stop: () => void; ro: ResizeObserver | null } | null>(null);
  useLayoutEffect(() => {
    const pill = pillRef.current;
    if (watched.current?.el !== pill) {
      watched.current?.stop();
      watched.current = null;
      if (pill) {
        const run = () => check.current();
        const ro = typeof ResizeObserver === "function" ? new ResizeObserver(run) : null;
        ro?.observe(pill);
        const mo = typeof MutationObserver === "function" ? new MutationObserver(run) : null;
        // The whole Dock stage, so the Split style's second pill (a sibling of the bar) counts too.
        const stage = pill.parentElement ?? pill;
        mo?.observe(stage, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
        for (const el of stage.children) if (el !== pill) ro?.observe(el);
        watched.current = { el: pill, stop: () => { ro?.disconnect(); mo?.disconnect(); }, ro };
      }
    }
    check.current();
  });
  useLayoutEffect(() => {
    const onResize = () => setView(`${window.innerWidth}x${window.innerHeight}`);
    window.addEventListener("resize", onResize);
    return () => { window.removeEventListener("resize", onResize); watched.current?.stop(); watched.current = null; };
  }, []);
  return { fit, args };
}

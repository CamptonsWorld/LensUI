// Drag the edge of a pane to size it, anywhere in Lens. A thin grip on the pane's edge: drag it, use
// the arrow keys while it has focus (Shift for bigger steps), or double-click to go back to the usual
// width. `usePaneWidth` keeps a width per pane on this PC (browser storage; a missing or blocked store
// just means the usual width). Tested in src/__tests__/paneGrip.test.ts.
import React, { useCallback, useRef, useState } from "react";
import "./paneGrip.css";

export interface PaneRange {
  min: number;
  max: number;
}

export const clampWidth = (v: number, r: PaneRange) => Math.round(Math.min(r.max, Math.max(r.min, v)));

/** The width a drag ends at: where it started plus how far the pointer went (minus when the pane is on the right). */
export function dragWidth(start: number, dx: number, edge: "right" | "left", r: PaneRange): number {
  return clampWidth(start + (edge === "right" ? dx : -dx), r);
}

/** Arrow keys on the grip: 8 px a step, 32 with Shift; Home and End jump to the ends. */
export function keyWidth(cur: number, key: string, shift: boolean, edge: "right" | "left", r: PaneRange): number | null {
  const step = shift ? 32 : 8;
  const grow = edge === "right" ? "ArrowRight" : "ArrowLeft";
  const shrink = edge === "right" ? "ArrowLeft" : "ArrowRight";
  if (key === grow) return clampWidth(cur + step, r);
  if (key === shrink) return clampWidth(cur - step, r);
  if (key === "Home") return r.min;
  if (key === "End") return r.max;
  return null;
}

interface GripProps {
  /** The pane's width now. */
  width: number;
  range: PaneRange;
  /** Which edge of the pane the grip sits on: "right" for a pane on the left. */
  edge?: "right" | "left";
  /** Every move while dragging (draw it live). */
  onLive(width: number): void;
  /** When the drag or key press ends (save it). */
  onDone(width: number): void;
  /** Double-click: the usual width. */
  onReset?(): void;
  label: string;
  className?: string;
}

export function PaneGrip({ width, range, edge = "right", onLive, onDone, onReset, label, className }: GripProps) {
  const drag = useRef<{ x: number; w: number; last: number } | null>(null);
  // One redraw per frame while dragging: a pane beside a native page re-lays that page on each one.
  const frame = useRef(0);
  const [active, setActive] = useState(false);
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-description="Drag, or use the arrow keys. Double-click for the usual width."
      aria-valuenow={width}
      aria-valuemin={range.min}
      aria-valuemax={range.max}
      tabIndex={0}
      className={`lens-pane-grip is-${edge}${active ? " is-active" : ""}${className ? ` ${className}` : ""}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        drag.current = { x: e.clientX, w: width, last: width };
        setActive(true);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const w = dragWidth(d.w, e.clientX - d.x, edge, range);
        if (w === d.last) return;
        d.last = w;
        if (frame.current) return;
        frame.current = requestAnimationFrame(() => {
          frame.current = 0;
          if (drag.current) onLive(drag.current.last);
        });
      }}
      onPointerUp={() => {
        const d = drag.current;
        drag.current = null;
        setActive(false);
        if (d && d.last !== d.w) onDone(d.last);
      }}
      onPointerCancel={() => {
        const d = drag.current;
        drag.current = null;
        setActive(false);
        if (d) onLive(d.w);
      }}
      onLostPointerCapture={() => {
        // The window lost the pointer mid-drag (Alt+Tab, a native page took it): keep where it got to.
        const d = drag.current;
        if (!d) return;
        drag.current = null;
        setActive(false);
        if (d.last !== d.w) onDone(d.last);
      }}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        const w = keyWidth(width, e.key, e.shiftKey, edge, range);
        if (w === null) return;
        e.preventDefault();
        onLive(w);
        onDone(w);
      }}
    />
  );
}

function readWidth(key: string, r: PaneRange): number | null {
  try {
    const v = Number(window.localStorage.getItem(`lens.pane.${key}`));
    return Number.isFinite(v) && v > 0 ? clampWidth(v, r) : null;
  } catch {
    return null;
  }
}

/**
 * A pane width kept on this PC: [width, grip props]. Spread the props on a PaneGrip. Until the pane
 * is dragged the width follows `d`, so a pane whose usual width changes with the view stays right.
 */
export function usePaneWidth(key: string, d: number, range: PaneRange) {
  const [stored, setStored] = useState<number | null>(() => readWidth(key, range));
  const [live, setLive] = useState<number | null>(null);
  const width = live ?? stored ?? d;
  const save = useCallback(
    (w: number) => {
      setLive(null);
      setStored(w);
      try {
        window.localStorage.setItem(`lens.pane.${key}`, String(w));
      } catch {
        // Storage off: the width lasts until the window closes.
      }
    },
    [key],
  );
  const reset = useCallback(() => {
    setLive(null);
    setStored(null);
    try {
      window.localStorage.removeItem(`lens.pane.${key}`);
    } catch {
      // Nothing saved to forget.
    }
  }, [key]);
  return [width, { width, range, onLive: setLive, onDone: save, onReset: reset }] as const;
}

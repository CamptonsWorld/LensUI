// Lens Buddy studio: the look pad. A small square you drag (or steer with the arrow keys) to turn
// the Buddy's head and eyes by hand. Letting go hands its attention back.
import React, { useEffect, useRef, useState } from "react";
import { padWords } from "./model";

const STEP = 0.25;
const clamp1 = (v: number): number => Math.min(1, Math.max(-1, v));

export const LookPad: React.FC<{
  /** Called with where to look (−1…1 on both axes, +y up), or null when the hand lifts. */
  onLook: (point: { x: number; y: number } | null) => void;
}> = ({ onLook }) => {
  const pad = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const held = useRef(false);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  // The knob moves by transform alone; its place is two unitless variables on the pad.
  useEffect(() => {
    const el = knob.current;
    if (!el) return;
    el.style.setProperty("--pad-x", String(at?.x ?? 0));
    el.style.setProperty("--pad-y", String(at ? -at.y : 0));
  }, [at]);

  const point = (e: React.PointerEvent): { x: number; y: number } => {
    const r = pad.current!.getBoundingClientRect();
    return {
      x: clamp1(((e.clientX - r.left) / r.width) * 2 - 1),
      y: clamp1(-(((e.clientY - r.top) / r.height) * 2 - 1)),
    };
  };
  const look = (p: { x: number; y: number } | null) => {
    setAt(p);
    onLook(p);
  };

  const onKey = (e: React.KeyboardEvent) => {
    const now = at ?? { x: 0, y: 0 };
    const next: Record<string, { x: number; y: number } | null> = {
      ArrowLeft: { x: clamp1(now.x - STEP), y: now.y },
      ArrowRight: { x: clamp1(now.x + STEP), y: now.y },
      ArrowUp: { x: now.x, y: clamp1(now.y + STEP) },
      ArrowDown: { x: now.x, y: clamp1(now.y - STEP) },
      Home: null,
      Escape: null,
    };
    if (!(e.key in next)) return;
    e.preventDefault();
    look(next[e.key]);
  };

  return (
    <div
      ref={pad}
      className={`bst-pad${dragging ? " is-dragging" : ""}`}
      role="slider"
      tabIndex={0}
      data-weight="light"
      data-grab="y"
      data-grabbed={dragging || undefined}
      aria-label="Look pad. Drag, or use the arrow keys, to steer where it looks. Home lets go."
      aria-valuemin={-100}
      aria-valuemax={100}
      aria-valuenow={Math.round((at?.x ?? 0) * 100)}
      aria-valuetext={at ? padWords(at.x, at.y) : "Not steering"}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        held.current = true;
        setDragging(true);
        look(point(e));
      }}
      onPointerMove={(e) => {
        if (held.current) look(point(e));
      }}
      onPointerUp={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        held.current = false;
        setDragging(false);
        look(null);
      }}
      onPointerCancel={() => {
        held.current = false;
        setDragging(false);
        look(null);
      }}
      onKeyDown={onKey}
      onBlur={() => {
        if (!held.current && at) look(null);
      }}
    >
      <span className="bst-pad-cross" aria-hidden="true" />
      <span ref={knob} className="bst-pad-knob" aria-hidden="true" />
    </div>
  );
};

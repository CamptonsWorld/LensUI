// A pet drawn live on a canvas (drawPet), for Settings › Pets and the Pet studio. Crisp at every display scale: the
// canvas is sized in device pixels at a whole-number zoom. Every canvas shares one frame clock that runs only while
// a canvas is on screen and the page is visible; with reduced motion each canvas shows one still frame.

import React, { useEffect, useRef } from "react";
import type { PetPose, PetSpec } from "../types";
import { buildSheet, drawPet, frameAt } from "../art/render";
import { reducedMotion } from "../../ui/motion";

type Tick = (now: number) => void;
const subs = new Set<Tick>();
let raf = 0;

function loop(now: number) {
  raf = 0;
  if (typeof document !== "undefined" && document.hidden) return;
  subs.forEach((f) => f(now));
  if (subs.size) raf = requestAnimationFrame(loop);
}
function wake() {
  if (!raf && subs.size && !(typeof document !== "undefined" && document.hidden)) raf = requestAnimationFrame(loop);
}
if (typeof document !== "undefined") document.addEventListener("visibilitychange", wake);

function subscribe(f: Tick): () => void {
  subs.add(f);
  wake();
  return () => {
    subs.delete(f);
    if (!subs.size && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
}

export const PetCanvas: React.FC<{
  spec: PetSpec;
  pose?: PetPose;
  /** The box's CSS size in px (square). */
  box: number;
  animate?: boolean;
  /** Mirror to face left. */
  flip?: boolean;
  className?: string;
  label?: string;
}> = ({ spec, pose = "idle", box, animate = true, flip = false, className, label }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    boxRef.current?.style.setProperty("--pet-box", `${box}px`);
  }, [box]);

  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const grid = buildSheet(spec).size;
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const zoom = Math.max(1, Math.floor((box * dpr) / grid));
    const px = grid * zoom;
    c.width = px;
    c.height = px;
    // Whole device pixels per pet pixel; the box centres what is left over.
    c.style.width = `${px / dpr}px`;
    c.style.height = `${px / dpr}px`;
    let last = -1;
    const start = performance.now();
    const draw = (frame: number) => {
      ctx.clearRect(0, 0, px, px);
      drawPet(ctx, spec, pose, frame, zoom, 0, 0, flip);
    };
    draw(0);
    if (!animate || reducedMotion()) {
      // A painted sheet loads a moment later: draw the still frame again once it has.
      const t = window.setTimeout(() => draw(0), 300);
      return () => window.clearTimeout(t);
    }
    let visible = true;
    const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver((es) => (visible = es.some((e) => e.isIntersecting))) : null;
    io?.observe(c);
    const off = subscribe((now) => {
      if (!visible) return;
      const f = frameAt(spec, pose, now - start);
      if (f === last) return;
      last = f;
      draw(f);
    });
    return () => {
      off();
      io?.disconnect();
    };
  }, [spec, pose, box, animate, flip]);

  return (
    <span ref={boxRef} className={`pet-canvas ${className ?? ""}`}>
      <canvas ref={ref} role="img" aria-label={label ?? spec.name} />
    </span>
  );
};

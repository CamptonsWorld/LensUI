// The new tab's space: a faint field of stars and two soft clouds behind the page, like looking out
// through clear glass. It leans with the pointer (three depths, nearer stars move more) and a soft
// light follows the pointer across the glass. Campton 2026-12-06: "a very light glassmorphic space
// background that interacts with the mouse", on top of the halo.
//
// Cheap by design (DESIGN.md §9 budgets): each depth is drawn once into its own off-screen canvas;
// a frame is three drawImage calls and one gradient. Frames run only while the field is easing
// toward the pointer and stop once it settles, so a still pointer, a hidden window or another tab
// costs nothing. Reduced motion: the stars stay put and nothing follows the pointer.
import React, { useEffect, useRef } from "react";

/** Stars per depth for a 1440 × 900 page; scaled by area. */
const STARS = [150, 70, 26] as const;
/** How far each depth leans at the page edge, CSS px. */
const LEAN = [5, 12, 24] as const;
const MARGIN = 28;

/** A small seeded generator, so the same page always gets the same sky. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where a pointer at (x, y) inside a w × h box leans the field: -0.5..0.5 on each axis. */
export function leanOf(x: number, y: number, w: number, h: number): [number, number] {
  if (!(w > 0) || !(h > 0)) return [0, 0];
  const c = (v: number) => Math.max(-0.5, Math.min(0.5, v));
  return [c(x / w - 0.5), c(y / h - 0.5)];
}

interface Ink {
  star: string;
  cloud: string;
  light: string;
  k: number;
}

/** "#8b7cf0" or "#abc" as "r g b"; anything else is Lens's violet. */
export function rgbOf(hex: string): string {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "139 124 240";
  const v = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)).join(" ");
}

function inkFor(el: HTMLElement): Ink {
  const light = el.closest("[data-lb-scheme='light']") || (!el.closest("[data-lb-scheme='dark']") && document.documentElement.dataset.scheme === "light");
  const accent = rgbOf(getComputedStyle(el).getPropertyValue("--lens-accent-ui"));
  return light
    ? { star: "40 44 70", cloud: accent, light: "255 255 255", k: 0.55 }
    : { star: "255 255 255", cloud: accent, light: "255 255 255", k: 1 };
}

function drawDepth(i: number, w: number, h: number, dpr: number, ink: Ink, rnd: () => number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  const cw = w + MARGIN * 2;
  const ch = h + MARGIN * 2;
  c.width = Math.ceil(cw * dpr);
  c.height = Math.ceil(ch * dpr);
  const g = c.getContext("2d");
  if (!g) return c;
  g.scale(dpr, dpr);
  if (i === 0) {
    // Two clouds, very faint, in the person's accent: the "space" without a coloured page.
    for (const [x, y, r, a] of [[0.18, 0.72, 0.42, 0.07], [0.84, 0.3, 0.36, 0.06]] as const) {
      const grad = g.createRadialGradient(cw * x, ch * y, 0, cw * x, ch * y, Math.max(cw, ch) * r);
      grad.addColorStop(0, `rgb(${ink.cloud} / ${(a * ink.k).toFixed(3)})`);
      grad.addColorStop(1, `rgb(${ink.cloud} / 0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, cw, ch);
    }
  }
  const n = Math.round(STARS[i] * Math.min(2.2, (w * h) / (1440 * 900)));
  for (let s = 0; s < n; s++) {
    const x = rnd() * cw;
    const y = rnd() * ch;
    const r = (0.45 + rnd() * 0.55) * (0.6 + i * 0.45);
    const a = (0.16 + rnd() * 0.34 + i * 0.12) * ink.k;
    g.fillStyle = `rgb(${ink.star} / ${a.toFixed(3)})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

export function SpaceField({ seed = 7 }: { seed?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const g = canvas?.getContext("2d");
    if (!canvas || !host || !g) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let depths: HTMLCanvasElement[] = [];
    let ink = inkFor(host);
    let w = 0;
    let h = 0;
    let dpr = 1;
    // Where the field leans now (x, y) and where it is heading (tx, ty); the light's spot (lx, ly).
    let x = 0, y = 0, tx = 0, ty = 0, lx = -1, ly = -1, la = 0, lta = 0;
    let frame = 0;

    const build = () => {
      const r = host.getBoundingClientRect();
      w = Math.max(1, Math.round(r.width));
      h = Math.max(1, Math.round(r.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.ceil(w * dpr);
      canvas.height = Math.ceil(h * dpr);
      ink = inkFor(host);
      const rnd = seeded(seed);
      depths = [0, 1, 2].map((i) => drawDepth(i, w, h, dpr, ink, rnd));
    };
    const draw = () => {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      depths.forEach((d, i) => g.drawImage(d, -MARGIN + x * LEAN[i] * 2, -MARGIN + y * LEAN[i] * 2, w + MARGIN * 2, h + MARGIN * 2));
      if (la > 0.004 && lx >= 0) {
        // The glass catching light where the pointer is.
        const rad = Math.max(w, h) * 0.32;
        const grad = g.createRadialGradient(lx, ly, 0, lx, ly, rad);
        grad.addColorStop(0, `rgb(${ink.light} / ${(0.05 * la * ink.k).toFixed(3)})`);
        grad.addColorStop(1, `rgb(${ink.light} / 0)`);
        g.fillStyle = grad;
        g.fillRect(lx - rad, ly - rad, rad * 2, rad * 2);
      }
    };
    const tick = () => {
      frame = 0;
      x += (tx - x) * 0.09;
      y += (ty - y) * 0.09;
      la += (lta - la) * 0.12;
      draw();
      const moving = Math.abs(tx - x) > 0.0008 || Math.abs(ty - y) > 0.0008 || Math.abs(lta - la) > 0.004;
      if (moving && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const kick = () => {
      if (!frame && !still && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      [tx, ty] = leanOf(e.clientX - r.left, e.clientY - r.top, r.width, r.height);
      lx = e.clientX - r.left;
      ly = e.clientY - r.top;
      lta = 1;
      kick();
    };
    const onLeave = () => {
      tx = 0;
      ty = 0;
      lta = 0;
      kick();
    };
    build();
    draw();
    const ro = new ResizeObserver(() => {
      build();
      draw();
    });
    ro.observe(host);
    // The scheme or accent changing repaints the sky in the new ink.
    const mo = new MutationObserver(() => {
      build();
      draw();
    });
    const root = host.closest(".lb-root");
    if (root) mo.observe(root, { attributes: true, attributeFilter: ["data-lb-scheme", "style"] });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-scheme"] });
    if (!still) {
      host.addEventListener("pointermove", onMove, { passive: true });
      host.addEventListener("pointerleave", onLeave, { passive: true });
    }
    return () => {
      if (frame) cancelAnimationFrame(frame);
      ro.disconnect();
      mo.disconnect();
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
    };
  }, [seed]);
  return <canvas ref={ref} className="lb-space" aria-hidden />;
}

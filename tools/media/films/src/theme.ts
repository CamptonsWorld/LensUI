// Lens's look for film: Obsidian chrome, Nunito (the open stand-in for Arial Rounded MT Bold),
// hairlines and the open/close motion curves from src/styles/motion.css.

export const C = {
  bg: "#09090b",
  base: "#0f0f12",
  elevated: "#18181b",
  raised: "#202024",
  hairline: "rgba(255,255,255,0.09)",
  hairlineStrong: "rgba(255,255,255,0.16)",
  fg: "#fafafa",
  muted: "#a1a1aa",
  faint: "#71717a",
};

// Flat Arial-style sans (Campton, 2026-12-07: "a more flat arial text, not rounded"). Liberation Sans
// is Arial's metric twin, used where Arial isn't installed (Linux renders).
export const FONT = "Arial, 'Liberation Sans', Helvetica, sans-serif";

// Lens's surfaces from src/styles/raised.css: raised keys sit one step up, wells sink in. Nothing floats.
export const KEY = {
  face: "#2a2a2e",
  faceOn: "#141416",
  shadow: "0 0 0 1px rgba(255,255,255,0.12), inset 0 1px 0 rgba(255,255,255,0.10), 0 1px 0 rgba(0,0,0,0.51)",
  sunk: "0 0 0 1px rgba(255,255,255,0.10), inset 0 1px 3px rgba(0,0,0,0.55), inset 0 0 0 100vmax rgba(0,0,0,0.12)",
};
export const WELL = {
  bg: "#050506",
  shadow: "inset 0 2px 6px rgba(0,0,0,0.7), inset 0 0 0 1px rgba(255,255,255,0.07), 0 1px 0 rgba(255,255,255,0.05)",
};

/** Kept so scenes can call it; the film now uses system Arial, nothing to load. */
export function loadFont() {}

// --lens-ease-open: the gentle spring (stiffness 520, damping 37), sampled.
const OPEN = [
  0, 0.019, 0.067, 0.134, 0.214, 0.298, 0.384, 0.467, 0.546, 0.618, 0.684, 0.742, 0.793, 0.837, 0.874, 0.906, 0.931,
  0.952, 0.969, 0.982, 0.992, 1, 1.005, 1.009, 1.011, 1.012, 1.013, 1.013, 1.012, 1.011, 1.01, 1.009, 1.008, 1.007,
  1.006, 1.005, 1.004, 1.004, 1.003, 1.002, 1,
];

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);

/** Lens open spring, 0..1 (overshoots ~1 % near the end, like the app). */
export function easeOpen(t: number): number {
  t = clamp01(t);
  const x = t * (OPEN.length - 1);
  const i = Math.min(OPEN.length - 2, Math.floor(x));
  return OPEN[i] + (OPEN[i + 1] - OPEN[i]) * (x - i);
}

/** Lens close / exit curve: cubic-bezier(0.4, 0, 0.2, 1). */
export function easeClose(t: number): number {
  return bezier(0.4, 0, 0.2, 1, clamp01(t));
}

/** Drawer curve, used for big slides: cubic-bezier(0.32, 0.72, 0, 1). */
export function easeDrawer(t: number): number {
  return bezier(0.32, 0.72, 0, 1, clamp01(t));
}

function bezier(x1: number, y1: number, x2: number, y2: number, t: number): number {
  // Solve x(s) = t for s by Newton, then return y(s).
  let s = t;
  for (let i = 0; i < 8; i++) {
    const x = 3 * (1 - s) * (1 - s) * s * x1 + 3 * (1 - s) * s * s * x2 + s * s * s - t;
    const dx = 3 * (1 - s) * (1 - s) * x1 + 6 * (1 - s) * s * (x2 - x1) + 3 * s * s * (1 - x2);
    if (Math.abs(dx) < 1e-6) break;
    s = clamp01(s - x / dx);
  }
  return 3 * (1 - s) * (1 - s) * s * y1 + 3 * (1 - s) * s * s * y2 + s * s * s;
}

/** Progress of `frame` through [start, start+len], eased. */
export function prog(frame: number, start: number, len: number, ease: (t: number) => number = easeOpen): number {
  return ease((frame - start) / Math.max(1, len));
}

// Lens Buddy: what it wears at the neck and on the back, and what it holds, as small meshes that turn
// with the body. They are drawn with the same small shader as the hats, so a new thing here never
// makes the body's own shader any bigger (that one takes a graphics driver seconds to compile).
//
// What is at the neck and on the back is in block units with +y up: the origin is under the chin, the
// shoulders are near y = -0.24 and the hips near y = -0.8. What a hand holds has its origin at the
// middle of the hand, and stands upright. +z is towards the viewer.
import { BUILDS, DEPTH } from "./body";
import type { V3 } from "./head";
import { TURN, flower, unit } from "./fit";
import { MeshBuilder, SLOT, boxOutline, smoothPath, starOutline, type Outline } from "./mesh";

/** The body everything here is made for. The renderer scales it to the others (`wearScale`). */
const B = BUILDS.ray;
const SIDES = [-1, 1] as const;
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const ease = (from: number, to: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** How far forward the front of the body is at a place on it. Its back is as far the other way. */
export function bodyZ(x: number, y: number): number {
  const down = -y;
  const slope = 1 - (x / B.slope[1]) ** 2 - ((down - B.slope[0]) / B.slope[2]) ** 2;
  let z = slope > 0 ? Math.sqrt(slope) * B.chest[1] * DEPTH.chest * DEPTH.slope : 0;
  const a = ease(B.chest[0], B.waist[0], down), b = ease(B.waist[0], B.hips[0], down);
  const wide = mix(mix(B.chest[1], B.waist[1], a), B.hips[1], b);
  const deep = mix(mix(B.chest[1] * DEPTH.chest, B.waist[1] * DEPTH.waist, a), B.hips[1] * DEPTH.hips, b);
  const within = 1 - (x / wide) ** 2;
  if (within > 0) z = Math.max(z, deep * Math.sqrt(within) * ease(0.14, 0.27, down));
  return z;
}

/** Where the top of the shoulders is, this far from the middle. */
const shoulderY = (x: number): number => -B.slope[0] + B.slope[2] * Math.sqrt(Math.max(1 - (x / B.slope[1]) ** 2, 0));

/**
 * One side of a loop round the neck that hangs to `low` at the front: from behind the neck, over the
 * shoulder `top` out from the middle, and down. `round` hangs as a necklace does, not as a ribbon.
 */
function hang(side: number, top: number, low: number, opts: { lift?: number; round?: boolean } = {}): V3[] {
  const lift = opts.lift ?? 0.008;
  const y0 = shoulderY(top);
  const path: V3[] = [];
  for (let i = 0; i <= 6; i++) {
    const a = (Math.PI / 2) * (i / 6);
    path.push([side * top * Math.sin(a), y0 + lift + 0.016 * Math.cos(a), -0.112 * Math.cos(a)]);
  }
  for (let i = 1; i <= 18; i++) {
    const t = i / 18, a = (Math.PI / 2) * t;
    const x = opts.round ? top * Math.cos(a) : top * (1 - t);
    const y = opts.round ? y0 + (low - y0) * Math.sin(a) : y0 + (low - y0) * t;
    path.push([side * x, y, bodyZ(x, y) + lift]);
  }
  return path;
}

/** The whole of such a loop, from the front right round to the front again. */
const loop = (top: number, low: number, opts: { lift?: number; round?: boolean } = {}): V3[] => [...hang(-1, top, low, opts).reverse(), ...hang(1, top, low, opts).slice(1)];

/** The place `t` (0…1) of the way along a path. */
function along(path: readonly V3[], t: number): V3 {
  const far = path.map((p, i) => (i ? Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2]) : 0));
  let left = far.reduce((a, b) => a + b, 0) * Math.min(1, Math.max(0, t));
  for (let i = 1; i < path.length; i++) {
    if (left <= far[i] || i === path.length - 1) {
      const k = far[i] ? Math.min(1, left / far[i]) : 0;
      return [mix(path[i - 1][0], path[i][0], k), mix(path[i - 1][1], path[i][1], k), mix(path[i - 1][2], path[i][2], k)];
    }
    left -= far[i];
  }
  return path[0];
}

/** The way out of the body at a place on it. */
const outOf = (p: V3): V3 => unit([p[0] * 0.8, Math.max(0, p[1] + 0.17) * 5, p[2]]);

/** A flat strap that lies on the body along a path. */
function strap(b: MeshBuilder, path: readonly V3[], width: number, slot: number, lift = 0): void {
  const n = path.length - 1;
  b.sheet(n, 2, (u, v) => {
    const at = u * n, i = Math.min(n - 1, Math.floor(at)), k = at - i;
    const one = (q: number): V3 => path[Math.min(n, Math.max(0, q))];
    const p: V3 = [mix(one(i)[0], one(i + 1)[0], k), mix(one(i)[1], one(i + 1)[1], k), mix(one(i)[2], one(i + 1)[2], k)];
    // Which way it runs, smoothed over a few points so its edges never kink.
    const t = unit([one(i + 2)[0] - one(i - 1)[0], one(i + 2)[1] - one(i - 1)[1], one(i + 2)[2] - one(i - 1)[2]]);
    const o = outOf(p);
    const side = unit([t[1] * o[2] - t[2] * o[1], t[2] * o[0] - t[0] * o[2], t[0] * o[1] - t[1] * o[0]]);
    const s = (v - 0.5) * width, bow = lift + 0.004 * Math.sin(Math.PI * v);
    return [p[0] + side[0] * s + o[0] * bow, p[1] + side[1] * s + o[1] * bow, p[2] + side[2] * s + o[2] * bow];
  }, slot);
}

/** The straps of something worn on both shoulders. */
function harness(b: MeshBuilder, slot: number): void {
  for (const side of SIDES) {
    const path = Array.from({ length: 19 }, (_, i): V3 => {
      const t = i / 18;
      const x = mix(0.128, 0.176, t), y = mix(shoulderY(0.128), -0.5, t);
      return [side * x, y, bodyZ(x, y) + 0.01];
    });
    strap(b, [[side * 0.124, path[0][1] - 0.03, -0.11], [side * 0.126, path[0][1] + 0.012, -0.05], ...path], 0.042, slot);
  }
}

/** One strap from the shoulder on `side` to the other hip, down the chest and down the back. */
function sling(b: MeshBuilder, side: number, slot: number, width = 0.036): void {
  const y0 = shoulderY(0.13);
  const down = (way: 1 | -1): V3[] => Array.from({ length: 23 }, (_, i): V3 => {
    const t = i / 22;
    const x = mix(0.13, -0.2, t), y = mix(y0, -0.7, t);
    return [side * x, y, way * (bodyZ(Math.min(Math.abs(x), 0.195), y) + 0.01)];
  });
  strap(b, [...down(-1).slice(1).reverse(), [side * 0.13, y0 + 0.014, -0.045], [side * 0.13, y0 + 0.014, 0.045], ...down(1).slice(1)], width, slot);
}

const disc = (r: number, steps = 30): Outline => Array.from({ length: steps }, (_, i) => [Math.cos((TURN * i) / steps) * r, Math.sin((TURN * i) / steps) * r] as const);

/** An outline `half` wide on each side at each height, from the top down. */
function tall(rows: readonly (readonly [number, number])[]): Outline {
  const right = rows.map(([y, half]) => [half, y] as const), left = rows.map(([y, half]) => [-half, y] as const);
  // Anticlockwise: up the right side, then down the left.
  return [...right.slice().reverse(), ...left.filter(([x]) => x < -1e-6)];
}

/** A board, round at both ends: how high and how wide it is, `t` (0…1) of the way down. */
const board = (half: number, long: number) => (t: number): readonly [number, number] => [mix(long, -long, t), half * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.62] as const;

/**
 * Things that move a little by themselves: wings that fold, a tail and a bucket that swing. `far` is
 * how far (radians, or how much of its width a fold takes in), about which point, and how fast.
 */
export const LIVELY: Readonly<Record<string, { does: "folds" | "swings" | "sweeps"; at: V3; far: number; pace: number }>> = {
  cape: { does: "swings", at: [0, -0.1, 0], far: 0.014, pace: 0.7 },
  wings: { does: "folds", at: [0, 0, 0], far: 0.08, pace: 1.3 },
  balloon: { does: "swings", at: [0, 0, 0], far: 0.024, pace: 0.8 },
  lantern: { does: "swings", at: [0, 0, 0], far: 0.05, pace: 1.1 },
  butterfly: { does: "folds", at: [0, 0, 0], far: 0.13, pace: 1.6 },
  tail: { does: "sweeps", at: [0, -0.8, -0.16], far: 0.2, pace: 1.5 },
  pumpkin: { does: "swings", at: [0, 0, 0], far: 0.05, pace: 1.2 },
  umbrella: { does: "swings", at: [0, 0, 0], far: 0.022, pace: 0.8 },
  flag: { does: "sweeps", at: [0, 0, 0], far: 0.16, pace: 1.7 },
  camera: { does: "swings", at: [0, -0.1, 0], far: 0.018, pace: 1.1 },
  lanyard: { does: "swings", at: [0, -0.1, 0], far: 0.022, pace: 1 },
};

// ── At the neck ────────────────────────────────────────────────────────────────────────────────

export const NECKS: Record<string, (b: MeshBuilder) => void> = {
  scarf(b) {
    // Twice round the neck, one end hanging in front and the tip of the other behind it.
    b.place([0, -0.066, 0], [0.12, 0, 0.1], () => b.ring([0, 0, 0], [0.092, 0.094], 0.034, SLOT.main, { steps: 40, segments: 12 }));
    b.place([0, -0.094, 0.004], [0.2, 0, -0.12], () => b.ring([0, 0, 0], [0.102, 0.108], 0.036, SLOT.main, { steps: 40, segments: 12 }));
    const end = (x0: number, long: number, wide: number, lift: number, lean: number): void => {
      const from = -0.1;
      const at = (u: number, v: number): V3 => {
        const y = from - long * u, x = x0 + lean * u + (v - 0.5) * wide * (0.82 + 0.18 * u);
        return [x, y, bodyZ(x, y) + lift + 0.008 * Math.sin(Math.PI * v) + 0.004 * Math.sin(v * 13)];
      };
      // Two stripes near its end.
      const cuts = [0, 0.7, 0.76, 0.83, 0.89, 1];
      cuts.slice(1).forEach((to, i) => b.sheet(i ? 2 : 10, 8, (u, v) => at(mix(cuts[i], to, u), v), i % 2 ? SLOT.glow : SLOT.main));
      for (let i = 0; i < 9; i++) {
        const p = at(1, (i + 0.5) / 9);
        b.tube([p, [p[0], p[1] - 0.028, p[2]]], [0.0042, 0.0026], SLOT.main, { segments: 5 });
      }
    };
    end(-0.03, 0.2, 0.078, 0.02, 0.012);
    end(-0.066, 0.27, 0.084, 0.03, -0.012);
    b.ball([-0.056, -0.112, 0.128], [0.052, 0.042, 0.03], SLOT.main, { rings: 12, segments: 18 });
  },

  bowtie(b) {
    b.ring([0, -0.086, 0], [0.083, 0.083], 0.0085, SLOT.deep, { steps: 32, segments: 8 });
    b.place([0, -0.116, 0.126], [-0.18, 0, 0], () => {
      for (const side of SIDES) {
        // Pinched at the knot, full at its end.
        b.sheet(10, 14, (u, v) => {
          const c = (v - 0.5) * 2, half = 0.014 + 0.034 * ease(0, 0.75, u);
          return [side * (0.012 + 0.08 * u), c * half * (1 - 0.1 * u * (1 - c * c)), 0.017 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.1)) * (1 - 0.7 * c * c) + 0.006 * Math.cos(c * 5) * u];
        }, SLOT.main);
        b.sheet(6, 8, (u, v) => {
          const c = (v - 0.5) * 2, half = 0.012 + 0.03 * ease(0, 0.75, u);
          return [side * (0.012 + 0.076 * u), c * half, -0.012];
        }, SLOT.deep);
      }
      b.slab(boxOutline(0.018, 0.0205, 0.007), 0.034, SLOT.dark, { round: 0.008 });
    });
  },

  tie(b) {
    // Round the neck and down to the knot.
    strap(b, loop(0.09, -0.112, { lift: 0.004 }), 0.026, SLOT.main);
    b.place([0, -0.118, 0.122], [-0.3, 0, 0], () => b.slab([[0.033, 0.024], [-0.033, 0.024], [-0.022, -0.026], [0.022, -0.026]], 0.032, SLOT.deep, { round: 0.009 }));
    const wide = (down: number): number => (down < 0.38 ? mix(0.022, 0.054, down / 0.38) : 0.054 * (1 - (down - 0.38) / 0.066));
    b.sheet(26, 6, (u, v) => {
      const down = 0.444 * u, x = (v - 0.5) * 2 * wide(down), y = -0.13 - down;
      return [x, y, bodyZ(x, y) + 0.011 + 0.006 * (1 - (2 * v - 1) ** 2)];
    }, SLOT.main);
    // Three stripes across it.
    for (const low of [0.13, 0.22, 0.31]) {
      b.sheet(2, 6, (u, v) => {
        const c = (v - 0.5) * 2, down = low + 0.02 * u + 0.022 * c, x = c * wide(down) * 0.985, y = -0.13 - down;
        return [x, y, bodyZ(x, y) + 0.0125 + 0.006 * (1 - c * c)];
      }, SLOT.deep);
    }
  },

  pendant(b) {
    b.tube(loop(0.085, -0.264, { lift: 0.006 }), 0.0045, SLOT.metal, { segments: 6 });
    const y = -0.306, z = bodyZ(0, y) + 0.028;
    b.place([0, y, z], [Math.PI / 2, 0, 0], () => b.ring([0, 0, 0], [0.038, 0.038], 0.0072, SLOT.metal, { steps: 32, segments: 8 }));
    b.ball([0, y + 0.047, z], [0.0075, 0.0085, 0.0075], SLOT.metal, { rings: 6, segments: 10 });
    b.ball([0, y, z], [0.035, 0.035, 0.035], SLOT.cloud, { rings: 16, segments: 26 });
  },

  medal(b) {
    const path = loop(0.108, -0.222);
    strap(b, path, 0.044, SLOT.main);
    strap(b, path, 0.015, SLOT.snow, 0.003);
    const y = -0.282;
    b.place([0, y, bodyZ(0, y) + 0.022], [-0.04, 0, 0], () => {
      b.slab(disc(0.062, 36), 0.02, SLOT.metal, { round: 0.008 });
      b.slab(starOutline(0.036, 0.48), 0.03, SLOT.glow, { round: 0.004 });
    });
    b.ball([0, y + 0.064, bodyZ(0, y) + 0.018], [0.014, 0.014, 0.012], SLOT.metal, { rings: 8, segments: 12 });
  },

  pearls(b) {
    const path = loop(0.112, -0.2, { round: true, lift: 0.016 });
    const n = 30;
    for (let i = 0; i < n; i++) b.ball(along(path, (i + 0.5) / n), [0.0162, 0.0162, 0.0162], SLOT.snow, { rings: 8, segments: 12 });
  },

  garland(b) {
    const path = loop(0.155, -0.31, { round: true, lift: 0.014 });
    const n = 20, petals = [SLOT.main, SLOT.snow, SLOT.glow];
    for (let i = 0; i < n; i++) {
      const p = along(path, (i + 0.5) / n), o = outOf(p);
      const face: V3 = [-Math.asin(o[1]) * 0.8, Math.atan2(o[0], o[2]), 0];
      // Each a hair further out than the last, so no two petals are ever in the same place.
      const out = 0.01 + 0.0045 * (i % 3) + 0.0011 * (i % 4);
      b.place([p[0] + o[0] * out, p[1] + o[1] * out, p[2] + o[2] * out], face, () => flower(b, i % 2 ? 0.034 : 0.041, petals[i % 3], i % 3 === 2 ? SLOT.main : SLOT.metal));
      const q = along(path, (i + 1) / n);
      b.place(q, [face[0], face[1], i % 2 ? 0.8 : -0.8], () => b.ball([0, 0, 0], [0.011, 0.034, 0.006], SLOT.leaf, { rings: 6, segments: 8 }));
    }
  },

  bell(b) {
    b.place([0, -0.082, 0.004], [0.14, 0, 0], () => b.ring([0, 0, 0], [0.094, 0.094], 0.0165, SLOT.main, { steps: 36, segments: 10 }));
    b.place([0, -0.128, 0.112], [0.12, 0, 0], () => {
      b.ball([0, 0, 0], [0.037, 0.037, 0.037], SLOT.metal, { rings: 14, segments: 22 });
      b.ring([0, -0.004, 0], [0.0375, 0.0375], 0.0042, SLOT.metal, { steps: 28, segments: 6 });
      b.ball([0, -0.019, 0.0315], [0.0065, 0.0065, 0.004], SLOT.dark, { rings: 6, segments: 10 });
      b.place([0, -0.029, 0.0238], [0.75, 0, 0], () => b.slab(boxOutline(0.0026, 0.011, 0.0022, 2), 0.004, SLOT.dark));
      b.place([0, 0.04, -0.004], [Math.PI / 2, 0, 0], () => b.ring([0, 0, 0], [0.011, 0.011], 0.004, SLOT.metal, { steps: 14, segments: 6 }));
    });
  },

  bandana(b) {
    b.place([0, -0.08, 0], [0.1, 0, 0], () => b.ring([0, 0, 0], [0.1, 0.098], 0.021, SLOT.main, { steps: 36, segments: 10 }));
    const cloth = (u: number, c: number): V3 => {
      const x = c * 0.152 * (1 - u) ** 0.9;
      const y = -0.088 - 0.236 * u - 0.022 * c * c * (1 - u);
      return [x, y, bodyZ(x, y) + 0.018 + 0.007 * Math.cos(c * 7) * (1 - u) * u * 3];
    };
    b.sheet(14, 16, (u, v) => cloth(u * 0.995, (v - 0.5) * 2), SLOT.main);
    for (const [u, c] of [[0.2, -0.66], [0.2, -0.22], [0.2, 0.22], [0.2, 0.66], [0.45, -0.42], [0.45, 0.42], [0.62, 0]] as const) {
      const p = cloth(u, c);
      b.place([p[0], p[1], p[2] + 0.002], [0, Math.asin(p[0] / 0.21) * 0.9, 0], () => b.ball([0, 0, 0], [0.0095, 0.0095, 0.0025], SLOT.snow, { rings: 6, segments: 12 }));
    }
    // The knot, behind.
    b.ball([0, -0.085, -0.118], [0.026, 0.02, 0.018], SLOT.main, { rings: 8, segments: 12 });
    for (const side of SIDES) b.place([side * 0.03, -0.125, -0.142], [0.25, 0, side * 0.5], () => b.ball([0, 0, 0], [0.017, 0.046, 0.006], SLOT.main, { rings: 8, segments: 10 }));
  },

  badge(b) {
    const x = -0.098, y = -0.298;
    b.place([x, y, bodyZ(x, y) + 0.012], [-0.06, -0.42, 0], () => {
      b.slab(starOutline(0.054, 0.52), 0.016, SLOT.shine, { round: 0.005 });
      for (let i = 0; i < 5; i++) {
        const a = Math.PI / 2 + (TURN * i) / 5;
        b.ball([Math.cos(a) * 0.054, Math.sin(a) * 0.054, 0], [0.0095, 0.0095, 0.0095], SLOT.shine, { rings: 6, segments: 10 });
      }
      b.slab(disc(0.019, 20), 0.022, SLOT.dark, { round: 0.003 });
    });
  },

  lanyard(b) {
    const path = loop(0.1, -0.196);
    strap(b, path, 0.021, SLOT.main);
    const y = -0.302, z = bodyZ(0, y) + 0.02;
    b.ball([0, -0.206, z - 0.004], [0.0125, 0.018, 0.009], SLOT.metal, { rings: 6, segments: 10 });
    b.place([0, y, z], [-0.03, 0, 0.05], () => {
      b.slab(boxOutline(0.062, 0.084, 0.012), 0.01, SLOT.snow, { round: 0.003 });
      b.place([0, 0.066, 0], [0, 0, 0], () => b.slab(boxOutline(0.062, 0.017, 0.01), 0.013, SLOT.main, { round: 0.002 }));
      // A small picture of whoever it is, and two lines about them.
      b.place([0, 0.006, 0], [0, 0, 0], () => b.slab(boxOutline(0.03, 0.03, 0.006), 0.0125, SLOT.dark, { round: 0.001 }));
      b.ball([0, 0.013, 0.007], [0.0105, 0.012, 0.003], SLOT.glow, { rings: 6, segments: 12 });
      b.ball([0, -0.013, 0.007], [0.018, 0.0085, 0.003], SLOT.glow, { rings: 6, segments: 12, to: 0.5 });
      for (const [low, half] of [[-0.042, 0.036], [-0.058, 0.024]] as const) b.place([0, low, 0], [0, 0, 0], () => b.slab(boxOutline(half, 0.0036, 0.0034, 2), 0.0125, SLOT.dark, { round: 0.001 }));
    });
  },

  camera(b) {
    strap(b, loop(0.112, -0.21), 0.024, SLOT.dark);
    const y = -0.278;
    b.place([0, y, bodyZ(0, y) + 0.045], [0.08, 0, 0], () => {
      b.slab(boxOutline(0.098, 0.056, 0.016), 0.066, SLOT.main, { round: 0.01 });
      b.place([0, 0.046, 0], [0, 0, 0], () => b.slab(boxOutline(0.0985, 0.017, 0.012), 0.068, SLOT.metal, { round: 0.008 }));
      b.place([0, 0.068, 0], [0, 0, 0], () => b.slab(boxOutline(0.032, 0.015, 0.008), 0.054, SLOT.metal, { round: 0.006 }));
      b.ball([-0.066, 0.068, 0], [0.014, 0.008, 0.014], SLOT.dark, { rings: 6, segments: 12 });
      b.ball([0.07, 0.036, 0.034], [0.012, 0.0085, 0.004], SLOT.glow, { rings: 6, segments: 12 });
      b.place([0, -0.004, 0.03], [Math.PI / 2, 0, 0], () => {
        b.turned([[0.045, 0], [0.045, 0.034], [0.041, 0.038], [0.036, 0.038], [0.033, 0.028]], SLOT.dark, { segments: 28 });
        b.turned([[0.046, 0.012], [0.0465, 0.016], [0.046, 0.02]], SLOT.metal, { segments: 28 });
      });
      b.ball([0, -0.004, 0.058], [0.0335, 0.0335, 0.01], SLOT.darkGlass, { rings: 10, segments: 20 });
      b.ball([-0.011, 0.008, 0.066], [0.0065, 0.0065, 0.003], SLOT.glow, { rings: 6, segments: 10 });
    });
  },
};

// ── On the back ────────────────────────────────────────────────────────────────────────────────

/** Butterfly wings: each is a leaf shape round a root behind the shoulder. */
function wing(b: MeshBuilder, side: number, root: V3, from: number, to: number, long: number, plump: number): void {
  const at = (u: number, v: number, lift = 0): V3 => {
    const a = mix(from, to, v);
    const r = long * u * Math.pow(Math.max(Math.sin(Math.PI * Math.min(1, Math.max(0, v))), 1e-4), plump);
    return [side * (root[0] + Math.cos(a) * r), root[1] + Math.sin(a) * r, root[2] - 0.22 * r - 0.05 * Math.sin(u * 2.4) + lift];
  };
  b.sheet(10, 26, (u, v) => at(u, v), SLOT.main);
  // The lighter middle and the spots show on both sides.
  for (const lift of [0.004, -0.004]) {
    b.sheet(6, 20, (u, v) => at(0.26 + 0.42 * u, 0.16 + 0.68 * v, lift), SLOT.glow);
    for (const v of [0.3, 0.5, 0.7]) {
      const p = at(0.86, v, lift);
      b.ball(p, [0.017, 0.017, 0.003], SLOT.snow, { rings: 6, segments: 12 });
    }
  }
  b.tube(Array.from({ length: 31 }, (_, i) => at(1, i / 30)), 0.009, SLOT.dark, { segments: 6 });
}

/** A guitar's body: two rounds, one over the other, in sight of its middle. */
const guitarBody: Outline = Array.from({ length: 48 }, (_, i) => {
  const a = (TURN * i) / 48, s = Math.sin(a), c = Math.cos(a);
  const round = (middle: number, r: number): number => middle * s + Math.sqrt(Math.max(r * r - (middle * c) ** 2, 0));
  const low = round(-0.062, 0.142), high = round(0.088, 0.112);
  const k = 0.012, h = Math.max(k - Math.abs(low - high), 0) / k;
  const far = Math.max(low, high) + h * h * k * 0.25;
  return [c * far, s * far] as const;
});

export const BACKS: Record<string, (b: MeshBuilder) => void> = {
  cape(b) {
    // Fastened in front of the neck. From there the cloth goes over the shoulders, lying on them, and
    // falls down the back behind the arms, opening into slow folds.
    const wide = B.slope[1] * 1.03, deep = B.chest[1] * DEPTH.chest * DEPTH.slope * 1.12;
    const over = 0.2;
    const lying = (x: number, z: number): number => -B.slope[0] + 0.014 + B.slope[2] * Math.sqrt(Math.max(1 - (x / wide) ** 2 - (z / deep) ** 2, 0));
    const at = (u: number, v: number): V3 => {
      const c = (0.5 - v) * 2;
      // Where it leaves the neck, and where it leaves the shoulders, each measured round from behind.
      const a = c * 2.28, e = c * 1.32;
      const neck: readonly [number, number] = [0.104 * Math.sin(a), Math.abs(a) > 1.6 ? mix(-0.104 * Math.cos(a), 0.126, ease(1.6, 2.28, Math.abs(a))) : -0.104 * Math.cos(a)];
      const edge: readonly [number, number] = [wide * Math.sin(e), -deep * Math.cos(e)];
      const s = Math.min(1, u / over), x = mix(neck[0], edge[0], s), z = mix(neck[1], edge[1], s);
      // It lies on the shoulders, a little lower towards the clasps in front.
      const y = Math.min(lying(x, z), -0.074 - 0.03 * s) - 0.026 * (c * c) ** 4 * (1 - s) ** 2;
      if (u <= over) return [x, y, z];
      const t = (u - over) / (1 - over), fall = t * t * (1.6 - 0.6 * t);
      const back = mix(z, -0.186 - 0.1 * fall, ease(0, 0.24, t));
      return [x + c * (0.02 * t + 0.24 * fall * t), mix(y, -1.55 - 0.018 * Math.cos(c * 9), t), back + (0.007 + 0.024 * t) * Math.sin(c * 12.5) * ease(0.02, 0.4, t)];
    };
    b.sheet(46, 92, at, SLOT.lined);
    // A rolled edge at the neck, and a clasp at each end of it with a chain between.
    b.tube(Array.from({ length: 41 }, (_, i) => at(0, i / 40)), 0.011, SLOT.main, { segments: 8 });
    const from = at(0, 0);
    for (const side of SIDES) b.ball([side * Math.abs(from[0]), from[1], from[2] + 0.01], [0.019, 0.019, 0.012], SLOT.metal, { rings: 8, segments: 14 });
    b.tube(Array.from({ length: 15 }, (_, i): V3 => {
      const c = (i / 14 - 0.5) * 2, x = c * Math.abs(from[0]), y = from[1] - 0.05 * (1 - c * c);
      return [x, y, bodyZ(x, y) + 0.012];
    }), 0.006, SLOT.metal, { segments: 6 });
  },

  backpack(b) {
    harness(b, SLOT.dark);
    b.place([0, -0.415, -0.268], [0, 0, 0], () => {
      b.slab(boxOutline(0.24, 0.35, 0.12, 8), 0.2, SLOT.main, { round: 0.06 });
      // Seen from behind: a pocket with its flap, and the zip over it.
      b.place([0, -0.12, -0.102], [0, 0, 0], () => b.slab(boxOutline(0.165, 0.15, 0.05, 6), 0.075, SLOT.deep, { round: 0.03 }));
      b.place([0, -0.045, -0.13], [0, 0, 0], () => b.slab(boxOutline(0.17, 0.052, 0.035, 5), 0.04, SLOT.main, { round: 0.016 }));
      b.ball([0, -0.072, -0.154], [0.02, 0.02, 0.01], SLOT.metal, { rings: 8, segments: 14 });
      const zip = smoothPath([[-0.16, 0.08, -0.098], [-0.13, 0.19, -0.094], [0, 0.235, -0.09], [0.13, 0.19, -0.094], [0.16, 0.08, -0.098]], [0.008, 0.008, 0.008, 0.008, 0.008]);
      b.tube(zip.path, zip.radii, SLOT.metal, { segments: 6 });
      const carry = smoothPath([[-0.052, 0.342, 0], [-0.044, 0.386, 0], [0, 0.4, 0], [0.044, 0.386, 0], [0.052, 0.342, 0]], [0.012, 0.012, 0.012, 0.012, 0.012]);
      b.tube(carry.path, carry.radii, SLOT.dark, { segments: 8 });
      // A bottle in one side pocket.
      b.place([0.245, -0.2, 0], [0, 0, 0], () => {
        b.turned([[0.048, -0.1], [0.054, 0.02]], SLOT.deep, { segments: 20 });
        b.turned([[0.04, -0.08], [0.04, 0.09], [0.022, 0.112], [0.022, 0.13], [0, 0.132]], SLOT.metal, { segments: 18 });
      });
    });
  },

  wings(b) {
    for (const side of SIDES) {
      const feathers: [number, number, number][] = [[0.78, 0.29, 0.07], [0.44, 0.275, 0.066], [0.1, 0.24, 0.06], [-0.24, 0.19, 0.052], [-0.58, 0.14, 0.044]];
      feathers.forEach(([lean, long, half], i) => {
        const c = Math.cos(lean), s = Math.sin(lean);
        b.place([side * (0.1 + c * long * 0.94), -0.34 + s * long * 0.94, -0.2 - i * 0.006 - c * 0.02], [0, side * 0.16, side * lean], () => b.ball([0, 0, 0], [long, half, 0.017], SLOT.main, { rings: 14, segments: 26 }));
      });
      // Shorter ones over their roots.
      for (const [i, lean] of [0.62, 0.22, -0.2].entries()) {
        for (const z of [0.012, -0.014]) {
          b.place([side * (0.1 + Math.cos(lean) * 0.13), -0.34 + Math.sin(lean) * 0.13, -0.206 + z - i * 0.004], [0, side * 0.16, side * lean], () => b.ball([0, 0, 0], [0.13, 0.05, 0.013], SLOT.glow, { rings: 12, segments: 22 }));
        }
      }
    }
  },

  guitar(b) {
    sling(b, 1, SLOT.dark);
    // Its front faces out behind, its neck over the shoulder the strap is on.
    b.place([-0.05, -0.5, -0.262], [0, Math.PI, -0.62], () => {
      b.slab(guitarBody, 0.075, SLOT.main, { round: 0.012 });
      b.slab(disc(0.044, 28), 0.079, SLOT.dark, { round: 0.001 });
      b.place([0, -0.112, 0.004], [0, 0, 0], () => b.slab(boxOutline(0.044, 0.009, 0.004), 0.085, SLOT.dark, { round: 0.002 }));
      b.place([0, 0.335, 0.024], [0, 0, 0], () => b.slab(boxOutline(0.02, 0.225, 0.006), 0.034, SLOT.dark, { round: 0.006 }));
      b.place([0, 0.6, 0.02], [0, 0, 0], () => b.slab(boxOutline(0.034, 0.056, 0.012), 0.026, SLOT.main, { round: 0.006 }));
      for (const x of [-0.009, 0, 0.009]) b.tube([[x, -0.112, 0.05], [x, 0.1, 0.046], [x, 0.56, 0.045]], 0.0016, SLOT.metal, { segments: 5 });
      for (const side of SIDES) for (const y of [0.572, 0.6, 0.628]) b.ball([side * 0.042, y, 0.02], [0.0125, 0.0085, 0.0085], SLOT.metal, { rings: 6, segments: 8 });
      for (const y of [0.2, 0.28, 0.36, 0.44]) b.ball([0, y, 0.041], [0.005, 0.005, 0.0025], SLOT.snow, { rings: 5, segments: 8 });
    });
  },

  jetpack(b) {
    harness(b, SLOT.dark);
    b.place([0, -0.33, -0.21], [0, 0, 0], () => b.slab(boxOutline(0.11, 0.17, 0.03), 0.06, SLOT.dark));
    for (const side of SIDES) {
      b.place([side * 0.158, -0.3, -0.262], [0, 0, 0], () => {
        b.turned([[0, 0.318], [0.03, 0.3], [0.066, 0.252], [0.088, 0.19], [0.094, 0.13]], SLOT.glow, { segments: 28 });
        b.turned([[0.094, 0.13], [0.094, -0.2], [0.084, -0.24], [0.05, -0.262]], SLOT.main, { segments: 28 });
        for (const y of [0.13, -0.15]) b.ring([0, y, 0], [0.095, 0.095], 0.0085, SLOT.metal, { steps: 28, segments: 8 });
        b.turned([[0.046, -0.255], [0.052, -0.285], [0.076, -0.33]], SLOT.metal, { segments: 24 });
        b.turned([[0.062, -0.32], [0.056, -0.38], [0.03, -0.45], [0, -0.52]], SLOT.glow, { segments: 22 });
        // A fin on its outer side.
        b.place([side * 0.112, -0.13, 0], [0, 0, 0], () => b.slab(side > 0 ? [[-0.03, 0.09], [-0.03, -0.09], [0.05, -0.12], [0.055, -0.06]] : [[0.03, 0.09], [-0.055, -0.06], [-0.05, -0.12], [0.03, -0.09]], 0.02, SLOT.dark));
      });
    }
  },

  butterfly(b) {
    for (const side of SIDES) {
      wing(b, side, [0.03, -0.3, -0.19], -0.24, 1.44, 0.66, 0.42);
      wing(b, side, [0.03, -0.36, -0.19], -1.5, 0.02, 0.5, 0.5);
    }
    // Its own body, where the four meet.
    b.place([0, -0.33, -0.205], [0.08, 0, 0], () => b.ball([0, 0, 0], [0.03, 0.135, 0.03], SLOT.dark, { rings: 12, segments: 16 }));
  },

  shell(b) {
    harness(b, SLOT.dark);
    // Its dome points backwards.
    b.place([0, -0.45, -0.135], [-Math.PI / 2, 0, 0], () => {
      b.ball([0, 0, 0], [0.272, 0.2, 0.345], SLOT.main, { rings: 16, segments: 44, to: 0.5 });
      b.turned([[0, 0], [1, 0]].map(([r, y]) => [r * 0.27, y] as const), SLOT.wood, { segments: 44, squash: 0.342 / 0.27 });
      b.ring([0, 0.004, 0], [0.276, 0.35], 0.026, SLOT.deep, { steps: 52, segments: 10 });
      // Its plates: one in the middle and six round it.
      const plate = (x: number, z: number, r: number): void => {
        const y = 0.2 * Math.sqrt(Math.max(1 - (x / 0.272) ** 2 - (z / 0.345) ** 2, 0));
        const n = unit([x / 0.272 ** 2, y / 0.2 ** 2, z / 0.345 ** 2]);
        b.place([x, y - 0.006, z], [Math.atan2(n[2], n[1]), 0, -Math.asin(n[0])], () => b.ball([0, 0, 0], [r, 0.022, r], SLOT.deep, { rings: 6, segments: 6, to: 0.5 }));
      };
      plate(0, 0, 0.088);
      for (let i = 0; i < 6; i++) {
        const a = (TURN * i) / 6 + Math.PI / 6;
        plate(Math.cos(a) * 0.155, Math.sin(a) * 0.196, 0.076);
      }
    });
  },

  tail(b) {
    const path = smoothPath([[0, -0.8, -0.16], [0.09, -0.93, -0.27], [0.25, -0.96, -0.32], [0.4, -0.83, -0.31], [0.45, -0.62, -0.27], [0.4, -0.45, -0.24]], [0.03, 0.055, 0.088, 0.104, 0.082, 0.006], 7);
    const cut = Math.round(path.path.length * 0.74);
    b.tube(path.path.slice(0, cut + 1), path.radii.slice(0, cut + 1), SLOT.main, { segments: 20 });
    b.tube(path.path.slice(cut), path.radii.slice(cut), SLOT.snow, { segments: 20 });
  },

  surfboard(b) {
    sling(b, -1, SLOT.dark);
    const at = board(0.2, 0.86);
    b.place([0.02, -0.46, -0.262], [0, 0, -0.27], () => {
      b.slab(tall(Array.from({ length: 27 }, (_, i) => at(i / 26))), 0.044, SLOT.snow, { round: 0.016 });
      // A line down its middle and three bands across.
      b.slab(tall([[0.8, 0.006], [0.7, 0.011], [-0.7, 0.011], [-0.8, 0.006]]), 0.048, SLOT.main, { round: 0.001 });
      for (const [from, to, slot] of [[0.27, 0.4, SLOT.main], [0.415, 0.45, SLOT.deep], [0.465, 0.485, SLOT.glow]] as const) {
        const rows = Array.from({ length: 6 }, (_, i) => at(mix(from, to, i / 5)));
        const middle = (rows[0][0] + rows[5][0]) / 2;
        b.place([0, middle, 0], [0, 0, 0], () => b.slab(tall(rows.map(([y, half]) => [y - middle, half * 0.965] as const)), 0.0465, slot, { round: 0.001 }));
      }
      for (const x of [-0.055, 0.055]) b.place([x, -0.68, -0.05], [0, Math.PI / 2, 0], () => b.slab([[0.03, 0.05], [-0.045, -0.04], [0.03, -0.045]], 0.012, SLOT.dark));
    });
  },

  skis(b) {
    harness(b, SLOT.dark);
    for (const side of SIDES) {
      b.place([side * 0.02, -0.5, -0.24 - side * 0.018], [0, 0, side * 0.25], () => {
        b.slab(tall([[0.88, 0.004], [0.85, 0.026], [0.79, 0.042], [0.5, 0.037], [0, 0.033], [-0.6, 0.038], [-0.8, 0.036], [-0.83, 0.028]]), 0.02, SLOT.main, { round: 0.004 });
        b.place([0, 0.45, 0], [0, 0, 0], () => b.slab(boxOutline(0.036, 0.09, 0.004), 0.0225, SLOT.snow, { round: 0.001 }));
        b.place([0, 0.62, 0], [0, 0, 0], () => b.slab(boxOutline(0.037, 0.018, 0.004), 0.0225, SLOT.glow, { round: 0.001 }));
        b.place([0, -0.1, -0.014], [0, 0, 0], () => b.slab(boxOutline(0.034, 0.1, 0.012), 0.032, SLOT.dark));
      });
      // The poles, outside them.
      b.place([side * 0.05, -0.5, -0.205], [0, 0, side * 0.4], () => {
        b.tube([[0, -0.68, 0], [0, 0.6, 0]], 0.0085, SLOT.metal, { segments: 8 });
        b.tube([[0, 0.6, 0], [0, 0.72, 0]], [0.018, 0.021], SLOT.dark, { segments: 10 });
        b.ring([0, -0.62, 0], [0.04, 0.04], 0.006, SLOT.dark, { steps: 20, segments: 6 });
      });
    }
  },

  satchel(b) {
    sling(b, -1, SLOT.deep, 0.032);
    const x = 0.168, y = -0.73;
    b.place([x, y, bodyZ(0.13, y) + 0.052], [0, 0.34, -0.05], () => {
      b.slab(boxOutline(0.112, 0.086, 0.022), 0.07, SLOT.main, { round: 0.012 });
      // The flap, and its two buckles.
      b.place([0, 0.028, 0.006], [0, 0, 0], () => b.slab([[0.117, 0.064], [-0.117, 0.064], [-0.117, 0.0], [-0.09, -0.04], [0.09, -0.04], [0.117, 0.0]], 0.076, SLOT.deep, { round: 0.009 }));
      for (const side of SIDES) {
        b.place([side * 0.054, -0.006, 0.034], [0, 0, 0], () => b.slab(boxOutline(0.0105, 0.034, 0.004), 0.022, SLOT.main, { round: 0.003 }));
        b.place([side * 0.054, -0.022, 0.047], [0, 0, 0], () => b.slab(boxOutline(0.0145, 0.0115, 0.004), 0.008, SLOT.metal, { round: 0.002 }));
      }
    });
  },
};

// ── In the hand ────────────────────────────────────────────────────────────────────────────────

/** Directions spread evenly over a ball. */
const spread = (n: number): V3[] =>
  Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });

/**
 * How much larger than it was made each thing is held. The Buddy is mostly seen small, on a corner of
 * the desktop, and what is in its hand still has to be told apart there.
 */
const HELD: Readonly<Record<string, number>> = { balloon: 1, umbrella: 1, flag: 1, sign: 1, magnifier: 1.15, wand: 1.15, lantern: 1.15, flowers: 1.15 };
export const heldSize = (id: string): number => HELD[id] ?? 1.3;

/** The card it holds up in both hands: how far it goes to each side of the middle between them, over them and under, and how wide its frame is. */
const CARD = { wide: 0.44, over: 0.51, under: 0.08, round: 0.05, thick: 0.02, frame: 0.02 } as const;
const CARD_FACE = CARD.thick / 2 + 0.002;
/** Where on that card there is room for words, clear of the frame and of the hands at its lower corners. +y is up. */
export const CARD_WORDS = { x0: -0.355, x1: 0.355, y0: 0.03, y1: CARD.over - CARD.frame - 0.03, z: CARD_FACE + 0.002 } as const;

export const HANDS: Record<string, (b: MeshBuilder) => void> = {
  sign(b) {
    const { wide, over, under, round, thick, frame } = CARD, tall = (over + under) / 2, y = (over - under) / 2;
    b.place([0, y, 0], [0, 0, 0], () => b.slab(boxOutline(wide, tall, round, 7), thick, SLOT.main, { round: 0.005 }));
    // As white as paper is under a lamp: the light falls on it from above.
    b.place([0, y, CARD_FACE], [0, 0, 0], () => b.pane(boxOutline(wide - frame, tall - frame, round - frame * 0.6, 7), SLOT.snow, [0, 0.64, 0.77]));
  },

  magnifier(b) {
    // A lens of its own, with the cloud in the glass.
    b.tube([[0.01, -0.09, 0], [0.004, -0.02, 0], [-0.006, 0.09, 0], [-0.0105, 0.15, 0]], [0.0145, 0.0165, 0.0155, 0.012], SLOT.main, { segments: 14 });
    b.tube([[-0.0105, 0.148, 0], [-0.013, 0.178, 0]], [0.0135, 0.0115], SLOT.metal, { segments: 14 });
    b.place([-0.018, 0.268, 0], [Math.PI / 2, 0, 0], () => b.ring([0, 0, 0], [0.087, 0.087], 0.0125, SLOT.metal, { steps: 44, segments: 10 }));
    for (const way of [0, Math.PI]) b.place([-0.018, 0.268, 0], [0, way, 0], () => b.lens(0.082, 0.02, SLOT.cloudGlass));
  },

  mug(b) {
    b.turned([[0, 0.022], [0.046, 0.022], [0.054, 0.028], [0.058, 0.04], [0.058, 0.146], [0.0555, 0.151], [0.053, 0.146], [0.052, 0.12]], SLOT.main, { segments: 34 });
    b.turned([[0, 0.132], [0.053, 0.132]], SLOT.wood, { segments: 28 });
    const ear = smoothPath([[-0.055, 0.126, 0], [-0.09, 0.126, 0], [-0.104, 0.092, 0], [-0.088, 0.058, 0], [-0.055, 0.054, 0]], [0.0105, 0.0115, 0.0115, 0.0115, 0.0105]);
    b.tube(ear.path, ear.radii, SLOT.main, { segments: 10 });
    // The Lens ring on its side.
    b.place([0.01, 0.088, 0.0575], [Math.PI / 2, 0, 0], () => b.ring([0, 0, 0], [0.021, 0.021], 0.0042, SLOT.glow, { steps: 26, segments: 6 }));
    for (const [x, high, way] of [[-0.018, 0.1, 1], [0.019, 0.125, -1]] as const) {
      const wisp = smoothPath([[x, 0.158, 0], [x + way * 0.013, 0.158 + high * 0.3, 0.004], [x - way * 0.012, 0.158 + high * 0.65, 0], [x + way * 0.007, 0.158 + high, 0]], [0.0035, 0.0078, 0.0068, 0.001], 6);
      b.tube(wisp.path, wisp.radii, SLOT.mist, { segments: 8 });
    }
  },

  balloon(b) {
    const cord = smoothPath([[0.004, -0.09, 0], [0.002, 0.1, 0], [-0.022, 0.4, 0], [-0.048, 0.762, 0]], [0.0035, 0.0035, 0.0035, 0.0035], 8);
    b.tube(cord.path, cord.radii, SLOT.metal, { segments: 6 });
    b.place([-0.05, 0.93, 0], [0, 0, 0.04], () => {
      b.turned([[0.017, -0.166], [0.0085, -0.15], [0.02, -0.138]], SLOT.shine, { segments: 16 });
      // Round at the top, drawn in towards the knot.
      b.turned(Array.from({ length: 23 }, (_, i) => {
        const a = Math.PI * (1 - i / 22), y = Math.cos(a);
        return [0.122 * Math.sin(a) * (1 + 0.1 * y), 0.146 * y] as const;
      }), SLOT.shine, { segments: 34 });
    });
  },

  wand(b) {
    // For Lens Magic: a star on a stick, with the light it throws and three sparks.
    const up: V3 = [-0.3746, 0.9272, 0];
    const on = (t: number): V3 => [up[0] * t, up[1] * t, 0];
    b.tube([on(-0.1), on(0.31)], [0.0105, 0.0078], SLOT.dark, { segments: 12 });
    b.tube([on(-0.104), on(-0.07)], [0.0125, 0.0118], SLOT.metal, { segments: 12 });
    const tip = on(0.35);
    b.place(tip, [0, 0.25, 0.2], () => b.slab(starOutline(0.063, 0.48), 0.022, SLOT.glow, { round: 0.007 }));
    for (const [x, y, r] of [[0.092, 0.05, 0.018], [-0.09, 0.03, 0.014], [0.05, -0.085, 0.012]] as const) b.place([tip[0] + x, tip[1] + y, 0.02], [0, 0, r * 30], () => b.slab(starOutline(r, 0.42), 0.006, SLOT.glow, { round: 0.002 }));
    b.ball(tip, [0.15, 0.15, 0.15], SLOT.halo, { rings: 16, segments: 26 });
  },

  lantern(b) {
    const y = -0.205;
    b.place([0, -0.092, 0], [Math.PI / 2, 0, 0], () => b.ring([0, 0, 0], [0.046, 0.046], 0.0058, SLOT.metal, { steps: 30, segments: 8 }));
    b.turned([[0, y + 0.105], [0.012, y + 0.1], [0.018, y + 0.084], [0.05, y + 0.062], [0.053, y + 0.052], [0, y + 0.05]], SLOT.main, { segments: 28 });
    b.turned([[0, y - 0.052], [0.05, y - 0.052], [0.053, y - 0.066], [0.046, y - 0.076], [0, y - 0.076]], SLOT.main, { segments: 28 });
    for (let i = 0; i < 4; i++) {
      const a = (TURN * (i + 0.5)) / 4;
      b.tube([[Math.cos(a) * 0.045, y - 0.056, Math.sin(a) * 0.045], [Math.cos(a) * 0.045, y + 0.056, Math.sin(a) * 0.045]], 0.0046, SLOT.metal, { segments: 6 });
    }
    // The flame, then the glass round it, then its light.
    b.turned([[0, y - 0.042], [0.0185, y - 0.026], [0.02, y - 0.008], [0.0095, y + 0.022], [0, y + 0.04]], SLOT.glow, { segments: 18 });
    b.turned([[0.04, y - 0.05], [0.04, y + 0.05]], SLOT.clearGlass, { segments: 26 });
    b.ball([0, y, 0], [0.2, 0.2, 0.2], SLOT.halo, { rings: 16, segments: 28 });
  },

  book(b) {
    b.place([0.012, 0.105, 0], [0, 0.1, 0.03], () => {
      for (const z of [-0.02, 0.02]) b.place([0, 0, z], [0, 0, 0], () => b.slab(boxOutline(0.08, 0.106, 0.009), 0.008, SLOT.main, { round: 0.003 }));
      b.place([0.003, 0, 0], [0, 0, 0], () => b.slab(boxOutline(0.074, 0.099, 0.003, 2), 0.034, SLOT.snow, { round: 0.001 }));
      b.tube([[-0.08, -0.104, 0], [-0.08, 0.104, 0]], 0.0235, SLOT.main, { segments: 14 });
      // The Lens ring on its cover, and a ribbon to keep the place.
      b.place([0.006, 0.018, 0.0245], [Math.PI / 2, 0, 0], () => b.ring([0, 0, 0], [0.027, 0.027], 0.0048, SLOT.metal, { steps: 30, segments: 6 }));
      b.place([0.046, -0.112, 0], [0, 0, 0], () => b.slab(boxOutline(0.007, 0.022, 0.001, 2), 0.004, SLOT.glow, { round: 0.001 }));
    });
  },

  phone(b) {
    b.place([0.004, 0.098, 0.012], [-0.08, 0.1, 0.06], () => {
      b.slab(boxOutline(0.058, 0.112, 0.016), 0.018, SLOT.dark, { round: 0.005 });
      b.place([0, 0, 0.0035], [0, 0, 0], () => b.slab(boxOutline(0.05, 0.102, 0.012), 0.014, SLOT.glow, { round: 0.001 }));
      // What is on it: a picture, and a row of keys.
      b.place([0, 0.034, 0.005], [0, 0, 0], () => b.slab(boxOutline(0.038, 0.044, 0.008), 0.014, SLOT.main, { round: 0.001 }));
      for (const x of [-0.025, 0, 0.025]) b.ball([x, -0.062, 0.012], [0.0095, 0.0095, 0.002], SLOT.main, { rings: 6, segments: 14 });
      // Its camera, behind.
      b.place([-0.03, 0.08, -0.008], [0, 0, 0], () => b.slab(boxOutline(0.018, 0.022, 0.007), 0.012, SLOT.metal));
    });
  },

  brush(b) {
    b.place([0, 0, 0], [0, 0, 0.36], () => {
      const handle = smoothPath([[0, -0.14, 0], [0, -0.04, 0], [0, 0.07, 0], [0, 0.17, 0]], [0.0045, 0.0125, 0.0135, 0.0095], 6);
      b.tube(handle.path, handle.radii, SLOT.wood, { segments: 12 });
      b.turned([[0.011, 0.165], [0.0185, 0.185], [0.0205, 0.232]], SLOT.metal, { segments: 16 });
      b.turned([[0.02, 0.23], [0.03, 0.262], [0.027, 0.3], [0.012, 0.335], [0, 0.352]], SLOT.main, { segments: 18, squash: 0.75 });
    });
  },

  microphone(b) {
    b.place([0, 0, 0], [-0.1, 0, -0.62], () => {
      b.tube([[0, -0.115, 0], [0, -0.1, 0], [0, 0.07, 0], [0, 0.092, 0]], [0.0145, 0.0165, 0.0215, 0.026], SLOT.dark, { segments: 16 });
      b.turned([[0.0275, 0.088], [0.0315, 0.093], [0.0315, 0.103], [0.0275, 0.108]], SLOT.main, { segments: 22 });
      b.ball([0, 0.132, 0], [0.041, 0.043, 0.041], SLOT.metal, { rings: 14, segments: 22 });
      for (const tilt of [-0.55, 0.55]) b.place([0, 0.132, 0], [tilt, 0, tilt], () => b.ring([0, 0, 0], [0.0415, 0.0415], 0.0026, SLOT.dark, { steps: 26, segments: 5 }));
      b.ball([0, 0.03, 0.0195], [0.006, 0.012, 0.005], SLOT.glow, { rings: 6, segments: 8 });
    });
  },

  umbrella(b) {
    b.place([0, 0, 0], [0, 0, -0.17], () => {
      b.tube([[0, -0.13, 0], [0, 0.74, 0]], 0.0085, SLOT.metal, { segments: 8 });
      const grip = smoothPath([[0, -0.03, 0], [0, -0.13, 0], [0.012, -0.172, 0], [0.042, -0.184, 0], [0.066, -0.16, 0], [0.068, -0.13, 0]], [0.0125, 0.0135, 0.0135, 0.0135, 0.0135, 0.011], 6);
      b.tube(grip.path, grip.radii, SLOT.dark, { segments: 10 });
      const top = 0.72, r = 0.42, high = 0.2, ribs = 8;
      for (let i = 0; i < ribs; i++) {
        b.sheet(10, 8, (u, v) => {
          const a = (TURN * (i + v)) / ribs;
          // Each panel sags between its ribs, and its edge runs in towards the middle there.
          const sag = Math.sin(Math.PI * v), far = r * Math.sin((Math.PI / 2) * u) * (1 - 0.06 * sag * u);
          return [Math.cos(a) * far, top - high * (1 - Math.cos((Math.PI / 2) * u)) - 0.014 * sag * u, Math.sin(a) * far];
        }, i % 2 ? SLOT.main : SLOT.snow);
        const a = (TURN * i) / ribs;
        b.ball([Math.cos(a) * r, top - high, Math.sin(a) * r], [0.011, 0.011, 0.011], SLOT.metal, { rings: 6, segments: 8 });
      }
      b.tube([[0, top - 0.005, 0], [0, top + 0.05, 0]], [0.012, 0.004], SLOT.metal, { segments: 8 });
    });
  },

  flag(b) {
    b.tube([[0, -0.15, 0], [0, 0.62, 0]], 0.0105, SLOT.wood, { segments: 10 });
    b.ball([0, 0.632, 0], [0.021, 0.021, 0.021], SLOT.metal, { rings: 8, segments: 12 });
    const cloth = (u: number, v: number, lift = 0): V3 => [-0.006 - 0.34 * u, 0.6 - 0.235 * v - 0.03 * u + 0.012 * Math.sin(u * 6), 0.034 * Math.sin(u * 7.2 + v * 0.9) * Math.min(1, u * 2.4) + lift];
    b.sheet(24, 6, (u, v) => cloth(u, v), SLOT.main);
    // A star in the middle, on both sides of the cloth.
    for (const lift of [0.0035, -0.0035]) {
      const star = starOutline(0.066, 0.46).map(([x, y]) => cloth(0.5 - x / 0.34, 0.5 - y / 0.235, lift));
      b.fan(cloth(0.5, 0.5, lift), star, SLOT.snow);
    }
  },

  gift(b) {
    b.place([0.006, 0.098, 0], [0.12, 0.38, 0], () => {
      b.slab(boxOutline(0.074, 0.062, 0.006, 3), 0.148, SLOT.main, { round: 0.005 });
      b.place([0, 0.058, 0], [0, 0, 0], () => b.slab(boxOutline(0.081, 0.019, 0.005, 3), 0.162, SLOT.main, { round: 0.005 }));
      // The ribbon, both ways round.
      b.slab(boxOutline(0.0135, 0.0785, 0.003, 2), 0.166, SLOT.metal, { round: 0.001 });
      b.place([0, 0, 0], [0, Math.PI / 2, 0], () => b.slab(boxOutline(0.0135, 0.0785, 0.003, 2), 0.166, SLOT.metal, { round: 0.001 }));
      for (const side of SIDES) b.place([side * 0.036, 0.1, 0.004], [0.2, 0, side * 0.5], () => b.ball([0, 0, 0], [0.037, 0.0215, 0.015], SLOT.metal, { rings: 8, segments: 16 }));
      b.ball([0, 0.091, 0.006], [0.0145, 0.0145, 0.0145], SLOT.metal, { rings: 8, segments: 12 });
    });
  },

  sparkler(b) {
    b.tube([[0.012, -0.1, 0], [-0.03, 0.17, 0.01]], 0.0052, SLOT.metal, { segments: 8 });
    b.place([-0.036, 0.21, 0.012], [0.2, 0, 0.1], () => {
      b.ball([0, 0, 0], [0.019, 0.019, 0.019], SLOT.glow, { rings: 8, segments: 12 });
      spread(26).forEach((d, i) => {
        const near = 0.026, far = [0.1, 0.07, 0.125, 0.084][i % 4];
        b.tube([[d[0] * near, d[1] * near, d[2] * near], [d[0] * far, d[1] * far, d[2] * far]], [0.0034, 0.0012], SLOT.glow, { segments: 5 });
        if (i % 2 === 0) b.ball([d[0] * (far + 0.012), d[1] * (far + 0.012), d[2] * (far + 0.012)], [0.0062, 0.0062, 0.0062], i % 4 ? SLOT.glow : SLOT.main, { rings: 5, segments: 7 });
      });
    });
  },

  icecream(b) {
    b.turned([[0, -0.115], [0.012, -0.1], [0.05, 0.058], [0.052, 0.066]], SLOT.wood, { segments: 22 });
    // Its waffle: two lines round and four down.
    for (const y of [-0.03, 0.02]) b.ring([0, y, 0], [0.013 + ((y + 0.1) / 0.158) * 0.0375, 0.013 + ((y + 0.1) / 0.158) * 0.0375], 0.0024, SLOT.deep, { steps: 20, segments: 5 });
    b.ball([0, 0.1, 0], [0.06, 0.054, 0.06], SLOT.main, { rings: 14, segments: 24 });
    for (let i = 0; i < 9; i++) {
      const a = (TURN * i) / 9;
      b.ball([Math.cos(a) * 0.048, 0.071 - 0.006 * (i % 2), Math.sin(a) * 0.048], [0.0175, 0.015 + 0.005 * (i % 3), 0.0175], SLOT.main, { rings: 7, segments: 10 });
    }
    b.ball([0.004, 0.166, 0], [0.047, 0.043, 0.047], SLOT.snow, { rings: 12, segments: 20 });
    b.ball([0.01, 0.213, 0.004], [0.0165, 0.0165, 0.0165], SLOT.glow, { rings: 8, segments: 12 });
    b.tube([[0.028, 0.17, 0.018], [0.06, 0.262, 0.03]], 0.0085, SLOT.wood, { segments: 8 });
  },

  flowers(b) {
    b.place([0, 0, 0], [-0.1, 0, 0.14], () => {
      // The paper they are wrapped in, open at the front.
      b.turned([[0.016, -0.125], [0.02, -0.06], [0.044, 0.02], [0.082, 0.098]], SLOT.snow, { segments: 26 });
      b.ring([0, -0.012, 0], [0.0345, 0.0345], 0.007, SLOT.main, { steps: 24, segments: 8 });
      const heads: [number, number, number, number, number][] = [
        [0, 0.158, 0.045, 0.05, SLOT.main], [-0.062, 0.126, 0.05, 0.044, SLOT.glow], [0.064, 0.13, 0.04, 0.046, SLOT.glow],
        [-0.036, 0.186, -0.005, 0.044, SLOT.snow], [0.042, 0.19, -0.01, 0.045, SLOT.main], [0.004, 0.106, 0.082, 0.04, SLOT.snow], [0, 0.222, -0.03, 0.04, SLOT.glow],
      ];
      for (const [x, y, z, r, slot] of heads) {
        b.tube([[x * 0.2, 0.02, z * 0.2], [x * 0.8, y - 0.03, z * 0.7]], 0.0042, SLOT.leaf, { segments: 6 });
        b.place([x, y, z], [-0.35 + (0.15 - y) * 1.5, x * 6, 0], () => flower(b, r, slot, slot === SLOT.glow ? SLOT.main : SLOT.metal));
      }
      for (const [x, y, lean] of [[-0.082, 0.17, 0.7], [0.085, 0.176, -0.7], [-0.025, 0.24, 0.2], [0.05, 0.242, -0.3]] as const) {
        b.place([x, y, -0.01], [-0.2, 0, lean], () => b.ball([0, 0, 0], [0.0155, 0.046, 0.006], SLOT.leaf, { rings: 8, segments: 10 }));
      }
    });
  },

  pumpkin(b) {
    // A bucket in the shape of one: it hangs from the hand by its handle.
    const y = -0.21;
    const arc = Array.from({ length: 17 }, (_, i): V3 => {
      const a = Math.PI * (i / 16);
      return [Math.cos(a) * 0.09, y + 0.05 + Math.sin(a) * 0.168, 0];
    });
    b.tube(arc, 0.0068, SLOT.dark, { segments: 8 });
    for (let i = 0; i < 10; i++) {
      const a = (TURN * (i + 0.5)) / 10;
      b.ball([Math.cos(a) * 0.055, y, Math.sin(a) * 0.055], [0.058, 0.087, 0.058], SLOT.main, { rings: 12, segments: 14 });
    }
    b.tube([[0, y + 0.07, 0], [0.004, y + 0.098, 0], [0.018, y + 0.116, 0]], [0.018, 0.0125, 0.0115], SLOT.leaf, { segments: 8 });
    // Its face, lit from inside.
    const on = (x: number, up: number): V3 => [x, y + up, 0.108 * Math.sqrt(Math.max(1 - (x / 0.115) ** 2 - (up / 0.098) ** 2, 0)) + 0.006];
    const cut = (points: readonly (readonly [number, number])[]): void => {
      const middle: [number, number] = [points.reduce((s, p) => s + p[0], 0) / points.length, points.reduce((s, p) => s + p[1], 0) / points.length];
      b.fan(on(...middle), points.map(([x, up]) => on(x, up)), SLOT.glow);
    };
    for (const side of SIDES) cut(side > 0 ? [[0.054, 0.012], [0.034, 0.045], [0.016, 0.01]] : [[-0.016, 0.01], [-0.034, 0.045], [-0.054, 0.012]]);
    cut([[0.0085, -0.01], [0, 0.006], [-0.0085, -0.01]]);
    // A wide grin with two teeth, in five pieces.
    const grin = [-0.062, -0.034, -0.012, 0.012, 0.034, 0.062];
    const lipTop = (x: number): number => -0.022 - 0.014 * (1 - (x / 0.062) ** 2), lipLow = (x: number): number => -0.022 - 0.046 * (1 - (x / 0.062) ** 2);
    for (let i = 0; i < 5; i++) {
      const l = grin[i], r = grin[i + 1], tooth = i === 1 ? 0.011 : i === 3 ? -0.011 : 0;
      const top = (x: number): number => lipTop(x) - (tooth > 0 ? tooth : 0), low = (x: number): number => lipLow(x) + (tooth < 0 ? -tooth : 0);
      const m = (l + r) / 2;
      cut([[r, low(r)], [r, top(r)], [m, top(m)], [l, top(l)], [l, low(l)], [m, low(m)]]);
    }
  },

  globe(b) {
    const y = 0.026;
    b.turned([[0, y - 0.008], [0.076, y - 0.008], [0.079, y + 0.002], [0.07, y + 0.026], [0.058, y + 0.036]], SLOT.main, { segments: 32 });
    b.ring([0, y + 0.034, 0], [0.0595, 0.0595], 0.0062, SLOT.metal, { steps: 32, segments: 8 });
    const c = y + 0.108;
    // Inside: snow on the ground, a tree and a few flakes.
    b.ball([0, y + 0.036, 0], [0.06, 0.026, 0.06], SLOT.snow, { rings: 8, segments: 24, to: 0.5 });
    b.tube([[0, y + 0.05, 0], [0, y + 0.075, 0]], 0.0062, SLOT.wood, { segments: 8 });
    for (const [low, r, h] of [[0.068, 0.036, 0.042], [0.09, 0.029, 0.038], [0.111, 0.021, 0.034]] as const) b.turned([[r, y + low], [0, y + low + h]], SLOT.leaf, { segments: 18 });
    b.ball([0, y + 0.149, 0], [0.007, 0.007, 0.007], SLOT.glow, { rings: 6, segments: 8 });
    spread(16).forEach((d, i) => {
      const far = 0.045 + 0.022 * ((i * 7) % 5) / 5;
      if (d[1] > -0.35) b.ball([d[0] * far, c + d[1] * far, d[2] * far], [0.0036, 0.0036, 0.0036], SLOT.snow, { rings: 5, segments: 6 });
    });
    // The glass goes on last, so what is inside is already drawn.
    b.ball([0, c, 0], [0.084, 0.084, 0.084], SLOT.clearGlass, { rings: 20, segments: 32, to: 0.86 });
  },

  trophy(b) {
    // Held by its stem, so the cup stands clear of the hand.
    b.place([0, 0.05, 0], [0, 0, 0], () => {
      b.place([0, -0.118, 0], [0, 0, 0], () => b.slab(boxOutline(0.046, 0.019, 0.004, 3), 0.092, SLOT.dark, { round: 0.004 }));
      b.turned([[0.034, -0.1], [0.022, -0.086], [0.0125, -0.06], [0.0115, 0.02], [0.02, 0.042], [0.052, 0.07], [0.071, 0.112], [0.077, 0.162], [0.081, 0.17], [0.074, 0.17], [0.066, 0.12], [0, 0.09]], SLOT.shine, { segments: 32 });
      for (const side of SIDES) {
        const ear = smoothPath([[side * 0.074, 0.15, 0], [side * 0.115, 0.152, 0], [side * 0.118, 0.11, 0], [side * 0.086, 0.078, 0], [side * 0.056, 0.074, 0]], [0.0078, 0.0085, 0.0085, 0.0078, 0.0065], 5);
        b.tube(ear.path, ear.radii, SLOT.shine, { segments: 8 });
      }
      b.place([0, 0.124, 0.069], [0.2, 0, 0], () => b.slab(starOutline(0.027, 0.48), 0.009, SLOT.glow, { round: 0.002 }));
    });
  },

  controller(b) {
    b.place([0.03, 0.086, 0.02], [-0.32, 0.1, 0.06], () => {
      b.slab(tall([[0.046, 0.05], [0.045, 0.078], [0.03, 0.096], [0.004, 0.1], [-0.02, 0.094], [-0.03, 0.06]]), 0.046, SLOT.main, { round: 0.014 });
      for (const side of SIDES) b.place([side * 0.082, -0.03, -0.002], [0, 0, side * 0.35], () => b.ball([0, 0, 0], [0.028, 0.056, 0.027], SLOT.main, { rings: 12, segments: 18 }));
      for (const [x, y] of [[-0.038, -0.012], [0.032, -0.012]] as const) {
        b.ball([x, y, 0.026], [0.0165, 0.0165, 0.012], SLOT.dark, { rings: 8, segments: 14 });
      }
      b.place([-0.068, 0.02, 0.022], [0, 0, 0], () => {
        b.slab(boxOutline(0.0055, 0.0165, 0.002, 2), 0.012, SLOT.dark, { round: 0.001 });
        b.slab(boxOutline(0.0165, 0.0055, 0.002, 2), 0.012, SLOT.dark, { round: 0.001 });
      });
      for (let i = 0; i < 4; i++) {
        const a = (TURN * i) / 4;
        b.ball([0.068 + Math.cos(a) * 0.0145, 0.02 + Math.sin(a) * 0.0145, 0.025], [0.0062, 0.0062, 0.0045], SLOT.glow, { rings: 6, segments: 10 });
      }
      b.ball([0, 0.024, 0.024], [0.0085, 0.0085, 0.003], SLOT.glow, { rings: 6, segments: 12 });
    });
  },

  teddy(b) {
    b.place([0.03, 0.062, 0.01], [-0.06, 0.22, -0.12], () => {
      b.ball([0, 0, 0], [0.066, 0.074, 0.058], SLOT.main, { rings: 14, segments: 22 });
      b.ball([0, -0.004, 0.026], [0.044, 0.05, 0.036], SLOT.snow, { rings: 12, segments: 18 });
      b.ball([0, 0.112, 0.004], [0.062, 0.056, 0.055], SLOT.main, { rings: 14, segments: 22 });
      b.ball([0, 0.1, 0.044], [0.028, 0.021, 0.021], SLOT.snow, { rings: 8, segments: 14 });
      b.ball([0, 0.108, 0.064], [0.0095, 0.0068, 0.0055], SLOT.dark, { rings: 6, segments: 10 });
      for (const side of SIDES) {
        b.ball([side * 0.047, 0.158, 0], [0.0225, 0.0225, 0.0135], SLOT.main, { rings: 8, segments: 14 });
        b.ball([side * 0.047, 0.157, 0.0085], [0.0125, 0.0125, 0.0075], SLOT.snow, { rings: 6, segments: 10 });
        b.ball([side * 0.0225, 0.123, 0.05], [0.0062, 0.0072, 0.005], SLOT.dark, { rings: 6, segments: 8 });
        b.place([side * 0.066, 0.034, 0.022], [0.5, 0, side * 0.75], () => b.ball([0, 0, 0], [0.021, 0.039, 0.021], SLOT.main, { rings: 10, segments: 14 }));
        b.place([side * 0.043, -0.062, 0.036], [1.1, 0, side * 0.25], () => b.ball([0, 0, 0], [0.0255, 0.042, 0.0255], SLOT.main, { rings: 10, segments: 14 }));
        b.ball([side * 0.052, -0.076, 0.077], [0.0165, 0.0165, 0.008], SLOT.snow, { rings: 6, segments: 12 });
      }
      // A bow at its neck.
      for (const side of SIDES) b.place([side * 0.019, 0.064, 0.052], [0, 0, side * 0.35], () => b.ball([0, 0, 0], [0.0185, 0.0115, 0.0075], SLOT.glow, { rings: 6, segments: 10 }));
      b.ball([0, 0.064, 0.056], [0.0072, 0.0072, 0.0072], SLOT.glow, { rings: 6, segments: 8 });
    });
  },

  cane(b) {
    const path: V3[] = [];
    for (let i = 0; i <= 18; i++) path.push([0.02, -0.13 + (0.33 * i) / 18, 0]);
    for (let i = 1; i <= 16; i++) {
      const a = (Math.PI * 1.08 * i) / 16;
      path.push([0.02 - 0.052 + Math.cos(a) * 0.052, 0.2 + Math.sin(a) * 0.052, 0]);
    }
    // Its stripes wind round it: each strip of the tube takes its colour by how far round and along it is.
    const n = path.length - 1, twist = 11;
    const at = (u: number, v: number): V3 => {
      const k = u * n, i = Math.min(n - 1, Math.floor(k)), f = k - i;
      const p: V3 = [mix(path[i][0], path[i + 1][0], f), mix(path[i][1], path[i + 1][1], f), 0];
      const t = unit([path[Math.min(n, i + 2)][0] - path[Math.max(0, i - 1)][0], path[Math.min(n, i + 2)][1] - path[Math.max(0, i - 1)][1], 0]);
      const a = TURN * v + u * twist, r = 0.0155 * Math.min(1, 12 * Math.min(u, 1 - u) + 0.25);
      return [p[0] - t[1] * Math.cos(a) * r, p[1] + t[0] * Math.cos(a) * r, Math.sin(a) * r];
    };
    for (let s = 0; s < 4; s++) b.sheet(54, 5, (u, v) => at(u, (s + v) / 4), s % 2 ? SLOT.snow : SLOT.main);
  },

  popcorn(b) {
    const low = 0.012, high = 0.148;
    for (let i = 0; i < 14; i++) {
      b.sheet(4, 3, (u, v) => {
        const a = (TURN * (i + v)) / 14, r = mix(0.052, 0.073, u);
        return [Math.cos(a) * r, mix(low, high, u), Math.sin(a) * r];
      }, i % 2 ? SLOT.main : SLOT.snow);
    }
    b.turned([[0, low], [0.052, low]], SLOT.main, { segments: 28 });
    b.ring([0, high, 0], [0.0735, 0.0735], 0.0042, SLOT.snow, { steps: 30, segments: 6 });
    const corn: [number, number, number][] = [[0, 0.186, 0.012]];
    for (let i = 0; i < 6; i++) corn.push([Math.cos(i * 1.047 + 0.3) * 0.034, 0.172 + 0.007 * (i % 2), Math.sin(i * 1.047 + 0.3) * 0.034]);
    for (let i = 0; i < 11; i++) corn.push([Math.cos(i * 0.571) * 0.06, 0.153 + 0.006 * (i % 3), Math.sin(i * 0.571) * 0.06]);
    corn.forEach(([x, y, z], i) => {
      b.ball([x, y, z], [0.0175, 0.016, 0.0175], SLOT.snow, { rings: 7, segments: 9 });
      b.ball([x + 0.009 * Math.cos(i * 2), y + 0.008, z + 0.009 * Math.sin(i * 2)], [0.0115, 0.0105, 0.0115], i % 3 ? SLOT.snow : SLOT.glow, { rings: 6, segments: 8 });
    });
    b.ball([-0.03, 0.222, 0.02], [0.0135, 0.0125, 0.0135], SLOT.snow, { rings: 7, segments: 9 });
  },

  pencil(b) {
    b.place([0, 0, 0], [0, 0, 0.3], () => {
      // Six sides, as a pencil has.
      b.turned([[0.021, -0.13], [0.021, 0.18]], SLOT.main, { segments: 6 });
      b.turned([[0.0215, -0.165], [0.0225, -0.15], [0.0225, -0.13]], SLOT.metal, { segments: 18 });
      b.turned([[0, -0.196], [0.017, -0.192], [0.0205, -0.178], [0.0205, -0.163]], SLOT.glow, { segments: 18 });
      b.turned([[0.021, 0.18], [0.0075, 0.238]], SLOT.wood, { segments: 18 });
      b.turned([[0.0076, 0.2375], [0, 0.262]], SLOT.dark, { segments: 12 });
    });
  },

  coconut(b) {
    const y = 0.072;
    b.ball([0, y, 0], [0.081, 0.076, 0.081], SLOT.wood, { rings: 16, segments: 30, from: 0.3 });
    const r = 0.081 * Math.sin(Math.PI * 0.3), top = y + 0.076 * Math.cos(Math.PI * 0.3);
    b.ring([0, top, 0], [r - 0.004, r - 0.004], 0.0085, SLOT.snow, { steps: 32, segments: 8 });
    b.turned([[0, top - 0.004], [r, top - 0.004]], SLOT.glow, { segments: 28 });
    // A straw, and a paper umbrella.
    b.tube([[0.014, top - 0.02, 0.01], [0.034, top + 0.09, 0.012], [0.062, top + 0.112, 0.012]], 0.0066, SLOT.main, { segments: 8 });
    b.place([-0.026, top + 0.02, 0.02], [0.18, 0, 0.42], () => {
      b.tube([[0, -0.04, 0], [0, 0.092, 0]], 0.0032, SLOT.wood, { segments: 6 });
      for (let i = 0; i < 8; i++) {
        b.sheet(3, 3, (u, v) => {
          const a = (TURN * (i + v)) / 8, far = 0.064 * u;
          return [Math.cos(a) * far, 0.092 - 0.03 * u * u, Math.sin(a) * far];
        }, i % 2 ? SLOT.main : SLOT.snow);
      }
    });
  },
};

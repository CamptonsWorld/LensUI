// Lens Buddy: what it wears on its face, each a small mesh built on the skin (render/fit.ts). Hair
// falls over it, so it is the same under any hair.
//
// Head space: +y up, +z towards the viewer, +x to the viewer's right.
import { HEAD, type V3 } from "./head";
import { TURN, type Fit } from "./fit";
import { SLOT, boxOutline, heartOutline, smoothPath, starOutline, type Outline } from "./mesh";

const SIDES = [-1, 1] as const;
/** Where a lens has its middle: a hair outside the eye, so a pair reads as sitting on the face. */
const LENS_X = HEAD.eyeX + 0.006;
const LENS_Y = HEAD.eyeY - 0.004;
/** Where the mouth is (render/shaders.ts `mouthAt`). */
const MOUTH_Y = HEAD.eyeY - 0.135;

const oval = (rx: number, ry: number, steps = 28): Outline => Array.from({ length: steps }, (_, i) => [Math.cos((TURN * i) / steps) * rx, Math.sin((TURN * i) / steps) * ry] as const);

interface Lenses {
  /** One lens's edge. The other is its mirror image. */
  shape: Outline;
  /** How far a lens reaches from its middle to its sides. */
  wide: number;
  frame: number;
  thick: number;
  glass: number;
  /** Which eyes have one: both, or only the right. */
  eyes?: readonly number[];
}

/** One lens or two, on their frame. Returns how far forward they are. */
function lenses({ b, faceZ }: Fit, { shape, wide, frame, thick, glass, eyes = SIDES }: Lenses): { z: number; glassOn: () => void } {
  const z = faceZ(HEAD.eyeX, LENS_Y) + 0.045;
  for (const side of eyes) {
    // The frame wraps round the face a little, further at its outer side.
    b.tube(shape.map(([x, y]): V3 => [side * LENS_X + x * side, LENS_Y + y, z - 0.03 * Math.abs((x / wide) * 0.5 + 0.5)]), thick, frame, { segments: 8, closed: true });
  }
  return {
    z,
    glassOn() {
      for (const side of eyes) b.place([side * LENS_X, LENS_Y, z - 0.012], [0, 0, 0], () => b.pane(side > 0 ? shape : shape.map(([x, y]) => [-x, y] as const).reverse(), glass));
    },
  };
}

/** A pair of glasses: two lenses, the bridge, and an arm back to each ear. */
function pair(t: Fit, o: Omit<Lenses, "eyes">, arm = 0.02): void {
  const { b, bare } = t;
  const { z, glassOn } = lenses(t, o);
  const inner = LENS_X - o.wide;
  b.tube([[-inner, LENS_Y + 0.03, z], [0, LENS_Y + 0.05, z + 0.012], [inner, LENS_Y + 0.03, z]], 0.011, o.frame, { segments: 8 });
  for (const side of SIDES) {
    const ear = bare([side, 0.02, 0.02], 0.012);
    b.tube([[side * (LENS_X + o.wide), LENS_Y + arm, z - 0.03], [side * (Math.abs(ear[0]) + 0.004), LENS_Y + 0.03, (z + ear[2]) / 2], ear], 0.0095, o.frame, { segments: 8 });
  }
  // The glass goes on last, so what is behind it is already drawn.
  glassOn();
}

/** A band round the face from ear to ear, between two heights, standing off it by `lift`. `u` runs down and `v` across. */
function band({ b, bare }: Fit, top: number, bottom: number, reach: number, lift: number, slot: number, narrow = 0): V3[][] {
  const edge = (v: number, y: number): V3 => {
    const a = -reach + 2 * reach * v;
    // It gets lower towards the ears.
    const close = 1 - narrow * (a / reach) ** 2;
    const mid = (top + bottom) / 2;
    return bare([Math.sin(a), (mid + (y - mid) * close + 0.02) * 2.1, Math.cos(a)], lift);
  };
  b.sheet(8, 40, (u, v) => {
    const p = edge(v, top + (bottom - top) * u);
    // Full in the middle of its height, as a visor bows out.
    const out = 1 + 0.035 * Math.sin(Math.PI * u);
    return [p[0] * out, p[1], p[2] * out];
  }, slot);
  return [top, bottom].map((y) => Array.from({ length: 33 }, (_, i) => edge(i / 32, y)));
}

export const FACES: Record<string, (t: Fit) => void> = {
  glasses: (t) => pair(t, { shape: oval(0.104, 0.104), wide: 0.104, frame: SLOT.dark, thick: 0.0115, glass: SLOT.clearGlass }),

  shades: (t) => pair(t, { shape: oval(0.112, 0.086), wide: 0.112, frame: SLOT.dark, thick: 0.013, glass: SLOT.darkGlass }),

  monocle(t) {
    const { b, bare } = t;
    const { z, glassOn } = lenses(t, { shape: oval(0.104, 0.104), wide: 0.104, frame: SLOT.metal, thick: 0.0115, glass: SLOT.clearGlass, eyes: [1] });
    // A fine chain from the rim down to the jaw.
    const x = LENS_X + 0.104;
    b.tube([[x, LENS_Y - 0.03, z - 0.03], [x + 0.05, LENS_Y - 0.2, z - 0.08], [x + 0.02, LENS_Y - 0.34, z - 0.12], bare([0.62, -0.72, 0.3], 0.004)], 0.006, SLOT.metal, { segments: 6 });
    glassOn();
  },

  // ── Wave 5 ──

  square: (t) => pair(t, { shape: boxOutline(0.112, 0.082, 0.032), wide: 0.112, frame: SLOT.main, thick: 0.015, glass: SLOT.clearGlass }),

  hearts: (t) => pair(t, { shape: heartOutline(0.124), wide: 0.124, frame: SLOT.main, thick: 0.013, glass: SLOT.tint }),

  stars: (t) => pair(t, { shape: starOutline(0.142, 0.56), wide: 0.135, frame: SLOT.main, thick: 0.0125, glass: SLOT.tint }, 0.044),

  visor(t) {
    const [top, bottom] = band(t, 0.012, -0.15, 1.24, 0.05, SLOT.darkGlass, 0.5);
    t.b.tube(top, 0.012, SLOT.metal, { segments: 8 });
    t.b.tube(bottom, 0.009, SLOT.metal, { segments: 8 });
    // A line of light across it.
    const line = Array.from({ length: 25 }, (_, i): V3 => {
      const a = -0.72 + (1.44 * i) / 24;
      return t.bare([Math.sin(a), (LENS_Y + 0.02) * 2.1, Math.cos(a)], 0.074);
    });
    t.b.tube(line, 0.008, SLOT.glow, { segments: 8 });
    for (const side of SIDES) t.b.ball(t.bare([side, -0.11, 0.28], 0.048), [0.03, 0.07, 0.06], SLOT.main, { rings: 10, segments: 16 });
  },

  goggles(t) {
    const { b, skin } = t;
    // The strap goes round the back of the head, from one side of the frame to the other.
    b.sheet(3, 40, (u, v) => {
      const p = Math.PI / 2 + 0.95 + (TURN - 1.9) * v;
      return skin([Math.cos(p), -0.09 - 0.13 * u, Math.sin(p)], 0.012 + 0.006 * Math.sin(Math.PI * u));
    }, SLOT.dark);
    const z = t.faceZ(0, LENS_Y);
    const rim = (grow: number, forward: number): V3[] =>
      boxOutline(0.268 + grow, 0.118 + grow, 0.092 + grow, 7).map(([x, y]): V3 => [x, LENS_Y + y + 0.016 * Math.cos(x * 5), z + forward - 1.35 * x * x]);
    b.tube(rim(0, 0.028), 0.03, SLOT.main, { segments: 12, closed: true });
    b.tube(rim(-0.02, 0.058), 0.0085, SLOT.metal, { segments: 8, closed: true });
    // The one wide lens.
    const edge = rim(-0.018, 0.05);
    b.fan([0, LENS_Y, z + 0.085], edge, SLOT.darkGlass);
  },

  mask(t) {
    // A party mask: one piece across the eyes, with a hole for each and a wing up at each side.
    const { b, faceZ } = t;
    const at = (x: number, y: number, lift = 0): V3 => {
      const far = Math.abs(x);
      return [x, y, faceZ(Math.min(far, 0.24), Math.min(Math.max(y, -0.17), 0.05)) + 0.032 + lift - 0.42 * Math.max(0, far - 0.24)];
    };
    // Half of its edge, about the middle of that eye: from between the brows, up over the eye and out
    // to the wing, back in under it, and down past the cheek to the nose.
    const { path } = smoothPath([[-LENS_X, 0.062, 0], [-0.03, 0.112, 0], [0.1, 0.128, 0], [0.222, 0.196, 0], [0.206, 0.07, 0], [0.15, -0.052, 0], [0.05, -0.12, 0], [-0.062, -0.106, 0], [-LENS_X, -0.034, 0]], Array.from({ length: 9 }, () => 0), 7);
    const seam = Array.from({ length: 5 }, (_, i): V3 => [-LENS_X, -0.034 + (0.096 * (i + 1)) / 6, 0]);
    const edge = [...path, ...seam, path[0]];
    for (const side of SIDES) {
      const hole = (p: V3): readonly [number, number] => {
        const a = Math.atan2(p[1], p[0]);
        return [Math.cos(a) * 0.08, Math.sin(a) * 0.09];
      };
      // From the hole out to the edge, all the way round each eye.
      b.sheet(6, edge.length - 1, (u, v) => {
        const n = edge.length - 1, i = Math.min(n - 1, Math.floor(v * n + 1e-6)), k = v * n - i;
        const p: V3 = [edge[i][0] + (edge[i + 1][0] - edge[i][0]) * k, edge[i][1] + (edge[i + 1][1] - edge[i][1]) * k, 0];
        const [hx, hy] = hole(p);
        return at(side * (LENS_X + hx + (p[0] - hx) * u), HEAD.eyeY + hy + (p[1] - hy) * u);
      }, SLOT.main);
      b.tube(oval(0.08, 0.09, 26).map(([x, y]) => at(side * (LENS_X + x), HEAD.eyeY + y, 0.004)), 0.009, SLOT.metal, { segments: 8, closed: true });
      b.tube(path.map((p) => at(side * (LENS_X + p[0]), HEAD.eyeY + p[1], 0.002)), 0.0075, SLOT.metal, { segments: 8 });
      for (const [x, y, r] of [[0.158, 0.108, 0.023], [0.196, 0.15, 0.0155]] as const) b.ball(at(side * (LENS_X + x), HEAD.eyeY + y, 0.008), [r, r, r * 0.7], SLOT.glow, { rings: 8, segments: 12 });
    }
  },

  patch(t) {
    const { b, skin, faceZ } = t;
    const x = LENS_X, z = faceZ(HEAD.eyeX, LENS_Y);
    b.place([x, LENS_Y + 0.002, z + 0.026], [0, 0.26, 0], () => b.ball([0, 0, 0], [0.102, 0.108, 0.03], SLOT.main, { rings: 14, segments: 26 }));
    // The cord: up over the brow on one side, and down behind the ear on the other.
    const cord = Array.from({ length: 41 }, (_, i): V3 => {
      const a = -Math.PI + (TURN * i) / 40;
      return skin([Math.sin(a), 0.07 - 0.36 * Math.sin(a) + 0.06 * Math.cos(a), Math.cos(a)], 0.012);
    });
    b.tube(cord.slice(0, 40), 0.0105, SLOT.main, { segments: 8, closed: true });
  },

  nose({ b, faceZ }) {
    const y = HEAD.eyeY - 0.044;
    b.ball([0, y, faceZ(0, y) + 0.028], [0.052, 0.049, 0.05], SLOT.shine, { rings: 14, segments: 22 });
  },

  moustache({ b, faceZ }) {
    // Between the eyes and the mouth, clear of both.
    const y = MOUTH_Y + 0.055;
    const z = faceZ(0.05, y) + 0.01;
    for (const side of SIDES) {
      // Full by the nose, thin and curled up at its end.
      const half = smoothPath([[side * 0.005, y + 0.002, z + 0.01], [side * 0.05, y - 0.003, z + 0.008], [side * 0.104, y - 0.012, z - 0.008], [side * 0.15, y - 0.004, z - 0.03], [side * 0.168, y + 0.022, z - 0.04]], [0.016, 0.0255, 0.019, 0.0105, 0.0045], 6);
      b.tube(half.path, half.radii, SLOT.main, { segments: 12 });
    }
  },

  whiskers({ b, faceZ }) {
    const y = HEAD.eyeY - 0.086;
    const z = faceZ(0, y);
    // The nose, and three whiskers a side.
    b.place([0, y, z + 0.008], [0.2, 0, 0], () => b.ball([0, 0, 0], [0.03, 0.021, 0.018], SLOT.glow, { rings: 8, segments: 14 }));
    for (const side of SIDES) {
      for (const up of [0.022, 0, -0.024]) {
        const y0 = y - 0.022 + up, x0 = 0.13;
        const from: V3 = [side * x0, y0, faceZ(x0, y0) + 0.006];
        const to: V3 = [side * 0.345, y0 + up * 3.2 + 0.012, faceZ(0.22, y0) - 0.05];
        const bend: V3 = [side * 0.24, (from[1] + to[1]) / 2 + 0.014, (from[2] + to[2]) / 2 + 0.03];
        const path = smoothPath([from, bend, to], [0.0088, 0.0074, 0.0034], 5);
        b.tube(path.path, path.radii, SLOT.main, { segments: 6 });
      }
    }
  },

  plaster(t) {
    // A plaster on one cheek, a little askew, on the side the light comes from.
    const { b, faceZ } = t;
    const x0 = -0.182, y0 = HEAD.eyeY - 0.132, lean = 0.45;
    const c = Math.cos(lean), s = Math.sin(lean);
    const at = (a: number, r: number, lift: number): V3 => {
      const x = x0 + a * c - r * s, y = y0 + a * s + r * c;
      return [x, y, faceZ(x, y) + lift];
    };
    // Every point of it lies on the skin, so it follows the cheek however round that is.
    const patch = (long: number, half: number, round: number, lift: number, slot: number): void => {
      const wide = (a: number): number => half - round + Math.sqrt(Math.max(round * round - Math.max(0, Math.abs(a) - long + round) ** 2, 0));
      b.sheet(22, 8, (u, v) => {
        const a = (2 * u - 1) * long, c = 2 * v - 1;
        return at(a, c * wide(a), lift * (1 - 0.5 * c ** 4) * (1 - 0.5 * (2 * u - 1) ** 8));
      }, slot);
    };
    patch(0.088, 0.034, 0.033, 0.017, SLOT.main);
    patch(0.03, 0.027, 0.006, 0.0225, SLOT.glow);
  },
};

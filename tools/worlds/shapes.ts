/**
 * Shapes to sculpt a world from (docs/plans/splat-worlds.md, "Making a world").
 *
 * A shape is a signed distance: negative inside it, positive outside, 0 on its skin. Everything a
 * shape holds lies within `reach` of `centre`, so far-away shapes can be skipped. y is up, and an
 * island is about 7 units across.
 */
export type Vec3 = [number, number, number];

export interface Shape {
  dist: (x: number, y: number, z: number) => number;
  centre: Vec3;
  reach: number;
}

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 below `from`, 1 above `to`, with a soft step between them. */
export const step = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
/** The part after the decimal point, also for negative numbers. */
export const fract = (v: number) => v - Math.floor(v);
export const length = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
/** The same on the ground. Many times faster than Math.hypot, which guards against numbers no world has. */
export const flat = (x: number, z: number) => Math.sqrt(x * x + z * z);
export const unit = (v: Vec3): Vec3 => {
  const l = length(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** Random numbers that come out the same every time, so a world can be built again exactly. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function corner(x: number, y: number, z: number): number {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 0x7fffffff ^ 0x5bd1e995);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** The noise at every whole place, worked out once; it repeats after 128 of them. */
const CORNERS = new Float32Array(128 ** 3);
for (let i = 0; i < CORNERS.length; i++) CORNERS[i] = corner((((i & 127) + 64) & 127) - 64, ((((i >> 7) & 127) + 64) & 127) - 64, (((i >> 14) + 64) & 127) - 64);

/** Smooth noise, -1 to 1. */
export function noise(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const w = fz * fz * (3 - 2 * fz);
  const x0 = ix & 127;
  const x1 = (ix + 1) & 127;
  const y0 = (iy & 127) << 7;
  const y1 = ((iy + 1) & 127) << 7;
  const z0 = (iz & 127) << 14;
  const z1 = ((iz + 1) & 127) << 14;
  const a = CORNERS[x0 + y0 + z0] + (CORNERS[x1 + y0 + z0] - CORNERS[x0 + y0 + z0]) * u;
  const b = CORNERS[x0 + y1 + z0] + (CORNERS[x1 + y1 + z0] - CORNERS[x0 + y1 + z0]) * u;
  const c = CORNERS[x0 + y0 + z1] + (CORNERS[x1 + y0 + z1] - CORNERS[x0 + y0 + z1]) * u;
  const d = CORNERS[x0 + y1 + z1] + (CORNERS[x1 + y1 + z1] - CORNERS[x0 + y1 + z1]) * u;
  const near = a + (b - a) * v;
  return (near + (c + (d - c) * v - near) * w) * 2 - 1;
}

/** Three layers of noise, each finer and fainter than the one before. */
export function rough3(x: number, y: number, z: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 3; i++) {
    sum += amp * noise(x * freq, y * freq, z * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

// ── simple shapes ───────────────────────────────────────────────────────────────────────────

/** Any distance function, with the sphere it fits in. */
export const shape = (dist: Shape["dist"], centre: Vec3, reach: number): Shape => ({ dist, centre, reach });

export const sphere = (x: number, y: number, z: number, r: number): Shape => shape((px, py, pz) => length(px - x, py - y, pz - z) - r, [x, y, z], r);

export function ellipsoid(x: number, y: number, z: number, a: number, b: number, c: number): Shape {
  return shape(
    (px, py, pz) => {
      const dx = (px - x) / a;
      const dy = (py - y) / b;
      const dz = (pz - z) / c;
      const k0 = length(dx, dy, dz);
      const k1 = length(dx / a, dy / b, dz / c);
      return k0 < 1e-6 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
    },
    [x, y, z],
    Math.max(a, b, c)
  );
}

/** A box from its middle and half sizes, with rounded edges if `round` is set. */
export function box(x: number, y: number, z: number, a: number, b: number, c: number, round = 0): Shape {
  return shape(
    (px, py, pz) => {
      const qx = Math.abs(px - x) - a + round;
      const qy = Math.abs(py - y) - b + round;
      const qz = Math.abs(pz - z) - c + round;
      return length(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round;
    },
    [x, y, z],
    length(a, b, c)
  );
}

/** An upright cylinder: radius and half height. */
export function cylinder(x: number, y: number, z: number, r: number, h: number, round = 0): Shape {
  return shape(
    (px, py, pz) => {
      const dx = flat(px - x, pz - z) - r + round;
      const dy = Math.abs(py - y) - h + round;
      return Math.min(Math.max(dx, dy), 0) + flat(Math.max(dx, 0), Math.max(dy, 0)) - round;
    },
    [x, y, z],
    Math.hypot(r, h)
  );
}

/** An upright cone with its tip cut off: radius below, radius above, half height. */
export function cone(x: number, y: number, z: number, below: number, above: number, h: number): Shape {
  const kx = above - below;
  const ky = 2 * h;
  return shape(
    (px, py, pz) => {
      const qx = flat(px - x, pz - z);
      const qy = py - y;
      const capX = qx - Math.min(qx, qy < 0 ? below : above);
      const capY = Math.abs(qy) - h;
      const t = clamp(((above - qx) * kx + (h - qy) * ky) / (kx * kx + ky * ky), 0, 1);
      const sideX = qx - above + kx * t;
      const sideY = qy - h + ky * t;
      const inside = sideX < 0 && capY < 0 ? -1 : 1;
      return inside * Math.sqrt(Math.min(capX * capX + capY * capY, sideX * sideX + sideY * sideY));
    },
    [x, y, z],
    Math.hypot(Math.max(below, above), h)
  );
}

/** A rounded stick between two points. */
export function capsule(a: Vec3, b: Vec3, r: number): Shape {
  const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  return shape(
    (px, py, pz) => {
      const x = px - a[0];
      const y = py - a[1];
      const z = pz - a[2];
      const t = clamp((x * d[0] + y * d[1] + z * d[2]) / dd, 0, 1);
      return length(x - d[0] * t, y - d[1] * t, z - d[2] * t) - r;
    },
    [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    Math.sqrt(dd) / 2 + r
  );
}

/** A flat-ended pole between two points, `r` thick at the first and `r2` at the second. */
export function pole(a: Vec3, b: Vec3, r: number, r2 = r): Shape {
  const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = length(...d);
  const n: Vec3 = [d[0] / len, d[1] / len, d[2] / len];
  const m: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const upright = cone(0, 0, 0, r, r2, len / 2);
  return shape(
    (px, py, pz) => {
      const x = px - m[0];
      const y = py - m[1];
      const z = pz - m[2];
      const along = x * n[0] + y * n[1] + z * n[2];
      return upright.dist(Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along)), along, 0);
    },
    m,
    Math.hypot(Math.max(r, r2), len / 2)
  );
}

/** A flat ring: its own radius and how thick it is. */
export const ring = (x: number, y: number, z: number, R: number, r: number): Shape =>
  shape((px, py, pz) => flat(flat(px - x, pz - z) - R, py - y) - r, [x, y, z], R + r);

/** A gable: a prism along x with its ridge `h` above y, `w` wide to each side. */
export function gable(x: number, y: number, z: number, a: number, w: number, h: number, below = 0): Shape {
  const l = Math.hypot(w, h);
  return shape((px, py, pz) => Math.max(Math.abs(px - x) - a, Math.abs(pz - z) * (h / l) + (py - y - h) * (w / l), -(py - y) - below), [x, y + h / 2, z], Math.hypot(a, w, h));
}

// ── shapes made from other shapes ───────────────────────────────────────────────────────────

/** Turned around the upright line through (cx, cz). */
export function turned(s: Shape, cx: number, cz: number, angle: number): Shape {
  const c = Math.cos(angle);
  const n = Math.sin(angle);
  const dx = s.centre[0] - cx;
  const dz = s.centre[2] - cz;
  return shape((x, y, z) => s.dist(cx + (x - cx) * c - (z - cz) * n, y, cz + (x - cx) * n + (z - cz) * c), [cx + dx * c + dz * n, s.centre[1], cz - dx * n + dz * c], s.reach);
}

/** Only the skin, `t` thick each way. */
export const hollow = (s: Shape, t: number): Shape => shape((x, y, z) => Math.abs(s.dist(x, y, z)) - t, s.centre, s.reach + t);

/** Somewhere else: made larger by `size`, turned to face `yaw`, then set down at `at`. */
export function placed(s: Shape, at: Vec3, yaw = 0, size = 1): Shape {
  const c = Math.cos(yaw);
  const n = Math.sin(yaw);
  const [x0, y0, z0] = s.centre;
  return shape(
    (x, y, z) => {
      const dx = (x - at[0]) / size;
      const dz = (z - at[2]) / size;
      return s.dist(dx * c - dz * n, (y - at[1]) / size, dx * n + dz * c) * size;
    },
    [at[0] + (x0 * c + z0 * n) * size, at[1] + y0 * size, at[2] + (z0 * c - x0 * n) * size],
    s.reach * size
  );
}

/** Turned around any line, given by a point on it and the way it runs. */
export function tipped(s: Shape, pivot: Vec3, axis: Vec3, angle: number): Shape {
  const spin = turning(axis, -angle);
  const back = turning(axis, angle);
  const from = (p: Vec3, by: typeof spin): Vec3 => {
    const v = by(p[0] - pivot[0], p[1] - pivot[1], p[2] - pivot[2]);
    return [v[0] + pivot[0], v[1] + pivot[1], v[2] + pivot[2]];
  };
  return shape((x, y, z) => s.dist(...from([x, y, z], spin)), from(s.centre, back), s.reach);
}

/** Turns any direction around `axis`. */
export function turning(axis: Vec3, angle: number): (x: number, y: number, z: number) => Vec3 {
  const [a, b, c] = unit(axis);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return (x, y, z) => {
    const k = (a * x + b * y + c * z) * (1 - cos);
    return [x * cos + (b * z - c * y) * sin + a * k, y * cos + (c * x - a * z) * sin + b * k, z * cos + (a * y - b * x) * sin + c * k];
  };
}

/** The smallest sphere around the middle of all of them. */
function around(list: Shape[]): { centre: Vec3; reach: number } {
  const low = [0, 1, 2].map((k) => Math.min(...list.map((s) => s.centre[k] - s.reach)));
  const high = [0, 1, 2].map((k) => Math.max(...list.map((s) => s.centre[k] + s.reach)));
  const centre = low.map((v, k) => (v + high[k]) / 2) as Vec3;
  return { centre, reach: Math.max(...list.map((s) => length(s.centre[0] - centre[0], s.centre[1] - centre[1], s.centre[2] - centre[2]) + s.reach)) };
}

/** Several shapes as one. */
export function together(...list: Shape[]): Shape {
  const { centre, reach } = around(list);
  return shape((x, y, z) => list.reduce((d, s) => Math.min(d, s.dist(x, y, z)), 1e9), centre, reach);
}

/** Several shapes run into one another, softly over `k`: crowns of trees, animals. */
export function melted(k: number, ...list: Shape[]): Shape {
  const { centre, reach } = around(list);
  return shape(
    (x, y, z) =>
      list.reduce((d, s) => {
        const e = s.dist(x, y, z);
        const h = Math.max(k - Math.abs(d - e), 0) / k;
        return Math.min(d, e) - h * h * k * 0.25;
      }, 1e9),
    centre,
    reach + k * 0.25
  );
}

/** Only where both are. */
export const both = (a: Shape, b: Shape): Shape => shape((x, y, z) => Math.max(a.dist(x, y, z), b.dist(x, y, z)), b.reach < a.reach ? b.centre : a.centre, Math.min(a.reach, b.reach));

/** Points on a shape's skin, each with the way out. */
export function onSkin(s: Shape, count: number, rnd: () => number): { at: Vec3; out: Vec3 }[] {
  const found: { at: Vec3; out: Vec3 }[] = [];
  for (let i = 0; i < count * 3 && found.length < count; i++) {
    const out = unit([rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]);
    const at: Vec3 = [0, 1, 2].map((k) => s.centre[k] + out[k] * s.reach * 1.05) as Vec3;
    for (let j = 0; j < 24; j++) {
      const d = s.dist(...at);
      if (d < 0.01) {
        found.push({ at, out });
        break;
      }
      for (let k = 0; k < 3; k++) at[k] -= out[k] * d;
    }
  }
  return found;
}

/** With holes cut into it. */
export const without = (s: Shape, ...holes: Shape[]): Shape => shape((x, y, z) => holes.reduce((d, h) => Math.max(d, -h.dist(x, y, z)), s.dist(x, y, z)), s.centre, s.reach);

/** Only what lies above a height. */
export const above = (s: Shape, y0: number): Shape => shape((x, y, z) => Math.max(s.dist(x, y, z), y0 - y), s.centre, s.reach);

/** With an uneven skin: how deep, how fine, and a number that makes this one different. */
export const uneven = (s: Shape, depth: number, fine: number, seed = 0): Shape =>
  shape((x, y, z) => (s.dist(x, y, z) + depth * rough3(x * fine + seed, y * fine, z * fine)) * 0.8, s.centre, s.reach + depth);

/** The same shape, asked only once at every point of a net this fine and in between from there on: for one that takes
 *  long to work out and doesn't need to be exact, as a shadow. */
export function remembered(s: Shape, step: number): Shape {
  const side = Math.ceil(((s.reach + step) * 2) / step) + 2;
  const low = s.centre.map((v) => v - ((side - 1) / 2) * step);
  const known = new Float32Array(side ** 3).fill(Number.NaN);
  const at = (i: number, j: number, k: number) => {
    const o = (k * side + j) * side + i;
    if (Number.isNaN(known[o])) known[o] = s.dist(low[0] + i * step, low[1] + j * step, low[2] + k * step);
    return known[o];
  };
  return shape((x, y, z) => {
    const [a, b, c] = [(x - low[0]) / step, (y - low[1]) / step, (z - low[2]) / step];
    const [i, j, k] = [Math.floor(a), Math.floor(b), Math.floor(c)];
    if (i < 0 || j < 0 || k < 0 || i > side - 2 || j > side - 2 || k > side - 2) return length(x - s.centre[0], y - s.centre[1], z - s.centre[2]) - s.reach;
    const row = (m: number, n: number) => mix(at(i, m, n), at(i + 1, m, n), a - i);
    return mix(mix(row(j, k), row(j + 1, k), b - j), mix(row(j, k + 1), row(j + 1, k + 1), b - j), c - k);
  }, s.centre, s.reach);
}

/** A block with flat faces, like ice or a cut stone: `planes` of them around a ball of about radius `r`, squeezed by `tall`. */
export function facets(x: number, y: number, z: number, r: number, planes: number, seed: number, tall = 1): Shape {
  const rnd = random(seed);
  const faces = Array.from({ length: planes }, (_, i) => {
    const up = 1 - (2 * (i + 0.5)) / planes;
    const a = i * 2.39996 + (rnd() - 0.5) * 0.9;
    const out = Math.sqrt(1 - up * up);
    return [Math.cos(a) * out, up, Math.sin(a) * out, r * (0.72 + 0.34 * rnd())];
  });
  return shape((px, py, pz) => faces.reduce((d, [a, b, c, far]) => Math.max(d, (px - x) * a + ((py - y) / tall) * b + (pz - z) * c - far), -1e9) * Math.min(1, tall), [x, y, z], r * 1.5 * Math.max(1, tall));
}

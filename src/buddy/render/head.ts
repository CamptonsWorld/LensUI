// Lens Buddy: the head. A smooth shape made by melting three rounded forms together (a skull, a jaw
// and a chin), then wrapped in a mesh by casting a ray out from the middle in every direction and
// keeping the point where it leaves the shape. Pure maths: the mesh is built once at start-up, and
// the same function tells a test what the head looks like without a GPU.
//
// Head space: +y up, +z towards the viewer, +x to the viewer's right. The head is about one unit tall:
// the crown is near y = +0.5 and the chin near y = −0.5.
//
// There are two heads. Ray's is the first; Iris's has the same skull with a narrower jaw and a
// smaller, softer chin. Hair and hats are built against whichever head wears them.
import type { BuddyEyes, BuddyWho } from "../types";

export interface HeadMesh {
  /** x, y, z per vertex. */
  positions: Float32Array;
  /** Unit normals, pointing out. */
  normals: Float32Array;
  indices: Uint16Array;
}

export type V3 = [number, number, number];

interface Form {
  centre: V3;
  radii: V3;
}

/** The three forms a head is melted from. */
export interface HeadForms {
  skull: Form;
  jaw: Form;
  chin: Form;
}

/** The forms. Changing a number here reshapes that Buddy everywhere it is drawn. */
export const HEADS: Record<BuddyWho, HeadForms> = {
  ray: {
    skull: { centre: [0, 0.105, -0.03], radii: [0.352, 0.4, 0.425] },
    jaw: { centre: [0, -0.17, 0.055], radii: [0.276, 0.31, 0.3] },
    chin: { centre: [0, -0.375, 0.14], radii: [0.146, 0.118, 0.125] },
  },
  iris: {
    skull: { centre: [0, 0.105, -0.03], radii: [0.348, 0.4, 0.422] },
    jaw: { centre: [0, -0.165, 0.055], radii: [0.262, 0.305, 0.295] },
    chin: { centre: [0, -0.368, 0.132], radii: [0.126, 0.118, 0.118] },
  },
};
/** How softly the forms melt into each other. */
const MELT = 0.16;

/** Half an eye's width and height, in head units, for each shape of eye. */
export const EYE_SHAPES: Record<BuddyEyes, readonly [number, number]> = {
  pill: [0.053, 0.07],
  round: [0.061, 0.061],
  wide: [0.075, 0.05],
  dot: [0.037, 0.037],
};

/**
 * Lashes: three on top of each eye, fanned towards its outer corner. Where each stands is in eye
 * half-widths from the middle of the eye, towards the outer corner; leans are in radians from
 * straight up; lengths are in head units. The shader draws them from these.
 */
export const LASHES = {
  count: 3,
  /** Where the first stands, and how far on each next one is. */
  from: -0.36,
  step: 0.56,
  /** How the first leans (a little inwards), and how much further out each next one leans. */
  lean: -0.22,
  fan: 0.5,
  /** How long the middle one is, and how much shorter each one beside it is. */
  length: 0.036,
  shorter: 0.005,
  /** Half a lash's thickness. */
  thick: 0.0054,
} as const;

/** Where the head is widest, tallest and deepest: the renderer frames the head from these. */
export const HEAD = {
  top: 0.5,
  bottom: -0.5,
  /** Rays are cast from here. It sits inside all three forms' overlap, so every ray leaves once. */
  origin: [0, -0.02, 0] as V3,
  /** The neck's hinge, low in the skull, so a turn reads as a neck turning and not a ball spinning. */
  pivot: [0, -0.4, -0.06] as V3,
  /** Where the neck tucks in: a point inside the jaw that the neck follows as the head turns. */
  neck: [0, -0.2, 0.0] as V3,
  /** The eyes, on the face: centre height, half the distance between them, and their half sizes. */
  eyeY: -0.068,
  eyeX: 0.136,
  eyeW: 0.053,
  eyeH: 0.07,
} as const;

/** Distance-like value for one rounded form: negative inside, zero on its surface. */
function form(p: V3, f: Form): number {
  const x = (p[0] - f.centre[0]) / f.radii[0];
  const y = (p[1] - f.centre[1]) / f.radii[1];
  const z = (p[2] - f.centre[2]) / f.radii[2];
  return (Math.hypot(x, y, z) - 1) * Math.min(f.radii[0], f.radii[1], f.radii[2]);
}

/** The smaller of two distances, with the crease between them rounded off over `k`. */
function melt(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Negative inside the head, positive outside, zero on its skin. */
export function headField(p: V3, f: HeadForms = HEADS.ray): number {
  return melt(melt(form(p, f.skull), form(p, f.jaw), MELT), form(p, f.chin), MELT * 0.8);
}

/** Halvings once a crossing is bracketed: a step of 0.02 comes down to two parts in a hundred million, finer than a vertex can hold. */
const CLOSE_IN = 20;

/**
 * How far a shape reaches from the head's origin along a direction (a unit vector): the furthest
 * place the ray is still inside `field`. 0 when it never is.
 */
export function reachAlong(dir: V3, field: (p: V3) => number, from = 0.9, step = 0.02): number {
  const o = HEAD.origin;
  const at = (r: number): V3 => [o[0] + dir[0] * r, o[1] + dir[1] * r, o[2] + dir[2] * r];
  // Walk inward to the first place the ray is inside, then close in on the crossing.
  for (let r = from; r > 0; r -= step) {
    if (field(at(r)) < 0) {
      let lo = r, hi = r + step;
      for (let i = 0; i < CLOSE_IN; i++) {
        const mid = (lo + hi) / 2;
        if (field(at(mid)) < 0) lo = mid;
        else hi = mid;
      }
      return (lo + hi) / 2;
    }
  }
  return 0;
}

/**
 * The same, for a shape that is filled all the way out from a place already inside it (`from`), as
 * hair is from the skin: it walks out to where the shape ends, which is a few steps, not a walk in
 * from far away. Never further than `limit`.
 */
export function reachFrom(dir: V3, field: (p: V3) => number, from: number, step = 0.02, limit = 0.96): number {
  const o = HEAD.origin;
  const at = (r: number): V3 => [o[0] + dir[0] * r, o[1] + dir[1] * r, o[2] + dir[2] * r];
  if (!(field(at(from)) < 0)) return from;
  let lo = from;
  while (lo + step <= limit && field(at(lo + step)) < 0) lo += step;
  let hi = Math.min(limit, lo + step);
  if (field(at(hi)) < 0) return hi;
  for (let i = 0; i < CLOSE_IN; i++) {
    const mid = (lo + hi) / 2;
    if (field(at(mid)) < 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** How far the skin is from the origin along a direction (a unit vector). */
export function headRadius(dir: V3, f: HeadForms = HEADS.ray): number {
  // No head reaches 0.7 from its middle (the crown is 0.52 away), so the walk in starts there.
  return reachAlong(dir, (p) => headField(p, f), 0.7) || 0.01;
}

/** The outward normal of a field at a point on its surface, from its slope. */
export function normalOf(p: V3, field: (p: V3) => number): V3 {
  const e = 1e-4;
  const nx = field([p[0] + e, p[1], p[2]]) - field([p[0] - e, p[1], p[2]]);
  const ny = field([p[0], p[1] + e, p[2]]) - field([p[0], p[1] - e, p[2]]);
  const nz = field([p[0], p[1], p[2] + e]) - field([p[0], p[1], p[2] - e]);
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

/** The outward normal at a point on the skin. */
export function headNormal(p: V3, f: HeadForms = HEADS.ray): V3 {
  return normalOf(p, (q) => headField(q, f));
}

/** The grid every head and every shell of hair is built on: the direction of ring `r`, segment `s`. */
export function gridDir(r: number, s: number, rings: number, segments: number): V3 {
  const theta = (Math.PI * r) / rings;
  const st = Math.sin(theta), ct = Math.cos(theta);
  const phi = (Math.PI * 2 * s) / segments;
  // phi = 0 faces away from the viewer, so the seam sits at the back of the head.
  return [st * Math.sin(phi + Math.PI), ct, st * Math.cos(phi + Math.PI)];
}

/** The triangles of that grid: two per cell, counter-clockwise seen from outside. `keep` can leave cells out. */
export function gridIndices(rings: number, segments: number, keep?: (a: number, b: number, c: number, d: number) => boolean): Uint16Array {
  const cols = segments + 1;
  const out: number[] = [];
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      const a = r * cols + s, b = a + cols, c = b + 1, d = a + 1;
      if (keep && !keep(a, b, c, d)) continue;
      out.push(a, b, d, d, b, c);
    }
  }
  return new Uint16Array(out);
}

export const HEAD_RINGS = 64;
export const HEAD_SEGMENTS = 96;

/** What has been worked out for a head, kept for as long as the head is: every view of it shares the work. */
function kept<T>(store: WeakMap<HeadForms, Map<string, T>>, f: HeadForms, key: string, make: () => T): T {
  let known = store.get(f);
  if (!known) store.set(f, (known = new Map()));
  let got = known.get(key);
  if (got === undefined) known.set(key, (got = make()));
  return got;
}

const RADII = new WeakMap<HeadForms, Map<string, Float64Array>>();
const BUILT = new WeakMap<HeadForms, Map<string, HeadMesh>>();

/**
 * How far the skin is along every direction of the grid, ring by ring. The head is built from it,
 * and so is every shell of hair, so it is worked out once for a head and a grid. Not to be written to.
 */
export function gridRadii(f: HeadForms = HEADS.ray, rings = HEAD_RINGS, segments = HEAD_SEGMENTS): Float64Array {
  return kept(RADII, f, `${rings}x${segments}`, () => {
    const radii = new Float64Array((rings + 1) * (segments + 1));
    let v = 0;
    for (let r = 0; r <= rings; r++) {
      for (let s = 0; s <= segments; s++) radii[v++] = headRadius(gridDir(r, s, rings, segments), f);
    }
    return radii;
  });
}

/**
 * The head as triangles. `rings` run from the crown to the chin and `segments` go around; the
 * defaults give about 6,000 vertices, smooth at any size the Buddy is shown and small enough for a
 * 16-bit index buffer. Built once for a head and a grid, and shared: not to be written to.
 */
export function buildHead(rings = HEAD_RINGS, segments = HEAD_SEGMENTS, f: HeadForms = HEADS.ray): HeadMesh {
  const cols = segments + 1;
  const count = (rings + 1) * cols;
  if (count > 65535) throw new Error("The head mesh has too many vertices for 16-bit indices.");
  return kept(BUILT, f, `${rings}x${segments}`, () => {
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const radii = gridRadii(f, rings, segments);
    const o = HEAD.origin;
    let v = 0;
    for (let r = 0; r <= rings; r++) {
      for (let s = 0; s <= segments; s++) {
        const dir = gridDir(r, s, rings, segments);
        const rad = radii[v];
        const p: V3 = [o[0] + dir[0] * rad, o[1] + dir[1] * rad, o[2] + dir[2] * rad];
        positions.set(p, v * 3);
        normals.set(headNormal(p, f), v * 3);
        v++;
      }
    }
    return { positions, normals, indices: gridIndices(rings, segments) };
  });
}

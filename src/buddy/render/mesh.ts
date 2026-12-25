// Lens Buddy: a small kit for making meshes out of a few simple solids (a ball, a tube, a turned
// profile, a zigzag band, a flat shape with soft edges, any surface at all). What the Buddy wears and
// the loose parts of its hair are built from these the first time they are needed. Pure maths, no GPU:
// a test can check every mesh without a canvas.
//
// +y is up, +z is towards the viewer and +x is to the viewer's right, as render/head.ts has them.
import type { V3 } from "./head";

export interface Mesh {
  /** x, y, z per vertex. */
  positions: Float32Array;
  /** Unit normals. */
  normals: Float32Array;
  /** One number per vertex: for something worn, which of its colours the part takes; for hair, 1. */
  extra: Float32Array;
  /** How thick the tube is that a vertex is on, 0 where it is on none: a string can be thinner than a pixel (paper.ts). */
  thin?: Float32Array;
  indices: Uint16Array;
}

/**
 * What a part of something worn is made of (the wear shader's slots). The first four colours are the
 * look's (looks.ts `wear`). `deep` is the main colour in its own shade, `tint` is glass of that colour
 * and `shine` is that colour polished. `snow`, `wood` and `leaf` are the few colours a thing has
 * whatever the look (looks.ts `natural`). `cloud` is the Lens cloud inside a ball of glass and
 * `cloudGlass` the same seen through; both go on a ball or a `lens`. `mist` is steam, and `halo` the
 * light round something lit: a ball of it, brightest in the middle. `lined` is cloth in the main colour
 * with its deeper shade on the inside, the side its normals point away from.
 */
export const SLOT = {
  main: 0, metal: 1, dark: 2, glow: 3, darkGlass: 4, clearGlass: 5, deep: 6, snow: 7, wood: 8, leaf: 9, tint: 10, shine: 11,
  lined: 12, cloud: 13, cloudGlass: 14, mist: 15, halo: 16,
} as const;

interface Placing {
  at: V3;
  /** Turns about x, then y, then z, in radians. */
  rot: V3;
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};
/** The direction of `a`, or `otherwise` where `a` has no length to speak of. */
const towards = (a: V3, otherwise: V3): V3 => (Math.hypot(a[0], a[1], a[2]) > 1e-9 ? unit(a) : otherwise);

/**
 * Turns `v` by the turn that carries the direction `from` onto the direction `to` (both unit long).
 * A tube's side is carried along its path this way, so it stays square to the path however sharply
 * the path bends, where simply flattening it against the new direction would lose it at a right angle.
 */
function carry(v: V3, from: V3, to: V3): V3 {
  const axis = cross(from, to);
  const sin = Math.hypot(axis[0], axis[1], axis[2]);
  if (sin < 1e-6) return v;
  const cos = dot(from, to);
  const k = scale(axis, 1 / sin);
  return add(add(scale(v, cos), scale(cross(k, v), sin)), scale(k, dot(k, v) * (1 - cos)));
}

/** Turns a vector about x, then y, then z. */
export function spin(v: V3, rot: V3): V3 {
  let [x, y, z] = v;
  const cx = Math.cos(rot[0]), sx = Math.sin(rot[0]);
  [y, z] = [y * cx - z * sx, y * sx + z * cx];
  const cy = Math.cos(rot[1]), sy = Math.sin(rot[1]);
  [x, z] = [x * cy + z * sy, -x * sy + z * cy];
  const cz = Math.cos(rot[2]), sz = Math.sin(rot[2]);
  [x, y] = [x * cz - y * sz, x * sz + y * cz];
  return [x, y, z];
}

/**
 * A path through a few points, made smooth: `steps` points between each pair, on a curve that passes
 * through every one (Catmull-Rom). `radii`, one per point, are eased the same way.
 */
export function smoothPath(points: readonly V3[], radii: readonly number[], steps = 5): { path: V3[]; radii: number[] } {
  const path: V3[] = [];
  const out: number[] = [];
  const at = (i: number): V3 => points[Math.min(points.length - 1, Math.max(0, i))];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t;
      const one = (a: number, b: number, c: number, d: number): number =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      path.push([one(p0[0], p1[0], p2[0], p3[0]), one(p0[1], p1[1], p2[1], p3[1]), one(p0[2], p1[2], p2[2], p3[2])]);
      const e = t * t * (3 - 2 * t);
      out.push(radii[i] + (radii[i + 1] - radii[i]) * e);
    }
  }
  path.push(points[points.length - 1]);
  out.push(radii[radii.length - 1]);
  return { path, radii: out };
}

/** A flat shape's edge, point by point, anticlockwise as the viewer sees it. */
export type Outline = readonly (readonly [number, number])[];

/** A box with round corners, `w` and `h` from the middle to the edge. */
export function boxOutline(w: number, h: number, r: number, steps = 5): Outline {
  const out: [number, number][] = [];
  const corners: [number, number, number][] = [[w - r, h - r, 0], [r - w, h - r, 1], [r - w, r - h, 2], [w - r, r - h, 3]];
  for (const [x, y, quarter] of corners) {
    for (let i = 0; i <= steps; i++) {
      const a = (Math.PI / 2) * (quarter + i / steps);
      out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    }
  }
  return out;
}

/** A star, one point straight up. `waist` is how far in the dips between its points are. */
export function starOutline(r: number, waist = 0.5, points = 5): Outline {
  return Array.from({ length: points * 2 }, (_, i) => {
    const a = Math.PI / 2 + (Math.PI * i) / points;
    const far = i % 2 ? r * waist : r;
    return [Math.cos(a) * far, Math.sin(a) * far] as const;
  });
}

/** A heart, `r` from its middle to its sides. */
export function heartOutline(r: number, steps = 32): Outline {
  return Array.from({ length: steps }, (_, i) => {
    const a = -Math.PI / 2 + (Math.PI * 2 * (i + 0.5)) / steps;
    // The well-known curve, turned to start at its point and run the way the others do.
    const t = a + Math.PI / 2 + Math.PI;
    const x = -16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    return [(x / 16) * r, ((y + 2.5) / 16) * r] as const;
  });
}

export class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly extra: number[] = [];
  private readonly thin: number[] = [];
  private readonly indices: number[] = [];
  private readonly stack: Placing[] = [];

  /** Everything made inside `make` is turned by `rot` and then moved to `at`. Placings nest. */
  place(at: V3, rot: V3, make: () => void): this {
    this.stack.push({ at, rot });
    make();
    this.stack.pop();
    return this;
  }

  /** A ball, or a squashed one. `from` and `to` (0 at the top … 1 at the bottom) keep only a band of it: a dome, a bowl. */
  ball(centre: V3, radii: V3, slot: number, opts: { rings?: number; segments?: number; from?: number; to?: number } = {}): this {
    const rings = opts.rings ?? 14, segments = opts.segments ?? 20;
    const from = opts.from ?? 0, to = opts.to ?? 1;
    const first = this.count;
    for (let r = 0; r <= rings; r++) {
      const theta = Math.PI * (from + ((to - from) * r) / rings);
      const st = Math.sin(theta), ct = Math.cos(theta);
      for (let s = 0; s <= segments; s++) {
        const phi = (Math.PI * 2 * s) / segments;
        const d: V3 = [st * Math.cos(phi), ct, st * Math.sin(phi)];
        this.vertex(
          [centre[0] + d[0] * radii[0], centre[1] + d[1] * radii[1], centre[2] + d[2] * radii[2]],
          unit([d[0] / radii[0], d[1] / radii[1], d[2] / radii[2]]),
          slot,
        );
      }
    }
    this.grid(first, rings, segments);
    return this;
  }

  /**
   * A tube along a path, as thick at each point as `radius` says. `closed` joins the end to the
   * start (a ring); otherwise the ends are capped. A list of slots colours it in bands, one after the
   * other along the path.
   */
  tube(path: readonly V3[], radius: number | readonly number[], slot: number | readonly number[], opts: { segments?: number; closed?: boolean } = {}): this {
    const segments = opts.segments ?? 10;
    const n = path.length;
    if (n < 2) return this;
    const closed = opts.closed === true;
    const bands = typeof slot === "number" ? [slot] : slot;
    const steps = closed ? n : n - 1;
    /** The band the stretch after point `i` is in. */
    const band = (i: number): number => bands[Math.min(bands.length - 1, Math.floor((Math.min(i, steps - 1) * bands.length) / steps))];
    const rad = (i: number): number => (typeof radius === "number" ? radius : radius[Math.min(i, radius.length - 1)]);
    // Which way the path runs at a point. Where it doubles back on itself, it keeps `otherwise`.
    const tangent = (i: number, otherwise: V3): V3 => {
      const a = path[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
      const b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      return towards(sub(b, a), otherwise);
    };
    // A side direction carried along the path, so the tube never twists.
    let t = tangent(0, [0, 1, 0]);
    let side = unit(cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const first = this.count;
    let rows = 0;
    for (let i = 0; i <= steps; i++) {
      const at = path[i % n];
      const next = tangent(i % n, t);
      side = carry(side, t, next);
      t = next;
      // Square it up again: over a long path the small errors would otherwise add up.
      side = towards(sub(side, scale(t, dot(side, t))), side);
      const up = cross(t, side);
      // Where one band meets the next there is a ring of points for each, so no colour runs into another.
      const before = band(Math.max(0, i - 1)), after = band(i);
      for (const colour of before === after ? [after] : [before, after]) {
        for (let s = 0; s <= segments; s++) {
          const a = (Math.PI * 2 * s) / segments;
          const out = add(scale(side, Math.cos(a)), scale(up, Math.sin(a)));
          this.vertex(add(at, scale(out, rad(i % n))), out, colour, rad(i % n));
        }
        rows++;
      }
    }
    this.grid(first, rows - 1, segments);
    if (!closed) {
      for (const end of [0, n - 1]) {
        const dir = scale(tangent(end, t), end === 0 ? -1 : 1);
        const centre = this.count;
        this.vertex(path[end], dir, band(end));
        const ring = first + (end === 0 ? 0 : rows - 1) * (segments + 1);
        for (let s = 0; s < segments; s++) this.indices.push(centre, ring + s, ring + s + 1);
      }
    }
    return this;
  }

  /** A ring: a tube bent into a circle (or an oval) that lies flat, facing +y. */
  ring(centre: V3, radii: readonly [number, number], thick: number, slot: number, opts: { steps?: number; segments?: number } = {}): this {
    const steps = opts.steps ?? 28;
    const path: V3[] = [];
    for (let i = 0; i < steps; i++) {
      const a = (Math.PI * 2 * i) / steps;
      path.push([centre[0] + Math.cos(a) * radii[0], centre[1], centre[2] + Math.sin(a) * radii[1]]);
    }
    return this.tube(path, thick, slot, { segments: opts.segments ?? 8, closed: true });
  }

  /**
   * A profile turned about the y axis, like a pot on a wheel. Each point is how far out and how
   * high. `squash` flattens the round into an oval front to back.
   */
  turned(profile: readonly (readonly [number, number])[], slot: number, opts: { segments?: number; squash?: number } = {}): this {
    const segments = opts.segments ?? 28;
    const squash = opts.squash ?? 1;
    const first = this.count;
    const n = profile.length;
    for (let i = 0; i < n; i++) {
      const a = profile[Math.max(0, i - 1)], b = profile[Math.min(n - 1, i + 1)];
      // The profile's own normal: its direction turned a quarter.
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nr = (b[1] - a[1]) / len, ny = -(b[0] - a[0]) / len;
      for (let s = 0; s <= segments; s++) {
        const phi = (Math.PI * 2 * s) / segments;
        const c = Math.cos(phi), sn = Math.sin(phi);
        this.vertex([profile[i][0] * c, profile[i][1], profile[i][0] * sn * squash], unit([nr * c, ny, (nr * sn) / squash]), slot);
      }
    }
    this.grid(first, n - 1, segments);
    return this;
  }

  /**
   * A flat shape given a thickness and soft edges: a star, a heart, a card. It faces +z with its
   * middle at the origin, and every point of its edge has to be in sight of that middle. `round` is
   * how far in from the edge the front begins to curve away.
   */
  slab(outline: Outline, thick: number, slot: number, opts: { round?: number } = {}): this {
    const n = outline.length, half = thick / 2;
    const round = opts.round ?? Math.min(half, 0.012);
    const out = outline.map((_, i): V3 => {
      const a = outline[(i + n - 1) % n], b = outline[(i + 1) % n];
      return towards([b[1] - a[1], a[0] - b[0], 0], [0, 0, 1]);
    });
    const first = this.count;
    // The front, its curved edge, the side, and the same again to the back: a ring of points each.
    const rings: [number, number, boolean][] = [[round, half, true], [0, half - round * 0.8, false], [0, round * 0.8 - half, false], [round, -half, true]];
    for (const [inset, z, flat] of rings) {
      for (let i = 0; i <= n; i++) {
        const [x, y] = outline[i % n], o = out[i % n];
        this.vertex([x - o[0] * inset, y - o[1] * inset, z], flat ? [0, 0, Math.sign(z) || 1] : o, slot);
      }
    }
    this.grid(first, rings.length - 1, n);
    for (const [ring, z] of [[0, half], [3, -half]] as const) {
      const middle = this.count;
      this.vertex([0, 0, z], [0, 0, Math.sign(z) || 1], slot);
      for (let i = 0; i < n; i++) this.indices.push(middle, first + ring * (n + 1) + i, first + ring * (n + 1) + i + 1);
    }
    return this;
  }

  /** A flat shape with no thickness, facing +z: a pane of glass. `lit` is which way the light takes it to face. */
  pane(outline: Outline, slot: number, lit?: V3): this {
    return this.fan([0, 0, 0], outline.map(([x, y]): V3 => [x, y, 0]), slot, lit);
  }

  /** A sheet stretched from a middle point to a closed edge round it: a lens that bulges, a drumhead. */
  fan(middle: V3, edge: readonly V3[], slot: number, lit?: V3): this {
    const n = edge.length;
    const first = this.count;
    // The middle faces the way the whole edge does on average, and each point of the edge halfway there.
    let all: V3 = [0, 0, 0];
    const own = edge.map((p, i): V3 => {
      const face = cross(sub(p, middle), sub(edge[(i + 1) % n], middle));
      all = add(all, face);
      return towards(cross(sub(edge[(i + 1) % n], edge[(i + n - 1) % n]), sub(middle, p)), [0, 0, 1]);
    });
    const facing = towards(all, [0, 0, 1]);
    this.vertex(middle, lit ?? facing, slot);
    for (let i = 0; i <= n; i++) this.vertex(edge[i % n], lit ?? towards(add(own[i % n], facing), facing), slot);
    for (let i = 0; i < n; i++) this.indices.push(first, first + 1 + i, first + 2 + i);
    return this;
  }

  /** A round lens facing +z, `bulge` thick in its middle. It bends the light as a whole ball of that size would. */
  lens(r: number, bulge: number, slot: number): this {
    const rings = 7, segments = 30, first = this.count;
    for (let i = 0; i <= rings; i++) {
      const far = (i / rings) * 0.985, high = Math.sqrt(1 - far * far);
      for (let s = 0; s <= segments; s++) {
        const a = (Math.PI * 2 * s) / segments, x = Math.cos(a) * far, y = Math.sin(a) * far;
        this.vertex([x * r, y * r, high * bulge], [x, y, high], slot);
      }
    }
    this.grid(first, rings, segments);
    return this;
  }

  /** Any surface: `at` gives the place for `u` and `v`, each 0…1. `rows` along `u`, `segments` along `v`. */
  sheet(rows: number, segments: number, at: (u: number, v: number) => V3, slot: number): this {
    const first = this.count;
    const h = 1e-3;
    for (let r = 0; r <= rows; r++) {
      for (let s = 0; s <= segments; s++) {
        const u = r / rows, v = s / segments;
        const du = sub(at(Math.min(1, u + h), v), at(Math.max(0, u - h), v)), dv = sub(at(u, Math.min(1, v + h)), at(u, Math.max(0, v - h)));
        this.vertex(at(u, v), towards(cross(du, dv), [0, 1, 0]), slot);
      }
    }
    this.grid(first, rows, segments);
    return this;
  }

  /** A band whose top edge rises to `points` points: a crown. */
  zigzag(radius: number, low: number, dip: number, tip: number, points: number, slot: number): this {
    const first = this.count;
    const steps = points * 2;
    for (let i = 0; i <= steps; i++) {
      // The first point faces the viewer.
      const a = (Math.PI * 2 * i) / steps + Math.PI / 2;
      const out: V3 = [Math.cos(a), 0, Math.sin(a)];
      this.vertex([out[0] * radius, low, out[2] * radius], out, slot);
      this.vertex([out[0] * radius, i % 2 === 0 ? tip : dip, out[2] * radius], out, slot);
    }
    for (let i = 0; i < steps; i++) {
      const a = first + i * 2;
      this.indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    return this;
  }

  /** How many vertices so far. */
  get count(): number {
    return this.positions.length / 3;
  }

  /** The finished mesh, `size` times as large as it was made. */
  build(size = 1): Mesh {
    if (this.count > 65535) throw new Error("A mesh has too many vertices for 16-bit indices.");
    return {
      positions: Float32Array.from(this.positions, (v) => v * size),
      normals: new Float32Array(this.normals),
      extra: new Float32Array(this.extra),
      thin: new Float32Array(this.thin),
      indices: new Uint16Array(this.indices),
    };
  }

  private vertex(p: V3, n: V3, extra: number, thin = 0): void {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      const s = this.stack[i];
      p = add(spin(p, s.rot), s.at);
      n = spin(n, s.rot);
    }
    this.positions.push(p[0], p[1], p[2]);
    this.normals.push(n[0], n[1], n[2]);
    this.extra.push(extra);
    this.thin.push(thin);
  }

  /** Two triangles per cell of a grid of vertices laid down row by row. */
  private grid(first: number, rows: number, segments: number): void {
    const cols = segments + 1;
    for (let r = 0; r < rows; r++) {
      for (let s = 0; s < segments; s++) {
        const a = first + r * cols + s, b = a + cols;
        this.indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
}

/** Every index points at a vertex, every number is finite and every normal is unit length. For tests. */
export function meshProblems(m: Mesh): string[] {
  const out: string[] = [];
  const count = m.positions.length / 3;
  if (m.normals.length !== m.positions.length) out.push("normals and positions differ in length");
  if (m.extra.length !== count) out.push("extra is not one number per vertex");
  if (m.indices.length % 3 !== 0) out.push("indices are not whole triangles");
  for (const i of m.indices) {
    if (i >= count) {
      out.push(`index ${i} is past the last vertex`);
      break;
    }
  }
  for (let i = 0; i < m.positions.length; i++) {
    if (!Number.isFinite(m.positions[i]) || !Number.isFinite(m.normals[i])) {
      out.push("a position or a normal is not a number");
      break;
    }
  }
  for (let v = 0; v < count; v++) {
    const len = Math.hypot(m.normals[v * 3], m.normals[v * 3 + 1], m.normals[v * 3 + 2]);
    if (Math.abs(len - 1) > 0.01) {
      out.push(`normal ${v} is ${len.toFixed(3)} long`);
      break;
    }
  }
  return out;
}

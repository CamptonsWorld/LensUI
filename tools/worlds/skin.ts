/**
 * Finds where the discs of a scene go: all over the skin of its shapes, close enough together that nothing
 * shows between them (docs/plans/splat-worlds.md).
 */
import type { Solid } from "./sculpt";
import { length, unit, type Shape, type Vec3 } from "./shapes";

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** How far a place is from the nearest of these shapes, below 0 inside one. */
export const nearest = (list: Shape[], x: number, y: number, z: number) => {
  let m = 1e9;
  for (const s of list) m = Math.min(m, s.dist(x, y, z));
  return m;
};
/** The shapes that may lie nearer to a place than `far`. */
export const within = <T extends Shape>(list: T[], x: number, y: number, z: number, far: number) =>
  list.filter((s) => length(x - s.centre[0], y - s.centre[1], z - s.centre[2]) - s.reach < far);

/** A place on the skin, the way the skin faces there, and the shape it belongs to. */
export interface Point {
  at: Vec3;
  faces: Vec3;
  solid: Solid;
}

/** Size of a disc against its grid cell: a little more than half, so neighbours overlap. */
export const DISC_SIZE = 0.86;

/** A point on the skin for every grid cell it passes through, and more where discs there would leave a gap. */
export function coverSkin(solids: Solid[], cell: number, eye: Vec3, rnd: () => number): Point[] {
  const low: Vec3 = [1e9, 1e9, 1e9];
  const high: Vec3 = [-1e9, -1e9, -1e9];
  for (const s of solids) {
    for (let k = 0; k < 3; k++) {
      low[k] = Math.min(low[k], s.centre[k] - s.reach);
      high[k] = Math.max(high[k], s.centre[k] + s.reach);
    }
  }
  // Blocks of 8 × 8 × 8 cells, then of 4 and of 2: one with no skin in it is skipped in one go.
  const SIDE = 8;
  const block = SIDE * cell;
  const half = (block * Math.sqrt(3)) / 2;
  const blocks = low.map((v, k) => Math.ceil((high[k] - v) / block));
  const e = cell * 0.35;
  const slack = cell * 0.02;
  const out: Point[] = [];
  const starts = new Map<number, { start: Vec3; far: number }>();
  const skinned: { near: Solid[]; from: Vec3; point: Point }[] = [];
  const byCell = new Map<number, Point[]>();
  const cellOf = (at: Vec3, dx = 0, dy = 0, dz = 0) => {
    const [i, j, k] = at.map((v, n) => Math.floor((v - low[n]) / cell) + 1);
    return ((k + dz) * 8192 + j + dy) * 8192 + i + dx;
  };
  const around = (at: Vec3) => Array.from({ length: 27 }, (_, i) => byCell.get(cellOf(at, (i % 3) - 1, (Math.floor(i / 3) % 3) - 1, Math.floor(i / 9) - 1)) ?? []).flat();
  const keep = (point: Point) => {
    out.push(point);
    const home = cellOf(point.at);
    if (!byCell.get(home)?.push(point)) byCell.set(home, [point]);
  };
  // A flat floor that lies right between two layers of cells belongs to both. The first one, below, keeps it.
  const taken = new Set<number>();
  const cellAt = (x0: number, y0: number, z0: number, axis: number, on: number) => {
    const [i, j, k] = [x0, y0, z0].map((v, n) => Math.round((v - low[n]) / cell) + (n === axis ? on : 0));
    return ((k * 8192 + j) * 8192 + i) * 3 + axis;
  };

  /** Which way the distance to the skin grows, and how fast, measured at four corners around a point. */
  const growth = (near: Solid[], [x, y, z]: Vec3): Vec3 => {
    const a = nearest(near, x + e, y - e, z - e);
    const b = nearest(near, x - e, y - e, z + e);
    const c = nearest(near, x - e, y + e, z - e);
    const f = nearest(near, x + e, y + e, z + e);
    return [(a - b - c + f) / (4 * e), (-a - b + c + f) / (4 * e), (-a + b - c + f) / (4 * e)];
  };
  const closest = (near: Solid[], at: Vec3) => near.reduce((best, s) => (s.dist(...at) < best.dist(...at) ? s : best));

  /** Slides a point onto the skin along the way the distance grows. */
  const slide = (near: Solid[], from: Vec3, far = nearest(near, ...from)): Point | null => {
    const at: Vec3 = [...from];
    let d = far;
    if (Math.abs(d) > cell * 1.1) return null;
    let g: Vec3 = [0, 1, 0];
    for (let i = 0; i < 3; i++) {
      g = growth(near, at);
      const steep = g[0] ** 2 + g[1] ** 2 + g[2] ** 2 || 1e-9;
      for (let k = 0; k < 3; k++) at[k] -= (g[k] * d) / steep;
      d = nearest(near, ...at);
      if (Math.abs(d) < cell * 0.02) break;
    }
    if (Math.abs(d) > cell * 0.25) return null;
    return { at, faces: unit(g), solid: closest(near, at) };
  };

  const inside = (at: Vec3, from: Vec3) => at.every((v, k) => v > from[k] - slack && v < from[k] + cell + slack);
  const settle = (near: Solid[], x0: number, y0: number, z0: number) => {
    const from: Vec3 = [x0, y0, z0];
    let point: Point | null = null;
    // From inside a thin plate a point may slide to its far side: other starts find the side that lies in this cell.
    for (let i = 0; i < 4; i++) {
      const start = from.map((v) => v + cell * (i ? rnd() : 0.3 + 0.4 * rnd())) as Vec3;
      const far = nearest(near, ...start);
      if (!i) starts.set(cellOf(start), { start, far });
      if (Math.abs(far) > cell * 1.1) break;
      const found = slide(near, start, far);
      point ??= found;
      if (!found || !inside(found.at, from)) continue;
      point = found;
      break;
    }
    if (!point) return;
    skinned.push({ near, from, point });
    // Now in a neighbour's cell, which has a point of its own.
    const { at } = point;
    if (!inside(at, from)) return;
    if (at.some((v, k) => v < from[k] + slack && taken.has(cellAt(x0, y0, z0, k, 0)))) return;
    at.forEach((v, k) => v > from[k] + cell - slack && taken.add(cellAt(x0, y0, z0, k, 1)));
    keep(point);
  };

  const split = (near: Solid[], [x, y, z]: Vec3, cells: number) => {
    const side = cells * cell;
    const reach = (side * Math.sqrt(3)) / 2;
    for (let i = 0; i < 8; i++) {
      const at: Vec3 = [x + (i & 1) * side, y + ((i >> 1) & 1) * side, z + (i >> 2) * side];
      if (cells === 1) {
        settle(near, ...at);
        continue;
      }
      const d = nearest(near, at[0] + side / 2, at[1] + side / 2, at[2] + side / 2);
      if (d < reach * 1.5 + cell && d > -reach * 1.6 - cell) split(near, at, cells / 2);
    }
  };

  for (let bz = 0; bz < blocks[2]; bz++)
    for (let by = 0; by < blocks[1]; by++)
      for (let bx = 0; bx < blocks[0]; bx++) {
        const corner: Vec3 = [low[0] + bx * block, low[1] + by * block, low[2] + bz * block];
        const mid = corner.map((v) => v + block / 2) as Vec3;
        const near = within(solids, ...mid, half + cell * 2);
        if (!near.length) continue;
        const d = nearest(near, ...mid);
        if (d > half * 1.5 + cell || d < -half * 1.6) continue;
        split(near, corner, SIDE / 2);
      }

  // One point to a cell leaves gaps, most of them along sharp edges, where the sky would show through. So more
  // places are tried in every cell, and one that no disc covers gets a disc of its own.
  const wide = (cell * DISC_SIZE) ** 2;
  const covered = (by: Point[], [x, y, z]: Vec3, faces: Vec3, from: Vec3) => {
    for (const p of by) {
      const level = dot(from, p.faces);
      if (level < 0.05 || dot(faces, p.faces) < 0.3) continue;
      const [ox, oy, oz] = [p.at[0] - x, p.at[1] - y, p.at[2] - z];
      const up = (ox * p.faces[0] + oy * p.faces[1] + oz * p.faces[2]) / level;
      if ((ox - from[0] * up) ** 2 + (oy - from[1] * up) ** 2 + (oz - from[2] * up) ** 2 < wide) return true;
    }
    return false;
  };
  for (const { near: wider, from, point } of skinned) {
    const { at: home, faces } = point;
    const middle = from.map((v) => v + cell / 2) as Vec3;
    // Flat skin that passes by a cell has nothing to fill in it.
    const past = Math.abs(dot(middle, faces) - dot(home, faces)) > (cell / 2) * (Math.abs(faces[0]) + Math.abs(faces[1]) + Math.abs(faces[2]));
    const near = within(wider, ...middle, cell * 2.5);
    const along = unit(Math.abs(faces[1]) < 0.9 ? [faces[2], 0, -faces[0]] : [0, -faces[2], faces[1]]);
    const across: Vec3 = [faces[1] * along[2] - faces[2] * along[1], faces[2] * along[0] - faces[0] * along[2], faces[0] * along[1] - faces[1] * along[0]];
    const flatAt = (way: Vec3, k: number) => Math.abs(nearest(near, home[0] + way[0] * k, home[1] + way[1] * k, home[2] + way[2] * k)) < cell * 0.03;
    const even = flatAt(along, cell) && flatAt(along, -cell) && flatAt(across, cell) && flatAt(across, -cell);
    if (even && past) continue;

    const by = around(middle);
    const add = (more: Point | null) => {
      if (!more) return;
      keep(more);
      by.push(more);
    };
    if (even) {
      // All of a flat piece is looked at, a fifth of a cell apart: seen from low down, a small gap in a floor is a dark dot.
      const drop = dot(middle, faces) - dot(home, faces);
      for (let u = -0.9; u < 1; u += 0.2)
        for (let v = -0.9; v < 1; v += 0.2) {
          const at = middle.map((m, k) => m - faces[k] * drop + (along[k] * u + across[k] * v) * cell) as Vec3;
          if (inside(at, from) && !covered(by, at, faces, faces)) add(slide(near, at));
        }
      continue;
    }
    for (let i = 0; i < 10; i++) {
      const start: Vec3 = [from[0] + cell * rnd(), from[1] + cell * rnd(), from[2] + cell * rnd()];
      const place = slide(near, start);
      if (!place || !inside(place.at, from)) continue;
      const sight = unit(eye.map((v, k) => v - place.at[k]) as Vec3);
      const hidden = dot(sight, place.faces) < 0.1 || covered(by, place.at, place.faces, sight);
      if (!hidden || !covered(by, place.at, place.faces, place.faces)) add(place);
    }
  }

  // Nothing slides onto the side of a step, such as a kerb: there the distance jumps from below 0 to above it.
  for (const [home, one] of starts) {
    for (const next of [1, 8192, 8192 * 8192]) {
      const two = starts.get(home + next);
      if (!two || one.far > 0 === two.far > 0) continue;
      let [inner, outer] = one.far > 0 ? [two, one] : [one, two];
      const near = within(solids, ...one.start, cell * 3);
      if (!near.length) throw new Error(`A shape goes on past its reach, near ${one.start.map((v) => v.toFixed(2)).join(", ")}: give it a larger one.`);
      for (let i = 0; i < 6; i++) {
        const start = inner.start.map((v, k) => (v + outer.start[k]) / 2) as Vec3;
        const far = nearest(near, ...start);
        if (far > 0) outer = { start, far };
        else inner = { start, far };
      }
      if (outer.far - inner.far < cell * 0.2) continue;
      const at = outer.start;
      const faces = unit(growth(near, at));
      if (!covered(around(at), at, faces, faces)) keep({ at, faces, solid: closest(near, inner.start) });
    }
  }
  return out;
}

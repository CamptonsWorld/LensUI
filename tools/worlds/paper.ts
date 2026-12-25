import type { Kit } from "./kit";
import { Thing, type Paint } from "./sculpt";
import { clamp, length, mix, random, remembered, shape, unit, type Shape, type Vec3 } from "./shapes";

/** One piece of paper: its colour, what is printed on it, its other side, and the lighter line where it is folded. */
export interface Sheet {
  front: Paint;
  /** Left out, only the front is seen, as on a box that stays shut. */
  back?: Paint;
  crease?: Paint;
  /** A pattern on the front, in the scene's units along its first edge and away from it. Null leaves the paper as it is. */
  print?: (along: number, away: number) => Paint | null;
}

const less = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const by = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const plus = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const middle = (list: Vec3[]): Vec3 => by(list.reduce((sum, p) => plus(sum, p)), 1 / list.length);

/** The grid that the discs along the edges of a side lie on: one pixel of the finished picture. */
const FINE = 0.0143;
/** A disc's radius against its grid, so that nothing shows between them. */
const COVERS = 0.78;

interface Side {
  corners: Vec3[];
  faces: Vec3;
  sheet: Sheet;
}

/** How far a point is from a triangle. */
function fromTriangle(a: Vec3, b: Vec3, c: Vec3): (x: number, y: number, z: number) => number {
  const faces = unit(cross(less(b, a), less(c, a)));
  const edges = ([[a, b], [b, c], [c, a]] as const).map(([from, to]) => {
    const way = less(to, from);
    return { from, way, long: dot(way, way) || 1, inwards: cross(faces, way) };
  });
  return (x, y, z) => {
    let over = true;
    let least = 1e9;
    for (const { from, way, long, inwards } of edges) {
      const [dx, dy, dz] = [x - from[0], y - from[1], z - from[2]];
      if (dx * inwards[0] + dy * inwards[1] + dz * inwards[2] < 0) over = false;
      const t = clamp((dx * way[0] + dy * way[1] + dz * way[2]) / long, 0, 1);
      least = Math.min(least, length(dx - way[0] * t, dy - way[1] * t, dz - way[2] * t));
    }
    return over ? Math.abs((x - a[0]) * faces[0] + (y - a[1]) * faces[1] + (z - a[2]) * faces[2]) : least;
  };
}

/**
 * Something folded from paper: flat sides with straight edges, and a lighter line wherever two of them meet.
 * A side is given by its corners in order. Its front looks away from the `heart` of the model, or towards the
 * point a side is given.
 */
export class Folded {
  private readonly sides: Side[] = [];

  constructor(private readonly heart: Vec3 = [0, 0.15, 0]) {}

  side(sheet: Sheet, corners: Vec3[], towards?: Vec3): this {
    const up = unit(cross(less(corners[1], corners[0]), less(corners[2], corners[0])));
    const at = middle(corners);
    const out = dot(up, towards ? less(towards, at) : less(at, this.heart)) < 0;
    this.sides.push({ corners: out ? [...corners].reverse() : corners, faces: out ? by(up, -1) : up, sheet });
    return this;
  }

  /** The same side left and right of the middle. */
  both(sheet: Sheet, corners: Vec3[], towards?: Vec3): this {
    const other = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
    return this.side(sheet, corners, towards).side(sheet, corners.map(other), towards && other(towards));
  }

  /** All of it, ready to be put somewhere. It throws a shadow unless told otherwise. */
  thing({ shadow = true } = {}): Thing {
    const thing = new Thing();
    for (const s of this.sides) cover(thing, s);
    this.creases(thing);
    if (shadow) thing.add(this.shade(), () => null, { shadow: "only" });
    return thing;
  }

  private creases(thing: Thing): void {
    const key = (p: Vec3) => p.map((v) => Math.round(v * 500)).join();
    const edges = new Map<string, { from: Vec3; to: Vec3; sides: Side[] }>();
    for (const side of this.sides) {
      side.corners.forEach((from, i) => {
        const to = side.corners[(i + 1) % side.corners.length];
        const name = [key(from), key(to)].sort().join("|");
        const edge = edges.get(name) ?? { from, to, sides: [] };
        edge.sides.push(side);
        edges.set(name, edge);
      });
    }
    for (const { from, to, sides } of edges.values()) {
      const line = sides.find((s) => s.sheet.crease !== undefined)?.sheet.crease;
      if (line === undefined || sides.length < 2 || dot(sides[0].faces, sides[1].faces) > 0.995) continue;
      crease(thing, from, to, unit(plus(sides[0].faces, sides[1].faces)), line);
    }
  }

  /** The model as a shape that is only there to throw a shadow. */
  private shade(): Shape {
    const triangles = this.sides.flatMap(({ corners: [a, ...rest] }) => rest.slice(1).map((c, i) => fromTriangle(a, rest[i], c)));
    const all = this.sides.flatMap((s) => s.corners);
    const centre = middle(all);
    const reach = Math.max(...all.map((p) => length(...less(p, centre)))) + 0.03;
    return remembered(shape((x, y, z) => triangles.reduce((least, t) => Math.min(least, t(x, y, z)), 1e9) - 0.02, centre, reach), 0.03);
  }
}

/** A lighter line on a fold. */
export function crease(thing: Thing, from: Vec3, to: Vec3, faces: Vec3, paint: Paint, r = 0.0098): void {
  const way = less(to, from);
  const count = Math.max(1, Math.round(length(...way) / FINE));
  const { mat, tone } = typeof paint === "number" ? { mat: paint, tone: 1 } : { tone: 1, ...paint };
  const light = { from: plus(from, way, 0.5) };
  for (let i = 0; i <= count; i++) thing.disc({ at: plus(plus(from, way, i / count), faces, 0.007), faces, r, mat, tone, light });
}

/** Covers one flat side with discs: large ones inside, small ones along the edges and under a print. */
function cover(thing: Thing, { corners, faces, sheet }: Side): void {
  const across = unit(less(corners[1], corners[0]));
  const away = cross(faces, across);
  const flat = corners.map((p): [number, number] => [dot(less(p, corners[0]), across), dot(less(p, corners[0]), away)]);
  /** How far inside a place is; below 0 it is outside. Every side has its corners round one way and no hollow. */
  const inside = (a: number, b: number) => Math.min(...flat.map(([x, y], i) => {
    const [u, v] = flat[(i + 1) % flat.length];
    return ((u - x) * (b - y) - (v - y) * (a - x)) / (Math.hypot(u - x, v - y) || 1);
  }));
  const from = middle(corners);
  const put = (a: number, b: number, r: number, paint: Paint, up: number) => {
    const { mat, tone } = typeof paint === "number" ? { mat: paint, tone: 1 } : { tone: 1, ...paint };
    thing.disc({ at: plus(plus(plus(corners[0], across, a), away, b), faces, up), faces: up < 0 ? by(faces, -1) : faces, r, mat, tone, light: { from } });
  };
  const lay = (a: number, b: number, r: number) => {
    put(a, b, r, sheet.front, 0.003);
    if (sheet.back !== undefined) put(a, b, r, sheet.back, -0.003);
  };
  // Large discs where there is room for them, and ever smaller ones towards the edges.
  const fill = (a: number, b: number, size: number) => {
    const room = inside(a, b);
    if (room < -size * 0.71) return;
    if (size < FINE * 1.5) { if (room > -0.002) lay(a, b, size * COVERS); }
    else if (room > size * COVERS - 0.004) lay(a, b, size * COVERS);
    else for (const i of [-1, 1]) for (const j of [-1, 1]) fill(a + (i * size) / 4, b + (j * size) / 4, size / 2);
  };
  const [low, high] = [Math.min, Math.max].map((pick) => [0, 1].map((k) => pick(...flat.map((p) => p[k]))));
  const most = FINE * 8;
  for (let a = low[0] + most / 2; a < high[0] + most / 2; a += most) for (let b = low[1] + most / 2; b < high[1] + most / 2; b += most) fill(a, b, most);
  if (!sheet.print) return;
  for (let a = low[0]; a < high[0]; a += FINE) for (let b = low[1]; b < high[1]; b += FINE) {
    const paint = inside(a, b) > 0.004 ? sheet.print(a, b) : null;
    if (paint !== null) put(a, b, FINE * COVERS, paint, 0.007);
  }
}

/** Land folded from triangles: how high it is at a place, which triangle that is, and its folds. */
export interface FoldedLand {
  height: (x: number, z: number) => number;
  /** How far above the ground a point is, at most: less than its height where a steep side is near. */
  above: (x: number, y: number, z: number) => number;
  piece: (x: number, z: number) => number;
  triangles: { corners: [Vec3, Vec3, Vec3]; faces: Vec3 }[];
  folds: { from: Vec3; to: Vec3; pieces: [number, number]; faces: Vec3 }[];
}

/**
 * Lays a net of triangles over the ground. `at` gives the lines of the net along both sides, `lift` how high it
 * is where two of them cross, and `loose` how far a crossing may stray from its place, so that no two triangles
 * are alike. `keep` names the crossings that stay where they are.
 */
export function foldedLand(at: { x: number[]; z: number[] }, lift: (x: number, z: number, i: number, j: number) => number, o: { loose?: number; keep?: (x: number, z: number) => boolean; seed?: number } = {}): FoldedLand {
  const rnd = random(o.seed ?? 5);
  const stray = o.loose ?? 0.1;
  const knots = at.x.map((x, i) => at.z.map((z, j): Vec3 => {
    const [a, b] = [rnd() - 0.5, rnd() - 0.5].map((v) => v * 2 * stray);
    const [edgeX, edgeZ] = [i === 0 || i === at.x.length - 1, j === 0 || j === at.z.length - 1];
    const still = o.keep?.(x, z);
    const there: [number, number] = [x + (still || edgeX ? 0 : a), z + (still || edgeZ ? 0 : b)];
    return [there[0], lift(there[0], there[1], i, j), there[1]];
  }));
  const triangles: [Vec3, Vec3, Vec3][] = [];
  for (let i = 0; i + 1 < at.x.length; i++) {
    for (let j = 0; j + 1 < at.z.length; j++) {
      const [a, b, c, d] = [knots[i][j], knots[i + 1][j], knots[i + 1][j + 1], knots[i][j + 1]];
      // The fold goes along the diagonal that bends less, so a ridge stays a ridge.
      if (Math.abs(a[1] - c[1]) < Math.abs(b[1] - d[1])) triangles.push([a, b, c], [a, c, d]);
      else triangles.push([a, b, d], [b, c, d]);
    }
  }
  // A map of which triangle lies where: looking a place up in it is much quicker than trying them all.
  const STEP = 0.02;
  const [left, right, back, front] = [at.x[0], at.x[at.x.length - 1], at.z[0], at.z[at.z.length - 1]];
  const [wide, deep] = [Math.ceil((right - left) / STEP) + 1, Math.ceil((front - back) / STEP) + 1];
  const map = new Uint16Array(wide * deep);
  const share = (t: [Vec3, Vec3, Vec3], x: number, z: number) => {
    const [a, b, c] = t;
    const all = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / all;
    const v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / all;
    return [u, v, 1 - u - v];
  };
  for (let i = 0; i < wide; i++) {
    for (let j = 0; j < deep; j++) {
      const inThere = triangles.map((t) => Math.min(...share(t, left + i * STEP, back + j * STEP)));
      map[j * wide + i] = inThere.indexOf(Math.max(...inThere));
    }
  }
  const piece = (x: number, z: number) => map[clamp(Math.round((z - back) / STEP), 0, deep - 1) * wide + clamp(Math.round((x - left) / STEP), 0, wide - 1)];
  const height = (x: number, z: number) => {
    const t = triangles[piece(x, z)];
    return share(t, clamp(x, left, right), clamp(z, back, front)).reduce((sum, s, k) => sum + s * t[k][1], 0);
  };
  const faces = triangles.map(([a, b, c]) => { const n = unit(cross(less(b, a), less(c, a))); return n[1] < 0 ? by(n, -1) : n; });
  // The steepest side within reach of every place, so that a distance is never too long.
  const NEAR = 13;
  const flattest = (list: Float32Array, step: number) => list.map((_, at) => {
    let least = 1;
    for (let k = -NEAR; k <= NEAR; k++) least = Math.min(least, list[at + k * step] ?? 1);
    return least;
  });
  const steep = flattest(flattest(Float32Array.from(map, (k) => faces[k][1]), 1), wide);
  const above = (x: number, y: number, z: number) => (y - height(x, z)) * steep[clamp(Math.round((z - back) / STEP), 0, deep - 1) * wide + clamp(Math.round((x - left) / STEP), 0, wide - 1)];
  const edges = new Map<string, { from: Vec3; to: Vec3; pieces: number[] }>();
  triangles.forEach((t, k) => t.forEach((from, i) => {
    const to = t[(i + 1) % 3];
    const name = [from, to].map((p) => p.map((v) => v.toFixed(4)).join()).sort().join("|");
    const edge = edges.get(name) ?? { from, to, pieces: [] };
    edge.pieces.push(k);
    edges.set(name, edge);
  }));
  const folds = [...edges.values()].flatMap(({ from, to, pieces: [a, b] }) => (b === undefined ? [] : [{ from, to, pieces: [a, b] as [number, number], faces: unit(plus(faces[a], faces[b])) }]));
  return { height, above, piece, triangles: triangles.map((corners, k) => ({ corners, faces: faces[k] })), folds };
}

/** Prints for paper, in two colours. */
export const PRINTS = {
  dots: (mat: Paint, step = 0.1, r = 0.022) => (a: number, b: number): Paint | null => {
    const row = Math.round(b / step);
    const off = row % 2 ? step / 2 : 0;
    return Math.hypot(a - off - Math.round((a - off) / step) * step, b - row * step) < r ? mat : null;
  },
  stripes: (mat: Paint, step = 0.09, wide = 0.4) => (a: number): Paint | null => ((a / step) % 1 + 1) % 1 < wide ? mat : null,
  checks: (mat: Paint, step = 0.07) => (a: number, b: number): Paint | null => ((Math.floor(a / step) + Math.floor(b / step)) % 2 ? mat : null),
  /** Rows of arches, as waves on old cloth. */
  waves: (mat: Paint, step = 0.13) => (a: number, b: number): Paint | null => {
    for (const row of [Math.floor(b / (step / 4)), Math.floor(b / (step / 4)) - 1, Math.floor(b / (step / 4)) - 2]) {
      const off = row % 2 ? step / 2 : 0;
      const r = Math.hypot(a - off - Math.round((a - off) / step) * step, b - (row * step) / 4);
      if (r < step / 2) return Math.abs(r - step * 0.42) < 0.008 || Math.abs(r - step * 0.2) < 0.008 ? mat : null;
    }
    return null;
  },
};

/** A paper colour: whole tones only, so that a flat side is one colour, with a lighter line in every fold. */
export function paperOf(kit: Kit, name: string, o: { surface: "rock" | "grass" | "wall" | "roof" | "wood" | "water" | "light" | "pine" | "cloth" | "bloom" | "metal" | "snow"; gain?: number; glow?: number }): number {
  return kit.mat(name, { gain: 1, glow: 0.1, ...o, grain: 0, whole: true });
}

/** A crane, wings apart: its body with neck and tail, and one wing for each side that turns around the body. */
export function craneOf(sheet: Sheet, inside: Paint, beak = sheet.front): { body: Thing; left: Thing; right: Thing; all: Thing; hinge: number } {
  const body = new Folded([0, 0.08, 0]);
  const top: Vec3 = [0, 0.2, 0];
  const [breast, rump]: Vec3[] = [[0, 0.03, 0.15], [0, 0.03, -0.15]];
  const hip: Vec3 = [0.055, 0.1, 0];
  body.both(sheet, [breast, hip, top]).both(sheet, [rump, hip, top]);
  // Neck and tail are two thin folds each, and the head is bent down.
  const neck: Vec3 = [0, 0.33, 0.3];
  body.both(sheet, [breast, neck, [0.022, 0.1, 0.1]], [9, 0.2, 0.2]).both(sheet, [[0.022, 0.1, 0.1], neck, [0, 0.13, 0.07]], [9, 0.2, 0]);
  body.both({ ...sheet, front: beak }, [neck, [0.012, 0.3, 0.28], [0, 0.245, 0.395]], [9, 0.3, 0.3]);
  body.both(sheet, [rump, [0, 0.36, -0.34], [0.022, 0.1, -0.1]], [9, 0.2, -0.2]).both(sheet, [[0.022, 0.1, -0.1], [0, 0.36, -0.34], [0, 0.13, -0.07]], [9, 0.2, 0]);
  const hinge = 0.1;
  const wing = (k: 1 | -1) => new Folded().side({ ...sheet, back: inside }, [[0.03 * k, hinge, 0.13], [0.42 * k, hinge + 0.1, 0.02], [0.03 * k, hinge + 0.02, 0]], [0, 9, 0]).side({ ...sheet, back: inside }, [[0.03 * k, hinge, -0.13], [0.42 * k, hinge + 0.1, 0.02], [0.03 * k, hinge + 0.02, 0]], [0, 9, 0]).thing();
  const parts = { body: body.thing(), left: wing(-1), right: wing(1) };
  return { ...parts, all: new Thing().with(parts.body).with(parts.left).with(parts.right), hinge };
}

/** A strip folded to and fro like a fan, along a way: `at` gives its left and right edge from 0 to 1. */
export function pleats(folds: number, at: (u: number) => [Vec3, Vec3], sheets: [Sheet, Sheet], lift: (u: number, up: boolean) => Vec3, towards: Vec3): Folded {
  const strip = new Folded();
  const edge = (i: number) => at(i / folds).map((p) => plus(p, lift(i / folds, i % 2 === 1))) as [Vec3, Vec3];
  for (let i = 0; i < folds; i++) {
    const [[a, b], [c, d]] = [edge(i), edge(i + 1)];
    strip.side(sheets[i % 2], [a, b, d, c], towards);
  }
  return strip;
}

/** A round fan with its ends joined, facing +z: a paper sun, or with less than a full turn a cloud. */
export function rosette(r: number, folds: number, sheets: [Sheet, Sheet], o: { inner?: number; from?: number; round?: number; deep?: number } = {}): Folded {
  const { inner = r * 0.18, from = 0, round = Math.PI * 2, deep = 0.05 } = o;
  const fan = new Folded();
  const spoke = (i: number): [Vec3, Vec3] => {
    const a = from + (round * i) / folds;
    const z = i % 2 ? deep : 0;
    return [[Math.cos(a) * inner, Math.sin(a) * inner, z * 0.4], [Math.cos(a) * r, Math.sin(a) * r, z]];
  };
  for (let i = 0; i < folds; i++) {
    const [[a, b], [c, d]] = [spoke(i), spoke(i + 1)];
    fan.side(sheets[i % 2], [a, b, d, c], [0, 0, 99]);
  }
  return fan;
}

/** A tree of paper: hats folded from squares, one on the other. */
export function paperPine(sheets: Sheet[], trunk: Sheet, high: number, wide: number): Folded {
  const tree = new Folded([0, high * 0.45, 0]);
  const foot = high * 0.14;
  const square = (r: number, y: number, turn: number) => [0, 1, 2, 3].map((k): Vec3 => [Math.cos((k + turn) * (Math.PI / 2)) * r, y, Math.sin((k + turn) * (Math.PI / 2)) * r]);
  const stem = [square(wide * 0.13, 0, 0.5), square(wide * 0.13, foot * 1.4, 0.5)];
  for (let k = 0; k < 4; k++) tree.side(trunk, [stem[0][k], stem[0][(k + 1) % 4], stem[1][(k + 1) % 4], stem[1][k]]);
  sheets.forEach((sheet, i) => {
    const low = foot + (high - foot) * (i / (sheets.length + 0.55));
    const top = Math.min(high, low + (high - foot) * (1.65 / (sheets.length + 0.55)));
    const rim = square(wide * mix(1, 0.45, i / Math.max(1, sheets.length - 1)), low, 0.18);
    for (let k = 0; k < 4; k++) tree.side(sheet, [rim[k], rim[(k + 1) % 4], [0, top, 0]]);
  });
  return tree;
}

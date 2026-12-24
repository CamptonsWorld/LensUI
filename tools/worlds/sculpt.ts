/**
 * Turns shapes into discs (docs/plans/splat-worlds.md, "Making a world").
 *
 * The skin of every shape is covered with small flat discs, one to a grid cell, each facing the way
 * the skin faces. What light reaches a disc is worked out here, once: soft light from all around, the
 * Moon or the Sun with its shadow, and the lamps with theirs. So Lens only has to draw it.
 */
import type { Daylight } from "../../src/studio/backdrop/engine/world-colours";
import { DISC, DISC_BYTES, WORLD_LIMITS, type Surface, type World, type WorldAct, type WorldAir, type WorldBurst, type WorldHeader, type WorldPart, type WorldSpot } from "../../src/studio/backdrop/engine/world-file";
import { clamp, length, placed, random, turning, unit, type Shape, type Vec3 } from "./shapes";

export interface Material {
  name: string;
  surface: Surface;
  gain: number;
  glow?: number;
  /** The group of lamps it belongs to. Left out, it always shines. */
  group?: 0 | 1;
  soft?: boolean;
  /** How much the light differs from disc to disc, so a surface isn't flat. */
  grain?: number;
}

/** What a surface is at one place: a material, or a material a little lighter or darker. */
export type Paint = number | { mat: number; tone?: number };
/** `null` leaves the skin open there: glass is a ball with only its inside painted. */
export type Painter = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => Paint | null;

/** How a shape is added: with a moving part, bending in the wind, moving another way (DISC), casting no shadow. */
interface How {
  part?: number;
  sway?: (x: number, y: number, z: number) => number;
  moves?: number;
  shadow?: boolean;
}

interface LooseDiscIn {
  at: Vec3;
  faces: Vec3;
  r: number;
  mat: number;
  moves?: number;
  start?: number;
  tone?: number;
  light?: LooseDisc["light"];
}

interface LampIn {
  reach: number;
  power: number;
  group?: 0 | 1;
  halo?: number;
  /** The moving part it hangs on. */
  part?: number;
}

/**
 * Something to set down in a world once or many times: a house, a tree, a cat. It is made standing on
 * the ground at (0, 0, 0) and facing +z; its paint and its bending are worked out where it was made.
 */
export class Thing {
  readonly solids: { shape: Shape; paint: Paint | Painter; how: How }[] = [];
  readonly discs: LooseDiscIn[] = [];
  readonly lamps: [Vec3, LampIn][] = [];

  add(s: Shape, paint: Paint | Painter, how: How = {}): this {
    this.solids.push({ shape: s, paint, how });
    return this;
  }

  disc(d: LooseDiscIn): this {
    this.discs.push(d);
    return this;
  }

  lamp(at: Vec3, o: LampIn): this {
    this.lamps.push([at, o]);
    return this;
  }

  /** With another thing on it, moved and turned. */
  with(other: Thing, at: Vec3 = [0, 0, 0], yaw = 0, size = 1): this {
    const moved = move(other, at, yaw, size);
    this.solids.push(...moved.solids);
    this.discs.push(...moved.discs);
    this.lamps.push(...moved.lamps);
    return this;
  }
}

function move(t: Thing, at: Vec3, yaw: number, size: number): Thing {
  const out = new Thing();
  const there = turning([0, 1, 0], yaw);
  const back = turning([0, 1, 0], -yaw);
  const to = (p: Vec3): Vec3 => {
    const v = there(p[0] * size, p[1] * size, p[2] * size);
    return [v[0] + at[0], v[1] + at[1], v[2] + at[2]];
  };
  const from = (x: number, y: number, z: number): Vec3 => {
    const v = back(x - at[0], y - at[1], z - at[2]);
    return [v[0] / size, v[1] / size, v[2] / size];
  };
  for (const { shape: s, paint, how } of t.solids) {
    const { sway } = how;
    out.add(placed(s, at, yaw, size), typeof paint === "function" ? (x, y, z, nx, ny, nz) => paint(...from(x, y, z), ...back(nx, ny, nz)) : paint, {
      ...how,
      ...(sway ? { sway: (x: number, y: number, z: number) => sway(...from(x, y, z)) } : {}),
    });
  }
  for (const d of t.discs) out.disc({ ...d, at: to(d.at), faces: there(...d.faces), r: d.r * size });
  for (const [p, o] of t.lamps) out.lamp(to(p), { ...o, reach: o.reach * size });
  return out;
}

interface Solid extends Shape {
  paint: Paint | Painter;
  part?: number;
  sway?: How["sway"];
  moves?: number;
  shadow: boolean;
}

interface Lamp {
  at: Vec3;
  /** How far it lights, how strongly, and how large its halo is. */
  reach: number;
  power: number;
  group: 0 | 1;
  halo: number;
  part?: number;
}

interface LooseDisc {
  at: Vec3;
  faces: Vec3;
  r: number;
  mat: number;
  moves: number;
  start: number;
  tone: number;
  /** Soft light, Moon, lamps of group 0 and 1. Left out, it is worked out like the rest. */
  light?: [number, number, number, number];
}

/** One disc, before it is packed. */
interface Disc {
  at: Vec3;
  faces: Vec3;
  r: number;
  mat: number;
  soft: number;
  key: number;
  lamps: [number, number];
  moves: number;
  start: number;
}

/** What a touch sets off. Each of these gives one act for `Scene.spot`; `after` waits, in seconds. */
const moved = (kind: "swing" | "hop" | "spin" | "go" | "flip", part: number, seconds: number, o: { turn?: number; move?: Vec3; after?: number }): WorldAct => ({ do: kind, part, turn: o.turn ?? 0, move: o.move ?? [0, 0, 0], seconds, after: o.after ?? 0 });
export const act = {
  /** Swings out by `turn` (radians) or `move`, and settles. */
  swing: (part: number, seconds: number, o: { turn?: number; move?: Vec3; after?: number }) => moved("swing", part, seconds, o),
  /** Jumps `height` up and lands again, tipping by `turn` on the way. */
  hop: (part: number, seconds: number, height: number, o: { turn?: number; after?: number } = {}) => moved("hop", part, seconds, { ...o, move: [0, height, 0] }),
  /** Out along `move` and back in one curve. Together with `go` it bends the way there. */
  bow: (part: number, seconds: number, move: Vec3, after = 0) => moved("hop", part, seconds, { move, after }),
  /** Turns around `turns` times, faster and then slower. */
  spin: (part: number, seconds: number, turns: number, o: { move?: Vec3; after?: number } = {}) => moved("spin", part, seconds, { ...o, turn: Math.round(turns) * Math.PI * 2 }),
  /** Goes there, waits a little and comes back. */
  go: (part: number, seconds: number, o: { turn?: number; move?: Vec3; after?: number }) => moved("go", part, seconds, o),
  /** Goes there and stays until the next touch. */
  flip: (part: number, seconds: number, o: { turn?: number; move?: Vec3; after?: number }) => moved("flip", part, seconds, o),
  /** Lamps of a group go on or off. */
  lamps: (group: 0 | 1, after = 0): WorldAct => ({ do: "lamps", group, after }),
  /** Throws a burst (`Scene.burst`). */
  burst: (burst: number, after = 0): WorldAct => ({ do: "burst", burst, after }),
};

const PLAIN_COLOURS: Record<Surface, string> = {
  rock: "#6B7080",
  grass: "#6A9A5B",
  wall: "#D8D0C4",
  roof: "#A8584A",
  wood: "#7E5A42",
  water: "#4FA9D8",
  light: "#FFD27A",
  pine: "#2F6650",
  cloth: "#C8555B",
  bloom: "#F29BB8",
  metal: "#8E97A6",
  snow: "#EDF2FA",
};

export class Scene {
  /** What is in it, in a sentence or two that people read in the Lab. */
  about = "";
  /** More words it is found by: what else is in it, the season, the weather, other names for the same thing. */
  words = "";
  materials: Material[] = [];
  solids: Solid[] = [];
  loose: LooseDisc[] = [];
  lamps: Lamp[] = [];
  parts: WorldPart[] = [];
  /** For a part that waits out of sight: how far away it is when it is seen. Its light is worked out there. */
  shown: (Vec3 | null)[] = [];
  bursts: WorldBurst[] = [];
  spots: WorldSpot[] = [];
  /** The look it belongs in front of: any part of a backdrop's state (engine/state.ts). */
  sky: Record<string, unknown> | null = null;
  /** Where the Moon or the Sun stands: high on the left, a little in front, so walls that face the eye get light too. */
  key: Vec3 = [-0.47, 0.6, 0.65];
  /** The light it is made for, used together with its own sky. */
  light: Daylight = "night";
  /** The colour of its lamps. */
  lampColour = "#FFB75E";
  view = { yaw: 0.42, pitch: 0.33, distance: 17, target: [0, 0, 0] as Vec3 };
  /** Room to leave above it in the picture, for what a touch sends up there. */
  headroom = 0;
  air: WorldAir = { fall: [0.4, 3, 9], drift: [4, 0.05, 0.4, 2], rise: [1.25, 0.62, 2, 1.4], rain: 4.4, wave: 0.03 };

  readonly colours: Record<Surface, string>;

  /** `colours` may leave out what the scene doesn't use. */
  constructor(
    readonly id: string,
    readonly name: string,
    colours: Partial<Record<Surface, string>>
  ) {
    this.colours = { ...PLAIN_COLOURS, ...colours };
  }

  material(name: string, o: Omit<Material, "name">): number {
    return this.materials.push({ name, ...o }) - 1;
  }

  /** Adds a moving part and gives the number its shapes are added with. It turns around an upright line unless told otherwise. */
  part(p: Partial<WorldPart> & { shown?: Vec3 } = {}): number {
    this.shown.push(p.shown ?? null);
    const beats = p.beats ?? (p.swing || p.move ? 1 : 0);
    return this.parts.push({ pivot: p.pivot ?? [0, 0, 0], axis: unit(p.axis ?? [0, 1, 0]), turns: p.turns ?? 0, swing: p.swing ?? 0, move: p.move ?? [0, 0, 0], beats, start: p.start ?? 0, hand: p.hand ?? null }) - 1;
  }

  /** Adds a burst: discs that wait at one place, out of sight, until a touch throws them: upwards, or along `way`. */
  burst(b: WorldBurst & { at: Vec3; count: number; mat: number | number[]; r: number; spread?: number; wide?: number; up?: number; way?: Vec3; /** Thrown to all sides, as a firework is. */ ball?: boolean; light?: LooseDisc["light"] }): number {
    const n = this.bursts.push({ speed: b.speed, gravity: b.gravity, seconds: b.seconds }) - 1;
    const rnd = random(97 + n * 13);
    const mats = [b.mat].flat();
    const wide = b.wide ?? 0.05;
    const ahead = unit(b.way ?? [0, 1, 0]);
    const side = unit(Math.abs(ahead[1]) < 0.9 ? [ahead[2], 0, -ahead[0]] : [1, 0, 0]);
    const over: Vec3 = [ahead[1] * side[2] - ahead[2] * side[1], ahead[2] * side[0] - ahead[0] * side[2], ahead[0] * side[1] - ahead[1] * side[0]];
    for (let i = 0; i < b.count; i++) {
      const a = rnd() * Math.PI * 2;
      const out = Math.sqrt(rnd()) * (b.spread ?? 0.6);
      const round = rnd() * 2 - 1;
      const faces = b.ball
        ? ([Math.cos(a) * Math.sqrt(1 - round * round), round, Math.sin(a) * Math.sqrt(1 - round * round)] as Vec3)
        : unit([0, 1, 2].map((k) => ahead[k] * (b.up ?? 1) + side[k] * Math.cos(a) * out + over[k] * Math.sin(a) * out) as Vec3);
      this.disc({
        at: [b.at[0] + (rnd() - 0.5) * 2 * wide, b.at[1] + (rnd() - 0.5) * wide, b.at[2] + (rnd() - 0.5) * 2 * wide],
        faces,
        r: b.r * (0.7 + 0.6 * rnd()),
        mat: mats[i % mats.length],
        moves: DISC.burst + n,
        start: rnd(),
        tone: 0.8 + 0.4 * rnd(),
        light: b.light ?? [1, 0.9, 0.3, 0],
      });
    }
    return n;
  }

  /** Adds something to touch: what a touch does in a few words, where, how far it reaches, and its acts. */
  spot(name: string, at: Vec3, reach: number, ...acts: WorldAct[]): void {
    this.spots.push({ name, at, reach, acts });
  }

  /** Sets a thing down; with `part` the whole of it moves with that part. */
  put(t: Thing, at: Vec3 = [0, 0, 0], o: { yaw?: number; size?: number; part?: number } = {}): void {
    const there = move(t, at, o.yaw ?? 0, o.size ?? 1);
    const part = o.part;
    for (const s of there.solids) this.add(s.shape, s.paint, part === undefined ? s.how : { ...s.how, part });
    for (const d of there.discs) this.disc(part === undefined ? d : { ...d, moves: DISC.part + part });
    for (const [p, l] of there.lamps) this.lamp(p, part === undefined ? l : { ...l, part });
  }

  add(shape: Shape, paint: Paint | Painter, o: How = {}): void {
    this.solids.push({ ...shape, paint, part: o.part, sway: o.sway, moves: o.moves, shadow: o.shadow ?? true });
  }

  disc(d: LooseDiscIn): void {
    this.loose.push({ moves: DISC.still, start: 0, tone: 1, ...d });
  }

  lamp(at: Vec3, o: LampIn): void {
    this.lamps.push({ at, reach: o.reach, power: o.power, group: o.group ?? 0, halo: o.halo ?? 0, part: o.part });
  }
}

/** Where the eye is for a turn away from the side the world is made to be seen from. */
function eyeAt(view: Scene["view"], turn: number): Vec3 {
  const yaw = view.yaw + turn;
  const flat = Math.cos(view.pitch) * view.distance;
  return [view.target[0] + Math.sin(yaw) * flat, view.target[1] + Math.sin(view.pitch) * view.distance, view.target[2] + Math.cos(yaw) * flat];
}

/** One way a part can stand: turned around its own line, and moved from where it was made. */
interface Stance {
  turn: number;
  move: Vec3;
}

/** The ways a part can stand, by itself over the loop and because of a touch, in steps of about half a radian. */
function stances(scene: Scene, part: number): Stance[] {
  const { swing, move, turns, hand } = scene.parts[part];
  const out: Stance[] = [{ turn: 0, move: [0, 0, 0] }];
  const reach = (turn: number, by: Vec3) => {
    if (!turn && by.every((v) => !v)) return;
    const steps = Math.min(12, Math.max(2, Math.ceil(Math.abs(turn) * 2)));
    for (let i = 1; i <= steps; i++) out.push({ turn: (turn * i) / steps, move: by.map((v) => (v * i) / steps) as Vec3 });
  };
  const both = (turn: number, by: Vec3) => [1, -1].forEach((k) => reach(turn * k, by.map((v) => v * k) as Vec3));
  both(swing, move);
  if (turns || hand) reach(Math.PI * 2, [0, 0, 0]);
  for (const act of scene.spots.flatMap((s) => s.acts)) if ("part" in act && act.part === part) (act.do === "swing" ? both : reach)(act.turn, act.move);
  return out;
}

const nearest = (list: Shape[], x: number, y: number, z: number) => {
  let m = 1e9;
  for (const s of list) m = Math.min(m, s.dist(x, y, z));
  return m;
};
const within = <T extends Shape>(list: T[], x: number, y: number, z: number, far: number) =>
  list.filter((s) => length(x - s.centre[0], y - s.centre[1], z - s.centre[2]) - s.reach < far);

interface Point {
  at: Vec3;
  faces: Vec3;
  solid: Solid;
}

/** One point on the skin for every grid cell the skin passes through. */
function coverSkin(solids: Solid[], cell: number, rnd: () => number): Point[] {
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
  // A flat floor that lies right between two layers of cells belongs to both. The first one, below, keeps it.
  const taken = new Set<number>();
  const cellAt = (x0: number, y0: number, z0: number, axis: number, on: number) => {
    const [i, j, k] = [x0, y0, z0].map((v, n) => Math.round((v - low[n]) / cell) + (n === axis ? on : 0));
    return ((k * 8192 + j) * 8192 + i) * 3 + axis;
  };

  const settle = (near: Solid[], x0: number, y0: number, z0: number) => {
    const at = [x0, y0, z0].map((v) => v + cell * (0.3 + 0.4 * rnd())) as Vec3;
    let d = nearest(near, ...at);
    if (Math.abs(d) > cell * 1.1) return;
    let g: Vec3 = [0, 1, 0];
    // Slide the point onto the skin along the way the distance grows, measured at four corners around it.
    for (let i = 0; i < 3; i++) {
      const [x, y, z] = at;
      const a = nearest(near, x + e, y - e, z - e);
      const b = nearest(near, x - e, y - e, z + e);
      const c = nearest(near, x - e, y + e, z - e);
      const f = nearest(near, x + e, y + e, z + e);
      g = [(a - b - c + f) / (4 * e), (-a - b + c + f) / (4 * e), (-a + b - c + f) / (4 * e)];
      const steep = g[0] ** 2 + g[1] ** 2 + g[2] ** 2 || 1e-9;
      for (let k = 0; k < 3; k++) at[k] -= (g[k] * d) / steep;
      d = nearest(near, ...at);
      if (Math.abs(d) < cell * 0.02) break;
    }
    // Off the skin still, or now in a neighbour's cell, which has a point of its own.
    if (Math.abs(d) > cell * 0.25) return;
    const from = [x0, y0, z0];
    if (at.some((v, k) => v < from[k] - slack || v > from[k] + cell + slack)) return;
    if (at.some((v, k) => v < from[k] + slack && taken.has(cellAt(x0, y0, z0, k, 0)))) return;
    at.forEach((v, k) => v > from[k] + cell - slack && taken.add(cellAt(x0, y0, z0, k, 1)));
    let solid = near[0];
    let best = 1e9;
    for (const s of near) {
      const ds = s.dist(...at);
      if (ds < best) [best, solid] = [ds, s];
    }
    out.push({ at, faces: unit(g), solid });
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
  return out;
}

/** How much of a light gets from a point to it: 1 all, 0 none, soft at a shadow's edge. */
function lightThrough(solids: Solid[], cell: number, from: Vec3, to: Vec3, far: number): number {
  const [x, y, z] = from;
  const [dx, dy, dz] = to;
  const inTheWay = solids.filter((s) => {
    const o: Vec3 = [s.centre[0] - x, s.centre[1] - y, s.centre[2] - z];
    const t = clamp(o[0] * dx + o[1] * dy + o[2] * dz, 0, far);
    return length(o[0] - dx * t, o[1] - dy * t, o[2] - dz * t) < s.reach + 0.12;
  });
  if (!inTheWay.length) return 1;
  let through = 1;
  let t = cell * 2.2;
  for (let i = 0; i < 40 && t < far; i++) {
    const d = nearest(inTheWay, x + dx * t, y + dy * t, z + dz * t);
    if (d < cell * 0.15) return 0;
    through = Math.min(through, (9 * d) / t);
    t += clamp(d * 0.9, cell * 0.6, 0.6);
  }
  return clamp(through, 0, 1);
}

export interface SculptOptions {
  /** Size of a grid cell: smaller means more and finer discs. */
  cell: number;
  /** How far the world may be turned each way, in radians. Discs never seen from there are left out. */
  turn: number;
}

/** Room for the slow drift on top of the furthest turn (world.ts, DRIFT). */
const DRIFT = 0.12;

export function sculpt(scene: Scene, { cell, turn }: SculptOptions): { world: World; facts: Record<string, number> } {
  const rnd = random(11);
  const key = unit(scene.key);
  const casts = scene.solids.filter((s) => s.shadow);
  const stays = casts.filter((s) => s.part === undefined);
  // What moves has a skin of its own, so nothing is missing where it stood once it has gone. So have waves
  // and the shore they wash: each goes on a little way behind the other, and no gap opens between them.
  const waves = scene.solids.filter((s) => s.part === undefined && s.moves === DISC.wave);
  const land = scene.solids.filter((s) => s.part === undefined && s.moves !== DISC.wave);
  const outside = (list: Solid[], behind: number) => ({ at }: Point) => nearest(within(list, ...at, behind), ...at) > -behind;
  const points = [...coverSkin(land, cell, rnd).filter(outside(waves, 0.1)), ...(waves.length ? coverSkin(waves, cell, rnd).filter(outside(land, 0.03)) : [])];
  scene.parts.forEach((_, part) => points.push(...coverSkin(scene.solids.filter((s) => s.part === part), cell, rnd)));

  // Leave out what faces away from every place the eye can be. What moves is seen from more sides: for
  // each way a part can stand, its eyes and its Moon or Sun are put where they are from the part.
  const eyes = Array.from({ length: 9 }, (_, i) => eyeAt(scene.view, (i / 4 - 1) * (turn + DRIFT)));
  const seenFrom = scene.parts.map((p, part) => {
    const ways = stances(scene, part);
    return {
      eyes: ways.flatMap(({ turn: angle, move: [mx, my, mz] }) => {
        const back = turning(p.axis, -angle);
        const [px, py, pz] = p.pivot;
        return eyes.map(([x, y, z]) => back(x - px - mx, y - py - my, z - pz - mz).map((v, k) => v + p.pivot[k]) as Vec3);
      }),
      keys: ways.map(({ turn: angle }) => turning(p.axis, -angle)(...key)),
      casts: casts.filter((s) => s.part === part),
    };
  });
  const seen = points.filter(({ at, faces, solid }) => (solid.part === undefined ? eyes : seenFrom[solid.part].eyes).some((e) => (e[0] - at[0]) * faces[0] + (e[1] - at[1]) * faces[1] + (e[2] - at[2]) * faces[2] > 0));

  const lampLight = (from: Vec3, at: Vec3, faces: Vec3 | null, lamps = scene.lamps, shaded = true): [number, number] => {
    const out: [number, number] = [0, 0];
    const far = faces ? 2.2 : 2;
    for (const l of lamps) {
      const v: Vec3 = [l.at[0] - at[0], l.at[1] - at[1], l.at[2] - at[2]];
      const d = length(...v);
      if (d > l.reach * far) continue;
      const to = unit(v);
      // Light wraps a little around an edge, which looks softer than a hard cut.
      const falls = faces ? clamp((faces[0] * to[0] + faces[1] * to[1] + faces[2] * to[2] + 0.15) / 1.15, 0, 1) * 0.55 : 0.5;
      const strength = l.power * falls * Math.pow(clamp(1 - d / (l.reach * far), 0, 1), 1.6) * (1 / ((faces ? 0.35 : 0.4) + (d / l.reach) ** 2));
      if (strength < 0.01) continue;
      out[l.group] += strength * (shaded ? lightThrough(casts, cell, from, to, Math.max(0, d - 0.16)) : 1);
    }
    return out;
  };
  // What turns all the time passes the lamps around it again and again: it takes their light evenly.
  const passing = (part: number, at: Vec3, faces: Vec3): [number, number] => {
    const { pivot, axis } = scene.parts[part];
    const others = scene.lamps.filter((l) => l.part !== part);
    const sum: [number, number] = [0, 0];
    for (let i = 0; i < 8; i++) {
      const there = turning(axis, (i / 8) * Math.PI * 2);
      const to = there(at[0] - pivot[0], at[1] - pivot[1], at[2] - pivot[2]).map((v, k) => v + pivot[k]) as Vec3;
      lampLight(to, to, there(...faces), others, false).forEach((v, k) => (sum[k] += v / 8));
    }
    return sum;
  };

  const discs: Disc[] = [];
  for (const { at, faces, solid } of seen) {
    const [nx, ny, nz] = faces;
    const painted = typeof solid.paint === "function" ? solid.paint(...at, nx, ny, nz) : solid.paint;
    if (painted === null) continue;
    const away = solid.part === undefined ? null : scene.shown[solid.part];
    const lit = away ? ([at[0] + away[0], at[1] + away[1], at[2] + away[2]] as Vec3) : at;
    const [x, y, z] = lit;
    // Soft light: how much stands close to the skin here, further and further out.
    const openness = (list: Solid[]) => {
      const near = within(list, x, y, z, 1);
      let shut = 0;
      let weight = 1;
      for (let i = 1; i <= 5; i++) {
        const d = 0.033 * i * i + cell;
        shut += Math.max(0, d - nearest(near, x + nx * d, y + ny * d, z + nz * d)) * weight * 1.6;
        weight *= 0.62;
      }
      return clamp(1 - shut * 1.5, 0, 1);
    };
    const off: Vec3 = [x + nx * cell, y + ny * cell, z + nz * cell];
    const facesKey = nx * key[0] + ny * key[1] + nz * key[2] > 0;
    let soft = openness(casts);
    let sun = facesKey ? lightThrough(casts, cell, off, key, 7) : 0;
    // What turns away from the light at first may come round to it: it is lit as it will be there.
    if (solid.part !== undefined && !facesKey) {
      const { keys, casts: own } = seenFrom[solid.part];
      const faced = (k: Vec3) => nx * k[0] + ny * k[1] + nz * k[2];
      const best = keys.reduce((a, b) => (faced(b) > faced(a) ? b : a));
      if (faced(best) > 0) sun = lightThrough(own, cell, [at[0] + nx * cell, at[1] + ny * cell, at[2] + nz * cell], best, 7);
    }
    // Something that can leave throws a lighter shadow, because the shadow stays behind.
    if (solid.part === undefined && (soft < 0.5 || (facesKey && sun < 0.35))) {
      soft = Math.max(soft, 0.5 * openness(stays));
      if (facesKey) sun = Math.max(sun, 0.35 * lightThrough(stays, cell, off, key, 7));
    }
    const paint = typeof painted === "number" ? { mat: painted, tone: 1 } : { tone: 1, ...painted };
    const tone = paint.tone * (1 + (rnd() - 0.5) * (scene.materials[paint.mat].grain ?? 0.12));
    const rounds = solid.part !== undefined && scene.parts[solid.part].turns !== 0;
    const lamps = lampLight(off, lit, faces, rounds ? scene.lamps.filter((l) => l.part === solid.part) : scene.lamps);
    if (rounds) passing(solid.part!, lit, faces).forEach((v, k) => (lamps[k] += v));
    discs.push({
      at,
      faces,
      r: cell * 0.86,
      mat: paint.mat,
      soft: soft * tone,
      key: sun * tone,
      lamps: [lamps[0] * tone, lamps[1] * tone],
      moves: solid.part !== undefined ? DISC.part + solid.part : (solid.moves ?? (solid.sway ? DISC.sway : DISC.still)),
      start: solid.sway ? solid.sway(...at) : 0,
    });
  }
  for (const d of scene.loose) {
    const [x, y, z] = d.at;
    let [soft, moon, a, b] = d.light ?? [1, 1, 0, 0];
    if (!d.light) {
      const up: Vec3 = [x, y + cell, z];
      soft = clamp(0.35 + nearest(within(casts, x, y, z, 1), x, y + 0.12, z) / 0.12, 0.25, 1);
      moon = lightThrough(casts, cell, up, key, 7);
      [a, b] = lampLight(up, d.at, null);
    }
    discs.push({ at: d.at, faces: d.faces, r: d.r, mat: d.mat, soft: soft * d.tone, key: moon * d.tone, lamps: [a * d.tone, b * d.tone], moves: d.moves, start: d.start });
  }
  return { world: pack(scene, discs, key, turn), facts: { points: points.length, discs: discs.length, loose: scene.loose.length, shapes: scene.solids.length } };
}

/** The largest disc a world can hold. */
const LARGEST = 0.16;
/** Bits for a place along each side: about a sixth of a grid cell in a world of the usual size. */
const BITS = 10;

function pack(scene: Scene, discs: Disc[], key: Vec3, turn: number): World {
  if (discs.length > WORLD_LIMITS.discs) throw new Error(`${scene.id} has ${discs.length} discs; the limit is ${WORLD_LIMITS.discs}. Use a larger cell.`);
  const low = [0, 1, 2].map((k) => discs.reduce((m, d) => Math.min(m, d.at[k]), 1e9)) as Vec3;
  const size = [0, 1, 2].map((k) => Math.max(1e-6, discs.reduce((m, d) => Math.max(m, d.at[k]), -1e9) - low[k])) as Vec3;

  // Neighbours in the scene sit together in the file: it packs smaller and draws faster.
  const place = (d: Disc) => {
    const q = d.at.map((v, k) => Math.min(255, Math.floor(((v - low[k]) / size[k]) * 256)));
    let m = 0;
    for (let i = 7; i >= 0; i--) m = m * 8 + (((q[0] >> i) & 1) << 2) + (((q[1] >> i) & 1) << 1) + ((q[2] >> i) & 1);
    return m;
  };
  const inPlace = (list: Disc[]) => list.map((d) => [place(d), d] as const).sort((a, b) => a[0] - b[0]).map(([, d]) => d);
  const still = inPlace(discs.filter((d) => d.moves === DISC.still));
  const moving = inPlace(discs.filter((d) => d.moves !== DISC.still));

  const bytes = new Uint8Array(discs.length * DISC_BYTES);
  const view = new DataView(bytes.buffer);
  const share = (v: number) => Math.round(clamp(v, 0, 1) * 255);
  // As fine as anyone can see at this size and no finer: `BITS` for a place, 6 bits for the way a disc
  // faces, 5 for its light. What is left out makes a file almost a third smaller.
  const light = (v: number) => Math.round((Math.round(clamp(v, 0, 1) * 31) / 31) * 255);
  [...still, ...moving].forEach((d, i) => {
    const o = i * DISC_BYTES;
    for (let k = 0; k < 3; k++) view.setUint16(o + k * 2, Math.round(((d.at[k] - low[k]) / size[k]) * 65535), true);
    bytes.set([...facing(d.faces), share(d.r / LARGEST), d.mat, light(d.soft), light(d.key), light(d.lamps[0]), light(d.lamps[1]), d.moves, share(d.start)], o + 6);
  });

  return {
    header: {
      v: 1,
      id: scene.id,
      name: scene.name,
      credit: "Made for Lens by CamptonsWorld",
      licence: "MIT",
      count: discs.length,
      still: still.length,
      low,
      size,
      bits: BITS,
      disc: LARGEST,
      materials: scene.materials.map((m) => ({ surface: m.surface, gain: m.gain, glow: m.glow ?? 0, group: m.group ?? -1, soft: !!m.soft })),
      lamps: scene.lamps.filter((l) => l.halo > 0).map((l) => ({ at: l.at, reach: l.reach, group: l.group, halo: l.halo })),
      parts: scene.parts,
      bursts: scene.bursts,
      spots: scene.spots,
      air: scene.air,
      key,
      view: { ...scene.view, turn },
      frame: frameOf(scene, discs),
      colours: scene.colours,
      lamp: scene.lampColour,
      sky: scene.sky,
      light: scene.light,
    },
    discs: bytes,
  };
}

/** A direction in two bytes: the sphere unfolded onto a square. */
function facing([x, y, z]: Vec3): [number, number] {
  const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let u = x / sum;
  let v = y / sum;
  if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u >= 0 ? 1 : -1), (1 - Math.abs(u)) * (v >= 0 ? 1 : -1)];
  return [Math.round((u * 0.5 + 0.5) * 63) * 4 + 1, Math.round((v * 0.5 + 0.5) * 63) * 4 + 1];
}

/** What the eye sees of the world from its own side, one unit away: left, bottom, right, top. */
function frameOf(scene: Scene, discs: Disc[]): WorldHeader["frame"] {
  const eye = eyeAt(scene.view, 0);
  const back = unit([eye[0] - scene.view.target[0], eye[1] - scene.view.target[1], eye[2] - scene.view.target[2]]);
  const right = unit([back[2], 0, -back[0]]);
  const up: Vec3 = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const f: WorldHeader["frame"] = [1e9, 1e9, -1e9, -1e9];
  for (const d of discs) {
    // Rain, smoke and fireflies come and go, so they don't decide how large a world looks.
    if (d.moves >= DISC.fall && d.moves < DISC.part && d.moves !== DISC.glint && d.moves !== DISC.wave && d.moves !== DISC.twinkle) continue;
    if (d.moves >= DISC.burst) continue;
    const v: Vec3 = [d.at[0] - eye[0], d.at[1] - eye[1], d.at[2] - eye[2]];
    const far = -dot(v, back);
    const x = dot(v, right) / far;
    const y = dot(v, up) / far;
    f[0] = Math.min(f[0], x);
    f[1] = Math.min(f[1], y);
    f[2] = Math.max(f[2], x);
    f[3] = Math.max(f[3], y);
  }
  f[3] += scene.headroom / scene.view.distance;
  return f;
}

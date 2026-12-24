/**
 * Touching a world (docs/plans/splat-worlds.md, "Touch").
 *
 * The pointer carries a little light into the world, bends the grass and stirs the water, and the
 * world leans a little towards it. Heads turn to it, also when it is on another screen. The things a
 * world lists as its spots answer a click: a bell swings, a lamp goes on, a train leaves and comes
 * back. This file works out where everything is at a moment; world.ts draws it.
 */
import type { Vec3 } from "./color";
import { crosses, DISC, DISC_BYTES, SURFACES, WORLD_LIMITS, type World, type WorldAct, type WorldHeader, type WorldPart, type WorldSpot } from "./world-file";
import { RINGS } from "./world-glsl";

/** Where a world is seen from: the eye, and the ray through any place on the picture. */
export interface Eye {
  at: Vec3;
  /** The ray through (x, y), -1 to 1 with y up, is `ahead + across * x + up * y`; one unit deep. */
  ahead: Vec3;
  across: Vec3;
  up: Vec3;
}

/** How far a world leans to the pointer, in radians: to the side, and up or down. */
const LEAN: [number, number] = [0.1, 0.05];
/** How quickly things settle: the share left after a second is e to the minus this. */
const EASE = { light: 11, felt: 7, lean: 4.5, lamps: 9, gaze: 5 };
/** What looks at the pointer sees it hang in front of itself, this share of half the picture's height away. */
const IN_FRONT = 0.6;
/** A head follows the pointer up to about this angle. What turns less far goes in proportion, as eyes do. */
const HEAD = 0.9;
/** After the pointer rests, the light and the lean take this long to settle, in seconds. */
const SETTLE_S = 1.2;
/** Rings run this long, in seconds. */
const RING_S = 2.2;
/** A spot answers again after this long, so clicking fast never makes a lamp flash. */
const AGAIN_S = 0.4;
/** What is due within this time wants every frame; until then a world's few pictures a second will do. */
const SOON_S = 0.1;
/** Where a part is while it isn't there: far below anything that can be seen. */
const AWAY: Vec3 = [0, -900, 0];

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number) => clamp01(t) ** 2 * (3 - 2 * clamp01(t));

/** Whole repeats of a movement in one loop, so a film's last frame meets its first. */
export const repeats = (in20: number, loop: number) => (in20 === 0 ? 0 : Math.sign(in20) * Math.max(1, Math.round((Math.abs(in20) * loop) / 20)));

/** A world as a coarse block of cells, to find what is under the pointer without asking the graphics card. */
export class WorldGrid {
  /** About this many cells, however long or tall the world is. */
  private static readonly CELLS = 56 ** 3;
  private readonly cells: Uint8Array;
  private readonly cell: number;
  private readonly sides: Vec3;

  constructor(private readonly world: World) {
    const { header, discs } = world;
    this.cell = Math.cbrt((header.size[0] * header.size[1] * header.size[2]) / WorldGrid.CELLS);
    this.sides = header.size.map((v) => Math.ceil(v / this.cell)) as Vec3;
    this.cells = new Uint8Array(this.sides[0] * this.sides[1] * this.sides[2]);
    const view = new DataView(discs.buffer, discs.byteOffset, discs.byteLength);
    for (let i = 0; i < header.count; i++) {
      const o = i * DISC_BYTES;
      if (discs[o + 14] > DISC.sway && discs[o + 14] !== DISC.glint && discs[o + 14] !== DISC.wave) continue;
      const at = this.cellAt(...([0, 1, 2].map((k) => Math.min(this.sides[k] - 1, Math.floor(((view.getUint16(o + k * 2, true) / 65535) * header.size[k]) / this.cell))) as Vec3));
      this.cells[at] = SURFACES.indexOf(header.materials[discs[o + 9]].surface) + 1;
    }
  }

  private cellAt(x: number, y: number, z: number): number {
    return (z * this.sides[1] + y) * this.sides[0] + x;
  }

  /** The first thing along a ray: where it is, how far, and what it is made of. */
  hit(from: Vec3, way: Vec3): { at: Vec3; far: number; surface: (typeof SURFACES)[number] } | null {
    const { low, size } = this.world.header;
    let near = 0;
    let far = 1e9;
    for (let k = 0; k < 3; k++) {
      const a = (low[k] - from[k]) / (way[k] || 1e-9);
      const b = (low[k] + size[k] - from[k]) / (way[k] || 1e-9);
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
    }
    for (let t = near; t <= far; t += this.cell * 0.5) {
      const p = add(from, way, t);
      const [x, y, z] = p.map((v, k) => Math.floor((v - low[k]) / this.cell));
      if (x < 0 || y < 0 || z < 0 || x >= this.sides[0] || y >= this.sides[1] || z >= this.sides[2]) continue;
      const found = this.cells[this.cellAt(x, y, z)];
      if (found) return { at: p, far: t, surface: SURFACES[found - 1] };
    }
    return null;
  }
}

/** Everything about a world that a touch or the time changes, ready for the shaders. */
export interface Pose {
  /** One 4 × 4 matrix per moving part. */
  parts: Float32Array;
  /** Per burst: seconds since it began (below 0: not now), speed, gravity, seconds. */
  bursts: Float32Array;
  /** Per ring on the water: where, and seconds since it began (below 0: none). */
  rings: Float32Array;
  /** The light the pointer carries: where, and how strong. */
  glow: [number, number, number, number];
  /** The spot under the pointer: where, and how far it reaches. */
  hover: [number, number, number, number];
  /** The pointer on the picture (-1 to 1, y up), and how much it is felt. */
  pointer: [number, number, number];
  lean: [number, number];
  /** How bright each group of lamps is. */
  lamps: [number, number];
}

interface Running {
  act: Extract<WorldAct, { part: number }>;
  from: number;
}

/** The angle and the travel of an act, `t` seconds in; null once it is over. */
export function actAt(act: Running["act"], t: number): { turn: number; move: number } | null {
  if (t < 0) return { turn: 0, move: 0 };
  const u = t / act.seconds;
  if (u >= 1) return null;
  switch (act.do) {
    case "swing": {
      const w = Math.sin(t * Math.PI * 2 * 1.15) * (1 - u) ** 2;
      return { turn: w, move: w };
    }
    case "hop":
      return { turn: Math.sin(Math.PI * u), move: 4 * u * (1 - u) };
    case "spin":
      return { turn: smooth(u), move: Math.sin(Math.PI * u) };
    case "pass":
      return { turn: smooth(u), move: 2 * u - 1 };
    default: {
      // Away in the first part, back in the last.
      const out = u < 0.38 ? smooth(u / 0.38) : u > 0.62 ? 1 - smooth((u - 0.62) / 0.38) : 1;
      return { turn: out, move: out };
    }
  }
}

/** How far lamps are out, `t` seconds after they went: out at once, on again a little slower. */
const outAt = (t: number, seconds: number): number => Math.min(smooth(t / 0.3), smooth((seconds - t) / 0.6));

/** A turn around a line through a point: which way the line runs, and how far (radians). */
interface Turn {
  axis: Vec3;
  angle: number;
}

/** Where a turn takes the three axes. */
function turned({ axis: [x, y, z], angle }: Turn): [Vec3, Vec3, Vec3] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  return [[t * x * x + c, t * x * y + s * z, t * x * z - s * y], [t * x * y - s * z, t * y * y + c, t * y * z + s * x], [t * x * z + s * y, t * y * z - s * x, t * z * z + c]];
}

/** A turn around `pivot` and, with `look`, a second one after it, then a move, as a column-major matrix. */
function turnAndMove(out: Float32Array, o: number, pivot: Vec3, turn: Turn, move: Vec3, look: Turn | null): void {
  let axes = turned(turn);
  if (look) {
    const [x, y, z] = turned(look);
    axes = axes.map((a) => add(add(add([0, 0, 0], x, a[0]), y, a[1]), z, a[2])) as typeof axes;
  }
  axes.forEach((a, k) => out.set(a, o + k * 4));
  out.set(add(pivot, move).map((v, k) => v - axes.reduce((sum, a, j) => sum + a[k] * pivot[j], 0)), o + 12);
  out[o + 15] = 1;
}

/** Where something is now that a part carries. */
export function carried(parts: Float32Array, part: number | undefined, at: Vec3): Vec3 {
  if (part === undefined) return at;
  const row = (r: number) => [0, 1, 2].reduce((sum, k) => sum + parts[part * 16 + k * 4 + r] * at[k], parts[part * 16 + 12 + r]);
  return [row(0), row(1), row(2)];
}

/** The place of a spot that is nearest to a ray. */
function placeOf({ at, to }: WorldSpot, from: Vec3, way: Vec3): Vec3 {
  if (!to) return at;
  const beside = (v: Vec3) => add(v, way, -dot(v, way));
  const long = beside(add(to, at, -1));
  return add(at, add(to, at, -1), clamp01(dot(beside(add(from, at, -1)), long) / (dot(long, long) || 1)));
}

export class WorldTouch {
  private grid: WorldGrid | null = null;
  private at: [number, number] | null = null;
  private last: [number, number] = [0, 0];
  /** The pointer while it is on another screen, on the scale of this picture. */
  private beyond: [number, number] | null = null;
  /** The place on the picture that heads turn to, and how much they do. */
  private gaze: [number, number, number] = [0, 0, 0];
  /** What the last pose was seen from. */
  private eye: Eye | null = null;
  private moved = false;
  private movedAt = -9;
  private felt = 0;
  private light: Vec3 | null = null;
  private lean: [number, number] = [0, 0];
  private spot: WorldSpot | null = null;
  private spotAt: Vec3 = [0, 0, 0];
  private running: Running[] = [];
  /** Acts that stay the way a touch left them, and since when they go there. */
  private readonly flipped = new Map<Running["act"], { to: number; was: number; from: number }>();
  /** Lamps a person switched: how bright they should be, or null when the hour decides. */
  private readonly switched: [number | null, number | null] = [null, null];
  private readonly lampsNow: [number, number] = [0, 0];
  /** Groups of lamps that are out for a while, and since when. */
  private dark: { group: 0 | 1; seconds: number; from: number }[] = [];
  private readonly began = new Float64Array(WORLD_LIMITS.bursts).fill(-1);
  private rings: { at: Vec3; from: number }[] = [];
  private due: { act: WorldAct; at: number }[] = [];
  private readonly playedAt = new Map<WorldSpot, number>();
  private clock = 0;
  private readonly header: WorldHeader;
  /** This world's place in a row that runs across several screens, counted from the left, and how far
   *  it is from one screen to the next in the world's own units. */
  row: { at: number; of: number; pitch: number } | null = null;

  constructor(private readonly world: World) {
    this.header = world.header;
  }

  /** The pointer's place on the picture (0 to 1, y down), or null when it isn't there. While it is on
   *  another screen, `beyond` says where, on the same scale: below 0 is further left. */
  point(at: [number, number] | null, beyond: [number, number] | null = null): void {
    if (at?.[0] !== this.at?.[0] || at?.[1] !== this.at?.[1]) this.moved = true;
    const fromMiddle = ([x, y]: [number, number]): [number, number] => [x * 2 - 1, 1 - y * 2];
    this.at = at;
    this.beyond = beyond && fromMiddle(beyond);
    if (at) this.last = fromMiddle(at);
  }

  /** True when the last pose was made for this pointer. */
  sees(at: [number, number]): boolean {
    return this.at?.[0] === at[0] && this.at?.[1] === at[1];
  }

  /** The spot under the pointer, if any. */
  get over(): WorldSpot | null {
    return this.at ? this.spot : null;
  }

  /** Something is moving because of a touch, so the world wants more than its few pictures a second. */
  get busy(): boolean {
    if (this.moved || this.clock - this.movedAt < SETTLE_S) return true;
    const flipping = [...this.flipped].some(([act, f]) => this.clock - f.from < act.seconds);
    const lamps = this.switched.some((v, i) => v !== null && Math.abs(v - this.lampsNow[i]) > 0.01);
    return this.running.length > 0 || this.due.some((d) => d.at - this.clock < SOON_S) || this.rings.length > 0 || this.dark.length > 0 || flipping || lamps || this.began.some((t, i) => t >= 0 && this.clock - t < (this.header.bursts[i]?.seconds ?? 0));
  }

  private ray(eye: Eye): Vec3 {
    return add(add(eye.ahead, eye.across, this.last[0]), eye.up, this.last[1]);
  }

  /** What a click at the pointer reaches. */
  private find(eye: Eye): { spot: WorldSpot | null; at: Vec3; hit: ReturnType<WorldGrid["hit"]> } {
    this.grid ??= new WorldGrid(this.world);
    const long = this.ray(eye);
    const stretch = Math.hypot(...long);
    const way = unit(long);
    const hit = this.grid.hit(eye.at, way);
    // Small things are given a little room, about a twentieth of the picture's height.
    const room = Math.hypot(...eye.up) / stretch / 20;
    let spot: WorldSpot | null = null;
    let at: Vec3 = [0, 0, 0];
    let best = 1;
    for (const s of this.header.spots) {
      const place = placeOf(s, eye.at, way);
      const to = add(place, eye.at, -1);
      const along = dot(to, way);
      if (along <= 0 || (hit && hit.far < along - s.reach - 0.7)) continue;
      const off = Math.sqrt(Math.max(0, dot(to, to) - along * along)) / Math.max(s.reach, along * room);
      if (off < best) [best, spot, at] = [off, s, place];
    }
    return { spot, at, hit };
  }

  /** A click at the pointer. Gives the spot that answered; water answers with a ring instead. */
  press(now: number): WorldSpot | null {
    if (!this.at || !this.eye) return null;
    const { spot, hit } = this.find(this.eye);
    if (spot) this.play(spot, now);
    else if (hit?.surface === "water") this.ring(hit.at, now);
    return spot;
  }

  /** Starts what a spot does (a click on it, or its button in the Lab), at `from` when it began a moment ago. */
  play(spot: WorldSpot, now: number, from = now): void {
    if (now - (this.playedAt.get(spot) ?? -9) < AGAIN_S) return;
    this.playedAt.set(spot, now);
    this.clock = Math.max(this.clock, now);
    const wait = this.waitFor(spot);
    for (const act of spot.acts) this.due.push({ act, at: from + act.after + (act.late || crosses(act, this.header) ? wait : 0) });
  }

  /** How long what passes takes to get to this world from the end of the row it starts at. */
  private waitFor({ acts }: WorldSpot): number {
    const passes = acts.find((a) => crosses(a, this.header));
    if (!this.row || !passes) return 0;
    const across = passes.move[0];
    const { at, of, pitch } = this.row;
    return ((across > 0 ? at : of - 1 - at) * pitch * passes.seconds) / (2 * Math.abs(across));
  }

  private ring(at: Vec3, now: number): void {
    this.rings = [...this.rings.slice(-(RINGS - 1)), { at, from: now }];
  }

  private start(act: WorldAct, now: number, base: [number, number]): void {
    if (act.do === "lamps") {
      const lit = (this.switched[act.group] ?? base[act.group]) > 0.3;
      this.switched[act.group] = lit ? 0 : Math.max(0.9, base[act.group]);
    } else if (act.do === "dim") {
      this.dark = [...this.dark, { group: act.group, seconds: act.seconds, from: now }];
    } else if (act.do === "burst") {
      this.began[act.burst] = now;
    } else if (act.do === "flip") {
      const last = act.steps ?? 1;
      const to = ((this.flipped.get(act)?.to ?? 0) + 1) % (last + 1);
      // What comes round full circle goes on the same way, and not all the way back.
      const round = to === 0 && Math.abs(Math.abs(act.turn) * (last + 1) - Math.PI * 2) < 0.01 && act.move.every((v) => !v);
      this.flipped.set(act, { to, was: this.flipAt(act, now) - (round ? last + 1 : 0), from: now });
    } else if (act.do !== "pass" || !this.running.some((r) => r.act === act)) {
      this.running = [...this.running.filter((r) => r.act !== act), { act, from: now }];
    }
  }

  private flipAt(act: Running["act"], now: number): number {
    const f = this.flipped.get(act);
    return f ? f.was + (f.to - f.was) * smooth((now - f.from) / act.seconds) : 0;
  }

  /** The turn that makes something at `from` look at the pointer. */
  private look({ front, most }: NonNullable<WorldPart["watch"]>, from: Vec3, eye: Eye): Turn | null {
    const [x, y, much] = this.gaze;
    const deep = dot(add(from, eye.at, -1), unit(cross(eye.up, eye.across)));
    const way = add(add(eye.ahead, eye.across, x), eye.up, y);
    const to = add(add(eye.at, way, deep * (1 - IN_FRONT * Math.hypot(...eye.up))), from, -1);
    const axis = cross(front, to);
    const wide = Math.atan2(Math.hypot(...axis), dot(front, to));
    if (much < 0.004 || Math.hypot(...axis) < 1e-6) return null;
    return { axis: unit(axis), angle: much * Math.min(most, wide * Math.min(1, most / HEAD)) };
  }

  /**
   * Moves everything on to `now` (seconds of real time) and gives the pose for it. `phase` runs from
   * 0 to a full turn over the loop.
   */
  pose(o: { eye: Eye; now: number; phase: number; loop: number; lamps: [number, number]; date?: Date }): Pose {
    const { header } = this;
    const { now, eye } = o;
    this.eye = eye;
    const dt = Math.min(0.25, Math.max(0, now - this.clock));
    this.clock = Math.max(this.clock, now);
    if (this.moved) this.movedAt = now;
    this.moved = false;
    const eased = (rate: number) => 1 - Math.exp(-rate * dt);

    this.felt += ((this.at ? 1 : 0) - this.felt) * eased(EASE.felt);
    const wanted: [number, number] = this.at ? [this.last[0] * LEAN[0], this.last[1] * LEAN[1]] : [0, 0];
    for (const k of [0, 1] as const) this.lean[k] += (wanted[k] - this.lean[k]) * eased(EASE.lean);
    const seen = this.at ? this.last : this.beyond;
    if (seen) for (const k of [0, 1] as const) this.gaze[k] += (seen[k] - this.gaze[k]) * (this.gaze[2] < 0.02 ? 1 : eased(EASE.gaze));
    this.gaze[2] += ((seen ? 1 : 0) - this.gaze[2]) * eased(EASE.gaze);
    if (this.at) {
      const { spot, at, hit } = this.find(eye);
      [this.spot, this.spotAt] = [spot, at];
      const way = this.ray(eye);
      // Beside the world the light hangs level with its middle.
      const beside = add(eye.at, way, dot(add(header.view.target, eye.at, -1), way) / dot(way, way));
      const to = hit ? add(hit.at, unit(way), -0.35) : beside;
      this.light = this.light && this.felt > 0.05 ? add(this.light, add(to, this.light, -1), eased(EASE.light)) : to;
      const lastRing = this.rings[this.rings.length - 1];
      if (hit?.surface === "water" && (!lastRing || (now - lastRing.from > 0.4 && Math.hypot(...add(hit.at, lastRing.at, -1)) > 0.3))) this.ring(hit.at, now);
    }

    for (const i of [0, 1]) this.lampsNow[i] = this.switched[i] === null ? o.lamps[i] : this.lampsNow[i] + (this.switched[i]! - this.lampsNow[i]) * eased(EASE.lamps);
    for (const d of this.due.filter((d) => d.at <= now)) this.start(d.act, d.at, o.lamps);
    this.due = this.due.filter((d) => d.at > now);
    this.running = this.running.filter((r) => actAt(r.act, now - r.from));
    this.rings = this.rings.filter((r) => now - r.from < RING_S);
    this.dark = this.dark.filter((d) => now - d.from < d.seconds);
    const lit = (group: 0 | 1) => this.dark.reduce((on, d) => (d.group === group ? on * (1 - outAt(now - d.from, d.seconds)) : on), this.lampsNow[group]);

    const date = o.date ?? new Date();
    const parts = new Float32Array(WORLD_LIMITS.parts * 16);
    header.parts.forEach((p, i) => {
      const beat = p.beats ? Math.sin(o.phase * repeats(p.beats, o.loop) + p.start) : 0;
      let angle = p.swing * beat + repeats(p.turns, o.loop) * o.phase;
      if (p.hand) angle -= Math.PI * 2 * (p.hand === "hour" ? ((date.getHours() % 12) + date.getMinutes() / 60) / 12 : date.getMinutes() / 60);
      let move: Vec3 = [p.move[0] * beat, p.move[1] * beat, p.move[2] * beat];
      const touched = (act: Running["act"], turn: number, by: number) => {
        angle += act.turn * turn;
        move = add(move, act.move, by);
      };
      for (const r of this.running) {
        const a = r.act.part === i && actAt(r.act, now - r.from);
        if (a) touched(r.act, a.turn, a.move);
      }
      for (const act of this.flipped.keys()) if (act.part === i) touched(act, this.flipAt(act, now), this.flipAt(act, now));
      if (p.away && !this.running.some((r) => r.act.part === i)) move = AWAY;
      turnAndMove(parts, i * 16, p.pivot, { axis: p.axis, angle }, move, p.watch ? this.look(p.watch, add(p.pivot, move), eye) : null);
    });

    const bursts = new Float32Array(WORLD_LIMITS.bursts * 4).fill(-1);
    header.bursts.forEach((b, i) => {
      const age = this.began[i] < 0 ? -1 : now - this.began[i];
      bursts.set([age > b.seconds ? -1 : age, b.speed, b.gravity, b.seconds], i * 4);
    });
    const rings = new Float32Array(RINGS * 4).fill(-1);
    this.rings.forEach((r, i) => rings.set([...r.at, now - r.from], i * 4));
    const felt = this.felt > 0.004 ? this.felt : 0;
    const light = this.light ?? header.view.target;
    const over = this.over;
    return {
      parts,
      bursts,
      rings,
      glow: [light[0], light[1], light[2], felt * 0.9],
      hover: over ? [...this.spotAt, over.reach * 1.25] : [0, 0, 0, 0],
      pointer: [this.last[0], this.last[1], felt],
      lean: [this.lean[0], this.lean[1]],
      lamps: [lit(0), lit(1)],
    };
  }
}

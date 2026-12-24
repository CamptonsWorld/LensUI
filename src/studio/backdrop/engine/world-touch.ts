/**
 * Touching a world (docs/plans/splat-worlds.md, "Touch").
 *
 * The pointer carries a little light into the world, bends the grass and stirs the water, and the
 * world leans a little towards it. The things a world lists as its spots answer a click: a bell
 * swings, a lamp goes on, a train leaves and comes back. This file works out where everything is at
 * a moment; world.ts draws it. Nothing here runs unless a pointer is over the world.
 */
import type { Vec3 } from "./color";
import { DISC, DISC_BYTES, SURFACES, WORLD_LIMITS, type World, type WorldAct, type WorldHeader, type WorldSpot } from "./world-file";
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
const EASE = { light: 11, felt: 7, lean: 4.5, lamps: 9 };
/** After the pointer rests, the light and the lean take this long to settle, in seconds. */
const SETTLE_S = 1.2;
/** Rings run this long, in seconds. */
const RING_S = 2.2;
/** A spot answers again after this long, so clicking fast never makes a lamp flash. */
const AGAIN_S = 0.4;

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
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
  private static readonly SIDE = 56;
  private readonly cells = new Uint8Array(WorldGrid.SIDE ** 3);
  private readonly cell: number;

  constructor(private readonly world: World) {
    const { header, discs } = world;
    const side = WorldGrid.SIDE;
    this.cell = Math.max(...header.size) / side;
    const view = new DataView(discs.buffer, discs.byteOffset, discs.byteLength);
    for (let i = 0; i < header.count; i++) {
      const o = i * DISC_BYTES;
      if (discs[o + 14] > DISC.sway && discs[o + 14] !== DISC.glint && discs[o + 14] !== DISC.wave) continue;
      let at = 0;
      for (let k = 2; k >= 0; k--) at = at * side + Math.min(side - 1, Math.floor(((view.getUint16(o + k * 2, true) / 65535) * header.size[k]) / this.cell));
      this.cells[at] = SURFACES.indexOf(header.materials[discs[o + 9]].surface) + 1;
    }
  }

  /** The first thing along a ray: where it is, how far, and what it is made of. */
  hit(from: Vec3, way: Vec3): { at: Vec3; far: number; surface: (typeof SURFACES)[number] } | null {
    const { low, size } = this.world.header;
    const side = WorldGrid.SIDE;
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
      if (x < 0 || y < 0 || z < 0 || x >= side || y >= side || z >= side) continue;
      const found = this.cells[(z * side + y) * side + x];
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
    default: {
      // Away in the first part, back in the last.
      const out = u < 0.38 ? smooth(u / 0.38) : u > 0.62 ? 1 - smooth((u - 0.62) / 0.38) : 1;
      return { turn: out, move: out };
    }
  }
}

/** A turn by `angle` around the line through `pivot`, then a move, as a column-major matrix. */
export function turnAndMove(out: Float32Array, o: number, pivot: Vec3, axis: Vec3, angle: number, move: Vec3): void {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const [x, y, z] = axis;
  const t = 1 - c;
  const m = [t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0, t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0, t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0];
  out.set(m, o);
  for (let k = 0; k < 3; k++) out[o + 12 + k] = pivot[k] + move[k] - (m[k] * pivot[0] + m[4 + k] * pivot[1] + m[8 + k] * pivot[2]);
  out[o + 15] = 1;
}

export class WorldTouch {
  private grid: WorldGrid | null = null;
  private at: [number, number] | null = null;
  private last: [number, number] = [0, 0];
  /** What the last pose was seen from. */
  private eye: Eye | null = null;
  private moved = false;
  private movedAt = -9;
  private felt = 0;
  private light: Vec3 | null = null;
  private lean: [number, number] = [0, 0];
  private spot: WorldSpot | null = null;
  private running: Running[] = [];
  /** Acts that stay the way a touch left them, and since when they go there. */
  private readonly flipped = new Map<Running["act"], { to: 0 | 1; was: number; from: number }>();
  /** Lamps a person switched: how bright they should be, or null when the hour decides. */
  private readonly switched: [number | null, number | null] = [null, null];
  private readonly lampsNow: [number, number] = [0, 0];
  private readonly began = new Float64Array(WORLD_LIMITS.bursts).fill(-1);
  private rings: { at: Vec3; from: number }[] = [];
  private due: { act: WorldAct; at: number }[] = [];
  private readonly playedAt = new Map<WorldSpot, number>();
  private clock = 0;
  private readonly header: WorldHeader;

  constructor(private readonly world: World) {
    this.header = world.header;
  }

  /** The pointer's place on the picture (0 to 1, y down), or null when it isn't there. */
  point(at: [number, number] | null): void {
    if (at?.[0] !== this.at?.[0] || at?.[1] !== this.at?.[1]) this.moved = true;
    this.at = at;
    if (at) this.last = [at[0] * 2 - 1, 1 - at[1] * 2];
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
    return this.running.length > 0 || this.due.length > 0 || this.rings.length > 0 || flipping || lamps || this.began.some((t, i) => t >= 0 && this.clock - t < (this.header.bursts[i]?.seconds ?? 0));
  }

  private ray(eye: Eye): Vec3 {
    return add(add(eye.ahead, eye.across, this.last[0]), eye.up, this.last[1]);
  }

  /** What a click at the pointer reaches. */
  private find(eye: Eye): { spot: WorldSpot | null; hit: ReturnType<WorldGrid["hit"]> } {
    this.grid ??= new WorldGrid(this.world);
    const long = this.ray(eye);
    const stretch = Math.hypot(...long);
    const way = unit(long);
    const hit = this.grid.hit(eye.at, way);
    // Small things are given a little room, about a twentieth of the picture's height.
    const room = Math.hypot(...eye.up) / stretch / 20;
    let spot: WorldSpot | null = null;
    let best = 1;
    for (const s of this.header.spots) {
      const to = add(s.at, eye.at, -1);
      const along = dot(to, way);
      if (along <= 0 || (hit && hit.far < along - s.reach - 0.7)) continue;
      const off = Math.sqrt(Math.max(0, dot(to, to) - along * along)) / Math.max(s.reach, along * room);
      if (off < best) [best, spot] = [off, s];
    }
    return { spot, hit };
  }

  /** A click at the pointer. True when something answered. */
  press(now: number): boolean {
    if (!this.at || !this.eye) return false;
    const { spot, hit } = this.find(this.eye);
    if (spot) {
      this.play(spot, now);
      return true;
    }
    if (hit?.surface !== "water") return false;
    this.ring(hit.at, now);
    return true;
  }

  /** Starts what a spot does (a click on it, or its button in the Lab). */
  play(spot: WorldSpot, now: number): void {
    if (now - (this.playedAt.get(spot) ?? -9) < AGAIN_S) return;
    this.playedAt.set(spot, now);
    this.clock = Math.max(this.clock, now);
    for (const act of spot.acts) this.due.push({ act, at: now + act.after });
  }

  private ring(at: Vec3, now: number): void {
    this.rings = [...this.rings.slice(-(RINGS - 1)), { at, from: now }];
  }

  private start(act: WorldAct, now: number, base: [number, number]): void {
    if (act.do === "lamps") {
      const lit = (this.switched[act.group] ?? base[act.group]) > 0.3;
      this.switched[act.group] = lit ? 0 : Math.max(0.9, base[act.group]);
    } else if (act.do === "burst") {
      this.began[act.burst] = now;
    } else if (act.do === "flip") {
      const f = this.flipped.get(act);
      this.flipped.set(act, { to: f?.to === 1 ? 0 : 1, was: this.flipAt(act, now), from: now });
    } else {
      this.running = [...this.running.filter((r) => r.act !== act), { act, from: now }];
    }
  }

  private flipAt(act: Running["act"], now: number): number {
    const f = this.flipped.get(act);
    return f ? f.was + (f.to - f.was) * smooth((now - f.from) / act.seconds) : 0;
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
    if (this.at) {
      const { spot, hit } = this.find(eye);
      this.spot = spot;
      const way = this.ray(eye);
      // Beside the world the light hangs level with its middle.
      const beside = add(eye.at, way, dot(add(header.view.target, eye.at, -1), way) / dot(way, way));
      const to = hit ? add(hit.at, unit(way), -0.35) : beside;
      this.light = this.light && this.felt > 0.05 ? add(this.light, add(to, this.light, -1), eased(EASE.light)) : to;
      const lastRing = this.rings[this.rings.length - 1];
      if (hit?.surface === "water" && (!lastRing || (now - lastRing.from > 0.4 && Math.hypot(...add(hit.at, lastRing.at, -1)) > 0.3))) this.ring(hit.at, now);
    }

    for (const i of [0, 1]) this.lampsNow[i] = this.switched[i] === null ? o.lamps[i] : this.lampsNow[i] + (this.switched[i]! - this.lampsNow[i]) * eased(EASE.lamps);
    for (const d of this.due.filter((d) => d.at <= now)) this.start(d.act, now, o.lamps);
    this.due = this.due.filter((d) => d.at > now);
    this.running = this.running.filter((r) => actAt(r.act, now - r.from));
    this.rings = this.rings.filter((r) => now - r.from < RING_S);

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
      turnAndMove(parts, i * 16, p.pivot, p.axis, angle, move);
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
      hover: over ? [...over.at, over.reach * 1.25] : [0, 0, 0, 0],
      pointer: [this.last[0], this.last[1], felt],
      lean: [this.lean[0], this.lean[1]],
      lamps: [this.lampsNow[0], this.lampsNow[1]],
    };
  }
}

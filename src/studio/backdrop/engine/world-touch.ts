/**
 * Touching a world (docs/plans/splat-worlds.md, "Touch").
 *
 * The pointer carries a little light into the world, bends the grass and stirs the water, and the
 * world leans a little towards it. Heads turn to it, also when it is on another screen, some come to it
 * (world-follow.ts), and some things answer as soon as it is near: a key goes down, a flower opens. The
 * things a world lists as its spots answer a click: a bell swings, a lamp goes on, a train leaves and
 * comes back. With the pointer on one of them, what would move already does, a little. This file works
 * out where everything is at a moment; world.ts draws it.
 */
import type { Vec3 } from "./color";
import { TAU } from "./clock";
import { add, around, clamp, cross, dot, eased, smooth, unit } from "./vec";
import { crosses, DISC, DISC_BYTES, partOf, repeats, SURFACES, WORLD_LIMITS, type World, type WorldAct, type WorldHeader, type WorldPart, type WorldSpot } from "./world-file";
import { Followers, offSight, type Carrier, type Row } from "./world-follow";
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
const EASE = { light: 11, felt: 7, lean: 4.5, lamps: 9, gaze: 5, near: 14, gone: 5 };
/** What looks at the pointer sees it hang in front of itself, this share of half the picture's height away. */
const IN_FRONT = 0.6;
/** A head follows the pointer up to about this angle. What turns less far goes in proportion, as eyes do. */
const HEAD = 0.9;
/** Somebody on their feet sees the pointer less and less from this angle on, until it is right behind them. */
const BEHIND = 2;
/** After the pointer rests, the light and the lean take this long to settle, in seconds. */
const SETTLE_S = 1.2;
/** Rings run this long, in seconds. */
const RING_S = 2.2;
/** Those who came to the pointer go back once it has lain still for this long, in seconds. */
const PATIENCE_S = 15;
/** A spot answers again after this long, so clicking fast never makes a lamp flash. */
const AGAIN_S = 0.4;
/** What a click would move sets off a little when the pointer comes onto it: how far, as a share of the
 *  world's height, for how long, and how soon again, in seconds. A lamp grows this much darker or lighter. */
const STIR = { far: 0.022, lamps: 0.18, seconds: 0.9, again: 2 };
/** What goes further than this vanishes, so it can't set off a little. */
const VANISHES = 6;
/** What is due within this time wants every frame; until then a world's few pictures a second will do. */
const SOON_S = 0.1;
/** Where a part is while it isn't there: far below anything that can be seen. */
const AWAY: Vec3 = [0, -900, 0];

/** A world as a coarse block of cells, to find what is under the pointer without asking the graphics card. */
export class WorldGrid {
  /** About this many cells, however long or tall the world is. */
  private static readonly CELLS = 56 ** 3;
  /** How far each moving part reaches from its pivot. */
  readonly out = new Float32Array(WORLD_LIMITS.parts);
  private readonly cells: Uint8Array;
  private readonly cell: number;
  private readonly sides: Vec3;

  constructor(private readonly world: World) {
    const { header, discs } = world;
    this.cell = Math.cbrt((header.size[0] * header.size[1] * header.size[2]) / WorldGrid.CELLS);
    this.sides = header.size.map((v) => Math.ceil(v / this.cell)) as Vec3;
    this.cells = new Uint8Array(this.sides[0] * this.sides[1] * this.sides[2]);
    const view = new DataView(discs.buffer, discs.byteOffset, discs.byteLength);
    const place = (o: number, k: number) => (view.getUint16(o + k * 2, true) / 65535) * header.size[k];
    for (let i = 0; i < header.count; i++) {
      const o = i * DISC_BYTES;
      const part = partOf(discs[o + 14]);
      if (part !== null && part < header.parts.length) {
        const [x, y, z] = header.parts[part].pivot;
        const [low, bottom, back] = header.low;
        this.out[part] = Math.max(this.out[part], Math.hypot(place(o, 0) + low - x, place(o, 1) + bottom - y, place(o, 2) + back - z));
      }
      if (discs[o + 14] > DISC.sway && discs[o + 14] !== DISC.glint && discs[o + 14] !== DISC.wave) continue;
      const at = this.cellAt(...([0, 1, 2].map((k) => Math.min(this.sides[k] - 1, Math.floor(place(o, k) / this.cell))) as Vec3));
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
  /** One matrix per burst: where it is thrown from, and which way, by somebody who went away with it. */
  thrown: Float32Array;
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
  act: Extract<WorldAct, { turn: number }>;
  from: number;
}

/** An act that is moving something: the share of its turn and of its travel that is done. */
interface Doing {
  act: Running["act"];
  turn: number;
  by: number;
}

/** The angle and the travel of an act, `t` seconds in; null once it is over. */
export function actAt(act: Running["act"], t: number): { turn: number; move: number } | null {
  if (t < 0) return { turn: 0, move: 0 };
  const { seconds, holds = 0 } = act;
  const u = t / seconds;
  if (t >= seconds + holds) return null;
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
      const back = (t - holds) / seconds;
      const out = u < 0.38 ? smooth(u / 0.38) : back > 0.62 ? 1 - smooth((back - 0.62) / 0.38) : 1;
      return { turn: out, move: out };
    }
  }
}

/** A little way out, a short wait and back again: the share of it, `t` seconds in. */
const peek = (t: number): number => actAt({ do: "go", turn: 0, move: STILL, seconds: STIR.seconds, after: 0, part: 0 }, t)?.move ?? 0;

/** The stop after `at` of an act that stays, and whether it goes there round full circle. */
function nextStop({ turn, move, steps = 1 }: Running["act"], at: number): { to: number; round: boolean } {
  const to = (at + 1) % (steps + 1);
  return { to, round: to === 0 && Math.abs(Math.abs(turn) * (steps + 1) - TAU) < 0.01 && move.every((v) => !v) };
}

/** How far lamps are out, `t` seconds after they went: out at once, on again a little slower. */
const outAt = (t: number, seconds: number): number => Math.min(smooth(t / 0.3), smooth((seconds - t) / 0.6));

/** A turn around a line through a point: which way the line runs, and how far (radians). */
interface Turn {
  axis: Vec3;
  angle: number;
}

const NO_TURN: Turn = { axis: [0, 1, 0], angle: 0 };
const STILL: Vec3 = [0, 0, 0];

/** Where a turn takes the three axes. */
function turned({ axis: [x, y, z], angle }: Turn): [Vec3, Vec3, Vec3] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  return [[t * x * x + c, t * x * y + s * z, t * x * z - s * y], [t * x * y - s * z, t * y * y + c, t * y * z + s * x], [t * x * z + s * y, t * y * z - s * x, t * z * z + c]];
}

/** A turn around `pivot` and, with `look`, a second one after it, then a move, and all of that with whoever
 *  carries it, as a column-major matrix. The shaders read in its fourth number whether somebody carries it. */
function turnAndMove(out: Float32Array, o: number, pivot: Vec3, turn: Turn, move: Vec3, look: Turn | null, by?: Carrier): void {
  let axes = turned(turn);
  if (look) {
    const [x, y, z] = turned(look);
    axes = axes.map((a) => add(add(add([0, 0, 0], x, a[0]), y, a[1]), z, a[2])) as typeof axes;
  }
  const to = add(pivot, move).map((v, k) => v - axes.reduce((sum, a, j) => sum + a[k] * pivot[j], 0)) as Vec3;
  axes.forEach((a, k) => out.set(by ? by.turn(a) : a, o + k * 4));
  out[o + 3] = by ? 1 : 0;
  out.set(by ? by.place(to) : to, o + 12);
  out[o + 15] = 1;
}

/** Where something is now that a part carries. */
export function carried(parts: Float32Array, part: number | undefined, at: Vec3): Vec3 {
  if (part === undefined) return at;
  const row = (r: number) => [0, 1, 2].reduce((sum, k) => sum + parts[part * 16 + k * 4 + r] * at[k], parts[part * 16 + 12 + r]);
  return [row(0), row(1), row(2)];
}

/** Somebody with what a touch does to them as a whole: a hop, a turn, a roll. */
function touchedBy(by: Carrier, home: Vec3, { act, turn, by: far }: Doing): Carrier {
  const { through = home, along = [0, 1, 0] } = "who" in act ? act : {};
  const turned = (v: Vec3) => around(v, along, act.turn * turn);
  return {
    ...by,
    away: true,
    place: (p) => by.place(add(add(through, turned(add(p, through, -1))), act.move, far)),
    turn: (v) => by.turn(turned(v)),
    back: (v) => around(by.back(v), along, -act.turn * turn),
  };
}

/** The place of a spot that is nearest to a ray. */
function placeOf({ at, to }: WorldSpot, from: Vec3, way: Vec3, by?: Carrier): Vec3 {
  if (by) return by.place(at);
  if (!to) return at;
  const beside = (v: Vec3) => add(v, way, -dot(v, way));
  const long = beside(add(to, at, -1));
  return add(at, add(to, at, -1), clamp(dot(beside(add(from, at, -1)), long) / (dot(long, long) || 1), 0, 1));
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
  /** When the pointer last moved, here or on another screen. */
  private stirred = false;
  private stirredAt = -99;
  private readonly followers: Followers;
  /** Those who come to the pointer, as they were at the last pose. */
  private carriers: Carrier[] = [];
  private felt = 0;
  private light: Vec3 | null = null;
  private lean: [number, number] = [0, 0];
  private spot: WorldSpot | null = null;
  private spotAt: Vec3 = [0, 0, 0];
  private running: Running[] = [];
  /** Acts that stay the way a touch left them, and since when they go there. */
  private readonly flipped = new Map<Running["act"], { to: number; was: number; from: number }>();
  /** Rows of parts that take each other's place, by their first part: which one is there now. */
  private readonly rows = new Map<number, { parts: number[]; now: number }>();
  /** Lamps a person switched: how bright they should be, or null when the hour decides. */
  private readonly switched: [number | null, number | null] = [null, null];
  private readonly lampsNow: [number, number] = [0, 0];
  /** Groups of lamps that are out for a while, and since when. */
  private dark: { group: 0 | 1; seconds: number; from: number }[] = [];
  private readonly began = new Float64Array(WORLD_LIMITS.bursts).fill(-1);
  private readonly thrown = new Float32Array(WORLD_LIMITS.bursts * 16);
  private rings: { at: Vec3; from: number }[] = [];
  private due: { act: WorldAct; at: number }[] = [];
  /** For each part that answers what comes near it: how much it does now (0 to 1), until when it stays so,
   *  and how far it has turned that way. */
  private readonly nearness = new Float32Array(WORLD_LIMITS.parts);
  private readonly nearUntil = new Float64Array(WORLD_LIMITS.parts);
  private readonly wound = new Float32Array(WORLD_LIMITS.parts);
  private readonly answers = new Set<number>();
  /** One of them is on its way there or back because of the pointer. */
  private nearing = false;
  private readonly playedAt = new Map<WorldSpot, number>();
  /** Spots the pointer came onto: what sets off a little there, which way, how much of it, and since when. */
  private stirs: { spot: WorldSpot; acts: { act: Running["act"]; way: number }[]; much: number; from: number }[] = [];
  private clock = 0;
  private readonly header: WorldHeader;
  /** This world's place in a row that runs across several screens. */
  row: Row | null = null;
  /** Seconds since 1970 while things may happen by themselves, or null when they shouldn't, as in a film. */
  time: number | null = null;

  constructor(private readonly world: World) {
    this.header = world.header;
    this.followers = new Followers(world.header.followers ?? []);
    for (const act of this.header.spots.flatMap((s) => s.acts)) if (act.do === "show") this.rows.set(act.parts[0], { parts: act.parts, now: 0 });
  }

  /** The pointer's place on the picture (0 to 1, y down), or null when it isn't there. While it is on
   *  another screen, `beyond` says where, on the same scale: below 0 is further left. */
  point(at: [number, number] | null, beyond: [number, number] | null = null): void {
    const fromMiddle = ([x, y]: [number, number]): [number, number] => [x * 2 - 1, 1 - y * 2];
    const there = beyond && fromMiddle(beyond);
    if (at?.[0] !== this.at?.[0] || at?.[1] !== this.at?.[1]) this.moved = this.stirred = true;
    if (there?.[0] !== this.beyond?.[0] || there?.[1] !== this.beyond?.[1]) this.stirred = true;
    this.at = at;
    this.beyond = there;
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
    return this.followers.busy || this.nearing || this.running.length > 0 || this.due.some((d) => d.at - this.clock < SOON_S) || this.rings.length > 0 || this.dark.length > 0 || flipping || lamps || this.began.some((t, i) => t >= 0 && this.clock - t < (this.header.bursts[i]?.seconds ?? 0));
  }

  private ray(eye: Eye, [x, y] = this.last): Vec3 {
    return add(add(eye.ahead, eye.across, x), eye.up, y);
  }

  /** The pointer as the screen sees it that it is on, that many places along this world's row. */
  private along(eye: Eye, [x, y]: [number, number]): { eye: Vec3; way: Vec3 } | undefined {
    if (!this.row) return undefined;
    const places = Math.floor((x + 1) / 2);
    return { eye: add(eye.at, [places * this.row.pitch, 0, 0]), way: this.ray(eye, [x - places * 2, y]) };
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
      const place = placeOf(s, eye.at, way, s.with === undefined ? undefined : this.carriers[s.with]);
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
    } else if (act.do === "show") {
      const row = this.rows.get(act.parts[0])!;
      row.now = (row.now + 1) % row.parts.length;
    } else if (act.do === "send") {
      this.followers.send(act.who, act.to, act.seconds);
    } else if (act.do === "burst") {
      this.began[act.burst] = now;
      const { with: by, whole } = this.header.bursts[act.burst];
      const from = by && this.carriers[by.who];
      // Hearts and notes stay upright, whichever way the one looks who they come from.
      turnAndMove(this.thrown, act.burst * 16, STILL, NO_TURN, from && whole ? add(from.place(by.at), by.at, -1) : STILL, null, whole ? undefined : from);
    } else if (act.do === "flip") {
      // What comes round full circle goes on the same way, and not all the way back.
      const { to, round } = nextStop(act, this.flipped.get(act)?.to ?? 0);
      this.flipped.set(act, { to, was: this.flipAt(act, now) - (round ? (act.steps ?? 1) + 1 : 0), from: now });
    } else if (act.do !== "pass" || !this.running.some((r) => r.act === act)) {
      this.running = [...this.running.filter((r) => r.act !== act), { act, from: now }];
    }
  }

  /** The pointer has come onto a spot: what a click on it moves first sets off a little, all of it by the same share. */
  private stir(spot: WorldSpot, now: number): void {
    if (now - (this.playedAt.get(spot) ?? -9) < STIR.again || this.stirs.some((s) => s.spot === spot)) return;
    const { parts, frame, view, followers = [] } = this.header;
    const moving = spot.acts.filter((a): a is Running["act"] => "turn" in a && a.do !== "pass" && Math.hypot(...a.move) < VANISHES && !("part" in a && parts[a.part].away));
    const soonest = Math.min(...moving.map((a) => a.after));
    const acts = moving.filter((a) => a.after < soonest + 0.3);
    const out = (act: Running["act"]) => ("part" in act ? this.grid!.out[act.part] : 0.5 + (act.through ? Math.hypot(...add(act.through, followers[act.who].home, -1)) : 0));
    const far = (act: Running["act"]) => Math.hypot(...act.move) + Math.abs(act.turn) * out(act);
    const same = (a: Running["act"], b: Running["act"]) => ("part" in a ? "part" in b && a.part === b.part : "who" in b && a.who === b.who);
    const most = Math.max(0.01, ...acts.map((act) => acts.reduce((sum, a) => (same(act, a) ? sum + far(a) : sum), 0)));
    const height = view.distance * Math.max(frame[3] - frame[1], (frame[2] - frame[0]) / 1.35);
    const way = (act: Running["act"]) => {
      const at = this.flipped.get(act)?.to ?? 0;
      const next = nextStop(act, at);
      return act.do !== "flip" || next.round || next.to > at ? 1 : -1;
    };
    this.stirs.push({ spot, acts: acts.map((act) => ({ act, way: way(act) })), much: Math.min(0.5, (STIR.far * height) / most), from: now });
  }

  private flipAt(act: Running["act"], now: number): number {
    const f = this.flipped.get(act);
    return f ? f.was + (f.to - f.was) * smooth((now - f.from) / act.seconds) : 0;
  }

  /** Everything that a touch is moving now. */
  private doing(now: number): Doing[] {
    const running = this.running.flatMap(({ act, from }) => {
      const a = actAt(act, now - from);
      return a ? [{ act, turn: a.turn, by: a.move }] : [];
    });
    const stirring = this.stirs.flatMap(({ acts, much, from }) =>
      acts.flatMap(({ act, way }) => {
        // What swings or hops does that; the rest goes a little way out, waits and comes back.
        const a = act.do === "swing" || act.do === "hop" ? actAt({ ...act, seconds: STIR.seconds, holds: 0 }, now - from) : { turn: peek(now - from), move: peek(now - from) };
        return a ? [{ act, turn: a.turn * way * much, by: a.move * way * much }] : [];
      }),
    );
    return [...running, ...stirring, ...[...this.flipped.keys()].map((act) => ({ act, turn: this.flipAt(act, now), by: this.flipAt(act, now) }))];
  }

  /** The turn that makes something at `pivot` look at the pointer, wherever it was carried. */
  private look({ front, most, upright }: NonNullable<WorldPart["watch"]>, pivot: Vec3, eye: Eye, by?: Carrier): Turn | null {
    const [x, y, much] = this.gaze;
    const from = by ? by.place(pivot) : pivot;
    const deep = dot(add(from, eye.at, -1), unit(cross(eye.up, eye.across)));
    const there = add(add(eye.at, this.ray(eye, [x, y]), deep * (1 - IN_FRONT * Math.hypot(...eye.up))), from, -1);
    const to = by ? by.back(there) : there;
    if (upright) to[1] = 0;
    const axis = cross(front, to);
    const wide = Math.atan2(Math.hypot(...axis), dot(front, to));
    if (much < 0.004 || Math.hypot(...axis) < 1e-6) return null;
    // Who stands with their back to the pointer doesn't see it. What can go all the way round, as a compass needle, does.
    const sees = upright && most < Math.PI ? clamp((Math.PI - wide) / (Math.PI - BEHIND), 0, 1) : 1;
    return { axis: unit(axis), angle: much * sees * Math.min(most, wide * Math.min(1, most / HEAD)) };
  }

  /** How much a part answers what is near it now, `since` seconds after the last time. */
  private near(i: number, { near, pivot, with: by }: WorldPart, eye: Eye, now: number, since: number): number {
    if (!near) return 0;
    const at = by ? this.carriers[by.who].place(near.at ?? pivot) : near.at ?? pivot;
    const ways = (near.of ?? []).map((who) => add(this.carriers[who].place(this.header.followers![who].home), eye.at, -1));
    const off = Math.min(...(this.at ? [this.ray(eye), ...ways] : ways).map((way) => offSight({ eye: eye.at, way }, at)));
    const much = smooth(2 * (1 - off / near.reach));
    if (much > 0.5) {
      this.nearUntil[i] = now + (near.stays ?? 0);
      if (near.throws && !this.answers.has(i) && since < Infinity) {
        // The one that has been quiet for the longest time.
        const { bursts, by: far } = near.throws;
        const burst = bursts.reduce((a, b) => (this.began[b] < this.began[a] ? b : a));
        this.began[burst] = now;
        turnAndMove(this.thrown, burst * 16, STILL, NO_TURN, far, null);
      }
      this.answers.add(i);
    } else if (much < 0.2) this.answers.delete(i);
    const to = now < this.nearUntil[i] ? 1 : much;
    const was = this.nearness[i];
    this.nearness[i] += (to - was) * eased(to > was ? EASE.near : EASE.gone, since);
    // What somebody sets off in passing, on a round of their own, goes at the world's own pace, as they do.
    if (Math.abs(to - this.nearness[i]) > 0.01 && now - this.movedAt < SETTLE_S + (near.stays ?? 0)) this.nearing = true;
    return this.nearness[i];
  }

  /**
   * Moves everything on to `now` (seconds of real time) and gives the pose for it. `phase` runs from
   * 0 to a full turn over the loop.
   */
  pose(o: { eye: Eye; now: number; phase: number; loop: number; lamps: [number, number]; date?: Date }): Pose {
    const { header } = this;
    const { now, eye } = o;
    const since = Math.max(0, now - this.clock);
    const dt = Math.min(0.25, since);
    const first = !this.eye;
    this.eye = eye;
    this.clock = Math.max(this.clock, now);
    if (this.moved) this.movedAt = now;
    if (this.stirred) this.stirredAt = now;
    this.moved = this.stirred = false;

    this.felt += ((this.at ? 1 : 0) - this.felt) * eased(EASE.felt, dt);
    const wanted = this.at ? this.last.map((v, k) => clamp(v, -1, 1) * LEAN[k]) : [0, 0];
    for (const k of [0, 1] as const) this.lean[k] += (wanted[k] - this.lean[k]) * eased(EASE.lean, dt);
    const seen = this.at ? this.last : this.beyond;
    if (seen) for (const k of [0, 1] as const) this.gaze[k] += (seen[k] - this.gaze[k]) * (this.gaze[2] < 0.02 ? 1 : eased(EASE.gaze, dt));
    this.gaze[2] += ((seen ? 1 : 0) - this.gaze[2]) * eased(EASE.gaze, dt);
    const called = seen && !first && now - this.stirredAt < PATIENCE_S;
    // On the first picture those who go for strolls have been out for a while.
    this.followers.step({ dt: first ? Infinity : since, phase: o.phase, loop: o.loop, row: this.row, time: this.time, pointer: called ? { eye: eye.at, way: this.ray(eye, seen), along: this.along(eye, seen) } : null });
    if (this.at) {
      const { spot, at, hit } = this.find(eye);
      if (spot && spot !== this.spot && !first) this.stir(spot, now);
      [this.spot, this.spotAt] = [spot, at];
      const way = this.ray(eye);
      // Beside the world the light hangs level with its middle.
      const beside = add(eye.at, way, dot(add(header.view.target, eye.at, -1), way) / dot(way, way));
      const to = hit ? add(hit.at, unit(way), -0.35) : beside;
      this.light = this.light && this.felt > 0.05 ? add(this.light, add(to, this.light, -1), eased(EASE.light, dt)) : to;
      const lastRing = this.rings[this.rings.length - 1];
      if (hit?.surface === "water" && (!lastRing || (now - lastRing.from > 0.4 && Math.hypot(...add(hit.at, lastRing.at, -1)) > 0.3))) this.ring(hit.at, now);
    } else this.spot = null;

    for (const i of [0, 1]) this.lampsNow[i] = this.switched[i] === null ? o.lamps[i] : this.lampsNow[i] + (this.switched[i]! - this.lampsNow[i]) * eased(EASE.lamps, dt);
    for (const d of this.due.filter((d) => d.at <= now)) this.start(d.act, d.at, o.lamps);
    this.due = this.due.filter((d) => d.at > now);
    this.running = this.running.filter((r) => actAt(r.act, now - r.from));
    this.stirs = this.stirs.filter((s) => now - s.from < STIR.seconds);
    this.rings = this.rings.filter((r) => now - r.from < RING_S);
    this.dark = this.dark.filter((d) => now - d.from < d.seconds);
    const lit = (group: 0 | 1) => {
      const flicker = this.stirs.reduce((sum, s) => (s.spot.acts.some((a) => a.do === "lamps" && a.group === group) ? sum + STIR.lamps * peek(now - s.from) : sum), 0);
      const on = Math.max(0, this.lampsNow[group] + (this.lampsNow[group] > 0.3 ? -flicker : flicker));
      return this.dark.reduce((on, d) => (d.group === group ? on * (1 - outAt(now - d.from, d.seconds)) : on), on);
    };

    const doing = this.doing(now);
    this.carriers = (header.followers ?? []).map(({ home }, who) => doing.reduce((by, d) => ("who" in d.act && d.act.who === who ? touchedBy(by, home, d) : by), this.followers.carrier(who)));
    const date = o.date ?? new Date();
    const hidden = new Set([...this.rows.values()].flatMap(({ parts, now }) => parts.filter((_, i) => i !== now)));
    const parts = new Float32Array(WORLD_LIMITS.parts * 16);
    this.nearing = false;
    header.parts.forEach((p, i) => {
      const by = p.with && this.carriers[p.with.who];
      const near = this.near(i, p, eye, now, first ? Infinity : since);
      const awake = p.near?.wakes ? near : 1;
      if (p.near?.wakes) this.wound[i] = (this.wound[i] + (p.turns * TAU * near * dt) / 20) % TAU;
      const stride = by && p.with?.pace ? by.gone * by.fits(p.with.pace) + p.start : 0;
      // In a leap it leans back on its way up and forward on its way down, so it swings twice as often.
      const beat = awake * (by && p.with?.pace ? Math.sin(p.with.leaps ? stride * 2 : stride) * by.effort : p.beats ? Math.sin(o.phase * repeats(p.beats, o.loop) + p.start) : 0);
      const out = by && p.with?.leaps ? awake * Math.abs(Math.sin(stride)) * by.effort : beat;
      const turned = p.near?.wakes ? this.wound[i] : repeats(p.turns, o.loop) * o.phase;
      // What goes round by itself and also looks, as the beam of a lighthouse, stops going round meanwhile. So does
      // whoever looks from side to side, but a nod goes on.
      const looking = p.watch ? this.gaze[2] : 0;
      const still = p.with?.pace ? 0 : Math.abs(p.axis[1]) * looking;
      let angle = p.swing * beat * (1 - still) + (p.watch ? Math.atan2(Math.sin(turned), Math.cos(turned)) * (1 - looking) : turned) + (by && p.with?.rolls ? by.gone * by.fits(p.with.rolls) : 0);
      if (p.hand) angle -= Math.PI * 2 * (p.hand === "hour" ? ((date.getHours() % 12) + date.getMinutes() / 60) / 12 : date.getMinutes() / 60);
      let move: Vec3 = [p.move[0] * out, p.move[1] * out, p.move[2] * out];
      if (p.near) {
        angle += (p.near.turn ?? 0) * near;
        move = add(move, p.near.move ?? STILL, near);
      }
      const touched = doing.filter(({ act }) => "part" in act && act.part === i);
      for (const { act, turn, by: far } of touched) {
        angle += act.turn * turn;
        move = add(move, act.move, far);
      }
      const there = by && { goes: by.goes, stays: !by.goes, home: !by.away, away: by.away, called: this.followers.called };
      const gone = hidden.has(i) || (p.near?.when && near > 0.5 !== (p.near.when === "near")) || (there && p.with?.when && !there[p.with.when]);
      if (gone || (p.away && !touched.length)) move = AWAY;
      turnAndMove(parts, i * 16, p.pivot, { axis: p.axis, angle }, move, p.watch ? this.look(p.watch, add(p.pivot, move), eye, by) : null, gone ? undefined : by);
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
      thrown: this.thrown,
      rings,
      glow: [light[0], light[1], light[2], felt * 0.9],
      hover: over ? [...this.spotAt, over.reach * 1.25] : [0, 0, 0, 0],
      pointer: [this.last[0], this.last[1], felt],
      lean: [this.lean[0], this.lean[1]],
      lamps: [lit(0), lit(1)],
    };
  }
}

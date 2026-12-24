/**
 * Those in a world who come to the pointer (docs/plans/splat-worlds.md, "Touch"): a dog on its lawn, a
 * fish in its pond, a dragon in the sky, a lift in its shaft.
 *
 * Each has a box it stays in. While nobody points it is at home, or goes its round, which comes from the
 * loop alone, so a film's last frame still meets its first. When somebody points, it goes to the place in
 * its box that looks nearest to the pointer, and back once the pointer has gone or has lain still for a
 * while. A touch can send it somewhere else for a moment. Others go after it on the same way, as ducklings
 * do. The shy ones do the opposite: they run when the pointer comes near, or whoever they are afraid of,
 * and go home once it is quiet. This file says where they all are; world-touch.ts moves their parts there.
 */
import { TAU } from "./clock";
import type { Vec3 } from "./color";
import { add, around, clamp, cross, dot, eased, long, smooth, unit } from "./vec";
import { repeats, type WorldFollower } from "./world-file";

/** Where somebody is, the way it looks and which way is up for it. */
interface Stand {
  at: Vec3;
  way: Vec3;
  up: Vec3;
}

type Leader = Extract<WorldFollower, { speed: number }>;

/** The pointer, as the way from the eye through it. */
interface Pointer {
  eye: Vec3;
  way: Vec3;
}

/** Somebody who leads: it knows the way, and whoever goes after it uses the places it went through. */
interface Walker extends Stand {
  readonly is: Leader;
  /** How long its round is, once around; 0 without one. */
  readonly length: number;
  /** How far behind the last one goes after it. */
  readonly tail: number;
  /** The way its box is thinnest: it circles around a line that runs this way. */
  readonly flat: Vec3;
  /** At home or on its round, on its way to the pointer (or away from it), or on its way back. */
  state: "home" | "called" | "back";
  /** Where a touch sent it, and how much longer it stays there. */
  sent: { to: Vec3; left: number } | null;
  /** For how long nobody has scared it. */
  calm: number;
  goes: boolean;
  /** How fast it goes now, and how far it has gone. */
  pace: number;
  gone: number;
  /** Which way around the pointer it circles. */
  side: 1 | -1;
  /** How far beside its round it still is after it came back. */
  slip: Vec3;
  /** How many times round it was at the last look. */
  round: number;
  /** The places it went through, the last one at the end. */
  track: (Stand & { gone: number })[];
}

/** Somebody at a moment, for the parts, the lamps and the places to touch that go with it. */
export interface Carrier {
  /** Where something is now that stood at `p` when the world was made, and which way something looks. */
  place(p: Vec3): Vec3;
  turn(v: Vec3): Vec3;
  /** The other way around: a direction in the world as it was when the world was made. */
  back(v: Vec3): Vec3;
  goes: boolean;
  gone: number;
  /** How far its legs swing: 0 while it stands, 1 at a run. */
  effort: number;
  /** A swing that goes with the way: this many radians a unit, or a little more or less when it has a round, so that its steps come out even. */
  fits(pace: number): number;
}

const UP: Vec3 = [0, 1, 0];
/** Somebody who turns sets off once the pointer is this far away. So it doesn't fidget. */
const SETS_OFF = 0.22;
/** It is there when this little is left. */
const THERE = 0.02;
/** How quickly it turns, comes upright and slides back onto its round. */
const EASE = { turn: 9, upright: 4, slip: 3 };
/** A round that jumps this far from one picture to the next went on while nobody looked. */
const JUMP = 0.8;
/** Somebody shy sets off when something is near, runs until it is this many times as far away, keeps this
 *  share of that distance to the other shy ones, and goes home after so many quiet seconds. */
const SHY = { flees: 1.5, room: 0.42, calm: 2 };
/** A lift leaves its floor once the pointer is this share of the way to the next one. */
const LEAVES = 0.6;

/** A place on a closed line through some places, and the way it runs there. `u` goes from 0 to 1 once around. */
export function onRound(through: Vec3[], u: number): { at: Vec3; way: Vec3 } {
  const n = through.length;
  const s = (u - Math.floor(u)) * n;
  const i = Math.floor(s);
  const t = s - i;
  const [a, b, c, d] = [n - 1, 0, 1, 2].map((k) => through[(i + k) % n]);
  const at = [0, 0, 0] as Vec3;
  const way = [0, 0, 0] as Vec3;
  for (let k = 0; k < 3; k++) {
    const [one, two, three] = [c[k] - a[k], 2 * a[k] - 5 * b[k] + 4 * c[k] - d[k], 3 * b[k] - a[k] - 3 * c[k] + d[k]];
    at[k] = 0.5 * (2 * b[k] + t * (one + t * (two + t * three)));
    way[k] = 0.5 * (one + t * (2 * two + 3 * t * three));
  }
  return { at, way: unit(way) };
}

/** Which way is up for something that looks along `way` and stands as upright as it can. */
const upright = (way: Vec3): Vec3 => (Math.abs(way[1]) > 0.999 ? [0, 0, 1] : unit(add(UP, way, -way[1])));

/** The place in a box that looks nearest to the pointer: on the way from the eye through it, or as near as the box allows. */
function nearest({ from, to }: Leader, eye: Vec3, way: Vec3, start: Vec3): Vec3 {
  const p: Vec3 = [...start];
  // Along one side of the box after the other. A few times around comes close enough.
  for (let i = 0; i < 60; i++) {
    const k = i % 3;
    const off = add(p, eye, -1);
    const wide = 1 - way[k] ** 2;
    if (wide > 1e-6) p[k] = clamp(p[k] - (off[k] - way[k] * dot(off, way)) / wide, Math.min(from[k], to[k]), Math.max(from[k], to[k]));
  }
  return p;
}

/** How far a place is from the line of sight through the pointer. */
const offSight = ({ eye, way }: Pointer, p: Vec3): number => long(cross(add(p, eye, -1), unit(way)));

/** Which side of a box is its longest, or its shortest. */
function sideOf({ from, to }: Leader, which: "long" | "thin"): number {
  const sides = from.map((v, k) => Math.abs(v - to[k]));
  return sides.indexOf(which === "long" ? Math.max(...sides) : Math.min(...sides));
}

/** The stop to go to for a place in the box. */
function stopFor({ is, at }: Walker, p: Vec3): Vec3 {
  if (!is.stops) return p;
  const k = sideOf(is, "long");
  const step = (is.to[k] - is.from[k]) / (is.stops - 1);
  const [now, wanted] = [at, p].map((v) => (v[k] - is.from[k]) / step);
  const stop = Math.abs(wanted - Math.round(now)) < LEAVES ? Math.round(now) : Math.round(wanted);
  return p.map((v, i) => (i === k ? is.from[k] + stop * step : v)) as Vec3;
}

/** Where to run from a place: straight away from it, or along the edge of the box when it is in a corner. */
function awayFrom({ is, at, way, flat, goes }: Walker, scare: Vec3, near: number): Vec3 {
  const off = add(at, scare, -1);
  const ahead = long(off) > 0.01 ? unit(off) : way;
  let best = at;
  let most = -Infinity;
  for (let k = -5; k <= 6; k++) {
    const to = within(is, add(scare, around(ahead, flat, (k * TAU) / 12), near * SHY.flees));
    // It would rather not turn back, or run past what scares it.
    const good = long(add(to, scare, -1)) / near - 0.07 * Math.abs(k) + (goes ? 0.2 * dot(unit(add(to, at, -1)), way) : 0);
    if (good > most) [best, most] = [to, good];
  }
  return best;
}

/** Turns somebody towards a way, by at most `most` radians; around `line` when that way is right behind it. */
function face(who: Stand, way: Vec3, most: number, line: Vec3, dt: number): void {
  const axis = cross(who.way, way);
  const by = Math.min(Math.atan2(long(axis), dot(who.way, way)), most);
  if (by > 1e-6) {
    const over = long(axis) > 1e-4 ? unit(axis) : line;
    who.way = unit(around(who.way, over, by));
    who.up = around(who.up, over, by);
  }
  // It comes upright again, the slower the steeper it goes.
  const best = add(UP, who.way, -who.way[1]);
  const lean = Math.atan2(dot(cross(who.up, best), who.way), dot(who.up, best));
  who.up = around(who.up, who.way, lean * eased(EASE.upright, dt) * long(best));
}

/** The three lines somebody stands along: its side, up, and ahead. */
const axesOf = (way: Vec3, up: Vec3): [Vec3, Vec3, Vec3] => {
  const side = unit(cross(up, way));
  return [side, cross(way, side), way];
};

const STAYS = { place: (p: Vec3) => p, turn: (v: Vec3) => v, back: (v: Vec3) => v };

export class Followers {
  /** One for each that leads, at its place in the list. */
  private readonly walkers: (Walker | null)[];
  /** Somebody points, so what only shows then is there. */
  called = false;

  constructor(private readonly list: WorldFollower[]) {
    this.walkers = list.map((is, who) => {
      if ("after" in is) return null;
      const thin = sideOf(is, "thin");
      return {
        is,
        length: is.round ? lengthOf(is.round.through) : 0,
        tail: list.reduce((most, f) => ("after" in f && f.after.who === who ? Math.max(most, f.after.gap) : most), 0),
        flat: [0, 1, 2].map((k) => (k === thin ? 1 : 0)) as Vec3,
        at: is.home,
        way: is.front ?? [0, 0, 1],
        up: UP,
        state: "home",
        sent: null,
        calm: 0,
        goes: false,
        pace: 0,
        gone: 0,
        side: 1,
        slip: [0, 0, 0],
        round: -1,
        track: [],
      };
    });
  }

  /** One of them is on its way because of the pointer. */
  get busy(): boolean {
    return this.walkers.some((w) => w && ((w.state !== "home" && w.goes) || long(w.slip) > 0.01));
  }

  /** Sends one who leads to a place, where it stays for so many seconds, wherever somebody points. */
  send(who: number, to: Vec3, seconds: number): void {
    this.walkers[who]!.sent = { to, left: seconds };
  }

  /** Moves everybody on by `dt` seconds. `phase` runs from 0 to a full turn over the loop, and `pointer` is the way from the eye through it. */
  step({ dt, phase, loop, pointer }: { dt: number; phase: number; loop: number; pointer: Pointer | null }): void {
    this.called = !!pointer;
    this.walkers.forEach((w, who) => {
      if (!w) return;
      const base = this.homeOf(w, who, phase, loop);
      if (w.sent && (w.sent.left -= dt) < 0) w.sent = null;
      const runs = !w.sent && w.is.shy && this.shies(w, pointer, base.at, dt);
      const spot = w.sent ? w.sent.to : pointer && !w.is.shy ? nearest(w.is, pointer.eye, unit(pointer.way), w.at) : null;
      if (runs || spot) w.state = "called";
      else if (w.state === "called") w.state = "back";
      if (runs) this.walk(w, runs, null, dt);
      else if (spot && w.is.circles) this.swim(w, spot, w.is.circles, dt);
      else if (spot) this.walk(w, stopFor(w, within(w.is, w.sent ? spot : add(spot, w.is.beside ?? [0, 0, 0]))), w.sent ? null : spot, dt);
      else if (w.state === "back") {
        const far = long(add(base.at, w.at, -1));
        if (w.is.circles) this.swim(w, onRound(w.is.round!.through, w.round + Math.min(0.2, (far * 0.5) / w.length)).at, 0, dt);
        else this.walk(w, this.apart(w, base.at), null, dt);
        if (w.length ? far < 0.15 : !w.goes) [w.state, w.slip] = ["home", add(w.at, base.at, -1)];
      } else {
        w.slip = long(w.slip) < 0.002 ? [0, 0, 0] : add([0, 0, 0], w.slip, 1 - eased(EASE.slip, dt));
        w.at = add(base.at, w.slip);
        const off = Math.acos(clamp(dot(w.way, base.way), -1, 1));
        if (off < 0.02) [w.way, w.up] = [base.way, upright(base.way)];
        else face(w, base.way, off * eased(EASE.turn, dt), UP, dt);
      }
      if (!w.tail) return;
      const last = w.track[w.track.length - 1];
      if (!last || w.gone - last.gone > THERE) w.track.push({ at: w.at, way: w.way, up: w.up, gone: w.gone });
      while (w.track.length > 2 && w.track[1].gone < w.gone - w.tail - 0.1) w.track.shift();
    });
  }

  /** Where somebody shy goes to get away, or null when it is quiet enough to go home, or to stay there. */
  private shies(w: Walker, pointer: Pointer | null, home: Vec3, dt: number): Vec3 | null {
    const { near, of } = w.is.shy!;
    const scare = of !== undefined ? this.walkers[of]!.at : pointer && nearest(w.is, pointer.eye, unit(pointer.way), w.at);
    // A pointer beside the box is as far away as it looks.
    const miss = scare && of === undefined ? offSight(pointer!, scare) : 0;
    const far = (p: Vec3) => (scare ? long(add(p, scare, -1)) + miss : Infinity);
    const scared = far(w.at) < near * (w.state === "called" && w.goes ? SHY.flees * 0.95 : 1);
    w.calm = scared ? 0 : w.calm + dt;
    // A flock stays where the dog drove it until the dog goes home.
    const over = w.calm > SHY.calm && far(home) > near && (of === undefined || this.walkers[of]!.state !== "called");
    if (!scared && (w.state !== "called" || over)) return null;
    return this.apart(w, scared ? awayFrom(w, scare!, near) : w.at);
  }

  /** The place somebody shy makes for, moved a little so that it doesn't run into another one. */
  private apart(w: Walker, to: Vec3): Vec3 {
    if (!w.is.shy) return to;
    const least = w.is.shy.near * SHY.room;
    for (const other of this.walkers) {
      if (!other?.is.shy || other === w) continue;
      const off = add(w.at, other.at, -1);
      const room = least - long(off);
      if (room > 0) to = add(to, long(off) > 1e-3 ? unit(off) : w.way, room * 2);
    }
    return within(w.is, to);
  }

  /** Where somebody would be if nobody had pointed. */
  private homeOf(w: Walker, who: number, phase: number, loop: number): { at: Vec3; way: Vec3 } {
    const { round, home, front } = w.is;
    if (!round) {
      if (w.round < 0) {
        // Those who go after it stand where they were made, each on the way it will take.
        const after = this.list.filter((f) => "after" in f && f.after.who === who) as Exclude<WorldFollower, Leader>[];
        w.track = after.sort((a, b) => b.after.gap - a.after.gap).map((f) => ({ at: f.home, way: f.front ?? w.way, up: UP, gone: -f.after.gap }));
        w.round = 0;
      }
      return { at: home, way: front ?? w.way };
    }
    const laps = repeats(round.laps, loop);
    const now = (phase / TAU) * laps;
    const by = w.round < 0 ? 1e9 : (((now - w.round) % laps) + laps) % laps * w.length;
    w.round = now;
    if (w.state === "home") {
      w.goes = true;
      w.pace = (w.length * laps) / loop;
      if (by < JUMP) w.gone += by;
      else {
        w.gone = now * w.length;
        w.track = [];
        for (let s = -w.tail - 0.1; s < 0; s += 0.05) {
          const { at, way } = onRound(round.through, now + s / w.length);
          w.track.push({ at, way, up: upright(way), gone: w.gone + s });
        }
        ({ at: w.at, way: w.way } = onRound(round.through, now));
        w.up = upright(w.way);
      }
    }
    return onRound(round.through, now);
  }

  /** On legs or on wheels: it turns where it stands, runs, and stops when it is there. */
  private walk(w: Walker, target: Vec3, look: Vec3 | null, dt: number): void {
    const { front, speed } = w.is;
    const to = add(target, w.at, -1);
    const far = long(to);
    if (far > (front && look ? SETS_OFF : THERE)) w.goes = true;
    if (w.goes) {
      const way = unit(to);
      const sharp = Math.max(5, speed);
      if (front) face(w, way, Math.acos(clamp(dot(w.way, way), -1, 1)) * eased(EASE.turn, dt), UP, dt);
      const wanted = Math.min(speed, far * sharp) * (front ? Math.max(0, dot(w.way, way)) : 1);
      w.pace += (wanted - w.pace) * eased(sharp * 2, dt);
      const step = Math.min(far, w.pace * dt);
      w.at = add(w.at, way, step);
      w.gone += step;
      if (far - step < THERE) [w.goes, w.pace] = [false, 0];
    } else if (front && look) {
      const at = add(look, w.at, -1);
      const way: Vec3 = [at[0], 0, at[2]];
      if (long(way) > 0.1) face(w, unit(way), Math.acos(clamp(dot(w.way, unit(way)), -1, 1)) * eased(EASE.turn, dt), UP, dt);
    }
  }

  /** With fins or wings: it never stands still, and turns in curves. With `ring` it goes around the place, that far away. */
  private swim(w: Walker, target: Vec3, ring: number, dt: number): void {
    const to = add(target, w.at, -1);
    const far = long(to);
    let way = unit(to);
    if (ring) {
      const beside = cross(w.flat, way);
      if (far > ring * 2) w.side = dot(beside, w.way) < 0 ? -1 : 1;
      const nearer = Math.atan((far / ring - 1) * 2);
      way = unit(add(add([0, 0, 0], beside, w.side * Math.cos(nearer)), way, Math.sin(nearer)));
    }
    const { speed, circles = 1 } = w.is;
    // On its way back it slows down near its round, and can turn sharply there.
    const wanted = ring ? speed : Math.min(speed, 0.3 + far * 2);
    w.goes = true;
    w.pace += (wanted - w.pace) * eased(3, dt);
    face(w, way, Math.max(ring ? 0 : 3 * smooth(1.5 - far), (w.pace / circles) * 1.8) * dt, w.flat, dt);
    w.at = add(w.at, w.way, w.pace * dt);
    w.gone += w.pace * dt;
  }

  /** Where somebody is who leads or goes after another one. */
  private standOf(who: number): Stand {
    const f = this.list[who];
    if (!("after" in f)) return this.walkers[who]!;
    const w = this.walkers[f.after.who]!;
    const gone = w.gone - f.after.gap;
    const next = w.track.findIndex((s) => s.gone > gone);
    const b = next < 0 ? { ...w, gone: w.gone } : w.track[next];
    const a = w.track[next < 0 ? w.track.length - 1 : next - 1] ?? { ...b, at: add(b.at, b.way, gone - b.gone), gone };
    const t = clamp((gone - a.gone) / (b.gone - a.gone || 1), 0, 1);
    const between = (x: Vec3, y: Vec3) => add(add([0, 0, 0], x, 1 - t), y, t);
    return { at: between(a.at, b.at), way: unit(between(a.way, b.way)), up: unit(between(a.up, b.up)) };
  }

  /** What goes with one of them. */
  carrier(who: number): Carrier {
    const f = this.list[who];
    const w = this.walkers["after" in f ? f.after.who : who]!;
    const { at, way, up } = this.standOf(who);
    const then = f.front && axesOf(f.front, upright(f.front));
    const now = axesOf(way, up);
    const turned = (from: Vec3[], to: Vec3[]) => (v: Vec3) => from.reduce<Vec3>((sum, a, k) => add(sum, to[k], dot(a, v)), [0, 0, 0]);
    const turn = then ? turned(then, now) : STAYS.turn;
    return {
      place: (p) => add(turn(add(p, f.home, -1)), at),
      turn,
      back: then ? turned(now, then) : STAYS.back,
      goes: w.goes,
      gone: w.gone - ("after" in f ? f.after.gap : 0),
      effort: w.state === "home" && w.length ? 1 : clamp(w.pace / (w.is.speed * 0.35), 0, 1),
      fits: (pace) => (w.length ? (Math.round((pace * w.length) / TAU) * TAU) / w.length : pace),
    };
  }
}

const within = ({ from, to }: Leader, p: Vec3): Vec3 => p.map((v, k) => clamp(v, Math.min(from[k], to[k]), Math.max(from[k], to[k]))) as Vec3;

/** How long a closed line through some places is. */
export function lengthOf(through: Vec3[]): number {
  const steps = through.length * 16;
  let sum = 0;
  for (let i = 0; i < steps; i++) sum += long(add(onRound(through, (i + 1) / steps).at, onRound(through, i / steps).at, -1));
  return sum;
}

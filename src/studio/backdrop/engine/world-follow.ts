/**
 * Those in a world who come to the pointer (docs/plans/splat-worlds.md, "Touch"): a dog on its lawn, a
 * fish in its pond, a dragon in the sky, a lift in its shaft.
 *
 * Each has a box it stays in. While nobody points it is at home, or goes its round, which comes from the
 * loop alone, so a film's last frame still meets its first. When somebody points, it goes to the place in
 * its box that looks nearest to the pointer, and back once the pointer has gone or has lain still for a
 * while. A touch can send it somewhere else for a moment. Others go after it on the same way, as ducklings
 * do. A train stays on its rails, and goes along them to where it looks nearest to the pointer. The shy
 * ones do the opposite of all these: they run when the pointer comes near, or whoever they are afraid of,
 * and go home once it is quiet. Some go for a stroll by themselves now and then, and in a row of worlds
 * some go along the whole line, from screen to screen. This file says where they all are; world-touch.ts
 * moves their parts there.
 */
import { TAU } from "./clock";
import type { Vec3 } from "./color";
import { add, around, clamp, cross, dot, eased, long, smooth, unit } from "./vec";
import { repeats, type WorldFollower } from "./world-file";
import { onLine, Rails } from "./world-rails";

/** Where somebody is, the way it looks and which way is up for it. */
interface Stand {
  at: Vec3;
  way: Vec3;
  up: Vec3;
}

type Leader = Extract<WorldFollower, { speed: number }>;

/** The pointer, as the way from the eye through it. */
interface Sight {
  eye: Vec3;
  way: Vec3;
}

/** `along` is the same way as the screen sees it that the pointer is on, for those who go along a whole line. */
export interface Pointer extends Sight {
  along?: Sight;
}

/** A world's place in a row that runs across several screens, counted from the left, and how far it is
 *  from one screen to the next in the world's own units. */
export interface Row {
  at: number;
  of: number;
  pitch: number;
}

/** What somebody does between two pictures depends on this. */
interface Moment {
  dt: number;
  /** From 0 to a full turn over the loop. */
  phase: number;
  loop: number;
  pointer: Pointer | null;
  row?: Row | null;
  /** Seconds since 1970, or null when nobody should set off by themselves. */
  time?: number | null;
}

/** Somebody who leads: it knows the way, and whoever goes after it uses the places it went through. */
interface Walker extends Stand {
  /** What the world says about it. On a line that runs across several screens its box is as long as all of it. */
  is: Leader;
  /** How far its home is from where it stood when the world was made, when that is on another screen. */
  moved: Vec3;
  /** How long its round is, once around; 0 without one. */
  readonly length: number;
  /** What it stays on, as a train does. `gone` then says how far along it is. */
  readonly rails: Rails | null;
  /** How far behind the last one goes after it. */
  readonly tail: number;
  /** The way its box is thinnest: it circles around a line that runs this way. */
  readonly flat: Vec3;
  /** At home or on its round, on its way to the pointer (or away from it), on its way back, or on a stroll. */
  state: "home" | "called" | "back" | "strolls";
  /** Where its last strolls took it, by their number. */
  readonly strolls: Map<number, { at: Vec3; way: Vec3 }>;
  /** Where it is at home now. */
  base: Vec3;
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
  /** It is on its way now, and it isn't where it was made. */
  goes: boolean;
  away: boolean;
  gone: number;
  /** How far its legs swing: 0 while it stands, 1 at a run. */
  effort: number;
  /** A swing that goes with the way: this many radians a unit, or a little more or less when it has a round, so that its steps come out even. */
  fits(pace: number): number;
}

const UP: Vec3 = [0, 1, 0];
/** Somebody who turns sets off once the pointer is this far away. So it doesn't fidget. */
export const SETS_OFF = 0.22;
/** It is there when this little is left. */
const THERE = 0.02;
/** Who goes `onward` on rails walks backwards no further than this. */
const BACKS_UP = 0.3;
/** How quickly it turns, comes upright and slides back onto its round. */
const EASE = { turn: 9, upright: 4, slip: 3 };
/** A round that jumps this far from one picture to the next went on while nobody looked. */
const JUMP = 0.8;
/** Somebody shy sets off when something is near, runs until it is this many times as far away, keeps this
 *  share of that distance to the other shy ones, and goes home after so many quiet seconds. */
const SHY = { flees: 1.5, room: 0.42, calm: 2 };
/** A lift leaves its floor once the pointer is this share of the way to the next one. */
const LEAVES = 0.6;
/** A stroll: this share of its speed, everybody home again once in so many of them, and how far it looks to
 *  a side at the end (radians). */
const STROLL = { pace: 0.35, home: 4, looks: 1 };
/** A slow graphics card draws a picture now and then, and a screen behind a full-screen window none at all.
 *  Everybody makes up for the last `most` seconds of it, so many seconds a step, so that they are in the
 *  same place on every screen. The pointer only counts for the last of them: before that it may have been
 *  anywhere. */
const LATE = { most: 45, step: 0.1, pointer: 1 };

/** A number from 0 to 1 that nobody could guess, and that every screen comes to for the same `n` and `k`. */
function lot(n: number, k: number): number {
  let h = Math.imul(n ^ Math.imul(k + 1, 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/** Which way is up for something that looks along `way` and stands as upright as it can. */
const upright = (way: Vec3): Vec3 => (Math.abs(way[1]) > 0.999 ? [0, 0, 1] : unit(add(UP, way, -way[1])));

/** How much higher a box on a slope lies at a place than at its first corner. */
export const rise = ({ from, slope = [0, 0] }: Leader, [x, , z]: Vec3): number => slope[0] * (x - from[0]) + slope[1] * (z - from[2]);

/** A place, or where the box ends on the way there. */
function within(is: Leader, [x, y, z]: Vec3): Vec3 {
  const level = [x, y - rise(is, [x, y, z]), z].map((v, k) => clamp(v, Math.min(is.from[k], is.to[k]), Math.max(is.from[k], is.to[k]))) as Vec3;
  return add(level, UP, rise(is, level));
}

/** The place in a box that looks nearest to the pointer: on the way from the eye through it, or as near as the box allows. */
function nearest(is: Leader, eye: Vec3, way: Vec3, start: Vec3): Vec3 {
  const { from, to, slope = [0, 0] } = is;
  const sides: Vec3[] = [[1, slope[0], 0], UP, [0, slope[1], 1]];
  let p = start;
  // Along one side of the box after the other. A few times around comes close enough.
  for (let i = 0; i < 60; i++) {
    const k = i % 3;
    const side = sides[k];
    const off = add(p, eye, -1);
    const along = dot(side, way);
    const wide = dot(side, side) - along ** 2;
    if (wide < 1e-6) continue;
    const now = k === 1 ? p[1] - rise(is, p) : p[k];
    const best = clamp(now - (dot(off, side) - along * dot(off, way)) / wide, Math.min(from[k], to[k]), Math.max(from[k], to[k]));
    p = add(p, side, best - now);
  }
  return p;
}

/** How far a place is from the line of sight through the pointer. */
export const offSight = ({ eye, way }: Sight, p: Vec3): number => long(cross(add(p, eye, -1), unit(way)));

/** Which side of a box is its longest, or its shortest. */
function sideOf({ from, to }: Leader, which: "long" | "thin"): number {
  const sides = from.map((v, k) => Math.abs(v - to[k]));
  return sides.indexOf(which === "long" ? Math.max(...sides) : Math.min(...sides));
}

/** The stop to go to for a place in the box. */
function stopFor({ is, at }: Pick<Walker, "is" | "at">, p: Vec3): Vec3 {
  if (!is.stops) return p;
  const k = sideOf(is, "long");
  const step = (is.to[k] - is.from[k]) / (is.stops - 1);
  const [now, wanted] = [at, p].map((v) => (v[k] - is.from[k]) / step);
  const stop = Math.abs(wanted - Math.round(now)) < LEAVES ? Math.round(now) : Math.round(wanted);
  return within(is, p.map((v, i) => (i === k ? is.from[k] + stop * step : v)) as Vec3);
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
  /** The longest time that one of them stays anywhere on a stroll, in seconds. */
  private readonly rest: number;
  /** Somebody points, so what only shows then is there. */
  called = false;
  private row: Row | null = null;

  constructor(private readonly list: WorldFollower[]) {
    this.rest = Math.max(...list.map((f) => ("strolls" in f && f.strolls) || 0));
    this.walkers = list.map((is, who) => {
      if ("after" in is) return null;
      const thin = sideOf(is, "thin");
      return {
        is,
        moved: [0, 0, 0],
        length: is.round ? new Rails(is.round.through, true).long : 0,
        rails: is.rails ? new Rails(is.rails.through, !!is.rails.ring) : null,
        tail: list.reduce((most, f) => ("after" in f && f.after.who === who ? Math.max(most, f.after.gap) : most), 0),
        flat: [0, 1, 2].map((k) => (k === thin ? 1 : 0)) as Vec3,
        at: is.home,
        way: is.front ?? [0, 0, 1],
        up: UP,
        state: "home",
        strolls: new Map(),
        base: is.home,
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
    return this.walkers.some((w) => w && ((["called", "back"].includes(w.state) && w.goes) || long(w.slip) > THERE));
  }

  /** Sends one who leads to a place, where it stays for so many seconds, wherever somebody points. */
  send(who: number, to: Vec3, seconds: number): void {
    this.walkers[who]!.sent = { to, left: seconds };
  }

  /** Moves everybody on by `dt` seconds. */
  step(o: Moment): void {
    let left = Math.min(o.dt, LATE.most);
    do {
      const dt = Math.min(left, LATE.step);
      left -= dt;
      this.move({ ...o, dt, time: typeof o.time === "number" ? o.time - left : null, pointer: left < LATE.pointer ? o.pointer : null });
    } while (left > 1e-6);
  }

  private move({ dt, phase, loop, pointer, row = null, time = null }: Moment): void {
    this.called = !!pointer;
    this.stretch(row);
    this.walkers.forEach((w, who) => {
      if (!w) return;
      if (w.sent && (w.sent.left -= dt) < 0) w.sent = null;
      if (w.rails) return this.ride(w, w.rails, pointer, (phase / TAU) * repeats(w.is.rails!.laps ?? 0, loop), loop, dt);
      const base = this.homeOf(w, who, phase, loop, time);
      const hand = pointer && ((w.is.line && pointer.along) || pointer);
      const runs = !w.sent && w.is.shy && this.shies(w, hand, base.at, dt);
      const spot = w.sent ? w.sent.to : hand && !w.is.shy ? nearest(w.is, hand.eye, unit(hand.way), w.at) : null;
      if (runs || spot) w.state = "called";
      else if (w.state === "called") w.state = "back";
      else if (w.state === "home" && !w.length && long(add(base.at, w.base, -1)) > THERE) w.state = "strolls";
      w.base = base.at;
      if (runs) this.walk(w, runs, null, dt);
      else if (spot && w.is.circles) this.swim(w, spot, w.is.circles, dt);
      else if (spot) this.walk(w, stopFor(w, within(w.is, w.sent ? spot : add(spot, w.is.beside ?? [0, 0, 0]))), w.sent ? null : spot, dt);
      else if (w.state === "back" || w.state === "strolls") {
        const far = long(add(base.at, w.at, -1));
        if (w.is.circles) this.swim(w, onLine(w.is.round!.through, w.round + Math.min(0.2, (far * 0.5) / w.length)).at, 0, dt);
        else this.walk(w, this.apart(w, base.at), null, dt, w.is.speed * (w.state === "strolls" ? STROLL.pace : 1));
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

  /** Makes the box of whoever goes along a whole line as long as the line, with its home on the middle screen. */
  private stretch(row: Row | null): void {
    const { at, of, pitch } = row ?? { at: 0, of: 1, pitch: 0 };
    if (this.row === row || (row && this.row?.at === at && this.row.of === of && this.row.pitch === pitch)) return;
    this.row = row;
    const screens = (n: number): Vec3 => [n * pitch, 0, 0];
    this.walkers.forEach((w, who) => {
      const is = this.list[who] as Leader;
      if (!w || !is.line) return;
      w.moved = screens(Math.floor((of - 1) / 2) - at);
      w.is = { ...is, home: add(is.home, w.moved), from: add(is.from, screens(-at)), to: add(is.to, screens(of - 1 - at)) };
    });
    for (const w of this.walkers) w?.strolls.clear();
  }

  /** Where somebody shy goes to get away, or null when it is quiet enough to go home, or to stay there. */
  private shies(w: Walker, pointer: Sight | null, home: Vec3, dt: number): Vec3 | null {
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

  /**
   * Where the strolls of somebody have taken it by a time: somewhere else in its box, with some room
   * around it, and home now and then. That comes from the hour alone, so every screen comes to the same
   * place. Which places have room depends on where the others were when it set off, and they on others
   * before them, back to the last time when everybody was at home.
   */
  private strolled(who: number, time: number): { at: Vec3; way: Vec3 } {
    const w = this.walkers[who]!;
    const { from, to, home, front } = w.is;
    const each = w.is.strolls!;
    // They don't all set off at the same time.
    const turn = Math.floor(time / each + lot(0, who));
    const known = w.strolls.get(turn);
    if (known) return known;
    const since = (turn - lot(0, who)) * each;
    const there = { at: home, way: front ?? w.way };
    if (since % (STROLL.home * this.rest) >= this.rest) {
      const others = this.walkers.flatMap((o, k) => (!o || o === w || o.length ? [] : [o.is.strolls ? this.strolled(k, since - 0.001).at : o.is.home]));
      const room = (p: Vec3) => Math.min(...others.map((o) => long(add(p, o, -1))));
      const places = [0, 1, 2, 3, 4].map((k) => {
        const level = from.map((v, i) => v + (to[i] - v) * lot(turn, who * 32 + k * 3 + i)) as Vec3;
        return add(level, UP, rise(w.is, level));
      });
      const best = places.reduce((best, p) => (room(p) > room(best) ? p : best));
      there.at = stopFor({ is: w.is, at: best }, best);
      there.way = around(there.way, UP, (lot(turn, who * 32 + 17) - 0.5) * 2 * STROLL.looks);
    }
    w.strolls.set(turn, there);
    if (w.strolls.size > 16) w.strolls.delete(w.strolls.keys().next().value!);
    return there;
  }

  /** Where somebody would be if nobody had pointed. */
  private homeOf(w: Walker, who: number, phase: number, loop: number, time: number | null): { at: Vec3; way: Vec3 } {
    const { round, home, front, strolls } = w.is;
    if (!round) {
      const base = strolls && time !== null ? this.strolled(who, time) : { at: home, way: front ?? w.way };
      if (w.round < 0) {
        // On the first picture it is there already, and those who go after it stand where they were made,
        // each on the way it will take.
        [w.at, w.base, w.way, w.round] = [base.at, base.at, base.way, 0];
        const moved = add(w.moved, add(base.at, home, -1));
        const after = this.list.filter((f) => "after" in f && f.after.who === who) as Exclude<WorldFollower, Leader>[];
        w.track = after.sort((a, b) => b.after.gap - a.after.gap).map((f) => ({ at: add(f.home, moved), way: f.front ?? w.way, up: UP, gone: -f.after.gap }));
      }
      return base;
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
          const { at, way } = onLine(round.through, now + s / w.length);
          w.track.push({ at, way, up: upright(way), gone: w.gone + s });
        }
        ({ at: w.at, way: w.way } = onLine(round.through, now));
        w.up = upright(w.way);
      }
    }
    return onLine(round.through, now);
  }

  /** On legs or on wheels: it turns where it stands, runs, and stops when it is there. */
  private walk(w: Walker, target: Vec3, look: Vec3 | null, dt: number, speed = w.is.speed): void {
    const { front } = w.is;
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
      const beside = Math.hypot(at[0], at[2]);
      // Nobody turns their back for something high above them, and whoever climbed or dived comes back to the level, or to the slope they are on.
      const [x, , z] = beside > Math.max(0.1, at[1]) ? at : add(w.way, w.up, -w.way[1]);
      const [a, b] = w.is.slope ?? [0, 0];
      const way = unit([x, a * x + b * z, z]);
      face(w, way, Math.acos(clamp(dot(w.way, way), -1, 1)) * eased(EASE.turn, dt), UP, dt);
    }
  }

  /** On rails: along them and nowhere else, backwards if that is shorter. While nobody points it is at home, or goes round. */
  private ride(w: Walker, rails: Rails, pointer: Sight | null, laps: number, loop: number, dt: number): void {
    const home = (w.is.rails!.starts ?? 0) + laps * rails.long;
    const drift = (repeats(w.is.rails!.laps ?? 0, loop) * rails.long) / loop;
    const { sent } = w;
    const measure = sent ? (p: Vec3) => long(add(p, sent.to, -1)) : pointer && ((p: Vec3) => offSight(pointer, p));
    if (w.round < 0) [w.round, w.gone] = [0, home];
    if (measure) w.state = "called";
    else if (w.state === "called") w.state = "back";
    if (w.state === "home") [w.gone, w.goes, w.pace] = [home, drift > 0, drift];
    else {
      // Those behind it need rails under them as well.
      const to = measure ? Math.max(rails.best(measure, w.gone, sent ? undefined : w.is.rails!.hidden), rails.ring ? 0 : w.tail) : home;
      const nearer = rails.between(w.gone, to);
      const off = w.is.rails!.onward && nearer < -BACKS_UP ? nearer + rails.long : nearer;
      if (Math.abs(off) > (measure && !sent && w.is.front ? SETS_OFF : THERE)) w.goes = true;
      if (w.goes) {
        const sharp = Math.max(5, w.is.speed);
        const wanted = Math.sign(off) * Math.min(w.is.speed, Math.abs(off) * sharp) + (measure ? 0 : drift);
        w.pace += (wanted - w.pace) * eased(sharp * 2, dt);
        const step = off > 0 ? Math.min(off, w.pace * dt) : Math.max(off, w.pace * dt);
        w.gone += step;
        if (Math.abs(off - step) < THERE) [w.goes, w.pace] = [false, 0];
      }
      if (!w.goes && !measure) w.state = "home";
    }
    ({ at: w.at, way: w.way } = rails.at(w.gone));
    w.up = upright(w.way);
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
    if (w.rails) {
      const { at, way } = w.rails.at(gone);
      return { at, way, up: upright(way) };
    }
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
      away: w.goes || long(add(w.at, w.is.home, -1)) > 0.05,
      gone: w.gone - ("after" in f ? f.after.gap : 0),
      effort: w.state === "home" && w.goes ? 1 : clamp(Math.abs(w.pace) / (w.is.speed * 0.35), 0, 1),
      fits: (pace) => (w.length ? (Math.round((pace * w.length) / TAU) * TAU) / w.length : pace),
    };
  }
}

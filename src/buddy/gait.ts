// Lens Buddy: how it walks, trots, runs and leaps on its way across the desktop (way.ts). Every footfall is
// worked out before it sets off, from how far it will have got at each moment. While a foot stands, it is
// drawn where it stands on the screen and the body goes by over it, so no foot ever slides. Pure, like its moves.
import { TURN, arm, between, type ArmTo } from "./arms";
import { foot } from "./bigMoves";
import { BUILDS, FOOT } from "./render/body";
import { DEG, clamp, mix, smooth, swell } from "./spring";
import { addDelta, noDelta, type PoseDelta } from "./types";
import { gone, goes, legAt, longOf, moved, type Leg } from "./way";

type Side = "L" | "R";

/** Where a foot stands (block units along the leg of the way, and from its middle line to the right of the screen), from when until when. */
export interface Stand {
  at: number;
  /** It was put down to walk on. Without this it stands as the figure does when it stands there. */
  walks: boolean;
  from: number;
  till: number;
}
/** Every place each foot stands on one leg of the way, in order. */
export interface Steps {
  L: Stand[];
  R: Stand[];
  /** Which step it is at `t` seconds: a whole number is the middle of one, the odd ones on the foot it sets off with. */
  step: (t: number) => number;
  lead: Side;
}

/** Steps a second standing still, and as many more for each block unit a second it goes. */
const RATE = { base: 1.8, more: 0.33 } as const;
/** How far a foot is in front when it comes down, and behind when it goes up: at a stroll, and at a run, which lands nearer under it. */
const FRONT = [0.37, 0.3] as const, BEHIND = [0.37, 0.45] as const;
/** At a stroll a foot stands for this much of a step before and after the body is over it, so both stand for a moment. */
const STANDS = 0.6;
/** Block units a second: up to the first of these it walks, from the last on it runs. Below the one between, one foot is always down. */
const WALKS = 1.9, LEAVES = 2.6, RUNS = 5.5;
/** How far it is turned towards where it goes: not all the way, or its face is gone. */
export const TURNED = 1.2;
/** How long it takes to turn, and to come to rest once it is there. */
const TURN_S = 0.28;
export const REST_S = 0.45;
/** How far its toes are from the ankle along the sole, and its sole under it. */
const TOES = FOOT.toes[0] * BUILDS.ray.foot, UNDER = (FOOT.sole - FOOT.toes[1]) * BUILDS.ray.foot;
const STANCE = BUILDS.ray.stance;
/** Walking, its feet come down this much nearer to one line than they stand. */
const NARROW = 0.55;
/** What falls falls this fast, in block units a second each second: a leap of the window's, and the small ones of a run. */
const FALLS = 37;
/** The arms come this much after what they are told (engine.ts), so they are told sooner. */
const ARMS_LATE = 0.07;

/** 0 at a walk, 1 at a run. */
const running = (speed: number): number => smooth(WALKS, RUNS, speed);
const reach = (of: readonly [number, number], speed: number): number => mix(of[0], of[1], running(speed));

/** Where `f`, which only ever goes up, is `to`. Outside `long` it goes on as it begins and ends. */
function when(f: (t: number) => number, to: number, long: number, before: number, after: number): number {
  const first = f(0), last = f(long);
  if (to <= first) return (to - first) / before;
  if (to >= last) return long + (to - last) / after;
  let a = 0, b = long;
  for (let i = 0; i < 40; i++) {
    const mid = (a + b) / 2;
    if (f(mid) < to) a = mid;
    else b = mid;
  }
  return (a + b) / 2;
}

/** The first moment from `a` on at which `is`, or `b`. */
function turning(is: (t: number) => boolean, a: number, b: number): number {
  if (is(a)) return a;
  for (let i = 0; i < 30; i++) {
    const mid = (a + b) / 2;
    if (is(mid)) b = mid;
    else a = mid;
  }
  return b;
}

/** Every footfall of a leg on its feet. `unit` is how many px of the screen a block unit is. */
export function stepsFor(leg: Leg, unit: number): Steps {
  const far = Math.abs(leg.dx) / unit, long = leg.secs, stops = leg.down > 0, starts = leg.up > 0;
  const speedAt = (t: number): number => far * goes(leg, clamp(t, 0, long));
  const body = (t: number): number => far * gone(leg, t) + (t > long ? speedAt(long) * (t - long) : Math.min(t, 0) * speedAt(0));
  const raw = (t: number): number => RATE.base * t + RATE.more * far * gone(leg, t);
  const rateAt = (t: number): number => RATE.base + RATE.more * speedAt(t);
  // It ends on a foot: over it where it stops, and just off it where it goes into a leap.
  const off = stops ? 0 : Math.min(STANDS, (reach(BEHIND, speedAt(long)) * rateAt(long)) / speedAt(long)), whole = Math.max(1, Math.round(raw(long) - off)) + off, k = whole / raw(long);
  const step = (t: number): number => k * raw(clamp(t, 0, long)) + (t > long ? k * rateAt(long) * (t - long) : t < 0 ? k * rateAt(0) * t : 0);
  const at = (n: number): number => when(step, n, long, k * rateAt(0), k * rateAt(long));
  const lead: Side = leg.dx < 0 ? "R" : "L", other: Side = lead === "L" ? "R" : "L", last = Math.round(whole - off);
  const feet: Record<Side, Stand[]> = { L: [], R: [] };
  let was: Stand | undefined;
  const put = (n: number, stand: Stand): void => {
    if (was && was.till < stand.from && speedAt(was.till) < LEAVES) was.till = stand.from;
    feet[n % 2 ? lead : other].push((was = stand));
  };
  if (starts) feet[lead].push({ at: 0, walks: false, from: -Infinity, till: 0 });
  // On the move as this begins or ends, it has the step before that behind it, and one more to come.
  for (let n = starts ? 0 : -1; n <= last + (stops ? 0 : 1); n++) {
    const middle = at(n), first = n === 0 && starts, end = n === last && stops;
    // The one it stands on at the end is beside its middle, further on or not as far.
    const place = body(middle), stood = place + (first || end ? (n % 2 ? -STANCE : STANCE) : 0);
    put(n, {
      at: place, walks: !first && !end,
      from: first ? -Infinity : turning((t) => stood - body(t) <= reach(FRONT, speedAt(t)), at(n - STANDS), middle),
      till: end ? Infinity : turning((t) => body(t) - stood > reach(BEHIND, speedAt(t)), middle, at(n + STANDS)),
    });
  }
  // The foot that is behind comes to stand beside it.
  if (stops) put(last + 1, { at: far, walks: false, from: at(last + 1 - STANDS), till: Infinity });
  return { ...feet, step, lead };
}

/** One foot at a moment: how far along the way, how far off the floor, and its toes up or down. `down` it stands. */
interface FootAt {
  at: number;
  walks: number;
  up: number;
  toe: number;
  down: boolean;
}

/** The ankle of a foot that is up on its toes goes up and forwards, by this much for that angle. */
const onToes = (toe: number): { up: number; on: number } => ({ up: UNDER * Math.cos(toe) - TOES * Math.sin(toe) - UNDER, on: TOES * (1 - Math.cos(toe)) - UNDER * Math.sin(toe) });
/** How far its heel is up as it leaves the floor, at a walk and at a run. */
const PUSHES = [-0.62, -0.8] as const;

function footAt(stands: readonly Stand[], t: number, body: number, speed: number): FootAt {
  const runs = running(speed);
  let i = stands.length - 1;
  while (i > 0 && t < stands[i].from) i--;
  const here = stands[i], next = stands[i + 1];
  const push = mix(PUSHES[0], PUSHES[1], runs);
  if (t <= here.till || !next) {
    // Down on its heel, flat, and up on its toes as the body goes on ahead of it.
    const behind = Number.isFinite(here.till) ? smooth(0.25, 1, (body - here.at) / reach(BEHIND, speed)) : 0;
    const heel = here.walks || next === undefined ? 0.24 * (1 - smooth(0, 0.09, t - here.from)) * (Number.isFinite(here.from) ? 1 : 0) : 0;
    const toe = push * behind + heel, lifted = onToes(Math.min(0, toe));
    return { at: here.at + lifted.on, walks: here.walks ? 1 : 0, up: lifted.up, toe, down: true };
  }
  const q = clamp((t - here.till) / (next.from - here.till), 0, 1);
  // It goes up behind, comes by under the body and is there a moment before the floor is.
  const from = Number.isFinite(here.from) || here.walks ? onToes(push) : { up: 0, on: 0 }, begins = here.walks ? push : 0;
  const high = mix(0.085, 0.4, runs) * Math.sin(Math.PI * q ** 0.72);
  const toe = mix(mix(begins, mix(-0.5, -0.95, runs), smooth(0, 0.35, q)), 0.24, smooth(0.45, 0.95, q));
  return {
    at: mix(here.at + from.on, next.at, mix(q, smooth(0, 1, q), 0.72)), walks: mix(here.walks ? 1 : 0, next.walks ? 1 : 0, smooth(0, 1, q)),
    up: from.up * (1 - smooth(0, 0.4, q)) + high, toe, down: false,
  };
}

/** Its arms at a stroll and at a run, `swing` −1 (back) … 1 (forwards). */
const strolls = (swing: number): ArmTo => ({ arm: 0.17, armOn: 0.04 + 0.4 * swing, fore: -0.06, foreOn: 0.34 + 0.16 * swing });
const sprints = (swing: number): ArmTo => ({ arm: 0.16, armOn: 0.02 + 0.74 * swing, fore: -0.1, foreOn: 1.52 + 0.22 * swing });

/** On its feet: `t` seconds into that leg, turned `turn` round. */
function walking(d: PoseDelta, leg: Leg, steps: Steps, t: number, unit: number, turn: number): void {
  const way = Math.sign(leg.dx) || 1, body = (Math.abs(leg.dx) / unit) * gone(leg, t), speed = (Math.abs(leg.dx) / unit) * goes(leg, t);
  const runs = running(speed), c = Math.cos(turn), s = Math.sin(turn);
  let aloft: [number, number] = [-Infinity, Infinity];
  for (const side of ["L", "R"] as const) {
    const own = side === "L" ? -1 : 1, f = footAt(steps[side], t, body, speed);
    // Where it is on the screen: put down to walk on, beside a middle line that goes the way it faces.
    const x = way * (f.at - body) + own * STANCE * mix(1, NARROW * Math.cos(TURNED), f.walks), z = -way * own * STANCE * NARROW * Math.sin(TURNED) * f.walks;
    // And the same from the body, which is turned.
    foot(d, side, own * (c * x - s * z) - STANCE, f.up, s * x + c * z, f.toe);
    for (const one of steps[side]) {
      if (one.till <= t) aloft[0] = Math.max(aloft[0], one.till);
      if (one.from >= t) aloft[1] = Math.min(aloft[1], one.from);
      if (one.from < t && one.till > t) aloft = [Infinity, Infinity];
    }
  }
  // Both feet are off the floor between two steps of a run.
  const [off, on] = aloft, air = on - off;
  if (Number.isFinite(air) && air > 0) d.hop = runs * Math.min(0.1, (FALLS * air * air) / 8) * 4 * clamp((t - off) / air, 0, 1) * clamp((on - t) / air, 0, 1);
  const goesOn = clamp(speed / 1.2, 0, 1), beat = steps.step(t + ARMS_LATE);
  for (const side of ["L", "R"] as const) {
    // Each arm goes with the leg of the other side, the furthest forwards as that foot comes down.
    const swing = Math.cos(Math.PI * (beat + (side === steps.lead ? 0.5 : -0.5))) * goesOn;
    const [a, b] = [strolls(swing), sprints(swing)];
    arm(d, side, { arm: mix(a.arm, b.arm, runs), armOn: mix(a.armOn!, b.armOn!, runs), fore: mix(a.fore, b.fore, runs), foreOn: mix(a.foreOn!, b.foreOn!, runs) }, goesOn);
    if (side === "L") d.curlL = Math.max(0.35, 0.9 * runs) * goesOn;
    else d.curlR = Math.max(0.35, 0.9 * runs) * goesOn;
  }
  // Its knees give as it comes down on a foot, and more the faster it runs.
  const under = 0.5 + 0.5 * Math.cos(TURN * steps.step(t));
  d.crouch = (0.1 + (0.04 + 0.3 * under) * runs) * goesOn;
  d.pitch = mix(-1.5, -4, runs) * DEG * goesOn;
  d.gustX = -way * 0.9 * Math.min(1, speed / 8);
  d.smile = 0.3 * goesOn;
  d.energy = 0.6 * runs;
  d.brisk = Math.max(0.35, runs) * goesOn;
  d.ahead = goesOn;
  d.sure = 1;
}

/** Bent low with its arms back, before it leaps. */
const GATHERED: ArmTo = { arm: 0.42, armOn: -0.75, fore: 0.1, foreOn: 0.35 };
/** Flung up as it goes, and out to the sides as it comes down. Seen from the side one goes up in front, and the near one back, clear of its face. */
const FLUNG: ArmTo = { arm: 1.35, armOn: 1.15, fore: 0.3, foreOn: 0.35 }, SPREAD: ArmTo = { arm: 1.3, armOn: 0.25, fore: 0.35, foreOn: 0.3 };
const UP_FRONT: ArmTo = { arm: 0.5, armOn: 2.2, fore: 0.1, foreOn: 0.3 }, BACK: ArmTo = { arm: 0.75, armOn: -0.6, fore: 0.15, foreOn: 0.5 };

/** In the air: `t` seconds into that leg. */
function leaping(d: PoseDelta, leg: Leg, t: number, unit: number, turn: number): void {
  const [front, back]: [Side, Side] = leg.dx < 0 ? ["R", "L"] : ["L", "R"], aside = Math.min(1, Math.abs(turn) / TURNED);
  const gather = smooth(0, leg.up * 0.8, t) * (1 - smooth(leg.up, leg.up + 0.07, t)), air = leg.secs - leg.up, q = clamp((t - leg.up) / air, 0, 1);
  const flies = swell(t - leg.up, air + 0.02, 0.07, 0.06), falls = smooth(0.35, 0.8, q);
  d.crouch = Math.max(0.9 * gather, 0.12 * flies);
  d.hop = 0.05 * flies;
  d.aloft = flies;
  for (const side of ["L", "R"] as const) {
    arm(d, side, GATHERED, gather);
    arm(d, side, between(FLUNG, side === back ? UP_FRONT : BACK, aside), flies * (1 - falls));
    arm(d, side, SPREAD, flies * falls);
  }
  // One knee up and the other leg trailing on the way up, both under it again before the floor.
  const tucked = flies * (1 - smooth(0.55, 0.95, q));
  foot(d, front, 0, 0.42 * tucked, 0.22 * tucked, -0.35 * flies);
  foot(d, back, 0, 0.14 * tucked, -0.24 * tucked, -0.75 * flies);
  // Up where it is going, and then down at the floor.
  const up = leg.top + Math.min(0, leg.dy) > 0 || leg.dy < 0 ? 1 : 0;
  d.look = { x: 0.35 * Math.sign(leg.dx), y: mix(up ? 0.7 : 0.2, -0.55, falls) };
  d.lookWeight = 0.8 * Math.max(gather, flies);
  d.wide = 0.1 * flies;
  d.smile = 0.35;
  // What hangs on it streams the other way.
  const dt = 1 / 120, a = moved(leg, t - dt), b = moved(leg, t + dt);
  d.gustX = clamp(-(b.x - a.x) / (2 * dt) / unit / 14, -0.7, 0.7) * flies;
  d.gustY = clamp((a.y - b.y) / (2 * dt) / unit / 14, -1, 1) * flies;
  d.brisk = 0.6;
}

/** It has stopped halfway, and has a look round: to one side, up, and to the other. */
function looksRound(d: PoseDelta, t: number, long: number): void {
  const e = swell(t, long, 0.3, 0.3), q = clamp(t / long, 0, 1), way = Math.sin(TURN * q);
  d.look = { x: 0.9 * way, y: 0.3 * Math.sin(Math.PI * q) };
  d.lookWeight = 0.9 * e;
  d.yaw += 0.32 * way * e;
  d.smile = Math.max(d.smile, 0.2 * e);
}

export const LAND_S = 0.55;
/** Feet back on the floor: the knees take it. `t` seconds after that. */
export function landing(t: number): PoseDelta {
  const d = noDelta(), e = swell(t, LAND_S, 0.07, 0.4);
  d.crouch = 0.6 * e;
  for (const side of ["L", "R"] as const) arm(d, side, { arm: 0.62, armOn: 0.3, fore: 0.35, foreOn: 0.35 }, e);
  d.blinkL = d.blinkR = swell(t, 0.26, 0.08, 0.16);
  d.smile = 0.5 * e;
  return d;
}

/** When it sits down at the end of a way, in seconds from where it sets off, or null. */
export function sitsAt(legs: readonly Leg[]): number | null {
  const i = legs.findIndex((l) => l.kind === "seat" && l.dy > 0);
  return i < 0 ? null : longOf(legs.slice(0, i));
}

/** A way it is on, worked out once: what it does with its body `t` seconds after it set off, or null when it is over. */
export type Going = (t: number) => PoseDelta | null;

/** `unit` is how many px of the screen a block unit is as it sets off. */
export function goingFor(legs: readonly Leg[], unit: number): Going {
  const long = longOf(legs), units = legs.map((l) => (unit * l.px) / legs[0].px), steps = legs.map((l, i) => (l.kind === "feet" ? stepsFor(l, units[i]) : null));
  /** When it turns, and which way: into every leg that goes to a side, and to the front again where it stops. */
  const turns: { at: number; to: number }[] = [];
  const lands: number[] = [];
  let begins = 0;
  for (const leg of legs) {
    const wide = leg.kind === "feet" ? 1 : leg.kind === "leap" ? clamp(Math.abs(leg.dx) / (160 * leg.px), 0, 1) : 0;
    const to = Math.sign(leg.dx) * TURNED * wide, now = turns.at(-1)?.to ?? 0;
    // A leap out of a run is as the run was, and what comes in running is turned already.
    const moves = leg.kind === "feet" || leg.kind === "leap", runsIn = leg.kind === "feet" && !leg.up;
    if (to !== now && !(leg.kind === "leap" && !leg.up)) turns.push({ at: runsIn ? begins - TURN_S : moves ? begins : begins - 0.06, to });
    begins += leg.secs;
    if (leg.kind === "leap") lands.push(begins);
  }
  if (turns.at(-1)?.to) turns.push({ at: long - 0.06, to: 0 });
  const turnAt = (t: number): number => turns.reduce((v, k) => mix(v, k.to, smooth(k.at, k.at + TURN_S, t)), 0);
  const over = long + Math.max(REST_S, lands.at(-1) === long ? LAND_S : 0), sits = sitsAt(legs);
  return (t) => {
    if (t < 0 || t >= over) return null;
    const d = noDelta(), { i, t: into } = legAt(legs, t), leg = legs[i], turn = turnAt(t);
    // From where it sits down its legs are over the edge (seat.ts).
    d.upright = sits !== null && t >= sits ? 0 : 1;
    d.turn = turn;
    // Its face stays towards you a little, whichever way it goes.
    d.yaw = -0.5 * turn;
    // Where it stops for a moment it comes to rest first.
    const on = leg.kind === "wait" && legs[i - 1]?.kind === "feet" ? i - 1 : i;
    if (legs[on].kind === "feet") walking(d, legs[on], steps[on]!, into + (on < i ? legs[on].secs : 0), units[on], turn);
    else if (leg.kind === "leap" && into < leg.secs) leaping(d, leg, into, units[i], turn);
    for (const at of lands) if (t >= at && t < at + LAND_S) addDelta(d, landing(t - at));
    if (leg.kind === "wait" && leg.secs >= 1) looksRound(d, into - REST_S, leg.secs - REST_S);
    if (leg.kind === "feet") {
      d.look = { x: 0.6 * Math.sign(turn || leg.dx), y: 0 };
      d.lookWeight = 0.75 * Math.min(1, Math.abs(turn) / TURNED);
    }
    return d;
  };
}

/**
 * Worlds: small 3D scenes made of flat discs, drawn as pixel art in front of a look
 * (docs/plans/splat-worlds.md). This file says what a world file holds, checks one before anything
 * is drawn from it, and loads one by its id.
 *
 * A `.lensworld` file is "LWLD", the length of its header, the header as JSON, then the discs. They
 * are stored column by column, and places as the step from the disc before, which packs to less than
 * half the size of disc by disc.
 *
 * One disc is 16 bytes: place (3 × 16 bits inside the header's box), the way it faces (2), size,
 * material, soft light, light from the Moon or Sun with its shadow, light from the two groups of
 * lamps (2), how it moves (see DISC) and where in that movement it starts.
 */
import { WORLDS_ON } from "../../../features";
import { isHex, type Vec3 } from "./color";

/** What a surface is made of, so a world can also take its colours from the look behind it. */
export const SURFACES = ["rock", "grass", "wall", "roof", "wood", "water", "light", "pine", "cloth", "bloom", "metal", "snow"] as const;
export type Surface = (typeof SURFACES)[number];

/**
 * How a disc moves (world-glsl.ts draws each of these). `part` and up are the world's moving parts (see
 * partOf), `burst` and up are discs that only show for a moment after something is touched.
 */
export const DISC = {
  still: 0,
  /** Bends in the wind, and away from the pointer. */
  sway: 1,
  /** Water going over an edge, along the way the disc faces. */
  fall: 2,
  smoke: 3,
  /** Drifts and blinks, and comes to the pointer. */
  firefly: 4,
  /** Water that catches the light. */
  glint: 5,
  rain: 6,
  /** Where rain lands. */
  ripple: 7,
  steam: 8,
  /** Snow, petals, leaves or ash, coming down through the whole world. */
  drift: 9,
  bubble: 10,
  spark: 11,
  flame: 12,
  /** Butterflies, bees and moths, which keep away from the pointer. */
  flutter: 13,
  /** Lights that take turns. */
  twinkle: 14,
  /** The sea. */
  wave: 15,
  part: 32,
  burst: 64,
  /** The parts that come after the first 32. */
  more: 128,
} as const;
const LAST_PLAIN_MOVE = DISC.wave;
/** The moving part a disc goes with, or null; and the number that says so in the disc. */
export const partOf = (moves: number): number | null => (moves >= DISC.more ? moves - DISC.more + 32 : moves >= DISC.part && moves < DISC.burst ? moves - DISC.part : null);
export const moveOf = (part: number): number => (part < 32 ? DISC.part + part : DISC.more + part - 32);
export const DISC_BYTES = 16;

export const WORLD_LIMITS = { bytes: 2.5 * 1024 * 1024, header: 64 * 1024, discs: 150_000, materials: 32, parts: 48, followers: 24, lamps: 8, bursts: 8, spots: 14, acts: 48 } as const;

export interface WorldMaterial {
  surface: Surface;
  /** How bright it is under the same light: 1 is plain. */
  gain: number;
  /** How much it shines by itself, 0..1. */
  glow: number;
  /** The group of lamps it belongs to, or -1 when it always shines. */
  group: -1 | 0 | 1;
  /** Smoke, foam and rain have no ink outline. */
  soft: boolean;
}

/** A lamp with a halo. Its light on the scene is already in the discs. */
export interface WorldLamp {
  at: Vec3;
  reach: number;
  group: 0 | 1;
  halo: number;
  /** The part that carries it: its halo goes along. */
  part?: number;
}

/** When a part that goes with somebody is there. */
const WHEN = ["goes", "stays", "home", "away", "called"] as const;

/** A piece that moves as one: it turns around a line, swings to and fro, or travels a little. */
export interface WorldPart {
  /** A point on the line it turns around, and the way that line runs. */
  pivot: Vec3;
  axis: Vec3;
  /** Turns in 20 seconds, in steps of a half; below 0 the other way around. Half a turn needs a loop of 40 seconds. */
  turns: number;
  /** How far it swings (radians) and travels each way, and how often in 20 seconds. */
  swing: number;
  move: Vec3;
  beats: number;
  /** Where in its swing it starts, in radians. */
  start: number;
  /** A clock's hand shows the real time: the hour hand or the minute hand. */
  hand: "hour" | "minute" | null;
  /** It is only there while something moves it, as a train that passes is. */
  away?: true;
  /** It turns to the pointer, as a head does: the way it looks by itself, and how far it can turn away from that (radians).
   *  With `upright` it turns round on its feet, as a whole person does, and doesn't see what is right behind it,
   *  unless `most` is π: that is a weathercock. */
  watch?: { front: Vec3; most: number; upright?: true };
  /** The follower that carries it (its place in the header's list), and when it is there: always, only while that
   *  one is on its way or stays where it is, while it is at home or away from there (a bird folds its wings when it
   *  sits, not when it hovers), or while somebody points. With `pace` it swings with the way gone instead of the
   *  time, this many radians a unit, as legs do, and with `leaps` as well it only ever goes up, one leap every half
   *  turn, as a hare does; with `rolls` it turns with it, as a ball does. */
  with?: { who: number; when?: (typeof WHEN)[number]; pace?: number; leaps?: true; rolls?: number };
  near?: WorldNear;
}

/** How a part answers what comes near it, without a touch: a piano's key goes down under the pointer, an owl
 *  in the dark opens its eyes. */
export interface WorldNear {
  /** From how far away it answers, as the eye sees it: how deep in the picture something is doesn't count.
   *  At half of that it has gone all the way. */
  reach: number;
  /** How far it turns (radians) and travels then, on top of everything else it does. */
  turn?: number;
  move?: Vec3;
  /** Its own swing and its own turning only run while something is near. */
  wakes?: true;
  /** It is only there while something is near, or only while nothing is. */
  when?: "near" | "far";
  /** How long it stays that way afterwards, in seconds. */
  stays?: number;
  /** It answers to these followers as well as to the pointer (their places in the header's list). */
  of?: number[];
  /** The place that something has to come near, when that isn't its pivot. */
  at?: Vec3;
  /** As it begins to answer it throws one of these bursts, moved by this much from where they were made. */
  throws?: { bursts: number[]; by: Vec3 };
}

/**
 * Somebody who comes to the pointer, or runs from it: a dog on its lawn, a fish in its pond, a lift in its
 * shaft, a mouse on the kitchen floor. Parts, spots and bursts can go along with it (world-follow.ts).
 */
export type WorldFollower = {
  /** Where it stood when the world was made, and the way it looked. It turns the way it goes; without a `front` it never turns, as a lift. */
  home: Vec3;
  front?: Vec3;
} & (
  | {
      /** Two corners of the box it stays in, and how far it goes in a second. */
      from: Vec3;
      to: Vec3;
      /** A box on a hill: it lies so much higher for every unit to the right of `from`, and for every unit towards the front. */
      slope?: [number, number];
      speed: number;
      /** Where it stops, seen from the place under the pointer, so that two don't stand in one place. */
      beside?: Vec3;
      /** The way it goes while nobody points: a closed line through these places, this many times in 20 seconds. */
      round?: { through: Vec3[]; laps: number };
      /** It stays on a line through these places, as a train on its rails: it goes along it to where it looks nearest
       *  to the pointer, backwards if that is shorter. `starts` says how far along it is at home. A `ring` is closed,
       *  and with `laps` it goes round it that many times in 20 seconds while nobody points. On a ring, somebody who
       *  goes `onward` backs up a step at most and otherwise goes on round, as dogs in front of a sledge. Between
       *  two lengths along it that are `hidden`, behind a castle for instance, it passes but never stops for the
       *  pointer. The box is only as large as the line. */
      rails?: { through: Vec3[]; starts?: number; ring?: true; laps?: number; onward?: true; hidden?: [number, number] };
      /** It never stands still, as a fish: it goes around the pointer this far away. */
      circles?: number;
      /** It stops at this many places only, spread evenly along its box, as a lift does. */
      stops?: number;
      /** It runs away once the pointer, or another one who leads, is this near. */
      shy?: { near: number; of?: number };
      /** While nobody points it goes for a stroll by itself, this many seconds from one to the next. */
      strolls?: number;
      /** In a row of worlds it goes along the whole line, from screen to screen. Every place of the row then lists the same one. */
      line?: true;
    }
  /** It goes after another one of the list, this far behind on the same way. */
  | { after: { who: number; gap: number } }
);

/** Discs thrown from one place when it is touched: a splash, sparks, petals, a puff of snow. */
export interface WorldBurst {
  /** How fast they leave along the way they face, how hard they fall (below 0 they rise), and for how long. */
  speed: number;
  gravity: number;
  seconds: number;
  /** Discs that start at the same time keep together, as the pixels of a heart do. */
  whole?: true;
  /** The follower it goes with, and where it is thrown from while that one is at home. */
  with?: { who: number; at: Vec3 };
}

/** What a touch moves: a part, or a follower with everything that goes with it. A follower turns around an
 *  upright line through its place, or around the line that goes through the point `through` in the direction
 *  `along`, both given as they were when the world was made. */
export type WorldMoves = { part: number } | { who: number; through?: Vec3; along?: Vec3 };

/** One thing that happens after a touch, `after` seconds later. With `late` it also waits until what
 *  passes gets to this screen, when a row of worlds runs across several. */
export type WorldAct = { after: number; late?: true } & (
  /** `steps` is for a flip: every touch takes it one further, and after the last one back to the start.
   *  `holds` is for a go: how many seconds longer it stays away before it comes back. */
  | ({ do: "swing" | "hop" | "spin" | "go" | "flip" | "pass"; turn: number; move: Vec3; seconds: number; steps?: number; holds?: number } & WorldMoves)
  | { do: "lamps"; group: 0 | 1 }
  /** The lamps of a group are out for a while, and come back on by themselves. */
  | { do: "dim"; group: 0 | 1; seconds: number }
  | { do: "burst"; burst: number }
  /** Parts that take each other's place, as the pages of a flip book: the first is there at the start, and
   *  every touch shows the next. A part is in one row only. */
  | { do: "show"; parts: number[] }
  /** One who comes to the pointer goes to this place instead, and stays there until the time is up. */
  | { do: "send"; who: number; to: Vec3; seconds: number }
);

/** Something in the world a person can touch. */
export interface WorldSpot {
  /** What a touch does, as a person would say it: "Ring the bell". */
  name: string;
  at: Vec3;
  /** Its other end, when a touch anywhere between the two counts: a track, a river. */
  to?: Vec3;
  /** How near a touch has to land. */
  reach: number;
  /** The follower it goes along with. */
  with?: number;
  acts: WorldAct[];
}

/** How the loose discs of a world move: how high they go, and how often in 20 seconds. */
export interface WorldAir {
  /** Falling water: how far it runs out, how far it drops, falls. */
  fall: Vec3;
  /** Snow, petals, leaves: how far they come down (below 0 they rise), how far they sway, how far the wind takes them, times. */
  drift: [number, number, number, number];
  /** How high smoke, steam, bubbles and sparks rise. */
  rise: [number, number, number, number];
  /** How high rain starts, and how high the sea's waves stand. */
  rain: number;
  wave: number;
}

export interface WorldHeader {
  v: 1;
  id: string;
  name: string;
  credit: string;
  licence: string;
  count: number;
  /** The first `still` discs never move. */
  still: number;
  /** The box places are measured in: its lowest corner and its size. */
  low: Vec3;
  size: Vec3;
  /** How many bits the file gives to a place along each side of that box. */
  bits: number;
  /** Radius of the largest disc a size byte can hold. */
  disc: number;
  materials: WorldMaterial[];
  lamps: WorldLamp[];
  parts: WorldPart[];
  followers?: WorldFollower[];
  bursts: WorldBurst[];
  spots: WorldSpot[];
  air: WorldAir;
  /** Where the Moon or the Sun stands. */
  key: Vec3;
  /** The side it was made to be seen from, and how far it may turn each way (radians). */
  view: { yaw: number; pitch: number; distance: number; target: Vec3; turn: number };
  /** What shows from there, one unit from the eye: left, bottom, right, top. */
  frame: [number, number, number, number];
  colours: Record<Surface, string>;
  /** The colour of its lamps, and the groups that are out until somebody switches them on. */
  lamp: string;
  out?: (0 | 1)[];
  /** The pointer's light is a torch here: how far it reaches. */
  torch?: number;
  /** The look it was made in front of, as a share code's state holds one (state.ts checks it), and the light that goes with it. */
  sky: Record<string, unknown> | null;
  light: "night" | "dusk" | "day";
}

export interface World {
  header: WorldHeader;
  /** Disc by disc, ready for the graphics card. */
  discs: Uint8Array;
}

// ── reading and writing ─────────────────────────────────────────────────────────────────────

const MAGIC = [0x4c, 0x57, 0x4c, 0x44]; // "LWLD"

/** Whole repeats of a movement in one loop, so a film's last frame meets its first. */
export const repeats = (in20: number, loop: number): number => (in20 === 0 ? 0 : Math.sign(in20) * Math.max(1, Math.round((Math.abs(in20) * loop) / 20)));

/** True when an act takes something in at one end of a world and out at the other, as a train goes. On a
 *  line it then goes on to the next screen. What only crosses a part of the world, on a belt, stays here. */
export const crosses = (act: WorldAct, { size }: WorldHeader): act is Extract<WorldAct, { part: number }> => act.do === "pass" && Math.abs(act.move[0]) * 2 > size[0];

const isNum = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
const isVec = (v: unknown, n: number, max = 100): v is number[] => Array.isArray(v) && v.length === n && v.every((x) => isNum(x, -max, max));
const isPlace = (v: unknown): v is Vec3 => isVec(v, 3);
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;
const isCount = (v: unknown, max: number): v is number => isNum(v, 0, max) && Number.isInteger(v);
const isList = (v: unknown, max: number): v is unknown[] => Array.isArray(v) && v.length <= max;

function isAct(a: WorldAct, h: WorldHeader): boolean {
  if (!a || !isNum(a.after, 0, 20) || ![undefined, true].includes(a.late)) return false;
  if (a.do === "lamps") return a.group === 0 || a.group === 1;
  if (a.do === "dim") return (a.group === 0 || a.group === 1) && isNum(a.seconds, 0.05, 30);
  if (a.do === "burst") return isCount(a.burst, h.bursts.length - 1);
  if (a.do === "show") return isList(a.parts, 12) && a.parts.length > 1 && a.parts.every((p, i) => isCount(p, h.parts.length - 1) && a.parts.indexOf(p) === i);
  const followers = h.followers ?? [];
  if (a.do === "send") return isCount(a.who, followers.length - 1) && !("after" in followers[a.who]) && isPlace(a.to) && isNum(a.seconds, 0.05, 30);
  if (a.steps !== undefined && !(a.do === "flip" && isCount(a.steps, 12) && a.steps > 1)) return false;
  if (a.holds !== undefined && !(a.do === "go" && isNum(a.holds, 0.05, 30))) return false;
  const moves = "part" in a ? isCount(a.part, h.parts.length - 1) : isCount(a.who, followers.length - 1) && a.do !== "pass" && isPlace(a.through ?? h.key) && isVec(a.along ?? h.key, 3, 1.001);
  return ["swing", "hop", "spin", "go", "flip", "pass"].includes(a.do) && moves && isNum(a.turn, -130, 130) && isVec(a.move, 3) && isNum(a.seconds, 0.05, 30);
}

const isRails = ({ through, starts, ring, laps, onward, hidden }: NonNullable<Extract<WorldFollower, { speed: number }>["rails"]>): boolean =>
  isList(through, 24) && through.length > (ring ? 2 : 1) && through.every(isPlace) && isNum(starts ?? 0, 0, 100) && [undefined, true].includes(ring) && (laps === undefined || (!!ring && isCount(laps, 20))) && (onward === undefined || (!!ring && onward === true)) &&
  (hidden === undefined || (isList(hidden, 2) && isNum(hidden[0], 0, 100) && isNum(hidden[1], hidden[0], 100)));

/** Whoever leads is earlier in the list than those who go after it or run from it, and what never stands still has a round to go. */
function isFollower(f: WorldFollower, at: number, all: WorldFollower[]): boolean {
  if (!f || !isPlace(f.home) || (f.front !== undefined && !isVec(f.front, 3, 1.001))) return false;
  if ("after" in f) return !!f.after && isCount(f.after.who, at - 1) && !("after" in all[f.after.who]) && isNum(f.after.gap, 0, 20);
  if (!isPlace(f.from) || !isPlace(f.to) || !isNum(f.speed, 0.05, 100) || (f.beside !== undefined && !isPlace(f.beside))) return false;
  if (f.round !== undefined && !(isList(f.round?.through, 24) && f.round.through.length > 2 && f.round.through.every(isPlace) && isCount(f.round.laps, 20) && f.round.laps > 0)) return false;
  if (f.stops !== undefined && !(isCount(f.stops, 24) && f.stops > 1)) return false;
  if (f.shy !== undefined && !(isNum(f.shy?.near, 0.05, 10) && !f.circles && (f.shy.of === undefined || (isCount(f.shy.of, at - 1) && !("after" in all[f.shy.of]))))) return false;
  // What has a round is never at home, so it can't leave from there.
  if (f.strolls !== undefined && !(isNum(f.strolls, 5, 600) && !f.round)) return false;
  if (f.slope !== undefined && !isVec(f.slope, 2, 4)) return false;
  if (f.rails !== undefined && !(isRails(f.rails) && [f.beside, f.round, f.circles, f.stops, f.shy, f.strolls, f.line, f.slope].every((v) => v === undefined))) return false;
  // A hill as long as several screens would end in the sky.
  if (f.line !== undefined && !(f.line === true && !f.round && !f.stops && !f.slope && f.from[0] <= f.to[0])) return false;
  return f.circles === undefined || (isNum(f.circles, 0.05, 10) && !!f.round);
}

function isNear({ reach, turn = 0, move = [0, 0, 0], wakes, when, stays = 0, of, at = [0, 0, 0], throws }: WorldNear, followers: WorldFollower[], bursts: WorldBurst[]): boolean {
  const some = (v: unknown, all: unknown[]) => isList(v, all.length) && v.length > 0 && v.every((k) => isCount(k, all.length - 1));
  if ((of !== undefined && !some(of, followers)) || (throws !== undefined && !(throws && some(throws.bursts, bursts) && isPlace(throws.by)))) return false;
  return isNum(reach, 0.02, 20) && isNum(turn, -7, 7) && isPlace(move) && isPlace(at) && isNum(stays, 0, 60) && [undefined, true].includes(wakes) && [undefined, "near", "far"].includes(when);
}

/** World ids are short and plain, because a share code can carry one from anywhere. */
export const isWorldId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(v);

/** What is wrong with a header, or null when it can be drawn. */
function headerFault(h: WorldHeader): string | null {
  if (!h || typeof h !== "object" || h.v !== 1) return "made for another version of Lens";
  if (!isWorldId(h.id) || !isText(h.name, 48) || !isText(h.credit, 120) || !isText(h.licence, 60)) return "its name, credit or licence is missing";
  if (!isCount(h.count, WORLD_LIMITS.discs) || h.count < 1) return `it has more than ${WORLD_LIMITS.discs} discs, or none`;
  if (!isCount(h.still, h.count)) return "its count of still discs is wrong";
  if (!isVec(h.low, 3) || !isVec(h.size, 3) || h.size.some((v) => v <= 0) || !isNum(h.disc, 0.001, 2)) return "its box is wrong";
  if (!isCount(h.bits, 16) || h.bits < 6) return "its places are stored in a way Lens doesn't know";
  if (!isList(h.materials, WORLD_LIMITS.materials) || h.materials.length < 1) return "its materials are wrong";
  for (const m of h.materials) {
    if (!m || !SURFACES.includes(m.surface) || !isNum(m.gain, 0, 4) || !isNum(m.glow, 0, 1) || ![-1, 0, 1].includes(m.group) || typeof m.soft !== "boolean") return "a material is wrong";
  }
  const followers = h.followers ?? [];
  if (!isList(followers, WORLD_LIMITS.followers) || !followers.every(isFollower)) return "who comes to the pointer is wrong";
  const isWho = (v: unknown): v is number => isCount(v, followers.length - 1);
  if (!isList(h.parts, WORLD_LIMITS.parts)) return "its moving parts are wrong";
  for (const p of h.parts) {
    if (!p || !isVec(p.pivot, 3) || !isVec(p.axis, 3, 1.001) || !isVec(p.move, 3) || !isNum(p.swing, -7, 7) || !isNum(p.start, -10, 10)) return "a moving part is wrong";
    if (!isNum(p.turns, -40, 40) || !Number.isInteger(p.turns * 2) || !isCount(p.beats, 40) || ![null, "hour", "minute"].includes(p.hand) || ![undefined, true].includes(p.away)) return "a moving part is wrong";
    if (p.watch !== undefined && !(isVec(p.watch?.front, 3, 1.001) && isNum(p.watch.most, 0, Math.PI) && (p.watch.upright === undefined || p.watch.upright === true))) return "a moving part is wrong";
    if (p.with !== undefined && !(isWho(p.with?.who) && [undefined, ...WHEN].includes(p.with.when) && isNum(p.with.pace ?? 0, 0, 100) && (p.with.leaps === undefined || (p.with.leaps === true && !!p.with.pace)) && isNum(p.with.rolls ?? 0, -100, 100))) return "a moving part is wrong";
  }
  if (!isList(h.lamps, WORLD_LIMITS.lamps)) return "its lamps are wrong";
  for (const l of h.lamps) if (!l || !isVec(l.at, 3) || !isNum(l.reach, 0, 20) || ![0, 1].includes(l.group) || !isNum(l.halo, 0, 2) || (l.part !== undefined && !isCount(l.part, h.parts.length - 1))) return "a lamp is wrong";
  if (!isList(h.bursts, WORLD_LIMITS.bursts)) return "its bursts are wrong";
  for (const b of h.bursts) if (!b || !isNum(b.speed, 0, 40) || !isNum(b.gravity, -40, 40) || !isNum(b.seconds, 0.1, 10) || ![undefined, true].includes(b.whole) || (b.with !== undefined && !(isWho(b.with?.who) && isPlace(b.with.at)))) return "a burst is wrong";
  if (h.parts.some(({ near }) => near !== undefined && !(near && isNear(near, followers, h.bursts)))) return "a moving part is wrong";
  if (!isList(h.spots, WORLD_LIMITS.spots)) return "the things to touch are wrong";
  for (const s of h.spots) {
    if (!s || !isText(s.name, 40) || !isVec(s.at, 3) || (s.to !== undefined && !isVec(s.to, 3)) || !isNum(s.reach, 0.01, 20) || (s.with !== undefined && !isWho(s.with)) || !isList(s.acts, WORLD_LIMITS.acts) || !s.acts.length) return "something to touch is wrong";
    if (s.acts.some((a) => !isAct(a, h))) return "what a touch does is wrong";
  }
  const air = h.air;
  if (!air || !isVec(air.fall, 3) || !isVec(air.drift, 4) || !isVec(air.rise, 4) || !isNum(air.rain, 0, 40) || !isNum(air.wave, 0, 2)) return "its air or water is wrong";
  if (!isVec(h.key, 3, 1.001)) return "its light is wrong";
  const v = h.view;
  if (!v || !isNum(v.yaw, -7, 7) || !isNum(v.pitch, -1.5, 1.5) || !isNum(v.distance, 1, 200) || !isVec(v.target, 3) || !isNum(v.turn, 0, Math.PI)) return "its view is wrong";
  if (!isVec(h.frame, 4, 10) || h.frame[2] - h.frame[0] < 0.01 || h.frame[3] - h.frame[1] < 0.01) return "its frame is wrong";
  if (!h.colours || SURFACES.some((s) => !isHex(h.colours[s]))) return "its colours are wrong";
  if (!isHex(h.lamp) || !["night", "dusk", "day"].includes(h.light) || !isNum(h.torch ?? 1, 0.5, 6)) return "its lamps or its light are wrong";
  if (!isList(h.out ?? [], 2) || h.out?.some((g) => g !== 0 && g !== 1)) return "its lamps or its light are wrong";
  if (h.sky !== null && (typeof h.sky !== "object" || Array.isArray(h.sky))) return "its sky is wrong";
  return null;
}

/** Reads a world file. Throws, saying why, when it can't be drawn safely. */
export function readWorld(file: ArrayBuffer): World {
  const refuse: (why: string) => never = (why) => {
    throw new Error(`Not a world Lens can draw: ${why}.`);
  };
  if (file.byteLength > WORLD_LIMITS.bytes) refuse("the file is too large");
  const bytes = new Uint8Array(file);
  // Lens Live's page server answers a missing file with a web page, so the first four bytes matter.
  if (file.byteLength < 8 || MAGIC.some((b, i) => bytes[i] !== b)) refuse("the file isn't a world");
  const headerBytes = new DataView(file).getUint32(4, true);
  if (headerBytes > WORLD_LIMITS.header || 8 + headerBytes > file.byteLength) refuse("its header is cut off");
  let header: WorldHeader;
  try {
    header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + headerBytes))) as WorldHeader;
  } catch {
    return refuse("its header can't be read");
  }
  const fault = headerFault(header);
  if (fault) refuse(fault);
  const { count, still, materials, parts, bursts } = header;
  if (8 + headerBytes + count * DISC_BYTES !== file.byteLength) refuse("its length doesn't match its header");

  const columns = bytes.subarray(8 + headerBytes);
  const material = columns.subarray(9 * count, 10 * count);
  const moves = columns.subarray(14 * count, 15 * count);
  for (let i = 0; i < count; i++) {
    if (material[i] >= materials.length) refuse("a disc has a material it doesn't list");
    const m = moves[i];
    const listed = i < still ? m === DISC.still : m <= LAST_PLAIN_MOVE || (partOf(m) ?? parts.length) < parts.length || (m >= DISC.burst && m < DISC.burst + bursts.length);
    if (!listed) refuse("a disc moves in a way it doesn't list");
  }
  const discs = new Uint8Array(count * DISC_BYTES);
  const places = new DataView(discs.buffer);
  const step = 65535 / (2 ** header.bits - 1);
  for (let k = 0; k < 6; k += 2) {
    for (let i = 0, v = 0; i < count; i++) {
      const moved = columns[k * count + i] | (columns[(k + 1) * count + i] << 8);
      v += (moved >> 1) ^ -(moved & 1);
      places.setUint16(i * DISC_BYTES + k, Math.round(v * step), true);
    }
  }
  for (let k = 6; k < DISC_BYTES; k++) for (let i = 0; i < count; i++) discs[i * DISC_BYTES + k] = columns[k * count + i];
  return { header, discs };
}

/** The file for a world. `readWorld` gives the same world back. */
export function writeWorld({ header, discs }: World): ArrayBuffer {
  const count = discs.length / DISC_BYTES;
  const text = new TextEncoder().encode(JSON.stringify({ ...header, count }));
  const from = 8 + text.length;
  const out = new Uint8Array(from + discs.length);
  out.set(MAGIC);
  new DataView(out.buffer).setUint32(4, text.length, true);
  out.set(text, 8);
  const places = new DataView(discs.buffer, discs.byteOffset, discs.byteLength);
  const step = 65535 / (2 ** header.bits - 1);
  for (let k = 0; k < 6; k += 2) {
    for (let i = 0, last = 0; i < count; i++) {
      const v = Math.round(places.getUint16(i * DISC_BYTES + k, true) / step);
      // The sign goes into the lowest bit, so a small step either way is a small number.
      const moved = ((v - last) << 1) ^ ((v - last) >> 31);
      last = v;
      out[from + k * count + i] = moved & 255;
      out[from + (k + 1) * count + i] = moved >> 8;
    }
  }
  for (let k = 6; k < DISC_BYTES; k++) for (let i = 0; i < count; i++) out[from + k * count + i] = discs[i * DISC_BYTES + k];
  return out.buffer;
}

// ── loading ─────────────────────────────────────────────────────────────────────────────────

/** The worlds that come with Lens, in the order the Lab shows them. Rain and snow can reach the ones that
 *  are `open` to the sky (world-weather.ts). Worlds of one `row` go on from screen to screen, in the
 *  order they have here; after the last comes the first again (world-look.ts). */
export const WORLDS: readonly { id: string; name: string; kind: WorldKind; open?: true; row?: string }[] = [
  { id: "snow-pass", name: "Snow pass", kind: "Across screens", open: true, row: "railway" },
  { id: "viaduct", name: "Stone viaduct", kind: "Across screens", open: true, row: "railway" },
  { id: "grand-station", name: "Grand station", kind: "Across screens", open: true, row: "railway" },
  { id: "kelp-forest", name: "Kelp forest", kind: "Across screens", row: "sea-floor" },
  { id: "sunken-galleon", name: "Sunken galleon", kind: "Across screens", row: "sea-floor" },
  { id: "sea-floor-station", name: "Sea floor station", kind: "Across screens", row: "sea-floor" },
  { id: "book-town", name: "Book town", kind: "Across screens", row: "shelf" },
  { id: "potted-jungle", name: "Potted jungle", kind: "Across screens", row: "shelf" },
  { id: "toy-shelf", name: "Toy shelf", kind: "Across screens", row: "shelf" },
  { id: "noodle-alley", name: "Noodle alley", kind: "Across screens", open: true, row: "street" },
  { id: "arcade-corner", name: "Arcade corner", kind: "Across screens", open: true, row: "street" },
  { id: "capsule-hotel", name: "Capsule hotel", kind: "Across screens", open: true, row: "street" },
  { id: "robot-garage", name: "Robot garage", kind: "Across screens", open: true, row: "street" },
  { id: "beaver-dam", name: "Beaver dam", kind: "Across screens", row: "river", open: true },
  { id: "frog-opera", name: "Frog opera", kind: "Across screens", row: "river", open: true },
  { id: "owl-post", name: "Owl post office", kind: "Across screens", row: "river", open: true },
  { id: "doughnut-station", name: "Doughnut station", kind: "Across screens", row: "star-lane" },
  { id: "milky-farm", name: "Milky farm", kind: "Across screens", row: "star-lane" },
  { id: "star-harbour", name: "Star harbour", kind: "Across screens", row: "star-lane" },
  { id: "lighthouse", name: "Lighthouse", kind: "Sea", open: true },
  { id: "coral-reef", name: "Coral reef", kind: "Sea" },
  { id: "storm-ship", name: "Ship in a storm", kind: "Sea", open: true },
  { id: "penguin-bay", name: "Penguin bay", kind: "Sea", open: true },
  { id: "volcano", name: "Volcano", kind: "Sea", open: true },
  { id: "fishing-harbour", name: "Fishing harbour", kind: "Sea", open: true },
  { id: "deep-sea", name: "Deep sea", kind: "Sea" },
  { id: "pirate-cove", name: "Pirate cove", kind: "Sea", open: true },
  { id: "viking-fjord", name: "Longship fjord", kind: "Sea", open: true },
  { id: "sandcastle", name: "Sandcastle", kind: "Sea", open: true },
  { id: "big-wave", name: "Big wave", kind: "Sea", open: true },
  { id: "submarine", name: "Inside the submarine", kind: "Sea" },
  { id: "sunken-city", name: "Sunken city", kind: "Sea" },
  { id: "castaway", name: "Castaway", kind: "Sea", open: true },
  { id: "icebreaker", name: "Icebreaker", kind: "Sea", open: true },
  { id: "old-map", name: "Old sea map", kind: "Sea" },
  { id: "windmill", name: "Windmill", kind: "Country", open: true },
  { id: "snow-cabin", name: "Snowed-in cabin", kind: "Country", open: true },
  { id: "blossom-shrine", name: "Blossom shrine", kind: "Country", open: true },
  { id: "night-train", name: "Night train", kind: "Country", open: true },
  { id: "oasis", name: "Oasis", kind: "Country", open: true },
  { id: "zen-garden", name: "Zen garden", kind: "Country", open: true },
  { id: "balloon-rise", name: "Hot-air balloons", kind: "Country", open: true },
  { id: "treehouse", name: "Treehouse", kind: "Country", open: true },
  { id: "ski-slope", name: "Ski slope", kind: "Country", open: true },
  { id: "desert-diner", name: "Desert diner", kind: "Country", open: true },
  { id: "hot-spring", name: "Hot spring", kind: "Country", open: true },
  { id: "christmas-eve", name: "Christmas Eve", kind: "Country", open: true },
  { id: "mini-golf", name: "Mini golf", kind: "Country", open: true },
  { id: "savanna", name: "Savanna waterhole", kind: "Country", open: true },
  { id: "rice-terraces", name: "Rice terraces", kind: "Country", open: true },
  { id: "bee-garden", name: "Bee garden", kind: "Country", open: true },
  { id: "pyramid", name: "Pyramid", kind: "Country", open: true },
  { id: "lake-camp", name: "Camp by the lake", kind: "Country", open: true },
  { id: "bamboo-grove", name: "Bamboo grove", kind: "Country", open: true },
  { id: "pumpkin-farm", name: "Pumpkin farm", kind: "Country", open: true },
  { id: "ant-hill", name: "Ant hill", kind: "Country", open: true },
  { id: "garden-pond", name: "Garden pond", kind: "Country", open: true },
  { id: "peacock-palace", name: "Peacock palace", kind: "Country", open: true },
  { id: "loch-monster", name: "Loch monster", kind: "Country", open: true },
  { id: "hedge-maze", name: "Hedge maze", kind: "Country", open: true },
  { id: "midnight-swamp", name: "Midnight swamp", kind: "Country", open: true },
  { id: "meerkat-town", name: "Meerkat town", kind: "Country", open: true },
  { id: "dog-park", name: "Dog park", kind: "Country", open: true },
  { id: "koi-pond", name: "Koi pond", kind: "Country", open: true },
  { id: "farmyard", name: "Farmyard", kind: "Country", open: true },
  { id: "sheepdog", name: "Sheepdog", kind: "Country", open: true },
  { id: "sunflower-field", name: "Sunflower field", kind: "Country", open: true },
  { id: "painted-cave", name: "Painted cave", kind: "Country" },
  { id: "ink-mountains", name: "Ink mountains", kind: "Country" },
  { id: "owl-wood", name: "Owl wood", kind: "Country", open: true },
  { id: "wild-geese", name: "Wild geese", kind: "Country", open: true },
  { id: "food-stall", name: "Food stall", kind: "Town", open: true },
  { id: "clock-tower", name: "Clock tower", kind: "Town", open: true },
  { id: "corner-cafe", name: "Corner café", kind: "Town", open: true },
  { id: "neon-block", name: "Neon block", kind: "Town", open: true },
  { id: "fairground", name: "Fairground", kind: "Town", open: true },
  { id: "holiday-market", name: "Holiday market", kind: "Town", open: true },
  { id: "rooftop-court", name: "Rooftop court", kind: "Town", open: true },
  { id: "pool-day", name: "Pool day", kind: "Town", open: true },
  { id: "on-stage", name: "On stage", kind: "Town", open: true },
  { id: "old-arcade", name: "Old arcade", kind: "Town" },
  { id: "circus", name: "Circus", kind: "Town" },
  { id: "roller-coaster", name: "Roller coaster", kind: "Town", open: true },
  { id: "sushi-bar", name: "Sushi bar", kind: "Town" },
  { id: "bowling", name: "Bowling night", kind: "Town" },
  { id: "penalty-kick", name: "Penalty kick", kind: "Town", open: true },
  { id: "building-site", name: "Building site", kind: "Town", open: true },
  { id: "fire-station", name: "Fire station", kind: "Town", open: true },
  { id: "western-town", name: "Western town", kind: "Town", open: true },
  { id: "metro-station", name: "Metro station", kind: "Town" },
  { id: "bookshop-rain", name: "Bookshop in the rain", kind: "Town", open: true },
  { id: "puppet-theatre", name: "Puppet theatre", kind: "Town", open: true },
  { id: "little-airport", name: "Little airport", kind: "Town", open: true },
  { id: "drive-in", name: "Drive-in cinema", kind: "Town", open: true },
  { id: "skate-park", name: "Skate park", kind: "Town", open: true },
  { id: "canal-city", name: "Canal city", kind: "Town", open: true },
  { id: "claw-machine", name: "Claw machine", kind: "Town" },
  { id: "ice-rink", name: "Ice rink", kind: "Town", open: true },
  { id: "tailors-shop", name: "Tailor's shop", kind: "Town" },
  { id: "clock-shop", name: "Clockmaker's shop", kind: "Town" },
  { id: "jazz-club", name: "Jazz club", kind: "Town" },
  { id: "dragon-dance", name: "Dragon dance", kind: "Town", open: true },
  { id: "orchestra", name: "Orchestra", kind: "Town" },
  { id: "hill-tram", name: "Hill tram", kind: "Town", open: true },
  { id: "museum", name: "Museum after hours", kind: "Town" },
  { id: "grand-hotel", name: "Grand hotel", kind: "Town", open: true },
  { id: "marigold-night", name: "Night of the marigolds", kind: "Town", open: true },
  { id: "kitten-city", name: "Kitten in the city", kind: "Town", open: true },
  { id: "blueprint", name: "Blueprint", kind: "Town" },
  { id: "neon-yard", name: "Neon sign yard", kind: "Town", open: true },
  { id: "stained-glass", name: "Stained glass", kind: "Town" },
  { id: "night-bedroom", name: "Night bedroom", kind: "Home" },
  { id: "greenhouse", name: "Greenhouse", kind: "Home" },
  { id: "snow-globe", name: "Snow globe", kind: "Home" },
  { id: "chess-night", name: "Chess with the cat", kind: "Home" },
  { id: "record-player", name: "Record player", kind: "Home" },
  { id: "breakfast", name: "Breakfast", kind: "Home" },
  { id: "fish-tank", name: "Fish tank", kind: "Home" },
  { id: "pinball", name: "Pinball", kind: "Home" },
  { id: "marble-run", name: "Marble run", kind: "Home" },
  { id: "race-track", name: "Toy race track", kind: "Home" },
  { id: "old-computer", name: "Old computer", kind: "Home" },
  { id: "ship-in-bottle", name: "Ship in a bottle", kind: "Home" },
  { id: "handheld-game", name: "Handheld game", kind: "Home" },
  { id: "bonsai", name: "Bonsai", kind: "Home" },
  { id: "music-box", name: "Music box", kind: "Home" },
  { id: "bathtub", name: "Bath time", kind: "Home" },
  { id: "dolls-house", name: "Doll's house", kind: "Home" },
  { id: "toy-train", name: "Toy train", kind: "Home" },
  { id: "pop-up-book", name: "Pop-up book", kind: "Home" },
  { id: "under-the-bed", name: "Under the bed", kind: "Home" },
  { id: "ramen-bath", name: "Ramen baths", kind: "Home" },
  { id: "cat-cafe", name: "Cat café", kind: "Home" },
  { id: "kittens-at-play", name: "Kittens at play", kind: "Home" },
  { id: "midnight-kitchen", name: "Midnight kitchen", kind: "Home" },
  { id: "blue-china", name: "Blue china", kind: "Home" },
  { id: "knitted-village", name: "Knitted village", kind: "Home" },
  { id: "folded-paper", name: "Folded paper", kind: "Home" },
  { id: "cat-piano", name: "Cat on the piano", kind: "Home" },
  { id: "chain-reaction", name: "Chain reaction", kind: "Home" },
  { id: "house-of-cards", name: "House of cards", kind: "Home" },
  { id: "dragon-keep", name: "Dragon keep", kind: "Fantasy", open: true },
  { id: "mushroom-hollow", name: "Mushroom hollow", kind: "Fantasy", open: true },
  { id: "crystal-cave", name: "Crystal cave", kind: "Fantasy" },
  { id: "haunted-house", name: "Haunted house", kind: "Fantasy", open: true },
  { id: "dino-valley", name: "Dinosaur valley", kind: "Fantasy", open: true },
  { id: "sky-whale", name: "Sky whale", kind: "Fantasy", open: true },
  { id: "wizard-study", name: "Wizard's study", kind: "Fantasy" },
  { id: "jungle-temple", name: "Jungle temple", kind: "Fantasy", open: true },
  { id: "candy-land", name: "Candy land", kind: "Fantasy", open: true },
  { id: "robot-workshop", name: "Robot workshop", kind: "Fantasy" },
  { id: "cloud-castle", name: "Castle in the clouds", kind: "Fantasy", open: true },
  { id: "gem-mine", name: "Gem mine", kind: "Fantasy" },
  { id: "witch-hut", name: "Hut on chicken legs", kind: "Fantasy", open: true },
  { id: "airship-dock", name: "Airship dock", kind: "Fantasy", open: true },
  { id: "mountain-forge", name: "Mountain forge", kind: "Fantasy", open: true },
  { id: "knights-tournament", name: "Knights' tournament", kind: "Fantasy", open: true },
  { id: "mouse-bakery", name: "Mouse bakery", kind: "Fantasy" },
  { id: "mad-lab", name: "Monster lab", kind: "Fantasy" },
  { id: "ice-castle", name: "Ice castle", kind: "Fantasy", open: true },
  { id: "four-seasons", name: "Four seasons", kind: "Fantasy" },
  { id: "phoenix-nest", name: "Phoenix's nest", kind: "Fantasy" },
  { id: "beanstalk", name: "Beanstalk", kind: "Fantasy", open: true },
  { id: "weather-factory", name: "Weather factory", kind: "Fantasy", open: true },
  { id: "haunted-gallery", name: "Haunted gallery", kind: "Fantasy" },
  { id: "sky-dragon", name: "Sky dragon", kind: "Fantasy", open: true },
  { id: "circuit-city", name: "Circuit city", kind: "Fantasy" },
  { id: "comic-page", name: "Comic page", kind: "Fantasy" },
  { id: "knight-and-snail", name: "Knight and snail", kind: "Fantasy" },
  { id: "observatory", name: "Observatory", kind: "Space", open: true },
  { id: "moon-base", name: "Moon base", kind: "Space" },
  { id: "space-station", name: "Space station", kind: "Space" },
  { id: "ufo-farm", name: "Visitors at the farm", kind: "Space", open: true },
  { id: "planet-drive", name: "Neon planet", kind: "Space" },
  { id: "planet-model", name: "Planet model", kind: "Space" },
  { id: "mars-rover", name: "Mars rover", kind: "Space" },
  { id: "alien-garden", name: "Alien garden", kind: "Space", open: true },
  { id: "black-hole", name: "Black hole", kind: "Space" },
  { id: "rocket-pad", name: "Launch day", kind: "Space", open: true },
  { id: "star-factory", name: "Star factory", kind: "Space" },
  { id: "tiny-planets", name: "Tiny planets", kind: "Space" },
  { id: "comet-village", name: "Comet village", kind: "Space" },
  { id: "cheese-moon", name: "Cheese moon", kind: "Space" },
  { id: "saucer-wash", name: "Saucer wash", kind: "Space" },
  { id: "star-defender", name: "Star defender", kind: "Space" },
  { id: "star-pictures", name: "Star pictures", kind: "Space", open: true },
  { id: "star-listeners", name: "Listening to the stars", kind: "Space" },
];
export const WORLD_KINDS = ["Across screens", "Sea", "Country", "Town", "Home", "Fantasy", "Space"] as const;
export type WorldKind = (typeof WORLD_KINDS)[number];

export const worldUrl = (id: string) => `/worlds/${id}.lensworld`;
/** A small picture of a world on its own sky, for the Lab's tiles. */
export const worldPicture = (id: string) => `/worlds/${id}.webp`;

/** How long a file may take, and how long after a failure it is tried again. */
const GIVE_UP_MS = 10_000;
const RETRY_MS = 30_000;

/** A world, null when it can't be had, and nothing while its file is on the way. */
type Known = { world: World | null | undefined; asked: Promise<World | null>; failedAt: number };
const known = new Map<string, Known>();

/** What is known about a world now: the world, null when this Lens doesn't have it, undefined while it loads or was never asked for. */
export function worldNow(id: string): World | null | undefined {
  return known.get(id)?.world;
}

/**
 * Loads a world once and keeps it. Never fails: a file that is missing or broken gives null, and the
 * look is then drawn without a world. Worlds are off in builds until they are finished
 * (src/features.ts, WORLDS_ON), and every world is then one this Lens doesn't have.
 */
export function loadWorld(id: string): Promise<World | null> {
  const had = known.get(id);
  if (had && (had.world !== null || !had.failedAt || Date.now() - had.failedAt < RETRY_MS)) return had.asked;
  const entry: Known = { world: had?.world, asked: Promise.resolve(null), failedAt: 0 };
  known.set(id, entry);
  if (!WORLDS_ON || !WORLDS.some((w) => w.id === id)) {
    entry.world = null;
    return entry.asked;
  }
  entry.asked = (async () => {
    try {
      const res = await fetch(worldUrl(id), { signal: AbortSignal.timeout(GIVE_UP_MS) });
      if (!res.ok) throw new Error(`The file for "${id}" isn't there (${res.status}).`);
      const world = readWorld(await res.arrayBuffer());
      if (world.header.id !== id) throw new Error(`The file for "${id}" holds "${world.header.id}".`);
      entry.world = world;
    } catch (e) {
      entry.world = null;
      entry.failedAt = Date.now();
      console.warn("[backdrop] world:", e);
    }
    return entry.world;
  })();
  return entry.asked;
}

/** Lets go of all worlds but these. One that is asked for later is loaded again. */
export function keepOnly(...ids: string[]): void {
  for (const id of known.keys()) if (!ids.includes(id)) known.delete(id);
}

/** Puts a world in place without a file (tests, and the tool that makes them). */
export function keepWorld(world: World): void {
  known.set(world.header.id, { world, asked: Promise.resolve(world), failedAt: 0 });
}

/** Waits until a state's world can be drawn, or is known not to be there. For exports, which draw once. */
export async function worldReady(s: { world?: { id: string } | null }): Promise<void> {
  if (s.world) await loadWorld(s.world.id);
}

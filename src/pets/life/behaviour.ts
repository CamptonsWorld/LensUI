// Lens Pets: the pet's state machine (docs/plans/pets.md §5). A pure step function in the style of
// src/arcade/games.ts: seeded random, no DOM, so every rule is tested without a canvas. Shimeji-style weighted
// intents, bounded by the presence level, with Lens Magic's state layered on top. Times are ms, distances logical px.
import type { MagicPresence, PetPersonality, PetPose, PetWorld } from "../types";
import { magicPose, ONE_SHOT_MS } from "./magicLink";
import { AWAY_MS, type EffectiveLevel } from "./visibility";
import { type Box, clampToDisplay, DEFAULT_BOX, type Floor, floorAt, landing, nearestHome, wallAt } from "./world";

export type Intent =
  | "idle" | "blink" | "look" | "sit" | "sleep"
  | "shuffle" | "stepAside" | "walk" | "perch" | "jumpDown" | "follow"
  | "run" | "chase" | "climb" | "hop";

export interface PetState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  pose: PetPose;
  /** ms in the current pose; 0 on every pose change. */
  poseT: number;
  frame: number;
  /** ms into the current frame. */
  frameT: number;
  intent: Intent;
  /** ms left before the next pick (or before a move gives up). */
  intentT: number;
  targetX: number | null;
  onFloor: boolean;
  held: boolean;
  climbing: boolean;
  asleep: boolean;
  /** 0..1, drifts back to 0.5. Petting and finished work lift it, errors lower it; low mood sits more. */
  mood: number;
  /** A short reaction that plays once (land, happy, oops, wave, petted). */
  oneShot: { pose: PetPose; left: number } | null;
  /** presence.at of the last done/error reacted to, so each plays once. */
  magicAt: number;
}

/** Per-pose frame holds from the art engine: one duration for every frame, or a list (its length is the loop). */
export type FrameTable = Partial<Record<PetPose, number | readonly number[]>>;
export type Rng = () => number;

export interface StepInputs {
  dt: number;
  /** The effective level from effectiveLevel(); "off" and "hidden" freeze the pet. */
  level: EffectiveLevel;
  world: PetWorld;
  pointer: { x: number; y: number; down: boolean } | null;
  /** How long the pointer has been near the pet; fly-bys under 150 ms are ignored. */
  pointerNearMs: number;
  magic: MagicPresence | null;
  personality: PetPersonality;
  idleMs: number;
  petted: boolean;
  dragTo?: { x: number; y: number } | null;
  released?: boolean;
  /** Wall clock (same clock as MagicPresence.at). Defaults to magic.at, i.e. presence is fresh. */
  now?: number;
  box?: Box;
  frameMs?: FrameTable;
}

export const PHYS = {
  gravity: 0.0025, // px/ms², ~2500 px/s²
  maxFall: 1.4,
  walk: 0.04,
  run: 0.11,
  shuffle: 0.03,
  aside: 0.09,
  climb: 0.03,
} as const;
export const PASSIVE_RADIUS = 60;
export const NEAR_PX = 40;
export const DEFAULT_FRAME_MS = 150;
const LAND_MS = 160;
const WAVE_MS = 1200;
const PETTED_MS = 900;

export function petRng(seed: number): Rng {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export function newPetState(world: PetWorld, box: Box = DEFAULT_BOX): PetState {
  const h = nearestHome(world, box);
  return {
    x: h.x, y: h.y, vx: 0, vy: 0, facing: -1, pose: "idle", poseT: 0, frame: 0, frameT: 0,
    intent: "idle", intentT: 1000, targetX: null, onFloor: true, held: false, climbing: false,
    asleep: false, mood: 0.5, oneShot: null, magicAt: -1,
  };
}

const RANK: Record<EffectiveLevel, number> = { off: 0, hidden: 0, resting: 1, passive: 2, lively: 3, showtime: 4 };
const STILL: Intent[] = ["idle", "blink", "look", "sit", "sleep"];
const MIN_RANK: Record<Intent, number> = {
  idle: 1, blink: 1, sit: 1, sleep: 1, look: 2, shuffle: 2, stepAside: 2,
  walk: 3, perch: 3, jumpDown: 3, follow: 3, run: 4, chase: 4, climb: 4, hop: 4,
};

const between = (rng: Rng, a: number, b: number) => a + (b - a) * rng();
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const sign = (v: number, fallback: 1 | -1): 1 | -1 => (v > 0 ? 1 : v < 0 ? -1 : fallback);

/** Where a moving intent may aim on this floor: the floor, the screen, and at Passive the band around home. */
function bounds(s: PetState, inp: StepInputs, floor: Floor, box: Box): [number, number] {
  let lo = Math.max(floor.x, box.w / 2);
  let hi = Math.min(floor.x + floor.w, inp.world.width - box.w / 2);
  if (inp.level === "passive") {
    const home = nearestHome(inp.world, box);
    lo = Math.max(lo, home.x - PASSIVE_RADIUS);
    hi = Math.min(hi, home.x + PASSIVE_RADIUS);
  }
  // No room (e.g. dropped on a far floor at Passive): stay where it is rather than walk somewhere wrong.
  return lo <= hi ? [lo, hi] : [s.x, s.x];
}

function lowerFloorEdge(s: PetState, inp: StepInputs, floor: Floor, box: Box): number | null {
  if (floor.kind === "ground") return null;
  const W = inp.world.width;
  const edges = [floor.x - 1, floor.x + floor.w + 1].filter((e) => e > box.w / 2 && e < W - box.w / 2);
  if (!edges.length) return null;
  return edges.reduce((a, b) => (Math.abs(a - s.x) <= Math.abs(b - s.x) ? a : b));
}

function climbTarget(s: PetState, inp: StepInputs, floor: Floor, box: Box): { x: number; dir: 1 | -1 } | null {
  const [lo, hi] = bounds(s, inp, floor, box);
  let best: { x: number; dir: 1 | -1 } | null = null;
  for (const w of inp.world.walls) {
    const dir: 1 | -1 = w.side === "right" ? 1 : -1;
    const x = w.x - (dir * box.w) / 2;
    if (x < lo - 0.5 || x > hi + 0.5 || !(s.y > w.y && s.y - box.h < w.y + w.h) || w.h < box.h) continue;
    if (!best || Math.abs(x - s.x) < Math.abs(best.x - s.x)) best = { x: clamp(x, lo, hi), dir };
  }
  return best;
}

function floorAbove(s: PetState, inp: StepInputs, box: Box): Floor | null {
  let best: Floor | null = null;
  for (const f of inp.world.floors) {
    const rise = s.y - f.y;
    if (rise < 24 || rise > 200 || f.y < box.h) continue;
    if (f.x > s.x + 100 || f.x + f.w < s.x - 100) continue;
    if (!best || f.y > best.y) best = f;
  }
  return best;
}

function pick(s: PetState, inp: StepInputs, floor: Floor, box: Box, rng: Rng): void {
  const p = inp.personality;
  const r = RANK[inp.level];
  const low = 1 - s.mood;
  const opts: [Intent, number][] = [
    ["idle", 2],
    ["blink", 1],
    ["sit", 0.8 + p.sleepiness * 0.6 + low * 0.6],
    ["sleep", 0.2 + p.sleepiness * 1.8],
  ];
  if (r >= 2) opts.push(["look", 0.4 + p.curiosity * 2], ["shuffle", 0.2 + p.energy * 1.2]);
  if (r >= 3) {
    opts.push(["walk", 0.4 + p.energy * 2.5]);
    if (floor.kind === "window") opts.push(["perch", 0.3 + p.curiosity]);
    if (lowerFloorEdge(s, inp, floor, box) !== null) opts.push(["jumpDown", 0.2 + p.playfulness + p.energy * 0.5]);
  }
  if (r >= 4) {
    opts.push(["run", 0.2 + p.energy * p.playfulness * 2]);
    if (inp.pointer) opts.push(["chase", 0.2 + p.playfulness * 2 * (1 - p.shyness)]);
    if (climbTarget(s, inp, floor, box)) opts.push(["climb", 0.2 + p.energy + p.playfulness]);
    if (floorAbove(s, inp, box)) opts.push(["hop", 0.2 + p.playfulness * 1.5]);
  }
  let roll = rng() * opts.reduce((a, [, w]) => a + w, 0);
  let intent: Intent = "idle";
  for (const [i, w] of opts) if ((roll -= w) <= 0) { intent = i; break; }

  s.intent = intent;
  s.targetX = null;
  const [lo, hi] = bounds(s, inp, floor, box);
  switch (intent) {
    case "idle": s.intentT = between(rng, 1500, 5000); break;
    case "blink": s.intentT = 200; break;
    case "look": s.intentT = between(rng, 1200, 3000); break;
    case "sit": s.intentT = between(rng, 3000, 9000); break;
    case "sleep": s.intentT = between(rng, 5000, 8000 + 16000 * p.sleepiness); break;
    case "shuffle": s.targetX = clamp(s.x + sign(rng() - 0.5, s.facing) * between(rng, 8, 30), lo, hi); s.intentT = 4000; break;
    case "walk":
    case "run": s.targetX = between(rng, lo, hi); s.intentT = 10000; break;
    case "perch": s.targetX = rng() < 0.5 ? lo + 4 : hi - 4; s.intentT = 10000; break;
    case "jumpDown": s.targetX = lowerFloorEdge(s, inp, floor, box); s.intentT = 10000; break;
    case "chase": s.targetX = clamp(inp.pointer!.x, lo, hi); s.intentT = 6000; break;
    case "climb": { const c = climbTarget(s, inp, floor, box)!; s.targetX = c.x; s.facing = c.dir; s.intentT = 10000; break; }
    case "hop": s.intentT = 0; hop(s, floorAbove(s, inp, box)); break;
    default: s.intentT = 1000;
  }
}

/** Jump so the apex clears the target floor; gravity and landing() do the rest. */
function hop(s: PetState, target: Floor | null): void {
  const g = PHYS.gravity;
  const rise = target ? s.y - target.y + 12 : 20;
  const vy0 = Math.sqrt(2 * g * rise);
  const flight = vy0 / g + (target ? Math.sqrt((2 * 12) / g) : vy0 / g);
  const tx = target ? clamp(s.x, target.x + 8, target.x + target.w - 8) : s.x;
  s.vy = -vy0;
  s.vx = (tx - s.x) / flight;
  s.onFloor = false;
  s.intent = "idle";
  s.intentT = 0;
}

function moveSpeed(i: Intent): number {
  return i === "run" || i === "chase" ? PHYS.run : i === "stepAside" ? PHYS.aside : i === "shuffle" ? PHYS.shuffle : PHYS.walk;
}

/** On a floor, free to act: reactions first, then the current intent. */
function behave(s: PetState, inp: StepInputs, floor: Floor, box: Box, dt: number, rng: Rng): void {
  const r = RANK[inp.level];
  const ptr = inp.pointer;
  const [lo, hi] = bounds(s, inp, floor, box);

  if (ptr && !ptr.down && r >= 2 && inp.pointerNearMs >= 150 && s.intent !== "stepAside") {
    const dx = Math.max(0, Math.abs(ptr.x - s.x) - box.w / 2);
    const dy = Math.max(0, s.y - box.h - ptr.y, ptr.y - s.y);
    if (Math.hypot(dx, dy) < NEAR_PX) {
      const gap = box.w / 2 + 48 + inp.personality.shyness * 24;
      const dir = sign(s.x - ptr.x, -s.facing as 1 | -1);
      const a = clamp(ptr.x + dir * gap, lo, hi), b = clamp(ptr.x - dir * gap, lo, hi);
      const t = Math.abs(b - ptr.x) > Math.abs(a - ptr.x) + 1 ? b : a; // cornered: whichever side gets further away
      s.intent = "stepAside";
      s.targetX = t;
      s.intentT = 3000;
    }
  } else if (ptr?.down && r >= 3 && s.intent !== "follow" && Math.abs(ptr.x - s.x) > 80) {
    // The pointer is held down away from the pet: the person is dragging something, so tag along.
    s.intent = "follow";
    s.intentT = 0;
  }

  if (s.intent === "follow") {
    if (!ptr?.down) { s.intentT = 0; s.intent = "idle"; }
    else { s.targetX = clamp(ptr.x - s.facing * 40, lo, hi); s.intentT = 500; }
  }

  if (MIN_RANK[s.intent] > r || s.intentT <= 0) pick(s, inp, floor, box, rng);
  if (!s.onFloor) return; // hop just left the floor

  if (STILL.includes(s.intent) || s.targetX === null) {
    s.vx = 0;
    if (s.intent === "look" && ptr) s.facing = sign(ptr.x - s.x, s.facing);
    return;
  }

  const target = clamp(s.targetX, Math.min(lo, s.x), Math.max(hi, s.x));
  const d = target - s.x;
  const v = moveSpeed(s.intent);
  if (Math.abs(d) <= v * dt) {
    s.x = target;
    s.vx = 0;
    arrive(s, inp, box, rng);
  } else {
    s.facing = sign(d, s.facing);
    s.vx = s.facing * v;
    s.x += s.vx * dt;
  }
}

function arrive(s: PetState, inp: StepInputs, box: Box, rng: Rng): void {
  switch (s.intent) {
    case "perch": s.intent = "sit"; s.intentT = between(rng, 4000, 12000); break;
    case "jumpDown": {
      // Step off whichever side has no floor under the next pixel, with a little hop for anticipation.
      const off: 1 | -1 = floorAt(inp.world, s.x + 1, s.y) ? -1 : 1;
      s.facing = off;
      s.x += off;
      s.vx = off * 0.06;
      s.vy = -0.3;
      s.onFloor = false;
      s.intent = "idle";
      s.intentT = 0;
      break;
    }
    case "climb":
      if (wallAt(inp.world, s.x, s.y, s.facing, box, 2)) { s.climbing = true; s.onFloor = false; s.vx = 0; s.intentT = between(rng, 4000, 9000); }
      else s.intentT = 0;
      break;
    case "chase": hop(s, null); break;
    default: s.intent = "idle"; s.intentT = between(rng, 800, 3000);
  }
}

function climbStep(s: PetState, inp: StepInputs, box: Box, dt: number): void {
  const w = wallAt(inp.world, s.x, s.y, s.facing, box, 6);
  const letGo = () => { s.climbing = false; s.vx = -s.facing * 0.05; s.vy = 0; };
  if (!w || s.intentT <= 0) return letGo();
  s.vx = 0;
  s.vy = -PHYS.climb;
  s.y += s.vy * dt;
  if (s.y <= Math.max(w.y, box.h)) {
    const nx = s.x + s.facing * (box.w / 2 + 2);
    const f = floorAt(inp.world, nx, w.y, 1);
    if (f && w.y >= box.h) {
      s.x = nx; s.y = f.y; s.vy = 0; s.climbing = false; s.onFloor = true;
      s.intent = "idle"; s.intentT = 600;
    } else letGo();
  }
}

function fallStep(s: PetState, inp: StepInputs, box: Box, dt: number): void {
  if (inp.level === "resting") s.vx = 0; // Resting never changes x, even mid-fall
  s.vy = Math.min(s.vy + PHYS.gravity * dt, PHYS.maxFall);
  const nx = clampToDisplay(inp.world, s.x + s.vx * dt, s.y, box).x;
  const ny = s.y + s.vy * dt;
  const f = s.vy >= 0 ? landing(inp.world, nx, s.y, ny, box.h) : null;
  s.x = nx;
  if (f) {
    if (s.vy > 0.25 && !s.oneShot) s.oneShot = { pose: "land", left: LAND_MS };
    s.y = f.y; s.vy = 0; s.vx = 0; s.onFloor = true;
    s.intent = "idle"; s.intentT = 400;
  } else s.y = ny;
}

function poseFor(s: PetState, inp: StepInputs, box: Box, mp: PetPose | null): PetPose {
  if (s.held) return "drag";
  if (mp === "ask") return "ask";
  if (s.oneShot) return s.oneShot.pose;
  if (mp === "think" || mp === "work") return mp;
  if (s.climbing) return "climb";
  if (!s.onFloor) return s.vy < 0 ? "jump" : "fall";
  if (s.asleep) return "sleep";
  switch (s.intent) {
    case "blink": case "sit": case "sleep": return s.intent;
    case "look": return inp.pointer && inp.pointer.y < s.y - box.h ? "lookUp" : "look";
    default: return s.vx === 0 ? "idle" : s.intent === "run" || s.intent === "chase" ? "run" : "walk";
  }
}

function advance(s: PetState, pose: PetPose, dt: number, table?: FrameTable): void {
  if (pose !== s.pose) { s.pose = pose; s.poseT = 0; s.frame = 0; s.frameT = 0; return; }
  s.poseT += dt;
  s.frameT += dt;
  const hold = table?.[pose] ?? DEFAULT_FRAME_MS;
  if (typeof hold === "number") {
    const d = Math.max(hold, 1);
    const n = Math.floor(s.frameT / d);
    s.frame += n;
    s.frameT -= n * d;
  } else if (hold.length) {
    for (let guard = 0; guard < 64 && s.frameT >= Math.max(hold[s.frame % hold.length], 1); guard++) {
      s.frameT -= Math.max(hold[s.frame % hold.length], 1);
      s.frame = (s.frame + 1) % hold.length;
    }
  }
}

export function step(prev: PetState, inp: StepInputs, rng: Rng): PetState {
  if (inp.level === "off" || inp.level === "hidden") return prev; // nothing is drawn, nothing changes
  const s: PetState = { ...prev, oneShot: prev.oneShot && { ...prev.oneShot } };
  const dt = clamp(inp.dt, 0, 100); // a long stall (sleep, a stuck frame) must not fling the pet through floors
  const box = inp.box ?? DEFAULT_BOX;
  const world = inp.world;
  const r = RANK[inp.level];
  const now = inp.now ?? inp.magic?.at ?? 0;

  s.intentT -= dt;
  s.mood += (0.5 - s.mood) * Math.min(1, dt / 600_000);
  if (s.oneShot && (s.oneShot.left -= dt) <= 0) s.oneShot = null;

  if (inp.dragTo) {
    const c = clampToDisplay(world, inp.dragTo.x, inp.dragTo.y, box);
    Object.assign(s, { x: c.x, y: c.y, vx: 0, vy: 0, held: true, onFloor: false, climbing: false, oneShot: null });
    advance(s, "drag", dt, inp.frameMs);
    return s;
  }
  if (s.held || inp.released) Object.assign(s, { held: false, onFloor: false, climbing: false, vx: 0, vy: 0, intent: "idle", intentT: 0 });

  const away = inp.idleMs > AWAY_MS;
  if (s.asleep && !away && r >= 3) s.oneShot = { pose: "wave", left: WAVE_MS }; // welcome back
  s.asleep = away;

  if (inp.petted) { s.oneShot = { pose: "petted", left: PETTED_MS }; s.mood = Math.min(1, s.mood + 0.15); }

  const mp = magicPose(inp.magic, now);
  if ((mp === "happy" || mp === "oops") && inp.magic!.at !== s.magicAt) {
    s.magicAt = inp.magic!.at;
    s.oneShot = { pose: mp, left: mp === "happy" ? ONE_SHOT_MS.done : ONE_SHOT_MS.error };
    s.mood = clamp(s.mood + (mp === "happy" ? 0.1 : -0.1), 0, 1);
  }
  if (mp === "ask") s.asleep = false; // being needed wakes it
  const stayPut = mp === "ask" || mp === "think" || mp === "work" || s.asleep || !!s.oneShot;

  if (s.climbing && r < 4) s.climbing = false;
  if (s.climbing) climbStep(s, inp, box, dt);
  else if (s.onFloor) {
    const floor = floorAt(world, s.x, s.y);
    if (!floor) s.onFloor = false; // the window under it moved or closed
    else if (stayPut) s.vx = 0;
    else if (r < 2) {
      s.vx = 0; // Resting: poses change, x never does
      if (MIN_RANK[s.intent] > r || s.intentT <= 0) pick(s, inp, floor, box, rng);
    }
    else behave(s, inp, floor, box, dt, rng);
  }
  if (!s.onFloor && !s.climbing) fallStep(s, inp, box, dt);

  const c = clampToDisplay(world, s.x, s.y, box);
  if (c.x !== s.x) s.vx = 0;
  if (c.y !== s.y && s.vy < 0) s.vy = 0;
  s.x = c.x;
  s.y = c.y;

  advance(s, poseFor(s, inp, box, mp), dt, inp.frameMs);
  return s;
}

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
  | "run" | "chase" | "climb" | "hop"
  /** Walk under the Dock (or drop off its rim) and go behind it; then "tucked" until it pops up onto the rim. */
  | "tuck" | "tucked";

/** Moves anyone can ask for (the Pet lab, `lens_pet_do`): docs/plans/pets.md §11.3. */
export type PetCommand = "dock" | "tuck" | "climb" | "walk" | "run" | "fall" | "sleep" | "wave" | "home" | "sit";
export const PET_COMMANDS: readonly PetCommand[] = ["dock", "tuck", "climb", "walk", "run", "fall", "sleep", "wave", "home", "sit"];
/** "Sit here" (the pet's menu, a drop onto a window): it stays sitting this long unless something moves it. */
export const SIT_HERE_MS = 10 * 60 * 1000;
/** A move asked for plays out even above the level's limits, for this long at most. */
export const FORCE_MS = 12_000;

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
  /** Behind the Dock (the window sits under the Dock's; docs/plans/pets.md §11.2). Floors of kind "dock" don't
   *  catch it while it is behind. */
  behind: boolean;
  /** ms left of a move someone asked for (command()); the level's limits wait until it is done. */
  force: number;
  /** A leap down onto a lower floor (y): floors above it don't catch the pet on the way. */
  leapTo?: number | null;
  /** While tucked: how far the pet is drawn raised (px) so its head peeks over the Dock's rim. Drawing only. */
  peek?: number;
  /** While carried: how far the feet trail the hand, px (the Shimeji sway). Drawing only; eases to 0 when let go. */
  sway?: number;
  /** Let go while moving: in the air with the hand's speed, slowed by the air, bouncing off the screen's sides. */
  thrown?: boolean;
  /** The window top it stands on (its left edge and width), so it rides along when that window moves (§13.1). */
  ride?: { x: number; w: number } | null;
  /** At the spot a Lens app asked for (the music player): it stays there while the app's cue lasts (§15). */
  perched?: boolean;
  /** Recent touches, fading by one every PAT_FADE_MS. Past PAT_ENOUGH it has had enough and steps away. */
  pats?: number;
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
  /** Where it was touched this tick (§13.1): the head is a pat (the same as petted), the body a poke. */
  touch?: "head" | "body" | null;
  /** How hard a throw carries: 0 drops it straight down, 1 is the hand's own speed, up to 2. Missing: 1. */
  throwStrength?: number;
  /** Gravity as a multiple of PHYS.gravity (0.4 floaty .. 2 heavy). Missing: 1. */
  gravity?: number;
  /** The hour of the day (0-23) where the person is: at night it naps more and walks less. Missing: no day or night. */
  hour?: number;
  /** Behaviours switched off one by one (Settings > Pets > Advanced). "idle" can't be switched off. */
  allow?: Partial<Record<Intent, boolean>>;
  /** A Lens app's cue (src/pets/life/apps.ts): where to go and stand, and how to hold itself there. */
  cue?: { x?: number; floor?: "dock" | "topbar"; pose: "groove" | "sit" | "lookUp" } | null;
  /** Stays on a window top while the window moves. Missing: yes. */
  rideWindows?: boolean;
  dragTo?: { x: number; y: number } | null;
  released?: boolean;
  /** Wall clock (same clock as MagicPresence.at). Defaults to magic.at, i.e. presence is fresh. */
  now?: number;
  box?: Box;
  frameMs?: FrameTable;
  /** The layer lets the pet go behind the Dock on its own (layer Free). */
  tuck?: boolean;
  /** Where it roams on its own (pets.md §12.1). Missing: everywhere. */
  reach?: "dock" | "bottom" | "everywhere";
}

export const PHYS = {
  gravity: 0.0025, // px/ms², ~2500 px/s²
  maxFall: 1.4,
  walk: 0.04,
  run: 0.11,
  shuffle: 0.03,
  aside: 0.09,
  climb: 0.03,
  /** The fastest a throw may leave the hand, px/ms. */
  maxThrow: 1.6,
  /** A thrown pet keeps this much of its speed (reversed) off the side of the screen (eSheep, DyberPet: 0.5). */
  bounce: 0.5,
  /** Air slows a thrown pet's sideways speed by this fraction per ms. */
  drag: 0.0007,
  /** Landing faster than this is a hard landing: a longer squash. */
  hardLanding: 0.9,
} as const;
/** How far a window top may move between two ticks and still carry the pet (px). */
export const RIDE_PX = 160;
export const PAT_ENOUGH = 5;
export const PAT_FADE_MS = 4000;
const HARD_LAND_MS = 420;
const POKE_MS = 420;
export const PASSIVE_RADIUS = 60;
export const NEAR_PX = 40;
export const DEFAULT_FRAME_MS = 150;
const LAND_MS = 160;
/** How long a tucked pet peeks over the Dock before it pops up. */
const PEEK_MS = 1400;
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
    asleep: false, mood: 0.5, oneShot: null, magicAt: -1, behind: false, force: 0,
  };
}

const RANK: Record<EffectiveLevel, number> = { off: 0, hidden: 0, resting: 1, passive: 2, lively: 3, showtime: 4 };
const STILL: Intent[] = ["idle", "blink", "look", "sit", "sleep"];
const MIN_RANK: Record<Intent, number> = {
  idle: 1, blink: 1, sit: 1, sleep: 1, look: 2, shuffle: 2, stepAside: 2,
  walk: 3, perch: 3, jumpDown: 3, follow: 3, run: 4, chase: 4, climb: 4, hop: 4, tuck: 3, tucked: 3,
};

const between = (rng: Rng, a: number, b: number) => a + (b - a) * rng();
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const sign = (v: number, fallback: 1 | -1): 1 | -1 => (v > 0 ? 1 : v < 0 ? -1 : fallback);

/** Where a moving intent may aim on this floor: the floor, the screen, and at Passive the band around home. */
function bounds(s: PetState, inp: StepInputs, floor: Floor, box: Box): [number, number] {
  let lo = Math.max(floor.x, box.w / 2);
  let hi = Math.min(floor.x + floor.w, inp.world.width - box.w / 2);
  if (inp.level === "passive" && s.force <= 0) {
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
  const reach = inp.reach ?? "everywhere";
  const free = reach === "everywhere";
  if (r >= 2) opts.push(["look", 0.4 + p.curiosity * 2], ["shuffle", 0.2 + p.energy * 1.2]);
  // On the Dock (§12.1): off it (dropped, or after a move), it heads back: a hop when the rim is in reach, else
  // under the Dock and up. From Passive up, so a pet put down anywhere finds its way home.
  const homeward = reach === "dock" && floor.kind !== "dock" && r >= 2 && dockFloor(inp.world) !== null;
  if (homeward) {
    if (floorAbove(s, inp, box)?.kind === "dock") opts.push(["hop", 8]);
    else if (tuckSpot(s, inp, floor, box) !== null) opts.push(["tuck", 8]);
  }
  if (r >= 3) {
    opts.push(["walk", 0.4 + p.energy * 2.5]);
    if (free && floor.kind === "window") opts.push(["perch", 0.3 + p.curiosity]);
    if (reach !== "dock" && lowerFloorEdge(s, inp, floor, box) !== null) opts.push(["jumpDown", 0.2 + p.playfulness + p.energy * 0.5]);
    if (inp.tuck && tuckSpot(s, inp, floor, box) !== null) opts.push(["tuck", 0.05 + p.curiosity * 0.12 + p.playfulness * 0.12]);
    // Along the bottom: hops up onto the Dock now and then (Everywhere does it at Showtime with every floor).
    if (reach === "bottom" && floor.kind === "ground" && floorAbove(s, inp, box)?.kind === "dock") opts.push(["hop", 0.15 + p.playfulness * 0.6]);
  }
  if (r >= 4) {
    opts.push(["run", 0.2 + p.energy * p.playfulness * 2]);
    if (inp.pointer) opts.push(["chase", 0.2 + p.playfulness * 2 * (1 - p.shyness)]);
    if (free && climbTarget(s, inp, floor, box)) opts.push(["climb", 0.2 + p.energy + p.playfulness]);
    if (free && floorAbove(s, inp, box)) opts.push(["hop", 0.2 + p.playfulness * 1.5]);
  }
  // Night (22:00 to 06:00): naps more, wanders less. Day: as its personality says.
  if (inp.hour !== undefined && (inp.hour >= 22 || inp.hour < 6)) {
    for (const o of opts) o[1] *= o[0] === "sleep" ? 3 : o[0] === "sit" ? 1.5 : MIN_RANK[o[0]] >= 3 && !(homeward && (o[0] === "hop" || o[0] === "tuck")) ? 0.4 : 1;
  }
  // Behaviours switched off one by one. Idle stays, so there is always something to pick.
  if (inp.allow) for (const o of opts) if (o[0] !== "idle" && inp.allow[o[0]] === false) o[1] = 0;
  let roll = rng() * opts.reduce((a, [, w]) => a + w, 0);
  let intent: Intent = "idle";
  for (const [i, w] of opts) if ((roll -= w) <= 0) { intent = i; break; }

  s.intent = intent;
  s.targetX = null;
  // Heading back to the Dock skips the level's limits until it is there (the same allowance as a move on demand).
  if (homeward && (intent === "hop" || intent === "tuck")) s.force = Math.max(s.force, FORCE_MS);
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
    case "tuck": startTuck(s, inp, floor, box, rng); break;
    default: s.intentT = 1000;
  }
}

/** Jump so the apex clears the target floor; gravity and landing() do the rest. */
function hop(s: PetState, target: Floor | null): void {
  const g = PHYS.gravity;
  // Up to 12 px above the target floor (or a small hop when the floor is below), then down onto it.
  const rise = target ? Math.max(20, s.y - target.y + 12) : 20;
  const vy0 = Math.sqrt(2 * g * rise);
  const flight = vy0 / g + (target ? Math.sqrt((2 * (rise + target.y - s.y)) / g) : vy0 / g);
  const tx = target ? clamp(s.x, target.x + 8, target.x + target.w - 8) : s.x;
  s.vy = -vy0;
  s.vx = (tx - s.x) / flight;
  s.leapTo = target && target.y > s.y ? target.y : null;
  s.onFloor = false;
  s.intent = "idle";
  s.intentT = 0;
}

/** The Dock's rim, if the world has one. */
function dockFloor(world: PetWorld): Floor | null {
  return world.floors.find((f) => f.kind === "dock") ?? null;
}

/** Where to stand behind the Dock: on the Dock itself (it drops off the back), or a spot on the ground under it. */
function tuckSpot(s: PetState, inp: StepInputs, floor: Floor, box: Box): number | null {
  const d = dockFloor(inp.world);
  if (!d || s.behind || d.w < box.w) return null;
  if (floor.kind === "dock") return s.x;
  if (floor.kind !== "ground") return null;
  const [lo, hi] = bounds(s, inp, floor, box);
  const a = Math.max(lo, d.x + box.w / 2), b = Math.min(hi, d.x + d.w - box.w / 2);
  return a <= b ? clamp(s.x, a, b) : null;
}

function startTuck(s: PetState, inp: StepInputs, floor: Floor, box: Box, rng: Rng): void {
  const spot = tuckSpot(s, inp, floor, box);
  if (spot === null) { s.intent = "idle"; s.intentT = 800; return; }
  const d = dockFloor(inp.world)!;
  s.intent = "tuck";
  s.intentT = 10000;
  if (floor.kind === "dock") {
    s.targetX = null;
    goBehind(s, rng);
    s.vy = -0.35; // a little hop, then down behind the Dock
    s.onFloor = false;
  } else {
    // Somewhere under the Dock, a bit away from where it stands so the walk reads.
    const [lo, hi] = [Math.max(d.x + box.w / 2, box.w / 2), Math.min(d.x + d.w - box.w / 2, inp.world.width - box.w / 2)];
    s.targetX = clamp(spot + sign(rng() - 0.5, s.facing) * between(rng, 20, 90), lo, hi);
  }
}

function goBehind(s: PetState, rng: Rng): void {
  s.behind = true;
  s.intent = "tucked";
  s.intentT = between(rng, 2000, 5000);
}

/** Up from behind the Dock onto its rim: in front again once it lands. */
function popUp(s: PetState, inp: StepInputs): void {
  const d = dockFloor(inp.world);
  if (!d) { s.behind = false; s.intent = "idle"; s.intentT = 600; return; }
  hop(s, d);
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

  if (s.intent === "tucked") {
    s.vx = 0;
    const d = dockFloor(inp.world);
    // The last PEEK_MS: the head comes up over the rim (eased), then it pops up.
    const want = d ? Math.max(0, s.y - (d.y + box.h * 0.5)) : 0;
    const t = clamp(1 - s.intentT / PEEK_MS, 0, 1);
    s.peek = want * t * t * (3 - 2 * t);
    if (s.intentT <= 0) { s.peek = 0; popUp(s, inp); }
    return;
  }
  if ((MIN_RANK[s.intent] > r && s.force <= 0) || s.intentT <= 0) pick(s, inp, floor, box, rng);
  if (!s.onFloor) return; // hop just left the floor

  if (STILL.includes(s.intent) || s.targetX === null) {
    s.vx = 0;
    if (s.intent === "look" && ptr) s.facing = sign(ptr.x - s.x, s.facing);
    // A glance: a curious pet standing idle turns to face the pointer when it is beside it (never a chase).
    else if (s.intent === "idle" && ptr && inp.personality.curiosity > 0.3 && Math.abs(ptr.x - s.x) > box.w / 2) s.facing = sign(ptr.x - s.x, s.facing);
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
    case "tuck": goBehind(s, rng); break;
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
  s.vy = Math.min(s.vy + PHYS.gravity * clamp(inp.gravity ?? 1, 0.4, 2) * dt, PHYS.maxFall);
  if (s.thrown) s.vx *= Math.max(0, 1 - PHYS.drag * dt);
  const rawX = s.x + s.vx * dt;
  const nx = clampToDisplay(inp.world, rawX, s.y, box).x;
  // Thrown against the side of the screen: it comes back at half speed.
  if (s.thrown && nx !== rawX && Math.abs(s.vx) > 0.1) { s.vx = -s.vx * PHYS.bounce; s.facing = sign(s.vx, s.facing); }
  const ny = s.y + s.vy * dt;
  const leap = s.leapTo ?? null;
  const skip = (x: Floor) => (s.intent === "tucked" && x.kind === "dock") || (leap !== null && x.y < leap - 0.5);
  const world = s.intent === "tucked" || leap !== null ? { ...inp.world, floors: inp.world.floors.filter((x) => !skip(x)) } : inp.world;
  const f = s.vy >= 0 ? landing(world, nx, s.y, ny, box.h) : null;
  s.x = nx;
  if (f) {
    if (s.vy > 0.25 && !s.oneShot) s.oneShot = { pose: "land", left: s.vy > PHYS.hardLanding ? HARD_LAND_MS : LAND_MS };
    s.y = f.y; s.vy = 0; s.vx = 0; s.onFloor = true; s.leapTo = null; s.thrown = false;
    if (s.intent === "tucked") return; // dropped behind the Dock: stays there until it pops up
    s.behind = false;
    s.intent = "idle"; s.intentT = 400;
  } else s.y = ny;
}

/** One bar of the groove: a pleased hop, then a beat standing, facing the other way each bar. */
export const GROOVE_BAR_MS = 1680;

function poseFor(s: PetState, inp: StepInputs, box: Box, mp: PetPose | null): PetPose {
  if (s.held) return "drag";
  if (mp === "ask") return "ask";
  if (s.oneShot) return s.oneShot.pose;
  if (mp === "think" || mp === "work") return mp;
  if (s.climbing) return "climb";
  if (!s.onFloor) return s.vy < 0 ? "jump" : "fall";
  if (s.asleep) return "sleep";
  if (s.perched && inp.cue) return inp.cue.pose === "groove" ? ((inp.now ?? 0) % GROOVE_BAR_MS < 560 ? "happy" : "idle") : inp.cue.pose;
  switch (s.intent) {
    case "blink": case "sit": case "sleep": return s.intent;
    case "tucked": return "lookUp";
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
  s.force = Math.max(0, s.force - dt);
  s.mood += (0.5 - s.mood) * Math.min(1, dt / 600_000);
  if (s.oneShot && (s.oneShot.left -= dt) <= 0) s.oneShot = null;

  if (inp.dragTo) {
    const c = clampToDisplay(world, inp.dragTo.x, inp.dragTo.y, box);
    // The hand's speed, smoothed over the last few ticks, is what a throw starts with (Shimeji, DyberPet).
    let vx = prev.held ? prev.vx : 0, vy = prev.held ? prev.vy : 0;
    if (prev.held && dt > 0) {
      vx = vx * 0.5 + ((c.x - prev.x) / dt) * 0.5;
      vy = vy * 0.5 + ((c.y - prev.y) / dt) * 0.5;
    }
    // The feet trail the hand and swing back (Shimeji's footDx, per 40 ms tick).
    const k = dt / 40;
    const sway = prev.held ? ((prev.sway ?? 0) + (c.x - prev.x) * 0.1 * Math.min(1, k || 1)) * Math.pow(0.8, k) : 0;
    Object.assign(s, { x: c.x, y: c.y, vx, vy, held: true, onFloor: false, climbing: false, oneShot: null, behind: false, leapTo: null, peek: 0, sway: clamp(sway, -12, 12), thrown: false, ride: null });
    advance(s, "drag", dt, inp.frameMs);
    return s;
  }
  if (s.held) {
    // Let go: it leaves with the hand's speed (a throw), or drops straight down when the hand was still.
    const k = clamp(inp.throwStrength ?? 1, 0, 2);
    const vx = clamp(s.vx * k, -PHYS.maxThrow, PHYS.maxThrow), vy = clamp(s.vy * k, -PHYS.maxThrow, PHYS.maxFall);
    const thrown = Math.hypot(vx, vy) > 0.15;
    Object.assign(s, { held: false, onFloor: false, climbing: false, vx: thrown ? vx : 0, vy: thrown ? vy : 0, thrown, intent: "idle", intentT: 0 });
    if (thrown) s.facing = sign(vx, s.facing);
  } else if (inp.released) Object.assign(s, { held: false, onFloor: false, climbing: false, vx: 0, vy: 0, intent: "idle", intentT: 0 });
  if (s.sway) s.sway = Math.abs(s.sway) < 0.5 ? 0 : s.sway * Math.pow(0.8, dt / 40);
  if (!inp.cue) s.perched = false;

  const away = inp.idleMs > AWAY_MS;
  if (s.asleep && !away && r >= 3) s.oneShot = { pose: "wave", left: WAVE_MS }; // welcome back
  s.asleep = away;

  // Touch (§13.1): a pat on the head pleases it, a poke in the body startles it. Too many in a row and it has
  // had enough: it steps away and the count starts over. Nothing here ever lowers its mood for being left alone.
  s.pats = Math.max(0, (s.pats ?? 0) - dt / PAT_FADE_MS);
  const touch = inp.touch ?? (inp.petted ? "head" : null);
  let enough = false;
  if (touch) {
    s.pats += 1;
    if (s.pats > PAT_ENOUGH) { enough = true; s.pats = 0; s.oneShot = null; }
    else if (touch === "head") { s.oneShot = { pose: "petted", left: PETTED_MS }; s.mood = Math.min(1, s.mood + 0.15); }
    else s.oneShot = { pose: "oops", left: POKE_MS };
  }

  const mp = magicPose(inp.magic, now);
  if ((mp === "happy" || mp === "oops") && inp.magic!.at !== s.magicAt) {
    s.magicAt = inp.magic!.at;
    s.oneShot = { pose: mp, left: mp === "happy" ? ONE_SHOT_MS.done : ONE_SHOT_MS.error };
    s.mood = clamp(s.mood + (mp === "happy" ? 0.1 : -0.1), 0, 1);
  }
  if (mp === "ask") s.asleep = false; // being needed wakes it
  const stayPut = mp === "ask" || mp === "think" || mp === "work" || s.asleep || !!s.oneShot;

  if (s.climbing && r < 4 && s.force <= 0) s.climbing = false;
  if (s.climbing) climbStep(s, inp, box, dt);
  else if (s.onFloor) {
    let floor = floorAt(world, s.x, s.y);
    // Rides along: the window top it stood on moved a little (same width, nearby), so the pet goes with it.
    if (s.ride && inp.rideWindows !== false) {
      const f = floor && floor.kind === "window" && Math.abs(floor.w - s.ride.w) < 1 ? floor : floor ? null : rideFloor(world, s, box);
      if (f) { s.x = clamp(s.x + (f.x - s.ride.x), f.x, f.x + f.w); s.y = f.y; floor = f; }
    }
    s.ride = floor?.kind === "window" ? { x: floor.x, w: floor.w } : null;
    if (floor && enough && r >= 2) {
      // Enough pats: a few steps away from the hand, on whichever side has room.
      const [lo, hi] = bounds(s, inp, floor, box);
      const dir = sign(s.x - (inp.pointer?.x ?? s.x - s.facing), s.facing);
      const a = clamp(s.x + dir * 90, lo, hi), b = clamp(s.x - dir * 90, lo, hi);
      s.intent = "stepAside"; s.targetX = Math.abs(a - s.x) >= Math.abs(b - s.x) ? a : b; s.intentT = 3000;
    }
    if (!floor) s.onFloor = false; // the window under it moved or closed
    else if (stayPut) s.vx = 0;
    else if (inp.cue && r >= 2 && cueStep(s, inp, floor, box, dt)) { /* a Lens app has its attention */ }
    else if (r < 2 && s.force <= 0) {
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

/**
 * A move someone asked for (the Pet lab, `lens_pet_do`). It starts now and plays out even above the level's
 * limits for up to FORCE_MS; then the level's rules take over again. Unknown or impossible moves change nothing
 * and return false (no Dock to hop onto, no wall in reach).
 */
export function command(prev: PetState, cmd: PetCommand, world: PetWorld, box: Box = DEFAULT_BOX, rng: Rng = Math.random): { state: PetState; ok: boolean } {
  const s: PetState = { ...prev, oneShot: prev.oneShot && { ...prev.oneShot }, asleep: false };
  if (s.held) return { state: prev, ok: false };
  const floor = s.onFloor ? floorAt(world, s.x, s.y) : null;
  const inp = { world, level: "showtime", box } as unknown as StepInputs;
  s.force = FORCE_MS;
  s.climbing = false;
  switch (cmd) {
    case "dock": {
      const d = dockFloor(world);
      if (!d) return { state: prev, ok: false };
      if (floor?.kind === "dock") { s.oneShot = { pose: "happy", left: 900 }; break; }
      s.behind = false;
      hop(s, d);
      break;
    }
    case "tuck": {
      const d = dockFloor(world);
      if (!d) return { state: prev, ok: false };
      if (!floor) return { state: prev, ok: false };
      if (floor.kind !== "dock" && floor.kind !== "ground") {
        // On a window: drop to the ground first, then tuck from there.
        s.x = clamp(d.x + d.w / 2, box.w / 2, world.width - box.w / 2);
        s.y = groundY(world);
      }
      startTuck(s, inp, floorAt(world, s.x, s.y) ?? floor, box, rng);
      if (s.intent !== "tuck" && s.intent !== "tucked") return { state: prev, ok: false };
      break;
    }
    case "climb": {
      if (!floor) return { state: prev, ok: false };
      const c = climbTarget(s, inp, floor, box);
      if (!c) return { state: prev, ok: false };
      s.intent = "climb"; s.targetX = c.x; s.facing = c.dir; s.intentT = 10000;
      break;
    }
    case "walk":
    case "run": {
      if (!floor) return { state: prev, ok: false };
      const lo = Math.max(floor.x, box.w / 2), hi = Math.min(floor.x + floor.w, world.width - box.w / 2);
      s.intent = cmd; s.targetX = s.x - lo > hi - s.x ? lo : hi; s.intentT = 10000;
      break;
    }
    case "fall":
      Object.assign(s, { y: box.h, vx: 0, vy: 0, onFloor: false, behind: false, intent: "idle", intentT: 0 });
      break;
    case "sleep": s.intent = "sleep"; s.intentT = 8000; s.vx = 0; s.targetX = null; break;
    case "wave": s.oneShot = { pose: "wave", left: WAVE_MS }; break;
    case "sit":
      if (!floor) return { state: prev, ok: false };
      Object.assign(s, { intent: "sit", intentT: SIT_HERE_MS, vx: 0, targetX: null });
      break;
    case "home": {
      const h = nearestHome(world, box);
      Object.assign(s, { x: h.x, y: h.y, vx: 0, vy: 0, onFloor: true, behind: false, intent: "idle", intentT: 1500, targetX: null });
      break;
    }
    default:
      return { state: prev, ok: false };
  }
  return { state: s, ok: true };
}

/**
 * A Lens app's cue (§15). With a spot (the music player on the Dock): walk under it, hop up, walk to it, stay.
 * Without one: stay where it is. True while the cue has the pet; false when the spot can't be reached, so the
 * pet carries on as usual and simply holds the cue's pose where it stands.
 */
function cueStep(s: PetState, inp: StepInputs, floor: Floor, box: Box, dt: number): boolean {
  const cue = inp.cue!;
  const hold = () => { s.vx = 0; s.perched = true; s.intent = "idle"; s.intentT = 600; s.targetX = null; return true; };
  if (cue.x === undefined || !cue.floor) return hold();
  const target = inp.world.floors.find((f) => f.kind === cue.floor);
  if (!target || target.w < box.w) return hold();
  const x = clamp(cue.x, Math.max(target.x + box.w / 2, box.w / 2), Math.min(target.x + target.w - box.w / 2, inp.world.width - box.w / 2));
  const there = floor.kind === cue.floor;
  // Not on that floor yet: walk to under (or over) the spot on this one, then hop across.
  const lo = Math.max(floor.x, box.w / 2), hi = Math.min(floor.x + floor.w, inp.world.width - box.w / 2);
  const goal = there ? x : clamp(x, lo, hi);
  const d = goal - s.x;
  if (Math.abs(d) > PHYS.walk * dt) {
    s.perched = false;
    s.facing = sign(d, s.facing);
    s.vx = s.facing * PHYS.walk;
    s.x += s.vx * dt;
    s.intent = "walk"; s.targetX = goal; s.intentT = 600;
    return true;
  }
  s.x = goal;
  if (there) return hold();
  s.perched = false;
  s.force = Math.max(s.force, 2000);
  hop(s, target);
  return true;
}

/** The window top the pet was standing on, after it moved: the same width, within RIDE_PX, with room above. */
function rideFloor(world: PetWorld, s: PetState, box: Box): Floor | null {
  let best: Floor | null = null, bestD = Infinity;
  for (const f of world.floors) {
    if (f.kind !== "window" || !s.ride || Math.abs(f.w - s.ride.w) >= 1 || f.y < box.h) continue;
    const d = Math.hypot(f.x - s.ride.x, f.y - s.y);
    if (d <= RIDE_PX && d < bestD) { best = f; bestD = d; }
  }
  return best;
}

function groundY(world: PetWorld): number {
  return world.floors.find((f) => f.kind === "ground")?.y ?? world.height;
}

// Lens Buddy: what hangs loose on it. Long hair, a cape, the ends of a scarf and a balloon on its
// string come after the body when it moves, and hair hangs straight down when the head tips over.
// The engine says how far behind the loose end is (BuddyPose `trail…`). Here is what hangs, from
// where, and how much of that it takes. The bending is done by the vertex shaders (shaders.ts LOOSE),
// so a mesh is still built once and never touched again.
import type { BuddyHair, BuddyPose } from "../types";
import type { Mat4, Vec3 } from "./mat4";

/** How one thing hangs, in its own space (+y up). */
export interface Loose {
  /** The way from where it is held to its loose end (a unit vector). */
  way: Vec3;
  /** Where along that way it is held, and how much further on its loose end is. */
  from: number;
  over: number;
  /** How much of what the body does its loose end misses: 1 is all of it. */
  give: number;
  /** 0…1: how far it hangs straight down whatever the head does. Only for what is on the head. */
  heavy?: number;
  /** Cloth that lies down where it comes to the floor. Anything else goes no further than that. */
  lies?: true;
}

const DOWN: Vec3 = [0, -1, 0];
const UP: Vec3 = [0, 1, 0];

/** Hair that leaves the head. The front and the back of a style meet at a seam, so they hang alike. */
const WAVES: Loose = { way: DOWN, from: 0.1, over: 0.95, give: 1, heavy: 0.62 };
const LONG: Loose = { way: DOWN, from: 0.12, over: 1.05, give: 0.9, heavy: 0.6 };
export const HAIR_LOOSE: Partial<Record<BuddyHair, { front?: Loose; back?: Loose }>> = {
  bob: { front: { way: DOWN, from: 0.16, over: 0.42, give: 0.3, heavy: 0.25 } },
  waves: { front: WAVES, back: WAVES },
  long: { front: LONG, back: LONG },
  // Only the tail: the rest of it is drawn tight to the head.
  pony: { back: { way: DOWN, from: -0.3, over: 0.75, give: 1.1, heavy: 0.7 } },
};

/** Things that are worn or held. Whatever is not here is stiff, or lies close. */
export const WEAR_LOOSE: Readonly<Record<string, Loose>> = {
  // On the head: the tip of a soft hat, and what stands up on a thin stalk.
  nightcap: { way: [1, 0, 0], from: 0.2, over: 0.34, give: 0.35, heavy: 0.4 },
  santa: { way: [1, 0, 0], from: 0.2, over: 0.34, give: 0.35, heavy: 0.4 },
  antenna: { way: UP, from: 0.5, over: 0.28, give: 0.4 },
  sprout: { way: UP, from: 0.5, over: 0.26, give: 0.3 },
  bunny: { way: UP, from: 0.42, over: 0.4, give: 0.3 },
  wizard: { way: UP, from: 0.45, over: 0.45, give: 0.3 },
  // These two float, so all of them comes after.
  halo: { way: UP, from: 0.2, over: 0.45, give: 0.6 },
  cloud: { way: UP, from: 0.2, over: 0.5, give: 0.8 },
  // At the neck.
  scarf: { way: DOWN, from: 0.12, over: 0.28, give: 0.55 },
  tie: { way: DOWN, from: 0.1, over: 0.46, give: 0.45 },
  bandana: { way: DOWN, from: 0.12, over: 0.2, give: 0.2 },
  pendant: { way: DOWN, from: 0.08, over: 0.26, give: 0.45 },
  medal: { way: DOWN, from: 0.08, over: 0.26, give: 0.45 },
  lanyard: { way: DOWN, from: 0.08, over: 0.3, give: 0.5 },
  camera: { way: DOWN, from: 0.08, over: 0.26, give: 0.35 },
  garland: { way: DOWN, from: 0.08, over: 0.27, give: 0.25 },
  // On the back.
  cape: { way: DOWN, from: 0.14, over: 1.42, give: 1.5, lies: true },
  satchel: { way: DOWN, from: 0.2, over: 0.6, give: 0.35 },
  tail: { way: [1, 0, 0], from: 0.05, over: 0.45, give: 0.8 },
  // In the hand. A balloon floats on its string, the rest hang from the hand.
  balloon: { way: UP, from: 0.04, over: 0.85, give: 1.6 },
  lantern: { way: DOWN, from: 0.02, over: 0.42, give: 0.8 },
  pumpkin: { way: DOWN, from: 0.02, over: 0.36, give: 0.7 },
  flag: { way: [-1, 0, 0], from: 0.02, over: 0.32, give: 0.5 },
};

/** Where the floor is for a thing that never comes to it, in its own space. */
export const NO_FLOOR = -100;
/**
 * Cloth lies this far over the floor (block units), and higher in its middle. What it has left lies behind
 * it: so much of its length, and drawn in by so much, or it would show on both sides as a loose thread.
 */
export const LYING = { over: 0.012, high: 0.035, across: 4.2, behind: 0.7, drawnIn: 0.75 } as const;

/** How far behind the loose end is, across and up in the thing's own units and round in radians. */
export interface Trail {
  x: number;
  y: number;
  turn: number;
}

/** What is on the head trails the head's own turn, what is in the hand trails the hand. */
export const trailOf = {
  head: (p: BuddyPose, unit: number): Trail => ({ x: p.trailX * unit, y: p.trailY * unit, turn: p.trailYaw }),
  body: (p: BuddyPose): Trail => ({ x: p.trailX, y: p.trailY, turn: p.trailTurn }),
  hand: (p: BuddyPose): Trail => ({ x: p.trailHandX, y: p.trailHandY, turn: 0 }),
};

/**
 * What the vertex shaders bend a thing by, as they read it: how loose a place is (so much for each of
 * its x, y and z, and where that begins), then where the loose end goes and how far round. `turn` is
 * how the thing is turned to the viewer. All zero for a stiff one.
 */
export function bendOf(loose: Loose | null | undefined, turn: Mat4, trail: Trail, out: Float32Array = new Float32Array(8)): Float32Array {
  out.fill(0);
  if (!loose) return out;
  const { way, from, over, give, heavy = 0 } = loose;
  // From the viewer's space into the thing's own: its turn, undone.
  const own = (x: number, y: number): Vec3 => [turn[0] * x + turn[1] * y, turn[4] * x + turn[5] * y, turn[8] * x + turn[9] * y];
  const down = own(0, -1), gone = own(trail.x, trail.y);
  for (let k = 0; k < 3; k++) {
    out[k] = way[k] / over;
    out[4 + k] = gone[k] * give + (down[k] - DOWN[k]) * over * heavy;
  }
  out[3] = -from / over;
  out[7] = trail.turn * Math.min(1, give);
  return out;
}

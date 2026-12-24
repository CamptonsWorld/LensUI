// Lens Buddy: how it holds its arms. The turns of the joints that put a hand somewhere, the places its
// hands go most, and how a move takes an arm there. Pure, like the moves that use it.
import { AHEAD, BUILDS, HAND, REST_ARM, REST_FORE, armPoseFor, reachFor, type ArmPose, type ElbowWay } from "./render/body";
import { smooth } from "./spring";
import type { PoseDelta } from "./types";

/** Once round, in radians. */
export const TURN = Math.PI * 2;

/** An arm that hangs. */
export const HANGING: ArmPose = { arm: REST_ARM, armOn: 0, fore: REST_FORE, foreOn: 0 };

/** An arm with its hand at a place (body.ts `reachFor`), or as near to it as the arm goes. */
export const reach = (x: number, y: number, z: number, elbow: "out" | "in" | ElbowWay): ArmPose => {
  // Worked out on Ray; Iris's arms are a touch shorter, so her hand lands a touch nearer her middle.
  const b = BUILDS.ray;
  // A place a little too far is brought in towards the shoulder until the hand gets there.
  for (let k = 1; k > 0.3; k -= 0.02) {
    const r = reachFor(b, 1, b.shoulder[0] + (x - b.shoulder[0]) * k, b.shoulder[1] + (y - b.shoulder[1]) * k, z * k, elbow);
    if (r) return r;
  }
  return HANGING;
};

/**
 * Hand under the chin, cupped to the ear, held out over a keyboard, laid on the chest, over the mouth,
 * at the brow, on the middle, and the two hands apart and together in front. Each is where the hand
 * grips. The one at the chin is a little below and beside it, so the elbow hangs in front of the chest
 * and the fingertips come up to the chin.
 */
export const CHIN = reach(0.07, 0.11, AHEAD, "in");
export const EAR = reach(0.21, -0.14, 0, "out");
export const KEYS = reach(0.2, 0.6, AHEAD, "in");
export const HEART = reach(0.02, 0.39, AHEAD, "in");
export const MOUTH = reach(0.06, 0.06, AHEAD, "in");
export const BROW = reach(0.17, -0.2, AHEAD, "out");
export const MIDDLE = reach(0.05, 0.54, AHEAD, "in");
export const APART = reach(0.2, 0.34, AHEAD, "in");
export const TOGETHER = reach(0.03, 0.34, AHEAD, "in");

/**
 * An arm that is known only from the front, as a camera sees one: the two angles its bones have in the
 * picture, and how far (0…1) the hand has come in front of the body. An arm that points at you looks
 * shorter, most of all its upper half. This is the arm it is, elbow, depth and all.
 */
export function solidArm(arm: number, fore: number, front: number): ArmPose {
  const f = Math.min(1, Math.max(0, front));
  if (f === 0) return { arm, armOn: 0, fore, foreOn: 0 };
  const b = BUILDS.ray, upper = b.upperArm * (1 - SEEN_SHORT.upper * f), lower = b.foreArm * (1 - SEEN_SHORT.fore * f) + b.hand * HAND.grip;
  const x = Math.sin(arm) * upper + Math.sin(arm + fore) * lower, y = Math.cos(arm) * upper + Math.cos(arm + fore) * lower, far = Math.hypot(x, y) || 1;
  // 1 with the elbow outside the line to the hand, −1 inside it, and between the two as the arm goes straight.
  const side = -fore / Math.hypot(fore, 0.6 * f), free = (1 - f) * side;
  const mix = (a: number, b_: number): number => (a + b_) / 2 + (side * (a - b_)) / 2;
  const elbow: ElbowWay = [(free * y) / far + f * mix(0.45, 1), (-free * x) / far + f * mix(0.9, 0.35), f * mix(-0.3, 0)];
  return reach(b.shoulder[0] + x, b.shoulder[1] + y, AHEAD * f, elbow);
}
const SEEN_SHORT = { upper: 0.55, fore: 0.12 } as const;

/** An arm's pose for writing moves: what goes forwards can be left out of a flat one. */
export type ArmTo = Pick<ArmPose, "arm" | "fore"> & Partial<ArmPose>;

/** Part of the way (`k`, 0…1) from one pose of an arm to another. Every one in between is an arm a person can hold like that. */
export const between = (a: ArmTo, b: ArmTo, k: number): ArmPose => ({
  arm: a.arm + (b.arm - a.arm) * k,
  armOn: (a.armOn ?? 0) + ((b.armOn ?? 0) - (a.armOn ?? 0)) * k,
  fore: a.fore + (b.fore - a.fore) * k,
  foreOn: (a.foreOn ?? 0) + ((b.foreOn ?? 0) - (a.foreOn ?? 0)) * k,
});

/**
 * An arm that goes from one pose straight to the next, `t` seconds in: each is reached at its own time,
 * and one that is given twice is held in between. On its way to one it can bend towards a third (`by`),
 * without a stop there. It starts from hanging and ends at the last.
 */
export function through(d: PoseDelta, side: "L" | "R", t: number, poses: readonly (readonly [at: number, to: ArmTo, by?: ArmTo])[]): void {
  const next = poses.findIndex(([at]) => at > t);
  if (t <= 0 || next < 0) return;
  const [from, a] = next > 0 ? poses[next - 1] : ([0, HANGING] as const), [to, b, by] = poses[next], k = smooth(from, to, t);
  arm(d, side, by ? between(between(a, by, k), between(by, b, k), k) : between(a, b, k), 1);
}

/** Moves an arm from rest towards a pose by `e` (0…1). Deltas are measured from the resting arm. */
export function arm(d: PoseDelta, side: "L" | "R", to: ArmTo, e: number): void {
  d[`arm${side}`] += (to.arm - REST_ARM) * e;
  d[`armOn${side}`] += (to.armOn ?? 0) * e;
  d[`fore${side}`] += (to.fore - REST_FORE) * e;
  d[`foreOn${side}`] += (to.foreOn ?? 0) * e;
}

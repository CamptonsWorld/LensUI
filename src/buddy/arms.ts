// Lens Buddy: how it holds its arms. The two angles that put a hand somewhere, the places its hands go
// most, and how a move takes an arm there. Pure, like the moves that use it.
import { BUILDS, REST_ARM, REST_FORE, reachFor } from "./render/body";
import type { PoseDelta } from "./types";

/** Once round, in radians. */
export const TURN = Math.PI * 2;

/** An arm pose: the two angles BuddyPose has, and how far the hand has come in front of the body. */
export interface Arm {
  arm: number;
  fore: number;
  front: number;
}
export const reach = (x: number, y: number, front: number, elbow: "out" | "in"): Arm => {
  // Worked out on Ray; Iris's arms are a touch shorter, so her hand lands a touch nearer her middle.
  const b = BUILDS.ray;
  // A place a little too far is brought in towards the shoulder until the hand gets there.
  for (let k = 1; k > 0.3; k -= 0.02) {
    const r = reachFor(b, 1, b.shoulder[0] + (x - b.shoulder[0]) * k, b.shoulder[1] + (y - b.shoulder[1]) * k, front, elbow);
    if (r) return { ...r, front };
  }
  return { arm: REST_ARM, fore: REST_FORE, front: 0 };
};
/**
 * Hand under the chin, cupped to the ear, held out over a keyboard, laid on the chest, over the mouth,
 * at the brow, on the middle, and the two hands apart and together in front. Each is where the hand
 * grips. The one at the chin is a little below and beside it, so the elbow tucks in
 * front of the chest and the fingertips come up to the chin; nearer the shoulder than that and the
 * arm would have to fold flat.
 */
export const CHIN = reach(0.07, 0.11, 1, "in");
export const EAR = reach(0.21, -0.14, 0, "out");
export const KEYS = reach(0.2, 0.6, 1, "in");
export const HEART = reach(0.02, 0.39, 1, "in");
export const MOUTH = reach(0.06, 0.06, 1, "in");
export const BROW = reach(0.17, -0.2, 1, "out");
export const MIDDLE = reach(0.05, 0.54, 1, "in");
export const APART = reach(0.2, 0.34, 1, "in");
export const TOGETHER = reach(0.03, 0.34, 1, "in");

/** Moves an arm from rest towards a pose by `e` (0…1). Deltas are measured from the resting arm. */
export function arm(d: PoseDelta, side: "L" | "R", to: Arm | { arm: number; fore: number; front?: number }, e: number): void {
  const a = (to.arm - REST_ARM) * e, f = (to.fore - REST_FORE) * e, h = (to.front ?? 0) * e;
  if (side === "L") {
    d.armL += a;
    d.foreL += f;
    d.handL = Math.max(d.handL, h);
  } else {
    d.armR += a;
    d.foreR += f;
    d.handR = Math.max(d.handR, h);
  }
}

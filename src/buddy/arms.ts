// Lens Buddy: how it holds its arms. The turns of the joints that put a hand somewhere, the places its
// hands go most, and how a move takes an arm there. Pure, like the moves that use it.
import { AHEAD, BUILDS, HAND, REST_ARM, REST_FORE, armPoseFor, armWays, handWays, reachFor, thumbOn, wristFor, wristGoes, type ArmPose, type ElbowWay, type WristPose } from "./render/body";
import { smooth } from "./spring";
import type { PoseDelta } from "./types";

/** Once round, in radians. */
export const TURN = Math.PI * 2;

/** An arm that hangs. */
export const HANGING: ArmPose = { arm: REST_ARM, armOn: 0, fore: REST_FORE, foreOn: 0 };

/** An arm with its hand at a place (body.ts `reachFor`), or as near to it as the arm goes. */
export const reach = (x: number, y: number, z: number, elbow: "out" | "in" | ElbowWay, lower?: number): ArmPose => {
  // Worked out on Ray; Iris's arms are a touch shorter, so her hand lands a touch nearer her middle.
  const b = BUILDS.ray;
  // A place a little too far is brought in towards the shoulder until the hand gets there.
  for (let k = 1; k > 0.3; k -= 0.02) {
    const r = reachFor(b, 1, b.shoulder[0] + (x - b.shoulder[0]) * k, b.shoulder[1] + (y - b.shoulder[1]) * k, z * k, elbow, lower);
    if (r) return r;
  }
  return HANGING;
};

/** Which way something points, as an elbow does: out to its own side, down, and towards the viewer. */
type Way = ElbowWay;

/** The same arm with its hand held so: the fingers along `points` and the palm turned to `faces`, as near to that as a wrist gets. */
export const withHand = (to: ArmTo, points: Way, faces: Way): ArmPose & WristPose => {
  const arm: ArmPose = { arm: to.arm, armOn: to.armOn ?? 0, fore: to.fore, foreOn: to.foreOn ?? 0 }, ways = armWays(arm), long = Math.hypot(...points);
  const hand = points.map((v) => v / long), thumb = [hand[1] * faces[2] - hand[2] * faces[1], hand[2] * faces[0] - hand[0] * faces[2], hand[0] * faces[1] - hand[1] * faces[0]];
  const held = wristFor(ways.subarray(3), thumbOn(BUILDS.ray, ways), hand, thumb);
  wristGoes(held);
  return { ...arm, ...held };
};

/** An arm with its hand at a place and held so (`withHand`). The place is still where the hand grips, bent or not. */
export const handAt = (x: number, y: number, z: number, elbow: "out" | "in" | ElbowWay, points: Way, faces: Way): ArmPose & WristPose => {
  const b = BUILDS.ray, grip = b.hand * HAND.grip;
  let held = withHand(reach(x, y, z, elbow), points, faces);
  // Where the wrist goes depends on how far the hand bends, and that on where the wrist is: a few rounds settle it.
  for (let round = 0; round < 8; round++) {
    const ways = armWays(held), goes = handWays(ways.subarray(3), thumbOn(b, ways), held);
    held = withHand(reach(x - goes[0] * grip, y - goes[1] * grip, z - goes[2] * grip, elbow, b.foreArm), points, faces);
  }
  return held;
};

/**
 * Hand under the chin, cupped to the ear, held out over a keyboard, laid on the chest, over the mouth,
 * at the brow, on the middle, and the two hands apart and together in front, palm to palm. Each is where
 * the hand grips. The one at the chin is a little below and beside it, so the elbow hangs in front of the
 * chest and the fingertips come up to the chin.
 */
export const CHIN = reach(0.07, 0.11, AHEAD, "in");
export const EAR = handAt(0.235, -0.13, 0, "out", [-0.2, -1, 0.1], [-0.5, 0, 0.85]);
export const KEYS = handAt(0.2, 0.6, AHEAD, "in", [-0.2, 0.15, 1], [0, 1, 0.1]);
export const HEART = handAt(0.02, 0.39, AHEAD, "in", [-0.85, -0.45, 0.1], [0, 0, -1]);
export const MOUTH = handAt(0.05, 0.03, AHEAD, "in", [-0.6, -0.8, 0], [0, 0, -1]);
export const BROW = reach(0.17, -0.2, AHEAD, "out");
export const MIDDLE = handAt(0.05, 0.54, AHEAD, "in", [-1, 0.05, 0.1], [0, 0, -1]);
/** Open hands at its sides, palms up: "who knows?". */
export const WHO_KNOWS = handAt(0.62, 0.42, 0.12, [0.1, 1, -0.2], [0.92, 0.12, 0.3], [0.1, -0.75, 0.65]);
export const APART = handAt(0.2, 0.34, AHEAD, "in", [-0.05, -0.8, 0.5], [-1, 0, 0]);
export const TOGETHER = handAt(0.03, 0.34, AHEAD, "in", [0.03, -0.8, 0.5], [-1, 0, 0]);
/** Up and over the head to the other side, for a bend that way. */
export const OVER = withHand({ arm: 3.05, fore: 0.8 }, [-0.6, -0.8, 0], [-0.2, -0.35, 0.9]);
/** On the hip, elbow out. */
export const HIP = reach(0.27, 0.74, 0, "in");
/** Held out in front, elbows at the sides: what two hands that meet go up and down by, so they don't go through each other. */
const HELD_OUT = reach(0.42, 0.52, 0.32, "in");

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

/** An arm's pose for writing moves: what goes forwards can be left out of a flat one, and the wrist where the hand carries straight on. */
export type ArmTo = Pick<ArmPose, "arm" | "fore"> & Partial<ArmPose & WristPose>;

/** Part of the way (`k`, 0…1) from one pose of an arm to another. Every one in between is an arm a person can hold like that. */
export const between = (a: ArmTo, b: ArmTo, k: number): Required<ArmTo> => {
  const part = (of: keyof ArmTo): number => (a[of] ?? 0) + ((b[of] ?? 0) - (a[of] ?? 0)) * k;
  return { arm: part("arm"), armOn: part("armOn"), fore: part("fore"), foreOn: part("foreOn"), wrist: part("wrist"), wristOn: part("wristOn"), twist: part("twist") };
};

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

/** Tips the line of its shoulders: the one on the right of the screen goes up by this much, and the other as far down. */
export const tilt = (d: PoseDelta, up: number): void => {
  d.shrugR += up;
  d.shrugL -= up;
};

/** Moves an arm from rest towards a pose by `e` (0…1). Deltas are measured from the resting arm. */
export function arm(d: PoseDelta, side: "L" | "R", to: ArmTo, e: number): void {
  d[`arm${side}`] += (to.arm - REST_ARM) * e;
  d[`armOn${side}`] += (to.armOn ?? 0) * e;
  d[`fore${side}`] += (to.fore - REST_FORE) * e;
  d[`foreOn${side}`] += (to.foreOn ?? 0) * e;
  d[`wrist${side}`] += (to.wrist ?? 0) * e;
  d[`wristOn${side}`] += (to.wristOn ?? 0) * e;
  d[`twist${side}`] += (to.twist ?? 0) * e;
}

/** The same for two hands that meet in front, or nearly: they come round from the sides (`HELD_OUT`). */
export const armRound = (d: PoseDelta, side: "L" | "R", to: ArmTo, e: number): void => arm(d, side, between(between(HANGING, HELD_OUT, e), between(HELD_OUT, to, e), e), 1);

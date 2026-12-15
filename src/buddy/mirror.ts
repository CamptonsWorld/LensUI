// Lens Buddy: copying you. Turns what Lens camera gestures already sees (the body's 33 points and
// the hand's 21, in your own mirrored view, each 0…1 of the frame) into what the Buddy adds to its
// pose, so it moves its arms and head the way you move yours, as a mirror would. Pure: nothing
// here opens a camera, and no picture ever reaches it, only the points.
import { REST_ARM, REST_FORE } from "./render/body";
import { noDelta, type PoseDelta } from "./types";

/** A body point: across, down, and how sure the camera is of it (0…1). */
export type BodyPoints = readonly (readonly number[])[];
/** A hand point: across and down. */
export type HandPoints = readonly (readonly number[])[];

/** A point the camera is less sure of than this is left alone. */
const SURE = 0.5;
/** Where the body's points are in MediaPipe's list. */
const NOSE = 0, EAR_A = 7, EAR_B = 8, SHOULDER_A = 11, SHOULDER_B = 12, ELBOW_A = 13, ELBOW_B = 14, WRIST_A = 15, WRIST_B = 16;
/** How far the head tips with yours, at most, in radians. */
export const MIRROR_ROLL = 0.42;
/** A hand held up with no body in view lifts that arm to here: the upper arm, then the bend at the elbow. */
export const HAND_UP = { arm: 1.1, fore: 1.7 } as const;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
/** An angle brought back to −π…π. */
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * What the Buddy adds to its pose to copy a body, or null when the camera sees too little to copy.
 * Whichever of your shoulders is further left on screen drives the Buddy's arm on the left of the
 * screen, so it always reads as a mirror. A part the camera is not sure of stays at rest.
 */
export function mirrorDelta(body: BodyPoints | null | undefined, hand?: HandPoints | null): PoseDelta | null {
  const d = noDelta();
  const sure = (i: number): boolean => !!body && !!body[i] && body[i].length >= 3 && body[i][2] >= SURE;
  const shoulders = !!body && body.length >= 17 && sure(SHOULDER_A) && sure(SHOULDER_B);
  if (!shoulders) {
    // No body in view (a camera that sees only a raised hand): the Buddy raises the hand on that side.
    if (!hand || hand.length < 21) return null;
    const left = hand[0][0] < 0.5;
    d[left ? "armL" : "armR"] = HAND_UP.arm - REST_ARM;
    d[left ? "foreL" : "foreR"] = HAND_UP.fore - REST_FORE;
    return d;
  }
  const b = body!;
  const aLeft = b[SHOULDER_A][0] <= b[SHOULDER_B][0];
  const sides = [
    { side: -1 as const, sh: aLeft ? SHOULDER_A : SHOULDER_B, el: aLeft ? ELBOW_A : ELBOW_B, wr: aLeft ? WRIST_A : WRIST_B },
    { side: 1 as const, sh: aLeft ? SHOULDER_B : SHOULDER_A, el: aLeft ? ELBOW_B : ELBOW_A, wr: aLeft ? WRIST_B : WRIST_A },
  ];
  for (const { side, sh, el, wr } of sides) {
    if (!sure(el)) continue;
    // Angles as the pose has them: from straight down, opening outwards from the body.
    const arm = Math.atan2(side * (b[el][0] - b[sh][0]), b[el][1] - b[sh][1]);
    d[side < 0 ? "armL" : "armR"] = arm - REST_ARM;
    if (!sure(wr)) continue;
    const fore = wrap(Math.atan2(side * (b[wr][0] - b[el][0]), b[wr][1] - b[el][1]) - arm);
    d[side < 0 ? "foreL" : "foreR"] = fore - REST_FORE;
  }
  if (sure(EAR_A) && sure(EAR_B)) {
    const [l, r] = b[EAR_A][0] <= b[EAR_B][0] ? [b[EAR_A], b[EAR_B]] : [b[EAR_B], b[EAR_A]];
    // On screen +y is down, so a right ear that is lower is a head tipped clockwise: a turn the other way round for the pose.
    d.roll = clamp(-Math.atan2(r[1] - l[1], r[0] - l[0]), -MIRROR_ROLL, MIRROR_ROLL);
    if (sure(NOSE)) {
      const mid = (l[0] + r[0]) / 2, span = Math.max(1e-6, r[0] - l[0]);
      d.look = { x: clamp(((b[NOSE][0] - mid) / span) * 3, -1, 1), y: 0 };
      d.lookWeight = 0.85;
    }
  }
  return d;
}

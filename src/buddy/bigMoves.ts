// Lens Buddy: the moves with the whole body in them. Fists, a finger and thumbs, legs that step and
// kick, a turn, a flip and the dances. Each is a pure function of time like the smaller ones in
// moves.ts, which plays them: what it adds to the pose, `t` seconds into a clip `len` long.
import { APART, TOGETHER, TURN, arm, reach } from "./arms";
import { HOP_HIGH } from "./render/body";
import { DEG, mix, smooth, swell } from "./spring";
import type { PoseDelta } from "./types";

export type BigMoveId =
  | "sulk"
  | "thumbsUp" | "shush" | "facepalm" | "heart" | "kiss" | "flex" | "hug"
  | "backflip" | "twirl" | "kick" | "jacks" | "squats" | "balance" | "run" | "superhero"
  | "moonwalk" | "robot" | "floss" | "dab" | "airGuitar" | "disco" | "chicken" | "twist";

type Side = "L" | "R";
const BOTH: readonly Side[] = ["L", "R"];

/** A foot out of its place: out to its own side, up, forwards, and its toes up (+) or down. */
export function foot(d: PoseDelta, side: Side, out: number, up: number, on = 0, toe = 0): void {
  if (side === "L") {
    d.stepOutL += out;
    d.stepUpL += up;
    d.stepOnL += on;
    d.toeL += toe;
  } else {
    d.stepOutR += out;
    d.stepUpR += up;
    d.stepOnR += on;
    d.toeR += toe;
  }
}
/** Up on its toes by `e`: the heel leaves the floor and the toes stay on it. */
const tiptoe = (d: PoseDelta, side: Side, e: number): void => foot(d, side, 0, 0.075 * e, 0, -0.75 * e);
/** A hand that is closed by `e`. */
const fist = (d: PoseDelta, side: Side, e: number): void => {
  if (side === "L") d.curlL = Math.max(d.curlL, e);
  else d.curlR = Math.max(d.curlR, e);
};
/** A beat that goes from pose to pose and stands still in between: `at` counts the poses, `still` is the share of each it stands. */
const snap = (at: number, still: number): number => Math.floor(at) + smooth(0, 1 - still, at - Math.floor(at));

/**
 * One going round and round, `u` rounds in: through points that are evenly far apart in time, on a curve
 * with no corners.
 */
export function round(points: readonly (readonly number[])[], u: number, part: number): number {
  const n = points.length, at = (((u % 1) + 1) % 1) * n, i = Math.floor(at), k = at - i;
  const p = (j: number): number => points[(i + j + n) % n][part];
  const a = p(-1), b = p(0), c = p(1), e = p(2);
  return b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - e + k * (3 * (b - c) + e - a)));
}

/** One finger at the lips, the whole hand over the eyes, and on the crown. */
const LIPS = reach(0.045, 0.075, 1, "in");
const FACE = reach(0.045, -0.13, 1, "out");
const CROWN = reach(0.1, -0.4, 0, "out");
/** The two arms folded on the chest, one over the other, and round itself: a hand on each shoulder. */
const FOLDED = { L: reach(-0.05, 0.36, 1, "in"), R: reach(-0.05, 0.43, 1, "in") } as const;
const ROUND = { L: reach(-0.17, 0.3, 1, "in"), R: reach(-0.17, 0.32, 1, "in") } as const;
/** The hand of an arm bent across the face, elbow up: the face goes into its crook. */
const CROOK = { arm: 2.45, fore: 1.72, front: 1 } as const;
/** The mouth with the elbow up, and from there out to you. */
const LOVE = reach(0.05, -0.05, 1, "out"), OUT = { arm: 1.42, fore: 0.72 } as const;
/** Palms together over the head, the elbows a little out. */
const OVERHEAD = reach(0.03, -0.53, 0, "out");
/** A fist on the hip, elbow out. */
const HIP = reach(0.27, 0.74, 0, "in");
/** Guard: fists up in front of the chin. */
const GUARD = { arm: 0.12, fore: -2.6, front: 1 } as const;
/** One foot, once round while it runs: forwards, up, and the toes. It lands ahead, goes back under it, kicks up behind and comes through. */
const RUNS: readonly (readonly [number, number, number])[] = [
  [0.16, 0, 0], [-0.02, 0, 0], [-0.2, 0.02, -0.6], [-0.36, 0.17, -0.9], [-0.31, 0.38, -0.8], [-0.04, 0.42, -0.5], [0.18, 0.33, -0.1], [0.27, 0.12, 0.25],
];

export const BIG_MOVES: Record<BigMoveId, (d: PoseDelta, t: number, len: number) => void> = {
  sulk(d, t, len) {
    const e = swell(t, len, 0.3, 0.45);
    // Arms crossed, the head turned away with its nose in the air, and a foot that taps.
    const huff = swell(t - 0.25, 0.8, 0.18, 0.5);
    for (const side of BOTH) arm(d, side, FOLDED[side], swell(t, len, 0.35, 0.45));
    d.yaw = 21 * DEG * e;
    d.pitch = (5 + 4 * huff) * DEG * e;
    d.roll = -4 * DEG * e;
    d.lift = 0.02 * huff * e;
    d.look = { x: 0.75, y: 0.3 };
    d.lookWeight = 0.8 * e;
    d.squint = 0.5 * e;
    d.blinkL = d.blinkR = 0.32 * e;
    d.glow = -0.15 * e;
    // It looks out of the corner of its eye once, to see whether you noticed.
    const glance = swell(t - 1.7, 0.75, 0.12, 0.2);
    d.lookWeight *= 1 - glance;
    const tap = Math.max(0, Math.sin(TURN * 2.2 * (t - 0.5))) * swell(t - 0.5, len - 0.9, 0.2, 0.3);
    foot(d, "R", 0.03 * e, 0, 0, 0.6 * tap);
  },

  thumbsUp(d, t, len) {
    const e = swell(t, len, 0.2, 0.4);
    // The fist goes out to the side with the thumb over it, a small push, and a wink on that side.
    const push = swell(t - 0.34, 0.6, 0.12, 0.4);
    arm(d, "R", { arm: 0.62 + 0.14 * push, fore: 1.16 }, swell(t, len, 0.26, 0.4));
    d.curlR = d.thumbR = swell(t, len, 0.16, 0.3);
    d.blinkR = swell(t - 0.42, 0.62, 0.1, 0.24);
    d.blinkL = 0.16 * d.blinkR;
    d.roll = -7 * DEG * e;
    d.pitch = -5 * DEG * push;
    d.smile = 0.75 * e;
    d.lift = 0.012 * e;
    d.glow = 0.2 * e;
  },

  shush(d, t, len) {
    const e = swell(t, len, 0.25, 0.45);
    // A finger at the lips, a look left and right to see who heard, and back to you.
    arm(d, "R", LIPS, swell(t, len, 0.34, 0.42));
    d.curlR = d.fingerR = swell(t, len, 0.2, 0.35);
    const side = t < 1.35 ? -swell(t - 0.55, 0.5, 0.12, 0.14) + swell(t - 1.0, 0.5, 0.12, 0.16) : 0;
    d.look = { x: 0.7 * side, y: 0.02 };
    d.lookWeight = 0.9 * e;
    d.lean = 0.06 * e;
    d.pitch = -4 * DEG * e;
    d.squint = 0.3 * e;
    d.lift = -0.01 * e;
    d.crouch = 0.16 * e;
  },

  facepalm(d, t, len) {
    // The hand comes up, the face drops into it, and it shakes its head over it all.
    const hand = swell(t, len, 0.34, 0.5), e = swell(t - 0.22, len - 0.4, 0.22, 0.5);
    arm(d, "R", FACE, hand);
    d.pitch = -17 * DEG * e;
    d.lift = -0.03 * e;
    d.yaw = 5 * DEG * Math.sin(TURN * 1.3 * (t - 0.8)) * swell(t - 0.8, 1.1, 0.2, 0.3);
    d.blinkL = d.blinkR = smooth(0.2, 0.8, e);
    d.squint = 0.4 * e;
    d.crouch = 0.12 * e;
    d.glow = -0.25 * e;
    d.energy = -0.2 * e;
  },

  heart(d, t, len) {
    const e = swell(t, len, 0.3, 0.5);
    // Both arms over the head, the hands on the crown: the arms are the heart.
    for (const side of BOTH) arm(d, side, CROWN, swell(t, len, 0.36, 0.5));
    const s = Math.sin(TURN * 0.85 * (t - 0.3));
    d.sway = 0.035 * s * e;
    d.roll = -6 * DEG * s * e;
    d.crouch = 0.12 * (0.5 - 0.5 * Math.cos(TURN * 1.7 * (t - 0.3))) * e;
    d.smile = e;
    d.pitch = 2 * DEG * e;
    d.glow = 0.35 * e;
    d.energy = 0.4 * e;
  },

  kiss(d, t, len) {
    const e = swell(t, len, 0.2, 0.45);
    // A hand to the mouth, and out to you with the head after it.
    const off = smooth(0.74, 1.06, t);
    arm(d, "R", { arm: mix(LOVE.arm, OUT.arm, off), fore: mix(LOVE.fore, OUT.fore, off), front: 1 - off }, swell(t, len, 0.3, 0.5));
    d.blinkL = d.blinkR = 0.9 * swell(t - 0.3, 0.55, 0.14, 0.2);
    d.lean = (0.05 - 0.05 * swell(t, 0.8, 0.3, 0.2) + 0.045 * off) * e;
    d.pitch = (-5 + 10 * off) * DEG * e;
    d.roll = -7 * DEG * off * e;
    d.blinkR = Math.max(d.blinkR, swell(t - 1.15, 0.55, 0.1, 0.2));
    d.mouth = 0.16 * swell(t - 0.35, 0.45, 0.12, 0.15);
    d.smile = (0.2 + 0.8 * off) * e;
    d.glow = 0.3 * off * e;
  },

  flex(d, t, len) {
    const e = swell(t, len, 0.25, 0.45);
    // Elbows out, fists up, three pumps, and a proud look at one arm and then the other.
    const pump = Math.pow(0.5 - 0.5 * Math.cos(TURN * 1.35 * (t - 0.35)), 2) * swell(t - 0.35, len - 0.75, 0.1, 0.2);
    for (const side of BOTH) {
      arm(d, side, { arm: 1.5 + 0.08 * pump, fore: 1.72 + 0.42 * pump }, swell(t, len, 0.3, 0.45));
      fist(d, side, swell(t, len, 0.18, 0.35));
    }
    d.look = { x: t < len * 0.52 ? 0.85 : -0.85, y: 0.25 };
    d.lookWeight = 0.85 * swell(t - 0.3, len - 0.8, 0.2, 0.3);
    d.lift = 0.015 * e + 0.008 * pump;
    d.pitch = 4 * DEG * e;
    d.squint = 0.25 * pump;
    d.smile = 0.6 * e;
    d.crouch = 0.12 * pump;
    d.brisk = 0.35 * e;
    for (const side of BOTH) foot(d, side, 0.07 * e, 0);
  },

  hug(d, t, len) {
    const e = swell(t, len, 0.25, 0.5);
    // Arms wide open for you first, then round itself, a squeeze, and a slow rock.
    const open = swell(t, 1.0, 0.3, 0.3), close = swell(t - 0.72, len - 0.72, 0.4, 0.5);
    for (const side of BOTH) {
      arm(d, side, { arm: 1.28, fore: 0.28 }, open);
      arm(d, side, ROUND[side], close);
    }
    const s = Math.sin(TURN * 0.62 * (t - 0.9));
    d.sway = 0.03 * s * close;
    d.roll = (5 + 5 * s) * DEG * close;
    d.pitch = (5 * open - 7 * close) * DEG;
    d.blinkL = d.blinkR = 0.95 * smooth(0.3, 0.9, close);
    d.smile = e;
    d.lift = 0.012 * open - 0.016 * close;
    d.lean = 0.05 * open;
    d.crouch = 0.1 * close;
    d.glow = 0.3 * e;
  },

  backflip(d, t, len) {
    // Side on, down, up and over with its knees drawn in, and it lands on both feet facing you again.
    const off = 0.52, on = 1.24, air = t > off && t < on ? (t - off) / (on - off) : 0;
    d.turn = 1.35 * swell(t, 1.95, 0.36, 0.5);
    const down = swell(t - 0.12, 0.46, 0.24, 0.12), land = swell(t - on + 0.03, 0.55, 0.07, 0.4);
    d.crouch = Math.max(0.95 * down, 0.9 * land);
    d.hop = HOP_HIGH * Math.sin(Math.PI * air);
    // Its head goes back over its heels: on a page it faces right, so that is anticlockwise.
    d.flip = -TURN * smooth(off + 0.03, on - 0.1, t);
    const tuck = swell(t - off - 0.02, 0.62, 0.17, 0.2);
    for (const side of BOTH) {
      foot(d, side, 0, 0.6 * tuck, 0.26 * tuck, -0.35 * tuck);
      arm(d, side, { arm: 0.2, fore: -0.35, front: 1 }, down * (1 - tuck));
      arm(d, side, { arm: 2.75, fore: 0.1 }, swell(t - 0.4, 0.3, 0.1, 0.14));
      arm(d, side, { arm: 0.35, fore: 0.35, front: 1 }, tuck);
      // And there you are.
      arm(d, side, { arm: 2.35, fore: 0.25 }, swell(t - 1.5, len - 1.5, 0.3, 0.4));
      fist(d, side, 0.6 * tuck);
    }
    d.brisk = 0.8 * swell(t, 1.5, 0.2, 0.2);
    d.squint = 0.5 * tuck;
    d.wide = 0.2 * swell(t - 1.15, 0.5, 0.06, 0.3);
    d.smile = swell(t - 1.35, len - 1.35, 0.3, 0.4);
    d.pitch = 4 * DEG * d.smile;
    d.gustY = -0.5 * Math.sin(TURN * air);
  },

  twirl(d, t, len) {
    // It winds up, goes once round on the toes of one foot, and opens its arms to you.
    const wind = swell(t, 0.5, 0.22, 0.2), round = smooth(0.32, 1.42, t), high = swell(t - 0.3, 1.2, 0.24, 0.26);
    d.turn = -0.35 * wind + TURN * round;
    for (const side of BOTH) arm(d, side, { arm: 2.45, fore: 0.62 }, high);
    arm(d, "L", { arm: 1.1, fore: 0.3 }, wind * (1 - high));
    arm(d, "R", reach(0.08, 0.5, 1, "in"), wind * (1 - high));
    // The other foot at the knee, knee out to the side.
    foot(d, "R", -0.1 * high, 0.44 * high, 0.05 * high, -0.95 * high);
    d.knees = high;
    tiptoe(d, "L", high);
    d.crouch = 0.35 * swell(t, 0.42, 0.2, 0.18);
    const open = swell(t - 1.4, len - 1.4, 0.26, 0.4);
    for (const side of BOTH) arm(d, side, { arm: 1.15, fore: 0.3 }, open);
    d.smile = Math.max(0.5 * high, open);
    d.pitch = 5 * DEG * high - 6 * DEG * swell(t - 1.45, 0.7, 0.24, 0.3);
    d.lift = 0.015 * high;
  },

  kick(d, t, len) {
    // Fists up, the knee comes up, the leg goes out to the side and back the way it came.
    const guard = swell(t, len, 0.2, 0.4), up = swell(t - 0.34, 0.98, 0.22, 0.3), out = swell(t - 0.52, 0.5, 0.12, 0.2);
    for (const side of BOTH) {
      arm(d, side, GUARD, guard);
      fist(d, side, swell(t, len, 0.12, 0.35));
    }
    // The arm on the side of the leg drops back for balance.
    arm(d, "R", { arm: 0.75, fore: 0.35 }, 0.9 * out);
    foot(d, "R", mix(0.05, 0.72, out) * up, mix(0.5, 0.78, out) * up, 0.12 * up * (1 - out), mix(-0.3, 1.0, out) * up);
    d.sway = -0.08 * up;
    d.roll = 7 * DEG * up;
    d.look = { x: 0.85, y: 0.05 };
    d.lookWeight = 0.9 * swell(t, len, 0.2, 0.4);
    d.squint = 0.4 * guard;
    d.crouch = 0.3 * swell(t, 0.5, 0.2, 0.2) + 0.12 * up;
    d.mouth = 0.4 * swell(t - 0.54, 0.34, 0.06, 0.2);
    d.brisk = 0.9 * guard;
  },

  jacks(d, t, len) {
    // Out and in on the beat: arms over the head as the feet go apart.
    const e = swell(t, len, 0.12, 0.25), open = 0.5 - 0.5 * Math.cos((TURN * t) / JACK_S), hop = Math.abs(Math.sin((TURN * t) / JACK_S));
    for (const side of BOTH) {
      arm(d, side, { arm: mix(0.24, 2.72, open), fore: mix(0.05, 0.18, open) }, e);
      foot(d, side, 0.27 * open * e, 0);
    }
    d.hop = 0.075 * hop * e;
    d.crouch = 0.22 * (1 - hop) * e;
    d.smile = 0.5 * e;
    d.squint = 0.1 * e;
    d.energy = 0.5 * e;
    d.brisk = e;
  },

  squats(d, t, len) {
    // Hands together at the chest, down with the knees over the toes, and up.
    const e = swell(t, len, 0.2, 0.3), low = smooth(0.08, 0.92, 0.5 - 0.5 * Math.cos((TURN * t) / SQUAT_S));
    for (const side of BOTH) {
      arm(d, side, TOGETHER, e);
      foot(d, side, 0.13 * e, 0);
    }
    d.sink = 0.52 * low * e;
    d.knees = 0.75 * low * e;
    d.pitch = (4 * low - 1) * DEG * e;
    d.squint = 0.35 * low * e;
    d.lift = 0.012 * (1 - low) * e;
    d.smile = 0.3 * e;
    d.energy = 0.35 * e;
    d.brisk = 0.5 * e;
  },

  balance(d, t, len) {
    // On one foot, the other at the knee, palms together over the head. It wavers, and doesn't fall.
    const e = swell(t, len, 0.5, 0.5), waver = Math.sin(TURN * 0.55 * t) * Math.sin(TURN * 0.21 * t + 0.6) * swell(t - 0.5, len - 1, 0.4, 0.4);
    for (const side of BOTH) arm(d, side, OVERHEAD, swell(t - 0.18, len - 0.18, 0.5, 0.45));
    foot(d, "R", -0.12 * e, 0.42 * e, 0.06 * e, -0.9 * e);
    d.knees = e;
    d.sway = (-0.07 + 0.012 * waver) * e;
    d.roll = -3.2 * DEG * waver * e;
    foot(d, "L", 0, 0, 0, 0.12 * waver * e);
    d.lift = 0.015 * e;
    d.blinkL = d.blinkR = 0.9 * swell(t - 0.7, len - 1.3, 0.3, 0.3);
    d.smile = 0.4 * e;
    d.glow = 0.15 * e;
    d.energy = -0.3 * e;
  },

  run(d, t, len) {
    const e = swell(t, len, 0.35, 0.45);
    // On the spot, side on: each foot goes round, and the arm on the other side goes forward with it.
    d.turn = 1.2 * e;
    const u = t / STRIDE_S;
    for (const [side, at] of [["L", u], ["R", u + 0.5]] as const) {
      foot(d, side, -0.05 * e, Math.max(0, round(RUNS, at, 1)) * e, round(RUNS, at, 0) * e, round(RUNS, at, 2) * e);
      const swing = 0.5 - 0.5 * Math.cos(TURN * (at - 0.92));
      arm(d, side, { arm: mix(0.3, 0.05, swing), fore: mix(-0.2, -2.35, swing), front: mix(0.1, 1, swing) }, e);
      fist(d, side, 0.9 * e);
    }
    // Both feet are off the floor twice in each round.
    d.hop = 0.06 * (0.5 - 0.5 * Math.cos(2 * TURN * (u - 0.125))) * e;
    d.pitch = -3 * DEG * e;
    d.lean = 0.05 * e;
    d.smile = 0.35 * e;
    d.gustX = -0.45 * e;
    d.energy = 0.6 * e;
    d.brisk = e;
  },

  superhero(d, t, len) {
    const e = swell(t, len, 0.3, 0.5);
    // Fists on the hips, feet apart, chin up, and wind in whatever it wears.
    for (const side of BOTH) {
      arm(d, side, HIP, swell(t, len, 0.34, 0.45));
      fist(d, side, swell(t, len, 0.2, 0.4));
      foot(d, side, 0.12 * e, 0);
    }
    d.turn = 0.3 * e;
    d.look = { x: 0.55, y: 0.6 };
    d.lookWeight = 0.85 * e;
    d.pitch = 5 * DEG * e;
    d.lift = 0.028 * e;
    d.smile = 0.35 * e;
    d.glow = 0.25 * e;
    d.energy = 0.5 * e;
    // The wind comes and goes.
    d.gustX = (0.75 + 0.25 * Math.sin(5.3 * t) * Math.sin(1.7 * t)) * e;
  },

  moonwalk(d, t, len) {
    // Side on, four steps back that look like steps forward, round once, and up on its toes with a
    // hand at the brim of a hat.
    const go = smooth(0, 0.55, t), back = WALK_AT + WALK_STEPS * WALK_S, round = smooth(back - 0.05, back + 0.7, t);
    d.turn = 1.28 * go * (1 - round) + TURN * round;
    const walked = Math.min(Math.max((t - WALK_AT) / WALK_S, 0), WALK_STEPS), walks = swell(t - WALK_AT + 0.25, back - WALK_AT + 0.3, 0.25, 0.3);
    d.glide = mix(WALK_WIDE, -WALK_WIDE, walked / WALK_STEPS) * go * (1 - round);
    for (const [side, at] of [["L", 0], ["R", 1]] as const) {
      // Half the time a foot slides back flat, half the time it stands on its toes while the body goes by.
      const u = (((walked + at) % 2) + 2) % 2, flat = u < 1, on = flat ? 1 - 2 * u : 2 * (u - 1) - 1;
      const heel = flat ? 1 - smooth(0, 0.22, u) : smooth(0, 0.25, u - 1);
      foot(d, side, -0.03 * walks, 0.085 * heel * walks, 0.13 * on * walks, -0.8 * heel * walks);
    }
    // Loose arms, one in front, and a head that goes with the beat.
    const beat = Math.sin(Math.PI * walked);
    arm(d, "R", { arm: 0.22 + 0.1 * beat, fore: 0.5 }, walks);
    arm(d, "L", { arm: 0.25, fore: 0.75 - 0.1 * beat, front: 0.7 }, walks);
    d.pitch = (-7 + 4 * beat) * DEG * walks;
    d.lean = 0.03 * walks;
    d.crouch = 0.18 * walks;
    // The end of it.
    const end = swell(t - back - 0.25, len - back - 0.25, 0.4, 0.45);
    for (const side of BOTH) tiptoe(d, side, end);
    arm(d, "R", reach(0.15, -0.26, 1, "out"), end);
    arm(d, "L", { arm: 0.95, fore: 0.1 }, end);
    d.look = { x: 0, y: -0.1 };
    d.lookWeight = 0.7 * end;
    d.pitch -= 8 * DEG * end;
    d.smile = 0.3 * walks + 0.6 * end;
    d.brisk = 0.35;
  },

  robot(d, t, len) {
    const e = swell(t, len, 0.2, 0.4);
    // Everything goes in straight lines from one pose to the next, and stops there.
    const n = ROBOT.length, at = snap(t / ROBOT_S, 0.62), i = Math.floor(at), k = at - i;
    const from = ROBOT[i % n], to = ROBOT[(i + 1) % n], of = (part: 0 | 1 | 2 | 3 | 4 | 5 | 6): number => mix(from[part], to[part], k);
    arm(d, "L", { arm: of(0), fore: of(1) }, e);
    arm(d, "R", { arm: of(2), fore: of(3) }, e);
    d.turn = of(4) * e;
    d.yaw = of(5) * e;
    d.roll = of(6) * e;
    d.crouch = 0.14 * (1 - Math.abs(2 * k - 1)) * e;
    d.look = { x: 0, y: 0 };
    d.lookWeight = e;
    d.squint = 0.3 * e;
    d.wide = 0.06 * e;
    d.glow = (0.1 + 0.5 * (k > 0.02 && k < 0.98 ? 1 : 0)) * e;
    d.brisk = e;
  },

  floss(d, t, len) {
    const e = swell(t, len, 0.25, 0.4);
    // Both fists to one side and the hips to the other, and again, and again.
    const s = Math.sin((TURN * t) / FLOSS_S), l = Math.max(0, -s), r = Math.max(0, s);
    // s > 0: to the right of the screen. The arm that crosses goes in front.
    arm(d, "R", { arm: 0.1 + 0.78 * s, fore: 0.05, front: 0.6 * smooth(0.02, 0.4, l) }, e);
    arm(d, "L", { arm: 0.1 - 0.78 * s, fore: 0.05, front: 0.6 * smooth(0.02, 0.4, r) }, e);
    for (const side of BOTH) fist(d, side, swell(t, len, 0.15, 0.3));
    d.sway = -0.085 * s * e;
    d.roll = 3 * DEG * s * e;
    d.crouch = (0.16 + 0.16 * Math.abs(s)) * e;
    d.look = { x: 0, y: 0.05 };
    d.lookWeight = 0.6 * e;
    d.smile = 0.35 * e;
    d.energy = 0.6 * e;
    d.brisk = e;
  },

  dab(d, t, len) {
    const e = swell(t, len, 0.16, 0.4);
    // One arm out long, and the face into the crook of the other.
    arm(d, "R", { arm: 2.02, fore: 0.06 }, swell(t, len, 0.18, 0.42));
    arm(d, "L", CROOK, swell(t, len, 0.18, 0.42));
    d.roll = 13 * DEG * e;
    d.pitch = -21 * DEG * e;
    d.yaw = -10 * DEG * e;
    d.lift = -0.035 * e;
    d.sway = -0.05 * e;
    d.crouch = 0.28 * e;
    d.blinkL = d.blinkR = 0.9 * smooth(0.3, 0.8, e);
    d.smile = 0.5 * e;
    foot(d, "R", 0.12 * e, 0);
    d.glow = 0.2 * e;
    d.brisk = 0.8 * swell(t, 0.7, 0.1, 0.2);
  },

  airGuitar(d, t, len) {
    const e = swell(t, len, 0.28, 0.4);
    // One hand on the neck, the other over the strings, the head on the beat; it ends on a windmill.
    const beat = TURN * 1.7 * t, strum = Math.sin(2 * beat), wind = swell(t - (len - 1.25), 0.85, 0.2, 0.25);
    arm(d, "L", { arm: 0.86 + 0.06 * Math.sin(0.5 * beat), fore: 1.05 + 0.12 * Math.sin(beat), front: 0.35 }, e);
    d.curlL = 0.75 * swell(t, len, 0.2, 0.3);
    arm(d, "R", reach(0.12, 0.68 + 0.09 * strum * (1 - wind), 1, "in"), e * (1 - wind));
    arm(d, "R", { arm: 2.7 - 2.3 * smooth(0.42, 0.72, t - (len - 1.25)), fore: 0.1, front: smooth(0.45, 0.7, t - (len - 1.25)) }, wind);
    fist(d, "R", 0.8 * e);
    for (const side of BOTH) foot(d, side, 0.17 * e, 0);
    d.knees = 0.35 * e;
    d.crouch = (0.2 + 0.12 * Math.max(0, Math.cos(beat))) * e;
    foot(d, "L", 0, 0, 0, 0.55 * Math.max(0, Math.sin(beat)) * e);
    d.turn = 0.32 * e;
    d.pitch = (-6 - 12 * Math.max(0, Math.cos(beat))) * DEG * e * (1 - wind) + 10 * DEG * wind;
    d.roll = 4 * DEG * Math.sin(0.5 * beat) * e;
    d.blinkL = d.blinkR = 0.8 * e * (1 - wind);
    d.mouth = 0.45 * wind;
    d.smile = 0.6 * e;
    d.energy = 0.7 * e;
    d.glow = 0.2 * e;
    d.brisk = e;
  },

  disco(d, t, len) {
    const e = swell(t, len, 0.25, 0.4);
    // A finger to the ceiling and down across the body, twice on one side and twice on the other.
    const half = Math.min(2.4, len), first = Math.floor(t / half) % 2 === 0, u = t % half, own = swell(u, Math.min(half, len - t + u), 0.2, 0.2);
    const [up, other]: [Side, Side] = first ? ["R", "L"] : ["L", "R"], way = first ? 1 : -1;
    const high = smooth(0.15, 0.85, 0.5 + 0.5 * Math.cos((TURN * (u - 0.36)) / DISCO_S));
    arm(d, up, { arm: 2.28, fore: 0.08 }, own * high);
    arm(d, up, reach(-0.1, 0.72, 1, "in"), own * (1 - high));
    arm(d, other, HIP, own);
    fist(d, other, own);
    if (up === "R") d.curlR = d.fingerR = own;
    else d.curlL = d.fingerL = own;
    d.sway = -0.075 * way * mix(-0.6, 1, high) * own;
    d.roll = way * mix(5, -7, high) * DEG * own;
    d.look = { x: way * mix(-0.25, 0.55, high), y: mix(-0.25, 0.6, high) };
    d.lookWeight = 0.8 * own;
    foot(d, up, 0.16 * own, 0, 0, -0.5 * high * own);
    d.crouch = 0.2 * (1 - high) * own;
    d.smile = 0.8 * e;
    d.energy = 0.6 * e;
    d.glow = 0.2 * e;
    d.brisk = 0.75 * e;
  },

  chicken(d, t, len) {
    const e = swell(t, len, 0.2, 0.35), part = 1.1, i = Math.floor(t / part) % 4, u = t % part, own = swell(u, Math.min(part, len - t + u), 0.16, 0.14);
    // Beaks, wings, tail feathers, and four claps: four of each.
    const beat = 0.5 - 0.5 * Math.cos((TURN * 4 * u) / part);
    if (i === 0) {
      for (const side of BOTH) {
        arm(d, side, { arm: 0.72, fore: 1.75 }, own);
        fist(d, side, 0.75 * beat * own);
      }
    } else if (i === 1) {
      // Hands tucked into its sides: the elbows are the wings.
      for (const side of BOTH) arm(d, side, { arm: mix(0.62, 1.5, beat), fore: mix(-2.0, -2.45, beat) }, own);
      for (const side of BOTH) fist(d, side, 0.8 * own);
    } else if (i === 2) {
      for (const side of BOTH) arm(d, side, HIP, own);
      d.sway = 0.085 * Math.sin((TURN * 4 * u) / part) * own;
      d.sink = 0.2 * own;
      d.knees = 0.7 * own;
    } else {
      const hands = { arm: mix(APART.arm, TOGETHER.arm, 1.25 * beat), fore: mix(APART.fore, TOGETHER.fore, beat), front: 1 };
      for (const side of BOTH) arm(d, side, hands, own);
    }
    d.crouch = 0.14 * beat * e;
    d.roll = 5 * DEG * Math.sin((TURN * 2 * u) / part) * e;
    d.smile = 0.9 * e;
    d.energy = 0.6 * e;
    d.brisk = e;
  },

  twist(d, t, len) {
    const e = swell(t, len, 0.25, 0.4);
    // The hips one way and the arms the other, down to the floor and up again.
    const s = Math.sin((TURN * t) / TWIST_S), low = 0.5 - 0.5 * Math.cos((TURN * t * Math.max(1, Math.round(len / 4))) / len);
    d.turn = 0.5 * s * e;
    d.yaw = -0.42 * s * e;
    for (const side of BOTH) {
      const way = side === "L" ? -1 : 1;
      arm(d, side, { arm: 0.62 + 0.25 * way * s, fore: 1.15 - 0.45 * way * s, front: 0.35 + 0.3 * way * s }, e);
      fist(d, side, 0.85 * e);
      foot(d, side, 0.05 * e, 0.05 * Math.max(0, way * s) * e, 0, -0.45 * Math.max(0, way * s) * e);
    }
    d.sink = 0.34 * low * e;
    d.knees = 0.4 * low * e;
    d.sway = 0.03 * s * e;
    d.smile = 0.85 * e;
    d.energy = 0.6 * e;
    d.brisk = e;
  },
};

/** How long one of each takes, in seconds: a jumping jack, a squat, two steps of a run, there and back for a floss, a finger up and down, a twist. */
export const JACK_S = 0.8;
export const SQUAT_S = 1.6;
export const STRIDE_S = 0.6;
export const FLOSS_S = 0.72;
const DISCO_S = 1.12;
export const TWIST_S = 0.72;
/** The moonwalk's steps: when they begin, how many, how long each is, and how far to each side they go. */
const WALK_AT = 0.7, WALK_STEPS = 4, WALK_S = 0.62, WALK_WIDE = 0.4;
/** The robot's poses, and how long it is in each: both arms (upper, bend), then how far round, the head's turn and its tilt. */
const ROBOT_S = 0.44;
const UP = Math.PI / 2;
const ROBOT: readonly (readonly [number, number, number, number, number, number, number])[] = [
  [0.25, 1.32, 0.25, 1.32, 0, 0, 0],
  [UP, -UP, UP, UP, 0, 0.3, 0],
  [UP, UP, UP, -UP, 0, -0.3, 0],
  [UP, UP, UP, -UP, 0.45, 0.2, 0.16],
  [UP, -UP, UP, UP, -0.45, -0.2, -0.16],
  [UP, 0, UP, 0, 0, 0, 0.2],
  [0.25, 1.32, UP, UP, 0, 0.3, 0],
];

// Lens Buddy: the figure below the head. Where every joint is for a pose, worked out on the CPU so
// the shader only has to draw soft shapes between the points it is handed. Pure: a test can ask where
// a hand or a foot is without a canvas.
//
// Block units, as the layout uses them: the origin is under the chin, +y is down, the head is 0.4
// tall. "Left" is the left of the screen.
import type { BuddyPose, BuddyWho } from "../types";

/** One body's measurements. Changing a number here reshapes that Buddy everywhere it is drawn. */
export interface Build {
  /** Half the neck's width. */
  neck: number;
  /** The slope from the neck out to the shoulders: how far down its middle is, and its radii. */
  slope: readonly [number, number, number];
  /** A shoulder joint: how far out from the middle, how far down. */
  shoulder: readonly [number, number];
  /** The chest, a rounded slab: how far down its middle is, half its width and height. */
  chest: readonly [number, number, number];
  /** The waist, an oval: how far down its middle is, and its radii. */
  waist: readonly [number, number, number];
  /** The hips, a bar with round ends and a flat underside, so the legs part at a small notch: how far down its middle is, half its width and height. */
  hips: readonly [number, number, number];
  upperArm: number;
  foreArm: number;
  /** An arm's thickness at the shoulder, the elbow and the wrist (radii). */
  armThick: readonly [number, number, number];
  /** A hand's length, from the wrist to the fingertips. */
  hand: number;
  /** A hip joint: how far out, how far down. */
  hip: readonly [number, number];
  thigh: number;
  shin: number;
  /** A leg's thickness at the hip, the knee, the calf and the ankle (radii). */
  legThick: readonly [number, number, number, number];
  /** Half the distance between the ankles. */
  stance: number;
  /** A foot's length, from the back of the heel to the toes. */
  foot: number;
}

/**
 * Both stand a little under six heads tall, the proportions of the figure the Buddy was drawn from
 * (docs/plans/lens-buddy.md, the third ask): a short neck, round shoulders, arms that hang a little
 * out from the sides with mitten hands at mid thigh, a waist a touch narrower than the hips, and long
 * legs on turned-out feet. Ray's numbers were fitted to that figure's outline. Iris is as tall, but
 * for her smaller feet, with narrower shoulders, more of a waist and finer limbs.
 */
export const BUILDS: Record<BuddyWho, Build> = {
  ray: {
    neck: 0.073, slope: [0.201, 0.302, 0.128], shoulder: [0.25, 0.242],
    chest: [0.338, 0.204, 0.174], waist: [0.622, 0.193, 0.293], hips: [0.805, 0.219, 0.118],
    upperArm: 0.345, foreArm: 0.274, armThick: [0.063, 0.06, 0.039], hand: 0.205,
    hip: [0.119, 0.896], thigh: 0.391, shin: 0.447, legThick: [0.111, 0.074, 0.078, 0.049], stance: 0.159, foot: 0.203,
  },
  iris: {
    neck: 0.064, slope: [0.2, 0.274, 0.12], shoulder: [0.226, 0.242],
    chest: [0.335, 0.184, 0.172], waist: [0.6, 0.158, 0.27], hips: [0.805, 0.204, 0.118],
    upperArm: 0.338, foreArm: 0.268, armThick: [0.052, 0.049, 0.033], hand: 0.186,
    hip: [0.112, 0.896], thigh: 0.391, shin: 0.447, legThick: [0.102, 0.064, 0.067, 0.042], stance: 0.138, foot: 0.182,
  },
};

/**
 * A hand is a mitten: a palm, the fingers as one, and a thumb. Each number is in hand lengths, in
 * the hand's own space: the first runs along the forearm from the wrist, the second across it
 * towards the thumb, and a third is a radius. The shader draws it from these.
 */
export const HAND = {
  /** An oval: its middle, then its radii along and across. */
  palm: [0.223, 0.049, 0.302, 0.229],
  /** The fingers bend once: three points, each with how thick the fingers are there. */
  fingers: [[0.476, -0.01, 0.171], [0.756, 0.052, 0.134], [0.99, 0.262, 0.08]],
  /** The thumb, from its root in the palm to its tip. */
  thumb: [[0.244, 0.232, 0.109], [0.656, 0.383, 0.063]],
  /** Where a hand grips what it holds, along the forearm from the wrist. */
  grip: 0.4,
  /**
   * Closed round a handle or a string: where the fingers' two far points go, and the thumb's tip,
   * which folds over them. A fist is about three quarters of an open hand long.
   */
  fist: { fingers: [[0.6, 0.03, 0.176], [0.655, 0.15, 0.146]], thumb: [0.5, 0.3, 0.092] },
  /** Closed but for one finger, straight on from the forearm. */
  point: [[0.66, 0.075, 0.106], [1.16, 0.1, 0.066]],
  /** Closed but for its thumb. */
  thumbUp: [0.41, 0.67, 0.096],
  /** How much of a web the thumb has, on an open hand and on one that is closed. */
  web: [0.03, 0.08],
} as const;

/** What a hand does, 0…1 each: closed, one finger straight, the thumb up. */
export interface HandPose {
  curl: number;
  finger: number;
  thumb: number;
}

/**
 * The shape of a hand as it is drawn: the fingers' two far points and the thumb's tip, each with how
 * thick it is there, and the thumb's web. Four numbers each. One that has something in it (`grip`)
 * keeps hold of it.
 */
export function handShape({ curl, finger, thumb }: HandPose, grip = 0, out: Float32Array = new Float32Array(12), at = 0): Float32Array {
  const free = 1 - clamp(grip, 0, 1), point = clamp(finger, 0, 1) * free, up = clamp(thumb, 0, 1) * free;
  const shut = Math.max(clamp(grip, 0, 1), clamp(curl, 0, 1) * free, point, up);
  const bend = (open: number, closed: number): number => open + (closed - open) * shut;
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 2; i++) {
      const v = bend(HAND.fingers[i + 1][k], HAND.fist.fingers[i][k]);
      out[at + i * 4 + k] = v + (HAND.point[i][k] - v) * point;
    }
    const v = bend(HAND.thumb[1][k], HAND.fist.thumb[k]);
    out[at + 8 + k] = v + (HAND.thumbUp[k] - v) * up;
  }
  out[at + 3] = out[at + 7] = 0;
  // A thumb that is up stands clear of the fist.
  out[at + 11] = bend(HAND.web[0], HAND.web[1]) * (1 - 0.5 * up);
  return out;
}

/**
 * A foot, in foot lengths from the ankle: the first number runs out to the side, the second down,
 * and a third is a radius. The heel sits under the ankle; the front of the foot turns out and lies
 * flat on the ground.
 */
export const FOOT = {
  heel: [-0.005, 0.498, 0.276],
  /** The front of the foot, from the ball to the toes: how far out each is, and its radius. Both rest on the sole. */
  ball: [0.32, 0.261],
  toes: [0.542, 0.177],
  /** How far below the ankle the ground is. */
  sole: 1.01,
  /** A foot turns out: this much of it goes to the side, and this much forwards. */
  way: [0.7, 0.72],
} as const;

/** How far the hips come down when the knees are fully bent. */
export const CROUCH_DROP = 0.2;
/**
 * Bent knees come towards the viewer, so a crouching leg looks shorter: by this much of its length
 * when the knees are fully bent. What is left of the bend shows as knees a little further apart.
 */
export const FORESHORTEN_LEG = 0.18;
/**
 * An arm whose hand has come in front of the body points towards the viewer, so it looks shorter:
 * the upper arm by this much of its length, and the forearm a little.
 */
export const FORESHORTEN_UPPER = 0.55;
export const FORESHORTEN_FORE = 0.12;
/** A resting arm: a little out from the side, the forearm a little in. */
export const REST_ARM = 0.174;
export const REST_FORE = -0.049;
/** The highest a jump goes: the pool of light under the feet is at its tightest there. */
export const HOP_HIGH = 0.28;

/** Where each point sits in `BodyRig.joints` (two numbers each: x, then y). */
export const J = {
  shoulderL: 0, elbowL: 1, wristL: 2, shoulderR: 3, elbowR: 4, wristR: 5,
  hipL: 6, kneeL: 7, ankleL: 8, hipR: 9, kneeR: 10, ankleR: 11,
  handL: 12, handR: 13, footL: 14, footR: 15,
} as const;
export const JOINTS = 16;

export interface BodyRig {
  /** Sixteen points (see `J`), x then y. A hand's point is where it grips; a foot's is its toes. */
  joints: Float32Array;
  /** Chest, waist, hips: the middle's x and y, then half the width and height. */
  torso: Float32Array;
  /** The middle of the shoulders. */
  shoulderX: number;
  /** How far the upper body has come down (+) or gone up (−) from standing. */
  drop: number;
  /** Where the head rides, from its resting place. */
  headX: number;
  headY: number;
  /** Which edge of each hand its thumb is on, left hand then right (see `thumbSide`). */
  thumbs: [number, number];
  /** The ground under the feet: its middle x and y, half the width of the pool of light there, and how high the feet are (0 on the ground … 1 well off it). */
  ground: [number, number, number, number];
  /** For each leg, left then right: how much of it has left its place (0…1), how far its knee and its ankle are towards the viewer, and how far its toes are up, in radians. */
  legs: Float32Array;
}

export function newBodyRig(): BodyRig {
  return { joints: new Float32Array(JOINTS * 2), torso: new Float32Array(12), shoulderX: 0, drop: 0, headX: 0, headY: 0, thumbs: [1, 1], ground: [0, 0, 0, 0], legs: new Float32Array(8) };
}

/**
 * Standing legs are this much of their full length: a hair short of straight, so a knee never locks
 * backwards, and so little short that the legs still read as straight.
 */
const STAND = 0.99995;

/** Where a standing Buddy's ankles are. */
export function restAnkleY(b: Build): number {
  const reach = (b.thigh + b.shin) * STAND;
  const out = b.stance - b.hip[0];
  return b.hip[1] + Math.sqrt(reach * reach - out * out);
}

/** The ground: the underside of the feet of a standing Buddy. */
export function soleY(b: Build): number {
  return restAnkleY(b) + b.foot * FOOT.sole;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (from: number, to: number, v: number): number => {
  const t = clamp((v - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

/** How far a free hand's forearm swings out from hanging before the thumb comes over the top, in radians. */
const THUMB_TURNS_AT = 70 * (Math.PI / 180);
/** How quickly the hand turns over as the forearm passes that angle. */
const THUMB_TURN = 3.5;

/**
 * Which edge of a hand its thumb is on: 1 is the edge that faces the body when the arm hangs, −1 is
 * the other, and in between the hand is turning over and is seen edge on, its thumb behind it.
 *
 * A hand turns as a person's does. While the arm hangs, the thumb is towards the body. As the forearm
 * lifts out to the side it comes uppermost, so a hand held up shows its palm with the thumb towards
 * the head. A hand that has come in front of the body keeps its thumb uppermost wherever it is.
 *
 * `fore` is the forearm's angle from straight down, opening outwards; `front` is how far the hand
 * has come in front of the body (0…1).
 */
export function thumbSide(fore: number, front = 0): number {
  const f = clamp(front, 0, 1);
  // The way the thumb leans: inwards and a little up for a free hand, straight up for a hand in front.
  const inwards = Math.sin(THUMB_TURNS_AT) * (1 - f), up = Math.cos(THUMB_TURNS_AT) + (1 - Math.cos(THUMB_TURNS_AT)) * f;
  const lean = (Math.cos(fore) * inwards - Math.sin(fore) * up) / Math.hypot(inwards, up);
  return clamp(lean * THUMB_TURN, -1, 1);
}

export type BodyPose = Pick<
  BuddyPose,
  "armL" | "foreL" | "armR" | "foreR" | "handL" | "handR" | "hop" | "sway" | "crouch" | "bodyShift" | "breath"
> &
  Partial<Pick<BuddyPose, "stepOutL" | "stepUpL" | "stepOnL" | "toeL" | "stepOutR" | "stepUpR" | "stepOnR" | "toeR" | "knees" | "sink">>;

/** A leg has left its place once its foot is this far from there (block units). */
const LEFT_AT = 0.06;
/** A foot this far off the floor carries no weight. */
const LIFTED = 0.05;

/**
 * The knee between a hip and an ankle that is `dx`, `dy`, `dz` from it, in the hip's own space. A knee
 * bends forwards on a leg that hangs and upwards on one held out in front, a little out to its own side
 * (`side`), and all the way out where the knees turn out (`open`, 0…1).
 */
function kneeOf(dx: number, dy: number, dz: number, thigh: number, shin: number, side: number, open: number): [number, number, number] {
  const far = Math.hypot(dx, dy, dz) || 1e-6;
  const ux = dx / far, uy = dy / far, uz = dz / far, aside = Math.abs(ux);
  let px = side * mix(0.22, 1.6, open), py = -uz - 0.35 * aside, pz = uy * (1 - 0.6 * open) + 0.45 * aside;
  // Square to the leg.
  const along = px * ux + py * uy + pz * uz;
  px -= along * ux;
  py -= along * uy;
  pz -= along * uz;
  const long = Math.hypot(px, py, pz) || 1e-6;
  const down = (thigh * thigh - shin * shin + far * far) / (2 * far), off = Math.sqrt(Math.max(thigh * thigh - down * down, 0)) / long;
  return [ux * down + px * off, uy * down + py * off, uz * down + pz * off];
}

/**
 * Every joint for a pose.
 *
 * The arms go by angles: the shoulder swings the upper arm, the elbow bends the forearm, and the
 * hand carries straight on from the forearm. The legs go the other way round: the feet stay where
 * they stand and the knees bend to fit, so a sway or a crouch never slides a foot. A foot that steps
 * out of its place takes the leg with it, as far as the leg goes, and the hips come down for a wide
 * stance. A hop lifts the whole figure.
 */
export function bodyRig(pose: BodyPose, b: Build, out: BodyRig = newBodyRig()): BodyRig {
  const sway = pose.sway, shift = pose.bodyShift, breath = pose.breath;
  const crouch = clamp(pose.crouch, 0, 1), sink = pose.sink ?? 0, open = clamp(pose.knees ?? 0, 0, 1);
  const hipsX = sway * 0.6 + shift * 0.3, reach3 = (b.thigh + b.shin) * STAND, legs = out.legs;
  // How far each foot is from its place, and how much lower the hips have to be for a wide step.
  let low = 0;
  for (const side of [-1, 1] as const) {
    const left = side < 0, k = left ? 0 : 4;
    const aside = left ? pose.stepOutL ?? 0 : pose.stepOutR ?? 0, up = left ? pose.stepUpL ?? 0 : pose.stepUpR ?? 0, on = left ? pose.stepOnL ?? 0 : pose.stepOnR ?? 0;
    const moved = smooth(0, LEFT_AT, Math.abs(aside) + Math.abs(up) + Math.abs(on) + Math.abs(sink) + open * LEFT_AT);
    legs[k] = moved;
    legs[k + 2] = on;
    legs[k + 3] = left ? pose.toeL ?? 0 : pose.toeR ?? 0;
    if (!moved) continue;
    const across = side * (b.stance + aside - b.hip[0]) - hipsX, tall = restAnkleY(b) - b.hip[1] - pose.crouch * CROUCH_DROP - sink;
    const fits = Math.sqrt(Math.max(reach3 * reach3 - across * across - on * on, 0));
    low = Math.max(low, (tall - fits) * moved * (1 - smooth(0, LIFTED, up)));
  }
  const drop = pose.crouch * CROUCH_DROP + sink + low - pose.hop;
  const sx = sway + shift;
  out.shoulderX = sx;
  out.drop = drop;
  out.headX = sway;
  out.headY = drop;

  // The spine leans: each part lower down follows the sway a little less, and the feet not at all.
  const t = out.torso;
  t.set([sway * 0.92 + shift, b.chest[0] + drop - breath * 0.003, b.chest[1] + breath * 0.003, b.chest[2] + breath * 0.004], 0);
  t.set([sway * 0.78 + shift * 0.6, b.waist[0] + drop, b.waist[1], b.waist[2]], 4);
  t.set([hipsX, b.hips[0] + drop, b.hips[1], b.hips[2]], 8);

  const j = out.joints;
  const put = (at: number, x: number, y: number): void => {
    j[at * 2] = x;
    j[at * 2 + 1] = y;
  };

  // Bent knees come towards the viewer: the legs look shorter, and the knees part less.
  const thigh = b.thigh * (1 - FORESHORTEN_LEG * crouch), shin = b.shin * (1 - FORESHORTEN_LEG * crouch);

  for (const side of [-1, 1] as const) {
    const left = side < 0;

    // An arm, from the shoulder out.
    const a = left ? pose.armL : pose.armR;
    const f = a + (left ? pose.foreL : pose.foreR);
    const front = clamp(left ? pose.handL : pose.handR, 0, 1);
    const upper = b.upperArm * (1 - FORESHORTEN_UPPER * front), fore = b.foreArm * (1 - FORESHORTEN_FORE * front);
    const shx = sx + side * b.shoulder[0], shy = b.shoulder[1] + drop - breath * 0.004;
    const ex = shx + side * Math.sin(a) * upper, ey = shy + Math.cos(a) * upper;
    const fx = side * Math.sin(f), fy = Math.cos(f);
    const wx = ex + fx * fore, wy = ey + fy * fore;
    const grip = b.hand * HAND.grip;
    put(left ? J.shoulderL : J.shoulderR, shx, shy);
    put(left ? J.elbowL : J.elbowR, ex, ey);
    put(left ? J.wristL : J.wristR, wx, wy);
    put(left ? J.handL : J.handR, wx + fx * grip, wy + fy * grip);
    out.thumbs[left ? 0 : 1] = thumbSide(f, front);

    // A leg, from the foot up.
    const at = left ? 0 : 4, moved = legs[at];
    const hx = hipsX + side * b.hip[0], hy = b.hip[1] + drop;
    let ax = side * (b.stance + (left ? pose.stepOutL ?? 0 : pose.stepOutR ?? 0)), ay = restAnkleY(b) - pose.hop - (left ? pose.stepUpL ?? 0 : pose.stepUpR ?? 0);
    const dx = ax - hx, dy = ay - hy;
    const far = Math.hypot(dx, dy) || 1e-6;
    const ux = dx / far, uy = dy / far;
    const reach = thigh + shin;
    let kx: number, ky: number;
    if (far >= reach) {
      // Stretched past straight (a wide sway): the knee sits on the line, and the leg gives a hair.
      kx = hx + ux * far * (thigh / reach);
      ky = hy + uy * far * (thigh / reach);
    } else {
      const along = (thigh * thigh - shin * shin + far * far) / (2 * far);
      const off = Math.sqrt(Math.max(thigh * thigh - along * along, 0));
      // Knees bend outwards, away from each other.
      let px = uy, py = -ux;
      if (px * side < 0) {
        px = -px;
        py = -py;
      }
      kx = hx + ux * along + px * off;
      ky = hy + uy * along + py * off;
    }
    if (moved) {
      // Out of its place: the knee as it is in three dimensions, and a foot no further than the leg is long.
      let dz = legs[at + 2];
      const all = Math.hypot(dx, dy, dz), k = all > reach3 ? reach3 / all : 1;
      dz *= k;
      const [x, y, z] = kneeOf(dx * k, dy * k, dz, b.thigh, b.shin, side, open);
      kx = mix(kx, hx + x, moved);
      ky = mix(ky, hy + y, moved);
      ax = mix(ax, hx + dx * k, moved);
      ay = mix(ay, hy + dy * k, moved);
      legs[at + 1] = z;
      legs[at + 2] = dz;
    }
    const toe = legs[at + 3], toes = FOOT.toes[0] * b.foot, under = (FOOT.sole - FOOT.toes[1]) * b.foot;
    put(left ? J.hipL : J.hipR, hx, hy);
    put(left ? J.kneeL : J.kneeR, kx, ky);
    put(left ? J.ankleL : J.ankleR, ax, ay);
    put(left ? J.footL : J.footR, ax + side * (toes * Math.cos(toe) + under * Math.sin(toe)), ay + under * Math.cos(toe) - toes * Math.sin(toe));
  }

  out.ground[0] = 0;
  out.ground[1] = soleY(b);
  out.ground[2] = b.stance + (FOOT.toes[0] + FOOT.toes[1]) * b.foot + 0.14;
  out.ground[3] = clamp(pose.hop / HOP_HIGH, 0, 1);
  return out;
}

/**
 * The angles that put a hand at a place (block units), for writing moves: the place is where the
 * hand grips, part way along its palm. `front` is how far the hand has come in front of the body
 * (0…1), which shortens the arm. `elbow` says which way it bends: "out" keeps it out to the side (a
 * raised hand), "in" tucks it in front of the chest (a hand to the chin). Null when the place is out
 * of reach.
 */
export function reachFor(b: Build, side: -1 | 1, x: number, y: number, front = 0, elbow: "out" | "in" = "out"): { arm: number; fore: number } | null {
  const upper = b.upperArm * (1 - FORESHORTEN_UPPER * front), lower = b.foreArm * (1 - FORESHORTEN_FORE * front) + b.hand * HAND.grip;
  const dx = (x - side * b.shoulder[0]) * side, dy = y - b.shoulder[1];
  const far = Math.hypot(dx, dy);
  if (far > upper + lower || far < Math.abs(upper - lower)) return null;
  // Angles are measured from straight down, opening outwards.
  const to = Math.atan2(dx, dy);
  const bend = Math.acos((upper * upper + far * far - lower * lower) / (2 * upper * far));
  const arm = elbow === "in" ? to + bend : (to < 0 ? to + Math.PI * 2 : to) - bend;
  const fore = Math.atan2(dx - Math.sin(arm) * upper, dy - Math.cos(arm) * upper) - arm;
  return { arm, fore: Math.atan2(Math.sin(fore), Math.cos(fore)) };
}

/**
 * How deep the torso is, front to back, as a share of its half width: chest, waist, hips. The
 * figure seen side on (renderer.ts, the round body) is this thick.
 */
export const DEPTH = { chest: 0.82, waist: 0.88, hips: 0.8, slope: 0.92 } as const;

/**
 * How far each joint is towards the viewer (+) from the plane the figure stands in, for the round
 * body that can be turned all the way round. The figure is drawn from the front, where a limb that
 * points at the viewer only looks shorter (FORESHORTEN_*): here it gets back the depth it lost, so
 * a hand held in front of the face is in front of it from the side as well, and bent knees come
 * forward. Shoulders and hips stay in the plane, and so do feet that are in their place. `out` holds
 * one number for each of `J`.
 */
export function jointDepths(b: Build, rig: BodyRig, out: Float32Array = new Float32Array(JOINTS)): Float32Array {
  const j = rig.joints;
  const gone = (from: number, to: number, full: number): number => {
    const seen = Math.hypot(j[to * 2] - j[from * 2], j[to * 2 + 1] - j[from * 2 + 1]);
    return Math.sqrt(Math.max(full * full - seen * seen, 0));
  };
  out.fill(0);
  for (const left of [true, false]) {
    const sh = left ? J.shoulderL : J.shoulderR, el = left ? J.elbowL : J.elbowR, wr = left ? J.wristL : J.wristR, hd = left ? J.handL : J.handR;
    const ez = gone(sh, el, b.upperArm);
    const wz = ez + gone(el, wr, b.foreArm);
    out[el] = ez;
    out[wr] = wz;
    // The hand carries on the way the forearm points.
    const fore = Math.hypot(j[wr * 2] - j[el * 2], j[wr * 2 + 1] - j[el * 2 + 1]) || 1e-6;
    out[hd] = wz + ((wz - ez) / fore) * b.hand * HAND.grip;
    const hp = left ? J.hipL : J.hipR, kn = left ? J.kneeL : J.kneeR, k = left ? 0 : 4;
    const moved = rig.legs[k];
    out[kn] = moved ? mix(gone(hp, kn, b.thigh), rig.legs[k + 1], moved) : gone(hp, kn, b.thigh);
    out[left ? J.ankleL : J.ankleR] = out[left ? J.footL : J.footR] = moved * rig.legs[k + 2];
  }
  return out;
}

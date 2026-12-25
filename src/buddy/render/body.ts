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
 * the hand's own space: the first runs along the hand from the wrist, the second across it
 * towards the thumb, and a third is a radius. The shader draws it from these.
 */
export const HAND = {
  /** An oval: its middle, then its radii along and across. */
  palm: [0.223, 0.049, 0.302, 0.229],
  /** The fingers bend once: three points, each with how thick the fingers are there. */
  fingers: [[0.476, -0.01, 0.171], [0.756, 0.052, 0.134], [0.99, 0.262, 0.08]],
  /** The thumb, from its root in the palm to its tip. */
  thumb: [[0.244, 0.232, 0.109], [0.656, 0.383, 0.063]],
  /** Where a hand grips what it holds, along it from the wrist. */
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
  /** How many times thinner it is front to back than it is wide: a mitten, not a ball. */
  flat: 1.8,
} as const;

/** Where a limb bends, the crease inside the bend is filled over this much: at the elbow, the knee and the ankle. */
export const BENDS = { elbow: 0.07, knee: 0.12, ankle: 0.06 } as const;

/** What the fingers of a hand do, 0…1 each: closed, one finger straight, the thumb out (and up, on a hand that is closed). */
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
  const shut = Math.max(clamp(grip, 0, 1), clamp(curl, 0, 1) * free, point);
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
  way: [0.78, 0.63],
  /** Legs that are crossed have it under the other knee: it points that way, on from its shin. */
  crossed: [-0.94, 0.34],
} as const;

/** How far the hips come down when the knees are fully bent. */
export const CROUCH_DROP = 0.2;
/** A resting arm: a little out from the side, the forearm a little in. */
export const REST_ARM = 0.174;
export const REST_FORE = -0.049;
/** An arm that is raised takes its shoulder with it: up by this much and in towards the neck by this much. */
export const SHOULDER_GOES = { up: 0.05, in: 0.03 } as const;
/** The slope to that shoulder is this much less wide, or its end would stick out under the arm, and the side of the chest comes up with the arm in a curve this wide. */
const SLOPE_GIVES = 0.22;
export const ARMPIT = 0.16;
/** How far towards the viewer a hand is that is well in front of the chest or the face. */
export const AHEAD = 0.235;
/** A hand less far towards the viewer than the first of these is beside the body, and from the second on it is in front of it. */
const FRONT = [0.05, 0.15] as const;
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
  /** How far each of them is towards the viewer from the plane the figure stands in, for the round body that can be turned all the way round. */
  depths: Float32Array;
  /** Chest, waist, hips: the middle's x and y, then half the width and height. */
  torso: Float32Array;
  /** The middle of the shoulders. */
  shoulderX: number;
  /** How far the upper body has come down (+) or gone up (−) from standing. */
  drop: number;
  /** Where the head rides, from its resting place. */
  headX: number;
  headY: number;
  /** How far each arm is raised, left then right: 0 hanging or level … 1 straight up. Its shoulder has gone with it. */
  raised: [number, number];
  /** How far each hand has come in front of the body, left then right (0…1). */
  front: [number, number];
  /** The way across each hand to its thumb, left hand then right: x, y and towards the viewer, one long (see `thumbWay`). */
  palms: Float32Array;
  /** The ground under the feet: its middle x and y, half the width of the pool of light there, and how high the feet are (0 on the ground … 1 well off it). */
  ground: [number, number, number, number];
  /** How far the toes of each foot are up, left then right, in radians. */
  toes: [number, number];
  /** Which way each foot points, left then right: to the right, and towards the viewer (one long). */
  feet: Float32Array;
}

export function newBodyRig(): BodyRig {
  return {
    joints: new Float32Array(JOINTS * 2), depths: new Float32Array(JOINTS), torso: new Float32Array(12), shoulderX: 0, drop: 0, headX: 0, headY: 0,
    raised: [0, 0], front: [0, 0], palms: new Float32Array(6), ground: [0, 0, 0, 0], toes: [0, 0], feet: new Float32Array(4),
  };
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

// ── Arms ───────────────────────────────────────────────────────────────────────────────────────

/**
 * How an arm is held: its two joints, each turned out to its own side and forwards, in radians. With
 * nothing forwards it is a flat figure's arm: `arm` swings the upper arm out from hanging, and `fore`
 * bends the elbow, up and out or (under 0) in across the body. The shoulder goes straight to where the
 * upper arm points, whichever way that is, and carries the elbow's bend along. So halfway between two
 * poses is a pose a person passes through, and one runs into the next.
 */
export interface ArmPose {
  arm: number;
  armOn: number;
  fore: number;
  foreOn: number;
}

/**
 * Which way the two bones of an arm point, one long each: out to its own side, down, and towards the
 * viewer, the upper arm and then the forearm.
 */
export function armWays({ arm, armOn, fore, foreOn }: ArmPose, out: Float64Array = new Float64Array(6)): Float64Array {
  const swing = Math.hypot(arm, armOn), cs = Math.cos(swing), sn = Math.sin(swing), wo = swing > 1e-9 ? arm / swing : 1, wf = swing > 1e-9 ? armOn / swing : 0;
  const bend = Math.hypot(fore, foreOn), cb = Math.cos(bend), k = bend > 1e-9 ? Math.sin(bend) / bend : 1;
  // The bend along the way the upper arm swung, and across it.
  const along = (fore * wo + foreOn * wf) * k, across = (foreOn * wo - fore * wf) * k;
  out[0] = sn * wo;
  out[1] = cs;
  out[2] = sn * wf;
  out[3] = cb * out[0] + along * cs * wo - across * wf;
  out[4] = cb * cs - along * sn;
  out[5] = cb * out[2] + along * cs * wf + across * wo;
  return out;
}

/** The other way about: the turns of the joints for an arm whose bones point there (`armWays`). */
export function armPoseFor(w: ArrayLike<number>): ArmPose {
  let swing = Math.atan2(Math.hypot(w[0], w[2]), w[1]), wo = 1, wf = 0;
  const flat = Math.hypot(w[0], w[2]);
  if (flat > 1e-9) {
    wo = w[0] / flat;
    wf = w[2] / flat;
  }
  // An arm that is up and a little past the top went there by the side, not across the chest.
  if (wo < 0 && w[1] < 0 && Math.abs(wo) > Math.abs(wf)) {
    swing = Math.PI * 2 - swing;
    wo = -wo;
    wf = -wf;
  }
  const cs = Math.cos(swing), sn = Math.sin(swing);
  const along = w[3] * cs * wo - w[4] * sn + w[5] * cs * wf, across = w[5] * wo - w[3] * wf;
  const bend = Math.atan2(Math.hypot(along, across), w[0] * w[3] + w[1] * w[4] + w[2] * w[5]), k = bend / (Math.hypot(along, across) || 1);
  return { arm: swing * wo, armOn: swing * wf, fore: (along * wo - across * wf) * k, foreOn: (along * wf + across * wo) * k };
}

/** How far up an upper arm points that goes down by this much of its length: 0 level or hanging … 1 straight up. */
const raisedBy = (down: number): number => smooth(0.25, -0.85, down);

/** Which way an elbow goes from the line between its shoulder and its hand: out to its own side, down and towards the viewer. */
export type ElbowWay = readonly [number, number, number];
/**
 * An elbow with the hand in front of the body: held up it goes out to the side, and with the hand at the
 * chest or the chin it hangs, a little out and back.
 */
const ELBOWS: Record<"out" | "in", ElbowWay> = { out: [1, 0.35, 0], in: [0.5, 0.9, 0] };

/**
 * How an arm is held that has its hand at a place (block units), for writing moves: the place is where
 * the hand grips, part way along its palm, and `z` is how far it is towards the viewer. `elbow` is which
 * way the elbow goes: "out" keeps it out to the side (a raised hand), "in" tucks it in (a hand to the
 * chin). For a hand beside the body the arm stays in the plane the figure stands in. Null when the
 * place is out of reach. `lower` is how far that is from the elbow: the forearm's own length has the
 * wrist at the place.
 */
export function reachFor(b: Build, side: -1 | 1, x: number, y: number, z = 0, elbow: "out" | "in" | ElbowWay = "out", lower = b.foreArm + b.hand * HAND.grip): ArmPose | null {
  const upper = b.upperArm, ways = new Float64Array(6);
  let up = 0;
  // The shoulder goes with a raised arm, and where the arm goes depends on the shoulder: a few rounds settle it.
  for (let round = 0; round < 6; round++) {
    const hx = x * side - b.shoulder[0] + SHOULDER_GOES.in * up, hy = y - b.shoulder[1] + SHOULDER_GOES.up * up;
    const far = Math.hypot(hx, hy, z);
    if (far > upper + lower || far < Math.abs(upper - lower) + 1e-6) return null;
    const ux = hx / far, uy = hy / far, uz = z / far;
    // In the plane, the elbow is on one side of the line or the other.
    const flat: ElbowWay = elbow === "in" ? [uy, -ux, 0] : [-uy, ux, 0];
    const way = typeof elbow !== "string" ? elbow : z > 0 ? ELBOWS[elbow] : flat;
    const on = way[0] * ux + way[1] * uy + way[2] * uz;
    const px = way[0] - on * ux, py = way[1] - on * uy, pz = way[2] - on * uz, long = Math.hypot(px, py, pz) || 1;
    const down = (upper * upper - lower * lower + far * far) / (2 * far), off = Math.sqrt(Math.max(upper * upper - down * down, 0)) / long;
    const ex = ux * down + px * off, ey = uy * down + py * off, ez = uz * down + pz * off;
    ways.set([ex / upper, ey / upper, ez / upper, (hx - ex) / lower, (hy - ey) / lower, (z - ez) / lower]);
    const now = raisedBy(ways[1]);
    if (Math.abs(now - up) < 1e-7) break;
    up = now;
  }
  return armPoseFor(ways);
}

/** How far a free hand's thumb leans up from pointing at the body, in radians: 70° of the way out, it is on top. */
const THUMB_UP = 20 * (Math.PI / 180);

/**
 * The way across a hand to its thumb (out to its own side, down, towards the viewer; one long), for a
 * forearm that points along `way` with its hand `front` (0…1) in front of the body.
 *
 * A hand turns as a person's does. While the arm hangs, the thumb is towards the body. As the forearm
 * lifts out to the side it comes uppermost, so a hand held up shows its palm with the thumb towards the
 * head. In front of the body the thumb is uppermost, wherever the forearm points. On its way from one
 * edge to the other the hand is seen edge on for a moment, as it turns over.
 */
export function thumbWay(way: ArrayLike<number>, front: number, out: Float64Array = new Float64Array(3)): Float64Array {
  const f = clamp(front, 0, 1), free = 1 - f;
  // Where the thumb would like to be. A hand in front that points straight up has it on the outside.
  const tx = -Math.cos(THUMB_UP) * free - 0.3 * way[1] * f, ty = -Math.sin(THUMB_UP) * free - f, tz = 0.09 * free + 0.12 * f;
  const on = tx * way[0] + ty * way[1] + tz * way[2];
  let x = tx - on * way[0], y = ty - on * way[1], z = tz - on * way[2];
  // A person holds a hand so that you see it, not its edge: it goes from one side to the other quickly.
  const shows = 0.9 * (way[1] * -x + way[0] * y), less = 1 - 0.9 * (way[0] * way[0] + way[1] * way[1]);
  x = x * less - shows * way[1];
  y = y * less + shows * way[0];
  z *= less;
  const long = Math.hypot(x, y, z) || 1;
  out[0] = x / long;
  out[1] = y / long;
  out[2] = z / long;
  return out;
}

/**
 * How a hand is held on its forearm, in radians: tipped towards its thumb (under 0, its little finger),
 * tipped towards its palm (under 0, its back), and turned round, its thumb towards its palm. With none of
 * it the hand carries straight on from the forearm, with its thumb where a person has it (`thumbWay`).
 */
export interface WristPose {
  wrist: number;
  wristOn: number;
  twist: number;
}

/** Which way a hand points, and then which way its thumb is, one long each, for a forearm that points along `way` and has its thumb along `thumb`. */
export function handWays(way: ArrayLike<number>, thumb: ArrayLike<number>, { wrist, wristOn, twist }: WristPose, out: Float64Array = new Float64Array(6)): Float64Array {
  const tip = Math.hypot(wrist, wristOn), ct = Math.cos(tip), st = Math.sin(tip), wt = tip > 1e-9 ? wrist / tip : 1, wp = tip > 1e-9 ? wristOn / tip : 0;
  const cr = Math.cos(twist), sr = Math.sin(twist);
  for (let k = 0; k < 3; k++) {
    // The palm is square to both, on the side a person has it.
    const a = (k + 1) % 3, b = (k + 2) % 3, palm = way[b] * thumb[a] - way[a] * thumb[b];
    const to = wt * thumb[k] + wp * palm, moved = (ct - 1) * to - st * way[k];
    out[k] = ct * way[k] + st * to;
    out[3 + k] = cr * (thumb[k] + wt * moved) + sr * (palm + wp * moved);
  }
  return out;
}

/** The other way about: how a hand is held on its forearm that points along `hand` and has its thumb along `to` (`handWays`). */
export function wristFor(way: ArrayLike<number>, thumb: ArrayLike<number>, hand: ArrayLike<number>, to: ArrayLike<number>, out: WristPose = { wrist: 0, wristOn: 0, twist: 0 }): WristPose {
  let on = 0, up = 0, front = 0;
  for (let k = 0; k < 3; k++) {
    const a = (k + 1) % 3, b = (k + 2) % 3;
    on += hand[k] * way[k];
    up += hand[k] * thumb[k];
    front += hand[k] * (way[b] * thumb[a] - way[a] * thumb[b]);
  }
  const far = Math.hypot(up, front), tip = Math.atan2(far, on);
  out.wrist = far > 1e-9 ? (tip * up) / far : 0;
  out.wristOn = far > 1e-9 ? (tip * front) / far : 0;
  out.twist = 0;
  handWays(way, thumb, out, bare);
  let c = 0, s = 0;
  for (let k = 0; k < 3; k++) {
    const a = (k + 1) % 3, b = (k + 2) % 3;
    c += to[k] * bare[3 + k];
    s += to[k] * (bare[b] * bare[3 + a] - bare[a] * bare[3 + b]);
  }
  out.twist = Math.atan2(s, c);
  return out;
}
const bare = new Float64Array(6);

/** As far as a wrist goes, in radians: towards its thumb, its little finger, its palm and its back. */
const WRIST_MOST = { thumb: 0.5, little: 0.7, palm: 1.25, back: 1.1 } as const;
/** Brings a wrist back to as far as one goes, and says how far it was asked to go: over 1 is too far. */
export function wristGoes(w: WristPose): number {
  const far = Math.hypot(w.wrist / (w.wrist > 0 ? WRIST_MOST.thumb : WRIST_MOST.little), w.wristOn / (w.wristOn > 0 ? WRIST_MOST.palm : WRIST_MOST.back));
  if (far > 1) {
    w.wrist /= far;
    w.wristOn /= far;
  }
  return far;
}

/** How far in front of the body (0…1) a hand is that is this far towards the viewer. */
const inFrontAt = (z: number): number => smooth(FRONT[0], FRONT[1], z);
/** Where the hand on an arm has its thumb while its wrist does nothing, for an arm whose bones point there (`armWays`). */
export const thumbOn = (b: Build, w: Float64Array, out?: Float64Array): Float64Array =>
  thumbWay(w.subarray(3), inFrontAt(w[2] * b.upperArm + w[5] * (b.foreArm + b.hand * HAND.grip)), out);

/**
 * A hand (0 is the left of the screen) as it is seen, from its wrist to where it grips as the viewer sees
 * that (`dx` across and `dy` down) and how the body is turned (the cosine and the sine). Five numbers: one
 * hand length along the hand and one across it to the thumb, x and y each, and a hand length for how thick
 * it looks. It is a flat thing, so edge on that is less.
 */
export function palmSeen(b: Build, rig: BodyRig, i: number, dx: number, dy: number, c: number, s: number, out: Float32Array | Float64Array, at = 0): void {
  const ax = dx / HAND.grip, ay = dy / HAND.grip;
  const cx = (c * rig.palms[i * 3] + s * rig.palms[i * 3 + 2]) * b.hand, cy = rig.palms[i * 3 + 1] * b.hand;
  const shows = Math.min(1, Math.abs(ax * cy - ay * cx) / ((Math.hypot(ax, ay) || 1e-6) * b.hand));
  out[at] = ax;
  out[at + 1] = ay;
  out[at + 2] = cx;
  out[at + 3] = cy;
  out[at + 4] = Math.sqrt(shows * shows + (1 - shows * shows) / HAND.flat ** 2) * b.hand;
}

/**
 * How deep the torso is, front to back, as a share of its half width: chest, waist, hips. The
 * figure seen side on is this thick.
 */
export const DEPTH = { chest: 0.82, waist: 0.88, hips: 0.8, slope: 0.92 } as const;

/** The figure as it is seen, turned: what the flat drawings (shaders.ts BODY_FRAGMENT, figure.ts) are made from. */
export interface Seen {
  /** Every joint, x and y, and how far it is towards the viewer. */
  joints: Float32Array;
  near: Float32Array;
  /** The trunk's rows as in BodyRig, as wide as they look from this side. */
  torso: Float32Array;
  /** Half the width of the slope to the shoulders, left and right of where its middle is seen. */
  slope: Float32Array;
  /** How far each foot is seen to point to the right, for one length of it. */
  ways: Float32Array;
}
export const newSeen = (): Seen => ({ joints: new Float32Array(JOINTS * 2), near: new Float32Array(JOINTS), torso: new Float32Array(12), slope: new Float32Array(2), ways: new Float32Array(2) });

/** An oval as wide and as deep as this, seen turned: how wide it looks. `c` and `s` are the cosine and the sine of the turn. */
const ovalWide = (w: number, d: number, c: number, s: number): number => Math.hypot(w * c, d * s);

/**
 * Turns a figure about its upright middle line and says how it looks from in front. Every part keeps
 * its own depth, so a chest turned to the side is as wide as it is deep and an arm held out in front
 * reaches to the side: the same places the round body (shaders.ts ROUND_PARTS) has for them.
 */
export function seenFrom(b: Build, rig: BodyRig, turn: number, out: Seen): Seen {
  const c = Math.cos(turn), s = Math.sin(turn), mid = rig.shoulderX;
  for (let k = 0; k < JOINTS; k++) {
    const x = rig.joints[k * 2] - mid, z = rig.depths[k];
    out.joints[k * 2] = mid + c * x + s * z;
    out.joints[k * 2 + 1] = rig.joints[k * 2 + 1];
    out.near[k] = c * z - s * x;
  }
  const deep = [b.chest[1] * DEPTH.chest, b.waist[1] * DEPTH.waist, b.hips[1] * DEPTH.hips];
  for (let k = 0; k < 3; k++) {
    out.torso[k * 4] = mid + c * (rig.torso[k * 4] - mid);
    out.torso[k * 4 + 1] = rig.torso[k * 4 + 1];
    out.torso[k * 4 + 2] = ovalWide(rig.torso[k * 4 + 2], deep[k], c, s);
    out.torso[k * 4 + 3] = rig.torso[k * 4 + 3];
  }
  const slopes = slopeOf(b, rig);
  for (const i of [0, 1]) {
    out.slope[i] = ovalWide(slopes[c < 0 ? 1 - i : i], b.chest[1] * DEPTH.chest * DEPTH.slope, c, s);
    out.ways[i] = rig.feet[i * 2] * c + rig.feet[i * 2 + 1] * s;
  }
  return out;
}

/** Half the width of the slope to the shoulders, left then right. */
export const slopeOf = (b: Build, rig: BodyRig): readonly [number, number] => [b.slope[1] * (1 - SLOPE_GIVES * rig.raised[0]), b.slope[1] * (1 - SLOPE_GIVES * rig.raised[1])];

// ── The figure ─────────────────────────────────────────────────────────────────────────────────

export type BodyPose = Pick<
  BuddyPose,
  "armL" | "foreL" | "armR" | "foreR" | "hop" | "sway" | "crouch" | "bodyShift" | "breath"
> &
  Partial<Pick<BuddyPose, "armOnL" | "foreOnL" | "armOnR" | "foreOnR" | "wristL" | "wristOnL" | "twistL" | "wristR" | "wristOnR" | "twistR" | "hips" | "shrugL" | "shrugR" | "stepOutL" | "stepUpL" | "stepOnL" | "toeL" | "stepOutR" | "stepUpR" | "stepOnR" | "toeR" | "knees" | "ahead" | "sink">>;

/** A foot this far off the floor carries no weight. */
const LIFTED = 0.05;
/** With both feet pulled up this far it floats, from the first of these on, and well off the floor at the second. */
const FLOATS = [0.15, 0.5] as const;
/** An ankle this near the middle and this far in front of it, on a leg with its knee turned out, is over it and under the other leg. */
const CROSSED = { aside: [0.08, 0.02], on: [0.07, 0.11] } as const;
/** The two ways a foot points, as angles from its own side round to the front, and how long the first of them is written. */
const STRAIGHT_ON = 1.45, FOOT_WAY = [Math.atan2(FOOT.way[1], FOOT.way[0]), Math.atan2(FOOT.crossed[1], FOOT.crossed[0])] as const, FOOT_LONG = Math.hypot(...FOOT.way);
/** How long the legs are that every move was written for. */
const LEGS = BUILDS.ray.thigh + BUILDS.ray.shin;
/** How long this body's legs are against those: its hips come down by so much more, or less. */
export const legsOf = (b: Build): number => (b.thigh + b.shin) / LEGS;
/** How far to its own side a knee bends, against forwards: on a leg that carries weight, and on one that is lifted. */
const KNEE_OUT = [0.42, 0.22] as const;

/**
 * The knee between a hip and an ankle that is `dx`, `dy`, `dz` from it, in the hip's own space. A knee
 * bends forwards on a leg that hangs and upwards on one held out in front, a little out to its own side
 * (`side` is the side, times how much), and all the way out where the knees turn out (`open`, 0…1).
 */
function kneeOf(dx: number, dy: number, dz: number, thigh: number, shin: number, side: number, open: number): [number, number, number] {
  const far = Math.hypot(dx, dy, dz) || 1e-6;
  const ux = dx / far, uy = dy / far, uz = dz / far, aside = Math.abs(ux);
  let px = mix(side, Math.sign(side) * 1.6, open), py = mix(-uz - 0.35 * aside, 0.35, open), pz = uy * (1 - 0.6 * open) + 0.45 * aside;
  // Square to the leg.
  const along = px * ux + py * uy + pz * uz;
  px -= along * ux;
  py -= along * uy;
  pz -= along * uz;
  const long = Math.hypot(px, py, pz) || 1e-6;
  const down = (thigh * thigh - shin * shin + far * far) / (2 * far), off = Math.sqrt(Math.max(thigh * thigh - down * down, 0)) / long;
  return [ux * down + px * off, uy * down + py * off, uz * down + pz * off];
}

const ways = new Float64Array(6), across = new Float64Array(3), hand = new Float64Array(6), held: WristPose = { wrist: 0, wristOn: 0, twist: 0 };

/**
 * Every joint for a pose, where the viewer sees it and how far it is towards them.
 *
 * The arms go by angles: the shoulder swings the upper arm, the elbow bends the forearm, and the
 * hand carries on from the forearm, bent at the wrist. The legs go the other way round: the feet stay where
 * they stand and the knees bend to fit, so a sway or a crouch never slides a foot. A foot that steps
 * out of its place takes the leg with it, as far as the leg goes, and the hips come down for a wide
 * stance. A hop lifts the whole figure. Every bone keeps its length, whichever way it points.
 */
export function bodyRig(pose: BodyPose, b: Build, out: BodyRig = newBodyRig()): BodyRig {
  const sway = pose.sway, shift = pose.bodyShift, breath = pose.breath;
  // A foot goes up, and the hips go down, by as much of a leg as they do on the body the moves were written for.
  const legs = legsOf(b), sink = (pose.sink ?? 0) * legs, open = clamp(pose.knees ?? 0, 0, 1), hipsOut = pose.hips ?? 0;
  const hipsX = sway * 0.6 + shift * 0.3 + hipsOut, reach = (b.thigh + b.shin) * STAND;
  // How much lower the hips have to be for both feet to stay on the floor: for a wide step, or a sway.
  let low = 0;
  for (const side of [-1, 1] as const) {
    const left = side < 0, up = left ? pose.stepUpL ?? 0 : pose.stepUpR ?? 0, on = left ? pose.stepOnL ?? 0 : pose.stepOnR ?? 0;
    const aside = side * (b.stance + (left ? pose.stepOutL ?? 0 : pose.stepOutR ?? 0) - b.hip[0]) - hipsX;
    const tall = restAnkleY(b) - b.hip[1] - pose.crouch * CROUCH_DROP - sink, fits = Math.sqrt(Math.max(reach * reach - aside * aside - on * on, 0));
    low = Math.max(low, (tall - fits) * (1 - smooth(0, LIFTED, up)));
  }
  const drop = pose.crouch * CROUCH_DROP + sink + low - pose.hop;
  const sx = sway + shift;
  out.shoulderX = sx;
  out.drop = drop;
  out.headX = sway;
  out.headY = drop;

  // The spine leans: each part lower down follows the sway a little less, and the feet not at all. And
  // it bends, where the hips go out to a side.
  const t = out.torso;
  t.set([sway * 0.92 + shift, b.chest[0] + drop - breath * 0.003, b.chest[1] + breath * 0.003, b.chest[2] + breath * 0.004], 0);
  t.set([sway * 0.78 + shift * 0.6 + hipsOut * 0.6, b.waist[0] + drop, b.waist[1], b.waist[2]], 4);
  t.set([hipsX, b.hips[0] + drop, b.hips[1], b.hips[2]], 8);

  const j = out.joints;
  const put = (at: number, x: number, y: number, z: number): void => {
    j[at * 2] = x;
    j[at * 2 + 1] = y;
    out.depths[at] = z;
  };

  for (const side of [-1, 1] as const) {
    const left = side < 0, i = left ? 0 : 1;

    // An arm, from the shoulder out.
    armWays({ arm: left ? pose.armL : pose.armR, armOn: (left ? pose.armOnL : pose.armOnR) ?? 0, fore: left ? pose.foreL : pose.foreR, foreOn: (left ? pose.foreOnL : pose.foreOnR) ?? 0 }, ways);
    const up = raisedBy(ways[1]);
    const shx = sx + side * (b.shoulder[0] - SHOULDER_GOES.in * up), shy = b.shoulder[1] - SHOULDER_GOES.up * up + drop - breath * 0.004 - ((left ? pose.shrugL : pose.shrugR) ?? 0);
    const ex = shx + side * ways[0] * b.upperArm, ey = shy + ways[1] * b.upperArm, ez = ways[2] * b.upperArm;
    // The hand, with its thumb where a person has it for that forearm, and then what the wrist does with it.
    const grip = b.hand * HAND.grip, wx = ex + side * ways[3] * b.foreArm, wy = ey + ways[4] * b.foreArm, wz = ez + ways[5] * b.foreArm;
    thumbOn(b, ways, across);
    held.wrist = (left ? pose.wristL : pose.wristR) ?? 0;
    held.wristOn = (left ? pose.wristOnL : pose.wristOnR) ?? 0;
    held.twist = (left ? pose.twistL : pose.twistR) ?? 0;
    handWays(ways.subarray(3), across, held, hand);
    put(left ? J.shoulderL : J.shoulderR, shx, shy, 0);
    put(left ? J.elbowL : J.elbowR, ex, ey, ez);
    put(left ? J.wristL : J.wristR, wx, wy, wz);
    put(left ? J.handL : J.handR, wx + side * hand[0] * grip, wy + hand[1] * grip, wz + hand[2] * grip);
    out.raised[i] = up;
    out.front[i] = inFrontAt(wz + hand[2] * grip);
    out.palms[i * 3] = side * hand[3];
    out.palms[i * 3 + 1] = hand[4];
    out.palms[i * 3 + 2] = hand[5];

    // A leg, from the foot up.
    const hx = hipsX + side * b.hip[0], hy = b.hip[1] + drop, high = (left ? pose.stepUpL ?? 0 : pose.stepUpR ?? 0) * legs;
    let dx = side * (b.stance + (left ? pose.stepOutL ?? 0 : pose.stepOutR ?? 0)) - hx, dy = restAnkleY(b) - pose.hop - high - hy, dz = left ? pose.stepOnL ?? 0 : pose.stepOnR ?? 0;
    // A foot goes no further than the leg is long.
    const k = Math.min(1, reach / Math.hypot(dx, dy, dz));
    dx *= k;
    dy *= k;
    dz *= k;
    const [kx, ky, kz] = kneeOf(dx, dy, dz, b.thigh, b.shin, side * mix(KNEE_OUT[0], KNEE_OUT[1], smooth(0, 2 * LIFTED, high)), open);
    const toe = left ? pose.toeL ?? 0 : pose.toeR ?? 0, toes = FOOT.toes[0] * b.foot, under = (FOOT.sole - FOOT.toes[1]) * b.foot;
    out.toes[i] = toe;
    // It goes round by the front as the leg crosses the other one, and points straight on where it walks.
    const way = mix(mix(FOOT_WAY[0], FOOT_WAY[1], open * smooth(...CROSSED.aside, side * (hx + dx)) * smooth(...CROSSED.on, dz)), STRAIGHT_ON, pose.ahead ?? 0);
    const aside = side * Math.cos(way) * FOOT_LONG, on = Math.sin(way) * FOOT_LONG;
    out.feet[i * 2] = aside;
    out.feet[i * 2 + 1] = on;
    put(left ? J.hipL : J.hipR, hx, hy, 0);
    put(left ? J.kneeL : J.kneeR, hx + kx, hy + ky, kz);
    put(left ? J.ankleL : J.ankleR, hx + dx, hy + dy, dz);
    const ahead = toes * Math.cos(toe) + under * Math.sin(toe);
    put(left ? J.footL : J.footR, hx + dx + aside * ahead, hy + dy + under * Math.cos(toe) - toes * Math.sin(toe), dz + on * ahead);
  }

  out.ground[0] = 0;
  out.ground[1] = soleY(b);
  out.ground[2] = b.stance + (FOOT.toes[0] + FOOT.toes[1]) * b.foot + 0.14;
  // Off the floor in a jump, or with both feet pulled up under it.
  out.ground[3] = clamp(Math.max(pose.hop / HOP_HIGH, smooth(FLOATS[0], FLOATS[1], Math.min(pose.stepUpL ?? 0, pose.stepUpR ?? 0))), 0, 1);
  return out;
}

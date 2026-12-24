// Lens Buddy: copying you. Turns what a camera's models say of a person (the body's 33 points, the
// hand's 21, and the numbers of a face) into what the Buddy adds to its pose, so it moves its arms,
// its head and its face the way you move yours, as a mirror would. Pure: nothing here opens a
// camera, and no picture ever reaches it, only the points and the numbers.
import { arm as holdArm, reach, solidArm } from "./arms";
import { AHEAD, BUILDS, HOP_HIGH, REST_ARM, REST_FORE, type ElbowWay } from "./render/body";
import { clamp, smooth } from "./spring";
import { GAZE_TURN, noDelta, type PoseDelta } from "./types";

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
/** A person's arm to the wrist, in widths of their shoulders, and the Buddy's, in block units. */
const ARM_LONG = 1.55;
/** Where an elbow is that the camera can't see: it hangs, a little out and back. */
const UNSEEN_ELBOW: ElbowWay = [0.3, 1, -0.35];
const ITS_ARM = BUILDS.ray.upperArm + BUILDS.ray.foreArm;

/** An angle brought back to −π…π. */
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * What the Buddy adds to its pose to copy a body, or null when the camera sees too little to copy.
 * Whichever of your shoulders is further left on screen drives the Buddy's arm on the left of the
 * screen, so it always reads as a mirror. A part the camera is not sure of stays at rest, but for a
 * hand whose elbow is out of the picture, which at a desk is most of them: the Buddy's hand goes to
 * the same place beside its own shoulders. `wide` is the picture's width against its height.
 */
export function mirrorDelta(body: BodyPoints | null | undefined, hand?: HandPoints | null, wide = 1): PoseDelta | null {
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
  const across = Math.hypot((b[SHOULDER_A][0] - b[SHOULDER_B][0]) * wide, b[SHOULDER_A][1] - b[SHOULDER_B][1]) || 1e-6;
  for (const { side, sh, el, wr } of sides) {
    // Where the hand is from its shoulder: away from the body, and down.
    const out = (side * (b[wr][0] - b[sh][0]) * wide) / across, down = (b[wr][1] - b[sh][1]) / across;
    // Past its own shoulder towards the other one, it is in front of the body.
    const front = sure(wr) ? smooth(0.05, 0.25, -out) : 0;
    if (!sure(el)) {
      if (!sure(wr)) continue;
      const [x, y] = BUILDS.ray.shoulder, k = ITS_ARM / ARM_LONG;
      holdArm(d, side < 0 ? "L" : "R", reach(x + out * k, y + down * k, AHEAD * front, UNSEEN_ELBOW), 1);
      continue;
    }
    // Angles as the pose has them: from straight down, opening outwards from the body.
    const arm = Math.atan2(side * (b[el][0] - b[sh][0]) * wide, b[el][1] - b[sh][1]);
    const fore = sure(wr) ? wrap(Math.atan2(side * (b[wr][0] - b[el][0]) * wide, b[wr][1] - b[el][1]) - arm) : REST_FORE;
    holdArm(d, side < 0 ? "L" : "R", solidArm(arm, fore, front), 1);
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

// ── A face ─────────────────────────────────────────────────────────────────────────────────────

/** What a face model says of one picture. Angles in radians, and sides as the picture has them: nothing here is mirrored yet. */
export interface FaceSeen {
  /** Turned towards the right of the picture, up, and tipped the other way to the clock. */
  yaw: number;
  pitch: number;
  roll: number;
  /** The middle of the face, 0…1 of the picture. */
  x: number;
  y: number;
  /** How far from the camera, in centimetres, for a face of the usual size. */
  far: number;
  /** 0…1 each, under MediaPipe's names. Its left is the person's own left. */
  shapes: Readonly<Record<string, number>>;
}

/** The parts of MediaPipe's answer that are used. */
export interface FaceResult {
  faceLandmarks: readonly (readonly { x: number; y: number }[])[];
  faceBlendshapes: readonly { categories: readonly { categoryName: string; score: number }[] }[];
  /** How the face sits in the room, column by column. */
  facialTransformationMatrixes: readonly { data: ArrayLike<number> }[];
}

const BROW_TOP = 10, CHIN = 152, CHEEK_A = 234, CHEEK_B = 454;

export function faceOf(r: FaceResult): FaceSeen | null {
  const points = r.faceLandmarks[0], m = r.facialTransformationMatrixes[0]?.data, found = r.faceBlendshapes[0]?.categories;
  if (!points || points.length <= CHEEK_B || !m || m.length < 16 || !found) return null;
  return {
    yaw: Math.atan2(m[8], m[10]),
    pitch: Math.asin(clamp(m[9], -1, 1)),
    roll: Math.atan2(m[1], m[0]),
    x: (points[CHEEK_A].x + points[CHEEK_B].x) / 2,
    y: (points[BROW_TOP].y + points[CHIN].y) / 2,
    far: Math.max(1, -m[14]),
    shapes: Object.fromEntries(found.map((c) => [c.categoryName, c.score])),
  };
}

const towards = (from: number, to: number, dt: number, seconds: number): number => from + (to - from) * (1 - Math.exp(-dt / seconds));

/**
 * What a number is while the person does nothing with it. It goes down to a lower one at once and
 * comes up slowly, so a face that is narrow-eyed or half smiling by nature is at rest that way, and
 * a long smile isn't taken for one.
 */
class Rest {
  constructor(private at: number, private readonly most: number) {}
  next(v: number, dt: number): number {
    return (this.at = towards(this.at, Math.min(v, this.most), dt, v < this.at ? 0.3 : 14));
  }
}

/** Where something is most of the time: a head that faces the screen, not the camera above it. Further off than `near`, it is something the person is doing. */
class Middle {
  private at = 0;
  private known = 0;
  constructor(private readonly near: number) {}
  /** How far from there it is now. */
  off(v: number, dt: number): number {
    if (!this.known) this.at = v;
    this.known += dt;
    this.at = towards(this.at, v, dt, this.known < 0.8 ? 0.4 : Math.abs(v - this.at) < this.near ? 14 : 60);
    return v - this.at;
  }
}

/** What was lost is held this long before the Buddy lets go of it: a hand in front of a face, a blurred picture. */
const HOLD_S = 0.6;
/** How far its head turns, nods and tips at most. */
const TURN_MOST = { yaw: 0.95, pitch: 0.55, roll: 0.62 } as const;

/** What it copies in one moment. */
export interface Copy {
  delta: PoseDelta;
  /** The face is in it, so its blinks are the person's. */
  face: boolean;
}

/**
 * Follows one person. Nobody has to hold still first: it learns how their open eyes, their resting
 * mouth and the way they sit look while it watches. Keep one for as long as the camera is on.
 */
export class Mirror {
  private readonly rest = {
    left: new Rest(0.2, 0.45), right: new Rest(0.2, 0.45), smile: new Rest(0.08, 0.4), mouth: new Rest(0.03, 0.15), up: new Rest(0.1, 0.5), down: new Rest(0.2, 0.9),
  };
  private readonly middle = {
    yaw: new Middle(0.22), pitch: new Middle(0.22), x: new Middle(0.12), y: new Middle(0.1), far: new Middle(8), lookX: new Middle(0.3), lookY: new Middle(0.3),
  };
  private face: Partial<PoseDelta> = {};
  private faceAge = Infinity;
  /** Where their head was a moment ago: up from there quickly is a jump, and sitting up straight is not. */
  private ground = -1;
  private body: number[][] | null = null;
  private bodyAge = Infinity;

  /**
   * One look, `dt` seconds after the last. A part that wasn't looked for this time is left out; one
   * that was looked for and isn't there is null. Gives back what to copy, or null with nobody in view.
   */
  see(dt: number, { face, body, wide = 1 }: { face?: FaceSeen | null; body?: BodyPoints | null; wide?: number }): Copy | null {
    const step = Number.isFinite(dt) ? clamp(dt, 0, 0.25) : 0;
    this.faceAge += step;
    this.bodyAge += step;
    if (face) {
      this.face = this.read(face, step);
      this.faceAge = 0;
    }
    if (body && body.length >= 17) {
      // Points come and go at the edge of a picture. How sure it is of each is smoothed, not where it is.
      const was = this.bodyAge < HOLD_S ? this.body : null;
      this.body = body.map((p, i) => [p[0], p[1], was ? towards(was[i][2], p[2] ?? 0, 0.1, 0.18) : (p[2] ?? 0)]);
      this.bodyAge = 0;
    }
    const seesFace = this.faceAge < HOLD_S;
    const arms = this.bodyAge < HOLD_S ? mirrorDelta(this.body, null, wide) : null;
    if (!seesFace && !arms) return null;
    return { delta: seesFace ? { ...(arms ?? noDelta()), ...this.face } : arms!, face: seesFace };
  }

  /** The face's own part of the pose, mirrored: what is on the person's left is on the left of the screen. */
  private read(f: FaceSeen, dt: number): Partial<PoseDelta> {
    const { rest, middle } = this;
    const s = (name: string): number => f.shapes[name] ?? 0;
    const both = (name: string): number => (s(`${name}Left`) + s(`${name}Right`)) / 2;
    // An eye counts as shut from how it looks open on this face. A wink pulls the other lid down a little, which is no blink.
    const shut = (raw: number, open: Rest): number => smooth(0.12, 0.9, (raw - open.next(raw, dt) - 0.07) / 0.36);
    let blinkL = shut(s("eyeBlinkLeft"), rest.left), blinkR = shut(s("eyeBlinkRight"), rest.right);
    if (Math.abs(blinkL - blinkR) > 0.4) {
      if (blinkL < blinkR) blinkL *= 0.3;
      else blinkR *= 0.3;
    }
    const over = (raw: number, at: Rest, from: number, full: number): number => clamp((raw - at.next(raw, dt) - from) / full, 0, 1);
    const smile = over(both("mouthSmile"), rest.smile, 0.08, 0.5);
    const up = over(both("browOuterUp"), rest.up, 0.15, 0.5);
    const down = over(both("browDown"), rest.down, 0.15, 0.4) * (1 - smile);
    // Their eyes: towards their own left, and up.
    const left = (s("eyeLookOutLeft") + s("eyeLookInRight") - s("eyeLookInLeft") - s("eyeLookOutRight")) / 2;
    const look = {
      x: clamp(-1.15 * middle.lookX.off(left, dt), -1, 1),
      y: clamp(1.1 * middle.lookY.off(both("eyeLookUp") - both("eyeLookDown"), dt) * (1 - Math.max(blinkL, blinkR)), -1, 1),
    };
    const { yaw, pitch, roll } = TURN_MOST;
    this.ground = this.ground < 0 ? f.y : towards(this.ground, f.y, dt, 0.45);
    const near = -middle.far.off(f.far, dt) / f.far;
    return {
      // The head turns as theirs does, so what it would turn by itself towards where it looks is taken off.
      yaw: clamp(-1.15 * middle.yaw.off(f.yaw, dt), -yaw, yaw) - GAZE_TURN.yaw * look.x,
      pitch: clamp(1.1 * middle.pitch.off(f.pitch, dt), -pitch, pitch) - GAZE_TURN.pitch * look.y,
      roll: clamp(-f.roll, -roll, roll) + GAZE_TURN.roll * look.x,
      lean: clamp(0.4 * near, -0.06, 0.12),
      sway: clamp(-0.28 * middle.x.off(f.x, dt), -0.07, 0.07),
      crouch: smooth(0.12, 0.45, middle.y.off(f.y, dt)),
      hop: HOP_HIGH * smooth(0.05, 0.2, this.ground - f.y),
      blinkL, blinkR, smile,
      mouth: over(s("jawOpen"), rest.mouth, 0.05, 0.42),
      wide: 0.24 * up + 0.12 * both("eyeWide"),
      squint: 0.7 * down,
      look, lookWeight: 1,
    };
  }
}

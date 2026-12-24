// Lens Buddy: the shape of the figure below the head, for the processor. How far a place is from its
// outline, worked out as the shaders do (shaders.ts figureArmsAt and lowerAt): the neck, the torso, the
// arms and the legs are soft shapes between the joints, melted into one. The parts are laid out where
// the viewer sees them, so the outline is right at every turn. Block units, +y down. Under 0 is inside.
import { ARMPIT, BENDS, DEPTH, FOOT, HAND, J, newSeen, palmSeen, seenFrom, type BodyRig, type Build } from "./body";

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** GLSL's smoothstep. `from` can be past `to`: it then falls instead of rising. */
export const smooth = (from: number, to: number, v: number): number => {
  const t = clamp01((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const length = (x: number, y: number): number => Math.sqrt(x * x + y * y);
/** The smaller of two distances, with the crease between them rounded off over k. */
const melt = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * h * k) / 6;
};
export const roundBox = (x: number, y: number, w: number, h: number, r: number): number => {
  const dx = Math.abs(x) - w + r, dy = Math.abs(y) - h + r;
  return length(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
};
/** How thick a limb is along the way (`t`, 0…1) from one joint to the next, level at both ends (shaders.ts taper). */
const taper = (ra: number, rb: number, t: number): number => ra + (rb - ra) * t * t * (3 - 2 * t);

// A limb is a line from a to b. Each side has ten, seven numbers each: where it starts, the way to its
// end, one over its length squared, how thick it is at each end.
const UPPER = 0, FORE = 1, PALM = 2, FINGER = 3, TIP = 4, THUMB = 5, THIGH = 6, SHIN = 7, HEEL = 8, TOES = 9;
const PARTS = 10, SIZE = 7;

/** How much of an arm: all of it, the forearm with its hand, or the hand alone. */
export type ArmPart = "arm" | "lower" | "hand";

export class Figure {
  /** The last place asked about: how far it is from the outline, as the light takes it, and from the nearest arm. */
  edge = 0;
  lit = 0;
  arm = 0;
  /** And for an arm in front (`inFront`): how far it is from what the arm lies in front of, and how far in front that is, 0 to 1. */
  behind = 0;
  before = 0;

  private readonly limbs = new Float64Array(2 * PARTS * SIZE);
  private readonly palm = new Float64Array(5);
  /** The joints as the viewer sees them, and how far each is towards them. */
  readonly x = new Float64Array(16);
  readonly y = new Float64Array(16);
  readonly z = new Float64Array(16);
  private readonly seen = newSeen();
  private readonly torso = this.seen.torso;
  /** How far the chest, the waist and the hips come towards the viewer, and the nearer thigh. */
  private readonly thick = new Float64Array(4);
  private readonly hang = new Float64Array(2);
  private readonly front = new Float64Array(2);
  private readonly raised = new Float64Array(2);
  private hands!: Float32Array;
  private build!: Build;
  /** How far along its line the nearest place was, the last time `off` was asked, and the way from there. */
  private along = 0;
  private wayX = 0;
  private wayY = 0;
  private neckX = 0;
  neckY = 0;
  /** Half the width of the slope to the shoulders, to the left and to the right of where the viewer sees its middle. */
  private readonly slope = this.seen.slope;
  private bust = 0;
  shoulderX = 0;
  drop = 0;

  /** The highest any of it goes: where the neck begins, or a hand that is up. */
  get top(): number {
    return Math.min(Math.min(this.neckY, this.drop) - 0.15, Math.min(...this.y) - 0.18);
  }
  /** As far as any of it goes, and the head with it: left, top, right, bottom. */
  reach(): [number, number, number, number] {
    const { x, y } = this;
    return [Math.min(...x, -0.2) - 0.18, Math.min(...y, this.neckY - 0.4) - 0.18, Math.max(...x, 0.2) + 0.18, Math.max(...y) + 0.14];
  }

  /**
   * Lays the figure out: the whole body as it is built, its joints, the turn (radians), where the neck
   * leaves the head, the shape of both hands (body.ts `handShape`), and how much of the whole figure shows.
   */
  set(build: Build, rig: BodyRig, turn: number, neckX: number, neckY: number, hands: Float32Array, full: number): void {
    const c = Math.cos(turn), s = Math.sin(turn), { seen } = this;
    Object.assign(this, { build, neckX, neckY, hands, bust: 1 - full, shoulderX: rig.shoulderX, drop: rig.drop });
    this.front.set(rig.front);
    this.raised.set(rig.raised);
    seenFrom(build, rig, turn, seen);
    for (let k = 0; k < 16; k++) {
      this.x[k] = seen.joints[k * 2];
      this.y[k] = seen.joints[k * 2 + 1];
      this.z[k] = seen.near[k];
    }
    // How far an oval as wide and as deep as the body is comes towards the viewer, turned.
    const near = (w: number, d: number): number => 1 / Math.max(length(s / w, c / d), 0.000001);
    const deep = [build.chest[1] * DEPTH.chest, build.waist[1] * DEPTH.waist, build.hips[1] * DEPTH.hips];
    for (let k = 0; k < 3; k++) this.thick[k] = near(rig.torso[k * 4 + 2], deep[k]);
    this.thick[3] = Math.max(this.z[J.hipL], this.z[J.hipR]) + build.legThick[0];
    for (let i = 0; i < 2; i++) this.side(i, rig, c, s);
  }

  private limb(k: number, ax: number, ay: number, bx: number, by: number, ra: number, rb: number): void {
    const l = this.limbs, at = k * SIZE, dx = bx - ax, dy = by - ay;
    l[at] = ax;
    l[at + 1] = ay;
    l[at + 2] = dx;
    l[at + 3] = dy;
    l[at + 4] = 1 / Math.max(dx * dx + dy * dy, 0.000001);
    l[at + 5] = ra;
    l[at + 6] = rb - ra;
  }

  /** One arm and one leg (0 is the left of the screen). */
  private side(i: number, rig: BodyRig, c: number, s: number): void {
    const b = this.build, { x, y, palm } = this;
    const from = i * PARTS;
    const sh = i === 0 ? J.shoulderL : J.shoulderR, el = sh + 1, wr = sh + 2;
    this.limb(from + UPPER, x[sh], y[sh], x[el], y[el], b.armThick[0], b.armThick[1]);
    this.limb(from + FORE, x[el], y[el], x[wr], y[wr], b.armThick[1], b.armThick[2]);
    const ux = x[el] - x[sh], uy = y[el] - y[sh];
    this.hang[i] = smooth(0.55, 0.85, uy / Math.max(length(ux, uy), 0.000001));

    // The hand lies in a plane that runs from the wrist to where it grips.
    palmSeen(b, rig, i, x[J.handL + i] - x[wr], y[J.handL + i] - y[wr], c, s, palm);
    const [ax, ay, cx, cy, thick] = palm;
    const put = (k: number, p: ArrayLike<number>, q: ArrayLike<number>, ra: number, rb: number): void =>
      this.limb(from + k, x[wr] + ax * p[0] + cx * p[1], y[wr] + ay * p[0] + cy * p[1], x[wr] + ax * q[0] + cx * q[1], y[wr] + ay * q[0] + cy * q[1], ra * thick, rb * thick);
    const [px, py, pw, ph] = HAND.palm, half = pw - ph;
    put(PALM, [px - half, py], [px + half, py], ph, ph);
    const of = (k: number): Float32Array => this.hands.subarray(i * 12 + k * 4, i * 12 + k * 4 + 3);
    const f0 = HAND.fingers[0], f1 = of(0), f2 = of(1), tip = of(2);
    put(FINGER, f0, f1, f0[2], f1[2]);
    put(TIP, f1, f2, f1[2], f2[2]);
    put(THUMB, HAND.thumb[0], tip, HAND.thumb[0][2], tip[2]);

    const hip = i === 0 ? J.hipL : J.hipR, knee = hip + 1, ankle = hip + 2;
    this.limb(from + THIGH, x[hip], y[hip], x[knee], y[knee], b.legThick[0], b.legThick[1]);
    this.limb(from + SHIN, x[knee], y[knee], x[ankle], y[ankle], b.legThick[1], b.legThick[3]);
    // A foot turns out to the side and points the way the body faces. With its toes up it leans back.
    const foot = b.foot, way = this.seen.ways[i], toe = rig.toes[i], flat_ = Math.cos(toe) * foot, up = Math.sin(toe) * foot;
    const spot = (along: number, under: number): [number, number] => [x[ankle] + way * (along * flat_ + under * up), y[ankle] + under * flat_ - along * up];
    this.limb(from + HEEL, x[ankle], y[ankle], ...spot(FOOT.heel[0], FOOT.heel[1]), b.legThick[3], FOOT.heel[2] * foot);
    this.limb(from + TOES, ...spot(FOOT.ball[0], FOOT.sole - FOOT.ball[1]), ...spot(FOOT.toes[0], FOOT.sole - FOOT.toes[1]), FOOT.ball[1] * foot, FOOT.toes[1] * foot);
  }

  /** How far a place is from the middle line of a limb. */
  private off(k: number, x: number, y: number): number {
    const l = this.limbs, at = k * SIZE;
    const px = x - l[at], py = y - l[at + 1], dx = l[at + 2], dy = l[at + 3];
    const t = clamp01((px * dx + py * dy) * l[at + 4]);
    this.along = t;
    this.wayX = px - dx * t;
    this.wayY = py - dy * t;
    return length(this.wayX, this.wayY);
  }
  /** How much the limb asked about last is to melt into the one before it, which was reached that way (shaders.ts bend). */
  private bend(wasX: number, wasY: number, k: number): number {
    const alike = (wasX * this.wayX + wasY * this.wayY) / Math.max(length(wasX, wasY) * length(this.wayX, this.wayY), 0.000001);
    return Math.max(k * clamp01(2 - 2 * alike), 0.00001);
  }
  /** How far it is from a limb that thins evenly from one end to the other. */
  private even(k: number, x: number, y: number): number {
    const d = this.off(k, x, y);
    return d - this.limbs[k * SIZE + 5] - this.limbs[k * SIZE + 6] * this.along;
  }

  /** A hand (0 is the left of the screen): a mitten. */
  private hand(x: number, y: number, i: number): number {
    const from = i * PARTS, len = this.build.hand;
    const d = melt(this.even(from + PALM, x, y), Math.min(this.even(from + FINGER, x, y), this.even(from + TIP, x, y)), 0.09 * len);
    return melt(d, this.even(from + THUMB, x, y), this.hands[i * 12 + 11] * len);
  }
  /** The forearm and hand of one arm. */
  private lower(x: number, y: number, i: number): number {
    const [, elbow, wrist] = this.build.armThick;
    const d = this.off(i * PARTS + FORE, x, y);
    return melt(d - taper(elbow, wrist, this.along), this.hand(x, y, i), 0.012);
  }
  private upper(x: number, y: number, i: number): number {
    const [shoulder, elbow] = this.build.armThick, d = this.off(i * PARTS + UPPER, x, y);
    return d - taper(shoulder, elbow, this.along);
  }
  /** How far the two bones of an arm melt into each other at a place. */
  private elbow(x: number, y: number, i: number): number {
    this.off(i * PARTS + UPPER, x, y);
    const { wayX, wayY } = this;
    this.off(i * PARTS + FORE, x, y);
    return this.bend(wayX, wayY, BENDS.elbow);
  }
  private leg(x: number, y: number, i: number): number {
    const from = i * PARTS, [top, knee, calf, ankle] = this.build.legThick;
    const thigh = this.off(from + THIGH, x, y) - taper(top, knee, this.along), ux = this.wayX, uy = this.wayY;
    const low = this.off(from + SHIN, x, y), t = this.along, vx = this.wayX, vy = this.wayY;
    const shin = low - (t < 0.4 ? taper(knee, calf, t / 0.4) : taper(calf, ankle, (t - 0.4) / 0.6));
    const leg = melt(thigh, shin, this.bend(ux, uy, BENDS.knee));
    const heel = this.off(from + HEEL, x, y) - taper(ankle, FOOT.heel[2] * this.build.foot, this.along);
    const d = Math.min(leg, melt(shin, heel, this.bend(vx, vy, BENDS.ankle)));
    return melt(d, this.even(from + TOES, x, y), 0.06);
  }
  /** How softly an arm joins the body where the light is concerned (shaders.ts joinAt). */
  private join(x: number, y: number, i: number): number {
    const l = this.limbs, at = (i * PARTS + UPPER) * SIZE;
    const px = x - l[at], py = y - l[at + 1], k = Math.sqrt(l[at + 4]);
    const pit = (px * -l[at + 3] + py * l[at + 2]) * k * (i === 0 ? -1 : 1);
    const near = 1 - smooth(0.1, 0.24, length(px, py));
    return mix(0.02, 0.11, near * smooth(-0.015, 0.03, pit));
  }

  /** The neck and the torso. */
  private trunk(x: number, y: number): number {
    const b = this.build, t = this.torso;
    const sx = x - this.shoulderX, sy = y - this.drop;
    const down = smooth(this.neckY, this.drop + 0.1, y);
    let d = roundBox(x - mix(this.neckX, this.shoulderX, down), sy - 0.03, b.neck + 0.02 * smooth(0, 0.1, sy), 0.13, 0.05);
    d = melt(d, (length(sx / this.slope[sx < 0 ? 0 : 1], (sy - b.slope[0]) / b.slope[2]) - 1) * b.slope[2], 0.07);
    // In one line from the chest to the waist to the hips, with rounded ends (shaders.ts rowAt and ended).
    const a = smooth(t[1], t[5], y), c = smooth(t[5], t[9], y);
    const side = Math.abs(x - mix(mix(t[0], t[4], a), t[8], c)) - mix(mix(t[2], t[6], a), t[10], c), ends = Math.max(t[1] - t[3] - y, y - t[9] - t[11]);
    const k = 0.14, m = Math.max(k - Math.abs(side - ends), 0) / k;
    return melt(d, Math.max(side, ends) + m * m * k * 0.25, 0.09);
  }

  /**
   * Asks about so much of one arm (0 is the left of the screen) in front of the rest of the body. The
   * answer is in `edge`, `lit`, `behind` and `before`. Round the elbow `lit` goes by the whole arm all the
   * same: it is still one with its upper arm there (shaders.ts armAt).
   */
  inFront(x: number, y: number, i: number, part: ArmPart): void {
    const whole = part === "arm", lower = part === "hand" ? this.hand(x, y, i) : this.lower(x, y, i), upper = this.upper(x, y, i);
    const one = part === "hand" ? lower : melt(upper, lower, this.elbow(x, y, i));
    const beyond = smooth(1.1, 2.4, length(x - this.x[i * 3 + 1], y - this.y[i * 3 + 1]) / this.build.armThick[1]);
    this.edge = whole ? one : lower;
    this.lit = whole ? one : mix(one, lower, beyond);
    // Too far off to matter.
    if (this.edge > 0.12) {
      this.behind = 1;
      this.before = 0;
      return;
    }
    const { z, thick, torso: t } = this, o = 1 - i, sh = i === 0 ? J.shoulderL : J.shoulderR;
    this.off(i * PARTS + UPPER, x, y);
    const high = mix(z[sh], z[sh + 1], this.along), joined = 1 - smooth(0.1, 0.6, this.along);
    const fore = this.even(i * PARTS + FORE, x, y), low = mix(z[sh + 1], z[sh + 2], this.along), trunk = this.trunk(x, y);
    // What it can lie in front of: the rest of the body, and the arm it belongs to.
    const rest = Math.min(trunk, this.leg(x, y, 0), this.leg(x, y, 1), this.upper(x, y, o), this.lower(x, y, o)), own = !whole && upper < rest;
    this.behind = own ? upper : rest;
    // The front of the torso is nearest in the middle, and level with the arms at its outline.
    const k = y < t[5] ? smooth(t[1], t[5], y) : 1 + smooth(t[5], t[9], y), j = k < 1 ? 0 : 1;
    const wide = mix(t[j * 4 + 2], t[j * 4 + 6], k - j), inside = clamp01(-trunk / Math.max(wide, 0.000001));
    const front = y > t[9] + t[11] * 0.6 ? thick[3] : mix(thick[j], thick[j + 1], k - j) * Math.sqrt(inside * (2 - inside));
    // At the shoulder it grows out of the body, however far round it is seen.
    if (own) this.before = smooth(0.02, 0.12, low - high);
    else this.before = upper < fore ? smooth(0.02, 0.12, high - front) * (1 - joined) : smooth(0.02, 0.12, low - front);
  }

  /** Asks about a place: the answer is in `edge`, `lit` and `arm`. */
  at(x: number, y: number): void {
    const t = this.torso, d = this.trunk(x, y);
    const u0 = this.upper(x, y, 0), u1 = this.upper(x, y, 1), f0 = this.lower(x, y, 0), f1 = this.lower(x, y, 1);
    const legs = Math.min(this.leg(x, y, 0), this.leg(x, y, 1));
    const web = (i: number): number => mix(mix(mix(0.02, 0.07, this.front[i]), 0.16, this.bust * this.hang[i]), ARMPIT, this.raised[i]);
    let edge = melt(melt(d, u0, web(0)), u1, web(1));
    const e0 = this.elbow(x, y, 0), e1 = this.elbow(x, y, 1);
    edge = melt(melt(edge, f0, Math.max(0.02, e0)), f1, Math.max(0.02, e1));
    const lit = melt(melt(d, melt(u0, f0, e0), this.join(x, y, 0)), melt(u1, f1, e1), this.join(x, y, 1));
    const flank = mix(0.008, 0.06, smooth(0.04, 0.14, Math.abs(x - t[8])));
    this.edge = melt(edge, legs, flank);
    this.lit = melt(lit, legs, flank);
    this.arm = Math.min(u0, f0, u1, f1);
  }
}

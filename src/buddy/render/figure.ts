// Lens Buddy: the shape of the figure below the head, for the processor. How far a place is from its
// outline, worked out as the shaders do (shaders.ts figureArmsAt and lowerAt): the neck, the torso, the
// arms and the legs are soft shapes between the joints, melted into one. The parts are laid out where
// the viewer sees them, so the outline is right at every turn. Block units, +y down. Under 0 is inside.
import { DEPTH, FOOT, HAND, J, jointDepths, type BodyRig, type Build } from "./body";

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
const oval = (x: number, y: number, rx: number, ry: number): number => {
  const k0 = length(x / rx, y / ry), k1 = length(x / (rx * rx), y / (ry * ry));
  return k0 < 0.0001 ? -Math.min(rx, ry) : (k0 * (k0 - 1)) / k1;
};

// A limb is a line from a to b. Each side has ten, seven numbers each: where it starts, the way to its
// end, one over its length squared, how thick it is at each end.
const UPPER = 0, FORE = 1, PALM = 2, FINGER = 3, TIP = 4, THUMB = 5, THIGH = 6, SHIN = 7, HEEL = 8, TOES = 9;
const PARTS = 10, SIZE = 7;

export class Figure {
  /** The last place asked about: how far it is from the outline, as the light takes it, and from the nearest arm. */
  edge = 0;
  lit = 0;
  arm = 0;
  /** And for an arm in front (`inFront`): how far it is from what the arm lies in front of, and how far in front that is, 0 to 1. */
  behind = 0;
  before = 0;

  private readonly limbs = new Float64Array(2 * PARTS * SIZE);
  private readonly depths = new Float32Array(16);
  /** The joints as the viewer sees them, and how far each is towards them. */
  readonly x = new Float64Array(16);
  readonly y = new Float64Array(16);
  readonly z = new Float64Array(16);
  private readonly torso = new Float64Array(12);
  /** How far the chest, the waist and the hips come towards the viewer, and the nearer thigh. */
  private readonly thick = new Float64Array(4);
  private readonly hang = new Float64Array(2);
  private readonly front = new Float64Array(2);
  private build!: Build;
  /** How far along its line the nearest place was, the last time `off` was asked. */
  private along = 0;
  private neckX = 0;
  neckY = 0;
  private slope = 0;
  private bust = 0;
  private web = 0.03;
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
   * leaves the head, how far each hand has come in front, how closed the left hand is, and how much of
   * the whole figure shows.
   */
  set(build: Build, rig: BodyRig, turn: number, neckX: number, neckY: number, handL: number, handR: number, grip: number, full: number): void {
    const c = Math.cos(turn), s = Math.sin(turn), mid = rig.shoulderX;
    Object.assign(this, { build, neckX, neckY, bust: 1 - full, shoulderX: mid, drop: rig.drop });
    this.front[0] = handL;
    this.front[1] = handR;
    const depth = jointDepths(build, rig, this.depths);
    const seen = (x: number, z: number): number => mid + c * (x - mid) + s * z;
    for (let k = 0; k < 16; k++) {
      this.x[k] = seen(rig.joints[k * 2], depth[k]);
      this.y[k] = rig.joints[k * 2 + 1];
      this.z[k] = c * depth[k] - s * (rig.joints[k * 2] - mid);
    }
    // An oval as wide and as deep as the body is, seen from this side.
    const wide = (w: number, d: number): number => length(w * c, d * s);
    const near = (w: number, d: number): number => 1 / Math.max(length(s / w, c / d), 0.000001);
    const deep = [build.chest[1] * DEPTH.chest, build.waist[1] * DEPTH.waist, build.hips[1] * DEPTH.hips];
    for (let k = 0; k < 3; k++) {
      this.torso[k * 4] = seen(rig.torso[k * 4], 0);
      this.torso[k * 4 + 1] = rig.torso[k * 4 + 1];
      this.torso[k * 4 + 2] = wide(rig.torso[k * 4 + 2], deep[k]);
      this.torso[k * 4 + 3] = rig.torso[k * 4 + 3];
      this.thick[k] = near(rig.torso[k * 4 + 2], deep[k]);
    }
    this.thick[3] = Math.max(this.z[J.hipL], this.z[J.hipR]) + build.legThick[0];
    this.slope = wide(build.slope[1], build.chest[1] * DEPTH.chest * DEPTH.slope);
    for (let i = 0; i < 2; i++) this.side(i, i === 0 ? grip : 0, rig, c, s);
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

  /** One arm and one leg (0 is the left of the screen). `g` is how far that hand is closed. */
  private side(i: number, g: number, rig: BodyRig, c: number, s: number): void {
    const b = this.build, { x, y, depths } = this;
    const from = i * PARTS, out = i === 0 ? -1 : 1;
    const sh = i === 0 ? J.shoulderL : J.shoulderR, el = sh + 1, wr = sh + 2;
    this.limb(from + UPPER, x[sh], y[sh], x[el], y[el], b.armThick[0], b.armThick[1]);
    this.limb(from + FORE, x[el], y[el], x[wr], y[wr], b.armThick[1], b.armThick[2]);
    const ux = x[el] - x[sh], uy = y[el] - y[sh];
    this.hang[i] = smooth(0.55, 0.85, uy / Math.max(length(ux, uy), 0.000001));

    // The hand lies in a plane through the forearm: one way runs along it, the other across it towards
    // the thumb. Seen from the side it is thinner.
    const j = rig.joints;
    let ax = j[wr * 2] - j[el * 2], ay = j[wr * 2 + 1] - j[el * 2 + 1], az = depths[wr] - depths[el];
    const far = Math.sqrt(ax * ax + ay * ay + az * az) || 0.000001;
    ax /= far;
    ay /= far;
    az /= far;
    const flat = length(ax, ay) || 0.000001, len = b.hand;
    const alongX = (c * ax + s * az) * len, alongY = ay * len;
    const lean = rig.thumbs[i], acrossX = ((c * -ay) / flat) * len * out, acrossY = (ax / flat) * len * out;
    // How much of its width shows: all of it from the front, less than half edge on.
    const lx = length(alongX, alongY) || 0.000001;
    const shows = Math.min(1, Math.abs(alongX * acrossY - alongY * acrossX) / (lx * len));
    const thin = Math.sqrt(shows * shows + (1 - shows * shows) / 4.84) * len;
    const put = (k: number, p: readonly number[], q: readonly number[], ra: number, rb: number): void =>
      this.limb(
        from + k,
        x[wr] + alongX * p[0] + acrossX * p[1] * lean, y[wr] + alongY * p[0] + acrossY * p[1] * lean,
        x[wr] + alongX * q[0] + acrossX * q[1] * lean, y[wr] + alongY * q[0] + acrossY * q[1] * lean, ra * thin, rb * thin,
      );
    const [px, py, pw, ph] = HAND.palm, half = pw - ph;
    put(PALM, [px - half, py], [px + half, py], ph, ph);
    const fold = (open: readonly number[], shut: readonly number[]): number[] => open.map((v, k) => mix(v, shut[k], g));
    const f0 = HAND.fingers[0], f1 = fold(HAND.fingers[1], HAND.fist.fingers[0]), f2 = fold(HAND.fingers[2], HAND.fist.fingers[1]);
    put(FINGER, f0, f1, f0[2], f1[2]);
    put(TIP, f1, f2, f1[2], f2[2]);
    const tip = fold(HAND.thumb[1], HAND.fist.thumb);
    put(THUMB, HAND.thumb[0], tip, HAND.thumb[0][2], tip[2]);
    if (i === 0) this.web = mix(0.03, 0.08, g);

    const hip = i === 0 ? J.hipL : J.hipR, knee = hip + 1, ankle = hip + 2;
    this.limb(from + THIGH, x[hip], y[hip], x[knee], y[knee], b.legThick[0], b.legThick[1]);
    this.limb(from + SHIN, x[knee], y[knee], x[ankle], y[ankle], b.legThick[1], b.legThick[3]);
    // A foot turns out to the side and points the way the body faces.
    const foot = b.foot, way = (out * c + 0.72 * s) * foot;
    this.limb(from + HEEL, x[ankle], y[ankle], x[ankle] + way * FOOT.heel[0], y[ankle] + foot * FOOT.heel[1], b.legThick[3], FOOT.heel[2] * foot);
    this.limb(
      from + TOES, x[ankle] + way * FOOT.ball[0], y[ankle] + foot * (FOOT.sole - FOOT.ball[1]),
      x[ankle] + way * FOOT.toes[0], y[ankle] + foot * (FOOT.sole - FOOT.toes[1]), FOOT.ball[1] * foot, FOOT.toes[1] * foot,
    );
  }

  /** How far a place is from the middle line of a limb. */
  private off(k: number, x: number, y: number): number {
    const l = this.limbs, at = k * SIZE;
    const px = x - l[at], py = y - l[at + 1], dx = l[at + 2], dy = l[at + 3];
    const t = clamp01((px * dx + py * dy) * l[at + 4]);
    this.along = t;
    return length(px - dx * t, py - dy * t);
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
    return melt(d, this.even(from + THUMB, x, y), (i === 0 ? this.web : 0.03) * len);
  }
  /** The forearm and hand of one arm. */
  private lower(x: number, y: number, i: number): number {
    const [, elbow, wrist] = this.build.armThick;
    const d = this.off(i * PARTS + FORE, x, y);
    return melt(d - mix(elbow, wrist, smooth(0.2, 1, this.along)), this.hand(x, y, i), 0.012);
  }
  private upper(x: number, y: number, i: number): number {
    return this.even(i * PARTS + UPPER, x, y);
  }
  private leg(x: number, y: number, i: number): number {
    const from = i * PARTS, [top, knee, calf, ankle] = this.build.legThick;
    const up = this.off(from + THIGH, x, y), thigh = up - mix(top, knee, this.along * (0.6 + 0.4 * this.along));
    const low = this.off(from + SHIN, x, y), t = this.along;
    const shin = low - mix(knee, ankle, smooth(0.35, 1, t)) - (calf - knee) * smooth(0.1, 0.4, t) * (1 - smooth(0.4, 0.8, t));
    const d = Math.min(thigh, shin, this.even(from + HEEL, x, y));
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
    d = melt(d, (length(sx / this.slope, (sy - b.slope[0]) / b.slope[2]) - 1) * b.slope[2], 0.07);
    d = melt(d, roundBox(x - t[0], y - t[1], t[2], t[3], t[2] * 0.55), 0.06);
    d = melt(d, oval(x - t[4], y - t[5], t[6], t[7]), 0.1);
    return melt(d, roundBox(x - t[8], y - t[9], t[10], t[11], Math.min(t[10], t[11])), 0.08);
  }

  /**
   * Asks about one arm (0 is the left of the screen) in front of the rest of the body: the `whole` of
   * it, or its forearm and hand. The answer is in `edge`, `lit`, `behind` and `before`.
   */
  inFront(x: number, y: number, i: number, whole: boolean): void {
    const lower = this.lower(x, y, i), upper = this.upper(x, y, i);
    this.edge = this.lit = whole ? Math.min(upper, lower) : lower;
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
    let d = Math.min(trunk, this.leg(x, y, 0), this.leg(x, y, 1), this.upper(x, y, o), this.lower(x, y, o));
    if (!whole) d = Math.min(d, upper);
    this.behind = d;
    // The front of the torso is nearest in the middle, and level with the arms at its outline.
    const k = y < t[5] ? smooth(t[1], t[5], y) : 1 + smooth(t[5], t[9], y), j = k < 1 ? 0 : 1;
    const wide = mix(t[j * 4 + 2], t[j * 4 + 6], k - j), inside = clamp01(-trunk / Math.max(wide, 0.000001));
    const front = y > t[9] + t[11] * 0.6 ? thick[3] : mix(thick[j], thick[j + 1], k - j) * Math.sqrt(inside * (2 - inside));
    // At the shoulder it grows out of the body, however far round it is seen.
    this.before = upper < fore ? smooth(0.04, 0.2, high - front) * (1 - joined) : smooth(0.04, 0.2, low - front);
  }

  /** Asks about a place: the answer is in `edge`, `lit` and `arm`. */
  at(x: number, y: number): void {
    const t = this.torso, d = this.trunk(x, y);
    const u0 = this.upper(x, y, 0), u1 = this.upper(x, y, 1), f0 = this.lower(x, y, 0), f1 = this.lower(x, y, 1);
    const legs = Math.min(this.leg(x, y, 0), this.leg(x, y, 1));
    const web = (i: number): number => mix(mix(0.02, 0.07, this.front[i]), 0.16, this.bust * this.hang[i]);
    let edge = melt(melt(d, u0, web(0)), u1, web(1));
    edge = melt(melt(edge, f0, 0.02), f1, 0.02);
    const lit = melt(melt(d, Math.min(u0, f0), this.join(x, y, 0)), Math.min(u1, f1), this.join(x, y, 1));
    const flank = mix(0.008, 0.06, smooth(0.04, 0.14, Math.abs(x - t[8])));
    this.edge = melt(edge, legs, flank);
    this.lit = melt(lit, legs, flank);
    this.arm = Math.min(u0, f0, u1, f1);
  }
}

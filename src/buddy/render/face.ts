// Lens Buddy: the eyes, the lashes and the mouth, for the processor: how far a place on the face is
// from each, worked out as the shaders do (shaders.ts eyeAt, lashAt and mouthAt). Head units, +y up.
// Under 0 is inside.
import type { BuddyPose, BuddyStyle } from "../types";
import { clamp01, mix, roundBox } from "./figure";
import { EYE_SHAPES, HEAD, LASHES } from "./head";

export class Face {
  /** The last place asked about (`at`): how far it is from the nearest eye with its lashes, and from the mouth. */
  eye = 1e4;
  mouth = 1e4;
  /** And where it is from that eye's middle, in half widths and half heights of an open eye (+y down). */
  u = 0;
  v = 0;

  private readonly shut = new Float64Array(2);
  /** Where each lash stands and the way to its tip, five numbers each, for the left eye and then the right. */
  private readonly lashes = new Float64Array(2 * LASHES.count * 5);
  private hasLashes = false;
  private hasMouth = false;
  private w0 = 1;
  private h0 = 1;
  private lookX = 0;
  private lookY = 0;
  private smile = 0;
  private squint = 0;
  private open = 0;
  private wide = 0;
  private tall = 0;

  /** `far` is how far from them anything of the eyes or their light can still be seen. */
  set(pose: Readonly<BuddyPose>, style: BuddyStyle, far: number): void {
    const [half, tall] = EYE_SHAPES[style.eyes], w0 = half * pose.eyeScale, h0 = tall * pose.eyeScale, { smile, squint } = pose;
    this.w0 = w0;
    this.h0 = h0;
    // The eyes sit on the front of the face and ride over it as they look around.
    this.lookX = pose.eyeX * 0.024;
    this.lookY = pose.eyeY * 0.019;
    this.smile = smile;
    this.squint = squint;
    this.open = pose.mouth;
    this.shut[0] = pose.blinkL;
    this.shut[1] = pose.blinkR;
    this.hasMouth = style.mouth;
    this.hasLashes = style.lashes;
    this.wide = HEAD.eyeX + w0 * 1.4 + 0.09 + far;
    this.tall = h0 + 0.09 + far;
    if (!style.lashes) return;
    for (let side = 0; side < 2; side++) {
      const shut = this.shut[side], out = side === 0 ? -1 : 1, w = w0 * (1 + 0.34 * shut), h = mix(h0, 0.0078, shut);
      const r = Math.min(w, h), lid = mix(h0 * 1.5, h0 * 0.02, squint), arched = smile * (1 - shut), radius = w0 * 1.32;
      for (let i = 0; i < LASHES.count; i++) {
        const x = w * (LASHES.from + LASHES.step * i), ex = Math.max(Math.abs(x) - (w - r), 0);
        const top = Math.min(h - r + Math.sqrt(Math.max(r * r - ex * ex, 0)), lid);
        const stand = mix(top, Math.sqrt(Math.max(radius * radius - x * x, 0)) - radius * 0.6 + h0 * 0.2, arched) - 0.006;
        const lean = LASHES.lean + LASHES.fan * i, len = LASHES.length - LASHES.shorter * Math.abs(i - (LASHES.count - 1) / 2);
        const dx = Math.sin(lean) * len * out, dy = Math.cos(lean) * len + 0.006;
        this.lashes.set([x * out, stand, dx, dy, 1 / (dx * dx + dy * dy)], (side * LASHES.count + i) * 5);
      }
    }
  }

  /** Whether a place is near enough to the eyes or the mouth to show anything of them. */
  near(x: number, y: number): boolean {
    const up = y - HEAD.eyeY - this.lookY;
    return up < this.tall && up > -0.16 - this.tall && Math.abs(x - this.lookX) < this.wide;
  }

  /** Asks about a place on the face: the answer is in `eye`, `mouth`, `u` and `v`. */
  at(x: number, y: number): void {
    const up = y - HEAD.eyeY - this.lookY, l = x + HEAD.eyeX - this.lookX, r = x - HEAD.eyeX - this.lookX;
    const dl = this.oneEye(l, up, 0), dr = this.oneEye(r, up, 1);
    this.eye = Math.min(dl, dr);
    this.u = (dl < dr ? l : r) / this.w0;
    this.v = -up / this.h0;
    this.mouth = this.hasMouth ? this.lips(x - this.lookX * 0.8, y - (HEAD.eyeY - 0.135) - this.lookY * 0.8) : 1e4;
  }

  /** After `at`: how far that place is from the small light in the eye, where a look has one. It is no smaller than `least` across. */
  glint(least: number): number {
    const x = (this.u + 0.28) * this.w0, y = (this.v + 0.42) * this.h0;
    return Math.sqrt(x * x + y * y) - Math.max(0.3 * this.w0, least);
  }

  private oneEye(x: number, y: number, side: 0 | 1): number {
    const { w0, h0, squint } = this, shut = this.shut[side];
    // A lid closing turns the upright pill into a lying one, and a squint brings both lids in flat.
    const h = mix(h0, 0.0078, shut), w = w0 * (1 + 0.34 * shut);
    let d = Math.max(roundBox(x, y, w, h, Math.min(w, h)), y - mix(h0 * 1.5, h0 * 0.02, squint), -y - mix(h0 * 1.5, h0 * 0.5, squint));
    const arched = this.smile * (1 - shut);
    if (arched > 0) {
      // An arch, open below: a happy eye.
      const radius = w0 * 1.32, ax = Math.abs(x), ay = y + radius * 0.6, ex = ax - 0.8829 * radius, ey = ay - 0.4695 * radius;
      const arch = 0.4695 * ax > 0.8829 * ay ? Math.sqrt(ex * ex + ey * ey) : Math.abs(Math.sqrt(ax * ax + ay * ay) - radius);
      d = mix(d, arch - h0 * 0.2, arched);
    }
    if (!this.hasLashes) return d;
    const all = this.lashes, from = side * LASHES.count * 5;
    let least = 1;
    for (let at = from; at < from + LASHES.count * 5; at += 5) {
      const qx = x - all[at], qy = y - all[at + 1], dx = all[at + 2], dy = all[at + 3];
      const k = clamp01((qx * dx + qy * dy) * all[at + 4]), gx = qx - dx * k, gy = qy - dy * k;
      least = Math.min(least, gx * gx + gy * gy);
    }
    return Math.min(d, Math.sqrt(least) - LASHES.thick);
  }

  private lips(x: number, y: number): number {
    const hw = 0.05 * (1 + 0.12 * this.smile), c = Math.min(Math.max(x, -hw), hw), top = (4 + 7 * this.smile) * c * c;
    const bottom = top - this.open * 0.034 * (1 - (c * c) / (hw * hw));
    const dy = Math.max(y - top, bottom - y), dx = Math.abs(x) - hw, ax = Math.max(dx, 0), ay = Math.max(dy, 0);
    return Math.sqrt(ax * ax + ay * ay) + Math.min(Math.max(dx, dy), 0) - 0.0052;
  }
}

/** Light moving inside glass (shaders.ts innerLightAt): a few slow ripples whose bright folds drift and curl. */
export function innerLight(x: number, y: number, t: number): number {
  let qx = x * 13 + Math.sin(t * 0.23) * 1.2, qy = y * 13 + Math.cos(t * 0.19) * 1.2, c = 0;
  for (let i = 0; i < 3; i++) {
    const dx = 0.6 * Math.sin(qy * 1.3 + t * (0.5 + 0.2 * i) + i * 1.7), dy = 0.6 * Math.cos(qx * 1.2 - t * (0.45 + 0.15 * i) + i * 2.3);
    qx += dx;
    qy += dy;
    c += Math.pow(0.5 + 0.5 * Math.sin(qx + 0.6 * qy + t * 0.3), 5);
  }
  return c / 3;
}

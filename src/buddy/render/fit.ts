// Lens Buddy: fitting a thing to the head that wears it. Hats sit on the hair, glasses sit on the
// skin, and both ask here where that is. Pure maths (render/hats.ts and render/faceWear.ts build on it).
import type { BuddyHair } from "../types";
import { hairCover, type HairCover } from "./hair";
import { HEAD, headField, headRadius, type HeadForms, type V3 } from "./head";
import type { MeshBuilder } from "./mesh";

export const TURN = Math.PI * 2;

export const unit = (a: V3): V3 => {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

/** One head, the hair on it, and the mesh being made for it. */
export interface Fit {
  b: MeshBuilder;
  f: HeadForms;
  cover: HairCover;
  /** How far a hat is lifted by the hair under it. */
  up: number;
  /** The upright axis of the skull: how far back it is. */
  z: number;
  /** A point on the outside of the head (its hair, or its skin where there is none) along a direction from its middle, lifted off by `lift`. */
  skin: (dir: V3, lift?: number) => V3;
  /** The same on the bare skin, under any hair. */
  bare: (dir: V3, lift?: number) => V3;
  /** How far forward the face is at a place on it. */
  faceZ: (x: number, y: number) => number;
  /** The skull, a little larger: what a hat's dome follows. It is larger again by the hair under it. */
  dome: (grow: number, to: number, slot: number) => void;
  /** The rim of that dome: its height, and its radii there. */
  rim: (grow: number, to: number) => { y: number; rx: number; rz: number };
}

/** `covered`: the thing hides the crown, so the hair under it is pressed flat. */
export function fitTo(b: MeshBuilder, f: HeadForms, hair: BuddyHair, covered: boolean): Fit {
  const o = HEAD.origin;
  const cover = hairCover(hair, f, covered);
  const up = cover.crown;
  const { centre, radii } = f.skull;
  const out = (dir: V3, reach: (d: V3) => number, lift: number): V3 => {
    const d = unit(dir);
    const r = reach(d) + lift;
    return [o[0] + d[0] * r, o[1] + d[1] * r, o[2] + d[2] * r];
  };
  return {
    b, f, cover, up,
    z: centre[2],
    skin: (dir, lift = 0) => out(dir, cover.reach, lift),
    bare: (dir, lift = 0) => out(dir, (d) => headRadius(d, f), lift),
    faceZ(x, y) {
      let lo = 0, hi = 0.7;
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2;
        if (headField([x, y, mid], f) < 0) lo = mid;
        else hi = mid;
      }
      return lo;
    },
    dome(grow, to, slot) {
      const g = grow + up;
      b.ball(centre, [radii[0] + g, radii[1] + g, radii[2] + g], slot, { rings: 16, segments: 36, to });
    },
    rim(grow, to) {
      const theta = Math.PI * to;
      const g = grow + up;
      return { y: centre[1] + Math.cos(theta) * (radii[1] + g), rx: Math.sin(theta) * (radii[0] + g), rz: Math.sin(theta) * (radii[2] + g) };
    },
  };
}

/** A small flower facing +z: five petals round a middle. */
export function flower(b: MeshBuilder, r: number, petals: number, middle: number): void {
  for (let i = 0; i < 5; i++) {
    const a = (TURN * i) / 5 + 0.3;
    b.place([Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 0], [0, 0, a], () => b.ball([0, 0, 0], [r * 0.56, r * 0.4, r * 0.18], petals, { rings: 6, segments: 10 }));
  }
  b.ball([0, 0, r * 0.14], [r * 0.34, r * 0.34, r * 0.24], middle, { rings: 6, segments: 10 });
}

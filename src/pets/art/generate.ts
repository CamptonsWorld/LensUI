// Lens Pets pixel generator (docs/plans/pets.md §4). PetSpec → every pose as palette-indexed frames.
//
// How a frame is made, the way a pixel artist would:
//  1. A body plan is built from rounded primitives (ellipses, capsules, superellipses, triangles, tapered tails),
//     mirrored about the centre line, posed by a small rig (squash, bob, legs, ears, tail, arms).
//  2. Each primitive is rasterised at pixel centres and shaded as its own form (sphere normal, light from the top
//     left, a reflected rim on the bottom right), quantised to a 4-step hue-shifted ramp.
//  3. Markings are decals that change the material but keep the form shading.
//  4. Creases: the part behind a front part (paw, arm, head over body) gets a darker line where they meet.
//  5. Face (eyes 2-3 px with a highlight pixel, mouth, blush), then a selective outline: the outline is a darker
//     shade of the colour it borders, lighter on the lit top edge, never black.
//  6. Clean-up: no orphan pixels, no lone shade pixels; at most 16 colours (closest pairs merge in OKLab).
// Pure and deterministic for a spec (seeded); no DOM. render.ts draws the result.

import { PET_POSES, type PetPose, type PetSpec } from "../types";
import { contrast, deltaE, mix, ramp } from "./palette";

export interface Frame {
  /** Palette index per pixel, row-major; 0 = transparent. */
  px: Uint8Array;
  w: number;
  h: number;
  /** How long this frame is held, in ms. */
  ms: number;
  /** The feet centre (ground point) in frame pixels. */
  anchor: { x: number; y: number };
}

export interface PetFrames {
  size: number;
  /** palette[0] is transparent; at most 16 colours follow. */
  palette: string[];
  poses: Record<PetPose, Frame[]>;
}

// ------------------------------------------------------------------ seeded random

export function petRng(seed: number) {
  let s = (seed >>> 0) ^ 0x9e3779b9 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ colour slots

/** Materials, each with 5 levels: 0 outline, 1 shadow, 2 base, 3 light, 4 highlight. */
const BODY = 0;
const BELLY = 1;
const ACCENT = 2;
const ACC = 3;
const MATS = 4;
/** Decal-only material: paints the blush colour (inner ears on the big sprite). */
const PINK = MATS;
const slot = (mat: number, lvl: number) => 1 + mat * 5 + lvl;
const PUPIL = 21;
const WHITE = 22;
const BLUSH = 23;
const SLOTS = 24;

/** Hex colour for every slot (index 0 unused). */
function slotColors(spec: PetSpec): string[] {
  const c = spec.colors;
  const body = ramp(c.body);
  const bellyBase = c.belly ?? mix(c.body, "#fff6e8", 0.6);
  const belly = ramp(bellyBase);
  const accent = ramp(c.accent);
  const acc = ramp(c.accessory ?? c.accent);
  const out: string[] = new Array(SLOTS).fill("#000000");
  for (let i = 0; i < 5; i++) {
    out[slot(BODY, i)] = body[i];
    out[slot(BELLY, i)] = belly[i];
    out[slot(ACCENT, i)] = accent[i];
    out[slot(ACC, i)] = acc[i];
  }
  // Belly sits inside the body: its outline is the body's, its top light is its own light.
  out[slot(BELLY, 0)] = body[0];
  out[slot(BELLY, 4)] = belly[3];
  // Eyes: a deep, cool version of the eye colour (or the body outline pushed darker).
  const eyeBase = c.eye ?? mix(body[0], "#1a1530", 0.55);
  out[PUPIL] = ramp(eyeBase)[spec.colors.eye ? 1 : 2];
  if (deltaE(out[PUPIL], "#000000") < 0.12) out[PUPIL] = mix(out[PUPIL], "#2a2340", 0.6);
  out[WHITE] = "#fffaf0";
  out[BLUSH] = mix(body[3], "#ff7a9c", 0.5);
  return out;
}

// ------------------------------------------------------------------ primitives

type Shape =
  | { k: "e"; cx: number; cy: number; rx: number; ry: number; rot: number }
  | { k: "c"; x1: number; y1: number; x2: number; y2: number; r1: number; r2: number }
  | { k: "t"; ax: number; ay: number; bx: number; by: number; cx: number; cy: number }
  | { k: "s"; cx: number; cy: number; rx: number; ry: number; n: number };

interface Prim {
  s: Shape;
  mat: number;
  part: string;
  /** Draws a crease line on the part behind it. */
  edge?: boolean;
  /** Erases what is under it (a cut-out). */
  erase?: boolean;
  /** Lighting bias (+ lighter, - darker). */
  lit?: number;
  /** Fixed level instead of form shading. */
  flat?: number;
  /** Pixels at or below this y are never covered (ground). */
  clip?: number;
  /** Shade with this shape's form instead of its own (several primitives read as one form). */
  ns?: Shape;
}

function inside(s: Shape, x: number, y: number): boolean {
  switch (s.k) {
    case "e": {
      const dx = x - s.cx;
      const dy = y - s.cy;
      const co = Math.cos(s.rot);
      const si = Math.sin(s.rot);
      const u = (dx * co + dy * si) / s.rx;
      const v = (-dx * si + dy * co) / s.ry;
      return u * u + v * v <= 1;
    }
    case "c": {
      const vx = s.x2 - s.x1;
      const vy = s.y2 - s.y1;
      const L = vx * vx + vy * vy || 1e-9;
      let t = ((x - s.x1) * vx + (y - s.y1) * vy) / L;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const r = s.r1 + (s.r2 - s.r1) * t;
      const px = s.x1 + vx * t - x;
      const py = s.y1 + vy * t - y;
      return px * px + py * py <= r * r;
    }
    case "t": {
      const d1 = (x - s.bx) * (s.ay - s.by) - (s.ax - s.bx) * (y - s.by);
      const d2 = (x - s.cx) * (s.by - s.cy) - (s.bx - s.cx) * (y - s.cy);
      const d3 = (x - s.ax) * (s.cy - s.ay) - (s.cx - s.ax) * (y - s.ay);
      const neg = d1 < 0 || d2 < 0 || d3 < 0;
      const pos = d1 > 0 || d2 > 0 || d3 > 0;
      return !(neg && pos);
    }
    case "s": {
      const u = Math.abs((x - s.cx) / s.rx);
      const v = Math.abs((y - s.cy) / s.ry);
      return Math.pow(u, s.n) + Math.pow(v, s.n) <= 1;
    }
  }
}

/** Screen-space form normal (nx, ny); nz follows. */
function normal(s: Shape, x: number, y: number): [number, number] {
  switch (s.k) {
    case "e": {
      const dx = x - s.cx;
      const dy = y - s.cy;
      const co = Math.cos(s.rot);
      const si = Math.sin(s.rot);
      const u = (dx * co + dy * si) / s.rx;
      const v = (-dx * si + dy * co) / s.ry;
      return [u * co - v * si, u * si + v * co];
    }
    case "c": {
      const vx = s.x2 - s.x1;
      const vy = s.y2 - s.y1;
      const L = vx * vx + vy * vy || 1e-9;
      let t = ((x - s.x1) * vx + (y - s.y1) * vy) / L;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const r = Math.max(0.6, s.r1 + (s.r2 - s.r1) * t);
      return [(x - (s.x1 + vx * t)) / r, (y - (s.y1 + vy * t)) / r];
    }
    case "t": {
      const gx = (s.ax + s.bx + s.cx) / 3;
      const gy = (s.ay + s.by + s.cy) / 3;
      const R = Math.max(Math.hypot(s.ax - gx, s.ay - gy), Math.hypot(s.bx - gx, s.by - gy), Math.hypot(s.cx - gx, s.cy - gy)) * 0.8;
      return [(x - gx) / R, (y - gy) / R];
    }
    case "s": {
      const u = (x - s.cx) / s.rx;
      const v = (y - s.cy) / s.ry;
      const f = Math.pow(Math.pow(Math.abs(u), s.n) + Math.pow(Math.abs(v), s.n), 1 / s.n);
      const gx = Math.sign(u) * Math.pow(Math.abs(u), s.n - 1);
      const gy = Math.sign(v) * Math.pow(Math.abs(v), s.n - 1);
      const g = Math.hypot(gx, gy) || 1;
      const m = Math.pow(Math.min(1, f), 2.2);
      return [(gx / g) * m, (gy / g) * m];
    }
  }
}

function extent(s: Shape): number {
  switch (s.k) {
    case "e":
    case "s":
      return Math.min(s.rx, s.ry);
    case "c":
      return Math.max(s.r1, s.r2);
    case "t":
      return 2;
  }
}

const LX = -0.46;
const LY = -0.6;
const LZ = 0.65;

// ------------------------------------------------------------------ the rig (one pose frame)

type EyeState = "open" | "half" | "closed" | "happy" | "wide" | "x" | "down";
type Fx =
  | { k: "dots"; n: number }
  | { k: "z"; t: number }
  | { k: "bang"; t: number }
  | { k: "spark"; t: number }
  | { k: "sweat"; t: number }
  | { k: "heart"; t: number };

interface Rig {
  lift: number;
  sx: number;
  sy: number;
  headDx: number;
  headDy: number;
  /** 3/4 turn: features shift this many px toward the facing side (right). */
  face: number;
  eyes: EyeState;
  eyeDx: number;
  eyeDy: number;
  mouth: "auto" | "open" | "o" | "flat" | "none";
  blush: boolean;
  /** Foot lift (px) and forward shift for the left and right foot. */
  feet: [number, number];
  feetDx: [number, number];
  /** Arm raise: 0 rest, 1 out, 2 up. */
  arms: [number, number];
  ear: number;
  tail: number;
  wing: number;
  pose: "stand" | "sit" | "lie" | "dangle" | "climb";
  /** 3/4 travel view (0 front .. 1 turned toward the right): the body turns, the head leads, legs step. */
  turn: number;
  /** The body sinks this many px (walk bob); the feet stay planted. */
  bob: number;
  /** Shear toward the right per px above `pivot` (a run lean, a swing while dangling). */
  lean: number;
  pivot: number;
  /** The whole pet moves this many px right (climb: hugging the wall). */
  shiftX: number;
  /** Side-view legs: [dx, lift] for near back, near front, far back, far front. */
  legs: [number, number][] | null;
  /** Arm swing while walking (-1 back .. 1 forward), on the near arm. */
  swing: number;
  /** Light bias on the body (slow breathing shows as the light band moving, not the outline). */
  breath: number;
  tool: number;
  fx: Fx[];
  ms: number;
}

const REST: Rig = {
  lift: 0, sx: 1, sy: 1, headDx: 0, headDy: 0, face: 0, eyes: "open", eyeDx: 0, eyeDy: 0, mouth: "auto",
  blush: false, feet: [0, 0], feetDx: [0, 0], arms: [0, 0], ear: 0, tail: 0, wing: 0, pose: "stand", turn: 0, bob: 0,
  lean: 0, pivot: 31, shiftX: 0, legs: null, breath: 0, swing: 0, tool: -1, fx: [], ms: 200,
};

// ------------------------------------------------------------------ body plans

interface Plan {
  /** Head ellipse (32-grid). null: the body is the head (blob, slime, ghost, bird, owl). */
  head: { cy: number; rx: number; ry: number } | null;
  body: { cy: number; rx: number; ry: number };
  feet: "paws" | "stubs" | "bird" | "none" | "frog" | "block";
  arms: "nub" | "wing" | "none";
  eyeY: number;
  eyeX: number;
  mouthY: number;
  mouth: "cat" | "smile" | "beak" | "snout" | "wide" | "tiny" | "grill";
  ears: boolean;
  tail: boolean;
  back: boolean;
  headExtra: boolean;
  float?: number;
}

const PLANS: Record<PetSpec["body"], Plan> = {
  blob: { head: null, body: { cy: 22.4, rx: 10.2, ry: 8.6 }, feet: "stubs", arms: "nub", eyeY: 21, eyeX: 4.2, mouthY: 24, mouth: "smile", ears: true, tail: true, back: true, headExtra: true },
  slime: { head: null, body: { cy: 25.5, rx: 11.2, ry: 9.5 }, feet: "none", arms: "none", eyeY: 23.5, eyeX: 4.2, mouthY: 26.5, mouth: "tiny", ears: false, tail: false, back: false, headExtra: true },
  ghost: { head: null, body: { cy: 18.4, rx: 9, ry: 9 }, feet: "none", arms: "nub", eyeY: 17.8, eyeX: 3.8, mouthY: 21.2, mouth: "tiny", ears: false, tail: false, back: true, headExtra: true, float: 1.5 },
  cat: { head: { cy: 16.6, rx: 8.6, ry: 7 }, body: { cy: 26, rx: 6.2, ry: 5 }, feet: "paws", arms: "nub", eyeY: 17, eyeX: 4, mouthY: 20, mouth: "cat", ears: true, tail: true, back: true, headExtra: true },
  fox: { head: { cy: 16.8, rx: 8.8, ry: 6.8 }, body: { cy: 26, rx: 6, ry: 5 }, feet: "paws", arms: "nub", eyeY: 17, eyeX: 4.2, mouthY: 20.4, mouth: "snout", ears: true, tail: true, back: true, headExtra: true },
  pup: { head: { cy: 16.6, rx: 8.4, ry: 7.2 }, body: { cy: 26.1, rx: 6.3, ry: 5 }, feet: "paws", arms: "nub", eyeY: 16.4, eyeX: 4, mouthY: 20.5, mouth: "snout", ears: true, tail: true, back: true, headExtra: true },
  bunny: { head: { cy: 18, rx: 8, ry: 6.6 }, body: { cy: 26.4, rx: 6.6, ry: 4.8 }, feet: "paws", arms: "nub", eyeY: 18.4, eyeX: 3.8, mouthY: 21.2, mouth: "cat", ears: true, tail: true, back: true, headExtra: true },
  bird: { head: null, body: { cy: 21.6, rx: 9.4, ry: 8.8 }, feet: "bird", arms: "wing", eyeY: 19, eyeX: 3.9, mouthY: 21.5, mouth: "beak", ears: false, tail: true, back: true, headExtra: true },
  owl: { head: null, body: { cy: 20.6, rx: 10, ry: 9.8 }, feet: "bird", arms: "wing", eyeY: 17.6, eyeX: 4.3, mouthY: 20.4, mouth: "beak", ears: true, tail: false, back: true, headExtra: true },
  dragon: { head: { cy: 16.4, rx: 8.2, ry: 6.8 }, body: { cy: 26, rx: 6.4, ry: 5 }, feet: "paws", arms: "nub", eyeY: 16.4, eyeX: 4, mouthY: 20.2, mouth: "snout", ears: true, tail: true, back: true, headExtra: true },
  robot: { head: { cy: 15.6, rx: 9, ry: 6.8 }, body: { cy: 25.6, rx: 6.4, ry: 4.6 }, feet: "block", arms: "nub", eyeY: 15.6, eyeX: 3.6, mouthY: 19.5, mouth: "grill", ears: true, tail: false, back: true, headExtra: true },
  axolotl: { head: { cy: 17.6, rx: 9.2, ry: 6.4 }, body: { cy: 26.4, rx: 6, ry: 4.6 }, feet: "stubs", arms: "nub", eyeY: 17.4, eyeX: 5, mouthY: 20.4, mouth: "wide", ears: false, tail: true, back: true, headExtra: true },
  moth: { head: { cy: 15.8, rx: 7.4, ry: 6.6 }, body: { cy: 26.6, rx: 5.6, ry: 4.4 }, feet: "stubs", arms: "nub", eyeY: 16, eyeX: 3.4, mouthY: 19.4, mouth: "tiny", ears: false, tail: false, back: true, headExtra: true },
  frog: { head: { cy: 20, rx: 10, ry: 6.4 }, body: { cy: 26.8, rx: 7.4, ry: 4.4 }, feet: "frog", arms: "none", eyeY: 14.6, eyeX: 5.4, mouthY: 21.6, mouth: "wide", ears: false, tail: false, back: true, headExtra: true },
};

/** What each body may wear (parts it can't wear are ignored). */
export function bodyCanWear(body: PetSpec["body"]) {
  const p = PLANS[body];
  return { ears: p.ears, tail: p.tail, back: p.back, head: p.headExtra };
}

// ------------------------------------------------------------------ scene builder

const G = 31;

interface Decal { s: Shape; mat: number; parts: string[]; dl?: number }
interface Scene {
  plan: PetSpec["body"];
  prims: Prim[];
  decals: Decal[];
  /** Face, in 32-grid units, already posed. */
  face: { hx: number; ey: number; ex: number; my: number; dir: number };
  fx: Fx[];
  top: number;
  right: number;
}

/** 32-grid point → posed 32-grid point: head offset (or body offset), squash, lift, bob, lean, shift. */
function posePt(r: Rig, plan: Plan, x: number, y: number, head: boolean, ground: boolean, bodyDx: number): [number, number] {
  if (head) {
    x += r.headDx;
    y += r.headDy;
  } else x += bodyDx;
  if (!ground) y += r.bob;
  let X = 16 + (x - 16) * r.sx;
  const Y = G - (G - y) * r.sy - r.lift - (plan.float ?? 0);
  X += r.lean * (r.pivot - Y) + r.shiftX;
  return [X, Y];
}

class Builder {
  prims: Prim[] = [];
  decals: Decal[] = [];
  /** Feet and legs: planted, so the walk bob does not move them. */
  ground = false;
  /** Non-head parts move this far (3/4 view: the body sits behind the head). */
  bodyDx = 0;
  constructor(public k: number, public rig: Rig, public plan: Plan) {}

  /** 32-grid → frame px, with the pose's squash and lift; head-group parts also get the head offset. */
  tx(x: number, y: number, head: boolean): [number, number] {
    const [X, Y] = posePt(this.rig, this.plan, x, y, head, this.ground, this.bodyDx);
    return [X * this.k, Y * this.k];
  }
  sc(v: number) {
    return v * this.k * (this.rig.sx + this.rig.sy) * 0.5;
  }
  push(s: Shape, mat: number, part: string, o: Partial<Prim> & { head?: boolean; nrm?: number[] } = {}) {
    const { nrm, ...rest } = o;
    const prim: Prim = { s, mat, part, ...rest };
    if (nrm) {
      const [X, Y] = this.tx(nrm[0], nrm[1], !!o.head);
      prim.ns = { k: "e", cx: X, cy: Y, rx: nrm[2] * this.k * this.rig.sx, ry: nrm[3] * this.k * this.rig.sy, rot: 0 };
    }
    this.prims.push(prim);
  }
  e(cx: number, cy: number, rx: number, ry: number, mat: number, part: string, o: Partial<Prim> & { rot?: number; head?: boolean; nrm?: number[] } = {}) {
    const [X, Y] = this.tx(cx, cy, !!o.head);
    const s: Shape = { k: "e", cx: X, cy: Y, rx: rx * this.k * this.rig.sx, ry: ry * this.k * this.rig.sy, rot: o.rot ?? 0 };
    this.push(s, mat, part, o);
    return s;
  }
  sq(cx: number, cy: number, rx: number, ry: number, n: number, mat: number, part: string, o: Partial<Prim> & { head?: boolean; nrm?: number[] } = {}) {
    const [X, Y] = this.tx(cx, cy, !!o.head);
    this.push({ k: "s", cx: X, cy: Y, rx: rx * this.k * this.rig.sx, ry: ry * this.k * this.rig.sy, n }, mat, part, o);
  }
  c(x1: number, y1: number, x2: number, y2: number, r1: number, r2: number, mat: number, part: string, o: Partial<Prim> & { head?: boolean; nrm?: number[] } = {}) {
    const [a, b] = this.tx(x1, y1, !!o.head);
    const [c, d] = this.tx(x2, y2, !!o.head);
    this.push({ k: "c", x1: a, y1: b, x2: c, y2: d, r1: this.sc(r1), r2: this.sc(r2) }, mat, part, o);
  }
  t(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, mat: number, part: string, o: Partial<Prim> & { head?: boolean; nrm?: number[] } = {}) {
    const [A, B] = this.tx(ax, ay, !!o.head);
    const [C, D] = this.tx(bx, by, !!o.head);
    const [E, F] = this.tx(cx, cy, !!o.head);
    this.push({ k: "t", ax: A, ay: B, bx: C, by: D, cx: E, cy: F }, mat, part, o);
  }
  /** A tapered stroke along a quadratic curve; the last `tip` fraction may use another material. */
  curve(p0: [number, number], p1: [number, number], p2: [number, number], r0: number, r1: number, mat: number, part: string, tipMat = mat, tip = 0, o: Partial<Prim> & { head?: boolean; rmid?: number; nrm?: number[] } = {}) {
    const n = 7;
    const pt = (t: number): [number, number] => [
      (1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
      (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1],
    ];
    const rad = (t: number) => (o.rmid !== undefined ? (t < 0.5 ? r0 + (o.rmid - r0) * (t / 0.5) : o.rmid + (r1 - o.rmid) * ((t - 0.5) / 0.5)) : r0 + (r1 - r0) * t);
    for (let i = 0; i < n; i++) {
      const ta = i / n;
      const tb = (i + 1) / n;
      const a = pt(ta);
      const b = pt(tb);
      this.c(a[0], a[1], b[0], b[1], rad(ta), rad(tb), tb > 1 - tip + 1e-6 ? tipMat : mat, part, o);
    }
  }
  decal(s: Shape, mat: number, parts: string[], dl = 0) {
    this.decals.push({ s, mat, parts, dl });
  }
  /** Decal helpers in 32-grid units. */
  de(cx: number, cy: number, rx: number, ry: number, mat: number, parts: string[], head = false, dl = 0, rot = 0) {
    const [X, Y] = this.tx(cx, cy, head);
    this.decal({ k: "e", cx: X, cy: Y, rx: rx * this.k * this.rig.sx, ry: ry * this.k * this.rig.sy, rot }, mat, parts, dl);
  }
  dc(x1: number, y1: number, x2: number, y2: number, r: number, mat: number, parts: string[], head = false, dl = 0) {
    const [a, b] = this.tx(x1, y1, head);
    const [c, d] = this.tx(x2, y2, head);
    this.decal({ k: "c", x1: a, y1: b, x2: c, y2: d, r1: this.sc(r), r2: this.sc(r) }, mat, parts, dl);
  }
}

interface Traits {
  spots: [number, number, number][];
  flip: boolean;
}

function traitsFor(spec: PetSpec): Traits {
  const r = petRng(spec.seed * 31 + 7);
  const spots: [number, number, number][] = [];
  for (let i = 0; i < 6; i++) spots.push([r() * 2 - 1, r() * 2 - 1, 0.9 + r() * 0.8]);
  return { spots, flip: r() < 0.5 };
}

/** Bodies that walk on four legs when seen turned (3/4 view). */
function isQuad(spec: PetSpec): boolean {
  const plan = PLANS[spec.body] ?? PLANS.blob;
  return !!plan.head && (plan.feet === "paws" || spec.body === "axolotl");
}

function buildScene(spec: PetSpec, rig: Rig, k: number, tr: Traits): Scene {
  const plan = PLANS[spec.body] ?? PLANS.blob;
  const b = new Builder(k, rig, plan);
  const round = spec.shape?.round ?? 1;
  const tall = spec.shape?.tall ?? 1;
  const body = { cy: plan.body.cy, rx: plan.body.rx * round, ry: plan.body.ry * tall };
  // Keep the feet on the ground when the body is taller.
  body.cy = Math.min(plan.body.cy, G - 0.4 - body.ry * (plan.feet === "none" || !plan.head ? 1 : 0.9)) + (plan.head ? 0 : 0);
  if (!plan.head) body.cy = plan.body.cy + (plan.body.ry - body.ry) * (spec.body === "ghost" ? 0 : 1);
  const head = plan.head ? { cy: plan.head.cy + (plan.body.ry - body.ry) * 0.8, rx: plan.head.rx * (0.5 + round * 0.5), ry: plan.head.ry * (0.6 + tall * 0.4) } : null;
  // 3/4 view on four legs: the body turns long and low behind the head, and stands on legs.
  const side = rig.turn > 0 && isQuad(spec) && (rig.pose === "stand" || rig.pose === "climb" || rig.pose === "lie");
  if (side && rig.pose === "climb") {
    // upright, side-on, hugging the wall
    body.rx *= 0.92;
    body.cy -= 1.6;
    b.bodyDx = 1.6;
  } else if (side && rig.pose === "lie") {
    // curled up asleep: a long low loaf on the ground, the head resting on its front end
    body.rx *= 1.45;
    body.ry *= 0.95;
    body.cy = G - 0.3 - body.ry;
    b.bodyDx = -1.7;
  } else if (side) {
    const t = rig.turn;
    body.rx *= 1 + 0.36 * t;
    body.ry *= 1 - 0.14 * t;
    body.cy = G - 3.1 - body.ry;
    b.bodyDx = -1.3 * t;
    if (head) head.rx *= 1 - 0.06 * t;
  } else if (rig.turn > 0 && (spec.body === "bird" || spec.body === "owl")) {
    body.rx *= 1 - 0.14 * rig.turn;
    b.bodyDx = -1 * rig.turn;
  } else if (rig.turn > 0) b.bodyDx = -0.4 * rig.turn;
  // The "head" of a headless body is the body itself.
  const H = head ?? { cy: body.cy, rx: body.rx, ry: body.ry };
  const hx = 16;
  const hTop = H.cy - H.ry;
  const isHead = !!head;
  const dir = rig.face; // features shift
  const sit = rig.pose === "sit" || rig.pose === "lie";
  const lie = rig.pose === "lie";
  const wear = bodyCanWear(spec.body);
  const tailSide = rig.face > 0 ? -1 : 1;

  // ---- behind: tail, wings, cape, shell
  if (wear.tail && spec.tail !== "none" && !(lie && spec.body !== "axolotl")) tail(b, spec, body, tailSide, rig, sit, side);
  if (wear.back && spec.back !== "none") back(b, spec, body, H, isHead, rig);
  if (spec.body === "moth") mothWings(b, body, H, rig);
  if (spec.body === "axolotl") gills(b, H, rig, spec);

  // a bird always has tail feathers: a wedge behind, on the side away from where it looks
  if (spec.body === "bird" && spec.tail === "none" && !lie) {
    const sd = rig.turn > 0 ? -1 : 1;
    const x0 = 16 + sd * body.rx * 0.55;
    const y0 = body.cy + body.ry * 0.45;
    const sw = rig.tail * 0.5;
    b.t(x0, y0 - 1.6, x0, y0 + 1.6, 16 + sd * (body.rx + 3.4), y0 - 2.4 + sw, BODY, "tail", { lit: -0.15 });
    b.t(x0, y0 - 0.4, x0, y0 + 2, 16 + sd * (body.rx + 3), y0 + 0.6 + sw, BODY, "tail", { lit: -0.25 });
  }

  // ---- feet behind the body (frog legs, bird legs; the far legs in 3/4 view)
  b.ground = true;
  if (side && !lie) sideLegs(b, body, rig, spec, true);
  else if (!side) feetBehind(b, plan, body, rig, spec);
  b.ground = false;

  // ---- the body
  bodyShape(b, spec, plan, body, rig, sit, lie);

  // ---- markings that live on the body
  markings(b, spec, body, H, isHead, tr, dir);

  // ---- feet in front (the near legs in 3/4 view)
  b.ground = true;
  if (side && !lie) sideLegs(b, body, rig, spec, false);
  else if (side) {
    // tucked front paws peek out under the chin
    const mat = spec.marking === "socks" ? BELLY : BODY;
    b.e(16 + body.rx * 0.62, G - 1.1, 2, 1.1, mat, "foot", { edge: true, lit: 0.15 });
  } else if (!lie) feetFront(b, plan, body, rig, spec, sit);
  b.ground = false;
  if (lie && wear.tail && spec.tail !== "none" && spec.body !== "axolotl") tailWrap(b, spec, body, side);

  // ---- accessories under the head (scarf, bell collar)
  if (spec.accessory === "scarf") scarf(b, body, H, isHead, rig);
  if (spec.accessory === "bell" && !lie) bell(b, body, H, isHead, rig);

  // ---- ears behind the head
  if (wear.ears && spec.ears !== "none" && spec.ears !== "floppy") ears(b, spec, H, isHead, rig, false);

  // ---- head (a headphone band sits behind it)
  if (spec.accessory === "headphones") b.curve([16 - H.rx + 0.6, H.cy - 1], [16, H.cy - H.ry - 5.2], [16 + H.rx - 0.6, H.cy - 1], 0.8, 0.8, ACC, "phones", ACC, 0, { head: isHead, flat: 1 });
  if (head) headShape(b, spec, head, rig);
  if (spec.body === "frog") {
    b.e(16 - 5.4, H.cy - 5.2, 3.4, 3.1, BODY, "head", { head: true });
    b.e(16 + 5.4, H.cy - 5.2, 3.4, 3.1, BODY, "head", { head: true });
  }

  // ---- face plates and snouts
  facePlates(b, spec, plan, H, isHead, dir);

  // ---- front ears, head extras, accessories on the head
  if (wear.ears && spec.ears === "floppy") ears(b, spec, H, isHead, rig, true);
  if (wear.head && spec.head !== "none") headExtra(b, spec, H, isHead, rig);
  if (spec.body === "moth") mothAntennae(b, H, rig);
  if (spec.body === "robot" && spec.head === "none") robotAntenna(b, H);
  headAccessory(b, spec, H, isHead, rig);
  bigDetail(b, spec, H, isHead, rig);

  // ---- arms in front (in 3/4 view the front legs are the arms)
  if (!side && !lie) arms(b, spec, plan, body, H, rig);

  // ---- tool (work)
  if (rig.tool >= 0) laptop(b, body, rig);

  const face = { hx: hx + dir, ey: plan.head ? plan.eyeY + (head!.cy - plan.head.cy) : plan.eyeY + (body.cy - plan.body.cy), ex: plan.eyeX * (0.6 + round * 0.4), my: plan.head ? plan.mouthY + (head!.cy - plan.head.cy) : plan.mouthY + (body.cy - plan.body.cy), dir };
  return { plan: PLANS[spec.body] ? spec.body : "blob", prims: b.prims, decals: b.decals, face, fx: rig.fx, top: hTop, right: hx + H.rx };
}

/** Side-view legs (3/4 walk, run, climb): two near legs in front of the body, two far ones behind it, darker. */
function sideLegs(b: Builder, body: Box, rig: Rig, spec: PetSpec, far: boolean) {
  const legs = rig.legs ?? [[0, 0], [0, 0], [0, 0], [0, 0]];
  const mat = spec.marking === "socks" ? BELLY : BODY;
  const stubby = spec.body === "axolotl";
  const climb = rig.pose === "climb";
  for (const idx of far ? [2, 3] : [0, 1]) {
    const front = idx % 2 === 1;
    const [dx, lift] = legs[idx];
    // climbing: the front legs come from the shoulders, high on the upright body
    const hipY = climb ? body.cy + (front ? -body.ry * 0.5 : body.ry * 0.4) : body.cy + body.ry * 0.15;
    const hx = climb ? 16 + body.rx * (front ? 0.3 : 0.1) + (far ? 0.8 : 0) : 16 + (front ? 1 : -1) * body.rx * 0.56 + (far ? 1.1 : 0) + (front ? 0.4 : 0);
    const fx = hx + dx;
    const fy = G - 1.3 - lift;
    const o = { edge: !far, lit: far ? -0.4 : 0.05 };
    b.c(hx, hipY, fx, fy, stubby ? 1.6 : 1.4, stubby ? 1.3 : 1.15, mat, "leg", o);
    b.e(fx + 0.5, G - 1.1 - lift, stubby ? 1.6 : 1.75, 1.05, mat, "foot", { ...o, lit: far ? -0.35 : 0.15 });
  }
}

/** Sleeping: the tail curls round the front of the loaf. */
function tailWrap(b: Builder, spec: PetSpec, body: Box, side: boolean) {
  const y = G - 1.6;
  const tipMat = spec.tail === "fluffy" ? BELLY : spec.tail === "thin" ? ACCENT : BODY;
  const r = spec.tail === "fluffy" ? 1.9 : spec.tail === "curl" ? 1.4 : spec.tail === "thin" ? 1 : 1.2;
  if (side) {
    // from the rump, round the bottom of the loaf toward the nose
    b.curve([16 - body.rx * 0.85, body.cy - 0.4], [16 - body.rx * 1.25, y + 1], [16 + body.rx * 0.1, y + 0.2], r, r * 0.9, BODY, "tail", tipMat, 0.3, { edge: true, rmid: r * 1.15 });
    return;
  }
  b.curve([16 + body.rx * 0.95, body.cy + 0.6], [16 + body.rx * 0.9, y + 0.6], [16 - body.rx * 0.2, y], r, r * 0.85, BODY, "tail", tipMat, 0.3, { edge: true, rmid: r * 1.15 });
}

type Box = { cy: number; rx: number; ry: number };

function bodyShape(b: Builder, spec: PetSpec, plan: Plan, body: Box, rig: Rig, sit: boolean, lie: boolean) {
  const cy = body.cy + (sit ? 0.8 : 0) + (lie ? 1.2 : 0);
  const rx = body.rx * (lie ? 1.12 : sit ? 1.05 : 1);
  const ry = body.ry * (lie ? 0.82 : sit ? 0.92 : 1);
  switch (spec.body) {
    case "slime": {
      b.e(16, cy, rx, ry, BODY, "body", { clip: G, lit: rig.breath });
      b.e(16, G - 1.4, rx + 1.2, 1.8, BODY, "body", { lit: -0.1 });
      return;
    }
    case "ghost": {
      const nrm = [16, cy + 3, rx + 0.5, ry + 4.5];
      b.e(16, cy, rx, ry, BODY, "body", { nrm, lit: rig.breath });
      b.sq(16, cy + 4.6, rx - 0.05, 4.8, 8, BODY, "body", { nrm, lit: rig.breath });
      // scalloped hem
      const sway = rig.tail;
      for (let i = -1; i <= 1; i++) b.e(16 + i * 6 + sway * 0.6, cy + 10, 3.1, 2.3, BODY, "body", { nrm });
      for (let i = -1; i <= 0; i++) b.e(16 + i * 6 + 3 + sway * 0.6, cy + 11.8, 1.6, 1.9, BODY, "body", { erase: true });
      return;
    }
    case "bird":
    case "owl": {
      const nrm = [16, cy - ry * 0.15, rx, ry * 1.1];
      b.e(16, cy, rx, ry, BODY, "body", { nrm, lit: rig.breath });
      b.e(16, cy - ry * 0.45, rx * 0.86, ry * 0.68, BODY, "body", { nrm, lit: rig.breath });
      return;
    }
    case "robot": {
      b.sq(16, cy, rx, ry, 4, BODY, "body", { lit: rig.breath });
      return;
    }
    default:
      if (lie && plan.head && rig.turn > 0) b.e(16, body.cy, body.rx, body.ry, BODY, "body", { lit: rig.breath });
      else if (lie && plan.head) {
        // a loaf: long, low and settled on the ground
        const lr = body.ry * 0.86;
        b.e(16, G - 0.2 - lr, body.rx * 1.32, lr, BODY, "body", { lit: rig.breath });
      } else b.e(16, cy, rx, ry, BODY, "body", { lit: rig.breath });
  }
}

function headShape(b: Builder, spec: PetSpec, h: Box, rig: Rig) {
  const o = { head: true, edge: true };
  switch (spec.body) {
    case "robot":
      b.sq(16, h.cy, h.rx, h.ry, 4.5, BODY, "head", o);
      return;
    case "fox":
      // wider cheeks, a slightly pointed chin
      {
        const nrm = [16, h.cy, h.rx, h.ry * 1.05];
        b.e(16, h.cy, h.rx, h.ry, BODY, "head", { ...o, nrm });
        b.e(16 - h.rx * 0.55, h.cy + h.ry * 0.38, h.rx * 0.5, h.ry * 0.45, BODY, "head", { ...o, nrm });
        b.e(16 + h.rx * 0.55, h.cy + h.ry * 0.38, h.rx * 0.5, h.ry * 0.45, BODY, "head", { ...o, nrm });
      }
      return;
    case "cat":
      {
        const nrm = [16, h.cy, h.rx * 1.02, h.ry * 1.05];
        b.e(16, h.cy, h.rx, h.ry, BODY, "head", { ...o, nrm });
        b.e(16, h.cy + h.ry * 0.3, h.rx * 1.04, h.ry * 0.62, BODY, "head", { ...o, nrm });
      }
      return;
    case "frog":
      b.e(16, h.cy, h.rx, h.ry, BODY, "head", o);
      return;
    default:
      b.e(16, h.cy, h.rx, h.ry, BODY, "head", o);
  }
}

function facePlates(b: Builder, spec: PetSpec, plan: Plan, H: Box, isHead: boolean, dir: number) {
  const hp = isHead ? ["head"] : ["body"];
  const f = dir;
  switch (spec.body) {
    case "fox":
      // white cheeks and muzzle
      b.de(16 - 4.6 + f, H.cy + 3.2, 3.8, 2.6, BELLY, hp, true, 0, -0.35);
      b.de(16 + 4.6 + f, H.cy + 3.2, 3.8, 2.6, BELLY, hp, true, 0, 0.35);
      b.de(16 + f, H.cy + 4, 3, 2.4, BELLY, hp, true);
      break;
    case "pup":
      b.e(16 + f * 1.3, H.cy + 3.6, 3.4, 2.4, BELLY, "snout", { head: true, edge: true });
      break;
    case "dragon":
      b.e(16 + f * 1.3, H.cy + 3.6, 3.6, 2.4, BELLY, "snout", { head: true, edge: true });
      break;
    case "owl":
      b.de(16 - plan.eyeX + f * 0.5, plan.eyeY + 0.3, 3.6, 3.4, BELLY, hp, false, 0);
      b.de(16 + plan.eyeX + f * 0.5, plan.eyeY + 0.3, 3.6, 3.4, BELLY, hp, false, 0);
      break;
    case "bird": {
      const y = plan.mouthY;
      const bx = 16 + f * 0.8;
      // turned: the beak points the way it walks and breaks the outline
      if (f >= 1.5) b.t(bx + 0.4, y - 1, bx + 0.4, y + 1.4, bx + 3.8, y + 0.3, ACCENT, "beak", { head: true, lit: 0.2 });
      else b.t(bx - 1.4, y - 0.6, bx + 1.4, y - 0.6, bx, y + 2, ACCENT, "beak", { head: true, lit: 0.2 });
      break;
    }
    case "robot":
      // the face screen
      b.sq(16 + f * 0.5, H.cy + 0.4, H.rx - 3.2, H.ry - 3, 4, ACCENT, "screen", { head: true, flat: 2, edge: true });
      break;
    case "frog":
      b.de(16, H.cy + 4.6, 7, 3.2, BELLY, ["head"], true);
      break;
    case "axolotl":
      break;
  }
  if (spec.body === "owl") {
    const y = plan.mouthY;
    b.t(15 + f * 0.5, y - 0.6, 17 + f * 0.5, y - 0.6, 16 + f * 0.5, y + 1.8, ACCENT, "beak", { lit: 0.2 });
  }
}

function markings(b: Builder, spec: PetSpec, body: Box, H: Box, isHead: boolean, tr: Traits, f: number) {
  const hp = isHead ? "head" : "body";
  const all = isHead ? ["body", "head"] : ["body"];
  // A soft belly patch on most bodies even without a marking; "belly" makes it bigger.
  const bellyBodies = ["cat", "fox", "pup", "bunny", "dragon", "bird", "owl", "axolotl", "moth", "frog", "blob"];
  if (spec.marking === "belly" || bellyBodies.includes(spec.body)) {
    const big = spec.marking === "belly";
    if (isHead) b.de(16, body.cy + 1, body.rx * (big ? 0.68 : 0.52), body.ry * (big ? 0.82 : 0.7), BELLY, ["body"]);
    else if (spec.body === "bird" || spec.body === "owl") b.de(16, body.cy + body.ry * 0.38, body.rx * 0.62, body.ry * 0.55, BELLY, ["body"]);
    else if (big) b.de(16, body.cy + body.ry * 0.35, body.rx * 0.6, body.ry * 0.5, BELLY, ["body"]);
  }
  if (spec.body === "dragon") for (let i = 0; i < 3; i++) b.dc(13.4, body.cy - 1 + i * 2, 18.6, body.cy - 1 + i * 2, 0.35, BELLY, ["body"], false, -1);
  switch (spec.marking) {
    case "spots":
      for (let i = 0; i < 4; i++) {
        const [u, v, r] = tr.spots[i];
        const onHead = i < 2 && isHead;
        const bx = onHead ? 16 + u * H.rx * 0.55 : 16 + u * body.rx * 0.6;
        const by = onHead ? H.cy - H.ry * 0.45 + v * 1.2 : body.cy + v * body.ry * 0.45;
        if (onHead && Math.abs(bx - 16) < 2.5) continue;
        b.de(bx, by, r * 1.1, r * 0.95, ACCENT, onHead ? [hp] : ["body"], onHead);
      }
      break;
    case "stripes":
      // forehead tabby stripes and body bands
      b.dc(16, H.cy - H.ry + 0.6, 16, H.cy - H.ry + 3, 0.6, ACCENT, [hp], isHead);
      b.dc(13.4, H.cy - H.ry + 1.2, 14, H.cy - H.ry + 3, 0.55, ACCENT, [hp], isHead);
      b.dc(18.6, H.cy - H.ry + 1.2, 18, H.cy - H.ry + 3, 0.55, ACCENT, [hp], isHead);
      for (const s of [-1, 1]) {
        b.dc(16 + s * (H.rx - 0.2), H.cy + 0.5, 16 + s * (H.rx - 2.4), H.cy + 1, 0.5, ACCENT, [hp], isHead);
        b.dc(16 + s * body.rx, body.cy - 1.2, 16 + s * (body.rx - 2.6), body.cy - 0.6, 0.55, ACCENT, ["body"]);
        b.dc(16 + s * body.rx, body.cy + 1.4, 16 + s * (body.rx - 2.2), body.cy + 1.8, 0.55, ACCENT, ["body"]);
      }
      break;
    case "mask":
      b.de(16 + f, H.cy - (isHead ? 0 : H.ry * 0.12), H.rx * 0.82, 2.3, ACCENT, [hp], isHead);
      break;
    case "socks":
      // handled by feet colour
      break;
    case "belly":
    case "freckles":
    case "none":
      break;
  }
  void all;
}

function feetBehind(b: Builder, plan: Plan, body: Box, rig: Rig, spec: PetSpec) {
  if (plan.feet === "frog") {
    for (const s of [-1, 1]) b.e(16 + s * (body.rx + 0.4), G - 2.4 - (s < 0 ? rig.feet[0] : rig.feet[1]) * 0.6, 3.4, 2.3, BODY, "leg", { edge: true });
  }
  if (plan.feet === "bird") {
    for (const [i, s] of [[0, -1], [1, 1]] as const) {
      const x = 16 + s * 3 + rig.feetDx[i];
      const lift = rig.feet[i];
      const top = body.cy + body.ry - 1.5;
      b.c(x, top, x, G - 1 - lift, 0.62, 0.62, ACCENT, "leg", { flat: 1 });
      b.c(x - 1.6, G - 0.9 - lift, x + 1.6, G - 0.9 - lift, 0.6, 0.6, ACCENT, "leg", { flat: 2 });
    }
  }
}

function feetFront(b: Builder, plan: Plan, body: Box, rig: Rig, spec: PetSpec, sit: boolean) {
  const mat = spec.marking === "socks" ? BELLY : BODY;
  const k = spec.size === 48 ? 1 : 1;
  void k;
  if (plan.feet === "paws" || plan.feet === "stubs") {
    const spread = plan.feet === "stubs" ? body.rx * 0.48 : body.rx * 0.46;
    const rx = plan.feet === "stubs" ? 2.3 : 2.1;
    for (const [i, s] of [[0, -1], [1, 1]] as const) {
      const lift = rig.feet[i];
      const x = 16 + s * (spread + (sit ? 0.8 : 0)) + rig.feetDx[i];
      const y = G - 1.5 - lift + (sit ? 0.1 : 0);
      // dangling: long loose legs, splayed a little, toes pointing down
      if (rig.pose === "dangle") b.c(x - s * 0.3, body.cy + 1, x + s * 1, G - 0.6 - lift, 1.5, 1.35, mat, "foot", { edge: true });
      else b.e(x, y, rx * (sit ? 1.15 : 1), 1.5, mat, "foot", { edge: true, lit: 0.1 });
    }
  }
  if (plan.feet === "frog") {
    for (const s of [-1, 1]) b.e(16 + s * 2.8, G - 1.3, 1.9, 1.3, BODY, "foot", { edge: true, lit: 0.1 });
  }
  if (plan.feet === "block") {
    for (const [i, s] of [[0, -1], [1, 1]] as const) {
      const x = 16 + s * 3 + rig.feetDx[i];
      b.sq(x, G - 1.6 - rig.feet[i], 2.3, 1.6, 3, ACCENT, "foot", { edge: true });
    }
  }
}

function ears(b: Builder, spec: PetSpec, H: Box, isHead: boolean, rig: Rig, front: boolean) {
  const o = { head: isHead, edge: front };
  const tilt = rig.ear;
  const top = H.cy - H.ry;
  const turn = rig.turn * 0.9;
  for (const s of [-1, 1]) {
    const x = (dx: number) => 16 + s * dx + turn;
    switch (spec.ears) {
      case "pointy": {
        const big = spec.body === "fox" ? 1.25 : 1;
        const tipX = H.rx * 0.62 + 1.4 * big + tilt * -0.6;
        const tipY = top - 4.2 * big + Math.abs(tilt) * 0.8 - tilt * 0.6;
        b.t(x(H.rx * 0.18), top + 1.6, x(H.rx * 0.9), top + 3.2, x(tipX), tipY, BODY, "ear", o);
        b.t(x(H.rx * 0.38), top + 2.2, x(H.rx * 0.78), top + 3, x(tipX - 0.6), tipY + 2.2, ACCENT, "ear", { ...o, lit: 0.1 });
        innerPink(b, spec);
        if (spec.body === "fox") b.de(x(tipX), tipY + 0.4, 2, 2.2, ACCENT, ["ear"], isHead, -1);
        break;
      }
      case "round": {
        const ex = H.rx * 0.66;
        const ey = top + 1.4 - tilt * 0.5;
        b.e(x(ex), ey, 3, 2.9, BODY, "ear", o);
        b.e(x(ex - 0.2), ey + 0.4, 1.6, 1.5, ACCENT, "ear", { ...o, flat: 2 });
        innerPink(b, spec);
        break;
      }
      case "tuft": {
        const tipX = H.rx * 0.78 + 0.6;
        b.t(x(H.rx * 0.3), top + 1.6, x(H.rx * 0.8), top + 2.8, x(tipX), top - 3 + Math.abs(tilt) * 0.6, BODY, "ear", o);
        b.t(x(H.rx * 0.52), top + 1.8, x(H.rx * 0.78), top + 2.4, x(tipX - 0.4), top - 1.4, ACCENT, "ear", { ...o, flat: 2 });
        break;
      }
      case "long": {
        const sway = tilt * 1.6;
        const bx = H.rx * 0.36;
        const tx = H.rx * 0.5 + (tilt < 0 ? 2.5 : 0) + sway * 0.3;
        const ty = top - 9 + Math.max(0, -tilt) * 3;
        b.c(x(bx), top + 2, x(tx), ty, 2.1, 1.9, BODY, "ear", o);
        b.c(x(bx), top + 1.4, x(tx - 0.1 * s), ty + 2, 0.95, 0.9, ACCENT, "ear", { ...o, flat: 2 });
        innerPink(b, spec);
        break;
      }
      case "floppy": {
        // a folded ear: it rises off the crown, breaks over at the fold and hangs beside the cheek,
        // so the head keeps two bumps on top instead of reading as a mushroom cap
        const fx = H.rx * 0.66;
        const fy = top - 0.2 + Math.max(0, -tilt) * 0.5 - Math.max(0, tilt) * 0.5;
        const hang = (s > 0 && rig.turn > 0 ? H.rx * 0.8 : H.rx + 0.1) + tilt * -0.4;
        b.curve([x(H.rx * 0.4), top + 1.6], [x(fx - 0.2), fy - 0.8], [x(fx + 0.9), fy + 0.4], 1.05, 1.2, ACCENT, "ear", ACCENT, 0, { head: isHead, edge: true, lit: 0.1 });
        b.curve([x(fx + 0.9), fy + 0.4], [x(hang + 1), top + 3], [x(hang + 0.4), H.cy + 5 - tilt * 0.8], 1.1, 1.6, ACCENT, "ear", ACCENT, 0, { head: isHead, edge: true, rmid: 1.35, lit: -0.05 });
        break;
      }
    }
  }
}

/** 48 px: the inner ear just drawn takes a soft pink (fox ears keep their dark tips). */
function innerPink(b: Builder, spec: PetSpec) {
  if (b.k <= 1 || spec.body === "fox" || spec.body === "robot" || spec.body === "dragon") return;
  const last = b.prims[b.prims.length - 1];
  b.decal(last.s, PINK, ["ear"]);
}

/** 48 px detail: fur tufts on the outline, a highlight band across the crown. */
function bigDetail(b: Builder, spec: PetSpec, H: Box, isHead: boolean, rig: Rig) {
  if (b.k <= 1) return;
  const furry = ["cat", "fox", "pup", "bunny"].includes(spec.body);
  const hp = isHead ? "head" : "body";
  const nrm = [16, H.cy, H.rx, H.ry];
  if (furry && isHead && rig.pose !== "lie") {
    const f = rig.turn * 0.9;
    // cheek tufts: two small points breaking the outline below each cheek
    for (const s of [-1, 1]) {
      if (s > 0 && rig.turn > 0) continue;
      const cx = 16 + s * (H.rx - 0.5) + f;
      const cy = H.cy + H.ry * 0.25;
      b.t(cx, cy - 0.6, cx, cy + 1.4, cx + s * 1.5, cy + 1.4, BODY, "head", { head: true, nrm });
      b.t(cx - s * 0.6, cy + 1.2, cx - s * 0.6, cy + 2.8, cx + s * 1.1, cy + 3, BODY, "head", { head: true, nrm });
    }
    // a crown tuft between the ears
    const top = H.cy - H.ry;
    b.t(16 - 1.4 + f, top + 1, 16 + 0.2 + f, top + 1, 16 - 0.8 + f, top - 0.9, BODY, "head", { head: true, nrm });
    b.t(16 - 0.2 + f, top + 1, 16 + 1.4 + f, top + 1, 16 + 0.9 + f, top - 0.5, BODY, "head", { head: true, nrm });
  }
  // a highlight band: one lighter step along the lit upper-left of the head
  if (spec.body !== "robot") {
    const top = H.cy - H.ry;
    b.dc(16 - H.rx * 0.62, H.cy - H.ry * 0.3, 16 - H.rx * 0.18, top + H.ry * 0.28, 0.55, BODY, [hp], isHead, 1);
  }
}

function headExtra(b: Builder, spec: PetSpec, H: Box, isHead: boolean, rig: Rig) {
  const o = { head: isHead };
  const top = H.cy - H.ry;
  switch (spec.head) {
    case "horns":
      for (const s of [-1, 1]) b.curve([16 + s * 3, top + 1.4], [16 + s * 3.6, top - 1.4], [16 + s * 5.2, top - 2.6], 1.35, 0.55, ACCENT, "horn", ACCENT, 0, { ...o, lit: 0.25 });
      break;
    case "antennae":
      for (const s of [-1, 1]) {
        b.curve([16 + s * 2.2, top + 0.8], [16 + s * 2.6, top - 2.6], [16 + s * 4.4, top - 4.2], 0.5, 0.5, BODY, "antenna", BODY, 0, { ...o, flat: 1 });
        b.e(16 + s * 4.6, top - 4.4, 1.3, 1.3, ACCENT, "antenna", o);
      }
      break;
    case "sprout":
      b.c(16, top + 0.6, 16, top - 2.2, 0.55, 0.55, ACC, "sprout", { ...o, flat: 1 });
      b.e(14.2, top - 3, 2.1, 1.1, ACC, "sprout", { ...o, rot: 0.5 });
      b.e(17.8, top - 3.3, 2.1, 1.1, ACC, "sprout", { ...o, rot: -0.5 });
      break;
    case "crest":
      b.c(16, top + 1, 15.4 - rig.ear * 0.4, top - 3.2, 1.2, 0.6, ACCENT, "crest", o);
      b.c(16.6, top + 1, 18.4, top - 2.2, 1, 0.5, ACCENT, "crest", o);
      b.c(15.4, top + 1.2, 13.6, top - 1.6, 0.9, 0.45, ACCENT, "crest", o);
      break;
    case "halo": {
      const y = top - 3.4 + (rig.tail > 0 ? -0.3 : 0.3);
      b.e(16, y, 5.2, 1.4, ACCENT, "halo", { ...o, flat: 3 });
      b.e(16, y, 3.6, 0.7, ACCENT, "halo", { ...o, erase: true });
      break;
    }
  }
}

function robotAntenna(b: Builder, H: Box) {
  const top = H.cy - H.ry;
  b.c(16, top + 0.5, 16, top - 2.6, 0.55, 0.55, BODY, "antenna", { head: true, flat: 1 });
  b.e(16, top - 3.4, 1.4, 1.4, ACCENT, "antenna", { head: true, lit: 0.4 });
}

function mothAntennae(b: Builder, H: Box, rig: Rig) {
  const top = H.cy - H.ry;
  for (const s of [-1, 1]) {
    b.curve([16 + s * 2, top + 1], [16 + s * 2.8, top - 2], [16 + s * 5.4, top - 3.4 - rig.ear * 0.6], 0.5, 0.5, ACCENT, "antenna", ACCENT, 0, { head: true, flat: 1 });
    b.e(16 + s * 5.2, top - 2.4 - rig.ear * 0.6, 1.9, 1.2, ACCENT, "antenna", { head: true, rot: s * 0.5, flat: 2 });
  }
}

function mothWings(b: Builder, body: Box, H: Box, rig: Rig) {
  const flap = rig.wing;
  for (const s of [-1, 1]) {
    const up = H.cy + 3 - flap * 1.5;
    b.e(16 + s * (8.6 + flap * 0.6), up, 6.4, 5.2 - flap * 0.6, ACCENT, "wing", { rot: s * (0.5 + flap * 0.25) });
    b.e(16 + s * 7.6, body.cy - 0.4, 4.4, 3.6, ACCENT, "wing", { rot: s * -0.5, lit: -0.1 });
    b.de(16 + s * (10.4 + flap * 0.6), up - 0.6, 2.2, 1.9, BELLY, ["wing"], false, 0);
    b.de(16 + s * (10.4 + flap * 0.6), up - 0.4, 1.1, 1, ACCENT, ["wing"], false, 0);
  }
  // fluffy collar
  for (let i = -2; i <= 2; i++) b.e(16 + i * 2.4, H.cy + H.ry - 0.6 + Math.abs(i) * -0.3, 2.2, 1.9, BELLY, "collar", { lit: 0.15 });
}

function gills(b: Builder, H: Box, rig: Rig, spec: PetSpec) {
  const sway = rig.ear * 0.6 + rig.tail * 0.3;
  for (const s of [-1, 1]) {
    const x0 = 16 + s * (H.rx - 1.6);
    b.c(x0, H.cy - 2.6, x0 + s * 3.4, H.cy - 6.4 + sway, 1.3, 0.9, ACCENT, "gill", { head: true });
    b.c(x0 + s * 0.6, H.cy - 0.6, x0 + s * 4.8, H.cy - 1.4 + sway * 0.5, 1.3, 0.9, ACCENT, "gill", { head: true });
    b.c(x0, H.cy + 1.4, x0 + s * 3.8, H.cy + 3.8 - sway * 0.4, 1.2, 0.85, ACCENT, "gill", { head: true });
  }
  void spec;
}

function tail(b: Builder, spec: PetSpec, body: Box, side: number, rig: Rig, sit: boolean, turned = false) {
  const sw = rig.tail;
  const x0 = 16 + side * (body.rx * (turned ? 0.8 : 0.55));
  const y0 = body.cy + body.ry * (turned ? -0.1 : 0.35);
  const X = (dx: number) => 16 + side * dx;
  const ox = turned ? body.rx * 0.78 : body.rx;
  if (spec.body === "axolotl") {
    // a soft paddle tail with a fin along its top
    b.curve([x0, y0], [X(ox + 4), y0 + 1.6], [X(ox + 5 + sw), y0 - 3.4], 2, 0.8, BODY, "tail", BODY, 0, { rmid: 2 });
    b.curve([X(ox + 0.6), y0 - 1.6], [X(ox + 3.6), y0 - 1], [X(ox + 5.4 + sw), y0 - 5], 1.1, 0.5, ACCENT, "tail", ACCENT, 0, { lit: 0.1 });
    return;
  }
  switch (spec.tail) {
    case "thin":
      if (sit) b.curve([x0, y0], [X(ox + 3), G - 0.8], [X(ox - 3 + sw), G - 1.4], 1.1, 0.95, BODY, "tail", ACCENT, 0.18);
      else {
        // up past the shoulder with a hooked tip, so it shows beside the head
        b.curve([x0, y0], [X(ox + 4.2), y0 + 0.6], [X(ox + 4 + sw * 1.4), y0 - 7.4], 1.15, 1, BODY, "tail");
        b.curve([X(ox + 4 + sw * 1.4), y0 - 7.4], [X(ox + 3.8 + sw * 1.4), y0 - 9.6], [X(ox + 2.4 + sw * 1.4), y0 - 9.4], 1, 0.9, BODY, "tail", ACCENT, 0.6);
      }
      break;
    case "curl":
      b.curve([x0, y0], [X(ox + 5), y0 + 0.4], [X(ox + 4.2 + sw), y0 - 5.4], 1.2, 1.1, BODY, "tail");
      b.curve([X(ox + 4.2 + sw), y0 - 5.4], [X(ox + 3.6 + sw), y0 - 8.6], [X(ox + 1.6 + sw), y0 - 7.2], 1.1, 0.9, BODY, "tail", ACCENT, 0.4);
      break;
    case "fluffy":
      if (sit) b.curve([x0, y0], [X(ox + 4.6), G - 0.6], [X(ox - 4 + sw), G - 2], 1.6, 1.5, BODY, "tail", BELLY, 0.3, { rmid: 3.2 });
      else b.curve([x0, y0 + 0.5], [X(ox + 5.2), y0 + 1.6], [X(ox + 4.4 + sw * 1.4), y0 - 6.4], 1.6, 1.4, BODY, "tail", BELLY, 0.3, { rmid: 3.3 });
      break;
    case "flame": {
      const f = rig.tail;
      b.curve([x0, y0], [X(ox + 3.4), y0], [X(ox + 3.4), y0 - 3.8], 1.2, 1.2, BODY, "tail");
      b.e(X(ox + 3.5 + f * 0.3), y0 - 5.4, 2.3, 2.6, ACCENT, "tail", { lit: 0.25 });
      b.t(X(ox + 1.6), y0 - 5.6, X(ox + 5.4), y0 - 5.6, X(ox + 3.4 + f), y0 - 10.2, ACCENT, "tail", { lit: 0.4 });
      break;
    }
    case "leaf":
      b.curve([x0, y0], [X(ox + 3), y0 + 0.4], [X(ox + 3.4 + sw * 0.6), y0 - 4], 0.9, 0.8, BODY, "tail");
      b.e(X(ox + 4.4 + sw * 0.6), y0 - 6.4, 1.9, 3.2, ACCENT, "tail", { rot: side * 0.5 });
      break;
    case "spade":
      b.curve([x0, y0], [X(ox + 4), y0 + 1], [X(ox + 3.8 + sw), y0 - 4.6], 1.2, 0.85, BODY, "tail");
      b.t(X(ox + 1.6 + sw), y0 - 5.2, X(ox + 6 + sw), y0 - 5.2, X(ox + 3.8 + sw), y0 - 9, ACCENT, "tail", { lit: 0.2 });
      b.e(X(ox + 3.8 + sw), y0 - 5.2, 1.6, 1.4, ACCENT, "tail");
      break;
  }
  void rig;
}

function back(b: Builder, spec: PetSpec, body: Box, H: Box, isHead: boolean, rig: Rig) {
  const flap = rig.wing;
  switch (spec.back) {
    case "wings": {
      if (spec.body === "moth") return;
      const bat = spec.body === "dragon" || spec.body === "robot";
      for (const s of [-1, 1]) {
        // turned: both wings rise off the back, the far one shorter and in shade
        const turned = rig.turn > 0 && !!H && isHead;
        const bx = turned ? 16 - body.rx * 0.25 + (s > 0 ? 1 : 0) : 16 + s * (body.rx - 1);
        const by = body.cy - body.ry * 0.6;
        if (bat && turned) {
          const far = s > 0;
          const tx = bx + (far ? 2.4 : -5.6) + flap * 0.4;
          const ty = by - (far ? 7.4 : 8) - flap * 2;
          b.t(bx, by + 1, tx, ty, bx + (far ? 3.4 : -5.8), by + 2.4, ACCENT, "wing", { lit: far ? -0.35 : 0.05 });
          continue;
        }
        if (bat) {
          const tx = bx + s * (7 - flap * 0.6);
          const ty = by - 8 - flap * 2;
          b.t(bx, by + 1, tx, ty, bx + s * 6.2, by + 2.6, ACCENT, "wing", { lit: 0.05 });
          b.t(bx, by + 1, bx + s * 6.2, by + 2.6, bx + s * 3, by + 3.4, ACCENT, "wing", { lit: -0.2 });
        } else {
          b.e(bx + s * 3.8, by - 1.6 - flap * 1.4, 4.6, 2.6, ACCENT, "wing", { rot: s * (-0.6 - flap * 0.5) });
          b.e(bx + s * 2.8, by + 0.4 - flap, 3.4, 1.9, ACCENT, "wing", { rot: s * (-0.3 - flap * 0.4), lit: -0.1 });
        }
      }
      break;
    }
    case "fins":
      for (const s of [-1, 1]) b.t(16 + s * (body.rx - 1), body.cy - 2, 16 + s * (body.rx + 3.4), body.cy - 3.6 + rig.tail * 0.6, 16 + s * (body.rx - 0.6), body.cy + 2, ACCENT, "fin", { lit: 0.1 });
      break;
    case "shell":
      b.e(16, body.cy - 0.6, body.rx + 2.2, body.ry + 1.4, ACCENT, "shell");
      b.de(16 - body.rx - 0.8, body.cy - 1, 1.2, 1.2, ACCENT, ["shell"], false, -1);
      b.de(16 + body.rx + 0.8, body.cy - 1, 1.2, 1.2, ACCENT, ["shell"], false, -1);
      break;
    case "cape": {
      const top = isHead ? H.cy + H.ry - 1.4 : body.cy - 1;
      const sw = rig.tail;
      b.t(16 - 4, top, 16 + 4, top, 16 - body.rx - 2.6 - sw, G - 1, ACC, "cape", { lit: -0.1 });
      b.t(16 - 4, top, 16 + 4, top, 16 + body.rx + 2.6 - sw, G - 1, ACC, "cape", { lit: -0.1 });
      b.t(16 - body.rx - 2.6 - sw, G - 1, 16 + body.rx + 2.6 - sw, G - 1, 16, top, ACC, "cape", { lit: -0.15 });
      break;
    }
  }
}

function scarf(b: Builder, body: Box, H: Box, isHead: boolean, rig: Rig) {
  const y = isHead ? H.cy + H.ry - 0.6 : body.cy + 1;
  const sw = rig.tail;
  if (rig.turn > 0 && isHead) {
    // turned: the scarf wraps the neck and its end streams back
    const w = H.rx * 0.72;
    const o = { edge: true, head: true };
    b.c(16 - 1 - w * 0.4, y + 2.4, 16 - 4.4, y + 3.6 - Math.abs(rig.lean) * 8 - sw * 0.5, 1.1, 1.2, ACC, "scarf", { edge: true, lit: -0.15 });
    b.c(16 - w, y, 16 + w, y, 1.6, 1.6, ACC, "scarf", { ...o, lit: 0.1 });
    if (b.k > 1) for (const dx of [-3, 0, 3]) b.dc(16 + dx + rig.face * 0.4, y - 1, 16 + dx + rig.face * 0.4, y + 1, 0.4, ACC, ["scarf"], true, -1);
    return;
  }
  const w = isHead ? body.rx + 0.4 : body.rx - 0.6;
  b.c(16 - w, y, 16 + w, y, 1.6, 1.6, ACC, "scarf", { edge: true, lit: 0.1 });
  b.c(16 + 2.6, y + 0.8, 16 + 3.4 + sw * 0.8, y + 4, 1.1, 1.2, ACC, "scarf", { edge: true, lit: -0.1 });
  if (b.k > 1) {
    // a knitted rib on the big sprite
    for (const dx of [-4, -1.5, 1, 3.5]) b.dc(16 + dx, y - 1, 16 + dx, y + 1, 0.35, ACC, ["scarf"], false, -1);
    b.dc(16 + 2.9 + sw * 0.4, y + 3, 16 + 3.6 + sw * 0.8, y + 3, 0.35, ACC, ["scarf"], false, -1);
  }
}

function bell(b: Builder, body: Box, H: Box, isHead: boolean, rig: Rig) {
  const y = isHead ? H.cy + H.ry - 0.2 : body.cy + 1;
  const w = rig.turn > 0 && isHead ? H.rx * 0.6 : body.rx * 0.8;
  const o = { edge: true, head: rig.turn > 0 && isHead };
  const cx = 16 + (o.head ? rig.face * 0.3 : 0);
  b.c(cx - w, y, cx + w, y, 0.8, 0.8, ACCENT, "collar", { ...o, flat: 1 });
  b.e(cx + rig.turn * 1.2, y + 1.6, 1.7, 1.7, ACC, "bell", { ...o, lit: 0.3 });
  if (b.k > 1) b.dc(cx + rig.turn * 1.2 - 0.6, y + 2.1, cx + rig.turn * 1.2 + 0.6, y + 2.1, 0.3, ACC, ["bell"], o.head, -2);
}

function headAccessory(b: Builder, spec: PetSpec, H: Box, isHead: boolean, rig: Rig) {
  const o = { head: isHead, edge: true };
  const top = H.cy - H.ry;
  switch (spec.accessory) {
    case "bow": {
      const x = 16 + H.rx * 0.5;
      const y = top + 1.2;
      b.t(x, y, x - 3.2, y - 2.2, x - 3.2, y + 2, ACC, "bow", o);
      b.t(x, y, x + 3.2, y - 2.2, x + 3.2, y + 2, ACC, "bow", o);
      b.e(x, y, 1.1, 1.1, ACC, "bow", { ...o, lit: 0.3 });
      break;
    }
    case "hat": {
      const y = top + 0.8;
      b.c(16 - H.rx * 0.78, y + 0.6, 16 + H.rx * 0.78, y + 0.6, 1.1, 1.1, ACC, "hat", o);
      b.e(16, y - 1.2, H.rx * 0.58, 3.4, ACC, "hat", { ...o, clip: 0 });
      b.e(16, y - 4.4, 1.2, 1.2, ACC, "hat", { ...o, lit: 0.3 });
      break;
    }
    case "headphones": {
      for (const s of [-1, 1]) b.sq(16 + s * (H.rx - 0.2), H.cy - 0.2, 1.6, 2.4, 3, ACC, "phones", o);
      break;
    }
    case "leaf":
      b.e(16 + 1.6, top - 0.6, 3, 1.4, ACC, "leaf", { ...o, rot: -0.35 });
      b.c(16, top + 0.6, 16 + 0.4, top - 0.8, 0.5, 0.5, ACC, "leaf", { ...o, flat: 1 });
      break;
  }
  void rig;
}

function arms(b: Builder, spec: PetSpec, plan: Plan, body: Box, H: Box, rig: Rig) {
  if (plan.arms === "none") return;
  const sy = plan.head ? body.cy - body.ry * 0.35 : body.cy + body.ry * 0.12;
  for (const [i, s] of [[0, -1], [1, 1]] as const) {
    const raise = rig.arms[i];
    if (raise === 0 && rig.tool < 0 && rig.pose !== "dangle" && (spec.body === "blob" || spec.body === "ghost")) continue;
    const sx = 16 + s * (body.rx - 1);
    if (plan.arms === "wing" && rig.turn > 0 && raise === 0) {
      // walking, seen turned: the near wing rides on the side and swings a little
      if (s > 0) continue;
      const nx = 16 - body.rx * 0.5;
      b.c(nx, sy, nx + 1.4 + rig.swing * 0.8, sy + 4 - Math.abs(rig.swing) * 0.6, 2.2, 1.3, BODY, "arm", { edge: true, lit: -0.1 });
      continue;
    }
    if (plan.arms === "wing") {
      const ang = raise * 0.9;
      const ex = sx + s * (1.6 + raise * 2.6);
      const ey = sy + 4.2 - raise * 6.6;
      b.c(sx, sy, ex, ey, 2.2, 1.3, BODY, "arm", { edge: true, lit: -0.1 - ang * 0.05 });
      continue;
    }
    if (rig.tool >= 0) {
      // typing: hands on the laptop
      const up = (rig.tool + i) % 2 === 0 ? 1 : 0;
      b.c(sx, sy, 16 + s * 2.4, body.cy + 0.4 - up, 1.5, 1.4, BODY, "arm", { edge: true });
      continue;
    }
    let ex: number;
    let ey: number;
    if (rig.pose === "dangle" && raise === 0) {
      // hanging limp, a little away from the body
      const r = spec.body === "robot" ? 1.3 : 1.4;
      b.c(sx, sy, sx + s * 1.8, sy + 4.2, r + 0.1, r, spec.body === "robot" ? ACCENT : BODY, "arm", { edge: true });
      continue;
    }
    if (rig.turn > 0 && raise === 0) {
      // walking, seen turned: only the near arm shows, swinging against the legs
      if (s > 0) continue;
      const nx = 16 - body.rx * 0.45;
      const r = spec.body === "robot" ? 1.3 : 1.4;
      b.c(nx, sy, nx + rig.swing * 2, sy + 3, r + 0.1, r, spec.body === "robot" ? ACCENT : BODY, "arm", { edge: true });
      continue;
    }
    // 32 px: shorter, thinner raised arms so a cheer or a wave stays one clean shape
    const small = b.k <= 1;
    if (raise >= 2) {
      ex = sx + s * (small ? 2 : 2.6);
      ey = sy - (small ? 4.4 : 5.6);
    } else if (raise >= 1) {
      ex = sx + s * (small ? 3 : 3.6);
      ey = sy - (small ? 1.6 : 2.2);
    } else {
      ex = sx + s * 0.8;
      ey = sy + 3.2;
    }
    const r = (spec.body === "robot" ? 1.3 : 1.5) - (small && raise > 0 ? 0.2 : 0);
    b.c(sx, sy, ex, ey, r + 0.1, r, spec.body === "robot" ? ACCENT : BODY, "arm", { edge: true, lit: raise > 0 ? 0.1 : 0 });
  }
}

function laptop(b: Builder, body: Box, rig: Rig) {
  const y = body.cy + 1.4;
  // the lid, seen from behind (a deep shade of the pet's own colour), with a lit logo
  b.sq(16, y + 1, 5.2, 3, 5, BODY, "tool", { edge: true, flat: 0 });
  b.de(16, y + 0.8, 1, 1, BELLY, ["tool"], false, 3);
  void rig;
}

// ------------------------------------------------------------------ rasteriser

interface Raster {
  w: number;
  slots: Uint8Array; // slot per pixel
  part: Int16Array; // prim index per pixel (-1 none)
}

function rasterise(scene: Scene, spec: PetSpec, size: number): Raster {
  const n = size * size;
  const slots = new Uint8Array(n);
  const part = new Int16Array(n).fill(-1);
  const lvl = new Int8Array(n);
  const mat = new Int8Array(n);
  // pixels placed by the 48 px dither: the lone-pixel clean-up leaves them alone
  const dith = new Uint8Array(n);
  const prims = scene.prims;
  const k = size / 32;
  const big = size >= 48;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let hit = -1;
      for (let i = prims.length - 1; i >= 0; i--) {
        const p = prims[i];
        if (p.clip !== undefined && p.clip > 0 && py > p.clip * k) continue;
        if (inside(p.s, px, py)) {
          hit = p.erase ? -2 : i;
          break;
        }
      }
      if (hit < 0) continue;
      if (py > G * k) continue;
      const p = prims[hit];
      const i = y * size + x;
      part[i] = hit;
      mat[i] = p.mat;
      if (p.flat !== undefined) {
        lvl[i] = p.flat === 0 ? 0 : p.flat;
        continue;
      }
      const [nx0, ny0] = normal(p.ns ?? p.s, px, py);
      let nx = nx0;
      let ny = ny0;
      const m = Math.hypot(nx, ny);
      if (m > 1) {
        nx /= m;
        ny /= m;
      }
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const I = nx * LX + ny * LY + nz * LZ + (p.lit ?? 0);
      const small = extent(p.s) < 2.4 * k;
      let l: number;
      if (small) l = I > 0.7 ? 3 : I > -0.05 ? 2 : 1;
      else {
        l = I > 0.95 ? 4 : I > 0.66 ? 3 : I > 0.12 ? 2 : 1;
        // 48 px: a 2-step checker dither where the big forms change tone (core shadow and light edge)
        if (big && extent(p.s) > 4.5 * k && p.part !== "screen") {
          if (I > 0.04 && I <= 0.17 && (x + y) % 2 === 0) (l = l === 1 ? 2 : 1), (dith[y * size + x] = 1);
          else if (I > 0.6 && I <= 0.72 && (x + y) % 2 === 0) (l = l === 2 ? 3 : 2), (dith[y * size + x] = 1);
        }
        // reflected light along the bottom-right rim
        if (l === 1 && nz < 0.42 && nx * 0.55 + ny * 0.83 > 0.62 && extent(p.s) > 3.2 * k) l = 2;
      }
      lvl[i] = l;
    }
  }
  // decals: change the material, keep the form shading
  for (const d of scene.decals) {
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        if (part[i] < 0) continue;
        if (!d.parts.includes(prims[part[i]].part)) continue;
        if (!inside(d.s, x + 0.5, y + 0.5)) continue;
        mat[i] = d.mat;
        lvl[i] = Math.max(1, Math.min(4, lvl[i] + (d.dl ?? 0)));
      }
  }
  // lone shade pixels within one part take their neighbours' level
  const idx = (x: number, y: number) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : y * size + x);
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        if (part[i] < 0 || dith[i]) continue;
        const same: number[] = [];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const j = idx(x + dx, y + dy);
          if (j >= 0 && part[j] >= 0 && mat[j] === mat[i]) same.push(lvl[j]);
        }
        if (same.length >= 3 && same.every((l) => l !== lvl[i])) {
          const counts = new Map<number, number>();
          for (const l of same) counts.set(l, (counts.get(l) ?? 0) + 1);
          lvl[i] = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
        }
      }
  }
  // creases: the part behind a front part gets a line where they meet
  const crease = new Int8Array(n).fill(-1);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const a = part[i];
      if (a < 0) continue;
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
        const j = idx(x + dx, y + dy);
        if (j < 0) continue;
        const bb = part[j];
        if (bb <= a || !prims[bb].edge || prims[bb].part === prims[a].part) continue;
        // front part below or left → we are on its lit side: shadow tone; else the outline tone
        // under the head (chin) the line is the outline tone; every other crease is the soft shadow tone
        const chin = dy === -1 && prims[bb].part === "head" && prims[a].mat !== BELLY;
        const want = chin ? 0 : 1;
        crease[i] = crease[i] < 0 ? want : Math.min(crease[i], want);
      }
    }
  for (let i = 0; i < n; i++) if (crease[i] >= 0) lvl[i] = crease[i];
  for (let i = 0; i < n; i++) if (part[i] >= 0) slots[i] = mat[i] === PINK ? BLUSH : slot(mat[i], lvl[i]);
  return { w: size, slots, part };
}

// ------------------------------------------------------------------ face

function put(r: Raster, x: number, y: number, s: number, onlyOpaque = true) {
  const w = r.w;
  if (x < 0 || y < 0 || x >= w || y >= w) return;
  if (onlyOpaque && r.slots[y * w + x] === 0) return;
  r.slots[y * w + x] = s;
}

function drawFace(r: Raster, scene: Scene, spec: PetSpec, rig: Rig, k: number) {
  const plan = PLANS[spec.body];
  const head = !!plan.head;
  const big = k > 1;
  const ew = big ? 3 : 2;
  const eh = big ? 4 : 3;
  // posed eye centre (follow head offset, squash, lift)
  void head;
  const tx = (x: number, y: number): [number, number] => {
    const [X, Y] = posePt(rig, plan, x, y, true, false, 0);
    return [X * k, Y * k];
  };
  const f = scene.face;
  const [cx, ey] = tx(16, f.ey);
  const shift = Math.round(f.dir * k * 0.8);
  const gap = Math.round(f.ex * k * rig.sx * (1 - 0.22 * rig.turn));
  const C = Math.round(cx);
  // left eye starts at C - gap - ew/2 (rounded), right eye mirrored about C
  const lx = Math.round(C - gap - ew / 2) + shift;
  const rx = 2 * C - Math.round(C - gap - ew / 2) - ew + shift;
  const top = Math.round(ey - eh / 2);
  const eyeKind = spec.body === "robot" && spec.eyes === "visor" ? "visor" : spec.eyes;
  const dx = rig.eyeDx;
  const dy = rig.eyeDy;
  const state = rig.eyes;

  // A robot's eyes glow on its screen; closed, happy and x eyes are drawn in the glow colour so they read on the
  // dark visor too.
  const robot = spec.body === "robot";
  let ink = PUPIL;
  if (robot) {
    // whichever of the glow and the pupil stands out more on this robot's screen
    const cols = slotColors(spec);
    const screen = cols[slot(ACCENT, 2)];
    if (contrast(cols[slot(ACC, 3)], screen) > contrast(cols[PUPIL], screen)) ink = slot(ACC, 3);
    // on the dark visor band: the glow if it reads there, else a plain light
    if (eyeKind === "visor") ink = contrast(cols[slot(ACC, 3)], cols[PUPIL]) > 2.6 ? slot(ACC, 3) : slot(ACC, 4);
    if (eyeKind === "visor" && contrast(cols[ink], cols[PUPIL]) < 2.6) ink = WHITE;
  }
  if (eyeKind === "visor" && (state === "closed" || state === "happy" || state === "x")) {
    for (let x = lx - 1; x < rx + ew + 1; x++) for (let y = top - 1; y < top + eh; y++) put(r, x, y, PUPIL);
    drawEye(r, lx, top, ew, eh, -1, state, "round", dx, dy, big, ink);
    drawEye(r, rx, top, ew, eh, 1, state, "round", dx, dy, big, ink);
  } else if (eyeKind === "visor") {
    for (let x = lx; x < rx + ew; x++) for (let y = top; y < top + eh - 1; y++) put(r, x, y, PUPIL);
    const glow = ink;
    const hy = top + (state === "half" ? 1 : 0) + Math.max(0, dy);
    for (const ex of [lx, rx]) {
      put(r, ex + dx + (big ? 1 : 0), hy, glow);
      put(r, ex + dx + 1 + (big ? 1 : 0), hy, glow);
      if (big && state !== "half") {
        put(r, ex + dx + 1, hy + 1, glow);
        put(r, ex + dx + 2, hy + 1, glow);
      }
    }
  } else {
    // turned: the far eye sits nearer the cheek and is a pixel narrower on the big sprite
    const farW = big && rig.turn > 0.5 ? ew - 1 : ew;
    drawEye(r, lx, top, ew, eh, -1, state, eyeKind, dx, dy, big, ink);
    drawEye(r, rx, top, farW, eh, 1, state, eyeKind, dx, dy, big, ink);
  }

  // mouth
  const [, my0] = tx(16, f.my);
  const my = Math.round(my0);
  const mc = C + shift; // mouth centre: pixel boundary between mc-1 and mc
  const dark = slot(BODY, 0);
  const kind = plan.mouth;
  const mouth = rig.mouth;
  if (kind === "beak") {
    if (mouth === "open" || mouth === "o") put(r, mc - 1, my + 1, dark), put(r, mc, my + 1, dark);
  } else if (mouth === "open") {
    put(r, mc - 1, my, dark);
    put(r, mc, my, dark);
    put(r, mc - 1, my + 1, BLUSH);
    put(r, mc, my + 1, BLUSH);
    if (big) put(r, mc - 2, my, dark), put(r, mc + 1, my, dark);
  } else if (mouth === "o") {
    put(r, mc - 1, my, dark);
    put(r, mc, my, dark);
    if (big) put(r, mc - 1, my + 1, dark), put(r, mc, my + 1, dark);
  } else if (mouth === "flat") {
    put(r, mc - 1, my, dark);
    put(r, mc, my, dark);
  } else if (mouth !== "none") {
    switch (kind) {
      case "cat":
        put(r, mc - 2, my, dark);
        put(r, mc - 1, my + 1, dark);
        put(r, mc, my + 1, dark);
        put(r, mc + 1, my, dark);
        put(r, mc - 1, my - 1, slot(ACCENT, 2));
        put(r, mc, my - 1, slot(ACCENT, 2));
        break;
      case "snout":
        put(r, mc - 1, my - 1, PUPIL);
        put(r, mc, my - 1, PUPIL);
        put(r, mc - 1, my, dark);
        put(r, mc, my, dark);
        put(r, mc - 2, my + 1, dark);
        put(r, mc + 1, my + 1, dark);
        if (big) put(r, mc - 2, my - 1, PUPIL), put(r, mc + 1, my - 1, PUPIL), put(r, mc - 3, my + 1, dark), put(r, mc + 2, my + 1, dark);
        break;
      case "smile":
        put(r, mc - 2, my, dark);
        put(r, mc - 1, my + 1, dark);
        put(r, mc, my + 1, dark);
        put(r, mc + 1, my, dark);
        break;
      case "tiny":
        put(r, mc - 1, my, dark);
        put(r, mc, my, dark);
        break;
      case "wide": {
        const w = big ? 5 : 3;
        for (let x = mc - w; x < mc + w; x++) put(r, x, my, dark);
        put(r, mc - w - 1, my - 1, dark);
        put(r, mc + w, my - 1, dark);
        break;
      }
      case "grill":
        for (let x = mc - 2; x < mc + 2; x++) put(r, x, my, slot(ACCENT, 1));
        break;
    }
  }
  // blush
  const shy = spec.personality.shyness > 0.55;
  // 48 px: a resting cheek blush, dithered, so the face has colour without reading as a blush reaction
  const soft = big && !rig.blush && !shy && spec.marking !== "freckles" && spec.body !== "robot" && state !== "x";
  if (soft) {
    const by = top + eh;
    const bl = lx - 2;
    const br = rx + ew;
    for (let i = 0; i < 3; i++) if ((bl + i + by) % 2 === 0) put(r, bl + i, by, BLUSH);
    for (let i = 0; i < 3; i++) if ((br + i + by) % 2 === 0) put(r, br + i, by, BLUSH);
  }
  if (rig.blush || shy || spec.marking === "freckles") {
    const by = top + eh + (big ? 0 : 0);
    const bw = big ? 3 : 2;
    const bl = lx - (big ? 2 : 1);
    const br = rx + ew + (big ? 2 : 1) - bw;
    if (spec.marking === "freckles" && !rig.blush && !shy) {
      for (const [x, y] of [[bl, by], [bl + 1, by + 1], [br + bw - 1, by], [br + bw - 2, by + 1]]) put(r, x, y, slot(ACCENT, 1));
    } else {
      for (let i = 0; i < bw; i++) put(r, bl + i, by, BLUSH), put(r, br + i, by, BLUSH);
    }
  }
  // glasses ride on the eyes
  if (spec.accessory === "glasses") {
    const fr = slot(ACC, 0);
    for (const ex of [lx, rx]) {
      for (let x = ex - 1; x <= ex + ew; x++) put(r, x, top - 1, fr), put(r, x, top + eh, fr);
      for (let y = top; y < top + eh; y++) put(r, ex - 2 + (big ? 0 : 1), y, fr), put(r, ex + ew + (big ? 1 : 0), y, fr);
    }
    for (let x = lx + ew + 1; x < rx - 1; x++) put(r, x, top, fr);
  }
}

function drawEye(r: Raster, x0: number, y0: number, w: number, h: number, side: number, state: EyeState, kind: string, dx: number, dy: number, big: boolean, ink = PUPIL) {
  const P = ink;
  const W = WHITE;
  if (state === "closed" || (kind === "sleepy" && state === "half")) {
    const y = y0 + h - 2;
    for (let x = x0 - (side < 0 ? 1 : 0); x < x0 + w + (side > 0 ? 1 : 0); x++) put(r, x, y, P);
    put(r, side < 0 ? x0 - 1 : x0 + w, y - 1, P);
    return;
  }
  if (state === "happy") {
    const y = y0 + 1;
    put(r, x0 - 1 + (big ? 0 : 0), y + 1, P);
    for (let x = x0; x < x0 + w; x++) put(r, x, y, P);
    put(r, x0 + w, y + 1, P);
    return;
  }
  if (state === "x") {
    const near = side < 0 ? x0 : x0 + w - 1;
    const far = side < 0 ? x0 + w - 1 : x0;
    put(r, near, y0, P);
    put(r, far, y0 + 1, P);
    put(r, near, y0 + 2, P);
    if (big) put(r, far, y0 + 2, P), put(r, near, y0 + 3, P);
    return;
  }
  if (kind === "sleepy" && state !== "wide") {
    // a heavy lid: lid line, then the pupil under it
    const y = y0 + 1;
    for (let x = x0 - (side < 0 ? 1 : 0); x < x0 + w + (side > 0 ? 1 : 0); x++) put(r, x, y, P);
    for (let x = x0; x < x0 + w; x++) put(r, x + dx, y + 1, P);
    if (big) for (let x = x0; x < x0 + w; x++) put(r, x + dx, y + 2, P);
    put(r, x0 + dx + (big ? 1 : 0), y + 1, W);
    return;
  }
  if (kind === "dot" && state !== "wide") {
    const ww = big ? 2 : 2;
    const hh = big ? 3 : 2;
    const ox = x0 + (w - ww) + (side < 0 ? 0 : -(w - ww)) + dx;
    const oy = y0 + (state === "half" ? h - hh : 1) + dy;
    for (let y = 0; y < (state === "half" ? 1 : hh); y++) for (let x = 0; x < ww; x++) put(r, ox + x, oy + y + (state === "half" ? hh - 1 : 0), P);
    if (big && state !== "half") put(r, ox, oy, W);
    return;
  }
  const hh = state === "half" ? Math.max(1, h - 2) : state === "wide" ? h + 1 : h;
  const yy = y0 + (h - hh) + (state === "wide" ? 0 : 0) + (state === "down" ? 1 : 0);
  for (let y = 0; y < hh; y++)
    for (let x = 0; x < w; x++) {
      // round the corners on the big eye
      if (big && hh >= 4 && (y === 0 || y === hh - 1) && (x === 0 || x === w - 1) && !(y === 0 && false)) {
        if (y === hh - 1) continue;
      }
      put(r, x0 + x, yy + y, P);
    }
  if (state !== "half") {
    const hx = x0 + Math.max(0, Math.min(w - 1, (dx < 0 ? 0 : dx > 0 ? w - 1 : 0)));
    const hy = yy + Math.max(0, dy < 0 ? 0 : 0);
    put(r, hx, hy, W);
    if (kind === "sparkle") put(r, x0 + w - 1, yy + hh - (big ? 2 : 1), W);
    if (big && kind !== "sparkle") put(r, hx + (dx > 0 ? -1 : 1), hy, W);
  }
  // pupils look: shift by darkening/lightening the far column is enough at this size
  if (dy > 0 && state !== "half") put(r, x0 + (dx > 0 ? w - 1 : 0), yy, P);
}

// ------------------------------------------------------------------ fx and outline

const GLYPHS: Record<string, string[]> = {
  dot: ["#"],
  z: ["####", "..#.", ".#..", "####"],
  zs: ["###", "..#", ".#.", "###"],
  bang: ["##", "##", "##", "..", "##"],
  bang2: ["##", "##", "##", "##", "..", "##"],
  spark: [".#.", "###", ".#."],
  spark2: ["..#..", "..#..", "##.##", "..#..", "..#.."],
  heart: [".#.#.", "#####", ".###.", "..#.."],
  sweat: [".#", "##", "##"],
};

function stamp(fx: Uint8Array, size: number, g: string[], x: number, y: number, s: number) {
  for (let j = 0; j < g.length; j++)
    for (let i = 0; i < g[j].length; i++) {
      if (g[j][i] !== "#") continue;
      const X = Math.round(x) + i;
      const Y = Math.round(y) + j;
      if (X >= 1 && Y >= 1 && X < size - 1 && Y < size - 1) fx[Y * size + X] = s;
    }
}

function drawFx(r: Raster, scene: Scene, rig: Rig, k: number, big: boolean) {
  if (!rig.fx.length) return;
  const size = r.w;
  const fx = new Uint8Array(size * size);
  // fx live beside the head's top right, inside the frame
  const [px0, py0] = posePt(rig, PLANS[scene.plan], scene.right - 1.5 + scene.face.dir, scene.top, true, false, 0);
  const ax = Math.min(size - 6, Math.round(px0 * k));
  const ay = Math.max(2, Math.round(py0 * k));
  for (const e of rig.fx) {
    switch (e.k) {
      case "dots": {
        // a thought trail: dots of 2 px (3 px for the last one on the big sprite) so it reads at 2x
        const pts = big ? [[ax - 1, ay - 1], [ax + 2, ay - 5], [ax + 4, ay - 10]] : [[ax - 1, ay - 1], [ax + 1, ay - 4], [ax + 3, ay - 7]];
        for (let i = 0; i < e.n && i < 3; i++) {
          const g = big && i === 2 ? ["###", "###", "###"] : ["##", "##"];
          stamp(fx, size, g, Math.min(size - 1 - g[0].length, pts[i][0]), Math.max(1, pts[i][1]), WHITE);
        }
        break;
      }
      case "z": {
        // a small z rises and drifts right; a bigger one follows above it
        const t = e.t;
        const zx = Math.min(size - 5, ax - 2 + Math.round(t * 2 * k));
        stamp(fx, size, GLYPHS.zs, zx, Math.max(1, ay - Math.round(t * 3 * k)), WHITE);
        if (t > 0.35) stamp(fx, size, big ? GLYPHS.z : GLYPHS.zs, Math.min(size - (big ? 6 : 5), zx + 2), Math.max(1, ay - 6 * k - Math.round((t - 0.35) * 2 * k)), WHITE);
        break;
      }
      case "bang": {
        const g = big ? GLYPHS.bang2 : GLYPHS.bang;
        stamp(fx, size, g, Math.min(size - 3, ax + 1), Math.max(1, ay - g.length - (e.t > 0.5 ? 1 : 0)), slot(ACC, 4));
        break;
      }
      case "spark": {
        const a = e.t;
        const g = big ? GLYPHS.spark2 : GLYPHS.spark;
        stamp(fx, size, g, Math.max(1, (16 - 13 + a * 2) * k), Math.max(1, (scene.top + 3 - a * 2) * k), WHITE);
        if (a > 0.3) stamp(fx, size, g, Math.min(size - 1 - g[0].length, ax + 1), Math.max(1, ay - 2 + a * 2), WHITE);
        break;
      }
      case "sweat":
        stamp(fx, size, GLYPHS.sweat, Math.min(size - 4, ax + 1), ay + 2 + e.t * 2, WHITE);
        break;
      case "heart":
        stamp(fx, size, GLYPHS.heart, Math.min(size - 7, ax), Math.max(1, ay - 3 - e.t * 2 * k), BLUSH);
        break;
    }
  }
  // fx sit on top; each gets its own dark outline so it reads on light and dark desktops
  const out = slot(BODY, 0);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (!fx[i]) continue;
      r.slots[i] = fx[i];
      r.part[i] = 32000;
    }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (fx[i] || r.slots[i]) continue;
      let near = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx;
        const Y = y + dy;
        if (X >= 0 && Y >= 0 && X < size && Y < size && fx[Y * size + X]) near = true;
      }
      if (near) r.slots[i] = out, r.part[i] = 32001;
    }
}

/** Material of a slot (for choosing the outline shade). */
function matOf(s: number): number {
  if (s >= 1 && s <= 20) return Math.floor((s - 1) / 5);
  if (s === PUPIL) return BODY;
  if (s === BLUSH) return BODY;
  return BODY;
}

function outline(r: Raster) {
  const size = r.w;
  const src = r.slots.slice();
  const opaque = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && src[y * size + x] !== 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (src[i]) continue;
      const below = opaque(x, y + 1);
      const above = opaque(x, y - 1);
      const left = opaque(x - 1, y);
      const right = opaque(x + 1, y);
      if (!below && !above && !left && !right) continue;
      // pick the neighbour we outline: prefer the shape below (we're on its top edge)
      let nb: number;
      if (below) nb = src[(y + 1) * size + x];
      else if (right) nb = src[i + 1];
      else if (left) nb = src[i - 1];
      else nb = src[(y - 1) * size + x];
      const m = matOf(nb);
      // lit top edge: a lighter, broken line (the shadow tone); every other side: the dark outline
      const topEdge = below && !above && !left;
      r.slots[i] = slot(m, topEdge ? 1 : 0);
      if (topEdge && m === BODY) {
        // break the lit line toward the light: very top-left of a curve stays shadow tone
      }
    }
}

function removeOrphans(r: Raster) {
  const size = r.w;
  for (let pass = 0; pass < 2; pass++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        if (!r.slots[i]) continue;
        let n = 0;
        if (x > 0 && r.slots[i - 1]) n++;
        if (x < size - 1 && r.slots[i + 1]) n++;
        if (y > 0 && r.slots[i - size]) n++;
        if (y < size - 1 && r.slots[i + size]) n++;
        if (n === 0) r.slots[i] = 0;
      }
}

// ------------------------------------------------------------------ poses

function rig(o: Partial<Rig>): Rig {
  return { ...REST, ...o, feet: o.feet ?? [0, 0], feetDx: o.feetDx ?? [0, 0], arms: o.arms ?? [0, 0], fx: o.fx ?? [] };
}

function poseRigs(spec: PetSpec): Record<PetPose, Rig[]> {
  const p = spec.personality;
  const floaty = spec.body === "ghost";
  const legless = spec.body === "slime" || floaty;
  const walkMs = Math.round(150 - p.energy * 45);
  const breathe = (extra: Partial<Rig> = {}, slow = 1): Rig[] => [
    rig({ ...extra, ms: 520 * slow, tail: -0.5 }),
    rig({ ...extra, headDy: (extra.headDy ?? 0) - 0.5, sy: 1.02, ms: 200 * slow, tail: 0 }),
    rig({ ...extra, headDy: (extra.headDy ?? 0) - 1, sy: 1.04, ms: 420 * slow, tail: 0.5, ear: (extra.ear ?? 0) + 0.2 }),
    rig({ ...extra, headDy: (extra.headDy ?? 0) - 0.5, sy: 1.02, ms: 200 * slow, tail: 0 }),
  ];
  const lift = floaty ? [0, -0.6, -1, -0.6] : [0, 0, 0, 0];
  const idle = breathe().map((r, i) => ({ ...r, lift: lift[i] }));
  const quad = isQuad(spec);
  // Walk: 6 frames, contact → down → passing for each side, the body 1 px lower on the down frames.
  // A leg's (dx, lift) over the cycle; the other side runs half a cycle later.
  const WALK_DX = [1.5, 0.5, -0.5, -1.5, -0.6, 0.8];
  const WALK_LIFT = [0, 0, 0, 0, 1, 1.6];
  const WALK_BOB = [0, 1, 0, 0, 1, 0];
  const walkCycle = (): Rig[] =>
    [0, 1, 2, 3, 4, 5].map((i) => {
      const j = (i + 3) % 6;
      const a: [number, number] = [WALK_DX[i], WALK_LIFT[i]];
      const c: [number, number] = [WALK_DX[j], WALK_LIFT[j]];
      const base: Partial<Rig> = {
        turn: 1, face: quad ? 2.4 : 2, bob: legless ? 0 : WALK_BOB[i], headDx: quad ? 1.9 : 1, headDy: quad ? 1.2 + (i === 2 || i === 5 ? -0.4 : 0) : 0,
        ear: -0.3 + (WALK_BOB[i] ? -0.3 : 0), tail: [0.4, 0, -0.4, -0.4, 0, 0.4][i] - 0.6, ms: walkMs,
      };
      if (quad) return rig({ ...base, legs: [a, c, c, a] });
      if (floaty) return rig({ ...base, lift: [0, -0.5, -1, -0.5, 0, 0.5][i] + 0.6, lean: 0.05, tail: [1, 0.5, 0, -0.5, 0, 0.5][i] });
      if (legless) return rig({ ...base, sy: [1, 0.92, 1.05, 1, 0.92, 1.05][i], sx: [1, 1.07, 0.96, 1, 1.07, 0.96][i], lean: [0, 0.04, 0.08, 0, 0.04, 0.08][i] });
      return rig({
        ...base, lean: 0.05, feet: [Math.round(a[1]), Math.round(c[1])], feetDx: [a[0], c[0]], swing: -a[0] / 1.5,
        wing: spec.body === "bird" || spec.body === "owl" ? [0, 0.2, 0, 0, 0.2, 0][i] : 0,
      });
    });
  // Run: 4 frames, a longer stride, a flight frame and a forward lean.
  const RUN_F: [number, number][] = [[2.6, 0], [1.2, 0], [-1.6, 0], [-0.4, 1.2]];
  const RUN_B: [number, number][] = [[-2.6, 0], [-1, 1.4], [1.6, 0], [0, 0]];
  const runCycle = (): Rig[] =>
    [0, 1, 2, 3].map((i) => {
      const base: Partial<Rig> = {
        turn: 1, face: quad ? 2.6 : 2.2, lift: [1.4, 0, 0, 0.6][i], bob: legless ? 0 : [0, 0.5, 1, 0][i], headDx: quad ? 2.2 : 1.4, headDy: quad ? 1.4 : 0.4,
        lean: quad ? 0.05 : 0.12, ear: -1, tail: [-0.8, -0.4, -0.6, -1][i], wing: (i % 2) * 0.6, ms: Math.round(walkMs * 0.62),
      };
      if (quad) {
        const lag = (p: [number, number], d: number): [number, number] => [p[0] + d, p[1]];
        return rig({ ...base, legs: [RUN_B[i], RUN_F[i], lag(RUN_B[(i + 3) % 4], 0.4), lag(RUN_F[(i + 3) % 4], 0.4)] });
      }
      if (legless) return rig({ ...base, lift: floaty ? [1, 0.4, 0, 0.4][i] + 0.6 : 0, sy: floaty ? 1 : [1.06, 0.9, 0.94, 1.02][i], sx: floaty ? 1 : [0.95, 1.1, 1.06, 0.98][i] });
      const fA: [number, number][] = [[2.2, 0], [0.6, 0], [-2, 0], [-0.6, 2]];
      const fB = (n: number) => fA[(n + 2) % 4];
      return rig({ ...base, feet: [Math.round(fA[i][1]), Math.round(fB(i)[1])], feetDx: [fA[i][0], fB(i)[0]], swing: -fA[i][0] / 1.6 });
    });
  const sit: Rig[] = breathe({ pose: "sit", headDy: 1 }, 1.3);
  // Sleep: a settled loaf, head down, eyes shut, tail round the front. Breathing is a slow drift of the light
  // band across the body (no outline moves), and a small Z rises.
  const sleep: Rig[] = [0, 1, 2, 3, 4, 5].map((i) => rig({
    pose: "lie", eyes: "closed", turn: quad ? 1 : 0, face: quad ? 2 : 0, headDx: quad ? 2.4 : 0,
    headDy: quad ? 5.4 : spec.body === "frog" ? 1.6 : PLANS[spec.body]?.head ? 3.2 : 1, sy: PLANS[spec.body]?.head ? 1 : 0.9,
    sx: PLANS[spec.body]?.head ? 1 : 1.08, ear: -1, mouth: "none", breath: [0, 0.05, 0.1, 0.12, 0.08, 0.03][i], blush: true,
    fx: [{ k: "z", t: i / 5 }], ms: 520,
  }));
  const blink = [rig({ eyes: "half", ms: 60 }), rig({ eyes: "closed", ms: 90 }), rig({ eyes: "half", ms: 60 })];
  const look = [
    rig({ eyeDx: 1, face: 1, headDx: 0.5, ms: 520 }),
    rig({ ms: 160 }),
    rig({ eyeDx: -1, face: -1, headDx: -0.5, ms: 520 }),
    rig({ ms: 160 }),
  ];
  const lookUp = [rig({ eyeDy: -1, headDy: -1, ear: 0.6, ms: 600 }), rig({ eyeDy: -1, headDy: -1.5, ear: 0.8, sy: 1.02, ms: 400 })];
  const jump = [
    rig({ sy: 0.86, sx: 1.1, headDy: 1, ear: -0.4, eyes: "down", ms: 160 }),
    rig({ sy: 1.1, sx: 0.93, lift: 1.5, ear: -0.8, arms: [1, 1], feet: [1, 1], ms: 90 }),
    rig({ sy: 1.05, lift: 3, ear: -0.6, arms: [2, 2], feet: [1, 1], wing: 1, ms: 120 }),
    rig({ lift: 3.5, ear: 0.4, arms: [1, 1], feet: [1, 1], wing: 0.4, ms: 160 }),
  ];
  const fall = [
    rig({ sy: 1.05, ear: 1, arms: [2, 2], eyes: "wide", mouth: "o", feet: [0, 0], feetDx: [-0.6, 0.6], wing: 1, ms: 110 }),
    rig({ sy: 1.04, ear: 0.7, arms: [1, 2], eyes: "wide", mouth: "o", feetDx: [-0.8, 0.8], wing: 0.2, ms: 110 }),
  ];
  const land = [
    rig({ sy: 0.8, sx: 1.16, headDy: 1.6, ear: -1, eyes: "closed", ms: 90 }),
    rig({ sy: 0.92, sx: 1.06, headDy: 0.6, ear: -0.4, ms: 90 }),
    rig({ sy: 1.03, sx: 0.98, ear: 0.2, ms: 120 }),
  ];
  // Drag: dangling from the scruff, swinging from the top of the head, legs and arms hanging loose.
  const drag = [0, 1, 2, 1].map((i) => rig({
    pose: "dangle", sy: 1.1, sx: 0.96, lift: 2, ear: 0.8, arms: [0, 0], eyes: p.shyness > 0.6 ? "x" : "wide", mouth: "o",
    lean: [-0.1, 0, 0.1, 0][i], pivot: 6, feet: [0, 0], feetDx: [[-0.4, 0, 0.4, 0][i], [-0.4, 0, 0.4, 0][i]], tail: [-1, 0, 1, 0][i], ms: 180,
  }));
  // Climb: side-on against a wall on the right, paws reaching up it in turn.
  const climb = [0, 1, 2, 3].map((i) => {
    const up = i % 2;
    return rig({
      pose: "climb", turn: 1, face: 2.2, headDx: quad ? -1.2 : 1.4, headDy: -0.6, shiftX: quad ? 2 : 4, eyeDy: -1, lift: [0, 0.6, 1, 0.4][i],
      legs: [[4.6, up ? 2.6 : 1], [5.6, up ? 9 : 11.5], [4.8, up ? 1 : 3], [5.8, up ? 12 : 9.5]],
      arms: up ? [1, 2] : [2, 1], feet: up ? [1, 0] : [0, 1], ear: -0.2, tail: [-0.6, -0.2, 0.2, -0.2][i], ms: 150,
    });
  });
  const think = [0, 1, 2, 3].map((i) => rig({
    eyeDy: -1, eyeDx: 1, face: 1, headDy: -0.5, arms: [0, 1], ear: 0.2, mouth: "flat", fx: [{ k: "dots", n: Math.min(3, i + 1) }], ms: i === 3 ? 520 : 340,
  }));
  const work = [0, 1, 2, 3].map((i) => rig({
    eyes: "down", eyeDy: 1, headDy: 0.5, tool: i, ear: -0.2, tail: [0, 0.5, 0, -0.5][i], mouth: i === 2 ? "flat" : "auto",
    fx: i === 3 ? [{ k: "spark", t: 0.2 }] : [], ms: 120,
  }));
  const ask = [0, 1].map((i) => rig({
    eyeDy: -1, headDy: -1 - i * 0.5, ear: 0.9, eyes: "wide", arms: [0, i ? 2 : 1], mouth: "o", fx: [{ k: "bang", t: i }], ms: 300,
  }));
  const happy = [
    rig({ sy: 0.88, sx: 1.08, eyes: "happy", mouth: "open", blush: true, ms: 120 }),
    rig({ lift: 2.5, sy: 1.06, eyes: "happy", mouth: "open", blush: true, arms: [2, 2], ear: 0.8, wing: 1, fx: [{ k: "spark", t: 0 }], ms: 140 }),
    rig({ lift: 3, eyes: "happy", mouth: "open", blush: true, arms: [2, 2], ear: 0.6, wing: 0.5, fx: [{ k: "spark", t: 0.6 }], ms: 160 }),
    rig({ sy: 0.9, sx: 1.06, eyes: "happy", mouth: "open", blush: true, fx: [{ k: "spark", t: 1 }], ms: 140 }),
  ];
  const oops = [
    rig({ sy: 0.9, headDx: -0.8, headDy: 0.8, eyes: "x", mouth: "o", ear: -1, arms: [1, 1], fx: [{ k: "sweat", t: 0 }], ms: 120 }),
    rig({ sy: 0.92, headDx: 0.6, headDy: 0.6, eyes: "x", mouth: "o", ear: -1, arms: [1, 1], fx: [{ k: "sweat", t: 0.5 }], ms: 90 }),
    rig({ sy: 0.92, headDx: -0.6, headDy: 0.6, eyes: "x", mouth: "o", ear: -1, arms: [1, 1], fx: [{ k: "sweat", t: 1 }], ms: 90 }),
    rig({ sy: 0.96, eyes: "half", mouth: "flat", ear: -0.6, ms: 420 }),
  ];
  const wave = [0, 1, 2, 3].map((i) => rig({ arms: [0, i % 2 ? 1 : 2], eyes: i === 1 ? "happy" : "open", mouth: "open", ear: 0.4, tail: i % 2 ? 0.6 : -0.6, ms: 180 }));
  const petted = [0, 1, 2].map((i) => rig({
    eyes: "happy", blush: true, sy: [0.95, 0.92, 0.95][i], sx: [1.03, 1.05, 1.03][i], headDy: [0.5, 1, 0.5][i], ear: -0.6,
    fx: [{ k: "heart", t: i / 2 }], ms: 220,
  }));
  return {
    idle, blink, look, lookUp, walk: walkCycle(), run: runCycle(), sit, sleep, jump, fall, land, drag, climb,
    think, work, ask, happy, oops, wave, petted,
  };
}

// ------------------------------------------------------------------ palette compaction

const cache = new Map<string, PetFrames>();

function specKey(s: PetSpec): string {
  const { sheet, about, name, id, ...rest } = s;
  void sheet;
  void about;
  void name;
  void id;
  return JSON.stringify(rest);
}

export const MAX_COLORS = 16;

/** Every pose of a pet as palette-indexed frames. Deterministic; cached per spec. */
export function generateFrames(spec: PetSpec): PetFrames {
  const key = specKey(spec);
  const hit = cache.get(key);
  if (hit) return hit;
  const size = spec.size === 48 ? 48 : 32;
  const k = size / 32;
  const tr = traitsFor(spec);
  const rigs = poseRigs(spec);
  const raw: Partial<Record<PetPose, { slots: Uint8Array; ms: number }[]>> = {};
  const used = new Set<number>();
  for (const pose of PET_POSES) {
    raw[pose] = rigs[pose].map((rg) => {
      const scene = buildScene(spec, rg, k, tr);
      const r = rasterise(scene, spec, size);
      drawFace(r, scene, spec, rg, k);
      outline(r);
      drawFx(r, scene, rg, k, size >= 48);
      removeOrphans(r);
      for (const s of r.slots) if (s) used.add(s);
      return { slots: r.slots, ms: Math.round(rg.ms) };
    });
  }
  // Slot colours → palette, merging the closest pairs until it fits.
  const colors = slotColors(spec);
  const order = [...used].sort((a, b) => a - b);
  const map = new Map<number, string>();
  for (const s of order) map.set(s, colors[s]);
  const protectedSlots = new Set([PUPIL, WHITE]);
  let uniq = [...new Set(map.values())];
  while (uniq.length > MAX_COLORS) {
    let best: [string, string] | null = null;
    let bd = Infinity;
    for (let i = 0; i < uniq.length; i++)
      for (let j = i + 1; j < uniq.length; j++) {
        const d = deltaE(uniq[i], uniq[j]);
        if (d < bd) {
          bd = d;
          best = [uniq[i], uniq[j]];
        }
      }
    if (!best) break;
    const [a, b2] = best;
    // keep the colour a protected slot uses; else keep the first
    const keepB = [...map.entries()].some(([s, c]) => c === b2 && protectedSlots.has(s));
    const from = keepB ? a : b2;
    const to = keepB ? b2 : a;
    for (const [s, c] of map) if (c === from) map.set(s, to);
    uniq = [...new Set(map.values())];
  }
  const palette = ["transparent", ...uniq];
  const toIdx = new Map<number, number>();
  for (const [s, c] of map) toIdx.set(s, palette.indexOf(c));
  const anchor = { x: size / 2, y: size - 1 };
  const poses = {} as Record<PetPose, Frame[]>;
  for (const pose of PET_POSES) {
    poses[pose] = raw[pose]!.map(({ slots, ms }) => {
      const px = new Uint8Array(slots.length);
      for (let i = 0; i < slots.length; i++) px[i] = slots[i] ? toIdx.get(slots[i])! : 0;
      return { px, w: size, h: size, ms, anchor };
    });
  }
  const out: PetFrames = { size, palette, poses };
  if (cache.size > 64) cache.delete(cache.keys().next().value as string);
  cache.set(key, out);
  return out;
}

/** RGBA bytes for one frame (for canvases, PNG writers and tests). */
export function frameRGBA(frames: PetFrames, f: Frame): Uint8ClampedArray {
  const out = new Uint8ClampedArray(f.w * f.h * 4);
  const rgb = frames.palette.map((c) => (c.startsWith("#") ? [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)] : [0, 0, 0]));
  for (let i = 0; i < f.px.length; i++) {
    const p = f.px[i];
    if (!p) continue;
    out[i * 4] = rgb[p][0];
    out[i * 4 + 1] = rgb[p][1];
    out[i * 4 + 2] = rgb[p][2];
    out[i * 4 + 3] = 255;
  }
  return out;
}

// Lens Buddy on paper: the same picture, drawn by the processor. A PC without WebGL 2 (a virtual
// machine, a remote session, an old graphics driver) has nothing to run the shaders on, so here it is
// worked out pixel by pixel: the figure from soft shapes between the same joints (figure.ts), the head,
// the hair and what it wears from the same meshes, everything painted by the rules of shaders.ts and
// laid down in the order of renderer.ts. So every look, every hairstyle and everything it can wear is
// there, and it can be turned all the way round.
//
// It knows nothing of a canvas. It fills a block of pixels, and drawn.ts shows them.
//
// To be quick enough it asks less often than the shaders do: how far a place is from the figure's
// outline is worked out on a grid a few pixels wide and read off in between, the cloud on a coarser
// one, and what is worn is lit at the corners of its triangles.
import { LENS_BLACK, type RGB } from "../looks";
import { FAR_OFF, arrange, plainHead, type Arranged, type MeshData, type Scene, type Worn } from "./arrange";
import { newBodyRig } from "./body";
import { INK_COPIES, STROKE, UNEVEN, WIRE, beatOf, lineOut, lineSoft, lineWide } from "./byHand";
import { RIM_KEPT, RIM_LIGHTER, RIM_OWN, THROWN, rimAt } from "./rim";
import { Face, innerLight } from "./face";
import { Figure, clamp01, mix, smooth, type ArmPart } from "./figure";
import { HAIR_LOOSE, LYING, NO_FLOOR, bendOf, type Loose } from "./loose";
import type { Mat4 } from "./mat4";
import { SLOT } from "./mesh";
import { LIGHT_FROM, SHINE_FROM } from "./shaders";

const [LX, LY, LZ] = LIGHT_FROM;
const [SX, SY, SZ] = SHINE_FROM;
const LIT_SIDE = Math.hypot(LX, LY);

/** The fourth root of the sum of fourth powers: the strongest channel, without a crease (shaders.ts peak). */
const peak = (r: number, g: number, b: number): number => Math.sqrt(Math.sqrt(r * r * r * r + g * g * g * g + b * b * b * b));
const pow26 = (v: number): number => {
  const a = v * v, b = a * a * a * a, c = b * b;
  return a * b * c;
};

// The place being painted, handed from one step to the next here: a number passed to a function that
// is not built into its caller is a new object in this language, and there are millions of these.
/** Where it is (block units), how much it faces the viewer, which way it faces, how far in from the outline. */
const X = 0, Y = 1, FACING = 2, NX = 3, NY = 4, NZ = 5, INSIDE = 6;
/** What `paint` made of it: a colour, how solid the shape is there, and how much of it the material keeps. */
const R = 7, G = 8, B = 9, SOLID = 10, KEEPS = 11;
/** The cloud there, as light and as one averaged colour, and how much of the place it covers. */
const C = 12, HUE = 15, COVERS = 18;
/** For the figure: how far from the outline, as the light takes it, how much further the nearest arm is, and the slope. */
const EDGE = 19, LIT = 20, ARM = 21, DX = 22, DY = 23;
/** For an arm in front: how far from what it lies in front of, and how far in front that is, 0 to 1. */
const BEHIND = 24, BEFORE = 25;
const at = new Float64Array(26);

/** Light as a cartoon has it: all of it, or none (shaders.ts flatLight). */
const flatLight = (lambert: number): number => (lambert >= 0.03 ? 1 : lambert <= -0.02 ? 0 : smooth(-0.02, 0.03, lambert));
/** How much a highlight with an edge shows, from how much a place faces halfway between the light and the viewer: `pow(up, 30)` past a half. */
const flatShine = (up: number): number => (up <= 0.9772 ? 0 : smooth(0.9772, 0.9809, up));
/** A sine, read off a table: a pencil asks for four at every pixel. */
const WAVE = Float32Array.from({ length: 1024 }, (_, i) => Math.sin((i / 1024) * 2 * Math.PI));
const wave = (t: number): number => WAVE[(t * (1024 / (2 * Math.PI))) & 1023];
/** The weight each stroke has this time round, those one way and those across them: found once, not at every pixel. */
const weights = [new Float32Array(1024), new Float32Array(1024)] as const;
let weighedAt = NaN;
const weigh = (beat: number): void => {
  if (beat === weighedAt) return;
  weighedAt = beat;
  for (let c = -512; c < 512; c++) {
    weights[0][c & 1023] = hash(c, beat) * 40;
    weights[1][c & 1023] = hash(c, beat + 7) * 40;
  }
};
/** Strokes side by side along x, each with a weight of its own that comes and goes on its way along y (shaders.ts strokes). */
const strokes = (x: number, y: number, way: 0 | 1): number => {
  const cell = Math.floor(x), off = Math.abs(x - cell - 0.5);
  return (off <= 0.12 ? 1 : smooth(0.5, 0.12, off)) * (0.62 + 0.38 * wave(y * 0.55 + weights[way][cell & 1023]));
};
/** How much of its colour something in pencil has at a place: thin all over, under strokes, with others across them (shaders.ts pencil). */
const pencilled = (x: number, y: number, wide: number, lit: number, beat: number, light: boolean): number => {
  const px = (x + 0.004 * wave(y * 29 + beat * 2.4)) / wide, py = (y + 0.004 * wave(x * 29 + beat * 1.7)) / wide;
  const across = light ? 1 - lit : 0.6 * lit;
  let much = 0.36 + 0.5 * strokes(px * 0.5 + py, px - py * 0.5, 0);
  if (across > 0) much += across * (0.12 + 0.5 * strokes(py * 0.4 - px, py + px * 0.4, 1));
  return much > 1 ? 1 : much;
};
/** What it is drawn on: paper on a pale desktop, a blackboard on a dark one. */
const PAPER = 0.985, BOARD = 0.09;
/**
 * How many numbers each corner of something worn has: its colour, how solid it is and which half it is
 * in. Then, for flat colour, how it faces the light and the highlight, how much brighter it is in the
 * light (under 0 for what is seen through, which has neither) and in the highlight, and how solid the
 * line round it is.
 */
const LIT_BY = 10;

/** How many cells of the figure's grid are looked at together, to leave out what is nowhere near it. */
const BLOCK = 4;
/** A head this many pixels tall or less is drawn from a mesh with fewer corners: nobody could tell. */
const SMALL_HEAD = 170;
/** How wide the cloud's grid is, in block units, close in and with the whole figure showing (the cloud is then larger). */
const CLOUD_STEP = [0.05, 0.08] as const;
/** How wide the cells are that hold a star each (shaders.ts starsAt). */
const STAR_CELL = 0.085;
/** Each time everything drawn so far must no longer cover anything, what comes next is this much nearer. */
const NEARER = 4;
/** What `field` does with each place: paint it, or throw a shadow on what is there. */
type Doing = "body" | "arm" | "shadow";

const hash = (x: number, y: number): number => {
  let a = x * 123.34, b = y * 456.21;
  a -= Math.floor(a);
  b -= Math.floor(b);
  const d = a * (a + 45.32) + b * (b + 45.32), v = (a + d) * (b + d);
  return v - Math.floor(v);
};

export class Paper {
  w = 0;
  h = 0;
  /** The picture: straight red, green, blue and alpha, as a canvas takes them. */
  pixels = new Uint8ClampedArray(0);
  /** The part of it that has anything on it: left, top, right, bottom. */
  readonly box: [number, number, number, number] = [0, 0, 0, 0];

  /** The picture while it is being made: colour times alpha, and alpha. */
  private ink = new Float32Array(0);
  private depth = new Float32Array(0);
  private nearer = 0;
  private readonly figure = new Figure();
  private readonly face = new Face();
  private readonly joints = newBodyRig();

  // One frame's values, as the shaders are handed them.
  private s!: Scene;
  private a!: Arranged;
  private unit = 1;
  private px = 1;
  private here = 1;
  private soft = 0.1;
  private shade = 0;
  /** How wide the line round it is (block units), as a rule and at the place being painted: a pencil's is uneven. */
  private line = 0;
  /** How far that line is outside the figure's outline. */
  private lineOut = 0;
  private lineHere = 0;
  /** Light in two flat steps; in pencil; in big squares, where nothing is soft (looks.ts). And which time it is being drawn by hand. */
  private cel = false;
  private pencil = false;
  private sharp = false;
  private beat = 0;
  /** How far apart a pencil's strokes are, block units. */
  private stroke = 0.02;
  private tints = new Float32Array(0);
  private bands = new Float32Array(0);
  private cloud = new Float32Array(0);
  private cloudW = 2;
  private cloudH = 2;
  private cloudX = 0;
  private cloudY = 0;
  private cloudStep = 0.05;
  private stars = new Float32Array(0);
  private starsW = 0;
  private starsH = 0;
  private starsX = 0;
  private starsY = 0;
  // The eyes' light: how strong, how far it goes, how much softer while the Buddy arrives.
  private halo = 0;
  private haloReach = 0.01;
  private blur = 0;
  private bright = 1;

  // A mesh's corners as they are seen: where on the sheet, how near, which way they face, and how much
  // that is towards the viewer. Then, for something worn, its colour there and which half it is in.
  private vx = new Float32Array(0);
  private vy = new Float32Array(0);
  private vz = new Float32Array(0);
  private vnx = new Float32Array(0);
  private vny = new Float32Array(0);
  private vnz = new Float32Array(0);
  private vf = new Float32Array(0);
  private lit = new Float32Array(0);
  /** The one thing that is about to get a line round it: how near it is at each pixel, and how solid its line is there. */
  private maskZ = new Float32Array(0);
  private maskA = new Float32Array(0);
  /** The last row that what is worn is drawn in: it ends at the floor. */
  private lowest = 0;
  /** How much of a string is left there once it is drawn as wide as a pixel: 1 for anything that is wide enough. */
  private vs = new Float32Array(0);
  /** The mesh being drawn, and whether it is hair. */
  private mesh!: MeshData;
  private isHair = false;
  private ball = 0.16;
  /** The lighter streaks in hair, worked out once for each mesh. */
  private readonly streaks = new WeakMap<MeshData, Float32Array<ArrayBuffer>>();
  private streak = new Float32Array(0);

  // The figure's grid.
  private gEdge = new Float32Array(0);
  private gLit = new Float32Array(0);
  private gArm = new Float32Array(0);
  private gBehind = new Float32Array(0);
  private gBefore = new Float32Array(0);
  private gSlopeX = new Float32Array(0);
  private gSlopeY = new Float32Array(0);
  private gThere = new Uint8Array(0);
  private gBlock = new Uint8Array(0);
  /** How much of an arm that is gone over again shows, whether that is all of it, and how solid this look is: one that is only light or a line is told by its edges. */
  private armShows = 1;
  private armWhole = false;
  /** How much of each arm's shadow is on the body already. */
  private readonly thrown = [0, 0];
  private solidity = 1;

  /** The words on its card, which go over this picture once it is on the page (drawn.ts). */
  get written(): Arranged["written"] {
    return this.a.written;
  }

  /** Draws a scene on a sheet this many pixels wide and high. */
  draw(scene: Scene, w: number, h: number): void {
    this.sheet(w, h);
    const a = arrange(scene, w, h, this.joints);
    const { pose, paint, held, style } = scene;
    this.s = scene;
    this.a = a;
    this.lowest = Math.min(h, Math.round(a.ground)) - 1;
    this.unit = a.l.unit;
    this.px = 1 / a.l.unit;
    this.here = smooth(0, 0.75, pose.presence);
    this.soft = paint.edge + (1 - pose.presence) * 0.55;
    this.shade = Math.min(1, a.rig.shading + paint.shade);
    this.line = this.lineHere = lineWide(paint, this.unit) * this.px;
    this.lineOut = lineOut(paint) * this.line;
    this.cel = paint.cel > 0;
    this.pencil = paint.pencil > 0;
    this.sharp = paint.squares > 0;
    this.beat = beatOf(pose.cloud);
    if (this.pencil) weigh(this.beat);
    this.stroke = Math.max(STROKE[0], STROKE[1] * this.px);
    this.blur = (1 - pose.presence) * 0.03;
    this.halo = paint.haloStrength * pose.glow * pose.face;
    this.haloReach = 0.006 + pose.glowWidth * 0.05 + this.blur;
    this.bright = mix(0.5, 1, clamp01(pose.glow / 0.45));
    this.solidity = 1 - Math.max(paint.holo, Math.min(paint.line, 1));
    this.figure.set(a.build, a.at, pose.bodyTurn, a.neckX, a.neckY, a.hands, a.full);
    // Past this far the eyes' light is too faint to see.
    // In big squares lashes would be specks.
    this.face.set(pose, this.sharp ? { ...style, lashes: false } : style, this.haloReach * Math.log(Math.max(this.halo, 0.004) / 0.003));
    this.rows();
    this.billow();
    this.sprinkle();

    const { facing, inHand, handSeen, behindBody, roundNeck, onHead, neckAndBack, back, hair } = a;
    const hangs = HAIR_LOOSE[style.hair];
    const behind = (): void => {
      if (paint.inked) this.inkHair(hair.back, hangs?.back);
      for (const side of ["inside", "outside"] as const) this.solid(hair.back, true, side, hangs?.back);
    };
    const handsAfter = (held !== null || a.at.front[0] > 0.004 || a.at.front[1] > 0.004) && facing > 0.15;
    const fromFront = facing >= 0;
    // The order is renderer.ts's: what is behind the body, the figure, what goes round it, the head with
    // its hair and what it wears, then what a hand holds and the hands that have come in front.
    if (inHand && !handsAfter && handSeen < 0) this.worn([inHand], 0, true);
    this.worn(behindBody, -1, true);
    if (fromFront) {
      this.worn(roundNeck, -1, true);
      behind();
    } else this.worn(onHead, -1, true);
    this.floor();
    this.body();
    if (fromFront) this.worn(neckAndBack, 1, true);
    else {
      this.worn(neckAndBack.filter((t) => t !== back), 1, true);
      behind();
    }
    this.solid(hair.front, true, "inside", hangs?.front);
    this.solid([0.4 * a.l.unit * a.rig.size > SMALL_HEAD ? a.head : plainHead(style.who)], false, "outside");
    if (paint.inked) this.inkHair(hair.front, hangs?.front);
    this.solid(hair.front, true, "outside", hangs?.front);
    if (fromFront) {
      this.worn(onHead.filter((t) => !roundNeck.includes(t)), 0, false);
      this.worn(roundNeck, 1, false);
    } else {
      this.worn(onHead, 1, false);
      if (back) this.worn([back], 1, true);
    }
    const holding = inHand !== null && (handsAfter || handSeen >= 0);
    if (inHand && holding) this.worn([inHand], 0, true);
    if (handsAfter || holding) this.hands(handsAfter, holding);
    this.finish();
  }

  // ── The sheet ─────────────────────────────────────────────────────────────────────────────────

  private sheet(w: number, h: number): void {
    if (w !== this.w || h !== this.h) {
      this.w = w;
      this.h = h;
      this.pixels = new Uint8ClampedArray(w * h * 4);
      this.ink = new Float32Array(w * h * 4);
      this.depth = new Float32Array(w * h).fill(Infinity);
      this.box.fill(0);
    }
    // What the last picture left.
    const [x0, y0, x1, y1] = this.box;
    for (let y = y0; y < y1; y++) {
      this.ink.fill(0, (y * w + x0) * 4, (y * w + x1) * 4);
      this.depth.fill(Infinity, y * w + x0, y * w + x1);
      this.pixels.fill(0, (y * w + x0) * 4, (y * w + x1) * 4);
    }
    this.box[0] = w;
    this.box[1] = h;
    this.box[2] = this.box[3] = 0;
    this.nearer = 0;
  }

  /** Something was drawn here. */
  private reached(x0: number, y0: number, x1: number, y1: number): void {
    const b = this.box;
    if (x0 < b[0]) b[0] = x0;
    if (y0 < b[1]) b[1] = y0;
    if (x1 > b[2]) b[2] = x1;
    if (y1 > b[3]) b[3] = y1;
  }

  /**
   * Lays the painted colour over what is there, `shape` of it. What it covers goes first, so through a
   * see-through look the page shows and never another part of the Buddy.
   */
  private lay(pixel: number, shape: number): void {
    const { ink } = this, k = pixel * 4, rest = 1 - shape, a = shape * at[KEEPS];
    ink[k] = ink[k] * rest + at[R] * a;
    ink[k + 1] = ink[k + 1] * rest + at[G] * a;
    ink[k + 2] = ink[k + 2] * rest + at[B] * a;
    ink[k + 3] = ink[k + 3] * rest + a;
  }

  private finish(): void {
    const { ink, pixels, w } = this, [x0, y0, x1, y1] = this.box;
    for (let y = y0; y < y1; y++) {
      for (let k = (y * w + x0) * 4, end = (y * w + x1) * 4; k < end; k += 4) {
        const a = ink[k + 3];
        if (a < 0.002) continue;
        const by = 255 / a;
        pixels[k] = ink[k] * by;
        pixels[k + 1] = ink[k + 1] * by;
        pixels[k + 2] = ink[k + 2] * by;
        pixels[k + 3] = a * 255;
      }
    }
  }

  // ── Colour ────────────────────────────────────────────────────────────────────────────────────

  /** What only depends on how far down the sheet a place is: the body's own colours, and a hologram's lines. */
  private rows(): void {
    const { h, unit } = this, { tint, holo } = this.s.paint;
    if (this.tints.length !== h * 6) this.tints = new Float32Array(h * 6);
    if (this.bands.length !== h * 2) this.bands = new Float32Array(h * 2);
    const { tints, bands } = this;
    const put = (y: number, out: number): void => {
      const a = smooth(-0.42, -0.2, y), b = smooth(-0.2, 0.03, y), c = smooth(0.03, 1.7, y);
      for (let k = 0; k < 3; k++) tints[out + k] = mix(mix(mix(tint[0][k], tint[1][k], a), tint[2][k], b), tint[3][k], c);
    };
    const period = Math.max(0.03, 5 / unit), t = this.s.pose.cloud;
    for (let row = 0; row < h; row++) {
      const y = (row + 0.5 - this.a.l.y) / unit;
      put(y, row * 6);
      // The body's colours begin at the throat, so a hand held up beside the head stays the colour of its arm.
      put(Math.max(y, 0.03), row * 6 + 3);
      if (holo > 0) {
        bands[row * 2] = 0.5 + 0.5 * Math.sin(6.2832 * (y / period - t * 0.5));
        const f = y * 0.42 - t * 0.08;
        bands[row * 2 + 1] = clamp01(1 - Math.abs(f - Math.floor(f) - 0.5) * 14);
      }
    }
  }

  /** The Lens cloud as this look shows it, on a grid: on dark glass its light, on frosted glass its hue and how much of it. */
  private billow(): void {
    const { paint, light } = this.s, { cloud, l } = this.a;
    if (paint.nebula <= 0) return;
    const step = mix(CLOUD_STEP[0], CLOUD_STEP[1], this.a.full), [left, top, right, bottom] = this.figure.reach();
    this.cloudStep = step;
    this.cloudX = Math.max(-l.x / l.unit - 0.1, left);
    this.cloudY = Math.max(-l.y / l.unit - 0.1, top);
    this.cloudW = Math.max(2, Math.ceil((Math.min((this.w - l.x) / l.unit + 0.1, right) - this.cloudX) / step) + 2);
    this.cloudH = Math.max(2, Math.ceil((Math.min((this.h - l.y) / l.unit + 0.1, bottom) - this.cloudY) / step) + 2);
    const size = this.cloudW * this.cloudH * 4;
    if (this.cloud.length < size) this.cloud = new Float32Array(size);
    const out = this.cloud, c = [0, 0, 0];
    for (let j = 0, k = 0; j < this.cloudH; j++) {
      for (let i = 0; i < this.cloudW; i++, k += 4) {
        const u = (this.cloudX + i * step - cloud.x) / cloud.rx, v = (this.cloudY + j * step - cloud.y) / cloud.ry;
        this.cloudIn(u, v);
        // How far past the edge of the lens a place is: 1 for a hand held up, which would leave the cloud behind.
        const beyond = smooth(0.8, 1.25, Math.sqrt(u * u + v * v));
        if (light) {
          const most = Math.max(peak(at[HUE], at[HUE + 1], at[HUE + 2]), 0.001), kept = mix(Math.max(0.3, cloud.kept), 0.85, beyond);
          for (let n = 0; n < 3; n++) out[k + n] = clamp01(at[HUE + n] / most);
          out[k + 3] = clamp01(Math.max(at[COVERS], kept) * cloud.bright) * 0.92 * paint.nebula;
          continue;
        }
        // Where every hue overlaps, light on light washes out to grey: lean on the averaged colour there.
        const strong = peak(at[C], at[C + 1], at[C + 2]);
        for (let n = 0; n < 3; n++) c[n] = mix(at[C + n], at[HUE + n] * strong, 0.45) * cloud.bright;
        const grey = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2], kept = mix(cloud.kept, Math.max(cloud.kept, 0.8), beyond);
        for (let n = 0; n < 3; n++) out[k + n] = Math.max(mix(grey, c[n], 1.3), at[HUE + n] * kept, 0) * paint.nebula;
      }
    }
  }

  /** The cloud at a place in its lens (shaders.ts cloudAt): its light, and beside it the cloud as one colour. */
  private cloudIn(u: number, v: number): void {
    let r = 0, g = 0, b = 0, hr = 0, hg = 0, hb = 0, total = 0, clear = 1;
    for (const blob of this.a.cloud.blobs) {
      const dx = (u - blob.x) / blob.reach, dy = (v - blob.y) / blob.reach, r2 = dx * dx + dy * dy;
      const k = Math.exp(-r2 * 2.4) * 0.82, share = Math.exp(-r2 * 0.95), c = blob.colour;
      r = 1 - (1 - r) * (1 - c[0] * k);
      g = 1 - (1 - g) * (1 - c[1] * k);
      b = 1 - (1 - b) * (1 - c[2] * k);
      hr += c[0] * share;
      hg += c[1] * share;
      hb += c[2] * share;
      total += share;
      clear *= 1 - share * 0.9;
    }
    const by = 1 / Math.max(total, 0.0001);
    at[C] = r;
    at[C + 1] = g;
    at[C + 2] = b;
    at[HUE] = hr * by;
    at[HUE + 1] = hg * by;
    at[HUE + 2] = hb * by;
    at[COVERS] = 1 - clear;
  }

  /** The stars: in some cells one, where it is, how small, and how bright it is just now. */
  private sprinkle(): void {
    const { paint, pose, light } = this.s, { l } = this.a;
    this.starsW = 0;
    if (light || paint.stars <= 0 || paint.nebula <= 0) return;
    const [left, top, right, bottom] = this.figure.reach();
    this.starsX = Math.floor(Math.max(-l.x / l.unit, left) / STAR_CELL);
    this.starsY = Math.floor(Math.max(-l.y / l.unit, top) / STAR_CELL);
    this.starsW = Math.max(0, Math.ceil(Math.min((this.w - l.x) / l.unit, right) / STAR_CELL) - this.starsX + 1);
    this.starsH = Math.max(0, Math.ceil(Math.min((this.h - l.y) / l.unit, bottom) / STAR_CELL) - this.starsY + 1);
    if (this.stars.length < this.starsW * this.starsH * 4) this.stars = new Float32Array(this.starsW * this.starsH * 4);
    const { stars } = this;
    for (let j = 0, k = 0; j < this.starsH; j++) {
      for (let i = 0; i < this.starsW; i++, k += 4) {
        const cx = i + this.starsX, cy = j + this.starsY, h = hash(cx, cy);
        stars[k + 3] = 0;
        if (h > 0.4) continue;
        stars[k] = (cx + 0.5 + (hash(cx + 7.1, cy + 7.1) - 0.5) * 0.7) * STAR_CELL;
        stars[k + 1] = (cy + 0.5 + (hash(cx + 13.7, cy + 13.7) - 0.5) * 0.7) * STAR_CELL;
        // A star thinner than a pixel is drawn as wide as one and fainter, or it would come and go as the figure moves.
        const own = mix(0.0022, 0.0046, hash(cx + 3.3, cy + 3.3)), size = Math.max(own, 0.6 * this.px);
        stars[k + 2] = 1 / (size * size);
        stars[k + 3] = (0.62 + 0.38 * Math.sin(pose.cloud * (0.35 + h * 2.2) + h * 40)) * paint.stars * 0.85 * paint.nebula * Math.min(1, 1.5 * (own / size) ** 2);
      }
    }
  }

  private starAt(): number {
    const x = at[X], y = at[Y], i = (x / STAR_CELL - this.starsX) | 0, j = (y / STAR_CELL - this.starsY) | 0;
    if (i >= this.starsW || j >= this.starsH || i < 0 || j < 0) return 0;
    const { stars } = this, k = (j * this.starsW + i) * 4, bright = stars[k + 3];
    if (bright === 0) return 0;
    const dx = x - stars[k], dy = y - stars[k + 1], r = (dx * dx + dy * dy) * stars[k + 2];
    return r > 7 ? 0 : bright * Math.exp(-r);
  }

  /** The paint of shaders.ts, for one place: from where it is and how it faces to its colour and how solid it is. */
  private paint(row: number, head: boolean): void {
    const { paint, light } = this.s, { tints } = this, t = row * 6 + (head ? 0 : 3);
    const facing = at[FACING], nx = at[NX], ny = at[NY], nz = at[NZ];
    let r = tints[t], g = tints[t + 1], b = tints[t + 2];
    // Its own colour there, before any light or shade.
    let skin0 = r, skin1 = g, skin2 = b;
    if (paint.nebula > 0) {
      let inner = facing >= 0.62 ? 1 : smooth(0, 0.62, facing);
      if (head && ny < 0.1) inner = mix(inner, 1, 0.55 * smooth(0.1, -0.7, ny));
      // Glass bends what is inside it more near its edge.
      const off = 0.05 * (1 - facing), c = this.cloud, wide = this.cloudW;
      const u = Math.min(Math.max((at[X] - nx * off - this.cloudX) / this.cloudStep, 0), wide - 1.001);
      const v = Math.min(Math.max((at[Y] + ny * off - this.cloudY) / this.cloudStep, 0), this.cloudH - 1.001);
      const i = u | 0, j = v | 0, fu = u - i, fv = v - j, p = (j * wide + i) * 4, q = p + wide * 4;
      const k0 = (1 - fu) * (1 - fv), k1 = fu * (1 - fv), k2 = (1 - fu) * fv, k3 = fu * fv;
      const c0 = c[p] * k0 + c[p + 4] * k1 + c[q] * k2 + c[q + 4] * k3;
      const c1 = c[p + 1] * k0 + c[p + 5] * k1 + c[q + 1] * k2 + c[q + 5] * k3;
      const c2 = c[p + 2] * k0 + c[p + 6] * k1 + c[q + 2] * k2 + c[q + 6] * k3;
      if (light) {
        // Frosted glass: the cloud tints the white, it never darkens it.
        const k = c[p + 3] * k0 + c[p + 7] * k1 + c[q + 3] * k2 + c[q + 7] * k3;
        skin0 = r = mix(r, c0, k);
        skin1 = g = mix(g, c1, k);
        skin2 = b = mix(b, c2, k);
      } else {
        // Dark glass: the cloud floats inside and dims towards the skin.
        const well = mix(0.14, 1, inner), star = this.starsW > 0 ? this.starAt() : 0;
        skin0 = 1 - (1 - r) * (1 - clamp01(c0));
        skin1 = 1 - (1 - g) * (1 - clamp01(c1));
        skin2 = 1 - (1 - b) * (1 - clamp01(c2));
        r = 1 - (1 - r) * (1 - clamp01((c0 + star) * well));
        g = 1 - (1 - g) * (1 - clamp01((c1 + star) * well));
        b = 1 - (1 - b) * (1 - clamp01((c2 + star) * well));
      }
    }
    if (paint.chrome > 0) {
      const up = ny - 0.26 * nx + 0.14, sky = smooth(0, 1, up), ground = smooth(-0.1, -1, up), over = smooth(-0.95, 0.7, up);
      const bounce = 0.3 * smooth(-0.6, -0.98, up), [t0, t1, t2, t3] = paint.tint;
      const metal = (k: number): number => mix(mix(mix(t2[k], t3[k], ground), mix(t1[k], t0[k], sky), over), t1[k] * 0.82, bounce);
      r = mix(r, metal(0), paint.chrome);
      g = mix(g, metal(1), paint.chrome);
      b = mix(b, metal(2), paint.chrome);
    }
    // Soft light from the upper left, and the shine of a glossy look.
    let lambert = Math.min(Math.max(nx * LX + ny * LY + nz * LZ, -0.4), 1);
    if (this.cel) {
      lambert = flatLight(lambert);
      if (this.pencil) {
        const k = pencilled(at[X], at[Y], this.stroke, lambert, this.beat, light), on = light ? PAPER : BOARD;
        r = mix(on, r, k);
        g = mix(on, g, k);
        b = mix(on, b, k);
      }
      lambert *= 0.77;
    }
    if (this.shade > 0) {
      const k = mix(1, 0.6 + 0.52 * lambert, this.shade);
      r *= k;
      g *= k;
      b *= k;
    }
    if (paint.gloss > 0 && (head || !this.cel)) {
      const up = nx * SX + ny * SY + nz * SZ;
      if (up > 0.8) {
        const k = (this.cel ? smooth(0.5, 0.56, pow26(up)) : pow26(up)) * paint.gloss * (light ? 0.3 : 0.5);
        r += k;
        g += k;
        b += k;
      }
    }
    // The rim: the edge catches the light, most on the side the light comes from (rim.ts).
    const { rim } = paint, edge = rimAt(at[INSIDE], this.unit) * paint.rimStrength;
    if (edge > 0.004) {
      const flat = Math.sqrt(nx * nx + ny * ny) || 1, dim = 1 - RIM_LIGHTER;
      const k = clamp01(edge * (0.36 + 0.64 * smooth(-0.4, 0.9, (nx * LX + ny * LY) / (flat * LIT_SIDE))) * RIM_KEPT);
      r = mix(r, mix(rim[0], 1 - (1 - skin0) * dim, RIM_OWN), k);
      g = mix(g, mix(rim[1], 1 - (1 - skin1) * dim, RIM_OWN), k);
      b = mix(b, mix(rim[2], 1 - (1 - skin2) * dim, RIM_OWN), k);
    }
    let keeps = 1;
    if (paint.holo > 0) {
      const scan = this.bands[row * 2], band = this.bands[row * 2 + 1], dim = 0.74 + 0.4 * scan, more = 0.3 * band;
      r = mix(r, r * dim + rim[0] * more, paint.holo);
      g = mix(g, g * dim + rim[1] * more, paint.holo);
      b = mix(b, b * dim + rim[2] * more, paint.holo);
      keeps = mix(1, clamp01(0.3 + 0.7 * Math.pow(1 - facing, 1.6) + 0.1 * scan + 0.2 * band), paint.holo);
    }
    if (paint.line > 0) {
      const drawn = Math.min(paint.line, 1), stroke = 1 - smooth(-0.5, 0.5, (at[INSIDE] - this.lineHere) / lineSoft(this.unit));
      r = mix(r, rim[0], stroke * drawn);
      g = mix(g, rim[1], stroke * drawn);
      b = mix(b, rim[2], stroke * drawn);
      keeps = mix(keeps, Math.max(stroke, paint.line > 1 ? 1 : 0.085), drawn);
    }
    at[R] = r;
    at[G] = g;
    at[B] = b;
    at[SOLID] = (facing >= this.soft ? 1 : smooth(0, this.soft, facing)) * this.here;
    at[KEEPS] = keeps;
  }

  /** How wide the line is at the place being painted (shaders.ts lineWide). */
  private ruled(): void {
    const { beat } = this;
    if (this.pencil) this.lineHere = this.line * (1 + UNEVEN * wave(at[X] * 27 + beat * 3.1) * wave(at[Y] * 33 - beat * 1.3));
  }

  // ── The figure ────────────────────────────────────────────────────────────────────────────────

  /** The pool of light (or shadow) under the feet. */
  private floor(): void {
    const { paint } = this.s, { at: rig, floor, full, l } = this.a;
    if (floor <= 0 || full <= 0.01) return;
    const [gx, gy, half, high] = rig.ground, wide = half * (1 - 0.3 * high), tall = 0.055 * (1 - 0.3 * high);
    const most = floor * full * (1 - 0.45 * high) * this.here;
    const x0 = Math.max(0, Math.floor(l.x + (gx - wide * 2) * l.unit)), x1 = Math.min(this.w, Math.ceil(l.x + (gx + wide * 2) * l.unit));
    const y0 = Math.max(0, Math.floor(l.y + (gy - tall * 2) * l.unit)), y1 = Math.min(this.h, Math.ceil(l.y + (gy + tall * 2) * l.unit));
    if (x1 <= x0 || y1 <= y0) return;
    this.reached(x0, y0, x1, y1);
    at[KEEPS] = 1;
    for (let k = 0; k < 3; k++) at[R + k] = paint.floor[k];
    for (let y = y0; y < y1; y++) {
      const v = ((y + 0.5 - l.y) * this.px - gy) / tall, down = Math.exp(-v * v * 1.5) * most;
      for (let x = x0; x < x1; x++) {
        const u = ((x + 0.5 - l.x) * this.px - gx) / wide, pool = down * Math.exp(-u * u * 1.5), a = this.cel ? most * smooth(0.36, 0.42, pool / most) : pool;
        if (a > 0.002) this.lay(y * this.w + x, a);
      }
    }
  }

  private body(): void {
    const f = this.figure, { bodyTurn } = this.s.pose, [x0, , x1, y1] = f.reach();
    this.field("body", x0, f.top, x1, y1, (x, y) => f.at(x, y));
    // Turned, one arm lies in front of the body and would be lost against it: it is gone over again.
    const side = smooth(0.3, 0.75, Math.abs(Math.sin(bodyTurn)));
    this.thrown[0] = this.thrown[1] = 0;
    if (side > 0.01) this.arm(Math.sin(bodyTurn) > 0 ? 0 : 1, "arm", side);
  }

  /** Close in, the figure melts away below the shoulders (shaders.ts goneAt). */
  private shows(): number {
    const gone = 1 - this.a.full;
    if (gone <= 0) return 1;
    const f = this.figure, far = at[X] - f.shoulderX, melts = smooth(0.22, 0.45, at[Y] - f.drop + 0.9 * far * far);
    return 1 - (this.sharp ? (melts >= 0.4 ? 1 : 0) : melts) * gone;
  }

  /** One place on the figure: a soft slab that turns away from the viewer only close to its outline (shaders.ts soft). */
  private flesh(row: number, col: number, arm: boolean): void {
    const cover = clamp01(0.5 - at[EDGE] * this.unit * (this.sharp ? 10 : 1));
    if (cover <= 0.002) return;
    let shape = cover * this.shows();
    // How much of what is behind an arm it lies against: its edge there is no edge of the figure.
    let within = 0;
    if (arm) {
      const there = smooth(0.01, -0.01, at[BEHIND]), clear = Math.min(at[BEFORE] * 4, 1), { solidity } = this;
      within = there * mix(1 - clear, 1, solidity);
      shape *= this.armShows * (this.armWhole ? mix(there * clear, 1, solidity) : 1);
    } else {
      // The top of the neck is behind the jaw: it fades there, unless an arm is the nearest part. The line round it reaches further out than the arm does.
      const under = at[Y] - this.figure.neckY;
      if (under < 0.1) shape *= Math.max(smooth(0.02, 0.1, under), 1 - smooth(0, 0.03, at[ARM]));
    }
    if (shape <= 0.002) return;
    // A mirror and flat colour turn sooner: one to show anything, the other for a wide band of shade.
    const { chrome } = this.s.paint, { cel } = this, deep = cel ? 1 : chrome, turn = clamp01(-at[LIT] / (0.042 + 0.058 * deep));
    let facing = Math.sqrt(turn);
    if (chrome > 0) facing = mix(facing, Math.sin(1.5708 * turn), chrome);
    if (facing < 0.75 * within) facing = 0.75 * within;
    let nx = 0, ny = 0, nz = 1;
    if (facing < 1) {
      const sx = at[DX], sy = at[DY], len = Math.sqrt(sx * sx + sy * sy) || 0.000001;
      // Along the middle of a thin part its two sides meet: a mirror would show a crease there and flat colour a row of dots, so its slope fades out.
      const rounded = chrome > 0 ? mix(1, Math.min(len, 1), chrome) : cel ? Math.min(1.4 * len, 1) : 1;
      const lean = (Math.sqrt(1 - facing * facing) * rounded * (0.55 + 0.25 * deep)) / len;
      nx = sx * lean;
      ny = -sy * lean;
      nz = facing + (cel ? 0 : 0.3);
      const k = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= k;
      ny *= k;
      nz *= k;
    }
    // A look that is only a line is as clear at its edge as anywhere: the light has no say there.
    at[FACING] = this.line > 0 ? 1 : facing;
    at[NX] = nx;
    at[NY] = ny;
    at[NZ] = nz;
    if (this.line > 0) {
      this.ruled();
      // 1 on the line round the figure, or round an arm well in front of it, and 0 on what it goes round (shaders.ts ROUND_PARTS).
      const on = clamp01((this.lineHere + (arm ? at[LIT] - this.lineOut : at[EDGE])) * this.unit) * (1 - within);
      at[INSIDE] = this.lineHere + (0.5 - on) * lineSoft(this.unit);
    } else at[INSIDE] = mix(Math.max(arm ? -at[LIT] : -at[EDGE], 0), 1, within);
    this.paint(row, false);
    this.lay(row * this.w + col, at[SOLID] * shape);
  }

  /** The shadow an arm throws on the body behind it (rim.ts): darker, and no more solid. */
  private darken(pixel: number): void {
    const { ink } = this, k = pixel * 4, a = ink[k + 3];
    if (a <= 0.002) return;
    let dark = Math.exp(-Math.max(at[EDGE], 0) / THROWN.far) * smooth(0.01, -0.01, at[BEHIND]) * at[BEFORE] * this.armShows * this.shows();
    // In flat colour it is flat as well.
    if (this.cel) dark = dark >= 0.5 ? 1.5 : 0;
    if (dark <= 0.004) return;
    for (let n = k; n < k + 3; n++) ink[n] *= 1 - THROWN.dark * dark;
  }

  /**
   * One arm, over what is drawn so far: the soft shadow it throws on the body behind it, then the
   * `part` of it that is asked for.
   */
  private arm(i: number, part: ArmPart, show: number): void {
    const f = this.figure, whole = part === "arm", joints = whole ? [0, 1, 2] : part === "hand" ? [2] : [1, 2], room = 0.22;
    const xs = [...joints.map((k) => f.x[i * 3 + k]), f.x[12 + i]], ys = [...joints.map((k) => f.y[i * 3 + k]), f.y[12 + i]];
    const x0 = Math.min(...xs) - room, x1 = Math.max(...xs) + room, y0 = Math.min(...ys) - room, y1 = Math.max(...ys) + room;
    const ask = (x: number, y: number): void => f.inFront(x, y, i, part);
    this.armWhole = whole;
    this.armShows = show * (1 - this.thrown[i]) * this.solidity;
    if (this.armShows > 0.01) this.field("shadow", x0, y0, x1, y1, ask, 3.5 * THROWN.far);
    if (whole) this.thrown[i] = show;
    this.armShows = show;
    this.field("arm", x0, y0, x1, y1, ask);
  }

  /** A hand that has come in front of the face, and the arm whose hand holds something: that is never in front of it. Of two that hold it, only the hands are. */
  private hands(after: boolean, holding: boolean): void {
    const [left, right] = this.a.at.front;
    if (holding && this.s.held?.hold?.both) {
      for (const i of [0, 1]) this.arm(i, "hand", 1);
      return;
    }
    if (holding || left > 0.004) this.arm(0, "lower", holding ? 1 : left);
    // From the side only the hand that holds something: the other is beyond the head.
    if (after && right > 0.004) this.arm(1, "lower", right);
  }

  /**
   * Walks a part of the figure and paints it, or throws its shadow. `ask` puts how far a place is from
   * the outline in the figure's `edge`, `lit` and what goes with them. It is asked on a grid a few pixels wide, only
   * where the figure is, and every pixel in between is read off the grid. `reach` is how far outside the
   * outline there is still something to do.
   */
  private field(doing: Doing, bx0: number, by0: number, bx1: number, by1: number, ask: (x: number, y: number) => void, reach = 0): void {
    const { l } = this.a, { w, h, unit, px } = this, f = this.figure;
    const X0 = Math.max(0, Math.floor(l.x + bx0 * unit)), Y0 = Math.max(0, Math.floor(l.y + by0 * unit));
    const X1 = Math.min(w, Math.ceil(l.x + bx1 * unit)), Y1 = Math.min(h, Math.ceil(l.y + by1 * unit));
    if (X1 <= X0 || Y1 <= Y0) return;
    this.reached(X0, Y0, X1, Y1);
    const g = Math.min(10, Math.max(unit < 70 ? 2 : 3, Math.round(0.019 * unit)));
    const bw = Math.ceil((X1 - X0) / (g * BLOCK)), bh = Math.ceil((Y1 - Y0) / (g * BLOCK));
    // Node (i, j) is one step up and left of the first pixel's, so every cell has a neighbour each way.
    const nw = bw * BLOCK + 3, nh = bh * BLOCK + 3, nodes = nw * nh;
    if (this.gEdge.length < nodes) {
      this.gThere = new Uint8Array(nodes);
      for (const k of ["gEdge", "gLit", "gArm", "gBehind", "gBefore", "gSlopeX", "gSlopeY"] as const) this[k] = new Float32Array(nodes);
    }
    if (this.gBlock.length < bw * bh) this.gBlock = new Uint8Array(bw * bh);
    const { gEdge, gLit, gArm, gBehind, gBefore, gSlopeX, gSlopeY, gThere, gBlock } = this;
    gThere.fill(0, 0, nodes);
    const ox = (X0 - l.x) * px, oy = (Y0 - l.y) * px, step = g * px, shadow = doing === "shadow";
    // 1. Which blocks have any of it: one question each, at the middle.
    const across = step * BLOCK, near = (across * Math.SQRT2) / 2 + 2 * px + reach;
    for (let j = 0; j < bh; j++) {
      for (let i = 0; i < bw; i++) {
        ask(ox + (i + 0.5) * across, oy + (j + 0.5) * across);
        const there = f.edge < near + this.lineOut;
        gBlock[j * bw + i] = there ? 1 : 0;
        if (!there) continue;
        for (let n = j * BLOCK; n <= (j + 1) * BLOCK + 2; n++) gThere.fill(1, n * nw + i * BLOCK, n * nw + (i + 1) * BLOCK + 3);
      }
    }
    // 2. The grid itself, there, and how it slopes.
    for (let j = 0, n = 0; j < nh; j++) {
      for (let i = 0; i < nw; i++, n++) {
        if (gThere[n] === 0) continue;
        ask(ox + (i - 1) * step, oy + (j - 1) * step);
        gEdge[n] = f.edge;
        gLit[n] = f.lit;
        if (doing === "body") gArm[n] = f.arm;
        else {
          gBehind[n] = f.behind;
          gBefore[n] = f.before;
        }
      }
    }
    if (!shadow) {
      for (let j = 1; j < nh - 1; j++) {
        for (let i = 1, n = j * nw + 1; i < nw - 1; i++, n++) {
          if (gThere[n] === 0) continue;
          const here = gLit[n], e = gThere[n + 1] ? gLit[n + 1] : here, v = gThere[n - 1] ? gLit[n - 1] : here;
          const s = gThere[n + nw] ? gLit[n + nw] : here, t = gThere[n - nw] ? gLit[n - nw] : here;
          gSlopeX[n] = ((e - v) * 0.5) / step;
          gSlopeY[n] = ((s - t) * 0.5) / step;
        }
      }
    }
    // 3. Every pixel in between.
    const most = reach + 1.2 * px;
    for (let j = 0; j < bh * BLOCK && Y0 + j * g < Y1; j++) {
      for (let i = 0; i < bw * BLOCK && X0 + i * g < X1; i++) {
        if (gBlock[(j >> 2) * bw + (i >> 2)] === 0) continue;
        const n = (j + 1) * nw + i + 1;
        if (Math.min(gEdge[n], gEdge[n + 1], gEdge[n + nw], gEdge[n + nw + 1]) - this.lineOut <= most) this.cell(X0 + i * g, Y0 + j * g, g, n, nw, X1, Y1, most, doing);
      }
    }
  }

  /** One cell of the grid: every pixel in it, read off its four corners. */
  private cell(col0: number, row0: number, g: number, n: number, nw: number, right: number, bottom: number, most: number, doing: Doing): void {
    const { gEdge, gLit, gArm, gSlopeX, gSlopeY, px, lineOut } = this, { l } = this.a, m = n + nw;
    const e0 = gEdge[n], e1 = gEdge[n + 1], e2 = gEdge[m], e3 = gEdge[m + 1], l0 = gLit[n], l1 = gLit[n + 1], l2 = gLit[m], l3 = gLit[m + 1];
    // For the body how much further off the nearest arm is than the body is, for an arm how far what is behind it.
    const body = doing === "body", far = body ? gArm : this.gBehind, slot = body ? ARM : BEHIND, { gBefore } = this;
    const a0 = far[n], a1 = far[n + 1], a2 = far[m], a3 = far[m + 1], b0 = gBefore[n], b1 = gBefore[n + 1], b2 = gBefore[m], b3 = gBefore[m + 1];
    const x0 = gSlopeX[n], x1 = gSlopeX[n + 1], x2 = gSlopeX[m], x3 = gSlopeX[m + 1], y0 = gSlopeY[n], y1 = gSlopeY[n + 1], y2 = gSlopeY[m], y3 = gSlopeY[m + 1];
    const last = Math.min(row0 + g, bottom), end = Math.min(col0 + g, right);
    // How fast the distance grows there: where parts melt it is less than it says it is (shaders.ts growing).
    const grows = Math.min(Math.max((Math.hypot(e1 - e0 + e3 - e2, e2 - e0 + e3 - e1) * 0.5) / (g * px), 0.4), 1.5);
    for (let row = row0; row < last; row++) {
      const fv = (row - row0 + 0.5) / g;
      at[Y] = (row + 0.5 - l.y) * px;
      for (let col = col0; col < end; col++) {
        const fu = (col - col0 + 0.5) / g, k3 = fu * fv, k1 = fu - k3, k2 = fv - k3, k0 = 1 - fu - k2;
        const away = e0 * k0 + e1 * k1 + e2 * k2 + e3 * k3, edge = away / grows - lineOut;
        if (edge > most) continue;
        at[X] = (col + 0.5 - l.x) * px;
        at[EDGE] = edge;
        at[slot] = a0 * k0 + a1 * k1 + a2 * k2 + a3 * k3 - (body ? away : 0);
        if (!body) at[BEFORE] = b0 * k0 + b1 * k1 + b2 * k2 + b3 * k3;
        if (doing === "shadow") {
          this.darken(row * this.w + col);
          continue;
        }
        at[LIT] = l0 * k0 + l1 * k1 + l2 * k2 + l3 * k3;
        at[DX] = x0 * k0 + x1 * k1 + x2 * k2 + x3 * k3;
        at[DY] = y0 * k0 + y1 * k1 + y2 * k2 + y3 * k3;
        this.flesh(row, col, doing === "arm");
      }
    }
  }

  // ── The head, the hair, and what is worn ──────────────────────────────────────────────────────

  /**
   * A mesh's corners as the viewer sees them: where on the sheet and how near, then which way each
   * faces and how much of that is towards the viewer (under 0 from behind). `each` hears of every
   * corner with where it is in the viewer's space.
   */
  private place(mesh: MeshData, see: Mat4, turn: Mat4, bend: Float32Array, each?: (i: number, x: number, y: number, z: number) => void, floor = NO_FLOOR): void {
    const p = mesh.positions, q = mesh.normals, kind = each ? mesh.extra : undefined, count = p.length / 3, { w, h } = this, away = this.nearer * NEARER;
    if (this.vx.length < count) {
      for (const k of ["vx", "vy", "vz", "vnx", "vny", "vnz", "vf", "vs"] as const) this[k] = new Float32Array(count);
      this.lit = new Float32Array(count * LIT_BY);
    }
    this.mesh = mesh;
    const { vx, vy, vz, vnx, vny, vnz, vf, vs } = this, t = this.s.pose.cloud, thin = each ? mesh.thin : undefined;
    // How many pixels a mesh's own unit is, for its strings and wires.
    const size = (Math.hypot(see[0], see[4], see[8]) * 0.5 * w) / see[15];
    const [hx, hy, hz, hw, tx, ty, tz, tw] = bend, stiff = hx === 0 && hy === 0 && hz === 0 && hw === 0;
    for (let i = 0, k = 0; i < count; i++, k += 3) {
      let x = p[k], y = p[k + 1], z = p[k + 2], nx = q[k], ny = q[k + 1], nz = q[k + 2];
      if (!stiff) {
        // What hangs loose bends (shaders.ts LOOSE).
        const far = Math.min(Math.max(hx * x + hy * y + hz * z + hw, 0), 1.3), loose = (1.25 * far * far) / (far + 0.25);
        if (loose > 0) {
          const c = Math.cos(tw * loose), s = Math.sin(tw * loose), rx = c * x + s * z, rnx = c * nx + s * nz;
          z = c * z - s * x + tz * loose;
          x = rx + tx * loose;
          y += ty * loose;
          nz = c * nz - s * nx;
          nx = rnx;
        }
      }
      // Steam winds as it rises.
      if (kind && kind[i] === SLOT.mist) x += 0.007 * Math.sin(p[k + 1] * 46 - t * 1.9 + p[k] * 60);
      // Cloth that has come to the floor lies there (WEAR_VERTEX).
      const left = floor - y;
      if (left > 0) {
        const lies = Math.min(left * 25, 1);
        x *= 1 - LYING.drawnIn * left;
        y = floor + LYING.high * Math.min(left * 10, 1) * Math.max(Math.cos(x * LYING.across), 0);
        z -= LYING.behind * left;
        nx *= 1 - lies;
        ny += (1 - ny) * lies;
        nz *= 1 - lies;
      }
      const over = 1 / (see[3] * x + see[7] * y + see[11] * z + see[15]);
      vx[i] = ((see[0] * x + see[4] * y + see[8] * z + see[12]) * over * 0.5 + 0.5) * w;
      vy[i] = (0.5 - (see[1] * x + see[5] * y + see[9] * z + see[13]) * over * 0.5) * h;
      vz[i] = (see[2] * x + see[6] * y + see[10] * z + see[14]) * over - away;
      const sx = turn[0] * x + turn[4] * y + turn[8] * z + turn[12], sy = turn[1] * x + turn[5] * y + turn[9] * z + turn[13], sz = turn[2] * x + turn[6] * y + turn[10] * z + turn[14];
      const mx = turn[0] * nx + turn[4] * ny + turn[8] * nz, my = turn[1] * nx + turn[5] * ny + turn[9] * nz, mz = turn[2] * nx + turn[6] * ny + turn[10] * nz;
      const by = 1 / (Math.sqrt(mx * mx + my * my + mz * mz) || 1);
      vnx[i] = mx * by;
      vny[i] = my * by;
      vnz[i] = mz * by;
      vf[i] = (-(mx * sx + my * sy + mz * sz) * by) / (Math.sqrt(sx * sx + sy * sy + sz * sz) || 1);
      if (!each) continue;
      vs[i] = 1;
      if (thin && thin[i] > 0 && thin[i] * size < WIRE) {
        // A string or the wire of a pair of glasses is thinner than a pixel, and would come and go along
        // its way: it is drawn as wide as one, and as much fainter. In big squares it is one square wide.
        const more = WIRE - thin[i] * size;
        if (!this.sharp) vs[i] = (thin[i] * size) / WIRE;
        vx[i] += vnx[i] * more;
        vy[i] -= vny[i] * more;
      }
      each(i, sx, sy, sz);
    }
  }

  /** Draws the head, or hair: painted pixel by pixel, as the figure is. `side` is which side of its faces. */
  private solid(meshes: readonly MeshData[], isHair: boolean, side: "outside" | "inside", loose?: Loose): void {
    const { a } = this;
    this.isHair = isHair;
    this.ball = 0.16 * a.rig.size;
    for (const mesh of meshes) {
      this.place(mesh, a.see, a.turn, bendOf(loose, a.turn, a.trailing));
      if (isHair) this.streak = this.streaksOf(mesh);
      const { vx, vy } = this, index = mesh.indices, way = side === "outside" ? -1 : 1;
      for (let t = 0; t < index.length; t += 3) {
        const i = index[t], j = index[t + 1], k = index[t + 2];
        // Down is + on the sheet, so a side turned to the viewer goes round the other way.
        const area = (vx[j] - vx[i]) * (vy[k] - vy[i]) - (vx[k] - vx[i]) * (vy[j] - vy[i]);
        if (area * way > 1e-6) this.skin(i, j, k, area);
      }
    }
  }

  /** One triangle of the head or the hair. */
  private skin(i: number, j: number, k: number, area: number): void {
    const { vx, vy, vz, vnx, vny, vnz, vf, depth, w, isHair, px, mesh } = this, cover = isHair ? mesh.extra : undefined;
    const c0 = cover ? cover[i] : 1, cu = cover ? cover[j] - c0 : 0, cv = cover ? cover[k] - c0 : 0;
    if (cover && c0 < 0.44 && c0 + cu < 0.44 && c0 + cv < 0.44) return;
    const x0 = vx[i], y0 = vy[i], x1 = vx[j], y1 = vy[j], x2 = vx[k], y2 = vy[k];
    const left = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), right = Math.min(w - 1, Math.floor(Math.max(x0, x1, x2) - 0.5));
    const top = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), bottom = Math.min(this.h - 1, Math.floor(Math.max(y0, y1, y2) - 0.5));
    if (left > right || top > bottom) return;
    this.reached(left, top, right + 1, bottom + 1);
    const inv = 1 / area, ax = (y2 - y0) * inv, ay = (x0 - x2) * inv, bx = (y0 - y1) * inv, by = (x1 - x0) * inv;
    const z0 = vz[i], zu = vz[j] - z0, zv = vz[k] - z0, f0 = vf[i], fu = vf[j] - f0, fv = vf[k] - f0;
    const n0 = vnx[i], nu = vnx[j] - n0, nv = vnx[k] - n0, m0 = vny[i], mu = vny[j] - m0, mv = vny[k] - m0, o0 = vnz[i], ou = vnz[j] - o0, ov = vnz[k] - o0;
    // How fast the hair's own edge goes by from pixel to pixel: it is drawn as a soft line that wide.
    const soften = cover ? (Math.abs(cu * ax + cv * bx) + Math.abs(cu * ay + cv * by)) * (this.sharp ? 0.1 : 1) + 0.0001 : 0;
    const { l } = this.a;
    for (let row = top; row <= bottom; row++) {
      let u = (left + 0.5 - x0) * ax + (row + 0.5 - y0) * ay, v = (left + 0.5 - x0) * bx + (row + 0.5 - y0) * by;
      for (let col = left; col <= right; col++, u += ax, v += bx) {
        if (u < 0 || v < 0 || u + v > 1) continue;
        const pixel = row * w + col, z = z0 + u * zu + v * zv;
        if (z > depth[pixel]) continue;
        let there = 1;
        if (cover) {
          there = smooth(0.5 - soften, 0.5 + soften, c0 + u * cu + v * cv);
          if (there < 0.004) continue;
        }
        depth[pixel] = z;
        const nx = n0 + u * nu + v * nv, ny = m0 + u * mu + v * mv, nz = o0 + u * ou + v * ov, seen = f0 + u * fu + v * fv;
        // Hair is seen from both sides: light whichever is being looked at.
        const len = (isHair && seen < 0 ? -1 : 1) / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
        const facing = Math.min(Math.max(seen * len, 0), 1);
        at[X] = (col + 0.5 - l.x) * px;
        at[Y] = (row + 0.5 - l.y) * px;
        at[FACING] = facing;
        at[NX] = nx * len;
        at[NY] = ny * len;
        at[NZ] = nz * len;
        // How far in from the outline, for a ball this size seen from the front.
        at[INSIDE] = this.ball * (1 - Math.sqrt(1 - facing * facing));
        if (this.pencil) this.ruled();
        this.paint(row, true);
        if (isHair) this.comb(i, j, k, u, v);
        else this.look(i * 3, j * 3, k * 3, u, v);
        this.lay(pixel, at[SOLID] * there);
      }
    }
  }

  /** Hair: the same glass or clay as the body, with its own colour laid over. */
  private comb(i: number, j: number, k: number, u: number, v: number): void {
    const { paint } = this.s, { streak } = this, own = paint.hair, keep = paint.hairCover;
    if (this.cel) {
      // Drawn by hand: light in two flat steps, as on the body.
      const flat = flatLight(at[NX] * LX + at[NY] * LY + at[NZ] * LZ), { light } = this.s;
      if (this.pencil) {
        const much = pencilled(at[X], at[Y], this.stroke, flat, this.beat, light) * keep, on = (light ? PAPER : BOARD) * (keep - much);
        for (let n = 0; n < 3; n++) at[R + n] = at[R + n] * (1 - keep) + own[n] * much + on;
      } else for (let n = 0; n < 3; n++) at[R + n] = mix(at[R + n], own[n] * (0.66 + 0.34 * flat), keep);
      return;
    }
    const lit = 0.84 + 0.34 * Math.min(Math.max(at[NX] * LX + at[NY] * LY + at[NZ] * LZ, -0.2), 1);
    const s = (streak[i] * (1 - u - v) + streak[j] * u + streak[k] * v) * smooth(0.7, 0.9, keep), by = lit * (1 + 0.12 * s), plus = 0.1 * s;
    at[R] = mix(at[R], own[0] * by + plus, keep);
    at[G] = mix(at[G], own[1] * by + plus, keep);
    at[B] = mix(at[B], own[2] * by + plus, keep);
  }

  /** Lighter streaks through hair with a colour of its own: thin at the crown, clearer in the lengths. */
  private streaksOf(mesh: MeshData): Float32Array<ArrayBuffer> {
    const had = this.streaks.get(mesh);
    if (had) return had;
    const p = mesh.positions, out = new Float32Array(p.length / 3);
    for (let i = 0; i < out.length; i++) {
      const round = Math.atan2(p[i * 3], p[i * 3 + 2] + 0.05), y = p[i * 3 + 1];
      const strand = Math.sin(round * 15 + 0.9 * Math.sin(y * 6)) + Math.sin(round * 37 - y * 3);
      out[i] = smooth(0.35, 1.7, strand) * smooth(0.5, -0.2, y);
    }
    this.streaks.set(mesh, out);
    return out;
  }

  /** The eyes, the mouth and the light round them, over what `paint` left: on the face, in the head's own space. */
  private look(i: number, j: number, k: number, u: number, v: number): void {
    const p = this.mesh.positions, o = 1 - u - v, z = p[i + 2] * o + p[j + 2] * u + p[k + 2] * v;
    if (z <= 0) return;
    const { pose, paint, light } = this.s, { face } = this, facing = at[FACING];
    const x = p[i] * o + p[j] * u + p[k] * v, y = p[i + 1] * o + p[j + 1] * u + p[k + 1] * v;
    if (pose.inner > 0.001) {
      // While it loads, light drifts inside the head, brightest in the middle of the face.
      const my = y + 0.07, g = innerLight(x, y, pose.cloud) * (Math.exp(-(x * x + my * my) / 0.045) * 0.85 + 0.15) * pose.inner * (0.35 + 0.65 * facing);
      this.glow(paint.eye, 0.35, light ? clamp01(g) * 0.8 : g * 1.6);
      at[KEEPS] = Math.max(at[KEEPS], Math.min(g, 0.8));
    }
    if (pose.face <= 0 || !face.near(x, y)) return;
    face.at(x, y);
    const front = smooth(0, 0.14, z) * pose.face, d = face.eye, dm = face.mouth;
    if (this.halo > 0) {
      const h = Math.exp(-Math.max(Math.min(d, dm), 0) / this.haloReach) * this.halo * smooth(0, 0.14, z);
      this.glow(paint.halo, 0, light ? clamp01(h) * 0.9 : h);
      at[KEEPS] = Math.max(at[KEEPS], Math.min(h * 0.8, 0.8));
    }
    // A pixel's width on the face there: what a soft edge is wide.
    const pixel = this.px / (0.4 * this.a.rig.size * Math.max(facing, 0.35)), aa = pixel * (this.sharp ? 0.06 : 0.95) + this.blur;
    let core = 0;
    if (d < aa) {
      core = (1 - smooth(-aa, aa, d)) * front;
      const k3 = core * this.bright;
      if (pose.iris > 0.001) {
        // Lens is thinking: each eye becomes a small lens with the cloud in it.
        this.cloudIn(face.u * 0.62, face.v * 0.62);
        const ring = smooth(-0.0105, -0.0055, d);
        for (let n = 0; n < 3; n++) {
          const own = paint.eye[n], cloud = 1 - (1 - LENS_BLACK[n]) * (1 - clamp01(at[C + n] * this.a.cloud.bright * 1.5));
          at[R + n] = mix(at[R + n], mix(own, mix(mix(at[R + n], cloud, paint.nebula), own, ring), pose.iris), k3);
        }
      } else {
        // Eyes in ink have a small light in them, towards where the light comes from.
        const spot = paint.glint > 0 ? (1 - smooth(-aa, aa, face.glint(this.sharp ? 0.56 * pixel : 0))) * paint.glint : 0;
        for (let n = 0; n < 3; n++) at[R + n] = mix(at[R + n], mix(paint.eye[n], 1, spot), k3);
      }
    }
    // In big squares a line thinner than one is as wide as one.
    const lips = this.sharp ? dm - 0.42 * pixel : dm;
    if (lips < aa) {
      const m = (1 - smooth(-aa, aa, lips)) * front;
      for (let n = 0; n < 3; n++) at[R + n] = mix(at[R + n], paint.eye[n], m * this.bright);
      core = Math.max(core, m);
    }
    at[KEEPS] = Math.max(at[KEEPS], core * this.bright);
  }

  /** Light added to what is there on dark glass; on frosted glass, laid over it. `pale` is how much whiter it is than its colour. */
  private glow(c: RGB, pale: number, k: number): void {
    const { light } = this.s;
    for (let n = 0; n < 3; n++) {
      const own = mix(c[n], 1, pale), here = at[R + n];
      at[R + n] = light ? mix(here, own, k) : 1 - (1 - here) * (1 - clamp01(own * k));
    }
  }

  /** Draws things that are worn (renderer.ts wear). `half` is −1 for the far half of each, 1 for the near half, 0 for all of it. */
  private worn(things: readonly Worn[], half: -1 | 0 | 1, alone: boolean): void {
    if (!things.length) return;
    if (alone) this.nearer++;
    for (const thing of things) {
      const { mesh, part } = thing;
      this.place(mesh, thing.see, thing.turn, thing.bend, (i, x, y, z) => this.corner(thing, i, x, y, half * (part[0] * x + part[1] * (z + thing.away))), thing.floor);
      const { vx, vy, lit } = this, index = mesh.indices;
      if (this.s.paint.inked) this.inkWorn(thing, half);
      for (let n = 0; n < index.length; n += 3) {
        const i = index[n], j = index[n + 1], k = index[n + 2];
        if (half !== 0 && lit[i * LIT_BY + 4] < 0 && lit[j * LIT_BY + 4] < 0 && lit[k * LIT_BY + 4] < 0) continue;
        const area = (vx[j] - vx[i]) * (vy[k] - vy[i]) - (vx[k] - vx[i]) * (vy[j] - vy[i]);
        if (area > 1e-6 || area < -1e-6) this.scrap(i, j, k, area, half !== 0);
      }
    }
    if (alone) this.nearer++;
  }

  /** The colour of something worn at one of its corners, lit as the shader lights a pixel (shaders.ts WEAR_FRAGMENT). */
  private corner(thing: Worn, i: number, x: number, y: number, near: number): void {
    const { paint, light, pose } = this.s, { rim } = paint, { lit } = this, rimmed = light ? 0.15 : 1, t = pose.cloud;
    const [, metal, dark, glow] = paint.wear, { main, melt } = thing, slot = thing.mesh.extra ? Math.round(thing.mesh.extra[i]) : 0;
    // Thin things (a brim, a crown) are seen from both sides: light whichever side is being looked at.
    const within = this.vf[i] < 0, flip = within ? -1 : 1, facing = Math.min(Math.abs(this.vf[i]), 1);
    const nx = this.vnx[i] * flip, ny = this.vny[i] * flip, nz = this.vnz[i] * flip;
    const facingLight = nx * LX + ny * LY + nz * LZ, up = nx * SX + ny * SY + nz * SZ, k = i * LIT_BY;
    // What is seen through, or is only light: it has no line round it and is not in flat colour.
    const clear = slot === SLOT.darkGlass || slot === SLOT.clearGlass || slot === SLOT.tint || slot >= SLOT.cloudGlass, { cel } = this;
    // In flat colour the light and the highlight are added pixel by pixel (scrap), or their edges would follow the triangles.
    const lambert = cel ? 0 : Math.min(Math.max(facingLight, -0.3), 1);
    const shine = cel ? (clear ? flatShine(up) : 0) : up > 0.8 ? Math.pow(up, 30) : 0, edge = cel && !clear ? 0 : Math.pow(1 - facing, 2.5);
    let alpha = this.here, more = 0.665, spot = 0.07;
    const put = (c: RGB, by: number, plus: number, plusRim = 0): void => {
      for (let n = 0; n < 3; n++) lit[k + n] = c[n] * by + plus + rim[n] * plusRim;
    };
    const cloth = (c: RGB, by = 1): void => put(c, by * (0.6 + 0.42 * lambert + 0.3 * edge), 0.07 * shine + 0.05 * edge);
    switch (slot) {
      case SLOT.main: cloth(main); break;
      case SLOT.deep: cloth(main, 0.6); break;
      case SLOT.lined: cloth(main, within ? 0.6 : 1); break;
      case SLOT.shine:
        put(main, 0.66 + 0.4 * lambert + 0.25 * edge, 0.1 * edge + 0.62 * shine);
        more = 0.576;
        spot = 0.62;
        break;
      case SLOT.metal:
        put(metal, 0.6 + 0.4 * lambert, 0.3 * edge + 0.55 * shine);
        more = 0.633;
        spot = 0.55;
        break;
      case SLOT.dark:
        put(dark, 0.7 + 0.4 * lambert, 0.12 * shine, 0.55 * edge * rimmed);
        more = 0.543;
        spot = 0.12;
        break;
      case SLOT.glow:
        put(glow, 0.92 + 0.08 * Math.sin(t * 2), 0);
        more = spot = 0;
        break;
      case SLOT.darkGlass:
        put(dark, 0.5, 0.4 * shine, 0.35 * edge * rimmed);
        alpha *= 0.8;
        break;
      case SLOT.clearGlass:
        for (let n = 0; n < 3; n++) lit[k + n] = mix(mix([0.4, 0.42, 0.48][n], 1, rimmed), 1, shine);
        alpha *= Math.min(1, 0.07 + 0.5 * shine + mix(0.42, 0.12, rimmed) * edge);
        break;
      case SLOT.tint:
        put(main, 0.8, 0.5 * shine);
        alpha *= 0.46 + 0.3 * shine + 0.2 * edge;
        break;
      case SLOT.cloud:
      case SLOT.cloudGlass:
        this.cloudIn(nx * 0.72, -ny * 0.72);
        for (let n = 0; n < 3; n++) lit[k + n] = 0.6 * shine + (slot === SLOT.cloud ? 1 - (1 - LENS_BLACK[n]) * (1 - clamp01(at[C + n] * 1.25)) : mix(glow[n], at[C + n], 0.55));
        if (slot === SLOT.cloudGlass) alpha *= 0.4 + 0.5 * shine;
        more = 0;
        spot = 0.6;
        break;
      case SLOT.mist:
        put(glow, 1, 0);
        alpha *= 0.4 * facing * facing;
        break;
      case SLOT.halo:
        put(glow, 1, 0);
        alpha *= Math.pow(facing, 5) * (0.3 + 0.06 * Math.sin(t * 1.9)) * mix(0.4, 1, rimmed);
        break;
      default: cloth(paint.natural[slot - SLOT.snow] ?? main);
    }
    // Only the near side of a ball of cloud, steam or light, or of a faint string: the far side would show through it twice.
    alpha *= this.vs[i];
    if (within && (slot >= SLOT.cloud || this.vs[i] < 1)) alpha = 0;
    // Close in, what is on the body melts away with it below the shoulders.
    let left = 1;
    if (melt > 0) {
      const melts = smooth(0.22, 0.45, 0.9 * x * x - y);
      left = Math.max(1 - melt * (this.sharp ? (melts >= 0.4 ? 1 : 0) : melts), 0);
    }
    lit[k + 3] = alpha * left;
    lit[k + 4] = near;
    if (!cel) return;
    lit[k + 5] = facingLight;
    lit[k + 6] = up;
    lit[k + 7] = clear ? -1 : more;
    lit[k + 8] = clear ? 0 : spot;
    // The line is gone before the thing itself is, or it would show through what is left of it.
    lit[k + 9] = clear || (within && slot >= SLOT.cloud) ? 0 : (this.here * left) ** 3;
  }

  /** One triangle of something worn, its colour read off its corners. */
  private scrap(i: number, j: number, k: number, area: number, halved: boolean): void {
    const { vx, vy, vz, lit, depth, ink, w } = this;
    const x0 = vx[i], y0 = vy[i], x1 = vx[j], y1 = vy[j], x2 = vx[k], y2 = vy[k];
    const left = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), right = Math.min(w - 1, Math.floor(Math.max(x0, x1, x2) - 0.5));
    const top = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), bottom = Math.min(this.lowest, Math.floor(Math.max(y0, y1, y2) - 0.5));
    if (left > right || top > bottom) return;
    this.reached(left, top, right + 1, bottom + 1);
    const inv = 1 / area, ax = (y2 - y0) * inv, ay = (x0 - x2) * inv, bx = (y0 - y1) * inv, by = (x1 - x0) * inv, p = i * LIT_BY, q = j * LIT_BY, s = k * LIT_BY;
    const z0 = vz[i], zu = vz[j] - z0, zv = vz[k] - z0, a0 = lit[p + 3], au = lit[q + 3] - a0, av = lit[s + 3] - a0, h0 = lit[p + 4], hu = lit[q + 4] - h0, hv = lit[s + 4] - h0;
    const r0 = lit[p], ru = lit[q] - r0, rv = lit[s] - r0, g0 = lit[p + 1], gu = lit[q + 1] - g0, gv = lit[s + 1] - g0, b0 = lit[p + 2], bu = lit[q + 2] - b0, bv = lit[s + 2] - b0;
    const { cel, px } = this, more = lit[p + 7], spot = lit[p + 8], drawn = this.pencil && more >= 0, { light } = this.s;
    const l0 = lit[p + 5], lu = lit[q + 5] - l0, lv = lit[s + 5] - l0, s0 = lit[p + 6], su = lit[q + 6] - s0, sv = lit[s + 6] - s0;
    for (let row = top; row <= bottom; row++) {
      let u = (left + 0.5 - x0) * ax + (row + 0.5 - y0) * ay, v = (left + 0.5 - x0) * bx + (row + 0.5 - y0) * by;
      for (let col = left; col <= right; col++, u += ax, v += bx) {
        if (u < 0 || v < 0 || u + v > 1) continue;
        const pixel = row * w + col, z = z0 + u * zu + v * zv;
        if (z > depth[pixel] || (halved && h0 + u * hu + v * hv < 0)) continue;
        const a = a0 + u * au + v * av;
        if (a < 0.002) continue;
        depth[pixel] = z;
        const n = pixel * 4, rest = 1 - a;
        let r = r0 + u * ru + v * rv, g = g0 + u * gu + v * gv, b = b0 + u * bu + v * bv;
        if (cel && more >= 0) {
          const flat = flatLight(l0 + u * lu + v * lv), by_ = 1 + more * flat, plus = spot > 0 ? spot * flatShine(s0 + u * su + v * sv) : 0;
          r = r * by_ + plus;
          g = g * by_ + plus;
          b = b * by_ + plus;
          if (drawn) {
            const much = pencilled((col + 0.5) * px, (row + 0.5 - this.h) * px, this.stroke, flat, this.beat, light), on = light ? PAPER : BOARD;
            r = mix(on, Math.min(r, 1), much);
            g = mix(on, Math.min(g, 1), much);
            b = mix(on, Math.min(b, 1), much);
          }
        }
        ink[n] = ink[n] * rest + Math.min(r, 1) * a;
        ink[n + 1] = ink[n + 1] * rest + Math.min(g, 1) * a;
        ink[n + 2] = ink[n + 2] * rest + Math.min(b, 1) * a;
        ink[n + 3] = ink[n + 3] * rest + a;
      }
    }
  }

  // ── The line round hair and what is worn ──────────────────────────────────────────────────────

  /**
   * The line round something worn, in the looks that are drawn by hand (`corner` has been round it). The
   * graphics card draws the thing eight times a little to each side and then over those; here it is put
   * on a sheet of its own once, and every pixel beside it is asked whether it is near enough.
   */
  private inkWorn(thing: Worn, half: -1 | 0 | 1): void {
    const { vx, vy, lit } = this, index = thing.mesh.indices, [px, pz] = thing.part;
    // Where a thing is parted in two, neither half has a line along the cut.
    const cut = half === 0 ? -Infinity : (1.5 * this.line * Math.hypot(px, pz)) / (thing.away === FAR_OFF ? 1 : 0.4 * this.a.rig.size);
    this.mask();
    for (let n = 0; n < index.length; n += 3) {
      const i = index[n], j = index[n + 1], k = index[n + 2], a = lit[i * LIT_BY + 9], b = lit[j * LIT_BY + 9], c = lit[k * LIT_BY + 9];
      if (a + b + c <= 0) continue;
      const p = lit[i * LIT_BY + 4], q = lit[j * LIT_BY + 4], s = lit[k * LIT_BY + 4];
      if (half !== 0 && p < 0 && q < 0 && s < 0) continue;
      this.stamp(i, j, k, a, half !== 0 && Math.min(p, q, s) < cut, (vx[j] - vx[i]) * (vy[k] - vy[i]) - (vx[k] - vx[i]) * (vy[j] - vy[i]));
    }
    this.ring();
  }

  /** The same round hair. */
  private inkHair(meshes: readonly MeshData[], loose?: Loose): void {
    const { a } = this;
    for (const mesh of meshes) {
      this.place(mesh, a.see, a.turn, bendOf(loose, a.turn, a.trailing));
      const { vx, vy } = this, index = mesh.indices, cover = mesh.extra;
      this.mask();
      for (let n = 0; n < index.length; n += 3) {
        const i = index[n], j = index[n + 1], k = index[n + 2];
        this.stamp(i, j, k, this.here ** 3, false, (vx[j] - vx[i]) * (vy[k] - vy[i]) - (vx[k] - vx[i]) * (vy[j] - vy[i]), cover);
      }
      this.ring();
    }
  }

  /** The part of the mask that has something in it: left, top, right, bottom. */
  private readonly stamped: [number, number, number, number] = [0, 0, 0, 0];

  /** An empty mask, the size of the sheet. */
  private mask(): void {
    const size = this.w * this.h, b = this.stamped;
    if (this.maskZ.length !== size) {
      this.maskZ = new Float32Array(size).fill(Infinity);
      this.maskA = new Float32Array(size);
    } else for (let y = b[1]; y <= b[3]; y++) this.maskZ.fill(Infinity, y * this.w + b[0], y * this.w + b[2] + 1);
    b[0] = this.w;
    b[1] = this.h;
    b[2] = b[3] = -1;
  }

  /** One triangle on the mask. `bare`: it is there, and has no line of its own. `cover` is how much of the hair is there at each corner. */
  private stamp(i: number, j: number, k: number, solid: number, bare: boolean, area: number, cover?: Float32Array): void {
    if (area < 1e-6 && area > -1e-6) return;
    const c0 = cover ? cover[i] : 1, cu = cover ? cover[j] - c0 : 0, cv = cover ? cover[k] - c0 : 0;
    if (c0 < 0.5 && c0 + cu < 0.5 && c0 + cv < 0.5) return;
    const { vx, vy, vz, maskZ, maskA, w } = this, x0 = vx[i], y0 = vy[i], x1 = vx[j], y1 = vy[j], x2 = vx[k], y2 = vy[k], b = this.stamped;
    const left = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), right = Math.min(w - 1, Math.floor(Math.max(x0, x1, x2) - 0.5));
    const top = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), bottom = Math.min(this.h - 1, Math.floor(Math.max(y0, y1, y2) - 0.5));
    if (left > right || top > bottom) return;
    if (left < b[0]) b[0] = left;
    if (top < b[1]) b[1] = top;
    if (right > b[2]) b[2] = right;
    if (bottom > b[3]) b[3] = bottom;
    const inv = 1 / area, ax = (y2 - y0) * inv, ay = (x0 - x2) * inv, bx = (y0 - y1) * inv, by = (x1 - x0) * inv;
    const z0 = vz[i], zu = vz[j] - z0, zv = vz[k] - z0, line = bare ? 0 : solid;
    for (let row = top; row <= bottom; row++) {
      let u = (left + 0.5 - x0) * ax + (row + 0.5 - y0) * ay, v = (left + 0.5 - x0) * bx + (row + 0.5 - y0) * by;
      for (let pixel = row * w + left, end = row * w + right; pixel <= end; pixel++, u += ax, v += bx) {
        if (u < 0 || v < 0 || u + v > 1 || c0 + u * cu + v * cv < 0.5) continue;
        const z = z0 + u * zu + v * zv;
        if (z >= maskZ[pixel]) continue;
        maskZ[pixel] = z;
        maskA[pixel] = line;
      }
    }
  }

  /** The line round what is on the mask: every pixel it does not cover itself, where it is this near and nothing drawn so far is in front of it. */
  private ring(): void {
    const { w, h, maskZ, maskA, depth, ink, beat } = this, [bx0, by0, bx1, by1] = this.stamped, wide = this.line * this.unit, [r, g, b] = this.s.paint.rim;
    if (bx1 < bx0 || wide <= 0) return;
    // Eight ways round, all the way out and, for a thing thinner than the line, halfway (shaders.ts inkAt).
    const ways: number[] = [];
    for (let i = 0; i < INK_COPIES; i++) {
      const a = (i * 2 * Math.PI) / 8, far = wide * (i < 8 ? 1 : 0.5) * (1 - (this.pencil ? 0.5 + 0.5 * Math.sin(a * 5 + beat * 2.4) : 0));
      const dx = Math.round(Math.cos(a) * far), dy = Math.round(-Math.sin(a) * far);
      if (dx !== 0 || dy !== 0) ways.push(dx, dy);
    }
    const out = Math.ceil(wide), x0 = Math.max(0, bx0 - out), x1 = Math.min(w - 1, bx1 + out), y0 = Math.max(0, by0 - out), y1 = Math.min(this.lowest, by1 + out);
    this.reached(x0, y0, x1 + 1, y1 + 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0, pixel = y * w + x0; x <= x1; x++, pixel++) {
        const there = depth[pixel];
        // The thing itself goes here.
        if (maskZ[pixel] <= there && maskZ[pixel] !== Infinity) continue;
        let a = 0;
        for (let n = 0; n < ways.length; n += 2) {
          const mx = x - ways[n], my = y - ways[n + 1];
          if (mx < 0 || my < 0 || mx >= w || my >= h) continue;
          const from = my * w + mx;
          if (maskZ[from] <= there && maskZ[from] !== Infinity && maskA[from] > a) a = maskA[from];
        }
        if (a < 0.004) continue;
        const k = pixel * 4, rest = 1 - a;
        ink[k] = ink[k] * rest + r * a;
        ink[k + 1] = ink[k + 1] * rest + g * a;
        ink[k + 2] = ink[k + 2] * rest + b * a;
        ink[k + 3] = ink[k + 3] * rest + a;
      }
    }
  }
}

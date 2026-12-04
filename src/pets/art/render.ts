// Lens Pets renderer (docs/plans/pets.md §4). Draws generated frames from a per-pet atlas, nearest-neighbour at a
// whole-number zoom only, so pets stay crisp at every display scale. Pure canvas code, no React: the pet surface
// and the Agent Space's Office skin both call drawPet.
//
// A hand-painted sheet (spec.sheet, e.g. an imported Codex pet) is drawn from its own PNG once it has loaded; it is
// not on Lens's pixel grid, so it is scaled smoothly into the same box. Until it loads, the generated pet stands in.

import { PET_POSES, type PetPose, type PetSpec } from "../types";
import { frameRGBA, generateFrames, type PetFrames } from "./generate";

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface SheetCell {
  sx: number;
  sy: number;
  w: number;
  h: number;
  ms: number;
  anchor: { x: number; y: number };
}

export interface PetSheet {
  canvas: AnyCanvas;
  /** The pet's grid (32 or 48): the box drawPet fills is size × scale. */
  size: number;
  cells: Record<PetPose, SheetCell[]>;
  frames: PetFrames;
  /** A painted sheet (spec.sheet) once its PNG has loaded. */
  painted?: { img: CanvasImageSource; cw: number; ch: number; rows: Partial<Record<PetPose, number>>; counts: Partial<Record<PetPose, number>> };
}

function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

const sheets = new WeakMap<PetSpec, PetSheet>();
const byKey = new Map<string, PetSheet>();

function keyOf(spec: PetSpec): string {
  return JSON.stringify(spec);
}

/** The atlas for a pet: one row per pose, one column per frame, at 1×. Cached per spec. */
export function buildSheet(spec: PetSpec): PetSheet {
  const hit = sheets.get(spec);
  if (hit) return hit;
  const key = keyOf(spec);
  const old = byKey.get(key);
  if (old) {
    sheets.set(spec, old);
    return old;
  }
  const frames = generateFrames(spec);
  const size = frames.size;
  const cols = Math.max(...PET_POSES.map((p) => frames.poses[p].length));
  const canvas = makeCanvas(cols * size, PET_POSES.length * size);
  const ctx = canvas.getContext("2d") as Ctx | null;
  const cells = {} as Record<PetPose, SheetCell[]>;
  PET_POSES.forEach((pose, row) => {
    cells[pose] = frames.poses[pose].map((f, col) => {
      if (ctx) ctx.putImageData(new ImageData(frameRGBA(frames, f) as Uint8ClampedArray<ArrayBuffer>, f.w, f.h), col * size, row * size);
      return { sx: col * size, sy: row * size, w: f.w, h: f.h, ms: f.ms, anchor: f.anchor };
    });
  });
  const sheet: PetSheet = { canvas, size, cells, frames };
  if (spec.sheet && typeof Image !== "undefined" && /^data:image\/png;base64,/.test(spec.sheet.png)) {
    const img = new Image();
    const s = spec.sheet;
    img.onload = () => {
      sheet.painted = { img, cw: s.frame, ch: s.frameH ?? s.frame, rows: s.rows, counts: s.frames };
    };
    img.src = s.png;
  }
  sheets.set(spec, sheet);
  byKey.set(key, sheet);
  if (byKey.size > 48) byKey.delete(byKey.keys().next().value as string);
  return sheet;
}

/** How many frames a pose has (generated, or the painted sheet's count once loaded). */
export function poseLength(spec: PetSpec, pose: PetPose): number {
  const sh = buildSheet(spec);
  const p = sh.painted;
  if (p) {
    const row = p.rows[pose] ?? p.rows.idle;
    if (row !== undefined) return Math.max(1, (p.rows[pose] !== undefined ? p.counts[pose] : p.counts.idle) ?? 1);
  }
  return sh.cells[pose].length;
}

/** The frame index to show `ms` into a looping pose (uses each frame's hold time). */
export function frameAt(spec: PetSpec, pose: PetPose, ms: number): number {
  const sh = buildSheet(spec);
  if (sh.painted) return Math.floor(Math.max(0, ms) / 140) % poseLength(spec, pose);
  const cells = sh.cells[pose];
  const total = cells.reduce((n, c) => n + c.ms, 0) || 1;
  let t = ((ms % total) + total) % total;
  for (let i = 0; i < cells.length; i++) {
    if (t < cells[i].ms) return i;
    t -= cells[i].ms;
  }
  return cells.length - 1;
}

/**
 * Draw one frame of a pet. (x, y) is the top-left of the size × scale box; the feet sit on its bottom row,
 * horizontally centred. scale is rounded to a whole number (≥ 1). flip mirrors it to face left.
 */
export function drawPet(ctx: CanvasRenderingContext2D, spec: PetSpec, pose: PetPose, frameIndex: number, scale: number, x: number, y: number, flip = false): void {
  const sh = buildSheet(spec);
  const s = Math.max(1, Math.round(scale));
  const box = sh.size * s;
  const X = Math.round(x);
  const Y = Math.round(y);
  ctx.save();
  if (flip) {
    ctx.translate(X + box, Y);
    ctx.scale(-1, 1);
  } else ctx.translate(X, Y);
  const p = sh.painted;
  const prow = p ? (p.rows[pose] ?? p.rows.idle) : undefined;
  if (p && prow !== undefined) {
    const n = poseLength(spec, pose);
    const col = ((frameIndex % n) + n) % n;
    const fit = Math.min(box / p.cw, box / p.ch);
    const dw = p.cw * fit;
    const dh = p.ch * fit;
    // Painted on Lens's own grid (docs/pet.md §4.1): whole-number zoom, nearest-neighbour, as crisp as the built-ins.
    ctx.imageSmoothingEnabled = !(p.cw === sh.size && p.ch === sh.size);
    ctx.drawImage(p.img, col * p.cw, prow * p.ch, p.cw, p.ch, (box - dw) / 2, box - dh, dw, dh);
  } else {
    const cells = sh.cells[pose] ?? sh.cells.idle;
    const c = cells[((frameIndex % cells.length) + cells.length) % cells.length];
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sh.canvas as CanvasImageSource, c.sx, c.sy, c.w, c.h, 0, 0, c.w * s, c.h * s);
  }
  ctx.restore();
}

/** The whole-number zoom for a display scale (2× at 100 %, 3× at 150 %, 4× at 200 %), or a chosen zoom 1..4. */
export function petZoom(devicePixelRatio: number, chosen = 0): number {
  if (chosen >= 1) return Math.min(4, Math.round(chosen));
  return Math.max(1, Math.min(6, Math.round(devicePixelRatio * 2)));
}

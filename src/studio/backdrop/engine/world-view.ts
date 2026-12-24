/**
 * Where a world stands on the picture and what it is seen from (docs/plans/splat-worlds.md). Shared
 * by the drawing code, the touch code and the Lab's handles, so they always agree.
 */
import type { Vec3 } from "./color";
import type { WorldPixels, WorldState } from "./state";
import type { WorldHeader } from "./world-file";
import type { Eye } from "./world-touch";

/** Size of one pixel of the art, in pixels of the screen, from the screen's shorter side. */
export function artPixel(width: number, height: number, pixels: WorldPixels): number {
  return Math.max(1, Math.round(Math.min(width, height) / { small: 360, medium: 270, large: 180 }[pixels]));
}

/** A canvas for the art of a world: its own size, and the size the page shows it at. Every pixel of the
 *  art then covers the same whole number of the screen's pixels, whatever Windows' scale is. */
export function artCanvas(width: number, height: number, pixels: WorldPixels, dpr: number): { w: number; h: number; css: { w: number; h: number } } {
  const [sw, sh] = [Math.max(1, Math.round(width * dpr)), Math.max(1, Math.round(height * dpr))];
  const pixel = artPixel(sw, sh, pixels);
  const [w, h] = [Math.ceil(sw / pixel), Math.ceil(sh / pixel)];
  return { w, h, css: { w: (w * pixel) / dpr, h: (h * pixel) / dpr } };
}

/** How far the slow drift and the lean to the pointer may turn a world on top of its own turn, in radians. */
export const DRIFT = 0.12;

/** Part of a larger picture: this canvas's top left corner in it, and its size. */
interface Field {
  origin: [number, number];
  world: [number, number];
}

export interface WorldView {
  /** From the world to the picture (column by column). */
  matrix: Float32Array;
  eye: Eye;
  right: Vec3;
  up: Vec3;
  near: number;
  far: number;
  /** One unit, seen from one unit away, as a share of half the picture's height. */
  focal: number;
}

const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mixed = (...parts: [Vec3, number][]): Vec3 => [0, 1, 2].map((k) => parts.reduce((s, [v, by]) => s + v[k] * by, 0)) as Vec3;

/** How large a world is drawn: one unit, seen from one unit away, as a share of half the picture's
 *  height. A wide world is measured by its width, so every world looks about as large as the others. */
const zoomOf = ([left, bottom, right, top]: WorldHeader["frame"], size: number, width: number, height: number) =>
  (2 * size * Math.min(1, width / height / 1.2)) / Math.max(top - bottom, (right - left) / 1.35);

/** The box a world fills on a `width` × `height` picture: its middle and its size, y down. */
export function worldBox(h: WorldHeader, place: Pick<WorldState, "x" | "y" | "size">, width: number, height: number): { x: number; y: number; w: number; h: number } {
  const half = (zoomOf(h.frame, place.size, width, height) * height) / 2;
  const [left, bottom, right, top] = h.frame;
  return { x: place.x * width, y: place.y * height, w: (right - left) * half, h: (top - bottom) * half };
}

/** The view of a world placed on a `width` × `height` picture. `turn` and `tilt` come on top of its own turn. */
export function viewWorld(h: WorldHeader, place: Pick<WorldState, "x" | "y" | "size" | "yaw">, width: number, height: number, o: { turn?: number; tilt?: number; field?: Field | null } = {}): WorldView {
  const yaw = h.view.yaw + Math.max(-h.view.turn, Math.min(h.view.turn, place.yaw)) + Math.max(-DRIFT, Math.min(DRIFT, o.turn ?? 0));
  const pitch = h.view.pitch + (o.tilt ?? 0);
  const back: Vec3 = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const at = mixed([h.view.target, 1], [back, h.view.distance]);
  const right = unit([back[2], 0, -back[0]]);
  const up: Vec3 = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];

  // The picture as a whole (all screens when it spans them), then this canvas's part of it.
  const [fw, fh] = o.field?.world ?? [width, height];
  const [ox, oy] = o.field?.origin ?? [0, 0];
  const [left, bottom, rightEdge, top] = h.frame;
  const zoom = zoomOf(h.frame, place.size, fw, fh);
  const kx = fw / width;
  const ky = fh / height;
  const ex = (kx * zoom * fh) / fw;
  const ey = ky * zoom;
  const tx = kx - (2 * ox) / width - 1 - kx * (((zoom * fh) / fw) * ((left + rightEdge) / 2) - (2 * place.x - 1));
  const ty = 1 - ky + (2 * oy) / height - ky * (zoom * ((bottom + top) / 2) - (1 - 2 * place.y));

  let near = 1e9;
  let far = -1e9;
  for (let i = 0; i < 8; i++) {
    const p: Vec3 = [h.low[0] + (i & 1) * h.size[0], h.low[1] + ((i >> 1) & 1) * h.size[1], h.low[2] + (i >> 2) * h.size[2]];
    const d = dot(at, back) - dot(p, back);
    near = Math.min(near, d);
    far = Math.max(far, d);
  }
  // Room for what leaves its place: smoke, rain, a train.
  near = Math.max(0.5, near - 3);
  far += 6;

  const toEye = (v: Vec3) => -dot(v, at);
  const z = (far + near) / (near - far);
  const zw = (2 * far * near) / (near - far);
  // Rows of the picture from the rows of the eye's own axes: x, y, depth, distance.
  const rows = [mixed([right, ex], [back, -tx]), mixed([up, ey], [back, -ty]), mixed([back, z]), mixed([back, -1])];
  const ends = [ex * toEye(right) - tx * toEye(back), ey * toEye(up) - ty * toEye(back), z * toEye(back) + zw, -toEye(back)];
  const matrix = new Float32Array(16);
  rows.forEach((row, r) => {
    for (let c = 0; c < 3; c++) matrix[c * 4 + r] = row[c];
    matrix[12 + r] = ends[r];
  });
  return {
    matrix,
    eye: { at, ahead: mixed([back, -1], [right, -tx / ex], [up, -ty / ey]), across: mixed([right, 1 / ex]), up: mixed([up, 1 / ey]) },
    right,
    up,
    near,
    far,
    focal: ey,
  };
}

/** A place in the world on the picture: x and y from -1 to 1 (y up), and how far away it is. */
export function onPicture(view: WorldView, p: Vec3): { x: number; y: number; far: number } {
  const m = view.matrix;
  const row = (r: number) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r];
  const far = row(3);
  return { x: row(0) / far, y: row(1) / far, far };
}

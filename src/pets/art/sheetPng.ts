// The full set of a pet as one PNG (docs/pet.md §4.1): one row per pose in PET_POSES order, one column per frame,
// square cells at the pet's grid (32 or 48), transparent, feet on each cell's bottom row. It is exactly the atlas
// the renderer draws from, so a painter (or someone's agent) can paint over it and hand it back as spec.sheet.

import { PET_POSES, type PetPose, type PetSpec } from "../types";
import { buildSheet } from "./render";
import { generateFrames } from "./generate";

export interface SetLayout {
  /** Cell size in px. */
  frame: number;
  rows: Record<PetPose, number>;
  frames: Record<PetPose, number>;
  width: number;
  height: number;
}

/** The layout of a pet's full set: what `sheet.rows` and `sheet.frames` should say for it. */
export function setLayout(spec: PetSpec): SetLayout {
  // The same frames buildSheet lays out, without needing a canvas.
  const f = generateFrames(spec);
  const rows = {} as Record<PetPose, number>;
  const frames = {} as Record<PetPose, number>;
  PET_POSES.forEach((p, i) => {
    rows[p] = i;
    frames[p] = f.poses[p].length;
  });
  const cols = Math.max(...PET_POSES.map((p) => frames[p]));
  return { frame: f.size, rows, frames, width: cols * f.size, height: PET_POSES.length * f.size };
}

/** The full set as a PNG blob, or null where there is no canvas (tests). */
export async function setPng(spec: PetSpec): Promise<Blob | null> {
  const sh = buildSheet(spec);
  const c = sh.canvas;
  if (typeof OffscreenCanvas !== "undefined" && c instanceof OffscreenCanvas) return c.convertToBlob({ type: "image/png" });
  const el = c as HTMLCanvasElement;
  if (typeof el.toBlob !== "function") return null;
  return new Promise((resolve) => el.toBlob((b) => resolve(b), "image/png"));
}

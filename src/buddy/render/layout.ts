// Lens Buddy: where the Buddy sits in its canvas. Shared by the renderer (pixels) and the view
// (pointer), so what you point at is what it looks at. Pure.
//
// Everything is measured in "block" units: a square whose origin is the base of the chin line, +y
// down. The head's centre is at y = −0.2 and it is 0.4 tall; the shoulders reach about ±0.32, the
// hands hang near ±0.39 and the feet stand near y = 1.94 (render/body.ts). Close in, the body melts
// away below the shoulders; from further back the whole figure shows.
import type { BuddyPose, BuddyShot, Vec2 } from "../types";
import { CROUCH_DROP, legsOf, soleY, type Build } from "./body";

/** Head centre and height, in block units. */
export const HEAD_Y = -0.2;
export const HEAD_H = 0.4;

/** How close the view is, and which height of the Buddy sits in the middle of it. */
export interface Frame {
  zoom: number;
  /** Block y at the centre of the canvas. */
  aim: number;
  /** Block x at the centre of the canvas, where a picture looks to one side. */
  side?: number;
  /** The body is all there however close the view is, instead of melting away below the shoulders. */
  whole?: boolean;
  /** So much of it is there at least, 0…1. */
  body?: number;
}

/** A piece of the picture, in block units: +x to the right, +y down. */
export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export const SHOTS: Record<BuddyShot, Frame> = {
  full: { zoom: 0.36, aim: 0.77 },
  bust: { zoom: 1, aim: 0.035 },
  close: { zoom: 2.05, aim: -0.185 },
};

export const SHOT_COPY: Record<BuddyShot, string> = { full: "Full body", bust: "Bust", close: "Close-up" };

/**
 * How much of the whole figure a frame shows: 0 at the bust shot and closer, where the body melts
 * away below the shoulders, up to 1 at the full shot, where it stands on its feet.
 */
export function fullness(frame: Frame): number {
  return Math.max(fromAfar(frame), frame.body ?? 0);
}
/** The same by how close it is alone. */
function fromAfar(frame: Frame): number {
  if (frame.whole) return 1;
  const t = Math.min(1, Math.max(0, (SHOTS.bust.zoom - frame.zoom) / (SHOTS.bust.zoom - SHOTS.full.zoom - 0.08)));
  return t * t * (3 - 2 * t);
}

export interface Layout {
  /** One block unit in px. */
  unit: number;
  /** The block's origin on the canvas, in px from its top left. */
  x: number;
  y: number;
  /** The head's centre on the canvas, in px. */
  headX: number;
  headY: number;
}

/**
 * Lays the Buddy out in a canvas `w` × `h` (any unit, usually CSS px). `presence` (0…1) is the
 * entrance: at 0 it sits a little below its place and a touch smaller. `grow` is its size against
 * its size in place, while it makes its entrance (src/buddy/states.ts). `glide` is how far it has moved
 * across, in block units.
 */
export function layoutFor(w: number, h: number, frame: Frame, presence = 1, grow = 1, glide = 0): Layout {
  const base = Math.max(1, Math.min(h * 0.9, w * 1.2));
  const arrive = 1 - Math.min(1, Math.max(0, presence));
  const unit = base * frame.zoom * (1 - 0.08 * arrive) * (grow > 0 ? grow : 1);
  const x = w / 2 + (glide - (frame.side ?? 0)) * unit;
  const y = h / 2 - frame.aim * unit + arrive * 0.3 * unit;
  return { unit, x, y, headX: x, headY: y + HEAD_Y * unit };
}

/** What a flip goes round: the middle of a figure with its knees drawn up, in block units. */
const FLIP_AT = 0.5;
const QUARTER = Math.PI / 2;

/**
 * How far over the whole picture is while it flips: `angle` in radians (+ is clockwise), round the place
 * `x`, `y` on the canvas. Null while it stands, and close in, where there is no room for it. In big
 * squares it goes in quarter turns, so they stay square.
 */
export function goneOver(l: Layout, frame: Frame, pose: Pick<BuddyPose, "flip" | "hop" | "crouch" | "sink">, squares = false): { angle: number; x: number; y: number } | null {
  if (Math.abs(pose.flip) < 0.002 || fromAfar(frame) < 0.5) return null;
  const angle = squares ? Math.round(pose.flip / QUARTER) * QUARTER : pose.flip;
  return angle ? { angle, x: l.x, y: l.y + (FLIP_AT + pose.crouch * CROUCH_DROP + pose.sink - pose.hop) * l.unit } : null;
}
/** How much of the light on the floor shows meanwhile: the floor doesn't go round, so none once the picture is seen to tip. */
export const floorUnder = (flip: number): number => Math.max(0, 1 - 9 * Math.abs(Math.sin(flip / 2)));

/** The air left between the top of whatever is on the head and the edge of the picture, block units. */
const AIR = 0.03;
/** How much of the neck stays in the picture under the chin when the view tips up, block units. */
const UNDER_CHIN = 0.03;

/**
 * A frame with room over the head. `rise` is how far above the bare crown the head reaches with its
 * hair and its hat on, in head heights (render/wearMeshes.ts `riseOver`); `size` is the head's own
 * size. Where a shot would cut that off, the view tips up just enough to keep it in the picture,
 * and never so far that the chin leaves it: in a close-up a tall hat still runs out of the top.
 * `lower` is how far its head is down while it sits.
 */
export function withHeadroom(frame: Frame, rise: number, w: number, h: number, size = 1, lower = 0): Frame {
  if (!(rise > 0)) return frame;
  const unit = layoutFor(w, h, frame).unit;
  /** Half the canvas, in block units. */
  const half = h / 2 / unit;
  // The chin stays on the neck whatever the head's size, so the crown is one head above it.
  const top = lower - (1 + rise) * HEAD_H * size - AIR;
  const aim = Math.max(Math.min(frame.aim, top + half), lower + UNDER_CHIN - half);
  return aim === frame.aim ? frame : { ...frame, aim: Math.min(frame.aim, aim) };
}

/** Half the height of a square picture at zoom 1, in block units. */
const HALF = 0.5 / 0.9;

/**
 * A square picture of one thing the Buddy holds, with as much of the Buddy in it as fits: close
 * enough that the thing takes up about half of it, and looking at the face, or as near to it as
 * still keeps the whole thing in the picture with some air round it.
 */
export function frameAround(box: Box): Frame {
  const size = Math.max(box.x1 - box.x0, box.y1 - box.y0);
  const zoom = Math.min(1.7, Math.max(0.55, HALF / Math.max(size, 0.01)));
  const reach = (HALF / zoom) * 0.84;
  const near = (want: number, lo: number, hi: number): number => (hi - lo > 2 * reach ? (lo + hi) / 2 : Math.min(Math.max(want, hi - reach), lo + reach));
  return { zoom, aim: near(HEAD_Y / 2, box.y0, box.y1), side: near(0, box.x0, box.x1), whole: true };
}

/** The same with its head where it is in this pose: lower while it sits or squats, higher in a jump, and over its weight. */
export function headIn(l: Layout, pose: Pick<BuddyPose, "sway" | "sink" | "crouch" | "hop">, b: Build): Layout {
  return { ...l, headX: l.headX + pose.sway * l.unit, headY: l.headY + (pose.sink * legsOf(b) + pose.crouch * CROUCH_DROP - pose.hop) * l.unit };
}

/** A point on the canvas as somewhere to look: −1…1 around the head, +y up. */
export function lookAt(l: Layout, px: number, py: number): Vec2 {
  const reach = 0.55 * l.unit;
  return { x: (px - l.headX) / reach, y: -(py - l.headY) / reach };
}

/** A point on the canvas as a place on the head: 0 is its middle and 1 its edge (a little generous, so a tap near the edge counts), +y up. */
export function headPoint(l: Layout, px: number, py: number, size = 1): Vec2 {
  return { x: (px - l.headX) / (0.15 * l.unit * size), y: (l.headY - py) / (0.215 * l.unit * size) };
}

/** Whether a point on the canvas is on the head. */
export function onHead(l: Layout, px: number, py: number, size = 1): boolean {
  const p = headPoint(l, px, py, size);
  return p.x * p.x + p.y * p.y <= 1;
}

/** Moves a frame towards another: the view's zoom eases, it never cuts. `k` is 0…1, and at either end the frame is exactly that one. */
export function blendFrame(a: Frame, b: Frame, k: number): Frame {
  return { zoom: a.zoom * (1 - k) + b.zoom * k, aim: a.aim * (1 - k) + b.aim * k };
}

/** Where the feet of the figure the shots were framed for stand, block units. */
const FRAMED_SOLE = 1.94;

/** The bust of one with something up in both its hands, or a hand out for the person's: a step back, down to its hips. */
const TO_THE_HIPS = { zoom: 0.76, aim: 0.2 };

/**
 * A shot for a figure of another height. `sole` is where its feet stand (render/body.ts `soleY`).
 * The full shot keeps the whole figure in the picture: a taller one is seen from a step further
 * back, a shorter one stays the size it is and stands in the middle. The closer shots are about
 * the head and are left alone, but for the bust of one whose `hands` are what there is to see.
 */
export function fitFigure(shot: BuddyShot, frame: Frame, sole: number, hands = false): Frame {
  if (shot === "bust" && hands) return { ...frame, zoom: frame.zoom * TO_THE_HIPS.zoom, aim: TO_THE_HIPS.aim, body: 1 };
  if (shot !== "full" || Math.abs(sole - FRAMED_SOLE) < 0.01) return frame;
  const tall = (FRAMED_SOLE + HEAD_H) / (sole + HEAD_H);
  return { zoom: frame.zoom * Math.min(1, tall), aim: frame.aim + (sole - FRAMED_SOLE) / 2 };
}

/** How many px the head comes down in a full shot `w` by `h`, for each block unit that Ray's comes down. */
export const pxLower = (w: number, h: number, b: Build): number => layoutFor(w, h, fitFigure("full", SHOTS.full, soleY(b))).unit * legsOf(b);

/**
 * A shot of one that sits, its head `lower` by so much (block units). The close ones go down with it. The
 * full one comes closer, as there is less of it, with the floor, at `sole`, where it was.
 */
export function seatedFrame(shot: BuddyShot, frame: Frame, lower: number, sole: number): Frame {
  if (lower <= 0) return frame;
  if (shot !== "full") return { ...frame, aim: frame.aim + lower };
  const by = (sole + HEAD_H) / (sole + HEAD_H - lower);
  return { ...frame, zoom: frame.zoom * by, aim: sole - (sole - frame.aim) / by, body: 1 };
}

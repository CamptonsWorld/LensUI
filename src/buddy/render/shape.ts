// Lens Buddy: the figure's shape. Each Buddy has a body it was drawn with (render/body.ts `BUILDS`).
// A shape nudges that body: wider shoulders, longer legs, a bigger head. This turns a body and a
// shape into the body that is drawn, and narrows a body that has been turned by hand. Pure.
import type { BuddyShape, BuddyWho } from "../types";
import { SHAPE_KEYS } from "../types";
import { BUILDS, type Build } from "./body";

export function noShape(): BuddyShape {
  return { head: 0, shoulders: 0, waist: 0, hips: 0, torso: 0, arms: 0, legs: 0, limbs: 0, hands: 0 };
}

/** How far each nudge goes at its end: the part grows or shrinks by this much of itself. */
export const SHAPE_REACH: Record<keyof BuddyShape, number> = {
  head: 0.18, shoulders: 0.16, waist: 0.2, hips: 0.16, torso: 0.12, arms: 0.14, legs: 0.15, limbs: 0.24, hands: 0.2,
};

export const SHAPE_COPY: Record<keyof BuddyShape, { label: string; less: string; more: string }> = {
  head: { label: "Head", less: "Smaller", more: "Bigger" },
  shoulders: { label: "Shoulders", less: "Narrower", more: "Wider" },
  waist: { label: "Waist", less: "Narrower", more: "Wider" },
  hips: { label: "Hips", less: "Narrower", more: "Wider" },
  torso: { label: "Torso", less: "Shorter", more: "Longer" },
  arms: { label: "Arms", less: "Shorter", more: "Longer" },
  legs: { label: "Legs", less: "Shorter", more: "Longer" },
  limbs: { label: "Arms and legs", less: "Finer", more: "Sturdier" },
  hands: { label: "Hands and feet", less: "Smaller", more: "Bigger" },
};

/** What a bar says for a part: how it was drawn, or which way it has been nudged and how far. */
export const shapeWords = (key: keyof BuddyShape, by: number): string => {
  const far = Math.round(Math.abs(by) * 100);
  return far ? `${by < 0 ? SHAPE_COPY[key].less : SHAPE_COPY[key].more} ${far}` : "As drawn";
};

/** Shapes that come ready. Each is a whole shape: choosing one replaces every nudge. */
export const SHAPE_PRESETS: readonly { id: string; label: string; line: string; shape: BuddyShape }[] = [
  { id: "drawn", label: "As drawn", line: "The body this Buddy came with.", shape: noShape() },
  { id: "small", label: "Small", line: "A big head on a short body.", shape: { ...noShape(), head: 1, torso: -0.7, legs: -1, arms: -0.8, hands: 0.4, limbs: 0.3 } },
  { id: "tall", label: "Tall", line: "Long legs, a smaller head.", shape: { ...noShape(), head: -0.6, legs: 1, arms: 0.7, torso: 0.3 } },
  { id: "sturdy", label: "Sturdy", line: "Wide shoulders, thick arms and legs.", shape: { ...noShape(), shoulders: 0.9, waist: 0.7, hips: 0.5, limbs: 1, hands: 0.5 } },
  { id: "slim", label: "Slim", line: "Narrow all the way down.", shape: { ...noShape(), shoulders: -0.6, waist: -0.9, hips: -0.6, limbs: -0.8 } },
  { id: "round", label: "Round", line: "A soft middle and short legs.", shape: { ...noShape(), waist: 1, hips: 0.9, legs: -0.5, limbs: 0.5, head: 0.3 } },
];

const clamp1 = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(-1, Math.round(v * 100) / 100)) : 0);

/** A shape from anything (a stored value, a shared file). Whatever is missing or wrong is left as drawn. */
export function readShape(value: unknown): BuddyShape {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const out = noShape();
  for (const key of SHAPE_KEYS) out[key] = clamp1(v[key]);
  return out;
}

export function sameShape(a: BuddyShape, b: BuddyShape): boolean {
  return SHAPE_KEYS.every((k) => a[k] === b[k]);
}

export function shapeIsDrawn(s: BuddyShape): boolean {
  return SHAPE_KEYS.every((k) => s[k] === 0);
}

/** The ready shape this one is, or null when it is the person's own mix. */
export function presetFor(s: BuddyShape): string | null {
  return SHAPE_PRESETS.find((p) => sameShape(p.shape, s))?.id ?? null;
}

/** What makes one shape different from another, as short text. */
export function shapeKey(s: BuddyShape): string {
  return SHAPE_KEYS.map((k) => Math.round(s[k] * 100)).join(".");
}

/** How big the head is for a shape: 1 is as drawn. */
export function headScale(s: BuddyShape): number {
  return 1 + s.head * SHAPE_REACH.head;
}

/** A body with a shape put on it. The body handed in is never changed. */
export function shapedBuild(b: Build, s: BuddyShape): Build {
  if (shapeIsDrawn(s)) return b;
  const by = (key: keyof BuddyShape): number => 1 + s[key] * SHAPE_REACH[key];
  const wide = by("shoulders"), waist = by("waist"), hips = by("hips"), long = by("torso");
  const arms = by("arms"), legs = by("legs"), thick = by("limbs"), ends = by("hands");
  // The body grows down from the shoulders, which stay where the neck meets them.
  const top = b.shoulder[1];
  const down = (y: number): number => top + (y - top) * long;
  return {
    neck: b.neck * (1 + s.limbs * SHAPE_REACH.limbs * 0.5),
    slope: [b.slope[0], b.slope[1] * wide, b.slope[2]],
    shoulder: [b.shoulder[0] * wide, b.shoulder[1]],
    chest: [down(b.chest[0]), b.chest[1] * wide, b.chest[2] * long],
    waist: [down(b.waist[0]), b.waist[1] * waist, b.waist[2] * long],
    hips: [down(b.hips[0]), b.hips[1] * hips, b.hips[2]],
    upperArm: b.upperArm * arms,
    foreArm: b.foreArm * arms,
    armThick: [b.armThick[0] * thick, b.armThick[1] * thick, b.armThick[2] * thick],
    hand: b.hand * ends,
    hip: [b.hip[0] * hips, down(b.hip[1])],
    thigh: b.thigh * legs,
    shin: b.shin * legs,
    legThick: [b.legThick[0] * thick, b.legThick[1] * thick, b.legThick[2] * thick, b.legThick[3] * thick],
    stance: b.stance * (1 + s.hips * SHAPE_REACH.hips * 0.6),
    foot: b.foot * ends,
  };
}

const kept = new Map<string, Build>();

/** The body that is drawn for a Buddy and its shape. Kept, so a frame never builds one twice. */
export function buildFor(who: BuddyWho, s: BuddyShape): Build {
  if (shapeIsDrawn(s)) return BUILDS[who];
  const key = `${who}|${shapeKey(s)}`;
  let got = kept.get(key);
  if (!got) {
    if (kept.size > 40) kept.clear();
    got = shapedBuild(BUILDS[who], s);
    kept.set(key, got);
  }
  return got;
}

/** How far a turn by hand goes: a little short of side on, and a nod's worth up or down. Radians. */
export const TURN_SIDE = 1.05;
export const TURN_UP = 0.42;

/** A body seen side on is this much of its width. */
export const TURNED_WIDTH = 0.66;

/**
 * A body turned by hand: the further round it goes, the narrower it is across. `turn` is in
 * radians and `side` is how far a turn goes (`TURN_SIDE`).
 */
export function turnedBuild(b: Build, turn: number, side: number): Build {
  const t = Math.min(1, Math.abs(turn) / side);
  if (t < 0.004) return b;
  const k = 1 - (1 - TURNED_WIDTH) * t * t * (3 - 2 * t);
  return {
    ...b,
    slope: [b.slope[0], b.slope[1] * k, b.slope[2]],
    shoulder: [b.shoulder[0] * k, b.shoulder[1]],
    chest: [b.chest[0], b.chest[1] * k, b.chest[2]],
    waist: [b.waist[0], b.waist[1] * (k + (1 - k) * 0.35), b.waist[2]],
    hips: [b.hips[0], b.hips[1] * k, b.hips[2]],
    hip: [b.hip[0] * k, b.hip[1]],
    stance: b.stance * (k + (1 - k) * 0.3),
  };
}

// Lens Buddy: everything it wears that is a small mesh, built the first time it is worn and kept.
//
// What is on the head and the face turns with the head. It is built against the head that wears it
// and the hair on it, so a hat sits on top of the hair, not inside it, and glasses sit on the face
// whichever head it is (hats.ts, faceWear.ts). What is at the neck, on the back or in a hand turns
// with the body (bodyWear.ts), and is made once for every body: the renderer scales it to fit.
import type { BuddyHair, WearSlot } from "../types";
import { BUILDS, type Build } from "./body";
import { BACKS, HANDS, NECKS, heldSize } from "./bodyWear";
import { FACES } from "./faceWear";
import { fitTo } from "./fit";
import { hairCover } from "./hair";
import { COVERS_CROWN, HATS, ROUND_NECK } from "./hats";
import { HEAD, type HeadForms } from "./head";
import type { Box } from "./layout";
import { MeshBuilder, type Mesh } from "./mesh";
import { HELD_UP, HELD_UP_SIZE } from "./props";

export { COVERS_CROWN, ROUND_NECK };

/** Ids of everything that is a mesh, place by place. */
export const HEAD_WEAR: readonly string[] = Object.keys(HATS);
export const FACE_WEAR: readonly string[] = Object.keys(FACES);
export const BODY_WEAR: Readonly<Record<Exclude<WearSlot, "head" | "face">, readonly string[]>> = {
  neck: Object.keys(NECKS), back: Object.keys(BACKS), hand: Object.keys(HANDS),
};

const WORN = new WeakMap<HeadForms, Map<string, Mesh>>();

/**
 * What is worn on the head or the face, as a mesh, or null when the id is not one of them. Things
 * on the head are made to fit over `hair`; things on the face sit on the skin, and hair falls over
 * them. Built once for a head, a thing and the hair under it, and shared by every view of it: not to
 * be written to.
 */
export function buildWear(id: string, f: HeadForms, hair: BuddyHair = "none"): Mesh | null {
  const make = HATS[id] ?? FACES[id];
  if (!make) return null;
  // Only what is on the head is fitted to the hair.
  const over: BuddyHair = id in HATS ? hair : "none";
  let known = WORN.get(f);
  if (!known) WORN.set(f, (known = new Map()));
  const key = `${id}:${over}`;
  let mesh = known.get(key);
  if (!mesh) {
    const b = new MeshBuilder();
    make(fitTo(b, f, over, COVERS_CROWN.includes(id)));
    known.set(key, (mesh = b.build()));
  }
  return mesh;
}

const ON_BODY = new Map<string, Mesh>();

/** What is worn at the neck or on the back, or held, or held up (props.ts), as a mesh, or null when the id is not one of them. */
export function buildBodyWear(id: string): Mesh | null {
  const make = NECKS[id] ?? BACKS[id] ?? HANDS[id] ?? HELD_UP[id];
  if (!make) return null;
  let mesh = ON_BODY.get(id);
  if (!mesh) {
    const b = new MeshBuilder();
    make(b);
    ON_BODY.set(id, (mesh = b.build(id in HANDS ? heldSize(id) : id in HELD_UP ? HELD_UP_SIZE : 1)));
  }
  return mesh;
}

/**
 * How much wider, taller and deeper than they were made the things on a body are, so they fit it:
 * they were made for the first build in render/body.ts. What is held only grows with the hand.
 */
export function wearScale(b: Build, slot: "neck" | "back" | "hand"): readonly [number, number, number] {
  const made = BUILDS.ray;
  if (slot === "hand") {
    const k = 1 + (b.hand / made.hand - 1) * 0.6;
    return [k, k, k];
  }
  const wide = b.chest[1] / made.chest[1];
  // The shoulders stay where they are however long the body is, so a longer body stretches only a little.
  return [wide, 1 + (b.waist[0] / made.waist[0] - 1) * 0.6, wide];
}

/** How far something held reaches from the point where the hand grips it: +x to the right, +y down. */
export function heldBox(id: string): Box {
  const box: Box = { x0: 0, x1: 0, y0: 0, y1: 0 };
  const p = buildBodyWear(id)?.positions ?? [];
  for (let i = 0; i < p.length; i += 3) {
    box.x0 = Math.min(box.x0, p[i]);
    box.x1 = Math.max(box.x1, p[i]);
    box.y0 = Math.min(box.y0, -p[i + 1]);
    box.y1 = Math.max(box.y1, -p[i + 1]);
  }
  return box;
}

const RISES = new WeakMap<HeadForms, Map<string, number>>();

/**
 * How far above the bare crown the head reaches with this hair and this thing on it, in head units:
 * the view leaves that much room over the head (render/layout.ts). Worked out once for each.
 */
export function riseOver(f: HeadForms, hair: BuddyHair, id: string): number {
  let known = RISES.get(f);
  if (!known) RISES.set(f, (known = new Map()));
  const key = `${hair}:${id}`;
  let rise = known.get(key);
  if (rise === undefined) {
    rise = hairCover(hair, f, COVERS_CROWN.includes(id)).top - HEAD.top;
    const mesh = buildWear(id, f, hair);
    if (mesh) for (let i = 1; i < mesh.positions.length; i += 3) rise = Math.max(rise, mesh.positions[i] - HEAD.top);
    rise = Math.max(0, rise);
    known.set(key, rise);
  }
  return rise;
}

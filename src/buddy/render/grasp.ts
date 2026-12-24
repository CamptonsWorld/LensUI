// Lens Buddy: where what it holds is. In its left hand, or, held in both (wear.ts `both`), between the
// two: half way, along the line from one to the other, and as large as this body's hands are apart.
// Pure, and shared by whatever draws it (arrange.ts) and whatever has to keep it in a picture.
import type { Hold } from "../wear";
import { BUILDS, HAND, J, armWays, handWays, thumbOn, type BodyRig, type Build } from "./body";
import type { Box } from "./layout";
import { heldBox, wearScale } from "./wearMeshes";

export interface Grasp {
  /** Block units, +y down. */
  x: number;
  y: number;
  /** Towards the viewer. */
  z: number;
  /** In radians: how far it is tipped, + for the right hand up, and how far it is turned, + for the left one nearer the viewer. */
  tip: number;
  turn: number;
  /** How much larger it is than it was made. */
  size: number;
}

/** How far apart a body's hands are while it holds something in both. */
export function handsApart(b: Build, hold: Hold): number {
  const ways = armWays(hold), hand = handWays(ways.subarray(3), thumbOn(b, ways), { wrist: hold.wrist ?? 0, wristOn: hold.wristOn ?? 0, twist: hold.twist ?? 0 });
  return 2 * (b.shoulder[0] + ways[0] * b.upperArm + ways[3] * b.foreArm + hand[0] * b.hand * HAND.grip);
}

/** In the body's own space, however it is turned. */
export function graspOf(hold: Hold | null | undefined, build: Build, { joints, depths }: Pick<BodyRig, "joints" | "depths">): Grasp {
  const at = (hand: number): [number, number, number] => [joints[hand * 2], joints[hand * 2 + 1], depths[hand]];
  const [x, y, z] = at(J.handL);
  if (!hold?.both) return { x, y, z, tip: 0, turn: 0, size: wearScale(build, "hand")[0] };
  const [x2, y2, z2] = at(J.handR), apart = handsApart(build, hold), lean = (d: number): number => Math.asin(Math.min(1, Math.max(-1, d / apart)));
  return { x: (x + x2) / 2, y: (y + y2) / 2, z: (z + z2) / 2, tip: lean(y - y2), turn: lean(z - z2), size: apart / handsApart(BUILDS.ray, hold) };
}

/** The room it takes up in the picture, in block units: how far it reaches from where it is held. */
export function graspBox(id: string, { x, y, tip, size }: Grasp): Box {
  const b = heldBox(id), c = Math.cos(tip), s = Math.sin(tip);
  // A box that is tipped takes up a little more than what is in it.
  const xs = [b.x0, b.x1].flatMap((u) => [b.y0, b.y1].map((v) => x + (u * c + v * s) * size)), ys = [b.x0, b.x1].flatMap((u) => [b.y0, b.y1].map((v) => y + (v * c - u * s) * size));
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

// Lens Buddy: how far it reaches in a pose. Where its head, its hands, what it holds and its feet are,
// for whatever has to keep all of it in a picture: a clip, a sticker, a small picture of a move.
import { J, bodyRig, newSeen, seenFrom } from "./render/body";
import { HEADS } from "./render/head";
import { HEAD_H, goneOver, type Box, type Frame } from "./render/layout";
import { buildFor, headScale } from "./render/shape";
import { heldBox, riseOver, wearScale } from "./render/wearMeshes";
import { NOTHING_AROUND, type BuddyPose, type BuddyStyle } from "./types";
import { inHand, wearNow } from "./wear";

/** It stands with nothing going on around it, for what follows Lens to go by. */
export const STILL = { magic: "idle", asleep: false, around: NOTHING_AROUND } as const;

/** How high it is over the chin, hair, hat and all. */
export const crownOf = (style: BuddyStyle): number => (1 + riseOver(HEADS[style.who], style.hair, style.wear.head)) * HEAD_H * headScale(style.shape);

/** Where the parts of it that reach out are in a pose, in block units: its head, its hands and elbows, what it holds, and its knees and feet. */
export function partsOf(from: BuddyStyle, pose: BuddyPose): { head: Box; hands: Box[]; elbows: Box[]; held: Box[]; legs: Box[] } {
  const style = wearNow(from, STILL), build = buildFor(style.who, style.shape), thing = inHand(style);
  const rig = bodyRig(pose, build), { headX, headY } = rig, { joints } = seenFrom(build, rig, pose.bodyTurn, newSeen());
  // Where it is once it has glided and gone over. A box that is turned takes up a little more room than what is in it.
  const over = goneOver(UNIT, WHOLE_FRAME, pose), c = Math.cos(over?.angle ?? 0), s = Math.sin(over?.angle ?? 0);
  const placed = ({ x0, x1, y0, y1 }: Box): Box => {
    if (!over) return { x0: x0 + pose.glide, x1: x1 + pose.glide, y0, y1 };
    const x = (x0 + x1) / 2 - over.x, y = (y0 + y1) / 2 - over.y, w = (Math.abs(c) * (x1 - x0) + Math.abs(s) * (y1 - y0)) / 2, h = (Math.abs(s) * (x1 - x0) + Math.abs(c) * (y1 - y0)) / 2;
    const midX = over.x + pose.glide + c * x - s * y, midY = over.y + s * x + c * y;
    return { x0: midX - w, x1: midX + w, y0: midY - h, y1: midY + h };
  };
  const round = (joint: number, r: number): Box => {
    const x = joints[joint * 2], y = joints[joint * 2 + 1];
    return placed({ x0: x - r, x1: x + r, y0: y - r, y1: y + r });
  };
  const handX = joints[J.handL * 2], handY = joints[J.handL * 2 + 1], box = thing ? heldBox(thing.id) : null, [k] = wearScale(build, "hand");
  return {
    head: placed({ x0: headX - HEAD_H / 2, x1: headX + HEAD_H / 2, y0: headY - crownOf(style), y1: headY }),
    hands: [round(J.handL, build.hand), round(J.handR, build.hand)],
    elbows: [round(J.elbowL, ELBOW), round(J.elbowR, ELBOW)],
    held: box ? [placed({ x0: handX + box.x0 * k, x1: handX + box.x1 * k, y0: handY + box.y0 * k, y1: handY + box.y1 * k })] : [],
    legs: [round(J.kneeL, KNEE), round(J.kneeR, KNEE), round(J.footL, build.foot * 0.5), round(J.footR, build.foot * 0.5)],
  };
}
/** Half as wide as an arm is at its elbow, sleeve and all, and a leg at its knee. */
const ELBOW = 0.075;
const KNEE = 0.085;
/** A picture in block units, with all of it in it. */
const UNIT = { unit: 1, x: 0, y: 0, headX: 0, headY: 0 };
const WHOLE_FRAME: Frame = { zoom: 1, aim: 0, whole: true };

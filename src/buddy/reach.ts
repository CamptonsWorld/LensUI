// Lens Buddy: how far it reaches in a pose. Where its head, its hands, what it holds and its feet are,
// for whatever has to keep all of it in a picture: a clip, a sticker, a small picture of a move.
import { J, bodyRig, newSeen, seenFrom } from "./render/body";
import { HEADS } from "./render/head";
import { HEAD_H, goneOver, type Box, type Frame } from "./render/layout";
import { buildFor, headScale } from "./render/shape";
import { graspBox, graspOf } from "./render/grasp";
import { riseOver } from "./render/wearMeshes";
import { NOTHING_AROUND, type BuddyPose, type BuddyStyle } from "./types";
import { inHand, wearNow, type Doing } from "./wear";

/** It stands with nothing going on around it, for what follows Lens to go by. */
export const STILL = { magic: "idle", asleep: false, around: NOTHING_AROUND } as const;

/** How high it is over the chin, hair, hat and all. */
export const crownOf = (style: BuddyStyle): number => (1 + riseOver(HEADS[style.who], style.hair, style.wear.head)) * HEAD_H * headScale(style.shape);

const around = (...all: Box[]): Box => ({ x0: Math.min(...all.map((b) => b.x0)), x1: Math.max(...all.map((b) => b.x1)), y0: Math.min(...all.map((b) => b.y0)), y1: Math.max(...all.map((b) => b.y1)) });

/** Where the parts of it that reach out are in a pose, in block units: its head, its hands and elbows, what it holds, and its knees and feet. `now`: what goes on around it. */
export function partsOf(from: BuddyStyle, pose: BuddyPose, now: Doing = STILL): { head: Box; hands: Box[]; elbows: Box[]; held: Box[]; legs: Box[]; body: Box[] } {
  const style = wearNow(from, now), build = buildFor(style.who, style.shape), thing = inHand(style);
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
  const head = placed({ x0: headX - HEAD_H / 2, x1: headX + HEAD_H / 2, y0: headY - crownOf(style), y1: headY });
  const hands = [round(J.handL, build.hand), round(J.handR, build.hand)], palms = [round(J.handL, build.hand * 0.62), round(J.handR, build.hand * 0.62)], elbows = [round(J.elbowL, ELBOW), round(J.elbowR, ELBOW)], knees = [round(J.kneeL, KNEE), round(J.kneeR, KNEE)];
  const shoulders = [round(J.shoulderL, ELBOW), round(J.shoulderR, ELBOW)], hips = [round(J.hipL, HIP), round(J.hipR, HIP)], feet = [round(J.footL, build.foot * 0.5), round(J.footR, build.foot * 0.5)];
  return {
    head,
    hands,
    elbows,
    held: thing ? [placed(graspBox(thing.id, graspOf(thing.hold, build, rig)))] : [],
    legs: [...knees, ...feet],
    // Its trunk from the chin down, then each arm and each leg in two pieces.
    body: [
      around(placed({ x0: headX, x1: headX, y0: headY, y1: headY }), ...shoulders, ...hips),
      ...[0, 1].flatMap((i) => [around(shoulders[i], elbows[i]), around(elbows[i], palms[i]), around(hips[i], knees[i]), around(knees[i], round([J.ankleL, J.ankleR][i], KNEE), feet[i])]),
    ],
  };
}
/** Half as wide as an arm is at its elbow, sleeve and all, and a leg at its knee and at the hip. */
const ELBOW = 0.075;
const KNEE = 0.085;
const HIP = 0.1;
/** A picture in block units, with all of it in it. */
const UNIT = { unit: 1, x: 0, y: 0, headX: 0, headY: 0 };
const WHOLE_FRAME: Frame = { zoom: 1, aim: 0, whole: true };

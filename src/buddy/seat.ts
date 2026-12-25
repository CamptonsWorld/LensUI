// Lens Buddy: sitting down. On the floor with its legs crossed, or on an edge with them hanging over
// it: how it gets there and back, what goes on top of that, and what gets it up. Pure, like its moves.
import { HANGING, TURN, arm, between, handAt, withHand } from "./arms";
import { foot } from "./bigMoves";
import { BUILDS, legsOf, restAnkleY, type Build } from "./render/body";
import { DEG, mix, smooth } from "./spring";
import type { PoseDelta } from "./types";

/** What it sits on. */
export type Seat = "floor" | "edge";

/** How long it takes to sit down, and to get up again. */
export const SIT_S = 1.15;
export const UP_S = 0.85;

const RAY = BUILDS.ray;
/**
 * On the floor: how far its hips come down, and for each ankle how far it is under its hip, how far in
 * front, and how far its toes are up. The leg on the left of the screen is in front of the other.
 */
const FLOOR = { sink: 0.89, L: { down: 0.06, on: 0.26, toe: 1.1 }, R: { down: 0.02, on: 0.12, toe: 1.4 }, past: 0.02 } as const;
/** Over an edge: its hips come down until its feet hang where they stood, and its knees are this far in front of it. */
const EDGE = { sink: 0.35, on: 0.36, together: 0.03, toe: -0.25 } as const;
/** Its hands on its shins, and on the edge beside it. */
const ON_SHINS = handAt(0.22, 0.9, 0.36, [1, 0.4, 0], [-0.5, 0.8, 0.3], [-0.2, 0.3, -1]);
const ON_EDGE = handAt(0.4, 0.94, 0.06, [1, 0.1, -0.4], [0.35, 0.9, 0.3], [-0.5, 0.2, -0.85]);
/** Held out a little for balance on the way down. */
const STEADY = withHand({ arm: 0.72, armOn: 0.5, fore: 0.2, foreOn: 0.45 }, [0.6, 0.1, 0.8], [0.1, 0.95, -0.1]);

/** How far its hips are down, 0…1 of the way, `e` of the time it takes. Its feet go first. */
const downAt = (e: number): number => smooth(0.1, 1, e);
/** How far its head comes down with them (block units), `e` (0…1) of the way there. */
export const seatDrop = (seat: Seat, e = 1): number => (seat === "floor" ? FLOOR.sink : EDGE.sink) * downAt(e);

/** The line it sits on with its legs over an edge, in block units: the underside of its thighs. */
export const edgeY = (b: Build): number => b.hip[1] + EDGE.sink * legsOf(b) + 0.9 * b.legThick[0];

/** It sits, `e` (0…1) of the way there from standing. `t` counts on while it sits there: over an edge a foot swings now and then. */
export function sitting(d: PoseDelta, seat: Seat, e: number, t = 0): void {
  if (e <= 0) return;
  // Its feet first, then down, and its hands last.
  const legs = smooth(0, 0.5, e), down = downAt(e), hands = smooth(0, 1, e), bent = Math.sin(Math.PI * smooth(0.05, 1, e));
  // It stands on its soles until its hips are nearly down.
  const toes = smooth(0.45, 0.95, e);
  const rest = seat === "floor" ? ON_SHINS : ON_EDGE;
  for (const side of ["L", "R"] as const) arm(d, side, between(between(HANGING, STEADY, hands), between(STEADY, rest, hands), hands), 1);
  d.pitch -= 9 * DEG * bent;
  d.lift -= 0.015 * bent;
  if (seat === "floor") {
    d.sink += FLOOR.sink * down;
    d.knees = Math.max(d.knees, legs);
    for (const side of ["L", "R"] as const) {
      const { down: under, on, toe } = FLOOR[side];
      foot(d, side, -(RAY.stance + FLOOR.past) * legs, Math.max(0, mix(0, restAnkleY(RAY) - RAY.hip[1] - under - FLOOR.sink, down)), on * legs, toe * toes);
    }
    return;
  }
  d.sink += EDGE.sink * down;
  d.aloft = Math.max(d.aloft, legs);
  d.edge = Math.max(d.edge, hands);
  // One foot and then the other, in no hurry, and then for a while neither.
  const swings = smooth(0.9, 1, e) * (0.5 - 0.5 * Math.cos((TURN * t) / 13)) ** 2;
  for (const [side, way] of [["L", 1], ["R", -1]] as const) {
    const swing = way * Math.sin(TURN * 0.55 * t) * swings;
    foot(d, side, -EDGE.together * legs, 0.05 * Math.abs(swing), (EDGE.on + 0.1 * swing) * legs, (EDGE.toe + 0.3 * swing) * legs);
  }
}

/** A layer that goes over that, with `k` (0…1) of what it does with its legs left out: they are busy sitting. */
export function offItsFeet(d: PoseDelta, k: number): PoseDelta {
  if (k <= 0) return d;
  const sat = { ...d };
  for (const part of WITH_LEGS) sat[part] *= 1 - k;
  return sat;
}
const WITH_LEGS = [
  "hop", "crouch", "hips", "stepOutL", "stepUpL", "stepOnL", "toeL", "stepOutR", "stepUpR", "stepOnR", "toeR", "knees", "sink", "flip", "glide",
] as const satisfies readonly (keyof PoseDelta)[];

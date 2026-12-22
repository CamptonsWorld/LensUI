// Lens Buddy's rig in three dimensions, through every move: the round body is drawn from these
// joints at every angle, so a limb that changed length, an elbow that left its shoulder or a hand
// that went through the chest would show from the side or behind even when the front looks right.
import { describe, expect, test } from "bun:test";
import { BuddyEngine } from "../buddy/engine";
import { MOVES } from "../buddy/moves";
import { BUILDS, DEPTH, J, bodyRig, jointDepths } from "../buddy/render/body";
import { SHAPE_PRESETS, buildFor } from "../buddy/render/shape";
import type { BuddyWho } from "../buddy/types";

const WHO: BuddyWho[] = Object.keys(BUILDS) as BuddyWho[];
const SHAPES = ["drawn", "small", "tall"];

/** Every pose a move passes through, a tenth of a second apart, after the figure has stood a moment. */
function* posesOf(move: string): Generator<ReturnType<BuddyEngine["step"]>> {
  const e = new BuddyEngine({ seed: 3 });
  e.level = "passive";
  e.settle();
  for (let t = 0; t < 0.5; t += 1 / 60) e.step(1 / 60);
  if (move !== "idle") e.perform(move as never);
  for (let t = 0; t < 3; t += 1 / 60) {
    const p = e.step(1 / 60);
    if (Math.round(t * 60) % 6 === 0) yield p;
  }
}

const at = (j: Float32Array, z: Float32Array, k: number) => [j[k * 2], j[k * 2 + 1], z[k]] as const;
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe("the rig in three dimensions", () => {
  for (const who of WHO)
    for (const shapeId of SHAPES)
      test(`${who}, ${shapeId}: limbs keep their length and no hand or elbow goes through the trunk, in every move`, () => {
        const shape = SHAPE_PRESETS.find((p) => p.id === shapeId)!.shape;
        const b = buildFor(who, shape);
        const trouble: string[] = [];
        for (const m of ["idle", ...MOVES.map((x) => x.id)]) {
          for (const pose of posesOf(m)) {
            const rig = bodyRig(pose, b);
            const z = jointDepths(b, rig);
            const j = rig.joints;
            for (const [sh, el, wr, name] of [[J.shoulderL, J.elbowL, J.wristL, "left"], [J.shoulderR, J.elbowR, J.wristR, "right"]] as const) {
              // Seen from the front an arm can only look shorter; in 3D it is always its full length.
              const upper = dist(at(j, z, sh), at(j, z, el)), fore = dist(at(j, z, el), at(j, z, wr));
              if (Math.abs(upper - b.upperArm) > 0.012 * b.upperArm + 0.002) trouble.push(`${m}: ${name} upper arm ${upper.toFixed(3)} not ${b.upperArm.toFixed(3)}`);
              if (Math.abs(fore - b.foreArm) > 0.012 * b.foreArm + 0.002) trouble.push(`${m}: ${name} forearm ${fore.toFixed(3)} not ${b.foreArm.toFixed(3)}`);
              // An elbow or a wrist inside the trunk's core: within its middle two thirds across and
              // no further forward than its front.
              for (const k of [el, wr]) {
                const [x, y, zz] = at(j, z, k);
                const t = rig.torso;
                for (let part = 0; part < 3; part++) {
                  const cx = t[part * 4], cy = t[part * 4 + 1], hw = t[part * 4 + 2], hh = t[part * 4 + 3];
                  const depth = hw * [DEPTH.chest, DEPTH.waist, DEPTH.hips][part];
                  const u = (x - cx) / (hw * 0.66), v = (y - cy) / (hh * 0.8), w = zz / (depth * 0.8);
                  if (u * u + v * v + w * w < 1) trouble.push(`${m}: ${name} ${k === el ? "elbow" : "wrist"} inside the ${["chest", "waist", "hips"][part]}`);
                }
              }
            }
          }
        }
        expect([...new Set(trouble)].slice(0, 12)).toEqual([]);
      });
});

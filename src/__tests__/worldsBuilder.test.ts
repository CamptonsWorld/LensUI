// The builder of worlds (tools/worlds/sculpt.ts): the light it bakes into every disc.
import { describe, expect, test } from "bun:test";
import { DISC, DISC_BYTES } from "../studio/backdrop/engine/world-file";
import { Scene, sculpt } from "../../tools/worlds/sculpt";
import { box, shape, sphere, type Shape } from "../../tools/worlds/shapes";

/** A small scene of a few shapes, and how open to the sky (0 to 1) its lawn is: in the open, and at the foot of what stands on it. */
function lawn(ground: Shape, add: (scene: Scene) => void = () => {}) {
  const scene = new Scene("lawn", "Lawn", {});
  scene.add(ground, scene.material("grass", { surface: "grass", gain: 1 }));
  add(scene);
  const { header, discs } = sculpt(scene, { cell: 0.07, turn: 0.2 }).world;
  const view = new DataView(discs.buffer, discs.byteOffset);
  const near = (x: number, z: number) => {
    const open: number[] = [];
    for (let o = 0; o < discs.length; o += DISC_BYTES) {
      const at = [0, 1, 2].map((k) => header.low[k] + (view.getUint16(o + k * 2, true) / 65535) * header.size[k]);
      if (discs[o + 14] === DISC.still && Math.abs(at[1]) < 0.03 && Math.hypot(at[0] - x, at[2] - z) < 0.2) open.push(discs[o + 10] / 255);
    }
    return open.reduce((sum, v) => sum + v, 0) / open.length;
  };
  return { open: near(1, 0), foot: near(-0.45, 0), header };
}
const flat = box(0, -0.2, 0, 1.6, 0.2, 1.2);

describe("the light of a world", () => {
  test("a lawn gets the same light however its shape measures distance", () => {
    // A hill, or anything that is drawn out, says that it is nearer than it is.
    const drawn = shape((x, y, z) => flat.dist(x, y, z) * 0.45, flat.centre, flat.reach);
    const [plain, other] = [lawn(flat), lawn(drawn)];
    expect(plain.open).toBeGreaterThan(0.8);
    expect(other.open).toBeCloseTo(plain.open, 1);
  });

  test("what stands on it makes it darker around its foot, and somebody who runs about doesn't", () => {
    const stone = (scene: Scene, part?: number) => scene.add(sphere(-0.45, 0.3, 0, 0.3), scene.material("stone", { surface: "rock", gain: 1 }), { part });
    const [bare, still, runs] = [
      lawn(flat),
      lawn(flat, (scene) => stone(scene)),
      lawn(flat, (scene) => stone(scene, scene.part({ with: { who: scene.follower({ home: [-0.45, 0, 0], front: [0, 0, 1], from: [-1, 0, -1], to: [1, 0, 1], speed: 1 }) } }))),
    ];
    expect(still.foot).toBeLessThan(bare.foot - 0.15);
    expect(runs.foot).toBeCloseTo(bare.foot, 1);
    expect(runs.header.followers?.length).toBe(1);
  });
});

// The builder of worlds (tools/worlds): the light it bakes into every disc, and the way of a marble.
import { describe, expect, test } from "bun:test";
import { WorldTouch, defaultWorld, onPicture, viewWorld } from "../studio/backdrop/engine";
import { DISC, DISC_BYTES, type Vec3 } from "../studio/backdrop/engine/world-file";
import { Followers } from "../studio/backdrop/engine/world-follow";
import { carried } from "../studio/backdrop/engine/world-touch";
import { route } from "../../tools/worlds/extras";
import { Kit } from "../../tools/worlds/kit";
import { Scene, sculpt, Thing } from "../../tools/worlds/sculpt";
import { box, shape, sphere, type Shape } from "../../tools/worlds/shapes";
import { birdOf, flies } from "../../tools/worlds/wings";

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

test("a marble is where its way says, when it says so", () => {
  const scene = new Scene("run", "Run", {});
  const marble = { home: [0, 2, 0] as Vec3, from: [-2, 0, 0] as Vec3, to: [2, 2, 0.1] as Vec3, speed: 1.6, shy: { near: 0.05 } };
  const places: Vec3[] = [[1.5, 1.6, 0], [-1.2, 1.1, 0], [0.8, 0.4, 0]];
  const { acts, at } = route(scene, scene.follower(marble), places, 0.5);
  expect(at.length).toBe(places.length);
  const run = new Followers([marble]);
  let sent = 0;
  places.forEach((place, i) => expect(at[i]).toBeGreaterThan(i ? at[i - 1] : 0.5));
  for (let t = 0, i = 0; i < places.length; t += 1 / 120) {
    for (; sent < acts.length && acts[sent].after <= t; sent++) {
      const act = acts[sent];
      if (act.do === "send") run.send(0, act.to, act.seconds);
    }
    run.step({ dt: 1 / 120, phase: 0, loop: 20, pointer: null });
    if (t < at[i]) continue;
    const here = run.carrier(0).place(marble.home);
    expect(Math.hypot(...here.map((v, k) => v - places[i][k]))).toBeLessThan(0.12);
    i++;
  }
});

test("a bird sits with folded wings, flies to the pointer with both of them on, and hovers there", () => {
  const scene = new Scene("bird", "Bird", {});
  const kit = new Kit(scene, 1);
  scene.add(flat, kit.mat("grass"));
  const [home, pointed]: Vec3[] = [[-0.8, 0.4, 0.2], [0.7, 0.9, 0.4]];
  const { body, wings, rest } = flies(scene, birdOf(kit, { coat: "cloth" }), home, { yaw: 0.6, size: 0.8, rest: new Thing().add(sphere(0, 0.1, 0, 0.1), kit.mat("cloth")), from: [-1.4, 0.2, 0.1], to: [1.4, 1.2, 0.5], speed: 2 });
  const { world } = sculpt(scene, { cell: 0.07, turn: 0.2 });
  const { parts } = world.header;
  const touch = new WorldTouch(world);
  const view = viewWorld(world.header, defaultWorld("bird"), 1600, 900);
  let now = 0;
  const after = (seconds: number) => {
    for (const until = now + seconds; now < until; ) touch.pose({ eye: view.eye, now: (now += 1 / 30), phase: (now / 20) * Math.PI * 2, loop: 20, lamps: [1, 1] });
    const { parts: posed } = touch.pose({ eye: view.eye, now, phase: (now / 20) * Math.PI * 2, loop: 20, lamps: [1, 1] });
    const here = (part: number, p: Vec3) => carried(posed, part, p);
    return { sits: here(rest!, home)[1] > -10, flies: here(body, home)[1] > -10, at: here(body, home), loose: wings.map((part) => Math.hypot(...here(part, parts[part].pivot).map((v, k) => v - here(body, parts[part].pivot)[k]))) };
  };
  expect(after(0.1)).toMatchObject({ sits: true, flies: false });
  const p = onPicture(view, pointed);
  touch.point([(p.x + 1) / 2, (1 - p.y) / 2]);
  for (const seconds of [0.4, 0.13, 0.13, 0.13, 3, 0.13]) {
    const bird = after(seconds);
    expect(bird).toMatchObject({ sits: false, flies: true });
    for (const loose of bird.loose) expect(loose).toBeLessThan(0.002);
  }
  expect(after(0).at[0]).toBeGreaterThan(0.3);
  touch.point(null);
  expect(after(8)).toMatchObject({ sits: true, flies: false });
});

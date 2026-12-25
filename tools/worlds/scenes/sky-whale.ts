import { cloud, lathe, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, clamp, cone, ellipsoid, flat, fract, melted, noise, placed, pole, shape, sphere, tipped, together, type Vec3 } from "../shapes";
import { flies } from "../wings";

export function skyWhale(): Scene {
  const scene = new Scene("sky-whale", "Sky whale", { rock: "#4F6AA8", grass: "#78BE6E", wall: "#FFF0DA", roof: "#E9705A", wood: "#96684C", water: "#74C6F2", light: "#FFD789", pine: "#3D8A7C", cloth: "#D9495A", bloom: "#F8A6C6", metal: "#93A0BE", snow: "#FFF6F1" });
  scene.about = "An old whale carries a village through the evening, and its calf swims to your pointer.";
  scene.words = "flying dream sunset floating magic seagull";
  scene.view = { yaw: 0.4, pitch: 0.26, distance: 17, target: [0, 0.5, 0] };
  scene.light = "dusk";
  scene.key = [-0.35, 0.72, 0.6];
  scene.sky = skyLike("nature-sky-islands", { loop: 40 });
  const kit = new Kit(scene, 503);
  // Evening light shines through a cloud, so its shaded side is never dark.
  kit.mat("cloud", { surface: "snow", gain: 1.15, glow: 0.5, grain: 0.04, soft: true });
  kit.mat("white", { glow: 0.4 });
  const [hide, belly, dark, white, wood, stone, brass] = [kit.mat("hide", { surface: "rock", gain: 1.05, grain: 0.07 }), kit.mat("belly", { surface: "snow", gain: 1.1, glow: 0.24, grain: 0.04 }), kit.mat("black"), kit.mat("white"), kit.mat("wood"), kit.mat("stone"), kit.mat("brass")];

  // ── the whale, swimming to +x: thin at the tail, round and blunt at the head ──
  const [tail, nose] = [-2.3, 2.55];
  const share = (x: number) => clamp((x - tail) / (nose - tail), 0, 1);
  const round = (x: number) => 0.13 + 1.3 * Math.pow(share(x), 0.9) * Math.sqrt(Math.max(0, 1 - share(x) ** 4));
  const spine = (x: number) => 0.075 * Math.max(0, 0.6 - x) ** 2 - 0.06 * Math.max(0, x - 1) ** 2;
  /** Dark above, pale and pleated below, with a mouth and old scars. */
  const skin = (x: number, y: number, z: number) => {
    const r = Math.max(0.1, round(x));
    const up = (y - spine(x)) / r;
    const mouth = -0.36 + 0.24 * clamp((2.45 - x) / 1.15, 0, 1) ** 2;
    if (x > 1.25 && Math.abs(y - mouth) < 0.022) return { mat: dark, tone: 1.4 };
    const pale = up < -0.3 + 0.12 * noise(x * 1.6, 2, z * 1.6) || (x > 1.25 && y < mouth);
    if (pale) return { mat: belly, tone: fract(Math.atan2(z, spine(x) - y) / 0.17) < 0.24 && x > -0.9 ? 0.7 : 0.96 };
    const spot = noise(x * 5.5, y * 5.5, z * 5.5);
    return { mat: hide, tone: (spot > 0.42 ? 1.5 : 0.94) + 0.22 * clamp(up, 0, 1) + 0.08 * noise(x * 2, y * 9, z * 2) };
  };
  scene.add(shape((x, y, z) => Math.max((flat((y - spine(x)) / 0.94, z) - round(x)) * 0.66, tail + 0.35 - x, x - nose), [0.12, 0.05, 0], 2.65), skin);

  // The tail beats up and down, slowly.
  const root: Vec3 = [-1.45, spine(-1.45), 0];
  const beat = scene.part({ pivot: root, axis: [0, 0, 1], swing: 0.1, beats: 3, near: { reach: 0.7, turn: -0.14, at: [-2.62, 0.95, 0] } });
  const tip: Vec3 = [-2.62, 0.95, 0];
  const flukes = shape(
    (x, y, z) => {
      const [back, w] = [tip[0] - x, Math.abs(z)];
      return Math.max(Math.abs(y - tip[1]) - 0.055 * (1 - 0.6 * w), back - 0.26 - 0.3 * w, 0.6 * Math.pow(w, 1.35) - 0.16 - back, w - 1.02) * 0.75;
    },
    [tip[0] - 0.25, tip[1], 0],
    1.15
  );
  scene.add(melted(0.12, pole(root, tip, 0.36, 0.1), tipped(flukes, tip, [0, 0, 1], -0.5)), (x, y, z, _nx, ny) => (ny < -0.35 ? { mat: belly, tone: 0.95 } : { mat: hide, tone: 0.98 + 0.1 * noise(x * 3, y * 3, z * 3) }), { part: beat });
  // Two long fins that row.
  const fins = [1, -1].map((side) => {
    const at: Vec3 = [1.0, -0.42, side * 0.78];
    const fin = scene.part({ pivot: at, axis: [side, 0, 0], swing: 0.17, beats: 2, start: 0.8, near: { reach: 0.6, turn: -0.16 } });
    const blade = shape((x, y, z) => ellipsoid(0, 0, 0.62, 0.24 * (1 - 0.25 * clamp(z / 1.2, 0, 1)), 0.06, 0.74).dist(x + 0.16 * z * z, y, z) * 0.8, [-0.1, 0, 0.62], 0.95);
    const low = tipped(blade, [0, 0, 0], [1, 0, 0], 0.42);
    scene.add(placed(low, at, side > 0 ? -0.55 : Math.PI + 0.55), (_x, _y, _z, _nx, ny) => (ny < 0 ? { mat: belly, tone: 0.95 } : { mat: hide, tone: 1.05 }), { part: fin });
    return fin;
  });
  // An eye on each side, under a heavy lid that can close.
  const lids = [1, -1].map((side) => {
    const at: Vec3 = [1.62, -0.02, side * 0.93];
    scene.add(ellipsoid(at[0], at[1], at[2] - side * 0.04, 0.15, 0.14, 0.07), belly, { shadow: false });
    scene.add(ellipsoid(at[0], at[1], at[2] - side * 0.01, 0.105, 0.105, 0.06), dark, { shadow: false });
    scene.add(sphere(at[0] + 0.035, at[1] + 0.04, at[2] + side * 0.035, 0.034), white, { shadow: false });
    const lid = scene.part({ pivot: at, near: { reach: 0.6, move: [0, 0.06, 0] } });
    scene.add(shape((x, y, z) => Math.max(ellipsoid(at[0], at[1] + 0.02, at[2] - side * 0.025, 0.165, 0.16, 0.1).dist(x, y, z), at[1] + 0.075 - y), [at[0], at[1] + 0.12, at[2]], 0.18), { mat: hide, tone: 1.2 }, { part: lid });
    return lid;
  });

  // ── the village: a strip of meadow along its back ──
  const ground = (x: number, z: number) => 0.86 + 0.13 * x - 0.05 * x * x - 0.12 * z * z + 0.03 * noise(x * 2, 1, z * 2);
  const inside = (x: number, z: number) => flat((x - 0.05) / 1.55, z / 0.74) + 0.07 * noise(x * 2.4, 5, z * 2.4) - 1;
  const path = (x: number, z: number) => Math.abs(z - 0.2 - 0.1 * Math.sin(x * 2.4)) - 0.075;
  const [grass, soil, sand] = [kit.mat("grass"), kit.mat("soil"), kit.mat("sand")];
  scene.add(
    shape((x, y, z) => Math.max(y - ground(x, z), ground(x, z) - 0.42 - 0.12 * noise(x * 3, 2, z * 3) - y, inside(x, z) * 0.6) * 0.8, [0.05, 0.7, 0], 1.75),
    (x, y, z, _nx, ny) => {
      if (ny > 0.4 && y > ground(x, z) - 0.09) return path(x, z) < 0.03 * noise(x * 7, 1, z * 7) ? { mat: sand, tone: 0.92 + 0.12 * noise(x * 9, 2, z * 9) } : { mat: grass, tone: 0.92 + 0.28 * noise(x * 3, 0, z * 3) };
      return y > ground(x, z) - 0.17 - 0.06 * noise(x * 6, 1, z * 6) ? { mat: grass, tone: 0.75 } : { mat: soil, tone: 0.95 + 0.2 * noise(x * 6, y * 6, z * 6) };
    }
  );
  const on = (x: number, z: number): Vec3 => [x, ground(x, z), z];
  const blue = kit.mat("blue roof", { surface: "pine", gain: 1.05, grain: 0.1 });
  scene.put(kit.house({ w: 0.36, d: 0.27, h: 0.42, roof: 0.32, door: -0.12, windows: [["front", 0.17, 0.27, 0.07, 0.08], ["right", 0, 0.27, 0.07, 0.08]], chimney: { x: -0.2, z: -0.1 } }), on(0.88, -0.22), { yaw: 0.12, size: 0.95 });
  scene.put(kit.house({ w: 0.3, d: 0.25, h: 0.38, roof: 0.28, roofMat: blue, door: 0.1, windows: [["front", -0.14, 0.24, 0.07, 0.075], ["left", 0, 0.24, 0.06, 0.07]], chimney: null }), on(-0.08, -0.27), { yaw: -0.08, size: 0.95 });
  scene.put(kit.house({ w: 0.25, d: 0.22, h: 0.34, roof: 0.26, walls: "planks", door: 0, windows: [["right", 0, 0.22, 0.055, 0.06]], chimney: { x: 0.1, z: -0.08 } }), on(-0.92, -0.16), { yaw: 0.35, size: 0.95 });
  // A bell tower between them.
  const tower = on(0.42, -0.42);
  const bellAt: Vec3 = [tower[0], tower[1] + 0.95, tower[2]];
  scene.put(
    new Thing()
      .add(box(0, 0.38, 0, 0.13, 0.42, 0.13, 0.01), (x, y, z, nx) => kit.masonry("stone", stone)(Math.abs(nx) > 0.6 ? z : x, y, x, y, z))
      .add(together(...[-0.1, 0.1].flatMap((x) => [-0.1, 0.1].map((z) => pole([x, 0.78, z], [x, 1.08, z], 0.022)))), wood)
      .add(cone(0, 1.2, 0, 0.21, 0.01, 0.13), (_x, y, _z) => ({ mat: kit.mat("roof"), tone: fract(y / 0.07) < 0.25 ? 0.7 : 1 }))
      .add(sphere(0, 1.35, 0, 0.026), brass),
    tower
  );
  const bell = scene.part({ pivot: [bellAt[0], bellAt[1] + 0.12, bellAt[2]], axis: [0, 0, 1], near: { reach: 0.32, turn: 0.22 } });
  scene.add(lathe([bellAt[0], bellAt[1] - 0.09, bellAt[2]], [[0, 0.085], [0.05, 0.062], [0.13, 0.05], [0.17, 0.02]]), { mat: brass, tone: 1.35 }, { part: bell });
  for (const [x, z, h] of [[1.2, -0.42, 0.62], [-0.52, -0.4, 0.7], [-1.28, 0.08, 0.5]]) scene.put(kit.tree(h, h * 0.42, { mat: "leaf", with: "bloom" }), on(x, z));
  scene.put(kit.lampPost(0.34, { reach: 0.8, power: 1.2 }), on(0.42, 0.36), { size: 0.85 });
  scene.put(kit.lampPost(0.34, { reach: 0.8, power: 1.2 }), on(-0.55, 0.34), { size: 0.85 });
  scene.put(kit.fence([on(-0.35, 0.56), on(-0.05, 0.6), on(0.25, 0.6), on(0.55, 0.58), on(0.85, 0.53)], { h: 0.16, rails: [0.07, 0.13], mat: "trim" }));
  scene.put(person(kit, { coat: "cloth", legs: "iron", hat: "straw", hatMat: "sand", wave: true }), on(1.12, 0.33), { yaw: 0.5, size: 0.72, looks: 0.9 });
  scene.put(person(kit, { coat: "water", legs: "dark", hat: "none" }), on(-0.12, 0.2), { yaw: 1.4, size: 0.66, looks: 1.1 });
  kit.tufts(210, [1.6, 0.74], ground, (x, z) => inside(x, z) < -0.06 && path(x, z) > 0.05 && z > -0.12, { flowers: ["bloom", "white", "brass"], often: 0.24, tall: 0.7 });

  // ── a boat under a small balloon, tied to its side ──
  const berth: Vec3 = [-0.62, 0.62, 1.42];
  const skiff = scene.part({ pivot: berth, axis: [1, 0, 0], swing: 0.05, move: [0, 0.05, 0], beats: 2, near: { reach: 0.5, turn: 0.12 } });
  const canvas = kit.mat("canvas", { surface: "cloth", gain: 1.05, grain: 0.05 });
  scene.put(
    new Thing()
      .with(kit.boat(0.62, { hull: "wall", stripe: "cloth", oars: false }))
      .add(ellipsoid(0, 0.78, 0, 0.27, 0.23, 0.44), (x, y, z) => (fract((Math.atan2(x, y - 0.78) / 6.2832) * 6) < 0.5 || Math.abs(z) > 0.38 ? canvas : white))
      .add(together(pole([0.1, 0.06, 0.2], [0.14, 0.64, 0.24], 0.009), pole([-0.1, 0.06, 0.2], [-0.14, 0.64, 0.24], 0.009), pole([0.1, 0.06, -0.2], [0.14, 0.64, -0.24], 0.009), pole([-0.1, 0.06, -0.2], [-0.14, 0.64, -0.24], 0.009)), wood)
      .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.012, Math.abs(y - 0.8) - 0.13 - (-z - 0.42) * 0.4, Math.abs(z + 0.48) - 0.1), [0, 0.8, -0.48], 0.24), canvas)
      .with(person(kit, { coat: "leaf", legs: "dark", hat: "cap", hatMat: "cloth", sits: true }), [0, 0.12, -0.02], 0, 0.7)
      .add(box(0, 0.12, 0.28, 0.03, 0.04, 0.03, 0.006), kit.mat("lit"), { shadow: false })
      .lamp([0, 0.2, 0.32], { reach: 0.6, power: 1.2, halo: 0.4 }),
    berth,
    { yaw: 1.75, part: skiff }
  );

  // ── company: gulls round the tower, small fish under the chin, clouds below and behind ──
  const flock = scene.part({ pivot: [0.4, 0, -0.1], turns: 1 });
  for (let i = 0; i < 4; i++) {
    const a = i * 0.5 + 0.4;
    scene.put(kit.bird("white", "white", "brass", { flying: true }), [0.4 + Math.sin(a) * 1.35, 2.15 + 0.16 * (i % 2), -0.1 + Math.cos(a) * 1.35], { yaw: a + Math.PI / 2, size: 0.8, part: flock });
  }
  const shoal = scene.part({ pivot: [1.9, -1.1, 0.7], move: [0.14, 0.05, 0], beats: 2, start: 1, near: { reach: 0.55, move: [0.34, -0.14, -0.1], at: [2.0, -1.2, 0.9] } });
  for (let i = 0; i < 5; i++) scene.put(kit.fish(0.2 + 0.05 * shadeOf(i, 3), "roof", "brass", { stripes: "white" }), [1.55 + 0.24 * i, -1.12 - 0.12 * (i % 3), 0.95 - 0.16 * (i % 2)], { yaw: Math.PI / 2, part: shoal });
  for (const [x, y, z, w, start] of [[-1.7, -1.25, 1.1, 1.5, 0], [0.35, -1.75, 0.7, 1.9, 1.6], [2.5, -1.7, -0.5, 1.5, 3], [-2.9, -0.55, -1.0, 1.2, 4.2], [2.75, 1.35, -1.4, 0.95, 5]]) {
    const drift = scene.part({ pivot: [x, y, z], move: [0.16, 0, 0], beats: 1, start });
    scene.put(cloud(kit, w, Math.round(x * 3 + 20)), [x, y, z], { yaw: 0.35, part: drift });
  }

  // ── its calf, which swims to the pointer with two fins and a tail ──
  const young = kit.mat("calf", { surface: "rock", gain: 1.5, glow: 0.2, grain: 0.06 });
  const coat = (x: number, y: number, z: number) => (y < -0.045 + 0.03 * noise(x * 6, 1, z * 6) ? { mat: belly, tone: fract(x / 0.045) < 0.3 && z > 0 ? 0.76 : 1 } : { mat: young, tone: noise(x * 9, y * 9, z * 9) > 0.42 ? 1.3 : 1 });
  const CALF: Vec3 = [0.1, -0.85, 1.9];
  const [ahead, side]: Vec3[] = [[Math.sin(1.2), 0, Math.cos(1.2)], [Math.cos(1.2), 0, -Math.sin(1.2)]];
  const { who: calf } = flies(
    scene,
    {
      body: new Thing()
        .add(melted(0.07, ellipsoid(0, 0, 0.08, 0.16, 0.155, 0.25), ellipsoid(0, 0.012, -0.14, 0.11, 0.1, 0.22)), coat)
        .add(together(sphere(-0.15, 0.01, 0.18, 0.027), sphere(0.15, 0.01, 0.18, 0.027)), dark, { shadow: false })
        .add(together(sphere(-0.168, 0.022, 0.19, 0.011), sphere(0.168, 0.022, 0.19, 0.011)), white, { shadow: false }),
      wing: (s) => new Thing().add(tipped(ellipsoid(s * 0.11, 0, -0.03, 0.13, 0.022, 0.058), [0, 0, 0], [0, 1, 0], s * 0.35), { mat: young, tone: 0.9 }),
      shoulder: [0.12, -0.06, 0.12],
    },
    CALF,
    { yaw: 1.2, size: 1.4, flaps: 0.4, beats: 7, from: [-2.4, -1.1, 2.05], to: [2.4, 2.1, 2.1], speed: 1.6, strolls: 12 }
  );
  const root2: Vec3 = [CALF[0] - ahead[0] * 0.42, CALF[1] + 0.017, CALF[2] - ahead[2] * 0.42];
  const wags = scene.part({ pivot: root2, axis: side, swing: 0.34, beats: 7, move: [0, -0.02, 0], with: { who: calf } });
  scene.put(
    new Thing().add(melted(0.03, pole([0, 0, 0.05], [0, 0.01, -0.2], 0.075, 0.032), ...[-1, 1].map((s) => tipped(ellipsoid(s * 0.09, 0.012, -0.24, 0.12, 0.022, 0.058), [0, 0.012, -0.21], [0, 1, 0], -s * 0.45))), coat),
    root2,
    { yaw: 1.2, size: 1.4, part: wags }
  );

  const hole: Vec3 = [1.72, spine(1.72) + round(1.72) * 0.94, 0];
  scene.add(ellipsoid(hole[0], hole[1] + 0.005, 0, 0.09, 0.02, 0.05), { mat: dark, tone: 1.3 }, { shadow: false });
  const spout = scene.burst({ at: hole, count: 320, mat: [kit.mat("splash"), white, kit.mat("water")], r: 0.05, speed: 3.1, gravity: 3.6, seconds: 2.2, spread: 0.24, wide: 0.06 });
  const song = kit.mat("song", { surface: "light", gain: 1.05, glow: 0.9, soft: true });
  const tune = scene.burst({ at: [2.35, 0.25, 0.75], count: 34, mat: [song, kit.mat("song pink", { surface: "bloom", gain: 1.2, glow: 0.8, soft: true })], r: 0.052, speed: 0.75, gravity: -0.15, seconds: 2.6, spread: 0.7, way: [0.7, 0.6, 0.4], wide: 0.12, light: [1, 1, 0, 0] });
  const peal = scene.burst({ at: bellAt, count: 30, mat: song, r: 0.044, speed: 0.95, gravity: 0.1, seconds: 1.6, ball: true, wide: 0.05, light: [1, 1, 0, 0] });
  const spray = scene.burst({ who: calf, at: [CALF[0] + ahead[0] * 0.1, CALF[1] + 0.2, CALF[2] + ahead[2] * 0.1], count: 80, mat: [kit.mat("splash"), white], r: 0.036, speed: 1.6, gravity: 3.2, seconds: 1.2, spread: 0.3, wide: 0.03 });
  scene.spot("Let the whale spout", [hole[0], hole[1] + 0.05, 0.1], 0.42, act.burst(spout), act.burst(spout, 0.5), act.swing(beat, 2.4, { turn: -0.22 }));
  scene.spot("Say hello to the whale", [1.75, -0.1, 0.95], 0.5, ...lids.map((lid) => act.bow(lid, 0.8, [0, -0.16, 0], 0.2)), ...lids.map((lid) => act.bow(lid, 0.6, [0, -0.16, 0], 1.3)), act.burst(tune, 0.4), act.burst(tune, 1.5), act.swing(fins[0], 3, { turn: -0.5 }));
  scene.spot("Make the calf turn a somersault", { who: calf, at: CALF }, 0.42, act.spin({ who: calf, through: [CALF[0], CALF[1] + 0.3, CALF[2]], along: side }, 1.5, -1), act.burst(spray, 1.45), act.burst(spray, 1.8));
  scene.spot("Ring the village bell", [bellAt[0], bellAt[1] + 0.05, bellAt[2]], 0.3, act.swing(bell, 3, { turn: 0.8 }), act.burst(peal, 0.15), act.burst(peal, 0.9));
  scene.spot("Cast off the boat", [berth[0], berth[1] + 0.5, berth[2]], 0.5, act.go(skiff, 12, { move: [-1.6, 1.35, 0.3] }), act.bow(skiff, 12, [0.2, 0.35, 0.7]));
  scene.spot("Wave the tail", [-2.45, 0.9, 0.2], 0.62, act.swing(beat, 3.2, { turn: -0.62 }), act.swing(beat, 2.2, { turn: 0.4, after: 1.5 }));
  scene.spot("Switch the village lights", [0.42, ground(0.42, 0.36) + 0.38, 0.36], 0.26, act.lamps(0));
  return scene;
}

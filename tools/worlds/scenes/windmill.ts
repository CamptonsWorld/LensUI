import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, burstOf, cloud, lathe, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, ellipsoid, flat, fract, noise, pole, shape, sphere, step, tipped, together, type Vec3 } from "../shapes";

export function windmill(): Scene {
  const scene = new Scene("windmill", "Windmill", { rock: "#8B8A86", grass: "#6FB04A", wall: "#F1E7D2", roof: "#C1553F", wood: "#8A5F40", water: "#4FA7DC", light: "#FFD24F", pine: "#4C8F3F", cloth: "#E43F4E", bloom: "#F27FB2", metal: "#6A7786", snow: "#FBFAF4" });
  scene.about = "Rows of tulips beside a canal on a bright day. The sails turn, the sheep graze and a barge waits.";
  scene.words = "mill holland dutch netherlands spring flowers farm bread";
  scene.view = { yaw: 0.42, pitch: 0.36, distance: 17, target: [0, 0.75, 0] };
  scene.light = "day";
  scene.key = [-0.5, 0.68, 0.54];
  scene.sky = skyLike("look-meadow", { handles: [{ x: 0.7, y: 0.3 }, { x: 0.5, y: 0.78 }] });
  const kit = new Kit(scene, 41);
  const [grass, wood, white, red, stone, trim] = [kit.mat("grass"), kit.mat("wood"), kit.mat("white"), kit.mat("cloth"), kit.mat("stone"), kit.mat("trim")];

  // ── the field: a canal along the front, a path across ──
  const canal = (z: number) => Math.abs(z - 1.38) - 0.36;
  const path = (x: number, z: number) => Math.abs(x + 0.62 - 0.1 * Math.sin(z * 2.4)) - 0.17;
  const hill = (x: number, z: number) => 0.035 * noise(x * 1.2, 1, z * 1.2) - 0.24 * step(0.1, -0.12, canal(z)) + 0.05 * step(0.3, 0.12, Math.abs(canal(z) - 0.05));
  kit.slab({
    w: 3,
    d: 2.15,
    deep: 0.72,
    hill,
    paint: (x, z) => {
      if (path(x, z) < 0.05 * noise(x * 7, 1, z * 7) && canal(z) > 0.05) return { mat: kit.mat("sand"), tone: 0.88 + 0.1 * noise(x * 8, 2, z * 8) };
      if (z < 0.86 && z > -0.62 && x > -0.35) return { mat: kit.mat("soil"), tone: 1.1 + 0.2 * noise(x * 6, 0, z * 6) };
      return { mat: grass, tone: 1 + 0.2 * noise(x * 2, 0, z * 2) };
    },
  });
  const water = kit.mat("water");
  scene.add(box(0, -0.1, 1.38, 2.99, 0.03, 0.4), (x, _y, z) => ({ mat: water, tone: 0.95 + 0.12 * noise(x * 2.2, 1, z * 5) + (canal(z) > -0.07 ? 0.3 : 0) }), { moves: DISC.glint, shadow: false });

  // ── tulips, row by row ──
  const colours = [red, kit.mat("yellow", { surface: "light", gain: 1.02, grain: 0.1 }), kit.mat("bloom"), white, kit.mat("orange", { surface: "roof", gain: 1.25, grain: 0.1 }), kit.mat("violet", { surface: "bloom", gain: 0.62, grain: 0.12 })];
  const leaf = kit.mat("pine", { gain: 1.2 });
  for (let row = 0; row < 10; row++) {
    const z = -0.52 + row * 0.142;
    const mat = colours[Math.floor(row / 1.67)];
    for (let i = 0; i < 88; i++) {
      const x = -0.24 + (i / 88) * 3.18 + kit.between(-0.012, 0.012);
      const Z = z + kit.between(-0.02, 0.02);
      const y = hill(x, Z);
      const tall = kit.between(0.13, 0.17);
      for (let k = 0; k < 3; k++) scene.disc({ at: [x, y + 0.03 + (k * tall) / 3, Z], faces: [k === 1 ? 0.5 : -0.2, 0.5, 0.8], r: 0.027, mat: leaf, moves: DISC.sway, start: (k * tall) / 0.9, tone: 0.8 + k * 0.12 });
      for (const [dx, dy, t] of [[-0.013, 0.012, 0.92], [0.013, 0.012, 1.05], [0, 0.034, 1.12]]) scene.disc({ at: [x + dx, y + tall + dy, Z + 0.004], faces: [dx * 20, 0.45, 0.85], r: 0.024, mat, moves: DISC.sway, start: 0.25, tone: 0.76 * t * kit.between(0.92, 1.06) });
    }
  }

  // ── the mill ──
  const mill: Vec3 = [-1.75, hill(-1.75, -0.7), -0.7];
  const yaw = 0.32;
  const tower = new Thing();
  tower.add(lathe([0, 0, 0], [[0, 0.64], [0.52, 0.58]]), (x, y, z) => kit.masonry("brick", stone)(Math.atan2(z, x) * 0.6, y, x, y, z));
  tower.add(lathe([0, 0, 0], [[0.52, 0.55], [1.86, 0.36]]), (x, y, z) => {
    // Eight boarded sides.
    const a = fract((Math.atan2(z, x) / 6.2832) * 8 + 0.5);
    return a < 0.07 || a > 0.93 ? { mat: wood, tone: 0.9 } : { mat: white, tone: fract(y / 0.09) < 0.16 ? 0.82 : 0.98 };
  });
  tower.add(cylinder(0, 0.55, 0, 0.8, 0.028, 0.01), (x) => ({ mat: wood, tone: fract(x / 0.1) < 0.14 ? 0.65 : 1.1 }));
  for (let i = 0; i < 14; i++) {
    const [c, s] = [Math.cos(i * 0.4488) * 0.77, Math.sin(i * 0.4488) * 0.77];
    tower.add(together(pole([c, 0.55, s], [c, 0.79, s], 0.016), pole([c, 0.5, s], [c * 0.76, 0.2, s * 0.76], 0.018)), wood);
  }
  tower.add(shape((x, y, z) => Math.abs(flat(x, z) - 0.77) + Math.abs(y - 0.8) * 1 - 0.022, [0, 0.8, 0], 0.82), wood);
  tower.add(lathe([0, 0, 0], [[1.84, 0.4], [1.98, 0.39], [2.16, 0.26], [2.27, 0.03]]), (_x, y) => ({ mat: kit.mat("roof"), tone: fract(y / 0.07) < 0.18 ? 0.7 : 1 }));
  tower.add(together(box(0, 0.24, 0.61, 0.13, 0.25, 0.04, 0.01)), { mat: kit.mat("dark"), tone: 1.1 });
  for (const [y, z] of [[0.98, 0.5], [1.5, 0.42]]) tower.add(box(0, y, z, 0.075, 0.095, 0.03, 0.01), (x, Y) => (Math.abs(x) < 0.012 || Math.abs(Y - y) < 0.012 ? trim : { mat: kit.mat("iron"), tone: 1.3 }));
  scene.put(tower, mill, { yaw });
  const hub: Vec3 = [mill[0] + Math.sin(yaw) * 0.55, mill[1] + 2, mill[2] + Math.cos(yaw) * 0.55];
  const sails = scene.part({ pivot: hub, axis: [Math.sin(yaw), 0, Math.cos(yaw)], turns: -3 });
  const cross = new Thing().add(tipped(cylinder(0, 0, -0.08, 0.06, 0.16, 0.02), [0, 0, -0.08], [1, 0, 0], Math.PI / 2), wood);
  for (let i = 0; i < 4; i++) {
    const turn = (s: Parameters<typeof tipped>[0]) => tipped(s, [0, 0, 0], [0, 0, 1], i * (Math.PI / 2) + 0.42);
    cross.add(turn(box(0, 0.72, 0, 0.022, 0.72, 0.02)), wood);
    cross.add(turn(tipped(box(0.14, 0.86, 0, 0.12, 0.54, 0.014), [0, 0, 0], [0, 1, 0], 0.18)), (x, y) => {
      // Sailcloth on a wooden frame.
      const a = i * (Math.PI / 2) + 0.42;
      const [u, v] = [x * Math.cos(a) + y * Math.sin(a), y * Math.cos(a) - x * Math.sin(a)];
      return Math.abs(u - 0.14) > 0.09 || Math.abs(v - 0.86) > 0.5 || Math.abs(v - 0.86) < 0.022 ? wood : { mat: white, tone: 1.02 };
    });
  }
  scene.put(cross, hub, { yaw, part: sails });

  // ── the miller's house, a bridge, a barge ──
  scene.put(kit.house({ w: 0.6, d: 0.42, h: 0.52, roof: 0.44, walls: "brick", wallMat: kit.mat("brick", { surface: "roof", gain: 1.1, grain: 0.08 }), roofMat: kit.mat("thatch", { surface: "light", gain: 0.55, grain: 0.16 }), beamMat: trim, door: -0.26, windows: [["front", 0.2, 0.3, 0.13, 0.11], ["right", 0, 0.3, 0.11, 0.11]], lit: null, chimney: { x: 0.36, z: -0.1 } }), [0.85, 0, -1.4], { yaw: -0.1 });
  scene.put(kit.tree(1.25, 0.46, { mat: "leaf" }), [2.05, 0, -1.45]);
  scene.put(kit.tree(0.95, 0.36, { mat: "leaf" }), [2.62, 0, -1.72]);
  scene.put(kit.tree(1.05, 0.4, { mat: "leaf" }), [-0.35, 0, -1.72]);
  scene.put(kit.bridge(0.52, 0.2, 0.2, { rail: "trim" }), [-0.62, 0.02, 1.38], { yaw: Math.PI / 2 });
  const barge = scene.part({ pivot: [1.5, -0.1, 1.38], axis: [1, 0, 0], swing: 0.03, move: [0, 0.012, 0], beats: 5 });
  scene.put(kit.boat(1.35, { hull: "wood", stripe: "leaf", oars: false }), [1.5, -0.05, 1.38], { yaw: Math.PI / 2, part: barge });
  for (let i = 0; i < 46; i++) {
    const [x, z] = [1.0 + kit.between(0, 0.85), 1.38 + kit.between(-0.17, 0.17)];
    scene.disc({ at: [x, 0.09 + kit.between(0, 0.08), z], faces: [0, 0.8, 0.5], r: 0.045, mat: colours[Math.floor(shadeOf(i) * 6)], part: barge });
  }
  const farmer = scene.part({ pivot: [-0.18, 0, 0.1], axis: [0, 0, 1], swing: 0.05, beats: 3 });
  scene.put(person(kit, { coat: "metal", legs: "dark", hat: "straw", hatMat: colours[1], wave: true }), [-0.58, 0.02, 0.3], { yaw: 0.5, part: farmer });

  // ── sheep, ducks, clouds ──
  const flock: number[] = [];
  for (const [x, z, turn] of [[-2.35, 0.35, 0.9], [-1.65, 0.55, -0.6], [-1.15, -0.05, 2.2]]) {
    const sheep = scene.part({ pivot: [x, hill(x, z), z], axis: [Math.cos(turn), 0, -Math.sin(turn)], swing: 0.05, beats: 2, start: x });
    scene.put(beast(kit, { coat: "white", snout: "dark", long: 0.17, wide: 0.12, deep: 0.115, legs: 0.09, neck: [0.02, 0.01], head: 0.075, wool: true, thick: 0.02 }), [x, hill(x, z), z], { yaw: turn, part: sheep, size: 1.15, looks: 0.9 });
    flock.push(sheep);
  }
  const PAIR: Vec3 = [-1.7, -0.08, 1.38];
  const swims = scene.follower({ home: PAIR, front: [-1, 0, 0], from: [-2.35, PAIR[1], 1.36], to: [0.42, PAIR[1], 1.4], speed: 0.7, strolls: 18 });
  const ducks = scene.part({ pivot: PAIR, axis: [1, 0, 0], swing: 0.03, beats: 6, with: { who: swims } });
  for (const [x, z, size] of [[-1.95, 1.3, 1], [-1.72, 1.45, 0.62], [-1.56, 1.34, 0.62], [-1.42, 1.48, 0.62]])
    scene.put(new Thing().add(ellipsoid(0, 0.05, 0, 0.055, 0.045, 0.085), size === 1 ? white : colours[1]).add(sphere(0, 0.135, 0.06, 0.036), size === 1 ? kit.mat("leaf") : colours[1]).add(capsule([0, 0.08, 0.05], [0, 0.13, 0.06], 0.02), white).add(ellipsoid(0, 0.128, 0.105, 0.017, 0.008, 0.022), colours[4]), [x, -0.06, z], { yaw: -Math.PI / 2 - 0.2, part: ducks, size });
  let shower = 0;
  for (const [x, y, z, w, s] of [[-2.4, 3.15, -1.2, 1.3, 1], [1.9, 2.75, -1.4, 1.6, 5]]) {
    const drift = scene.part({ pivot: [x, y, z], move: [0.32, 0.03, 0], beats: 1, start: s });
    scene.put(cloud(kit, w, s), [x, y, z], { part: drift });
    shower = drift;
  }

  // ── a child with a kite, a sack of flour on a rope ──
  const child: Vec3 = [-2.62, hill(-2.62, 0.72), 0.72];
  scene.put(person(kit, { coat: colours[4], legs: "metal", hat: "cap", hatMat: "leaf", wave: true }), child, { yaw: 0.35, size: 0.82, looks: 0.6 });
  const hand: Vec3 = [child[0] + 0.11, child[1] + 0.33, child[2] + 0.02];
  const [sx, sy, sz] = [-0.32, 1.72, 0.3];
  const kite = scene.part({ pivot: hand, axis: [0, 0, 1], swing: 0.07, beats: 2, watch: { front: [sx, sy, sz], most: 0.36 } });
  scene.put(
    new Thing()
      .add(tipped(shape((x, y, z) => Math.max(Math.abs(x) + Math.abs(y + 0.03) * (y > -0.03 ? 1 : 0.62) - 0.24, Math.abs(z) - 0.016) * 0.7, [0, -0.06, 0], 0.42), [0, 0, 0], [1, 0, 0], -0.25), (x, y) => (Math.abs(x) < 0.018 || Math.abs(y + 0.03) < 0.018 ? white : { mat: x * (y + 0.03) > 0 ? red : colours[1], tone: 1.1 })),
    [hand[0] + sx, hand[1] + sy, hand[2] + sz],
    { part: kite }
  );
  for (let i = 0; i < 100; i++) scene.disc({ at: [hand[0] + (sx * i) / 100, hand[1] + (sy * i) / 100 - 0.1 * Math.sin((i / 100) * Math.PI), hand[2] + (sz * i) / 100], faces: [0, 0.2, 1], r: 0.0095, mat: trim, part: kite });
  for (let i = 0; i < 34; i++) scene.disc({ at: [hand[0] + sx + 0.07 * Math.sin(i * 0.45), hand[1] + sy - 0.42 - i * 0.017, hand[2] + sz + 0.09], faces: [0, 0.2, 1], r: i % 6 < 2 ? 0.034 : 0.013, mat: i % 12 < 6 ? red : colours[1], part: kite });
  const hoist = (x: number, y: number, z: number): Vec3 => [mill[0] + x * Math.cos(yaw) + z * Math.sin(yaw), mill[1] + y, mill[2] - x * Math.sin(yaw) + z * Math.cos(yaw)];
  scene.add(together(pole(hoist(0.35, 1.3, 0.02), hoist(1.02, 1.36, 0.02), 0.026), pole(hoist(0.42, 1.08, 0.02), hoist(0.8, 1.34, 0.02), 0.018)), wood);
  const sack = scene.part({ pivot: hoist(0.98, 1.36, 0.02), axis: [0, 0, 1] });
  scene.put(new Thing().add(together(ellipsoid(0, 0.13, 0, 0.115, 0.145, 0.1), sphere(0, 0.275, 0, 0.04)), kit.mat("flour", { surface: "snow", gain: 0.95, glow: 0.3, grain: 0.06 })), hoist(0.98, 0, 0.02), { part: sack });
  scene.add(pole(hoist(0.98, 0.27, 0.02), hoist(0.98, 0.84, 0.02), 0.014), { mat: trim, tone: 0.8 }, { part: sack });
  scene.add(pole(hoist(0.98, 0.82, 0.02), hoist(0.98, 1.35, 0.02), 0.014), { mat: trim, tone: 0.8 });
  kit.tufts(420, [3, 2.1], hill, (x, z) => (z > 1.8 || z < 0.95) && canal(z) > 0.1 && path(x, z) > 0.1 && !(z < 0.9 && z > -0.66 && x > -0.4) && flat(x + 1.75, z + 0.7) > 0.75 && !(Math.abs(x - 0.85) < 0.75 && z < -0.9), { flowers: ["white", "bloom"], often: 0.16 });
  kit.butterflies(6, [1, 0.5, 0.2], 0.8, ["white", "bloom", "splash"]);

  const petals = scene.burst({ at: [1.4, 0.2, 0.1], count: 130, mat: colours, r: 0.026, speed: 1.5, gravity: 1.1, seconds: 2.4, spread: 0.7, wide: 0.7, up: 1 });
  const splash = scene.burst({ at: [-1.7, -0.05, 1.38], count: 40, mat: kit.mat("splash"), r: 0.024, speed: 1, gravity: 3.4, seconds: 1, spread: 0.8, wide: 0.25 });
  const rain = scene.burst({ at: [1.35, 2.2, 0.35], count: 260, mat: kit.mat("splash"), r: 0.024, speed: 0.7, gravity: 1.3, seconds: 3.1, spread: 0.05, wide: 0.72, way: [0, -1, 0] });
  const bow = burstOf(
    scene,
    { speed: 0, gravity: 0, seconds: 8 },
    [red, colours[4], colours[1], kit.mat("leaf"), water, colours[5]].flatMap((mat, band) =>
      Array.from({ length: 130 }, (_, i) => {
        const [a, r] = [((i + 0.5 * (band % 2)) / 130) * Math.PI, 2.3 - band * 0.062];
        return { at: [0.8 - Math.cos(a) * r, 0.05 + Math.sin(a) * r, -2.02] as Vec3, faces: [0, 0, 1] as Vec3, r: 0.046, mat, start: (i / 130) * 0.6, tone: 1.05 };
      })
    )
  );
  scene.spot("Make the kite swoop", [hand[0] + sx, hand[1] + sy - 0.1, hand[2] + sz], 0.42, act.hop(kite, 2.4, 0, { turn: -0.8 }), act.swing(kite, 2.4, { turn: 0.22, after: 2.3 }));
  scene.spot("Bring rain and a rainbow", [1.9, 2.75, -1.4], 0.65, act.go(shower, 7.5, { move: [-0.55, -0.3, 1.75] }), act.burst(rain, 2.5), act.burst(bow, 4.4));
  scene.spot("Hoist a sack of flour", hoist(0.98, 0.3, 0.02), 0.32, act.go(sack, 4.2, { move: [0, 0.52, 0] }), act.swing(sack, 4.2, { turn: 0.07 }));
  scene.spot("Spin the sails", hub, 0.85, act.spin(sails, 6, -5));
  scene.spot("Toss some petals", [1.4, 0.15, 0.15], 0.85, act.burst(petals));
  scene.spot("Startle the sheep", [-1.7, 0.2, 0.3], 0.62, act.hop(flock[0], 0.6, 0.28), act.hop(flock[1], 0.6, 0.32, { after: 0.12 }), act.hop(flock[2], 0.6, 0.26, { after: 0.25 }));
  scene.spot("Call the ducks", { who: swims, at: [-1.7, 0, 1.38] }, 0.42, act.swing(ducks, 2.4, { move: [0.3, 0, 0] }), act.burst(splash));
  scene.spot("Wave to the farmer", [-0.58, 0.25, 0.3], 0.26, act.spin(farmer, 1.3, 1), act.hop(farmer, 1.3, 0.3));
  return scene;
}

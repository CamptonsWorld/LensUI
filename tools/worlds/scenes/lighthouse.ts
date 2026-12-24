/** Lighthouse: a striped tower on a rock in the sea at dusk. Its beam goes round, gulls circle, a boat rocks at the jetty. */
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { box, cone, cylinder, ellipsoid, flat, fract, noise, pole, ring, shape, sphere, step, together, uneven, type Vec3 } from "../shapes";

export function lighthouse(): Scene {
  const scene = new Scene("lighthouse", "Lighthouse", { rock: "#5A6078", grass: "#6E9A66", wall: "#E4DCCB", roof: "#B4483C", wood: "#7F5B46", water: "#3F88B8", light: "#FFD583", cloth: "#D2483F", metal: "#6E7A8C", snow: "#F6F3EA" });
  scene.view = { yaw: 0.46, pitch: 0.3, distance: 17, target: [0, 0.95, 0] };
  scene.sky = { mode: "sea", stops: ["#0C1636", "#31407A", "#85608F", "#F0936D", "#FFDCA6"], speed: 0.12, handles: [{ x: 0.24, y: 0.52 }] };
  scene.light = "dusk";
  const kit = new Kit(scene, 11);
  const [rock, stone, white, red, iron, glass] = [kit.mat("rock"), kit.mat("stone"), kit.mat("white"), kit.mat("cloth"), kit.mat("iron"), kit.mat("lit")];

  // ── the rock: a high step for the tower, a lower one for the cottage ──
  const hill = (x: number, z: number) => {
    const high = step(1.5, 0.82, flat((x + 0.5) / 1.1, z + 0.55) + 0.14 * noise(x * 2.4, 1, z * 2.4));
    const low = step(1.7, 1.25, flat((x - 0.55) / 1.15, z + 0.1) + 0.16 * noise(x * 2, 5, z * 2));
    return -0.75 + 1.32 * low + 0.42 * high + 0.05 * noise(x * 4, 2, z * 4);
  };
  scene.add(
    shape((x, y, z) => (Math.max(y - hill(x, z), -0.95 - y) + 0.08 * noise(x * 2.6, y * 4, z * 2.6)) * 0.42, [0.1, 0, -0.3], 3),
    (x, y, z, _nx, ny) => (ny > 0.74 && y > 0.36 ? { mat: kit.mat("grass"), tone: 0.95 + 0.25 * noise(x * 3, 0, z * 3) } : { mat: rock, tone: 0.88 + 0.16 * Math.sin(y * 13 + 2 * noise(x, y, z)) + 0.14 * noise(x * 4, y * 4, z * 4) - 0.25 * step(0.16, 0.02, y) })
  );
  const shore = (x: number, z: number) => (0.02 - hill(x, z)) * 0.5;
  scene.air.wave = 0.032;
  kit.sea({ w: 3, d: 2.45, shore });
  kit.tufts(260, [2, 1.8], hill, (x, z) => hill(x, z) > 0.5 && flat(x + 0.5, z + 0.55) > 0.55 && flat(x - 0.95, z - 0.02) > 0.62, { flowers: ["white"], often: 0.16 });

  // ── the tower ──
  const foot: Vec3 = [-0.5, 0.92, -0.55];
  const tall = 2.15;
  const tower = new Thing();
  tower.add(pole([0, -0.1, 0], [0, tall, 0], 0.44, 0.27), (x, y, z) => ({ mat: fract(y / 0.86 + 0.1) < 0.5 ? red : white, tone: fract((Math.atan2(z, x) * 0.36) / 0.2 + Math.floor(y / 0.12) * 0.5) < 0.06 || fract(y / 0.12) < 0.1 ? 0.86 : 1 }));
  tower.add(cylinder(0, 0.02, 0, 0.52, 0.09, 0.02), stone);
  tower.add(together(box(0, 0.3, 0.42, 0.13, 0.24, 0.05, 0.02), box(0, 0.58, 0.42, 0.17, 0.03, 0.08, 0.01)), kit.mat("wood"));
  for (const [y, r] of [[1, 0.352], [1.62, 0.312]]) tower.add(box(0.05, y, r, 0.06, 0.09, 0.02, 0.01), glass, { shadow: false });
  tower.add(cylinder(0, tall, 0, 0.42, 0.045, 0.01), iron).add(ring(0, tall + 0.24, 0, 0.39, 0.017), iron);
  for (let i = 0; i < 10; i++) tower.add(pole([Math.cos(i * 0.628) * 0.39, tall, Math.sin(i * 0.628) * 0.39], [Math.cos(i * 0.628) * 0.39, tall + 0.24, Math.sin(i * 0.628) * 0.39], 0.015), iron);
  tower.add(cylinder(0, tall + 0.25, 0, 0.19, 0.2), (x, y, z) => (Math.abs(fract((Math.atan2(z, x) / 6.283) * 6) - 0.5) > 0.44 || Math.abs(y - tall - 0.25) < 0.012 ? iron : glass), { shadow: false });
  tower.add(together(cone(0, tall + 0.53, 0, 0.27, 0.04, 0.1), sphere(0, tall + 0.67, 0, 0.05), pole([0, tall + 0.67, 0], [0, tall + 0.92, 0], 0.013)), red);
  const lamp: Vec3 = [0, tall + 0.26, 0];
  tower.lamp(lamp, { reach: 1.5, power: 1.5, halo: 1 });
  scene.put(tower, foot);
  const at: Vec3 = [foot[0], foot[1] + lamp[1], foot[2]];

  const beam = scene.part({ pivot: at, turns: 1 });
  for (const yaw of [Math.PI / 2, -Math.PI / 2]) scene.put(kit.beam(3.3, 0.07, 0.46, { count: 900 }), at, { yaw, part: beam });

  // ── the cottage, its path and the jetty ──
  scene.put(kit.house({ w: 0.52, d: 0.36, h: 0.56, roof: 0.36, eave: 0.1, wallMat: white, beamMat: kit.mat("wood"), door: -0.24, windows: [["front", 0.2, 0.32, 0.13, 0.11], ["right", 0, 0.32, 0.1, 0.1]], chimney: { x: 0.3, z: -0.08 } }), [0.98, hill(0.98, -0.05) - 0.04, -0.12], { yaw: 0.16 });
  for (const [x, z, r] of [[0.66, 0.48, 0.14], [0.78, 0.76, 0.13], [0.98, 1, 0.14], [0.35, 0.3, 0.13], [0.05, 0.12, 0.14]]) scene.add(cylinder(x, hill(x, z) + 0.01, z, r, 0.04, 0.02), stone);
  const deck = new Thing();
  deck.add(box(0, 0.2, 0.55, 0.2, 0.025, 0.62, 0.01), (_x, _y, z) => ({ mat: kit.mat("wood"), tone: fract(z / 0.11) < 0.14 ? 0.6 : 1.08 }));
  for (const z of [0.15, 0.6, 1.05]) for (const x of [-0.18, 0.18]) deck.add(pole([x, -0.5, z], [x, 0.36, z], 0.036), kit.mat("dark"));
  scene.put(deck, [0.72, 0, 1.2], { yaw: 0.12 });
  scene.put(kit.lampPost(0.5, { lit: "lit2" }), [0.95, 0.2, 2.2], { size: 0.8 });
  const boat = scene.part({ pivot: [2.02, 0, 1.45], axis: [0.35, 0, 1], swing: 0.07, move: [0, 0.03, 0], beats: 5 });
  scene.put(kit.boat(1.25, { hull: "white", stripe: "cloth" }), [2.02, 0.03, 1.45], { yaw: 1.15, part: boat });

  // ── a buoy with its own small light, rocks and gulls ──
  const buoy = scene.part({ pivot: [-2.1, -0.1, 1.45], axis: [1, 0, 0.4], swing: 0.12, move: [0, 0.03, 0], beats: 4, start: 1 });
  scene.put(new Thing().add(cylinder(0, 0.05, 0, 0.21, 0.09, 0.04), red).add(pole([0, 0.1, 0], [0, 0.52, 0], 0.11, 0.05), (_x, y) => (fract(y / 0.2) < 0.5 ? white : red)).add(sphere(0, 0.58, 0, 0.055), kit.mat("lit2"), { shadow: false }).lamp([0, 0.6, 0], { reach: 0.8, power: 0.9, group: 1, halo: 0.6 }), [-2.1, 0, 1.45], { part: buoy });
  for (const [x, z, r, s] of [[-1.5, 1.95, 0.24, 3], [-2.35, -0.4, 0.32, 7], [2.45, -0.95, 0.3, 5], [2.05, -1.45, 0.17, 2]]) {
    scene.add(uneven(ellipsoid(x, -0.05, z, r, r * 1.1, r * 0.8), r * 0.4, 0.9 / r, s), (_x, y) => ({ mat: rock, tone: 0.95 - 0.35 * step(0.14, 0, y) }));
    kit.surf([x, z], r * 1.02, 0, 46);
  }
  const gulls = scene.part({ pivot: at, turns: 1 });
  for (const [a, r, y] of [[0.4, 1.35, 0.35], [0.8, 1.6, 0.75], [2.9, 1.5, -0.1], [3.3, 1.75, 0.5], [5.2, 1.4, 0.95]]) scene.put(kit.bird("white", "white", "brass", { flying: true }), [at[0] + Math.sin(a) * r, at[1] + y, at[2] + Math.cos(a) * r], { yaw: a + Math.PI / 2, part: gulls, size: 1.25 });

  const splash = scene.burst({ at: [2.02, 0.05, 1.7], count: 46, mat: [kit.mat("splash"), kit.mat("foam")], r: 0.034, speed: 1.5, gravity: 4.4, seconds: 1.3, spread: 0.9, wide: 0.3 });
  scene.spot("Switch the lamp", at, 0.5, act.lamps(0));
  scene.spot("Rock the boat", [2.02, 0.12, 1.45], 0.5, act.swing(boat, 2.6, { turn: 0.34 }), act.burst(splash));
  scene.spot("Ring the buoy", [-2.1, 0.35, 1.45], 0.4, act.swing(buoy, 3, { turn: 0.5 }), act.lamps(1));
  scene.spot("Send the gulls round", [at[0] + 0.5, at[1] + 0.75, at[2] + 0.4], 0.55, act.spin(gulls, 5, 2));
  return scene;
}

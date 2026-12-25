import { dolphin, leaper } from "../animals";
import { comes, person, ringOf } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { box, cone, cylinder, ellipsoid, flat, fract, noise, pole, ring, shape, sphere, step, together, uneven, type Vec3 } from "../shapes";

export function lighthouse(): Scene {
  const scene = new Scene("lighthouse", "Lighthouse", { rock: "#5A6078", grass: "#6E9A66", wall: "#E4DCCB", roof: "#B4483C", wood: "#7F5B46", water: "#3F88B8", light: "#FFD583", cloth: "#D2483F", metal: "#6E7A8C", snow: "#F6F3EA" });
  scene.about = "A striped tower on a rock in the sea. Its beam goes round, gulls circle and dolphins wait below.";
  scene.words = "ocean coast shore beacon jetty cottage island waves seagull evening sunset";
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

  // Its foghorn, half way up.
  const out: Vec3 = [-0.62, 0.12, 0.78];
  const mouth: Vec3 = [foot[0] + out[0] * 0.32, foot[1] + 1.34, foot[2] + out[2] * 0.32];
  const horn = scene.part({ pivot: mouth });
  const bell: Vec3 = [mouth[0] + out[0] * 0.44, mouth[1] + out[1] * 0.44, mouth[2] + out[2] * 0.44];
  scene.add(together(pole([mouth[0] - out[0] * 0.05, mouth[1], mouth[2] - out[2] * 0.05], [mouth[0] + out[0] * 0.22, mouth[1] + out[1] * 0.22, mouth[2] + out[2] * 0.22], 0.05), pole([mouth[0] + out[0] * 0.2, mouth[1] + out[1] * 0.2, mouth[2] + out[2] * 0.2], bell, 0.05, 0.14)), kit.mat("horn", { surface: "light", gain: 0.8, glow: 0.22, grain: 0.08 }), { part: horn });

  // The beam goes round until somebody points: then it shows the way there.
  const beam = scene.part({ pivot: at, turns: 1, watch: { front: [1, 0, 0], most: Math.PI } });
  for (const yaw of [Math.PI / 2, -Math.PI / 2]) scene.put(kit.beam(3.3, 0.07, 0.46, { count: 900 }), at, { yaw, part: beam });

  // ── the cottage, its path and the jetty ──
  scene.put(kit.house({ w: 0.52, d: 0.36, h: 0.56, roof: 0.36, eave: 0.1, wallMat: white, beamMat: kit.mat("wood"), door: -0.24, windows: [["front", 0.2, 0.32, 0.13, 0.11], ["right", 0, 0.32, 0.1, 0.1]], chimney: { x: 0.3, z: -0.08 } }), [0.98, hill(0.98, -0.05) - 0.04, -0.12], { yaw: 0.16 });
  // The keeper, who waits inside.
  const [HOME, YARD]: Vec3[] = [[0.76, hill(0.98, -0.05) - 0.02, 0.06], [0.7, hill(0.7, 0.56) + 0.02, 0.56]];
  const keeper = scene.part({ pivot: HOME, axis: [0, 0, 1], shown: [0, 0, 0.5], near: { reach: 0.44, at: [0.76, HOME[1] + 0.2, 0.3], move: [0, 0, 0.18], stays: 1.5 } });
  scene.put(person(kit, { coat: kit.mat("oilskin", { surface: "light", gain: 0.95, glow: 0.2 }), legs: "dark", hat: "cap", wave: true }), HOME, { yaw: 0.2, size: 0.9, part: keeper, looks: 0.9 });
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
  // One of them comes to the pointer and goes round it.
  const low = ringOf([at[0], at[1] - 0.5, at[2]], 1.6, 0.18);
  comes(scene, kit.bird("white", "white", "brass", { flying: true }), low[0], { yaw: Math.PI / 2, size: 1.3, rocks: 0.24, from: [-2.6, 0.9, 1.5], to: [2.6, 3.5, 1.7], speed: 1.6, circles: 0.42, round: { through: low, laps: 2 } });

  const splash = scene.burst({ at: [2.02, 0.05, 1.7], count: 46, mat: [kit.mat("splash"), kit.mat("foam")], r: 0.034, speed: 1.5, gravity: 4.4, seconds: 1.3, spread: 0.9, wide: 0.3 });
  // ── two dolphins, and the sea on the rocks ──
  const grey = kit.mat("dolphin", { surface: "metal", gain: 0.92, grain: 0.05 });
  const [R, FIRST, SECOND]: [number, Vec3, Vec3] = [0.56, [-0.78, -0.12, 1.42], [-0.36, -0.12, 2.02]];
  const dolphins = [FIRST, SECOND].map((p) => leaper(scene, dolphin(kit, grey), p, R, { size: 1.4 }));
  scene.parts[dolphins[0]].near = { reach: 0.8, at: [FIRST[0], 0.05, FIRST[2]], turn: 0.62, stays: 0.8 };
  const spray = (p: Vec3, count: number, speed: number, wide = 0.08, gravity = 2.9) => scene.burst({ at: p, count, mat: [kit.mat("splash"), kit.mat("foam")], r: 0.036, speed, gravity, seconds: 1.2, spread: 0.55, wide, light: [1, 0.9, 0, 0] });
  const [up, down] = [-1, 1].map((s) => spray([(FIRST[0] + SECOND[0]) / 2 + s * R * 0.94, 0.06, (FIRST[2] + SECOND[2]) / 2], 90, 1.1, 0.26));
  const rocks = spray([-2.35, 0.12, -0.32], 190, 1.9, 0.26, 3.2);
  const toot = scene.burst({ at: [bell[0], bell[1], bell[2]], count: 70, mat: kit.mat("mist"), r: 0.05, speed: 1.15, gravity: -0.12, seconds: 1.5, spread: 0.3, wide: 0.05, way: out, light: [1, 0.9, 0, 0] });

  scene.spot("Switch the lamp", at, 0.5, act.lamps(0));
  scene.spot("Rock the boat", [2.02, 0.12, 1.45], 0.5, act.swing(boat, 2.6, { turn: 0.34 }), act.burst(splash));
  scene.spot("Ring the buoy", [-2.1, 0.35, 1.45], 0.4, act.swing(buoy, 3, { turn: 0.5 }), act.lamps(1));
  scene.spot("Send the gulls round", [at[0] + 0.5, at[1] + 0.75, at[2] + 0.4], 0.55, act.spin(gulls, 5, 2));
  scene.spot("Make the dolphins leap", [-0.5, 0.1, 1.7], 0.6, ...dolphins.flatMap((part, i) => [act.spin(part, 2.2, 1, { after: i * 0.45 }), act.burst(up, 0.66 + i * 0.45), act.burst(down, 1.5 + i * 0.45)]), act.spin(dolphins[0], 2.2, 1, { after: 2.7 }), act.burst(up, 3.36), act.burst(down, 4.2));
  scene.spot("Sound the foghorn", [bell[0], bell[1], bell[2]], 0.34, ...[0, 1.1].flatMap((t) => [act.burst(toot, t), act.burst(toot, t + 0.35), act.bow(horn, 0.8, [out[0] * 0.09, 0, out[2] * 0.09], t)]));
  scene.spot("Call the keeper out", [0.76, HOME[1] + 0.25, 0.32], 0.26, act.go(keeper, 6, { move: [YARD[0] - HOME[0], YARD[1] - HOME[1], YARD[2] - HOME[2]] }), act.swing(keeper, 2.2, { turn: 0.3, after: 2 }));
  scene.spot("Break a wave on the rock", [-2.35, 0.15, -0.4], 0.42, act.burst(rocks), act.burst(rocks, 0.45), act.burst(rocks, 1.3));
  return scene;
}

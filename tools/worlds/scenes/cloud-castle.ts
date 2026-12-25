import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, cloud, lathe, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, uneven, unit, without, type Vec3 } from "../shapes";
import { flies } from "../wings";

export function cloudCastle(): Scene {
  const scene = new Scene("cloud-castle", "Castle in the clouds", { rock: "#A8A4D8", grass: "#8FD6A8", wall: "#FBE8F0", roof: "#6C7BE8", wood: "#B07A8C", water: "#7CC8F4", light: "#FFD36A", pine: "#58B8A0", cloth: "#FF7E9A", bloom: "#FFB08A", metal: "#B8C0E0", snow: "#FFFFFF" });
  scene.about = "A winged horse flies to your pointer, and somebody is waiting to slide down the rainbow.";
  scene.words = "sky pegasus dream fairy tale music fishing";
  scene.view = { yaw: 0.32, pitch: 0.28, distance: 18, target: [0, 0.82, 0] };
  scene.light = "day";
  scene.sky = skyLike("light-prism", { stops: ["#5A6AD8", "#8C7CE8", "#C88CE0", "#F4A8C8", "#FFD0B8", "#FFF0D0"] });
  const kit = new Kit(scene, 77);
  const [wall, roof, gold, white, pink, stone, water, wood] = [kit.mat("wall"), kit.mat("roof"), kit.mat("brass", { gain: 1.05 }), kit.mat("white"), kit.mat("cloth"), kit.mat("rock"), kit.mat("water"), kit.mat("wood")];
  // Clouds shine a little by themselves, so their hollows stay soft.
  const fluff = kit.mat("fluff", { surface: "snow", gain: 1.02, grain: 0.04, glow: 0.42 });
  const down = kit.mat("down", { surface: "snow", gain: 1.05, glow: 0.4, grain: 0.04 });

  // ── a great cloud to stand on ──
  const lumps: [number, number, number, number, number][] = [[-1.35, -0.42, -0.1, 1.05, 0.52], [0, -0.46, -0.25, 1.35, 0.58], [1.35, -0.42, 0.05, 1.0, 0.5], [-0.7, -0.5, 0.75, 0.95, 0.44], [0.75, -0.52, 0.8, 1.0, 0.44], [-2.05, -0.5, 0.35, 0.55, 0.32], [2.1, -0.52, 0.4, 0.5, 0.3]];
  const billow = melted(0.16, ...lumps.map(([x, y, z, r, h]) => ellipsoid(x, y, z, r, h, r * 0.86)));
  // Walked flat on top, round everywhere else.
  scene.add(shape((x, y, z) => Math.max(uneven(billow, 0.13, 2.6, 4).dist(x, y, z), (y - 0.02 - 0.03 * noise(x * 3, 1, z * 3)) * 0.9), [0, -0.45, 0.1], 2.9), (_x, y, _z, _nx, ny) => ({ mat: fluff, tone: 0.8 + 0.22 * clamp(ny, -0.4, 1) + 0.12 * clamp((y + 0.9) / 0.9, 0, 1) }));
  const lane = (x: number, z: number) => Math.abs(x - 0.02 - 0.16 * Math.sin(z * 2.2)) - 0.15;
  scene.add(shape((x, y, z) => Math.max(lane(x, z), 0.18 - z, z - 1.42, Math.abs(y - 0.045) - 0.02), [0, 0.04, 0.8], 0.85), (x, _y, z) => { const row = Math.floor(z / 0.1); return { mat: stone, tone: fract(z / 0.1) < 0.14 || fract(x / 0.13 + (row & 1) * 0.5) < 0.12 ? 0.78 : 1.02 + 0.14 * shadeOf(row, Math.floor(x / 0.13 + (row & 1) * 0.5)) }; });

  // ── the castle ──
  const brick = kit.masonry("stone", wall);
  const tower = (x: number, z: number, r: number, h: number, cap: number, lit = true) => {
    const t = new Thing().add(lathe([0, 0, 0], [[-0.2, r * 1.12], [0.12, r], [h - 0.12, r], [h, r * 1.24], [h + 0.1, r * 1.24]]), (px, y, pz) => (y > h - 0.05 ? { mat: white, tone: fract((Math.atan2(pz, px) / 6.2832) * 9) < 0.34 && y > h + 0.03 ? 0.7 : 1 } : brick(Math.atan2(pz, px) * r, y, px, y, pz)));
    t.add(lathe([0, h + 0.1, 0], [[0, r * 1.28], [0.05, r * 1.18], [cap, 0.012]]), (px, y, pz) => kit.tiles(roof, cap - y + h, Math.atan2(pz, px) * r, 0.1));
    t.add(sphere(0, h + 0.13 + cap, 0, 0.034), gold);
    if (lit) for (const y of [h * 0.72, h * 0.36]) t.add(shape((px, py, pz) => Math.max(flat(px * 1.2, Math.max(0, py - y)) - 0.06, y - 0.08 - py, Math.abs(pz - r) - 0.03), [0, y, r], 0.12), kit.mat("lit"), { shadow: false });
    scene.put(t, [x, 0, z], { yaw: 0.2 });
  };
  tower(-0.62, -0.66, 0.24, 1.42, 0.62);
  tower(0.66, -0.66, 0.24, 1.18, 0.56);
  tower(0.02, -0.98, 0.3, 1.66, 0.72);
  tower(-0.62, 0.06, 0.18, 0.78, 0.44, false);
  tower(0.66, 0.06, 0.18, 0.78, 0.44, false);
  const doorway = shape((x, y, z) => Math.max(flat(x - 0.02, Math.max(0, y - 0.3)) - 0.17, -0.1 - y, Math.abs(z - 0.08) - 0.2), [0.02, 0.22, 0.08], 0.36);
  scene.add(without(box(0.02, 0.32, 0.08, 0.5, 0.34, 0.07, 0.01), doorway), (x, y, z) => (y > 0.6 ? { mat: white, tone: fract(x / 0.13) < 0.4 && y > 0.63 ? 0.7 : 1 } : Math.abs(flat(x - 0.02, Math.max(0, y - 0.3)) - 0.2) < 0.03 ? { mat: gold, tone: 0.95 } : brick(x, y, x, y, z)));
  scene.add(box(0.02, 0.45, -0.62, 0.5, 0.5, 0.32, 0.01), (x, y, z) => brick(x + z, y, x, y, z));
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - 0.02) - 0.54, (y - 1.24 + Math.abs(z + 0.62) * 0.86) * 0.75, 0.9 - y), [0.02, 1.05, -0.62], 0.75), (_x, y, z) => kit.tiles(roof, 1.3 - y + Math.abs(z) * 0.4, _x, 0.1));
  scene.add(shape((x, y, z) => Math.max(flat(x - 0.02, Math.max(0, y - 0.56)) - 0.1, 0.42 - y, Math.abs(z + 0.29) - 0.03), [0.02, 0.56, -0.29], 0.2), (x, y) => (Math.abs(x - 0.02) < 0.016 || Math.abs(y - 0.56) < 0.014 ? gold : kit.mat("lit")), { shadow: false });
  for (const [x, y, z] of [[-0.62, 0.7, -0.3], [0.66, 0.6, -0.3], [0.02, 0.5, 0.0]] as const) scene.lamp([x, y, z], { reach: 0.8, power: 0.75 });
  const gate = scene.part({ pivot: [0.02, 0.06, 0.12], axis: [1, 0, 0], near: { reach: 0.32, turn: 0.3, at: [0.02, 0.3, 0.16], stays: 0.8 } });
  scene.add(shape((x, y, z) => Math.max(flat(x - 0.02, Math.max(0, y - 0.3)) - 0.16, 0.04 - y, Math.abs(z - 0.14) - 0.022), [0.02, 0.24, 0.14], 0.3), (x, y) => ({ mat: Math.abs(y - 0.16) < 0.018 || Math.abs(y - 0.34) < 0.018 ? gold : wood, tone: fract(x / 0.07) < 0.18 ? 0.65 : 1.05 }), { part: gate });
  const pennants = [[-0.62, 2.12, -0.66], [0.66, 1.82, -0.66], [0.02, 2.56, -0.98]].map(([x, y, z], n) => {
    for (let i = 0; i < 9; i++) for (let j = 0; j < 5 - Math.floor(i / 2); j++) for (const f of [-1, 1]) scene.disc({ at: [x + 0.02 + i * 0.028, y - j * 0.028 - i * 0.012, z + 0.02 * Math.sin(i)], faces: [-0.2, 0.1, f], r: 0.022, mat: n === 1 ? gold : pink, moves: DISC.sway, start: 0.2 + i * 0.08 });
    scene.add(pole([x, y - 0.32, z], [x, y + 0.02, z], 0.013), gold);
    return x;
  });

  // ── a rainbow from the tower down to the clouds. Somebody slides on it ──
  const FROM: Vec3 = [0.7, 1.32, -0.3];
  const TO: Vec3 = [2.02, 0.06, 0.95];
  const bend = (u: number): Vec3 => [FROM[0] + (TO[0] - FROM[0]) * u, FROM[1] + (TO[1] - FROM[1]) * u + 0.66 * Math.sin(Math.PI * u) * (1 - 0.35 * u), FROM[2] + (TO[2] - FROM[2]) * u];
  const colours = [["#", "cloth"], ["#", "bloom"], ["#", "brass"], ["#", "grass"], ["#", "water"], ["#", "roof"]].map(([, name], i) => kit.mat(`rainbow ${i}`, { surface: name === "brass" ? "light" : (name as "cloth"), gain: 1.08, glow: 0.3, grain: 0.02 }));
  const sideways = unit([-(TO[2] - FROM[2]), 0, TO[0] - FROM[0]]);
  for (let u = 0; u <= 1; u += 0.0085) {
    const p = bend(u);
    const q = bend(u + 0.01);
    const along = unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
    const up = unit([along[1] * -sideways[2], along[2] * sideways[0] - along[0] * sideways[2], along[1] * sideways[0]].map((v, i) => (i === 1 ? Math.abs(v) : v)) as Vec3);
    for (let k = 0; k < 12; k++) for (const f of [1, -1]) scene.disc({ at: [p[0] + sideways[0] * (k - 5.5) * 0.028, p[1] - (f < 0 ? 0.02 : 0), p[2] + sideways[2] * (k - 5.5) * 0.028], faces: up.map((v) => v * f) as Vec3, r: 0.023, mat: colours[Math.floor(k / 2)], tone: f > 0 ? 1 : 0.8, light: [1, 0.9, 0, 0] });
  }
  const START = bend(0.02);
  const slider = scene.part({ pivot: [START[0], START[1], START[2]], axis: [0, 1, 0], shown: [0.2, 0.5, 0.2] });
  scene.put(person(kit, { coat: "bloom", legs: "roof", hat: "none", sits: true, wave: true }).add(together(sphere(0, 0.275, -0.012, 0.056), capsule([0, 0.25, -0.05], [0, 0.14, -0.07], 0.024)), gold), [START[0], START[1] + 0.02, START[2]], { yaw: 0.8, size: 0.95, part: slider });

  // ── the horse with wings, which flies to the pointer ──
  const P: Vec3 = [-1.62, 0.04, 0.72];
  const LOOP: Vec3 = [-1.0, 0.9, 0.2];
  const coat = kit.mat("horse", { surface: "snow", gain: 1.02, glow: 0.45, grain: 0.03 });
  const mane = kit.mat("mane", { surface: "cloth", gain: 1.1, grain: 0.06 });
  const horse = beast(kit, { coat, long: 0.26, wide: 0.115, deep: 0.125, legs: 0.28, thick: 0.032, neck: [0.09, 0.24], head: 0.1, tail: "none", ears: "up" });
  horse.add(uneven(capsule([0, 0.42, -0.25], [0, 0.2, -0.36], 0.05), 0.02, 12, 2), mane);
  horse.add(shape((x, y, z) => { const v = clamp((y - 0.44) / 0.28, 0, 1); return Math.max(Math.abs(x) - 0.026, Math.abs(z - 0.12 - 0.17 * v) - 0.052 - 0.014 * Math.sin(y * 60), 0.42 - y, y - 0.78) * 0.7; }, [0, 0.6, 0.2], 0.26), mane);
  horse.add(shape((x, y, z) => { const v = (y - 0.72) / 0.2; return Math.max(flat(x, z - 0.36 - 0.12 * v) - 0.024 * (1 - v), -v * 0.2, (v - 1) * 0.2) * 0.7; }, [0, 0.82, 0.42], 0.14), gold);
  /** Seven feathers a side: raised while it stands, spread out while it flies. */
  const feathers = (to: (i: number) => [Vec3, Vec3]): Thing => {
    const wing = new Thing();
    for (let i = 0; i < 7; i++) wing.add(capsule(...to(i), 0.034 - i * 0.002), { mat: down, tone: i & 1 ? 0.9 : 1.06 });
    return wing;
  };
  const raised = (s: number) => feathers((i) => { const a = 0.25 + i * 0.16; return [[s * 0.1, 0.48, 0.02 - i * 0.03], [s * (0.12 + 0.36 * Math.sin(a + 0.35)), 0.5 + 0.42 * Math.cos(a * 0.9), -0.06 - i * 0.055]]; });
  const spread = (s: number) => feathers((i) => [[0, 0, 0.05 - i * 0.032], [s * (0.56 - i * 0.05), 0.04, 0.03 - i * 0.08]]);
  const { who: winged } = flies(scene, { body: horse, wing: spread, shoulder: [0.09, 0.5, 0] }, P, { yaw: 2, flaps: 0.6, beats: 15, rest: new Thing().with(horse).with(raised(1)).with(raised(-1)), from: [-2.3, -0.2, 1.9], to: [2.3, 2.4, 1.95], speed: 2.2, strolls: 15 });

  // ── a harp of gold, a well that rains, somebody who fishes for stars ──
  const A: Vec3 = [-0.98, 0.04, 1.08];
  scene.put(
    new Thing()
      .add(melted(0.02, capsule([-0.2, 0.04, 0], [0.12, 0.05, 0], 0.036), capsule([-0.2, 0.04, 0], [-0.17, 0.62, 0], 0.028), capsule([-0.17, 0.62, 0], [0.02, 0.5, 0], 0.03), capsule([0.02, 0.5, 0], [0.22, 0.6, 0], 0.03), capsule([0.12, 0.05, 0], [0.23, 0.6, 0], 0.044)), gold),
    A,
    { yaw: 0.35, size: 1.05 }
  );
  const strings = scene.part({ pivot: [A[0], A[1] + 0.3, A[2]], axis: [Math.cos(0.35), 0, -Math.sin(0.35)], swing: 0.06, beats: 40, near: { reach: 0.32, wakes: true } });
  for (let i = 0; i < 6; i++) for (let y = 0.09; y < 0.54; y += 0.02) { const x = -0.13 + i * 0.05 + 0.04 * (y / 0.5) * (i / 5); scene.disc({ at: [A[0] + Math.cos(0.35) * x * 1.05, A[1] + y * 1.05, A[2] - Math.sin(0.35) * x * 1.05], faces: [0.3, 0.1, 0.9], r: 0.012, mat: white, part: strings, light: [1, 1, 0, 0] }); }
  const R: Vec3 = [1.06, 0.04, 1.02];
  scene.put(new Thing().add(without(cylinder(0, 0.11, 0, 0.2, 0.12, 0.02), cylinder(0, 0.18, 0, 0.145, 0.14)), (x, y, z) => ({ mat: stone, tone: fract(y / 0.08) < 0.18 || fract((Math.atan2(z, x) / 6.2832) * 10 + (Math.floor(y / 0.08) & 1) * 0.5) < 0.12 ? 0.75 : 1.05 })).add(cylinder(0, 0.15, 0, 0.145, 0.014), { mat: water, tone: 1.2 }, { moves: DISC.glint }).add(together(pole([-0.17, 0.1, 0], [-0.17, 0.56, 0], 0.02), pole([0.17, 0.1, 0], [0.17, 0.56, 0], 0.02), pole([-0.2, 0.44, 0], [0.24, 0.44, 0], 0.022)), wood).add(shape((x, y, z) => Math.max((y - 0.74 + Math.abs(z) * 0.95) * 0.7, 0.72 - Math.abs(z) * 0.95 - 0.06 - y, 0.5 - y, Math.abs(x) - 0.25), [0, 0.6, 0], 0.34), (x, y, z) => kit.tiles(roof, 0.74 - y, x + z, 0.08)), R, { yaw: 0.3 });
  const bucket = scene.part({ pivot: [R[0], R[1] + 0.24, R[2]], axis: [0, 0, 1], shown: [0, 0.2, 0], near: { reach: 0.3, move: [0, 0.09, 0], at: [R[0], R[1] + 0.3, R[2]] } });
  scene.add(together(cylinder(R[0], R[1] + 0.13, R[2], 0.06, 0.055, 0.01), pole([R[0], R[1] + 0.18, R[2]], [R[0], R[1] + 0.42, R[2]], 0.01)), (_x, y) => (y > R[1] + 0.19 ? white : { mat: wood, tone: 1.2 }), { part: bucket });
  const S: Vec3 = [0.3, 0.05, 1.5];
  scene.put(person(kit, { coat: "roof", legs: "cloth", hat: "cap", hatMat: "cloth", sits: true }), [S[0], S[1], S[2] - 0.08], { yaw: 0.35, size: 1.05 });
  scene.add(pole([S[0] + 0.1, S[1] + 0.12, S[2] + 0.04], [S[0] + 0.26, S[1] + 0.46, S[2] + 0.42], 0.014, 0.009), wood);
  const HOOK: Vec3 = [S[0] + 0.26, S[1] + 0.46, S[2] + 0.42];
  const star = scene.part({ pivot: HOOK, axis: [0, 0, 1], swing: 0.12, beats: 3, near: { reach: 0.36, move: [0, 0.12, 0], at: [HOOK[0], HOOK[1] - 0.65, HOOK[2]] } });
  for (let y = 0; y < 0.7; y += 0.03) scene.disc({ at: [HOOK[0], HOOK[1] - y, HOOK[2]], faces: [0.2, 0.1, 0.9], r: 0.011, mat: white, part: star, light: [1, 1, 0, 0] });
  const five = (x: number, y: number) => { const a = Math.atan2(x, y); return flat(x, y) - (0.082 + 0.045 * Math.cos(a * 5)); };
  scene.add(shape((x, y, z) => Math.max(five(x - HOOK[0], y - HOOK[1] + 0.76), Math.abs(z - HOOK[2]) - 0.026) * 0.55, [HOOK[0], HOOK[1] - 0.76, HOOK[2]], 0.15), { mat: kit.mat("star", { surface: "light", gain: 0.86, glow: 0.55 }), tone: 1 }, { part: star, shadow: false });

  // ── small clouds that drift by, one of them full of rain ──
  const grey = scene.part({ pivot: [-2.0, 1.86, 0.2], axis: [0, 0, 1], move: [0.09, 0, 0], beats: 1 });
  scene.put(cloud(kit, 0.95, 3), [-2.02, 1.74, 0.2], { part: grey });
  const other = scene.part({ pivot: [1.9, 2.0, -0.7], axis: [0, 0, 1], move: [-0.12, 0.02, 0], beats: 1, start: 0.4 });
  scene.put(cloud(kit, 0.8, 8), [1.95, 2.0, -0.7], { part: other });
  const doves = scene.part({ pivot: [0.05, 1.7, -0.7], axis: [0, 1, 0], turns: 1, move: [0, 0.07, 0], beats: 3 });
  for (const [a, y] of [[0.4, 0.25], [0.75, 0.1], [2.8, 0.3]] as const) scene.put(kit.bird(down, down, "brass", { flying: true }), [0.05 + 1.05 * Math.sin(a), 1.7 + y, -0.7 + 1.05 * Math.cos(a)], { yaw: a + Math.PI / 2, size: 0.62, part: doves });
  void pennants;

  const puff = kit.mat("puff", { surface: "snow", gain: 1.08, soft: true });
  const landing = scene.burst({ at: [TO[0] - 0.02, 0.08, TO[2]], count: 90, mat: puff, r: 0.05, speed: 0.8, gravity: 1.3, seconds: 1.3, spread: 1.2, wide: 0.14, light: [1, 0.9, 0, 0] });
  const take = scene.burst({ who: winged, at: [P[0], 0.08, P[2]], count: 80, mat: puff, r: 0.05, speed: 0.6, gravity: 1.0, seconds: 1.3, spread: 1.5, wide: 0.2, light: [1, 0.9, 0, 0] });
  const notes = scene.burst({ at: [A[0], A[1] + 0.4, A[2] + 0.06], count: 60, mat: [gold, pink, colours[4]], r: 0.03, speed: 0.75, gravity: -0.12, seconds: 1.9, spread: 0.9, wide: 0.12, light: [1, 1, 0, 0] });
  const rain = scene.burst({ at: [-2.02, 1.72, 0.2], count: 320, mat: kit.mat("splash"), r: 0.024, speed: 0.9, gravity: 2.2, seconds: 1.45, spread: 0.12, wide: 0.34, way: [0, -1, 0], light: [1, 0.9, 0, 0] });
  const splash = scene.burst({ at: [R[0], R[1] + 0.3, R[2]], count: 70, mat: kit.mat("splash"), r: 0.026, speed: 0.9, gravity: 2.2, seconds: 1, spread: 0.7, wide: 0.05, light: [1, 0.9, 0, 0] });
  const dust = scene.burst({ at: [HOOK[0], HOOK[1] - 0.35, HOOK[2] + 0.05], count: 60, mat: kit.mat("glow"), r: 0.022, speed: 0.6, gravity: 0.5, seconds: 1.4, spread: 1.3, light: [1, 1, 0, 0] });

  // The dark cloud rains on a pointer that comes near.
  scene.parts[grey].near = { reach: 0.42, move: [0, -0.06, 0], throws: { bursts: [rain], by: [0, 0, 0] } };
  const RIDE = 6;
  const d = (u: number): Vec3 => { const p = bend(u); return [p[0] - START[0], p[1] - START[1], p[2] - START[2]]; };
  const end = d(0.985);
  scene.spot("Slide down the rainbow", [FROM[0] + 0.32, FROM[1] + 0.35, FROM[2] + 0.3], 0.42, act.go(slider, RIDE, { move: end }), act.bow(slider, RIDE * 0.38, [0, 0.52, 0]), act.burst(landing, RIDE * 0.35), act.bow(slider, RIDE * 0.38, [0, 0.52, 0], RIDE * 0.62));
  scene.spot("Send the winged horse up", { who: winged, at: [P[0], P[1] + 0.45, P[2]] }, 0.44, act.burst(take), act.spin({ who: winged, through: LOOP, along: [0, 1, 0] }, 5.4, 1, { move: [0.3, 1.0, -0.2] }));
  scene.spot("Open the castle gate", [0.02, 0.3, 0.16], 0.28, act.go(gate, 4.6, { turn: 1.45 }));
  scene.spot("Play the harp", [A[0], A[1] + 0.32, A[2]], 0.32, act.burst(notes), act.burst(notes, 0.5), act.burst(notes, 1.0), act.swing(strings, 1.6, { turn: 0.16 }));
  scene.spot("Let the cloud rain", [-2.0, 1.86, 0.2], 0.42, act.burst(rain), act.burst(rain, 0.7), act.burst(rain, 1.4), act.swing(grey, 2.2, { turn: 0.14 }));
  scene.spot("Pull up the bucket", [R[0], R[1] + 0.3, R[2]], 0.26, act.go(bucket, 4, { move: [0, 0.19, 0] }), act.swing(bucket, 1.8, { turn: 0.4, after: 1.0 }), act.burst(splash, 1.0));
  scene.spot("Catch the star", [HOOK[0], HOOK[1] - 0.5, HOOK[2]], 0.4, act.go(star, 4.4, { move: [0, 0.54, 0] }), act.swing(star, 2.4, { turn: 0.5 }), act.burst(dust, 1.5));
  scene.spot("Switch the castle lights", [0.02, 1.4, -0.7], 0.34, act.lamps(0));
  void tipped;
  void ring;
  return scene;
}

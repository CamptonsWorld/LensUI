import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Painter } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, ring, shape, sphere, tipped, together, uneven, unit, without, type Shape, type Vec3 } from "../shapes";

export function deepSea(): Scene {
  const scene = new Scene("deep-sea", "Deep sea", { rock: "#4A5C86", grass: "#46C2A0", wall: "#C9C2D2", roof: "#F2743A", wood: "#7A5A62", water: "#4ED4FF", light: "#FFD84E", pine: "#23407A", cloth: "#D8344E", bloom: "#E878F0", metal: "#7E9AC0", snow: "#E8F8FF" });
  scene.about = "You steer the yellow submarine and its searchlight through the dark, past jellyfish and something with eight arms.";
  scene.words = "ocean underwater abyss wreck shipwreck diving gold tentacles anglerfish";
  scene.torch = 2.4;
  scene.view = { yaw: 0.36, pitch: 0.3, distance: 17, target: [0, 0.55, 0] };
  scene.key = [-0.2, 0.86, 0.46];
  scene.lampColour = "#FFE9A6";
  scene.sky = skyLike("look-sky-swoosh", { handles: [{ x: -0.05, y: 0.32 }, { x: 1.05, y: 0.02 }], stops: ["#010611", "#03142E", "#0A3560", "#2A7FB4", "#A8E4FF"], brightness: 0.75 });
  const kit = new Kit(scene, 2203);
  const [yellow, iron, red, orange, wood, brass, white, black, sand, stone] = [kit.mat("sub", { surface: "light", gain: 0.84, grain: 0.03 }), kit.mat("iron"), kit.mat("cloth"), kit.mat("roof"), kit.mat("wood"), kit.mat("brass"), kit.mat("white"), kit.mat("black"), kit.mat("sand", { gain: 0.72 }), kit.mat("rock")];
  const [port, jelly, lure] = [kit.mat("lit"), kit.mat("jelly", { surface: "bloom", gain: 1.2, glow: 0.85, group: 1, grain: 0.05 }), kit.mat("lure", { surface: "water", gain: 1.3, glow: 1, group: 1, soft: true })];
  const jelly2 = kit.mat("jelly blue", { surface: "water", gain: 1.1, glow: 0.85, group: 1, grain: 0.05 });

  // ── the bottom: pale mud between dark rock, with a ridge at the back ──
  const hill = (x: number, z: number) => 0.55 * Math.exp(-((x - 1.9) ** 2 + (z + 1.5) ** 2) / 0.7) + 0.35 * Math.exp(-((x + 2.1) ** 2 + (z + 1.2) ** 2) / 0.6) + 0.05 * Math.sin(x * 3 + z * 4);
  const { ground, edge } = kit.island({ r: 2.62, seed: 41, deep: 1.5, uneven: 0.8, hill, top: "sand", skin: "rock", under: "rock", hang: false, paint: (x, z) => ({ mat: noise(x * 1.3, 5, z * 1.3) > 0.24 ? stone : sand, tone: 0.86 + 0.14 * Math.sin(x * 9 + z * 16 + 3 * noise(x * 1.5, 1, z * 1.5)) }) });
  const inside = (x: number, z: number, near = 0.2) => flat(x, z) < edge(x, z) - near;

  // ── the submarine: a yellow boat with round windows. All of it is one part ──
  const U: Vec3 = [-0.35, 1.32, 0.35];
  // It follows the foot of its searchlight, which goes to the place on the bottom you point at.
  const chest: Vec3 = [1.18, ground(1.18, 0.75), 0.75];
  const dives = scene.follower({ home: chest, from: [-0.55, chest[1], 0.0], to: [1.75, chest[1], 1.75], speed: 1.5, strolls: 40 });
  const sub = scene.part({ pivot: U, axis: [0, 0, 1], swing: 0.025, move: [0.03, 0.05, 0], beats: 1, with: { who: dives } });
  const hull = shape((x, y, z) => { const taper = x < 0 ? clamp(-x / 0.95, 0, 1) ** 2 * 0.72 : clamp(x / 0.8, 0, 1) ** 2.6 * 0.6; const r = 0.4 * (1 - taper); return Math.max(flat(y * 1.02, z) - r, Math.abs(x) - 0.92) * 0.72; }, [0, 0, 0], 1.02);
  const boat = new Thing()
    .add(hull, (x, y, z) => {
      for (const px of [-0.3, 0.04, 0.38]) { const r = flat(x - px, y - 0.05); if (r < 0.115 && Math.abs(z) > 0.2) return r < 0.075 ? port : r < 0.1 ? { mat: iron, tone: 1.6 } : black; }
      if (Math.abs(y + 0.14) < 0.024) return red;
      if (y < -0.14) return { mat: white, tone: 0.9 };
      return { mat: yellow, tone: Math.abs(fract((x + 5) / 0.34) - 0.5) > 0.47 ? 0.72 : 1.02 };
    })
    .add(melted(0.04, shape((x, y, z) => Math.max(Math.hypot(x * 0.62, z) - 0.15, y - 0.62, 0.2 - y) * 0.8, [0, 0.42, 0], 0.4)), (_x, y) => (y > 0.56 ? red : { mat: yellow, tone: 1.06 }))
    .add(together(pole([-0.06, 0.58, 0], [-0.06, 0.9, 0], 0.022), capsule([-0.06, 0.9, 0], [0.07, 0.9, 0], 0.03)), { mat: iron, tone: 1.4 })
    .add(sphere(0.105, 0.9, 0, 0.03), port, { shadow: false })
    .add(together(box(-0.86, 0, 0, 0.1, 0.34, 0.018, 0.01), box(-0.86, 0, 0, 0.1, 0.018, 0.34, 0.01), box(0.28, -0.12, 0, 0.13, 0.016, 0.52, 0.01)), red)
    .add(tipped(ring(-1.02, 0, 0, 0.2, 0.026), [-1.02, 0, 0], [0, 0, 1], Math.PI / 2), { mat: iron, tone: 1.4 })
    .add(tipped(cylinder(0.83, -0.02, 0, 0.13, 0.05, 0.02), [0.83, -0.02, 0], [0, 0, 1], Math.PI / 2), port, { shadow: false });
  const yaw = -0.42;
  scene.put(boat, U, { yaw, part: sub });
  const along = (d: number, y = 0): Vec3 => [U[0] + Math.cos(yaw) * d, U[1] + y, U[2] - Math.sin(yaw) * d];
  // Its screw turns by itself, so it goes round where the boat rocks least.
  const S = along(-1.03);
  const screw = scene.part({ pivot: S, axis: [Math.cos(yaw), 0, -Math.sin(yaw)], turns: 4, with: { who: dives } });
  scene.put(new Thing().add(together(...[0, 1, 2].map((i) => tipped(ellipsoid(0, 0.09, 0, 0.018, 0.09, 0.04), [0, 0, 0], [1, 0, 0], i * 2.094)), sphere(0, 0, 0, 0.035)), brass), S, { yaw, part: screw });
  // The searchlight, falling on the chest.
  const beam = new Thing();
  const nose = along(0.9, -0.03);
  const way = unit([chest[0] - nose[0], chest[1] + 0.1 - nose[1], chest[2] - nose[2]]);
  const far = 0.6 * Math.hypot(chest[0] - nose[0], chest[1] + 0.1 - nose[1], chest[2] - nose[2]);
  const side = unit([way[2], 0, -way[0]]);
  const over: Vec3 = [way[1] * side[2], way[2] * side[0] - way[0] * side[2], -way[1] * side[0]];
  const light = kit.mat("beam", { surface: "light", gain: 1, glow: 1, group: 0, soft: true });
  for (let i = 0; i < 460; i++) {
    const u = Math.pow(fract(0.5 + i * 0.7548777), 0.7);
    const out = (0.09 + 0.25 * u) * Math.sqrt((i + 0.5) / 460);
    const [c, s] = [Math.cos(i * 2.399963) * out, Math.sin(i * 2.399963) * out];
    const at = [0, 1, 2].map((k) => nose[k] + way[k] * u * far + side[k] * c + over[k] * s) as Vec3;
    for (const f of [-1, 1]) beam.disc({ at, faces: [0.4, 0.3, f], r: 0.016 * (1.2 - 0.5 * u), mat: light, light: [1, 1, 1, 0] });
  }
  scene.put(beam, [0, 0, 0], { part: sub });
  scene.lamp([chest[0] - 0.05, chest[1] + 0.55, chest[2] + 0.15], { reach: 1.35, power: 1.5 });
  scene.lamp(along(0.2, -0.75), { reach: 1.5, power: 0.55 });

  // ── the chest, half in the mud, full of gold ──
  const gold = kit.mat("gold", { surface: "light", gain: 1.1, grain: 0.1, glow: 0.35 });
  const box0 = new Thing()
    .add(without(box(0, 0.14, 0, 0.3, 0.15, 0.19, 0.01), box(0, 0.24, 0, 0.255, 0.12, 0.145)), (x, y) => (Math.abs(Math.abs(x) - 0.19) < 0.03 || y < 0.03 || y > 0.265 ? brass : { mat: wood, tone: fract(y / 0.09) < 0.14 ? 0.6 : 1.05 }))
    .add(uneven(ellipsoid(0, 0.22, 0, 0.26, 0.11, 0.15), 0.05, 16, 3), (x, y, z) => ({ mat: shadeOf(Math.floor(x / 0.05), Math.floor(z / 0.05)) > 0.88 ? red : gold, tone: 0.9 + 0.3 * noise(x * 20, y * 20, z * 20) }));
  scene.put(box0, chest, { yaw: 0.35 });
  const lidAt: Vec3 = [chest[0] - Math.sin(0.35) * 0.19, chest[1] + 0.29, chest[2] - Math.cos(0.35) * 0.19];
  const lid = scene.part({ pivot: lidAt, axis: [Math.cos(0.35), 0, -Math.sin(0.35)] });
  scene.put(new Thing().add(shape((x, y, z) => Math.max(Math.abs(x) - 0.3, Math.abs(flat(y, z - 0.19) - 0.17) - 0.026, -0.01 - y), [0, 0.09, 0.19], 0.38), (x) => (Math.abs(Math.abs(x) - 0.19) < 0.03 || Math.abs(x) > 0.275 ? brass : wood)).add(box(0, 0.02, 0.37, 0.045, 0.05, 0.015, 0.005), brass), lidAt, { yaw: 0.35, part: lid });
  for (let i = 0; i < 26; i++) { const a = i * 2.4; const r = 0.34 + 0.34 * shadeOf(i, 3); const [x, z] = [chest[0] + Math.cos(a) * r, chest[2] + Math.sin(a) * r * 0.75 + 0.1]; if (inside(x, z)) scene.add(tipped(cylinder(x, ground(x, z) + 0.02, z, 0.032, 0.01), [x, ground(x, z) + 0.02, z], [1, 0, 0], 0.5 * shadeOf(i)), gold); }

  // ── the wreck: ribs, planks and a mast that leans, on the ridge at the back ──
  const R: Vec3 = [0.85, 0.1, -1.15];
  const wreck = new Thing();
  const rib = (z: number) => 0.42 * (1 - (z / 1.25) ** 2);
  const shell = shape((x, y, z) => { const r = rib(z) + 0.02; return Math.max(Math.abs(Math.hypot(x, (y - 0.42) * 0.92) - r) - 0.028, y - 0.44 - 0.16 * Math.abs(z) + 0.1 * noise(z * 4, 2, x), Math.abs(z) - 1.05, x > 0.1 ? 0.3 * noise(z * 3, y * 4, 5) - 0.02 : -1) * 0.7; }, [0, 0.3, 0], 1.25);
  const plank: Painter = (_x, y, z) => ({ mat: wood, tone: fract(y / 0.085) < 0.16 ? 0.5 : 0.8 + 0.2 * shadeOf(Math.floor(y / 0.085), Math.floor(z / 0.5)) });
  wreck.add(shell, plank);
  for (let i = -4; i <= 4; i++) { const z = i * 0.235; const r = rib(z); if (r > 0.1) wreck.add(shape((x, y, Z) => Math.max(Math.abs(Z - z) - 0.026, Math.abs(Math.hypot(x, (y - 0.42) * 0.92) - r + 0.02) - 0.034, y - 0.78 - 0.12 * Math.sin(i * 2)), [0, 0.4, z], r + 0.16), { mat: wood, tone: 0.72 }); }
  wreck.add(pole([0, 0.1, 0.15], [0.42, 1.65, 0.05], 0.045, 0.028), { mat: wood, tone: 0.9 }).add(pole([0.02, 1.18, 0.32], [0.62, 1.28, -0.2], 0.022), { mat: wood, tone: 0.9 });
  for (let i = 0; i < 150; i++) { const [u, v] = [shadeOf(i, 1), shadeOf(i, 2)]; if (noise(u * 5, v * 5, 3) > 0.12) continue; for (const f of [-1, 1]) wreck.disc({ at: [0.08 + u * 0.5, 1.2 - v * 0.55 + 0.05 * u, 0.28 - u * 0.44 + 0.04 * Math.sin(v * 7)], faces: [f * 0.6, 0.1, f], r: 0.03, mat: sand, moves: DISC.sway, start: 0.2 + v * 0.5 }); }
  scene.put(wreck, R, { yaw: 1.22 });

  // ── eight arms behind a rock, and two eyes that look over it ──
  const O: Vec3 = [-1.62, ground(-1.62, -0.75), -0.75];
  const skin = kit.mat("octopus", { surface: "cloth", gain: 1.12, grain: 0.1 });
  const pale = kit.mat("bloom", { gain: 0.95 });
  const head = scene.part({ pivot: O, axis: [0, 0, 1], swing: 0.04, beats: 1 });
  scene.put(
    new Thing()
      .add(uneven(melted(0.12, ellipsoid(0, 0.82, -0.12, 0.42, 0.46, 0.4), ellipsoid(0, 0.4, 0.05, 0.3, 0.24, 0.26)), 0.03, 6, 2), (x, y, z) => (noise(x * 6, y * 6, z * 6) > 0.3 ? pale : { mat: skin, tone: 0.9 + 0.2 * clamp(y, 0, 1) }))
      .add(together(ellipsoid(-0.19, 0.5, 0.24, 0.085, 0.095, 0.06), ellipsoid(0.19, 0.5, 0.24, 0.085, 0.095, 0.06)), kit.mat("eye", { surface: "light", gain: 1.15, glow: 0.5 }), { shadow: false })
      .add(together(box(-0.19, 0.5, 0.3, 0.058, 0.02, 0.014, 0.008), box(0.19, 0.5, 0.3, 0.058, 0.02, 0.014, 0.008)), black, { shadow: false }),
    O,
    { yaw: 0.45, part: head }
  );
  /** One arm: out along the ground, then up in a curl. */
  const arm = (a: number, long: number, curl: number): Shape => {
    const points: Vec3[] = [];
    let [x, y, z, up] = [Math.cos(a) * 0.2, 0.18, Math.sin(a) * 0.2, -0.35];
    for (let i = 0; i <= 11; i++) { points.push([x, y, z]); const s = long / 11; x += Math.cos(a) * Math.cos(up) * s; z += Math.sin(a) * Math.cos(up) * s; y = Math.max(0.05, y + Math.sin(up) * s); up += curl * (i > 3 ? 1 : 0.35); }
    return melted(0.03, ...points.slice(1).map((p, i) => capsule(points[i], p, mix(0.1, 0.03, i / 11))));
  };
  const suckers = (s: Shape): Painter => (x, y, z, _nx, ny) => (ny < -0.15 && s.dist(x, y, z) > -1 && fract((x + z) / 0.07) < 0.55 ? pale : { mat: skin, tone: 0.92 + 0.12 * noise(x * 7, y * 7, z * 7) });
  const arms = [[[1.5, 1.05, 0.34], [0.2, 0.95, 0.42]], [[2.5, 0.95, 0.4], [3.5, 0.8, 0.44]], [[0.85, 1.25, 0.24], [4.6, 0.8, 0.5]]].map((pair, i) => {
    const part = scene.part({ pivot: [O[0], O[1] + 0.15, O[2]], axis: [i - 1, 0, 1], swing: 0.07, beats: 1, start: i * 2 });
    for (const [a, long, curl] of pair) { const s = arm(a, long, curl); scene.put(new Thing().add(s, suckers(s)), O, { part }); }
    return part;
  });

  // ── jellyfish. They rise and sink; their threads hang below them ──
  const jellies = [[1.75, 1.72, -0.35, 0.27, jelly], [0.72, 2.02, -0.75, 0.19, jelly2], [2.12, 1.05, 0.45, 0.16, jelly2]].map(([x, y, z, r, mat], i) => {
    const part = scene.part({ pivot: [x, y, z], axis: [0, 0, 1], swing: 0.06, move: [0.03, 0.1, 0], beats: 2, start: i * 2.1 });
    const t = new Thing().add(shape((X, Y, Z) => { const d = Math.hypot(X, Y * 1.2, Z); const wave = 0.02 * Math.sin(Math.atan2(Z, X) * 8); return Math.max(Math.abs(d - r) - 0.024, -0.03 - wave - Y); }, [0, r * 0.4, 0], r * 1.2), (X, Y, Z) => ({ mat, tone: 0.72 + 0.34 * clamp(Y / r, 0, 1) + (fract((Math.atan2(Z, X) / 6.2832) * 8) < 0.16 ? 0.25 : 0) }), { shadow: false }).add(ellipsoid(0, r * 0.25, 0, r * 0.42, r * 0.32, r * 0.42), { mat, tone: 1.25 }, { shadow: false });
    for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.2832; const long = r * (k % 3 ? 2.6 : 3.7); for (let v = 0; v < long; v += 0.035) for (const f of [-1, 1]) t.disc({ at: [Math.cos(a) * r * (0.75 - 0.2 * (v / long)) + 0.035 * Math.sin(v * 11 + k), -0.02 - v, Math.sin(a) * r * (0.75 - 0.2 * (v / long)) + 0.03 * Math.cos(v * 9 + k)], faces: [f * 0.6, 0.2, f], r: k % 3 ? 0.013 : 0.021, mat, tone: 0.95 - 0.35 * (v / long), light: [1, 1, 1, 0] }); }
    scene.put(t, [x, y, z], { part });
    scene.lamp([x, y, z], { reach: 1.15, power: 0.55, group: 1, halo: 0.45, part });
    return part;
  });

  // ── the fish with a lamp of its own ──
  const A: Vec3 = [-0.55, ground(-0.55, 1.55) + 0.42, 1.55];
  const angler = scene.part({ pivot: A, axis: [0, 1, 0], swing: 0.1, move: [0.04, 0.03, 0], beats: 1 });
  scene.put(
    new Thing()
      .add(melted(0.05, ellipsoid(0, 0, 0, 0.17, 0.18, 0.24), capsule([0, 0, -0.16], [0, 0.01, -0.32], 0.05)), (x, y, z) => (z > 0.13 && Math.abs(y + 0.035 - 0.05 * Math.cos(x * 18)) < 0.032 ? black : { mat: kit.mat("fish", { surface: "pine", gain: 1.35, grain: 0.12 }), tone: 0.95 + 0.12 * noise(x * 9, y * 9, z * 9) }))
      .add(together(...[-0.1, -0.05, 0, 0.05, 0.1].flatMap((x) => [cone(x, -0.035, 0.225 - Math.abs(x) * 0.35, 0.013, 0.002, 0.028), tipped(cone(x + 0.02, 0.025, 0.225 - Math.abs(x) * 0.35, 0.013, 0.002, 0.028), [x + 0.02, 0.025, 0.225 - Math.abs(x) * 0.35], [1, 0, 0], Math.PI)])), white, { shadow: false })
      .add(together(sphere(-0.095, 0.105, 0.14, 0.036), sphere(0.095, 0.105, 0.14, 0.036)), white, { shadow: false })
      .add(together(sphere(-0.1, 0.108, 0.17, 0.016), sphere(0.1, 0.108, 0.17, 0.016)), black, { shadow: false })
      .add(together(box(0, 0.01, -0.38, 0.012, 0.12, 0.07, 0.01), box(-0.19, -0.03, -0.02, 0.06, 0.012, 0.06, 0.01), box(0.19, -0.03, -0.02, 0.06, 0.012, 0.06, 0.01), box(0, 0.19, -0.08, 0.012, 0.05, 0.1, 0.01)), orange)
      .add(together(capsule([0, 0.16, 0.04], [0, 0.34, 0.14], 0.012), capsule([0, 0.34, 0.14], [0, 0.32, 0.3], 0.011)), { mat: iron, tone: 1.4 })
      .add(sphere(0, 0.3, 0.33, 0.042), lure, { shadow: false }),
    A,
    { yaw: 0.85, size: 1.1, part: angler }
  );
  scene.lamp([A[0] + 0.28, A[1] + 0.33, A[2] + 0.24], { reach: 0.85, power: 0.9, group: 1, halo: 0.5, part: angler });

  // ── hot springs in the rock, worms with red heads, weed, sponges, a crab ──
  for (const [x, z, h] of [[-2.2, 0.42, 0.62], [-1.98, 0.68, 0.42], [-2.36, 0.72, 0.3]]) {
    if (!inside(x, z, 0.05)) continue;
    const y = ground(x, z);
    scene.add(uneven(cone(x, y + h / 2, z, 0.15, 0.07, h / 2), 0.05, 7, x * 5), (X, Y, Z) => ({ mat: noise(X * 6, Y * 6, Z * 6) > 0.25 ? orange : stone, tone: 0.8 + 0.3 * ((Y - y) / h) }));
    for (let i = 0; i < 46; i++) scene.disc({ at: [x + kit.between(-0.03, 0.03), y + h + 0.03, z + kit.between(-0.03, 0.03)], faces: [0, 1, 0], r: kit.between(0.04, 0.07), mat: kit.mat("murk", { surface: "pine", gain: 0.75, soft: true }), moves: DISC.smoke, start: i / 46, light: [0.9, 0.7, 0.1, 0] });
  }
  for (let i = 0; i < 17; i++) { const [x, z] = [-1.72 + kit.between(-0.2, 0.36), 0.95 + kit.between(-0.22, 0.26)]; if (!inside(x, z, 0.1)) continue; const h = kit.between(0.16, 0.36); const y = ground(x, z); scene.add(pole([x, y - 0.03, z], [x + 0.03, y + h, z], 0.022), { mat: white, tone: 0.85 }); for (let k = 0; k < 8; k++) scene.disc({ at: [x + 0.03 + Math.cos(k) * 0.022, y + h + 0.015 + 0.018 * (k % 3), z + Math.sin(k) * 0.022], faces: [Math.cos(k), 0.5, Math.sin(k)], r: 0.024, mat: red, moves: DISC.sway, start: 0.3 }); }
  for (const [x, z, h] of [[2.2, -0.2, 0.62], [0.12, -1.85, 0.7], [1.75, 1.42, 0.42], [-0.95, -1.7, 0.6]]) if (inside(x, z, 0.1)) scene.put(kit.weed(h, { mat: "leaf", blades: 4 }), [x, ground(x, z), z]);
  for (const [x, z, r] of [[0.35, 1.9, 0.12], [2.02, 1.0, 0.15], [-1.1, 1.95, 0.1]]) if (inside(x, z, 0.05)) scene.add(without(uneven(ellipsoid(x, ground(x, z) + r * 0.8, z, r, r * 1.1, r), 0.02, 12, x), cylinder(x, ground(x, z) + r * 1.8, z, r * 0.55, r * 0.7)), (X, y, Z) => ({ mat: pale, tone: 0.85 + 0.2 * noise(X * 12, y * 12, Z * 12) }));
  for (const [x, z, r, s] of [[-1.0, -0.2, 0.2, 2], [1.75, 0.15, 0.24, 5], [0.42, 1.3, 0.13, 7], [-2.25, -0.1, 0.22, 9]]) scene.put(kit.boulder(r, s, { moss: "grass" }), [x, ground(x, z), z]);
  const crabAt: Vec3 = [0.55, ground(0.55, 1.72) + 0.06, 1.72];
  scene.put(new Thing().add(ellipsoid(0, 0, 0, 0.1, 0.055, 0.07), orange).add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.08, 0, 0.04], [s * 0.16, 0.05, 0.1], 0.017), sphere(s * 0.17, 0.075, 0.12, 0.036), ...[-0.04, 0, 0.04].map((z) => capsule([s * 0.08, 0, z], [s * 0.17, -0.05, z * 1.5], 0.012))])), orange).add(together(sphere(-0.03, 0.075, 0.045, 0.016), sphere(0.03, 0.075, 0.045, 0.016)), black, { shadow: false }), crabAt, { yaw: -0.4 });
  // Specks that glow and drift, and air from the submarine.
  kit.fireflies(34, [2.5, 1.8], [0.4, 2.3]);
  for (const d of kit.bubbles(26, 0.06).discs) scene.disc({ ...d, at: [S[0] + d.at[0], S[1] + 0.05, S[2] + d.at[2]] });

  const coins = scene.burst({ at: [chest[0], chest[1] + 0.32, chest[2]], count: 90, mat: [gold, brass], r: 0.034, speed: 1.05, gravity: 1.15, seconds: 1.7, spread: 0.6, wide: 0.14 });
  const air = scene.burst({ who: dives, whole: true, at: [U[0], U[1] + 0.35, U[2]], count: 130, mat: [kit.mat("splash"), white], r: 0.036, speed: 0.9, gravity: -0.55, seconds: 1.8, spread: 1.1, wide: 0.5, light: [1, 0.9, 0, 0] });
  const ink = scene.burst({ at: [O[0] + 0.15, O[1] + 0.4, O[2] + 0.3], count: 150, mat: kit.mat("ink", { surface: "pine", gain: 0.5, soft: true }), r: 0.08, speed: 0.75, gravity: -0.05, seconds: 2.2, spread: 1.1, way: [0.35, 0.5, 1], wide: 0.12, light: [0.9, 0.7, 0, 0] });
  scene.spot("Open the treasure chest", [chest[0], chest[1] + 0.25, chest[2]], 0.38, act.flip(lid, 1.1, { turn: -1.5 }), act.burst(coins, 0.4), act.burst(coins, 0.9));
  scene.spot("Send the submarine up", { who: dives, at: U }, 0.6, act.hop(sub, 3.4, 0.42), act.burst(air), act.burst(air, 0.7), act.burst(air, 1.4), act.spin(screw, 3, 6));
  scene.spot("Wake the octopus", [O[0] + 0.1, O[1] + 0.6, O[2]], 0.5, act.hop(head, 1.4, 0.2), ...arms.map((p, i) => act.swing(p, 3, { turn: i % 2 ? 0.34 : -0.34, after: i * 0.12 })), act.burst(ink, 0.5), act.burst(ink, 1.1));
  scene.spot("Call the lantern fish", A, 0.32, act.go(angler, 6, { move: [1.15, 0.12, -0.05], turn: 0.4 }));
  scene.spot("Send the jellyfish up", [1.75, 1.72, -0.35], 0.45, ...jellies.map((p, i) => act.go(p, 6, { move: [0, 0.42 + 0.1 * i, 0], after: i * 0.25 })));
  scene.spot("Switch the searchlight", [chest[0] - 0.62, chest[1] + 0.62, chest[2] - 0.05], 0.26, act.lamps(0));
  return scene;
}

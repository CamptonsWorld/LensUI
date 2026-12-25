import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { flag, lathe } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, step, tipped, together, uneven, type Vec3 } from "../shapes";

export function marsRover(): Scene {
  const scene = new Scene("mars-rover", "Mars rover", { rock: "#B4513A", grass: "#7CC46E", wall: "#F0C8A0", roof: "#EE7A40", wood: "#7E3E30", water: "#74CDEA", light: "#FFD98C", pine: "#34507E", cloth: "#DC3B3E", bloom: "#F6A184", metal: "#B9BECB", snow: "#FBF6F0" });
  scene.about = "Red dunes with a garden under glass. The rover drives to the spot you point at, and looks around.";
  scene.words = "space red planet robot desert astronaut helicopter rocket greenhouse alien follow drive";
  scene.view = { yaw: 0.4, pitch: 0.38, distance: 17, target: [0, 0.55, 0] };
  scene.light = "dusk";
  scene.key = [-0.62, 0.5, 0.6];
  scene.sky = skyLike("look-frost-bloom", { stops: ["#5B2A34", "#A14C3E", "#E0915E", "#F6CFA0", "#86B9CC"], params: { a: 5, b: 1.3, c: 0.5 }, brightness: 0.82 });
  const kit = new Kit(scene, 2503);
  const [dust, rock, white, metal, iron, black, gold, red, blue, glass, lit] = [kit.mat("dust", { surface: "roof", gain: 0.92, grain: 0.12 }), kit.mat("rock"), kit.mat("white"), kit.mat("metal"), kit.mat("iron"), kit.mat("black"), kit.mat("brass", { gain: 0.95 }), kit.mat("cloth"), kit.mat("pine", { gain: 1.1 }), kit.mat("ice", { gain: 1.1 }), kit.mat("lit")];

  // ── dunes, a crater, tracks of wheels ──
  const crater: [number, number, number] = [-1.6, 0.82, 0.62];
  /** The plain the rover drives on: half as far as it goes, and its middle. It is flat, so its wheels stay on the ground. */
  const PLAIN = { x: 0.42, z: 1.2, wide: 0.98, deep: 0.8 };
  const pad: [number, number] = [-1.42, -1.05];
  const hill = (x: number, z: number) => {
    const d = flat(x - crater[0], z - crater[1]) / crater[2];
    const bowl = d < 1.6 ? -0.3 * step(0.95, 0.2, d) + 0.13 * Math.exp(-((d - 1.05) ** 2) / 0.035) : 0;
    const smooth = step(0.4, 0.8, flat(x - pad[0], z - pad[1]));
    const level = step(0.35, 0.75, flat(Math.max(0, Math.abs(x - PLAIN.x) - PLAIN.wide), Math.max(0, Math.abs(z - PLAIN.z) - PLAIN.deep)));
    return bowl + smooth * level * (0.07 * Math.sin(x * 1.7 + z * 2.6 + 1.4 * noise(x * 0.8, 3, z * 0.8)) + 0.24 * Math.exp(-((x - 0.2) ** 2 + (z + 1.9) ** 2) / 0.5));
  };
  const yaw = -0.5;
  const R: [number, number] = [0.32, 0.82];
  const track = (x: number, z: number) => { const [u, v] = [(x - R[0]) * Math.sin(yaw) + (z - R[1]) * Math.cos(yaw), (x - R[0]) * Math.cos(yaw) - (z - R[1]) * Math.sin(yaw)]; return u < -0.1 && u > -2.4 && Math.abs(Math.abs(v + 0.14 * Math.sin(u * 1.6)) - 0.25) < 0.05 && fract((u + 9) / 0.09) < 0.6; };
  const { ground, edge } = kit.island({ r: 2.78, seed: 67, deep: 1.7, uneven: 0.8, hill, top: "roof", skin: "roof", under: "rock", hang: false, paint: (x, z) => ({ mat: noise(x * 1.1 + 4, 3, z * 1.1) > 0.33 ? rock : dust, tone: (track(x, z) ? 0.66 : 0.95) + 0.09 * Math.sin(x * 11 + z * 15 + 3 * noise(x * 1.2, 1, z * 1.2)) }) });
  const inside = (x: number, z: number, near = 0.2) => flat(x, z) < edge(x, z) - near;

  // ── the rover: six wheels, a gold box, a mast with a camera and an arm ──
  const V: Vec3 = [R[0], ground(R[0], R[1]) + 0.01, R[1]];
  const ahead: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  const drives = scene.follower({ home: V, front: ahead, from: [PLAIN.x - PLAIN.wide, V[1], PLAIN.z - PLAIN.deep], to: [PLAIN.x + PLAIN.wide, V[1], PLAIN.z + PLAIN.deep], speed: 1.25, strolls: 45 });
  const rover = scene.part({ pivot: V, with: { who: drives } });
  const local = (x: number, y: number, z: number, k = 1.22): Vec3 => [V[0] + k * (x * Math.cos(yaw) + z * Math.sin(yaw)), V[1] + k * y, V[2] + k * (-x * Math.sin(yaw) + z * Math.cos(yaw))];
  const body = new Thing()
    .add(box(0, 0.32, -0.02, 0.21, 0.085, 0.32, 0.02), (x, y, z, _nx, ny) => (ny > 0.5 ? { mat: white, tone: 0.95 } : Math.abs(y - 0.32) < 0.03 && Math.abs(z) < 0.26 ? gold : Math.abs(x) > 0.2 ? { mat: gold, tone: 0.8 } : white))
    .add(tipped(box(0, 0.45, -0.24, 0.16, 0.05, 0.1, 0.01), [0, 0.42, -0.2], [1, 0, 0], 0.4), { mat: iron, tone: 1.2 })
    .add(tipped(cylinder(-0.11, 0.44, 0.02, 0.085, 0.012), [-0.11, 0.44, 0.02], [0, 0, 1], 0.35), { mat: white, tone: 1.1 });
  for (const s of [-1, 1]) {
    body.add(together(pole([s * 0.22, 0.3, -0.05], [s * 0.27, 0.16, 0.12], 0.02), pole([s * 0.27, 0.16, 0.12], [s * 0.27, 0.13, 0.34], 0.018), pole([s * 0.27, 0.16, 0.12], [s * 0.27, 0.12, 0.02], 0.018), pole([s * 0.22, 0.3, -0.05], [s * 0.27, 0.12, -0.32], 0.018)), metal);
  }
  // Two wheels share an axle, and turn with the way it goes.
  for (const z of [-0.33, 0.01, 0.34]) {
    const axle = scene.part({ pivot: local(0, 0.105, z), axis: [Math.cos(yaw), 0, -Math.sin(yaw)], with: { who: drives, rolls: 1 / (0.105 * 1.22) } });
    const pair = new Thing();
    for (const s of [-1, 1]) pair.add(tipped(cylinder(s * 0.29, 0.105, z, 0.105, 0.052, 0.012), [s * 0.29, 0.105, z], [0, 0, 1], Math.PI / 2), (_x, y, Z) => { const r = flat(y - 0.105, Z - z); return r < 0.04 ? metal : { mat: iron, tone: fract((Math.atan2(y - 0.105, Z - z) / 6.2832) * 8) < 0.4 ? 0.6 : 1.5 }; });
    scene.put(pair, V, { yaw, size: 1.22, part: axle });
  }
  // The arm reaches for a rock in front of it.
  body.add(together(capsule([0.1, 0.32, 0.3], [0.16, 0.44, 0.48], 0.024), capsule([0.16, 0.44, 0.48], [0.1, 0.2, 0.62], 0.021)), metal).add(cylinder(0.1, 0.17, 0.62, 0.05, 0.05, 0.01), iron);
  scene.put(body, V, { yaw, size: 1.22, part: rover });
  const eyeAt = local(0.12, 0.4, 0.18);
  const eye = scene.part({ pivot: eyeAt, swing: 0.4, beats: 1, watch: { front: ahead, most: 1.4 }, with: { who: drives } });
  scene.put(new Thing().add(pole([0, 0, 0], [0, 0.36, 0], 0.022), metal).add(box(0, 0.42, 0.01, 0.095, 0.055, 0.06, 0.015), white).add(together(...[-0.045, 0.045].map((x) => tipped(cylinder(x, 0.42, 0.075, 0.032, 0.016), [x, 0.42, 0.075], [1, 0, 0], Math.PI / 2))), (x, y, z) => (z > 0.088 && flat(Math.abs(x) - 0.045, y - 0.42) < 0.018 ? kit.mat("water") : black)), eyeAt, { yaw, size: 1.22, part: eye });
  // Dust behind its wheels while it drives.
  const trail = scene.part({ pivot: V, move: [0, 0.025, 0], beats: 40, with: { who: drives, when: "goes" } });
  const haze = kit.mat("haze", { surface: "wall", gain: 1.0, grain: 0.1, soft: true });
  for (let i = 0; i < 70; i++) { const u = kit.rnd(); scene.disc({ at: local((i % 2 ? 0.29 : -0.29) + kit.between(-0.09, 0.09) * (0.5 + u), 0.02 + 0.2 * u * kit.rnd(), -0.42 - 0.42 * u), faces: [0, 0.6, 1], r: 0.032 * (1.1 - 0.5 * u), mat: haze, moves: DISC.part + trail, light: [1, 0.8, 0.1, 0] }); }
  const drillAt: Vec3 = [0.28, 0, 2.46];
  scene.put(kit.boulder(0.2, 12), [drillAt[0], ground(drillAt[0], drillAt[2]) - 0.02, drillAt[2]]);

  // ── the small helicopter: its blades are a part that turns all the time ──
  const A: Vec3 = [2.0, ground(2.0, 1.16) + 0.02, 1.16];
  const flyer = scene.part({ pivot: A });
  scene.put(new Thing().add(box(0, 0.24, 0, 0.062, 0.062, 0.062, 0.012), (_x, y) => (y > 0.27 ? gold : { mat: white, tone: 1 })).add(together(...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => pole([x * 0.05, 0.22, z * 0.05], [x * 0.17, 0, z * 0.17], 0.012))), black).add(pole([0, 0.28, 0], [0, 0.47, 0], 0.013), metal).add(box(0, 0.48, 0, 0.055, 0.009, 0.035, 0.004), { mat: blue, tone: 1.1 }), A, { yaw: 0.4, size: 1.1, part: flyer });
  const blades = [[0.37, 5], [0.42, -5]].map(([y, turns], i) => {
    const at: Vec3 = [A[0], A[1] + y * 1.1, A[2]];
    const part = scene.part({ pivot: at, turns });
    scene.add(tipped(box(at[0], at[1], at[2], 0.29, 0.012, 0.03, 0.006), at, [0, 1, 0], i), { mat: iron, tone: 1.3 }, { part });
    return part;
  });

  // ── the rocket on its pad. It goes up, waits, and comes down again ──
  const K: Vec3 = [pad[0], ground(...pad), pad[1]];
  scene.add(cylinder(K[0], K[1] + 0.02, K[2], 0.56, 0.05, 0.01), (x, _y, z, _nx, ny) => { const r = flat(x - K[0], z - K[2]); return ny > 0.5 && (Math.abs(r - 0.42) < 0.03 || (r < 0.3 && Math.abs(Math.abs(x - K[0]) - 0.13) < 0.035) || (r < 0.16 && Math.abs(z - K[2]) < 0.035)) ? gold : { mat: metal, tone: 0.75 }; });
  const rocket = scene.part({ pivot: [K[0], K[1] + 0.1, K[2]] });
  scene.put(
    new Thing()
      .add(lathe([0, 0.2, 0], [[0, 0.17], [0.15, 0.215], [0.95, 0.215], [1.25, 0.15], [1.45, 0.05], [1.5, 0.01]]), (x, y, z) => (y > 1.3 ? red : Math.abs(y - 0.98) < 0.035 ? red : flat(x, y - 1.14) < 0.075 && z > 0.08 ? (flat(x, y - 1.14) < 0.05 ? lit : metal) : y < 0.34 ? { mat: iron, tone: 1.2 } : Math.abs(fract((y + 0.1) / 0.3) - 0.5) > 0.47 ? { mat: white, tone: 0.75 } : white))
      .add(together(...[0, 1, 2, 3].map((i) => tipped(shape((x, y, z) => Math.max(Math.abs(z) - 0.022, x - 0.24 - (0.62 - y) * 0.32, 0.16 - x, y - 0.62, 0.06 + (0.42 - x) * 0.55 - y), [0.28, 0.35, 0], 0.4), [0, 0, 0], [0, 1, 0], (i * Math.PI) / 2 + 0.4))), red)
      .add(cone(0, 0.14, 0, 0.13, 0.08, 0.06), iron),
    [K[0], K[1] + 0.05, K[2]],
    { part: rocket }
  );

  // ── the garden under glass: a dome with plants, a lock to go in by, panels to the Sun ──
  const G: Vec3 = [1.28, ground(1.28, -0.95), -0.95];
  scene.add(cylinder(G[0], G[1] + 0.06, G[2], 0.8, 0.09, 0.02), (_x, y) => (Math.abs(y - G[1] - 0.06) < 0.02 ? red : { mat: white, tone: 0.95 }));
  // Glass shows only where it has a frame, with a glint high up on the left.
  const dome = shape((x, y, z) => Math.max(Math.abs(Math.hypot(x, y * 1.06, z) - 0.76) - 0.018, 0.1 - y), [0, 0.4, 0], 0.82);
  scene.add({ ...dome, dist: (x, y, z) => { const [X, Y, Z] = [x - G[0], y - G[1], z - G[2]]; const a = Math.atan2(Z, X); const up = Math.asin(clamp(Y / 0.76, -1, 1)); const bars = Math.min(Math.abs(fract((a / 6.2832) * 10) - 0.5) * Math.cos(up) * 0.48, Math.abs(up - 0.62) * 0.76, Math.abs(up - 1.12) * 0.76); return Math.max(dome.dist(X, Y, Z), bars - 0.02); }, centre: [G[0], G[1] + 0.4, G[2]] }, { mat: metal, tone: 1.1 });
  for (let i = 0; i < 320; i++) { const a = 2.0 + 1.0 * shadeOf(i, 1); const up = 0.55 + 0.45 * shadeOf(i, 2); if (Math.abs(up - 0.82) < 0.05) continue; scene.disc({ at: [G[0] + Math.cos(a) * Math.cos(up) * 0.765, G[1] + Math.sin(up) * 0.725, G[2] + Math.sin(a) * Math.cos(up) * 0.765], faces: [Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up)], r: 0.018, mat: glass, light: [1, 1, 0, 0] }); }
  scene.add(cylinder(G[0], G[1] + 0.16, G[2], 0.7, 0.05), { mat: kit.mat("wood"), tone: 0.8 });
  scene.put(kit.tree(0.56, 0.24), [G[0] - 0.2, G[1] + 0.2, G[2] - 0.1]);
  scene.put(kit.tree(0.42, 0.18, { mat: "leaf", with: "cloth" }), [G[0] + 0.26, G[1] + 0.2, G[2] - 0.2]);
  for (let i = 0; i < 12; i++) { const a = i * 0.55; scene.put(kit.bush(0.075, "leaf", { dots: i % 2 ? "cloth" : "brass", dotCount: 6 }), [G[0] + Math.cos(a) * 0.52, G[1] + 0.2, G[2] + Math.sin(a) * 0.52]); }
  scene.lamp([G[0], G[1] + 0.5, G[2] + 0.1], { reach: 1.25, power: 1.6, halo: 0.45 });
  const lock = tipped(cylinder(G[0] - 0.42, G[1] + 0.27, G[2] + 0.78, 0.23, 0.2, 0.03), [G[0] - 0.42, G[1] + 0.27, G[2] + 0.78], [1, 0, 0], Math.PI / 2);
  scene.add(tipped(lock, [G[0] - 0.42, G[1] + 0.27, G[2] + 0.78], [0, 1, 0], -0.45), (x, y, z) => { const [u, w] = [(x - G[0] + 0.42) * Math.cos(-0.45) - (z - G[2] - 0.78) * Math.sin(-0.45), (x - G[0] + 0.42) * Math.sin(-0.45) + (z - G[2] - 0.78) * Math.cos(-0.45)]; const r = flat(u, y - G[1] - 0.27); return w > 0.17 ? (r < 0.15 ? (r < 0.07 ? lit : { mat: metal, tone: 0.8 }) : red) : { mat: white, tone: Math.abs(w) < 0.03 ? 0.7 : 1 }; });
  for (const [x, z, a] of [[2.28, -0.12, -0.35], [2.32, 0.42, -0.25]]) if (inside(x, z, 0.05)) { const y = ground(x, z); scene.add(pole([x, y, z], [x, y + 0.3, z], 0.022), metal); scene.put(new Thing().add(tipped(box(0, 0, 0, 0.26, 0.012, 0.19, 0.004), [0, 0, 0], [1, 0, 0], 0.62), (X, Y, Z) => (fract((X + 9) / 0.13) < 0.12 || fract((Z + Y + 9) / 0.115) < 0.12 ? metal : { mat: blue, tone: 1.15 })), [x, y + 0.33, z], { yaw: a }); }

  // ── somebody in a suit, with a flag ──
  const M: Vec3 = [-0.42, ground(-0.42, -0.1), -0.1];
  const walker = scene.part({ pivot: M });
  scene.put(
    new Thing()
      .add(together(capsule([-0.045, 0.04, 0], [-0.04, 0.17, 0], 0.045), capsule([0.045, 0.04, 0], [0.04, 0.17, 0], 0.045)), { mat: white, tone: 0.9 })
      .add(melted(0.03, box(0, 0.27, 0, 0.085, 0.09, 0.06, 0.04), capsule([-0.09, 0.32, 0], [-0.14, 0.2, 0.04], 0.034), capsule([0.09, 0.32, 0], [0.18, 0.44, 0.03], 0.034)), (_x, y, z) => (z > 0.045 && Math.abs(y - 0.29) < 0.03 ? red : white))
      .add(box(0, 0.29, -0.085, 0.075, 0.1, 0.04, 0.02), metal)
      .add(sphere(0, 0.44, 0.005, 0.092), (x, y, z) => (z > 0.045 && Math.abs(y - 0.44) < 0.05 && Math.abs(x) < 0.07 ? { mat: gold, tone: 1.1 } : white)),
    M,
    { yaw: 0.5, size: 1.15, part: walker }
  );
  scene.put(flag(kit, 0.74, ["cloth", "white", "pine"], { w: 0.34, tall: 0.21 }), [M[0] - 0.3, M[1], M[2] + 0.05], { yaw: 0.2 });

  // ── a whirl of dust, rocks, an arch, two small moons ──
  const U: Vec3 = [2.05, ground(2.05, 0.95), 0.62];
  const E: Vec3 = [-2.18, ground(-2.18, 0.05), 0.05];
  const whirl = scene.part({ pivot: E, turns: 4 });
  for (let i = 0; i < 620; i++) { const u = i / 620; const a = i * 0.42 + shadeOf(i, 2) * 1.1; const r = (0.05 + 0.26 * u ** 1.4) * (0.8 + 0.35 * shadeOf(i, 1)); scene.disc({ at: [E[0] + Math.cos(a) * r + 0.1 * Math.sin(u * 5), E[1] + 0.03 + u * 1.05, E[2] + Math.sin(a) * r], faces: [Math.cos(a), 0.3, Math.sin(a)], r: 0.03, mat: haze, moves: DISC.part + whirl, tone: 0.85 + 0.25 * shadeOf(i, 3), light: [1, 0.8, 0.1, 0] }); }
  const arch = uneven(shape((x, y, z) => { const p = flat(x - 0.35, (y - 0.02) * 0.9) - 0.5; return Math.hypot(Math.max(Math.abs(p) - 0.05, 0) * 1, z * 0.8) - 0.15 - 0.04 * Math.sin(y * 17); }, [0.35, 0.3, 0], 0.85), 0.07, 3, 5);
  scene.put(new Thing().add(arch, (x, y, z) => ({ mat: Math.sin(y * 24) > 0.4 ? dust : rock, tone: 0.9 + 0.14 * noise(x * 5, y * 5, z * 5) })), [-0.4, ground(-0.2, -1.95), -1.92], { yaw: 0.1 });
  for (let i = 0; i < 17; i++) { const a = i * 2.4 + 0.5; const r = 1.0 + 1.55 * shadeOf(i, 4); const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]; if (inside(x, z) && flat(x - G[0], z - G[2]) > 1.05 && flat(x - pad[0], z - pad[1]) > 0.7 && (Math.abs(x - PLAIN.x) > PLAIN.wide + 0.5 || Math.abs(z - PLAIN.z) > PLAIN.deep + 0.5) && flat(x - A[0], z - A[2]) > 0.4 && flat(x - U[0], z - U[2]) > 0.2) scene.put(kit.boulder(0.06 + 0.1 * shadeOf(i, 9), i + 20), [x, ground(x, z) - 0.01, z]); }
  const moons = scene.part({ pivot: [0.2, 2.1, -0.3], axis: [0.1, 1, 0], turns: 1 });
  for (const [x, y, z, r, s] of [[1.75, 2.25, 0.3, 0.13, 3], [-1.35, 2.4, -0.9, 0.085, 8]]) scene.add(uneven(ellipsoid(x, y, z, r * 1.25, r, r * 0.95), r * 0.3, 1.4 / r, s), (X, Y, Z) => ({ mat: kit.mat("sand"), tone: noise(X * 14, Y * 14, Z * 14) > 0.25 ? 0.65 : 0.95 }), { part: moons, shadow: false });

  const fire = [kit.mat("ember", { group: undefined }), kit.mat("fire", { group: undefined }), kit.mat("smoke")];
  const blast = scene.burst({ at: [K[0], K[1] + 0.12, K[2]], count: 260, mat: fire, r: 0.06, speed: 0.95, gravity: -0.15, seconds: 1.5, spread: 2.4, up: 0.12, wide: 0.12, light: [1, 0.9, 0, 0] });
  const chips = scene.burst({ at: [drillAt[0], ground(drillAt[0], drillAt[2]) + 0.18, drillAt[2]], count: 80, mat: [rock, dust, haze], r: 0.03, speed: 1.0, gravity: 1.3, seconds: 1.1, spread: 1.1, wide: 0.04 });
  const gust = scene.burst({ at: [A[0], A[1] + 0.03, A[2]], count: 90, mat: haze, r: 0.045, speed: 0.7, gravity: -0.05, seconds: 1.2, spread: 3, up: 0.15, wide: 0.1, light: [1, 0.8, 0.1, 0] });
  // Somebody small and green lives in the crater.
  const L: Vec3 = [crater[0] + 0.02, ground(crater[0], crater[1]) - 0.42, crater[1]];
  const alien = scene.part({ pivot: L, axis: [0, 0, 1], shown: [0, 0.5, 0] });
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.14, 0, 0.09, 0.12, 0.08), ellipsoid(0, 0.32, 0, 0.13, 0.11, 0.11)), kit.mat("grass", { glow: 0.2 }))
    .add(together(...[-1, 1].flatMap((s) => [pole([s * 0.05, 0.4, 0], [s * 0.09, 0.54, 0], 0.014), sphere(s * 0.09, 0.55, 0, 0.03), capsule([s * 0.08, 0.2, 0], [s * 0.17, 0.3, 0.02], 0.022)])), kit.mat("grass", { glow: 0.2 }))
    .add(together(ellipsoid(-0.05, 0.33, 0.1, 0.034, 0.045, 0.02), ellipsoid(0.05, 0.33, 0.1, 0.034, 0.045, 0.02)), black), L, { yaw: 0.45, size: 1.1, part: alien });

  const to = (x: number, z: number): Vec3 => [x, V[1], z];
  scene.spot("Let the rover do a lap", { who: drives, at: [V[0], V[1] + 0.35, V[2]] }, 0.45, ...[to(1.25, 0.6), to(1.2, 1.85), to(-0.4, 1.9), to(-0.45, 0.6)].map((at, k) => act.send(drives, at, 1.9, k * 1.85)));
  // It drives up from behind, so that its arm is in front of the rock.
  scene.spot("Drill the rock", [drillAt[0], ground(drillAt[0], drillAt[2]) + 0.15, drillAt[2]], 0.28, act.send(drives, to(drillAt[0] - 0.12, 0.95), 1.7), act.send(drives, to(drillAt[0] - 0.12, 1.62), 3.6, 1.65), ...[0, 0.4, 0.8, 1.2].map((k) => act.burst(chips, 2.6 + k)), act.hop(rover, 0.3, 0.02, { after: 2.6 }), act.hop(rover, 0.3, 0.02, { after: 3.2 }));
  scene.spot("Look into the crater", [crater[0], ground(crater[0], crater[1]) + 0.12, crater[1]], 0.42, act.go(alien, 3.4, { move: [0, 0.5, 0] }), act.swing(alien, 1.8, { turn: 0.3, after: 0.9 }));
  scene.spot("Fly the helicopter", [A[0], A[1] + 0.3, A[2]], 0.34, act.go(flyer, 6, { move: [-0.35, 0.95, 0.12] }), ...blades.map((b) => act.go(b, 6, { move: [-0.35, 0.95, 0.12] })), act.burst(gust), act.burst(gust, 0.5), act.burst(gust, 5.0));
  scene.spot("Launch the rocket", [K[0], K[1] + 0.8, K[2]], 0.45, act.go(rocket, 7, { move: [0, 2.6, 0] }), act.burst(blast), act.burst(blast, 0.5), act.burst(blast, 5.6), act.burst(blast, 6.1));
  scene.spot("Jump with the astronaut", [M[0], M[1] + 0.32, M[2]], 0.3, act.hop(walker, 2.2, 0.75, { turn: 0.6 }));
  scene.spot("Send the dust devil round", [E[0], E[1] + 0.55, E[2]], 0.38, act.go(whirl, 8, { move: [1.35, 0, 1.55] }));
  scene.spot("Switch the garden lights", [G[0], G[1] + 0.45, G[2]], 0.5, act.lamps(0));
  return scene;
}

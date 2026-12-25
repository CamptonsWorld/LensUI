import { dogOf, running } from "../animals";
import { person, wheel } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, sphere, together, without, type Vec3 } from "../shapes";

export function fireStation(): Scene {
  const scene = new Scene("fire-station", "Fire station", { rock: "#737A92", grass: "#5FB061", wall: "#F4DDB4", roof: "#A9483E", wood: "#7C4F3A", water: "#48A8EC", light: "#FFCB57", pine: "#27464F", cloth: "#E8322E", bloom: "#FF9A4A", metal: "#BCC2D6", snow: "#FFF9F0" });
  scene.about = "A pole to slide down, an engine that rolls out, and a shop that catches fire again and again.";
  scene.words = "firefighters truck hose water dalmatian emergency street";
  scene.view = { yaw: 0.36, pitch: 0.42, distance: 18.9, target: [0, 0.95, 0] };
  scene.light = "dusk";
  scene.sky = skyLike("look-ember-coals", { stops: ["#160B1C", "#431629", "#8E2F2C", "#DB6A35", "#FFC36B"] });
  const kit = new Kit(scene, 112);
  const [red, white, gold, blue, steel, dark, black, stone, cream, brick, orange, lit] = [kit.mat("cloth"), kit.mat("white"), kit.mat("brass", { gain: 1 }), kit.mat("water"), kit.mat("metal", { gain: 1.2 }), kit.mat("dark"), kit.mat("black"), kit.mat("stone"), kit.mat("wall"), kit.mat("roof"), kit.mat("bloom", { grain: 0.06 }), kit.mat("lit")];

  // ── a street with a pavement, and grass behind the shop ──
  const ROAD = 0.66;
  const ground = kit.slab({
    w: 2.3,
    d: 1.7,
    deep: 0.5,
    hill: (_x, z) => (z > ROAD ? -0.05 : 0),
    paint: (x, z) => {
      if (z > ROAD) return Math.abs(z - 1.2) < 0.025 && fract(x / 0.42) < 0.55 ? white : { mat: kit.mat("iron", { gain: 0.62 }), tone: 0.9 + 0.12 * noise(x * 12, 1, z * 12) };
      if (z > ROAD - 0.08) return { mat: stone, tone: 1.35 };
      if (x > 0.72 && z < 0.02) return { mat: kit.mat("grass"), tone: 0.95 + 0.25 * noise(x * 5, 2, z * 5) };
      return { mat: stone, tone: 1.0 + (fract(x / 0.3) < 0.06 || fract(z / 0.3) < 0.06 ? -0.25 : 0.06 * noise(x * 9, 1, z * 9)) };
    },
  });

  // ── the station: two bays below, the crew's rooms above ──
  const [X, Z, W, D, H] = [-1.12, -0.86, 1.0, 0.62, 1.42];
  const FRONT = Z + D;
  const bays = [-0.5, 0.42].map((x) => X + x);
  const skin = kit.masonry("brick", brick);
  scene.add(without(box(X, H / 2, Z, W, H / 2, D, 0.01), ...bays.map((x) => box(x, 0.32, FRONT, 0.35, 0.36, 0.34))), (x, y, z, nx, ny) => {
    if (ny > 0.6 && y > 1) return { mat: stone, tone: 0.8 };
    if (z < FRONT - 0.04 && Math.abs(nx) < 0.99 && y < 0.7 && Math.abs(x - X) < W - 0.05) return { mat: cream, tone: 0.75 };
    if (Math.abs(y - 0.76) < 0.045 || y > H - 0.07) return cream;
    return skin(Math.abs(nx) > 0.6 ? z : x, y, x, y, z);
  });
  for (const x of bays) scene.add(together(box(x - 0.37, 0.35, FRONT + 0.01, 0.03, 0.36, 0.03), box(x + 0.37, 0.35, FRONT + 0.01, 0.03, 0.36, 0.03), box(x, 0.7, FRONT + 0.01, 0.4, 0.03, 0.03)), cream);
  // One door is shut. Behind the other hang the coats and helmets.
  scene.add(box(bays[0], 0.34, FRONT - 0.06, 0.35, 0.34, 0.02), (x, y) => (y > 0.42 && y < 0.58 && fract((x - bays[0] + 0.35) / 0.175) > 0.18 ? lit : fract(y / 0.17) < 0.1 ? { mat: red, tone: 0.65 } : red), { shadow: false });
  for (let i = 0; i < 4; i++) {
    const x = bays[1] - 0.25 + i * 0.165;
    scene.add(capsule([x, 0.2, FRONT - 0.28], [x, 0.36, FRONT - 0.28], 0.05), i % 2 ? orange : { mat: gold, tone: 1.1 });
    scene.add(sphere(x, 0.48, FRONT - 0.28, 0.05), i % 2 ? gold : red);
  }
  scene.lamp([bays[1], 0.55, FRONT - 0.1], { reach: 0.9, power: 1.0, group: 0 });
  for (let i = 0; i < 4; i++) {
    const x = X - 0.72 + i * 0.48;
    scene.add(box(x, 1.07, FRONT, 0.13, 0.16, 0.02), (px, y) => (Math.abs(px - x) < 0.014 || Math.abs(y - 1.07) < 0.014 || Math.abs(px - x) > 0.115 || Math.abs(y - 1.07) > 0.145 ? cream : lit), { shadow: false });
  }
  // The badge over the doors: a flame on a shield.
  scene.add(ellipsoid(X - 0.04, 0.76, FRONT + 0.03, 0.17, 0.17, 0.035), (x, y) => { const [u, v] = [x - X + 0.04, y - 0.74]; return flat(u, v - 0.02) > 0.135 ? gold : flat(u * 1.5, v + 0.02) < 0.07 || (Math.abs(u) < 0.035 - v * 0.3 && v > 0 && v < 0.1) ? { mat: gold, tone: 1.5 } : { mat: red, tone: 0.95 }; });

  // ── the tower: open at the front, so the pole shows. A bell hangs on top ──
  const T: Vec3 = [0.2, 0, -0.84];
  const TOP = 1.86;
  scene.add(without(box(T[0], TOP / 2, T[2], 0.33, TOP / 2, 0.36, 0.01), box(T[0], 0.75, T[2] + 0.2, 0.23, 0.72, 0.42)), (x, y, z, nx, ny) => {
    if (ny > 0.6 && y > 1) return { mat: stone, tone: 0.85 };
    if (Math.abs(x - T[0]) < 0.24 && z < T[2] + 0.33 && y < 1.5) return { mat: cream, tone: 0.95 };
    return y > TOP - 0.07 ? cream : skin(Math.abs(nx) > 0.6 ? z : x, y, x, y, z);
  });
  scene.add(together(pole([T[0] + 0.06, 0, T[2] + 0.12], [T[0] + 0.06, 1.47, T[2] + 0.12], 0.02)), gold);
  scene.add(box(T[0] - 0.13, 0.8, T[2] + 0.12, 0.1, 0.02, 0.2), { mat: dark, tone: 1.3 });
  for (const y of [0.5, 1.3]) scene.lamp([T[0] - 0.05, y, T[2] + 0.38], { reach: 0.9, power: 1.25, group: 0 });
  const slider = scene.part({ pivot: [T[0] + 0.06, 0.82, T[2] + 0.16], axis: [0, 1, 0] });
  const crew = (wave = false) => person(kit, { coat: orange, legs: "dark", hat: "cap", hatMat: "cloth", wave }).add(together(cylinder(0, 0.225, 0, 0.072, 0.012), cylinder(0, 0.17, 0, 0.082, 0.012)), { mat: gold, tone: 1.2 });
  scene.put(crew(true), [T[0] - 0.02, 0.82, T[2] + 0.2], { yaw: 0.5, size: 0.95, part: slider });
  scene.watches(slider, [T[0] + 0.06, 0, T[2] + 0.16], 0.5, 1.1);
  for (const x of [-0.26, 0.26]) for (const z of [-0.26, 0.26]) scene.add(pole([T[0] + x, TOP, T[2] + z], [T[0] + x, TOP + 0.58, T[2] + z], 0.028), cream);
  scene.add(box(T[0], TOP + 0.6, T[2], 0.32, 0.03, 0.32, 0.01), red);
  const bell = scene.part({ pivot: [T[0], TOP + 0.52, T[2] + 0.06], axis: [0, 0, 1], near: { reach: 0.4, turn: 0.16 } });
  scene.add(together(melted(0.03, sphere(T[0], TOP + 0.32, T[2] + 0.06, 0.1), cylinder(T[0], TOP + 0.21, T[2] + 0.06, 0.15, 0.03, 0.01)), sphere(T[0], TOP + 0.14, T[2] + 0.06, 0.04), pole([T[0], TOP + 0.4, T[2] + 0.06], [T[0], TOP + 0.56, T[2] + 0.06], 0.02)), kit.mat("bell", { surface: "light", gain: 0.8, glow: 0.4 }), { part: bell });

  // ── the shop that burns ──
  const B: Vec3 = [1.4, 0, -0.78];
  scene.put(kit.house({ w: 0.54, d: 0.46, h: 1.16, roof: 0.42, walls: "planks", wallMat: kit.mat("shop", { surface: "water", gain: 0.95, grain: 0.1 }), roofMat: kit.mat("shop roof", { surface: "pine", gain: 1.15 }), beamMat: white, door: -0.24, lit: black, windows: [["front", -0.02, 0.88, 0.2, 0.17], ["front", 0.24, 0.32, 0.15, 0.16], ["right", 0, 0.86, 0.14, 0.15]] }), B);
  const F: Vec3 = [B[0] - 0.02, 0.8, B[2] + 0.48];
  scene.put(kit.flames(0.42, 0.17, { count: 95, sparks: 16 }), F);
  scene.put(kit.flames(0.46, 0.16, { count: 90, sparks: 22 }), [B[0] + 0.22, 1.44, B[2] + 0.02]);
  scene.lamp([F[0], F[1] + 0.2, F[2] + 0.18], { reach: 1.4, power: 1.0, group: 1, halo: 0.7 });
  scene.lamp([B[0] + 0.2, 1.8, B[2] + 0.1], { reach: 1.2, power: 1.2, group: 1 });
  scene.put(kit.smoke(80), [B[0] + 0.22, 1.86, B[2]]);
  scene.add(box(B[0] + 0.24, 0.58, B[2] + 0.56, 0.24, 0.03, 0.14, 0.01), (x) => (fract(x / 0.1) < 0.5 ? red : white));

  // ── someone with the hose, a hydrant, and the net for the cat ──
  const N: Vec3 = [0.76, 0, 0.16];
  scene.put(crew(), N, { yaw: 2.4, size: 1.15 });
  const nozzle: Vec3 = [N[0] + 0.13, 0.36, N[2] - 0.16];
  const hydrant: Vec3 = [0.4, 0, 0.42];
  const hose: Vec3[] = [[hydrant[0] + 0.08, 0.14, hydrant[2]], [0.56, 0.03, 0.5], [0.78, 0.025, 0.42], [0.62, 0.025, 0.28], [0.74, 0.06, 0.2], [0.8, 0.28, 0.08], nozzle];
  scene.add(together(...hose.slice(1).map((p, i) => capsule(hose[i], p, 0.024))), { mat: cream, tone: 0.95 });
  scene.add(capsule([N[0] + 0.07, 0.31, N[2] - 0.06], nozzle, 0.03), gold);
  scene.add(melted(0.02, cylinder(hydrant[0], 0.1, hydrant[2], 0.06, 0.1, 0.01), sphere(hydrant[0], 0.22, hydrant[2], 0.062), capsule([hydrant[0] - 0.1, 0.15, hydrant[2]], [hydrant[0] + 0.1, 0.15, hydrant[2]], 0.032)), (_x, y) => (y > 0.25 ? gold : red));
  const tree: Vec3 = [2.02, 0, 0.18];
  scene.put(kit.tree(1.02, 0.36), tree);
  const net: Vec3 = [1.4, 0.24, 0.42];
  for (const s of [-1, 1]) scene.put(crew(), [net[0] + s * 0.31, 0, net[2]], { yaw: -s * 1.4, size: 1.0 });
  scene.add(cylinder(net[0], net[1], net[2], 0.23, 0.016, 0.01), (x, _y, z) => { const r = flat(x - net[0], z - net[2]); return r > 0.19 ? white : r < 0.07 ? white : red; });
  const cat = scene.part({ pivot: [1.84, 1.0, 0.38], axis: [0, 0, 1] });
  scene.put(kit.cat(kit.mat("tabby", { surface: "bloom", gain: 1.05, glow: 0.3 })), [1.84, 0.98, 0.38], { yaw: -0.5, size: 0.72, part: cat, looks: 0.7 });
  scene.add(capsule([1.98, 0.86, 0.24], [1.72, 0.96, 0.44], 0.03), kit.mat("wood"));

  // ── the engine, with its ladder on top ──
  const E: Vec3 = [-0.86, -0.05, 1.16];
  const engine = scene.part({ pivot: E });
  const at = (x: number, y: number, z: number): Vec3 => [E[0] + x, E[1] + y, E[2] + z];
  scene.add(together(box(...at(-0.22, 0.31, 0), 0.47, 0.2, 0.21, 0.015), box(...at(0.02, 0.16, 0), 0.68, 0.05, 0.2, 0.01)), (x, y, _z, _nx, ny, nz) => {
    const [u, v] = [x - E[0], y - E[1]];
    if (v < 0.17) return { mat: steel, tone: 0.8 };
    if (ny > 0.6) return { mat: steel, tone: 0.75 };
    if (Math.abs(v - 0.235) < 0.028) return white;
    // Steel shutters along the side.
    if (Math.abs(nz) > 0.6 && v > 0.29 && v < 0.46 && fract((u + 0.66) / 0.3) > 0.12 && u < 0.22) return { mat: steel, tone: fract(v / 0.034) < 0.3 ? 0.7 : 1.05 };
    return red;
  }, { part: engine });
  scene.add(melted(0.02, box(...at(0.47, 0.35, 0), 0.2, 0.24, 0.21, 0.03), box(...at(0.67, 0.22, 0), 0.03, 0.09, 0.2, 0.02)), (x, y, z, nx, ny, nz) => {
    const [u, v, w] = [x - E[0], y - E[1], z - E[2]];
    if (nx > 0.6 && v > 0.36 && v < 0.53 && Math.abs(w) < 0.18) return { mat: blue, tone: 1.35 };
    if (Math.abs(nz) > 0.6 && v > 0.36 && v < 0.53 && Math.abs(u - 0.47) < 0.15 && Math.abs(u - 0.47) > 0.02) return { mat: blue, tone: 1.35 };
    if (nx > 0.6 && v < 0.29) return Math.abs(Math.abs(w) - 0.14) < 0.035 ? { mat: gold, tone: 1.6 } : { mat: steel, tone: fract(v / 0.04) < 0.4 ? 0.6 : 1.1 };
    return ny > 0.6 ? white : Math.abs(v - 0.235) < 0.028 ? white : red;
  }, { part: engine });
  for (const u of [-0.48, -0.24, 0.44]) for (const w of [-0.19, 0.19]) scene.put(wheel(kit, 0.115, 0.045, "black", "metal"), at(u, 0, w), { yaw: Math.PI / 2, part: engine });
  const beacon = kit.mat("beacon", { surface: "water", gain: 1.35, glow: 0.9 });
  scene.add(box(...at(0.45, 0.62, 0), 0.05, 0.035, 0.17, 0.02), beacon, { part: engine, shadow: false });
  scene.lamp(at(0.45, 0.72, 0), { reach: 0.7, power: 0.7, part: engine, halo: 0.35 });
  scene.put(new Thing().add(ring(0, 0, 0, 0.085, 0.03), { mat: cream, tone: 0.9 }), at(-0.62, 0.55, 0), { part: engine });
  const hinge = at(-0.58, 0.61, 0);
  const rung = (long: number, wide: number, y: number) => together(...[-1, 1].map((s) => box(hinge[0] + long / 2, hinge[1] + y, hinge[2] + s * wide, long / 2, 0.018, 0.016)), ...Array.from({ length: Math.round(long / 0.1) }, (_, i) => box(hinge[0] + 0.05 + i * 0.1, hinge[1] + y, hinge[2], 0.012, 0.012, wide)));
  const [ladder, upper] = [0, 1].map(() => scene.part({ pivot: hinge, axis: [0, 0, 1] }));
  // Its light is worked out lying down, so it brings some along for when it stands.
  scene.add(rung(0.98, 0.12, 0.015), kit.mat("ladder", { surface: "metal", gain: 1.1, glow: 0.5 }), { part: ladder });
  scene.add(rung(0.94, 0.085, 0.058), kit.mat("upper ladder", { surface: "light", gain: 0.7, glow: 0.45 }), { part: upper });
  scene.add(cylinder(hinge[0], hinge[1] - 0.05, hinge[2], 0.12, 0.05, 0.01), dark, { part: engine });

  // ── a dog with spots, and lamps along the road ──
  const P: Vec3 = [0.55, -0.05, 1.5];
  const { who: runs, head: dog } = running(scene, kit, dogOf(kit, { coat: kit.mat("coat", { surface: "snow", gain: 1, glow: 0.42 }), marks: "black", pattern: "spots", collar: "cloth" }), P, { yaw: -0.7, size: 0.78, from: [-1.95, -0.05, 1.5], to: [1.95, -0.05, 1.56], speed: 2.3, strolls: 9, shadow: "iron" });
  for (const x of [-2.1, 1.0]) scene.put(kit.lampPost(0.92, { reach: 1.3, post: "iron" }), [x, ground(x, 0.52), 0.52]);

  const jet = kit.mat("jet", { surface: "water", gain: 1.5, glow: 0.35, soft: true });
  const water = scene.burst({ at: nozzle, count: 260, mat: jet, r: 0.034, speed: 2.05, gravity: 1.5, seconds: 0.95, spread: 0.13, wide: 0.02, way: [F[0] - nozzle[0], 0.62, F[2] - nozzle[2] - 0.12], light: [1, 0.8, 0, 0.4] });
  const gush = scene.burst({ at: [hydrant[0], 0.28, hydrant[2]], count: 190, mat: jet, r: 0.036, speed: 2.3, gravity: 3.2, seconds: 1.5, spread: 0.28, light: [1, 0.8, 0.3, 0] });
  const hiss = scene.burst({ at: [F[0], F[1] + 0.12, F[2] + 0.1], count: 90, mat: kit.mat("smoke"), r: 0.06, speed: 0.7, gravity: -0.5, seconds: 2.4, spread: 0.7, wide: 0.16 });
  const drive = (part: number) => act.go(part, 5.4, { move: [1.34, 0, 0] });
  scene.spot("Sound the alarm", at(0.45, 0.42, 0.1), 0.34, drive(engine), drive(ladder), drive(upper), act.swing(bell, 2.4, { turn: 0.7 }), act.hop(dog, 0.4, 0.1, { after: 0.3 }), act.hop(dog, 0.4, 0.1, { after: 0.8 }));
  scene.spot("Raise the ladder", at(-0.3, 0.6, 0), 0.38, act.go(ladder, 5.2, { turn: 1.02 }), act.go(upper, 5.2, { turn: 1.02 }), act.go(upper, 2.6, { move: [0.31, 0.5, 0], after: 1.3 }));
  scene.spot("Slide down the pole", [T[0], 0.95, T[2] + 0.36], 0.36, act.go(slider, 3.6, { move: [0, -0.8, 0], turn: 2.4 }), act.hop(slider, 0.35, 0.08, { after: 1.38 }));
  scene.spot("Spray the burning shop", [N[0], 0.34, N[2]], 0.28, act.burst(water), act.burst(water, 0.5), act.burst(water, 1.0), act.lamps(1, 1.1), act.burst(hiss, 1.2), act.lamps(1, 7));
  scene.spot("Catch the falling cat", [1.7, 0.98, 0.42], 0.34, act.go(cat, 4.6, { move: [net[0] - 1.84, net[1] - 0.94, net[2] - 0.38] }), act.bow(cat, 4.6 * 0.38, [0, 0.4, 0]), act.spin(cat, 4.6 * 0.38, 1), act.hop(cat, 0.5, 0.26, { after: 1.72 }), act.hop(cat, 0.35, 0.1, { after: 2.25 }));
  scene.spot("Open the hydrant", [hydrant[0], 0.18, hydrant[2]], 0.2, act.burst(gush), act.burst(gush, 0.8), act.burst(gush, 1.6));
  scene.spot("Ring the fire bell", [T[0], TOP + 0.3, T[2]], 0.34, act.swing(bell, 3.6, { turn: 0.9 }));
  scene.spot("Pet the spotted dog", { who: runs, at: [P[0], 0.2, P[2]] }, 0.3, act.hop({ who: runs }, 0.4, 0.12), act.hop({ who: runs }, 0.4, 0.12, { after: 0.45 }), act.swing(dog, 1.6, { turn: 0.4 }));
  scene.spot("Switch the station lights", [X - 0.2, 1.08, FRONT], 0.42, act.lamps(0));
  return scene;
}

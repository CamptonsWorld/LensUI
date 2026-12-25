import { critterOf, whole } from "../critters";
import { person, wheel } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, uneven, type Vec3 } from "../shapes";

export function buildingSite(): Scene {
  const scene = new Scene("building-site", "Building site", { rock: "#A9A39B", grass: "#7A9A4E", wall: "#C98456", roof: "#F28A24", wood: "#A8744A", water: "#3F8FC8", light: "#FFC62E", pine: "#33404E", cloth: "#D9452F", bloom: "#F4A98A", metal: "#8D9AA8", snow: "#F6F1E6" });
  scene.about = "A crane with its crew at lunch on the beam, a digger, a wrecking ball and a mixer.";
  scene.words = "construction excavator workers city house machines";
  scene.view = { yaw: 0.46, pitch: 0.4, distance: 18, target: [0, 0.86, 0] };
  scene.light = "dusk";
  scene.sky = skyLike("look-teal-desk");
  const kit = new Kit(scene, 606);
  const [concrete, brick, yellow, orange, steel, dark, white, red, wood, black, blue] = [kit.mat("stone", { gain: 1.12 }), kit.mat("wall"), kit.mat("brass", { gain: 1.08 }), kit.mat("roof"), kit.mat("metal", { gain: 1.12 }), kit.mat("pine"), kit.mat("white"), kit.mat("cloth"), kit.mat("wood"), kit.mat("black"), kit.mat("water")];
  const earth = kit.mat("earth", { surface: "wood", gain: 0.92, grain: 0.14 });

  // ── the ground: trodden earth, a pit on the left, wheel tracks ──
  const [W, D] = [2.35, 1.95];
  const PIT: Vec3 = [-1.5, 0, 1.02];
  const pit = (x: number, z: number) => clamp(1 - flat((x - PIT[0]) / 0.62, (z - PIT[2]) / 0.5), 0, 1);
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - W, Math.abs(z) - D, y + 0.42 * Math.min(1, pit(x, z) * 1.9) - 0.02 * noise(x * 4, 1, z * 4), -0.52 - y) * 0.72, [0, -0.25, 0], 3.1), (x, y, z, _nx, ny) => {
    if (ny < 0.45 && pit(x, z) < 0.02) return { mat: y > -0.13 ? earth : y > -0.3 ? kit.mat("sand") : concrete, tone: 0.85 + 0.35 * noise(x * 6, y * 9, z * 6) };
    if (pit(x, z) > 0.02) return { mat: pit(x, z) > 0.3 ? kit.mat("sand") : earth, tone: 0.8 + 0.3 * noise(x * 9, y * 9, z * 9) };
    const track = Math.abs(Math.abs(z - 0.92 - 0.1 * Math.sin(x * 1.4)) - 0.16) < 0.055 && x > -0.75;
    return { mat: earth, tone: track ? 0.62 + 0.25 * (fract(x / 0.09) < 0.5 ? 1 : 0) : 1 + 0.25 * noise(x * 5, 0, z * 5) };
  });

  // ── what is being built: three floors on pillars, brick walls that aren't finished ──
  const B: Vec3 = [1.05, 0, -1.0];
  const [bw, bd, storey] = [0.98, 0.72, 0.62];
  for (let i = 0; i < 3; i++) {
    scene.add(box(B[0], 0.03 + i * storey, B[2], bw, 0.045, bd, 0.01), { mat: concrete, tone: 1.05 });
    for (const x of [-1, 0, 1]) for (const z of [-1, 1]) if (i < 2) scene.add(box(B[0] + x * (bw - 0.07), i * storey + storey / 2 + 0.03, B[2] + z * (bd - 0.07), 0.055, storey / 2, 0.055), { mat: concrete, tone: 0.95 });
  }
  for (const x of [-1, 0, 1]) for (const z of [-1, 1]) for (const [dx, dz] of [[-0.03, -0.03], [0.03, 0.03], [0.03, -0.03]]) scene.add(pole([B[0] + x * (bw - 0.07) + dx, 2 * storey, B[2] + z * (bd - 0.07) + dz], [B[0] + x * (bw - 0.07) + dx, 2 * storey + 0.34 + 0.05 * shadeOf(x + 1, z + 1), B[2] + z * (bd - 0.07) + dz], 0.014), { mat: wood, tone: 0.8 });
  const bricks = (u: number, y: number): Paint => ({ mat: brick, tone: fract(y / 0.062) < 0.2 || fract(u / 0.13 + (Math.floor(y / 0.062) % 2) * 0.5) < 0.12 ? 1.45 : 0.9 + 0.22 * shadeOf(Math.floor(u / 0.13 + (Math.floor(y / 0.062) % 2) * 0.5), Math.floor(y / 0.062)) });
  const front = B[2] + bd - 0.06;
  // The wall steps down where the bricklayer stopped.
  const reach = (x: number) => 0.62 - 0.062 * Math.floor(clamp((x - B[0] + 0.06) / 0.13, 0, 9));
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - B[0]) - bw + 0.06, Math.abs(z - front) - 0.04, y - Math.min(storey, reach(x)), 0.04 - y, Math.abs(x - B[0] + 0.52) < 0.16 && y > 0.18 && y < 0.5 ? 1 : -1) * 0.8, [B[0], 0.3, front], 1.1), (x, y) => bricks(x, y));
  scene.add(shape((x, y, z) => Math.max(Math.abs(z - B[2]) - bd + 0.06, Math.abs(x - B[0] - bw + 0.06) - 0.04, y - storey, 0.04 - y, Math.abs(z - B[2]) < 0.24 && y > 0.18 && y < 0.5 ? 1 : -1) * 0.8, [B[0] + bw - 0.06, 0.3, B[2]], 0.85), (_x, y, z) => bricks(z + 5, y));
  // Scaffolding on the right, and the one who lays the bricks.
  for (const x of [0.15, 0.62, 1.1]) scene.add(pole([B[0] - bw + x, 0, front + 0.34], [B[0] - bw + x, 1.28, front + 0.34], 0.018), { mat: steel, tone: 1.1 });
  scene.add(together(box(B[0] - bw + 0.62, 0.66, front + 0.22, 0.56, 0.016, 0.13), pole([B[0] - bw + 0.12, 0.96, front + 0.34], [B[0] - bw + 1.14, 0.96, front + 0.34], 0.015)), (_x, y) => (y < 0.8 ? { mat: wood, tone: 1.2 } : { mat: steel, tone: 1.1 }));
  const mason = scene.part({ pivot: [B[0] - bw + 0.72, 0.68, front + 0.2] });
  scene.put(person(kit, { coat: "roof", legs: "water", hat: "cap", hatMat: "brass" }), [B[0] - bw + 0.72, 0.68, front + 0.2], { yaw: 2.6, size: 1.1, part: mason, looks: 0.8 });

  // ── the tower crane: the jib and what hangs on it turn together ──
  const C: Vec3 = [-0.92, 0, -1.05];
  const H = 2.46;
  scene.add(box(C[0], 0.07, C[2], 0.3, 0.08, 0.3, 0.02), concrete);
  scene.add(together(...[-1, 1].flatMap((x) => [-1, 1].map((z) => box(C[0] + x * 0.1, H / 2, C[2] + z * 0.1, 0.024, H / 2, 0.024)))), yellow);
  for (let i = 0; i < 11; i++) { const [y, s] = [0.2 + i * 0.205, i % 2 ? 1 : -1]; scene.add(together(pole([C[0] - 0.1 * s, y, C[2] + 0.1], [C[0] + 0.1 * s, y + 0.2, C[2] + 0.1], 0.015), pole([C[0] + 0.1, y, C[2] - 0.1 * s], [C[0] + 0.1, y + 0.2, C[2] + 0.1 * s], 0.015)), { mat: yellow, tone: 0.9 }); }
  const [jib, load] = [0, 1].map(() => scene.part({ pivot: [C[0], H, C[2]], axis: [0, 1, 0], swing: 0.02, beats: 1 }));
  // The jib points forward and to the right.
  const AIM = 0.75;
  const along = (far: number, up = 0, aside = 0): Vec3 => [C[0] + Math.cos(AIM) * far - Math.sin(AIM) * -aside, H + up, C[2] + Math.sin(AIM) * far + Math.cos(AIM) * -aside];
  // It swings round a little to where somebody points, and the lunch crew with it.
  for (const part of [jib, load]) scene.watches(part, C, Math.PI / 2 - AIM, 0.4);
  scene.add(together(capsule(along(-0.72, 0.05), along(2.35, 0.05), 0.024), capsule(along(-0.72, 0.05, 0.13), along(2.35, 0.05, 0.13), 0.024), capsule(along(0, 0.26, 0.065), along(2.2, 0.2, 0.065), 0.022), pole([C[0], H - 0.05, C[2]], along(0, 0.52, 0.065), 0.03)), yellow, { part: jib });
  for (let i = 0; i < 15; i++) scene.add(pole(along(0.1 + i * 0.15, 0.05, i % 2 ? 0 : 0.13), along(0.175 + i * 0.15, 0.23, 0.065), 0.014), { mat: yellow, tone: 0.9 }, { part: jib });
  scene.add(together(pole(along(0, 0.52, 0.065), along(-0.7, 0.07, 0.065), 0.014), pole(along(0, 0.52, 0.065), along(1.6, 0.23, 0.065), 0.014)), dark, { part: jib });
  scene.put(new Thing().add(box(0, 0, 0, 0.16, 0.15, 0.1, 0.01), { mat: concrete, tone: 0.9 }), along(-0.6, -0.12, 0.065), { yaw: -AIM, part: jib });
  scene.put(new Thing().add(box(0, 0, 0, 0.12, 0.13, 0.11, 0.02), (_x, y, z) => (z > 0.05 && y > -0.05 ? blue : red)), along(0.14, -0.16, -0.12), { yaw: Math.PI / 2 - AIM, part: jib });
  // Two ropes that slide past each other, the beam and three who have their lunch on it.
  const hook = along(1.72, 0, 0.065);
  const HANG = 0.96;
  scene.add(pole([hook[0], H, hook[2]], [hook[0], H - HANG + 0.36, hook[2]], 0.014), dark, { part: jib });
  scene.add(together(pole([hook[0] + 0.012, H - 0.02, hook[2]], [hook[0] + 0.012, H - HANG + 0.34, hook[2]], 0.014), ...[-0.34, 0.34].map((s) => pole([hook[0] + 0.02, H - HANG + 0.36, hook[2]], [hook[0] + s, H - HANG + 0.03, hook[2]], 0.014))), dark, { part: load });
  scene.put(new Thing().add(together(box(0, 0.045, 0, 0.66, 0.014, 0.06), box(0, -0.045, 0, 0.66, 0.014, 0.06), box(0, 0, 0, 0.66, 0.045, 0.016)), { mat: red, tone: 1.05 }), [hook[0], H - HANG, hook[2]], { part: load });
  for (const [x, coat, hat] of [[-0.46, "water", "brass"], [0.0, "roof", "white"], [0.44, "wall", "brass"]] as const) scene.put(person(kit, { coat, legs: "dark", hat: "cap", hatMat: hat, sits: true, wave: x > 0.3 }), [hook[0] + x, H - HANG + 0.015, hook[2] + 0.01], { yaw: 0.15, size: 0.98, part: load });

  // ── the digger at the edge of the pit ──
  const E: Vec3 = [-0.72, 0, 1.08];
  for (const z of [-0.17, 0.17]) scene.add(shape((x, y, pz) => Math.max(flat(Math.max(0, Math.abs(x - E[0]) - 0.2), y - 0.09) - 0.085, Math.abs(pz - E[2] - z) - 0.055), [E[0], 0.09, E[2] + z], 0.34), (x, y) => ({ mat: black, tone: fract((x + y) / 0.055) < 0.5 ? 1.7 : 1 }));
  const cab = scene.part({ pivot: [E[0], 0.2, E[2]], axis: [0, 1, 0] });
  scene.add(melted(0.02, box(E[0] + 0.08, 0.27, E[2], 0.24, 0.09, 0.19, 0.03)), (x, y) => (x > E[0] + 0.24 && y < 0.3 ? { mat: dark, tone: 1 } : yellow), { part: cab });
  scene.add(box(E[0] - 0.02, 0.47, E[2] + 0.06, 0.12, 0.14, 0.11, 0.02), (_x, y, _z, _nx, ny) => (ny > 0.5 || y < 0.37 ? yellow : y > 0.56 ? yellow : { mat: blue, tone: 0.8 }), { part: cab });
  const elbow: Vec3 = [E[0] - 0.42, 0.82, E[2] - 0.08];
  const tip: Vec3 = [E[0] - 0.78, 0.46, E[2] - 0.08];
  const shoulder: Vec3 = [E[0] - 0.12, 0.3, E[2] - 0.08];
  const arm = scene.part({ pivot: shoulder, axis: [0, 0, 1] });
  scene.add(together(capsule(shoulder, elbow, 0.05), capsule(elbow, tip, 0.04)), { mat: yellow, tone: 1.05 }, { part: arm });
  scene.add(capsule([shoulder[0] - 0.02, shoulder[1] + 0.06, shoulder[2] + 0.05], [elbow[0] + 0.1, elbow[1] - 0.1, elbow[2] + 0.05], 0.018), { mat: steel, tone: 1.3 }, { part: arm });
  scene.add(shape((x, y, z) => { const [u, v] = [x - tip[0], y - tip[1] + 0.1]; return Math.max(Math.abs(flat(u, v) - 0.12) - 0.02, Math.abs(z - tip[2]) - 0.1, -u * 0.8 - v * 0.2 - 0.05); }, [tip[0], tip[1] - 0.1, tip[2]], 0.2), { mat: dark, tone: 1.2 }, { part: arm });
  scene.add(uneven(cone(-2.02, 0.12, 0.36, 0.34, 0.03, 0.18), 0.05, 7, 2), { mat: earth, tone: 1.1 });

  // ── the wrecking ball and a last piece of old wall ──
  const T: Vec3 = [1.92, 0, 0.98];
  scene.put(new Thing().add(box(0, 0.2, 0, 0.18, 0.1, 0.3, 0.02), { mat: orange, tone: 1 }).add(box(0, 0.38, 0.16, 0.16, 0.1, 0.12, 0.02), (_x, y, z) => (z > 0.24 && y > 0.32 ? blue : orange)).with(wheel(kit, 0.09, 0.05, "black", "white"), [0.17, 0.09, 0.18]).with(wheel(kit, 0.09, 0.05, "black", "white"), [-0.17, 0.09, 0.18]).with(wheel(kit, 0.09, 0.05, "black", "white"), [0.17, 0.09, -0.18]).with(wheel(kit, 0.09, 0.05, "black", "white"), [-0.17, 0.09, -0.18]), T, { yaw: -1.3 });
  const boom: Vec3 = [T[0] - 0.34, 1.32, T[2] - 0.22];
  scene.add(capsule([T[0] + 0.05, 0.3, T[2]], boom, 0.034), { mat: orange, tone: 1.05 });
  const swinger = scene.part({ pivot: boom, axis: [0.25, 0, 1], swing: 0.06, beats: 2, near: { reach: 0.42, at: [boom[0], 0.5, boom[2]], turn: -0.22 } });
  scene.add(pole(boom, [boom[0], 0.62, boom[2]], 0.015), dark, { part: swinger });
  scene.add(sphere(boom[0], 0.48, boom[2], 0.165), (x, y) => ({ mat: dark, tone: x < boom[0] - 0.04 && y > 0.54 ? 2.4 : 1.1 }), { part: swinger });
  const V: Vec3 = [0.72, 0, 0.62];
  const ruin = box(V[0], 0.36, V[2], 0.055, 0.36, 0.36, 0.005);
  scene.add(shape((x, y, z) => Math.max(ruin.dist(x, y, z), y - 0.36 - 0.05 * Math.asin(Math.sin(z * 17))), [V[0], 0.2, V[2]], 0.46), (_x, y, z) => bricks(z + 3, y));
  const crumble = scene.part({ pivot: [V[0], 0.36, V[2]], axis: [0, 0, 1] });
  scene.add(shape((x, y, z) => Math.max(ruin.dist(x, y, z), 0.362 + 0.05 * Math.asin(Math.sin(z * 17)) - y), [V[0], 0.55, V[2]], 0.46), (_x, y, z) => bricks(z + 3, y), { part: crumble });
  for (let i = 0; i < 9; i++) scene.add(tipped(box(V[0] - 0.24 + 0.3 * shadeOf(i, 1), 0.03, V[2] - 0.35 + 0.8 * shadeOf(i, 2), 0.06, 0.028, 0.03), [V[0] - 0.24 + 0.3 * shadeOf(i, 1), 0.03, V[2] - 0.35 + 0.8 * shadeOf(i, 2)], [0, 1, 0], i), { mat: brick, tone: 0.9 + 0.2 * shadeOf(i, 3) });

  // ── a small mixer, a road drill, cones, pipes, a hut and a string of lamps ──
  const M: Vec3 = [0.16, 0, 1.5];
  scene.add(together(pole([M[0] - 0.2, 0, M[2] + 0.12], [M[0], 0.34, M[2]], 0.024), pole([M[0] + 0.2, 0, M[2] + 0.12], [M[0], 0.34, M[2]], 0.024), pole([M[0], 0, M[2] - 0.2], [M[0], 0.34, M[2]], 0.024)), { mat: dark, tone: 1.2 });
  const tilt: Vec3 = [-0.5, 0.86, 0.1];
  const drum = scene.part({ pivot: [M[0], 0.42, M[2]], axis: tilt, near: { reach: 0.36, at: [M[0], 0.46, M[2]], turn: 0.9 } });
  scene.add(tipped(together(ellipsoid(M[0], 0.42, M[2], 0.2, 0.17, 0.2), cone(M[0], 0.6, M[2], 0.17, 0.11, 0.09)), [M[0], 0.42, M[2]], [0.1, 0, 0.5], 0.53), (x, y, z) => (fract((Math.atan2(z - M[2], x - M[0]) / 6.2832) * 3) < 0.25 ? white : y > 0.68 ? { mat: concrete, tone: 0.8 } : orange), { part: drum });
  const J: Vec3 = [-0.12, 0, 0.32];
  const drill = scene.part({ pivot: J });
  scene.add(uneven(cylinder(J[0], 0.02, J[2], 0.36, 0.03), 0.04, 6, 4), (x, _y, z) => ({ mat: concrete, tone: Math.abs(noise(x * 7, 1, z * 7) - 0.5) < 0.05 ? 0.4 : 1.1 }));
  scene.put(person(kit, { coat: "brass", legs: "water", hat: "cap", hatMat: "roof" }).add(together(capsule([0, 0.08, 0.13], [0, 0.26, 0.1], 0.024), pole([0, 0.0, 0.14], [0, 0.08, 0.13], 0.014), capsule([-0.08, 0.27, 0.1], [0.08, 0.27, 0.1], 0.016)), { mat: dark, tone: 1.4 }), J, { yaw: 0.35, size: 1.3, part: drill, looks: 0.4 });
  for (const [x, z] of [[-0.98, 0.5], [-1.86, 1.66], [-1.02, 1.62], [1.28, 1.62], [1.6, 1.72]] as const) scene.add(together(cone(x, 0.1, z, 0.056, 0.012, 0.095), box(x, 0.014, z, 0.078, 0.013, 0.078)), (_px, y) => (Math.abs(y - 0.11) < 0.024 ? white : orange));
  for (const [y, z] of [[0.08, -0.12], [0.08, 0.06], [0.23, -0.03]] as const) scene.add(shape((x, py, pz) => Math.max(Math.abs(flat(py - y, pz - z) - 0.062) - 0.02, Math.abs(x + 1.92) - 0.34), [-1.92, y, z], 0.38), { mat: blue, tone: 1.1 });
  const N: Vec3 = [-1.94, 0, -1.2];
  scene.add(box(N[0], 0.3, N[2], 0.34, 0.27, 0.44, 0.02), (x, y, z, nx, ny, nz) => (ny > 0.5 ? white : nz > 0.5 ? (Math.abs(x - N[0]) < 0.09 && y < 0.46 ? white : { mat: blue, tone: fract(x / 0.07) < 0.2 ? 0.75 : 1 }) : nx > 0.5 && Math.abs(z - N[2]) < 0.2 && y > 0.26 && y < 0.46 ? kit.mat("lit") : { mat: blue, tone: fract(z / 0.07) < 0.2 ? 0.75 : 1 }));
  // ── a mole with a hard hat: a heap of earth goes along the ground, and where it stops the mole looks out ──
  const HOLE: Vec3 = [0.72, 0, 1.76];
  const digs = scene.follower({ home: HOLE, from: [-0.8, 0, 1.76], to: [1.08, 0, 1.76], speed: 1.0, strolls: 8 });
  const heap = scene.part({ pivot: HOLE, axis: [0, 0, 1], swing: 0.09, with: { who: digs, pace: 26 } });
  scene.add(uneven(ellipsoid(HOLE[0], 0, HOLE[2], 0.25, 0.1, 0.165), 0.03, 14, 7), (x, y, z) => ({ mat: earth, tone: 1.25 + 0.4 * noise(x * 16, y * 16, z * 16) }), { part: heap });
  const [fur, vest] = [kit.mat("fur", { surface: "metal", gain: 0.72, glow: 0.2, grain: 0.2 }), kit.mat("vest", { surface: "roof", gain: 1.15, glow: 0.3 })];
  const mole = scene.part({ pivot: HOLE, with: { who: digs, when: "stays" }, near: { reach: 0.4, move: [0, 0.14, 0], stays: 0.5 } });
  scene.put(whole(critterOf(kit, "mole", { fur, pale: kit.mat("sand"), coat: vest, hat: ["cap", yellow], left: "up" })), [HOLE[0], -0.32, HOLE[2]], { yaw: 0.3, size: 1.4, part: mole, looks: 0.8 });

  const posts: Vec3[] = [[-2.2, 0.95, 1.8], [-2.2, 0.95, -0.4], [2.22, 0.95, 0.15], [2.22, 0.95, 1.8]];
  for (const p of posts) scene.add(pole([p[0], 0, p[2]], p, 0.024), { mat: wood, tone: 0.9 });
  scene.put(kit.string(posts[0], posts[1], 13, { sag: 0.16, lights: "lit" }));
  scene.put(kit.string(posts[2], posts[3], 10, { sag: 0.14, lights: "lit" }));
  scene.lamp([-1.95, 0.75, 1.1], { reach: 1.5, power: 1.0, group: 0 });
  scene.lamp([-1.5, 0.5, -0.8], { reach: 1.0, power: 0.7, group: 0 });
  scene.lamp([1.95, 0.75, 0.9], { reach: 1.5, power: 1.0, group: 0 });
  scene.lamp([B[0], 0.42, B[2]], { reach: 1.1, power: 1.3, group: 0, halo: 0.3 });
  scene.add(sphere(B[0], 0.5, B[2], 0.055), kit.mat("lit"), { shadow: false });

  const dirt = scene.burst({ at: [PIT[0], 0.05, PIT[2]], count: 60, mat: [earth, kit.mat("sand")], r: 0.036, speed: 1.0, gravity: 2.4, seconds: 1, spread: 0.9, wide: 0.12 });
  const rubble = scene.burst({ at: [V[0] - 0.08, 0.5, V[2]], count: 90, mat: [brick, brick, concrete], r: 0.042, speed: 1.35, gravity: 2.6, seconds: 1.2, spread: 0.8, way: [-1, 0.7, 0], wide: 0.2 });
  const dust = scene.burst({ at: [V[0] - 0.1, 0.35, V[2]], count: 46, mat: kit.mat("dust", { surface: "rock", gain: 1.1, soft: true }), r: 0.07, speed: 0.5, gravity: -0.04, seconds: 2.2, spread: 1.4, wide: 0.24 });
  const chips = scene.burst({ at: [J[0] + 0.07, 0.05, J[2] + 0.18], count: 44, mat: [concrete, kit.mat("dust", { surface: "rock", gain: 1.1, soft: true })], r: 0.026, speed: 0.95, gravity: 2.2, seconds: 0.7, spread: 1.2, wide: 0.04 });
  const slop = scene.burst({ at: [M[0] + 0.14, 0.6, M[2]], count: 60, mat: concrete, r: 0.034, speed: 0.7, gravity: 2.2, seconds: 0.9, spread: 0.5, way: [0.9, 0.5, 0.2], wide: 0.05 });
  scene.spot("Swing the crane", along(0.5, 0.15), 0.42, act.go(jib, 8, { turn: -0.85 }), act.go(load, 8, { turn: -0.85 }));
  scene.spot("Lower the lunch crew", [hook[0], H - HANG + 0.18, hook[2]], 0.46, act.go(load, 6, { move: [0, -0.56, 0] }), act.swing(load, 5, { turn: 0.06 }));
  scene.spot("Dig a hole", [E[0] - 0.3, 0.5, E[2]], 0.4, act.go(arm, 2.6, { turn: 0.72 }), act.burst(dirt, 0.95), act.go(arm, 2.6, { turn: 0.72, after: 2.6 }), act.burst(dirt, 3.55), act.go(cab, 1.6, { turn: 0.12, after: 1.6 }));
  scene.spot("Swing the wrecking ball", [boom[0], 0.5, boom[2]], 0.3, act.swing(swinger, 3.4, { turn: -0.95 }), act.go(crumble, 3.6, { turn: 1.5, move: [-0.2, -0.3, 0], after: 0.05 }), act.burst(rubble, 0.28), act.burst(dust, 0.3));
  scene.spot("Turn the cement mixer", [M[0], 0.46, M[2]], 0.3, act.spin(drum, 3, 4), act.burst(slop, 1.0), act.burst(slop, 1.9));
  scene.spot("Drill through the concrete", [J[0], 0.3, J[2]], 0.34, ...[0, 0.16, 0.32, 0.48, 0.64, 0.8, 0.96, 1.12].map((t) => act.hop(drill, 0.15, 0.045, { after: t })), act.burst(chips), act.burst(chips, 0.7));
  scene.spot("Lay another brick", [B[0] - bw + 0.72, 0.95, front + 0.2], 0.3, act.bow(mason, 0.6, [0.02, -0.03, -0.08]), act.bow(mason, 0.6, [0.12, 0, -0.06], 0.7), act.bow(mason, 0.6, [0.02, -0.03, -0.08], 1.4));
  scene.spot("Switch the site lamps", [-2.1, 0.86, 0.9], 0.4, act.lamps(0));
  return scene;
}

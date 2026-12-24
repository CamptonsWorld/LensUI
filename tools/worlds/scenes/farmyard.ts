import { goat } from "../animals";
import { beast, burstOf, courses, HEART, NOTE, person, pictures } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, uneven, without, type Vec3 } from "../shapes";

const TAU = Math.PI * 2;
const [W, D] = [3.25, 2.2];
/** The pond: its middle, how far it reaches, and how high the water stands. */
const P = { x: 1.55, z: 0.92, a: 1.36, b: 0.86, y: -0.02 };
const pond = (x: number, z: number) => (flat((x - P.x) / P.a, (z - P.z) / P.b) - 1) * 0.95 + 0.05 * noise(x * 1.8, 2, z * 1.8);
const mud = (x: number, z: number) => flat(x + 2.42, (z - 0.42) * 1.25) - 0.6 + 0.05 * noise(x * 4, 1, z * 4);

export function farmyard(): Scene {
  const scene = new Scene("farmyard", "Farmyard", { rock: "#A79C90", grass: "#82B84E", wall: "#F4E6CC", roof: "#D98C3F", wood: "#8A5A3C", water: "#5FBCE0", light: "#FFD452", pine: "#3F7A4F", cloth: "#D4463C", bloom: "#F7A8C0", metal: "#7C8CA6", snow: "#FFFBF2" });
  scene.about = "A duck walks to your pointer with six ducklings in a row behind her. The goat has moved to the roof.";
  scene.words = "farm duck ducks duckling ducklings goat pig hen hens chicken rooster rabbit carrot cottage thatched pond spring cherry blossom washing country animals follow";
  scene.view = { yaw: 0.22, pitch: 0.46, distance: 17, target: [0, 0.35, 0] };
  scene.light = "day";
  scene.key = [-0.5, 0.62, 0.62];
  scene.lampColour = "#FFE0A0";
  scene.air = { ...scene.air, drift: [2.2, 0.16, 0.7, 2] };
  scene.sky = skyLike("soft-peach-mist", { stops: ["#7FB9E6", "#A9D5EE", "#D8ECE8", "#FCEFD2", "#FFFAEC"], brightness: 1 });
  const kit = new Kit(scene, 1723);
  const [white, black, wood, dark, leaf, stone, red, brass, iron, trim] = (["white", "black", "wood", "dark", "leaf", "stone", "cloth", "brass", "iron", "trim"] as const).map((name) => kit.mat(name));
  const meadow = kit.mat("meadow", { surface: "grass", gain: 0.88, grain: 0.12 });
  const sandy = kit.mat("sandy", { surface: "wall", gain: 1.02, glow: 0.1, grain: 0.09 });
  const thatch = kit.mat("thatch", { surface: "light", gain: 0.9, glow: 0.1, grain: 0.15 });
  const down = kit.mat("down", { surface: "light", gain: 1.12, glow: 0.14, grain: 0.05 });
  const milk = kit.mat("milk", { surface: "snow", gain: 1.12, glow: 0.34, grain: 0.03 });
  const plaster = kit.mat("plaster", { surface: "wall", gain: 1.16, glow: 0.3, grain: 0.05 });
  const bill = kit.mat("bill", { surface: "roof", gain: 1.2, glow: 0.14, grain: 0.03 });
  const rose = kit.mat("rose", { surface: "bloom", gain: 1.02, glow: 0.14, grain: 0.06 });
  const sludge = kit.mat("sludge", { surface: "wood", gain: 0.72, grain: 0.08 });
  const blue = kit.mat("blue", { surface: "metal", gain: 1.1, grain: 0.04 });
  const azure = kit.mat("azure", { surface: "water", gain: 0.94, glow: 0.1, grain: 0.05 });
  const lit = kit.mat("lit2");

  // ── the yard: grass, a sandy path from the door to the pond, a pond, mud ──
  const path = (x: number, z: number) => Math.min(Math.abs(x + 1.35 - 0.9 * Math.max(0, z + 0.7) ** 0.8) - 0.3 - 0.06 * noise(x * 3, 1, z * 3), flat((x - 0.1) * 0.55, z + 0.3) - 0.62 + 0.06 * noise(x * 3, 4, z * 3));
  const deep = (x: number, z: number) => 0.34 * Math.min(1, Math.max(0, 0.5 - pond(x, z) / 0.1));
  kit.slab({ w: W, d: D, deep: 0.5, hill: (x, z) => -deep(x, z) - 0.03 * Math.min(1, Math.max(0, 0.5 - mud(x, z) / 0.1)), fine: 0.42, paint: (x, z) => {
    if (pond(x, z) < 0.11) return { mat: sandy, tone: 0.86 + 0.1 * noise(x * 8, 1, z * 8) };
    if (mud(x, z) < 0) return { mat: sludge, tone: 0.95 + 0.22 * noise(x * 5, 2, z * 5) };
    if (path(x, z) < 0) return { mat: sandy, tone: 1.06 + 0.14 * noise(x * 9, 1, z * 9) };
    return { mat: meadow, tone: 0.96 + 0.16 * noise(x * 2.6, 3, z * 2.6) };
  } });
  kit.pool((x, z) => pond(x, z), P.y, [P.x, P.z], 1.6);
  for (const [x, z, h] of [[2.98, 1.02, 0.46], [2.66, 1.6, 0.4], [0.42, 1.6, 0.34]]) {
    scene.put(kit.weed(h, { mat: "pine", blades: 6, wide: 0.8 }), [x, -0.08, z]);
    for (const [a, b] of [[0.03, 0], [-0.08, 0.05]]) scene.add(together(pole([x + a, 0, z + b], [x + a * 1.4, h * 1.12, z + b], 0.011), capsule([x + a * 1.4, h * 1.0, z + b], [x + a * 1.4, h * 1.24, z + b], 0.028)), (_x, y) => ({ mat: y > h * 0.96 ? wood : kit.mat("pine"), tone: 1 }), { shadow: false });
  }
  for (const [x, z, r] of [[2.25, 1.38, 0.12], [2.45, 1.22, 0.09], [0.75, 0.36, 0.1]]) scene.add(shape((X, y, Z) => Math.max(flat(X - x, Z - z) - r, Math.abs(y - P.y - 0.04) - 0.016, -Math.max(Math.abs(Z - z) - (X - x) * 0.4, -(X - x))), [x, P.y + 0.04, z], r + 0.02), { mat: leaf, tone: 1.1 });
  const clear = (x: number, z: number) => pond(x, z) > 0.16 && mud(x, z) > 0.1 && path(x, z) > 0.1 && (z < -0.95 || z > 1.86 || Math.abs(x) > 2.86 || x < -1.6);
  kit.tufts(230, [W - 0.1, D - 0.1], () => 0, clear, { flowers: ["white", down, rose], often: 0.42, tall: 0.12 });

  // ── a cottage under thatch, with somebody at the door ──
  const C: Vec3 = [-1.62, 0, -1.36];
  const cottage = new Thing();
  const holes = [box(0.28, 0.3, 0.55, 0.15, 0.3, 0.14), box(-0.36, 0.42, 0.55, 0.16, 0.13, 0.14)];
  cottage.add(without(box(0, 0.46, 0, 0.84, 0.48, 0.52), ...holes), (x, y, z, nx, _ny, nz) => (nz < -0.5 ? null : y < 0.14 ? courses(stone, 0.17, 0.09)(x, y, z, nx, 0, 0) : { mat: plaster, tone: 0.96 + 0.05 * noise(x * 6, y * 6, z * 6) }));
  // Thatch is thick, and round at every edge.
  const thatched = (x: number, y: number, z: number, lift: number) => flat(Math.max(0, Math.abs(x) - 0.86), Math.max(0, (Math.abs(z) * 0.86 + y - 1.5) * 0.76)) - lift;
  cottage.add(shape((x, y, z) => Math.max(thatched(x, y, z, 0.12), 0.93 - y - 0.02 * Math.sin(x * 21), Math.abs(z) - 0.7) * 0.8, [0, 1.2, 0], 1.3), (x, y, z, _nx, ny) => (ny < -0.8 && Math.abs(z) < 0.5 ? null : { mat: thatch, tone: (y > 1.49 ? 1.18 : fract((Math.abs(z) + 0.02 * Math.sin(x * 30)) / 0.21) < 0.14 ? 0.76 : 1) + 0.16 * noise(x * 30, y * 4, z * 5) }));
  cottage.add(box(-0.62, 1.52, -0.12, 0.1, 0.32, 0.1, 0.01), courses(stone, 0.12, 0.075, 0.95)).add(box(-0.62, 1.85, -0.12, 0.125, 0.035, 0.125, 0.01), stone);
  cottage.add(box(-0.36, 0.42, 0.45, 0.16, 0.13, 0.012), lit, { shadow: false }).add(together(box(-0.36, 0.42, 0.5, 0.012, 0.13, 0.014), box(-0.36, 0.42, 0.5, 0.16, 0.012, 0.014), box(-0.36, 0.26, 0.55, 0.2, 0.022, 0.05)), { mat: trim, tone: 1 });
  cottage.add(together(box(0.105, 0.3, 0.53, 0.026, 0.31, 0.03), box(0.455, 0.3, 0.53, 0.026, 0.31, 0.03), box(0.28, 0.62, 0.53, 0.2, 0.026, 0.035)), wood);
  cottage.add(box(0.28, 0.3, 0.38, 0.15, 0.3, 0.01), { mat: dark, tone: 0.8 }, { shadow: false });
  for (const s of [-1, 1]) cottage.add(box(-0.36 + s * 0.235, 0.42, 0.54, 0.055, 0.15, 0.014), (_x, y) => ({ mat: azure, tone: fract(y / 0.06) < 0.25 ? 0.74 : 1 }));
  for (let k = 0; k < 5; k++) cottage.with(kit.bush(0.055, "leaf", { dots: k % 2 ? red : rose, dotCount: 7 }), [-0.5 + k * 0.07, 0.285, 0.6]);
  cottage.lamp([-0.3, 0.42, 0.85], { reach: 0.8, power: 0.8, group: 1 });
  scene.put(cottage, C, { yaw: 0.12, size: 1.06 });
  scene.put(kit.smoke(60), [C[0] - 0.68, 2.03, C[2] - 0.04]);
  const DOOR: Vec3 = [C[0] + 0.35, 0, C[2] + 0.5];
  const door = scene.part({ pivot: [DOOR[0] - 0.155, 0, DOOR[2] + 0.02], turns: 0 });
  scene.put(new Thing().add(box(0, 0.3, 0, 0.145, 0.295, 0.016), (x) => ({ mat: azure, tone: fract((x + 1) / 0.072) < 0.14 ? 0.66 : 1 })).add(sphere(0.1, 0.3, 0.025, 0.017), brass), [DOOR[0], 0.01, DOOR[2] + 0.02], { yaw: 0.12, size: 1.05, part: door });
  const granny = scene.part({ pivot: DOOR, shown: [0.1, 0, 0.5] });
  scene.put(person(kit, { coat: red, legs: blue, hat: "none" }), [DOOR[0], 0, DOOR[2] - 0.14], { yaw: 0.15, size: 1.22, part: granny });
  scene.add(together(sphere(DOOR[0] - 0.008, 0.48, DOOR[2] - 0.172, 0.074), sphere(DOOR[0] - 0.008, 0.565, DOOR[2] - 0.18, 0.042)), { mat: white, tone: 0.95 }, { part: granny });
  scene.add(box(DOOR[0] + 0.015, 0.26, DOOR[2] - 0.045, 0.075, 0.11, 0.02, 0.015), { mat: white, tone: 1.05 }, { part: granny });
  // A weathercock on the ridge.
  const V: Vec3 = [C[0] + 0.74, 1.8, C[2] - 0.08];
  scene.add(pole([V[0], 1.55, V[2]], V, 0.02), iron);
  const vane = scene.part({ pivot: V, swing: 0.25, beats: 1 });
  scene.put(new Thing().add(together(box(0, 0.04, 0, 0.012, 0.012, 0.19), tipped(box(0, 0.04, 0.17, 0.012, 0.045, 0.045), [0, 0.04, 0.17], [1, 0, 0], Math.PI / 4), ellipsoid(0, 0.15, 0, 0.018, 0.07, 0.085), sphere(0, 0.23, 0.07, 0.036), ellipsoid(0, 0.21, -0.085, 0.016, 0.085, 0.045)), (_x, y, z) => ({ mat: y > 0.235 && z > 0.02 ? red : brass, tone: 1.1 })), V, { yaw: 0.9, size: 1.25, part: vane });

  // ── the goat, who prefers the roof ──
  const G: Vec3 = [C[0] - 0.12, 1.74, C[2] + 0.02];
  const climbs = scene.part({ pivot: G, axis: [0, 0, 1], swing: 0.03, beats: 3 });
  scene.put(goat(kit, milk), G, { yaw: 0.95, size: 1.62, part: climbs });

  // ── washing on a line ──
  const [A, B]: [Vec3, Vec3] = [[-0.52, 1.02, -1.38], [0.72, 1.02, -1.62]];
  scene.add(pole([A[0], 0, A[2]], [A[0], 1.08, A[2]], 0.026), wood);
  const line = (u: number): Vec3 => [A[0] + (B[0] - A[0]) * u, A[1] - 0.12 * Math.sin(Math.PI * u), A[2] + (B[2] - A[2]) * u];
  for (let i = 0; i < 12; i++) scene.add(pole(line(i / 12), line((i + 1) / 12), 0.011), { mat: white, tone: 1 }, { shadow: false });
  const washing = scene.part({ pivot: [0.1, 0.96, -1.5], axis: [B[0] - A[0], 0, B[2] - A[2]], swing: 0.1, beats: 6 });
  for (const [u, w, h, m, kind] of [[0.17, 0.12, 0.17, red, 1], [0.42, 0.17, 0.24, milk, 0], [0.66, 0.12, 0.18, blue, 1], [0.86, 0.07, 0.13, down, 0]] as const) {
    const [x, y, z] = line(u);
    const cloth = new Thing().add(kind ? together(box(0, -h, 0, w * 0.72, h, 0.014), box(0, -0.055, 0, w * 1.3, 0.055, 0.014)) : box(0, -h, 0, w, h, 0.014), (_x, Y) => ({ mat: m, tone: kind && fract(Y / 0.09) < 0.4 && m === red ? 1.2 : 1 }));
    scene.put(cloth, [x, y - 0.005, z], { yaw: Math.atan2(-(B[2] - A[2]), B[0] - A[0]), part: washing });
  }

  // ── a cherry tree in blossom ──
  const T: Vec3 = [0.86, 0, -1.68];
  scene.add(melted(0.06, pole([T[0], -0.05, T[2]], [T[0] + 0.06, 0.8, T[2]], 0.11, 0.075), pole([T[0] + 0.06, 0.75, T[2]], [T[0] - 0.24, 1.25, T[2] + 0.05], 0.06, 0.035), pole([T[0] + 0.06, 0.75, T[2]], [T[0] + 0.4, 1.22, T[2]], 0.06, 0.035)), (x, y, z) => ({ mat: wood, tone: 0.9 + 0.16 * noise(x * 14, y * 4, z * 14) }));
  const crown = scene.part({ pivot: [T[0], 0.8, T[2]], axis: [0, 0, 1] });
  for (const [x, y, z, r, k] of [[-0.42, 1.28, 0.08, 0.33, 0], [0.02, 1.44, 0.04, 0.4, 1], [0.46, 1.3, 0.02, 0.34, 0], [0.1, 1.18, 0.3, 0.28, 1], [-0.16, 1.62, -0.06, 0.26, 0]]) scene.put(kit.bush(r, k ? rose : kit.mat("blossom", { surface: "bloom", gain: 0.92, glow: 0.05, grain: 0.1 }), { dots: k ? "white" : rose, dotCount: 22 }), [T[0] + x, y - r * 0.62, T[2] + z], { part: crown });
  const petals = scene.burst({ at: [T[0], 1.35, T[2] + 0.25], count: 90, mat: [rose, white], r: 0.032, speed: 0.85, gravity: 0.9, seconds: 2.6, spread: 1.6, wide: 0.5 });

  // ── a hen house on legs, three hens, and somebody who gets up early ──
  const H: Vec3 = [2.3, 0, -1.5];
  const coop = new Thing()
    .add(without(box(0, 0.52, 0, 0.42, 0.26, 0.3), box(-0.12, 0.44, 0.3, 0.09, 0.13, 0.1)), (x, y, _z, nx) => ({ mat: red, tone: Math.abs(nx) < 0.5 && Math.abs(Math.abs(x) - 0.4) < 0.025 ? 1.3 : fract(y / 0.095) < 0.16 ? 0.72 : 1 }))
    .add(box(-0.12, 0.44, 0.16, 0.09, 0.13, 0.01), { mat: black, tone: 1 })
    .add(shape((x, y, z) => Math.max(Math.abs(Math.abs(z) * 0.78 + y - 1.02) - 0.032, Math.abs(x) - 0.5, 0.7 - y) * 0.78, [0, 0.9, 0], 0.72), (x) => ({ mat: iron, tone: fract((x + 5) / 0.1) < 0.2 ? 0.74 : 1.12 }))
    .add(together(...[-1, 1].flatMap((a) => [-1, 1].map((b) => pole([a * 0.36, 0, b * 0.24], [a * 0.36, 0.3, b * 0.24], 0.028)))), wood)
    .add(tipped(box(-0.12, 0.16, 0.58, 0.1, 0.014, 0.33), [-0.12, 0.16, 0.58], [1, 0, 0], 0.52), (_x, _y, z) => ({ mat: wood, tone: fract(z / 0.085) < 0.3 ? 0.7 : 1.15 }));
  scene.put(coop, H, { yaw: -0.18 });
  const bird = (coat: number, comb: number, tall = 1): Thing => {
    const t = new Thing()
      .add(melted(0.04, ellipsoid(0, 0.13, 0, 0.085, 0.09, 0.12), ellipsoid(0, 0.2, -0.13, 0.035, 0.08 * tall, 0.045), pole([0, 0.16, 0.07], [0, 0.27, 0.09], 0.05, 0.04), sphere(0, 0.3, 0.095, 0.045)), { mat: coat, tone: 1 })
      .add(together(ellipsoid(0, 0.36, 0.09, 0.014, 0.03 * tall, 0.045), ellipsoid(0, 0.255, 0.14, 0.014, 0.028, 0.016)), comb)
      .add(cone(0, 0, 0, 0.018, 0.002, 0.026), bill)
      .add(together(pole([-0.03, 0.06, 0], [-0.03, 0, 0.015], 0.011), pole([0.03, 0.06, 0], [0.03, 0, 0.015], 0.011)), bill)
      .add(together(sphere(-0.036, 0.312, 0.118, 0.012), sphere(0.036, 0.312, 0.118, 0.012)), black);
    t.solids[2].shape = tipped(cone(0, 0.3, 0.15, 0.018, 0.002, 0.026), [0, 0.3, 0.15], [1, 0, 0], Math.PI / 2);
    return t;
  };
  const crows = scene.part({ pivot: [H[0], 1.02, H[2]], axis: [0, 0, 1], swing: 0.05, beats: 4 });
  const russet = kit.mat("russet", { surface: "roof", gain: 0.84, grain: 0.08 });
  const cock = bird(russet, red, 1.5).add(together(...[0, 1, 2].map((k) => melted(0.02, pole([0, 0.18, -0.1], [0, 0.34 - k * 0.05, -0.19 - k * 0.02], 0.032, 0.026), pole([0, 0.34 - k * 0.05, -0.19 - k * 0.02], [0, 0.32 - k * 0.09, -0.29 - k * 0.01], 0.026, 0.012)))), (_x, y) => ({ mat: kit.mat("pine"), tone: y > 0.28 ? 1.3 : 0.95 }));
  scene.put(cock, [H[0] + 0.02, 0.99, H[2]], { yaw: -0.75, size: 1.3, part: crows });
  const pecks = scene.part({ pivot: [1.25, 0, -0.84], axis: [1, 0, 0] });
  for (const [x, z, turn, m] of [[0.86, -0.9, 0.95, milk], [1.28, -0.8, -0.45, russet], [1.68, -0.92, -1.1, milk]] as const) scene.put(bird(m, red), [x, 0, z], { yaw: turn, size: 1.18, part: pecks });

  // ── a pump and its trough ──
  const U: Vec3 = [2.86, 0, -0.5];
  const pump = new Thing()
    .add(together(cylinder(0, 0.28, 0, 0.06, 0.28), cylinder(0, 0.58, 0, 0.08, 0.03), sphere(0, 0.62, 0, 0.055), pole([0, 0.46, 0], [0, 0.42, 0.17], 0.032)), { mat: kit.mat("pine"), tone: 1.15 })
    .add(without(box(0, 0.1, 0.3, 0.17, 0.12, 0.2, 0.01), box(0, 0.18, 0.3, 0.13, 0.1, 0.16)), { mat: wood, tone: 1.1 })
    .add(box(0, 0.16, 0.3, 0.13, 0.012, 0.16), { mat: kit.mat("water"), tone: 1.1 }, { shadow: false });
  scene.put(pump, U, { yaw: -0.5, size: 1.3 });
  const handle = scene.part({ pivot: [U[0], 0.8, U[2]], axis: [Math.cos(0.5), 0, Math.sin(0.5)] });
  scene.put(new Thing().add(melted(0.01, pole([0, 0.62, -0.02], [0, 0.74, -0.2], 0.022), pole([0, 0.74, -0.2], [0, 0.5, -0.34], 0.022)), iron), U, { yaw: -0.5, size: 1.3, part: handle });
  const gush = scene.burst({ at: [U[0] - 0.12, 0.54, U[2] + 0.22], count: 70, mat: [kit.mat("splash"), white], r: 0.03, speed: 0.4, gravity: 2.4, seconds: 1.4, way: [-0.35, -0.2, 0.6], spread: 0.25, wide: 0.03 });

  // ── a pig in the mud ──
  const S: Vec3 = [-2.42, -0.03, 0.42];
  const rolls = scene.part({ pivot: [S[0], 0.2, S[2]], axis: [Math.sin(1.2), 0, Math.cos(1.2)] });
  const spots = (x: number, y: number, z: number): Paint => ({ mat: y < 0.16 || noise(x * 7 + 2, y * 7, z * 6) > 0.34 ? sludge : rose, tone: 1 });
  scene.put(
    beast(kit, { coat: rose, long: 0.27, wide: 0.17, deep: 0.155, legs: 0.08, neck: [0.02, -0.02], head: 0.13, snout: "bloom", tail: "short", ears: "up", thick: 0.036, paint: spots })
      .add(together(sphere(-0.024, 0.17, 0.41, 0.012), sphere(0.024, 0.17, 0.41, 0.012)), black),
    S, { yaw: 1.2, size: 1.34, part: rolls });
  scene.put(kit.fence([[-3.12, 0, -0.32], [-3.12, 0, 1.12], [-1.72, 0, 1.12]], { h: 0.34, rails: [0.13, 0.27] }));
  const splat = scene.burst({ at: [S[0], 0.12, S[2]], count: 70, mat: [sludge, wood], r: 0.034, speed: 1.35, gravity: 3.6, seconds: 1.3, spread: 1.2, wide: 0.22 });

  // ── a kitchen garden, and who else likes carrots ──
  for (const [r, z] of [[0, 1.42], [1, 1.72], [2, 2.0]]) {
    scene.add(uneven(box(-2.42, 0.02, z, 0.66, 0.035, 0.1, 0.03), 0.02, 8, r), { mat: kit.mat("soil"), tone: 1.1 });
    for (let k = 0; k < 6; k++) {
      const x = -2.95 + k * 0.21;
      if (r === 1) {
        for (let j = 0; j < 7; j++) scene.disc({ at: [x + Math.cos(j * 2.4) * 0.03, 0.08 + j * 0.018, z + Math.sin(j * 2.4) * 0.03], faces: [0.2, 0.7, 0.6], r: 0.027, mat: leaf, moves: 1, start: 0.3, tone: 1.15 });
        scene.add(cone(x, 0.05, z, 0.02, 0.03, 0.03), bill);
      } else scene.add(uneven(sphere(x, 0.1, z, 0.088), 0.025, 22, k + r), (_x, y) => ({ mat: r ? kit.mat("pine") : leaf, tone: 0.85 + (y - 0.05) * 3.4 }));
    }
  }
  const R: Vec3 = [-1.56, -0.42, 1.72];
  const rabbit = scene.part({ pivot: R, shown: [0, 0.44, 0] });
  scene.add(shape((x, y, z) => Math.max(flat(x - R[0], z - R[2]) - 0.15, Math.abs(y - 0.005) - 0.012), [R[0], 0, R[2]], 0.16), { mat: black, tone: 1 });
  const bunny = new Thing()
    .add(melted(0.04, ellipsoid(0, 0.12, 0, 0.09, 0.12, 0.09), sphere(0, 0.28, 0.02, 0.08)), (x, y, z) => ({ mat: z > 0.05 && Math.abs(x) < 0.045 && y < 0.2 ? milk : sandy, tone: 1.05 }))
    .add(together(...[-1, 1].map((s) => tipped(ellipsoid(s * 0.035, 0.43, 0, 0.026, 0.1, 0.018), [s * 0.035, 0.34, 0], [0, 0, 1], -s * 0.16))), (_x, _y, z) => ({ mat: z > 0.006 ? rose : sandy, tone: 1.05 }))
    .add(together(sphere(-0.045, 0.3, 0.085, 0.014), sphere(0.045, 0.3, 0.085, 0.014), sphere(0, 0.265, 0.1, 0.01)), black)
    .add(tipped(cone(0, 0.16, 0.11, 0.032, 0.006, 0.09), [0, 0.16, 0.11], [0, 0, 1], 2.1), bill);
  scene.put(bunny, R, { yaw: 0.3, size: 1.1, part: rabbit });

  // ── the duck, and six in a row behind her ──
  const ring = Array.from({ length: 8 }, (_, k): Vec3 => [P.x + Math.cos((k / 8) * TAU + 2.2) * 0.86, P.y - 0.05, P.z + Math.sin((k / 8) * TAU + 2.2) * 0.44]);
  const front: Vec3 = [0, 0, 1];
  const duck = scene.follower({ home: ring[0], front, from: [-1.55, -0.02, -0.5], to: [2.62, -0.02, 1.75], speed: 1.35, round: { through: ring, laps: 2 } });
  const waddles = (coat: number, small: boolean): { body: Thing; head: Thing; neck: Vec3 } => {
    const t = new Thing()
      .add(melted(0.05, ellipsoid(0, 0.128, 0, small ? 0.105 : 0.125, small ? 0.1 : 0.115, small ? 0.135 : 0.21), ellipsoid(0, small ? 0.165 : 0.215, small ? -0.14 : -0.215, 0.04, 0.04, 0.05)), { mat: coat, tone: 1 })
      .add(together(...[-1, 1].map((s) => ellipsoid(s * (small ? 0.095 : 0.115), 0.15, -0.02, 0.026, small ? 0.045 : 0.07, small ? 0.07 : 0.135))), { mat: coat, tone: 0.88 })
      .add(together(...[-1, 1].flatMap((s) => [pole([s * 0.05, 0.08, 0.01], [s * 0.05, 0.02, 0.01], 0.014), ellipsoid(s * 0.052, 0.014, 0.04, 0.036, 0.014, 0.05)])), bill);
    if (!small) t.add(pole([0, 0.17, 0.12], [0, 0.35, 0.17], 0.07, 0.052), (_x, y) => ({ mat: y > 0.235 && y < 0.295 ? red : coat, tone: y > 0.235 && y < 0.295 ? 1.25 : 1 })).add(together(box(0.03, 0.225, 0.2, 0.022, 0.04, 0.012), box(-0.015, 0.23, 0.205, 0.018, 0.035, 0.012)), { mat: red, tone: 1.2 });
    const head = new Thing()
      .add(sphere(0, 0.05, 0.015, small ? 0.082 : 0.085), { mat: coat, tone: 1.05 })
      .add(melted(0.01, ellipsoid(0, 0.035, small ? 0.1 : 0.115, small ? 0.036 : 0.048, 0.016, small ? 0.035 : 0.055)), bill)
      .add(together(...[-1, 1].map((s) => sphere(s * 0.05, 0.075, 0.07, 0.0165))), black);
    return { body: t, head, neck: small ? [0, 0.22, 0.09] : [0, 0.37, 0.17] };
  };
  const put = (who: number, home: Vec3, coat: number, small: boolean, size: number, start: number) => {
    const { body, head, neck } = waddles(coat, small);
    scene.put(body, home, { size, part: scene.part({ pivot: home, axis: front, swing: 0.15, start, with: { who, pace: TAU / (0.46 * size) } }) });
    const at = neck.map((v, k) => home[k] + v * size) as Vec3;
    const looks = scene.part({ pivot: at, axis: front, swing: 0.08, beats: 5, start, watch: { front, most: 1.1 }, with: { who } });
    scene.put(head, at, { size, part: looks });
    return looks;
  };
  const mother = put(duck, ring[0], milk, false, 1.45, 0);
  const row = [0, 1, 2, 3, 4, 5].map((k) => {
    const gap = 0.52 + k * 0.33;
    const home: Vec3 = [ring[0][0], ring[0][1], ring[0][2] - gap];
    const who = scene.follower({ home, front, after: { who: duck, gap } });
    put(who, home, down, true, 1.08, k * 1.1);
    return who;
  });

  // ── what a touch does ──
  const note = (at: Vec3, mat: number, who?: number) => burstOf(scene, { speed: 0.8, gravity: -0.1, seconds: 2.2, whole: true, ...(who !== undefined && { who, at }) }, pictures(NOTE, { x: mat }, [0, 1, 2].map((k) => ({ at: [at[0] + (k - 1) * 0.22, at[1], at[2] + 0.1] as Vec3, way: [(k - 1) * 0.4, 0.9, 0] as Vec3, start: 0.2 * k }))));
  const quack = note([ring[0][0], 0.78, ring[0][2] + 0.2], white, duck);
  const crow = note([H[0] + 0.04, 1.62, H[2]], kit.mat("pine"));
  const love = burstOf(scene, { speed: 0.72, gravity: -0.1, seconds: 2, whole: true }, pictures(HEART, { x: red }, [-1, 0, 1].map((k) => ({ at: [DOOR[0] + 0.05 + k * 0.17, 0.86, DOOR[2] + 0.4] as Vec3, way: [k * 0.35, 0.94, 0] as Vec3, start: 0.3 + 0.1 * (k + 1) }))));
  const corn = scene.burst({ at: [1.25, 0.55, -0.6], count: 40, mat: [down, bill], r: 0.026, speed: 0.7, gravity: 3, seconds: 1.4, spread: 1.4, wide: 0.12 });
  scene.spot("Ask the duck to quack", { who: duck, at: [ring[0][0], 0.35, ring[0][2]] }, 0.34, act.hop({ who: duck }, 0.4, 0.14), act.swing(mother, 1, { turn: 0.3 }), act.burst(quack, 0.1), ...row.map((who, k) => act.hop({ who }, 0.4, 0.2, { after: 0.45 + k * 0.13 })));
  scene.spot("Let the smallest duckling twirl", { who: row[5], at: [ring[0][0], 0.15, ring[0][2] - 0.52 - 5 * 0.33] }, 0.24, act.spin({ who: row[5] }, 1.2, 2, { move: [0, 0.16, 0] }));
  scene.spot("Call the rabbit out", [R[0], 0.08, R[2]], 0.24, act.go(rabbit, 3.4, { move: [0, 0.44, 0] }), act.swing(rabbit, 1.2, { turn: 0.5, after: 1.2 }));
  scene.spot("Roll the pig over", [S[0], 0.25, S[2]], 0.42, act.spin(rolls, 1.5, 1, { move: [0, 0.16, 0] }), act.burst(splat, 0.15), act.burst(splat, 1.3));
  scene.spot("Pump some water", [U[0], 0.45, U[2]], 0.34, act.swing(handle, 2.4, { turn: 0.55 }), act.burst(gush, 0.25), act.burst(gush, 1.3));
  scene.spot("Feed the hens", [1.27, 0.2, -0.86], 0.5, act.burst(corn), ...[0.6, 1.1, 1.6].map((after) => act.bow(pecks, 0.42, [0, 0.07, 0], after)), ...[0.6, 1.1, 1.6].map((after) => act.hop(pecks, 0.42, 0, { turn: 0.12, after })));
  scene.spot("Ask the rooster to crow", [H[0] + 0.02, 1.25, H[2]], 0.28, act.go(crows, 1.8, { turn: 0.32, move: [0, 0.05, 0] }), act.burst(crow, 0.4));
  scene.spot("Let the goat leap", [G[0], G[1] + 0.3, G[2]], 0.34, act.go(climbs, 2.6, { move: [0.52, 0, 0] }), act.bow(climbs, 0.9, [0, 0.4, 0]), act.bow(climbs, 0.9, [0, 0.4, 0], 1.65));
  scene.spot("Turn the weathercock", [V[0], V[1] + 0.2, V[2]], 0.24, act.spin(vane, 2.6, 3));
  scene.spot("Blow through the washing", line(0.5), 0.5, act.swing(washing, 2.6, { turn: -0.85 }));
  scene.spot("Shake the cherry tree", [T[0] + 0.05, 1.35, T[2]], 0.55, act.swing(crown, 1.6, { turn: 0.07 }), act.burst(petals));
  scene.spot("Knock at the cottage door", [DOOR[0], 0.35, DOOR[2]], 0.34, act.go(door, 4, { turn: -1.9 }), act.go(granny, 4, { move: [0.1, 0, 0.56], after: 0.25 }), act.burst(love, 1.2));
  return scene;
}

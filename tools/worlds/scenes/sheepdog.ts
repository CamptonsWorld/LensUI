import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { dogOf, running, shadeOn } from "../animals";
import { burstOf, cloud, courses, NOTE, person, pictures } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, uneven, without, type Vec3 } from "../shapes";
import { picture } from "../street";

const TAU = Math.PI * 2;
const [W, D] = [3.5, 2.35];
/** How high the fell is: flat where the sheep graze, and steep behind the wall. */
const fell = (x: number, z: number) => {
  const up = clamp((-1.0 - z + 0.08 * Math.sin(x * 1.7)) / 1.35, 0, 1);
  return up * up * (3 - 2 * up) * (0.95 + 0.42 * Math.sin(x * 0.9 + 0.7) + 0.12 * noise(x * 1.4, 1, z * 1.4)) + 0.02 * noise(x * 1.3, 0, z * 1.3);
};

export function sheepdog(): Scene {
  const scene = new Scene("sheepdog", "Sheepdog", { rock: "#A7A4AE", grass: "#8CBB52", wall: "#F6EDDC", roof: "#C98A4B", wood: "#80523A", water: "#7FC4D8", light: "#FFD35E", pine: "#2F7A62", cloth: "#C9453F", bloom: "#B87BC9", metal: "#74808F", snow: "#FFFDF6" });
  scene.about = "A sheep field where you lead the dog and the flock keeps out of its way. One sheep wears a very good jumper.";
  scene.words = "sheep dog sheepdog collie flock herd shepherd wool shear lamb ram fox kite hills fell wall gate wagon hut meadow heather country animals follow";
  scene.view = { yaw: -0.24, pitch: 0.42, distance: 17, target: [0.05, 0.4, 0] };
  scene.light = "day";
  scene.key = [0.5, 0.66, 0.56];
  scene.lampColour = "#FFDB9A";
  scene.air = { ...scene.air, drift: [2.6, 0.2, 0.8, 2] };
  scene.sky = skyLike("pack-nord-frost", { stops: ["#7E9BD0", "#A3B6E0", "#C4BFE0", "#E9CFD0", "#F8E2C6"], loop: 40, vignette: 0, softness: 1, scale: 0.7 });
  const kit = new Kit(scene, 2207);
  const [white, black, wood, red, brass, iron, dark] = (["white", "black", "wood", "cloth", "brass", "iron", "dark"] as const).map((name) => kit.mat(name));
  const meadow = kit.mat("meadow", { surface: "grass", gain: 0.88, grain: 0.12 });
  const heather = kit.mat("heather", { surface: "bloom", gain: 0.92, grain: 0.14 });
  const wool = kit.mat("wool", { surface: "snow", gain: 1.06, glow: 0.24, grain: 0.05 });
  const cream = kit.mat("cream", { surface: "wall", gain: 1.12, glow: 0.2, grain: 0.05 });
  const slate = kit.mat("slate", { surface: "metal", gain: 1.35, glow: 0.12, grain: 0.1 });
  const coal = kit.mat("coal", { surface: "metal", gain: 0.5, grain: 0.05 });
  const skin = kit.mat("skin", { surface: "roof", gain: 1.3, glow: 0.36, grain: 0.04 });
  const bare = kit.mat("bare", { surface: "cloth", gain: 1.3, glow: 0.9, grain: 0.06 });
  const teal = kit.mat("teal", { surface: "pine", gain: 1.5, grain: 0.05 });
  const gold = kit.mat("gold", { surface: "light", gain: 1.05, glow: 0.12, grain: 0.05 });
  const puff = kit.mat("cloud", { surface: "snow", gain: 1.15, glow: 0.5, grain: 0.05, soft: true });
  const rust = kit.mat("fox", { surface: "roof", gain: 1.1, glow: 0.12, grain: 0.05 });
  const lit = kit.mat("lit2");

  // ── the fell: a meadow, a drystone wall, and heather behind it ──
  const track = (x: number, z: number) => Math.abs(x - 1.75 - 0.42 * Math.sin((z + 1) * 2.1) - (z < -0.9 ? (z + 0.9) * 0.45 : 0)) - 0.17 - 0.04 * noise(x * 4, 1, z * 4);
  kit.slab({ w: W, d: D, deep: 0.5, hill: fell, fine: 0.45, paint: (x, z, y) => {
    if (z < -0.35 && track(x, z) < 0) return { mat: cream, tone: 0.72 + 0.12 * noise(x * 8, 1, z * 8) };
    const patch = noise(x * 1.9 + 4, 1, z * 2.3) + (y > 0.1 ? 0.32 : -2) - (y > 1.05 ? 0.1 : 0);
    return patch > 0.12 ? { mat: heather, tone: 0.86 + 0.24 * noise(x * 9, 2, z * 9) } : { mat: meadow, tone: 0.95 + 0.16 * noise(x * 2.4, 3, z * 2.4) + 0.08 * Math.min(1, y) };
  } });
  const drystone = (from: Vec3, to: Vec3) => {
    const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
    const far = Math.hypot(dx, dz);
    const run = new Thing().add(uneven(box(0, 0.12, far / 2, 0.06, 0.2, far / 2, 0.02), 0.02, 9), (_x, y, z, nx) => (y < -0.06 ? null : courses(slate, 0.13, 0.07, 1.04)(z, y, 0, 0, 0, nx ? 1 : 0)));
    for (let k = 0; k < far / 0.085; k++) run.add(tipped(box(0, 0.35, 0.04 + k * 0.085, 0.062, 0.05, 0.026, 0.008), [0, 0.32, 0.04 + k * 0.085], [1, 0, 0], 0.22), { mat: slate, tone: 0.9 + 0.3 * fract(k * 0.618) });
    scene.put(run, [from[0], Math.min(fell(from[0], from[2]), fell(to[0], to[2])), from[2]], { yaw: Math.atan2(dx, dz) });
  };
  for (const [a, b] of [[-3.42, -2.3], [-2.3, -1.2], [-1.2, -0.1], [-0.1, 1.16]]) drystone([a, 0, -1.0 - 0.04 * Math.sin(a * 2)], [b, 0, -1.0 - 0.04 * Math.sin(b * 2)]);
  drystone([1.98, 0, -1.02], [3.44, 0, -0.98]);
  for (const [x, z, r] of [[-2.5, -1.7, 0.2], [0.5, -1.95, 0.24], [2.9, -1.6, 0.17], [-0.6, -1.4, 0.13]]) scene.put(kit.boulder(r, Math.round(r * 90), { mat: "stone", flat: 0.7 }), [x, fell(x, z) - 0.03, z]);
  kit.tufts(230, [W - 0.1, D - 0.08], fell, (x, z) => z < -1.18 && track(x, z) > 0.05, { mat: "pine", flowers: [heather, heather, "white"], often: 0.8, tall: 0.15 });
  kit.tufts(150, [W - 0.1, D - 0.1], () => 0, (x, z) => z > 2.05 || (x < -1.7 && z > 0.7) || (x > 3.22 && z > -0.8), { flowers: [gold, white], often: 0.5, tall: 0.12 });
  // A rowan that has leaned into the wind all its life.
  const T: Vec3 = [-0.35, fell(-0.35, -1.55), -1.55];
  scene.add(melted(0.05, pole([T[0], T[1] - 0.05, T[2]], [T[0] + 0.12, T[1] + 0.5, T[2]], 0.06, 0.045), pole([T[0] + 0.12, T[1] + 0.48, T[2]], [T[0] + 0.45, T[1] + 0.78, T[2]], 0.045, 0.028)), wood);
  const rowan = scene.part({ pivot: [T[0], T[1], T[2]], axis: [0, 0, 1], swing: 0.02, beats: 6 });
  for (const [x, y, r] of [[0.3, 0.72, 0.2], [0.56, 0.84, 0.24], [0.84, 0.84, 0.17], [0.52, 1.02, 0.16]]) scene.put(kit.bush(r, "pine", { dots: red, dotCount: 16 }), [T[0] + x, T[1] + y - r * 0.6, T[2]], { part: rowan });

  // ── the shepherd's hut on its iron wheels ──
  const H: Vec3 = [-2.42, 0, -0.32];
  const hut = new Thing()
    .add(without(box(0, 0.58, 0, 0.62, 0.32, 0.36), box(0.26, 0.55, 0.36, 0.14, 0.26, 0.1), box(-0.24, 0.62, 0.36, 0.13, 0.11, 0.1)), (x, y, _z, nx, ny, nz) => (ny < -0.5 || nz < -0.5 ? null : { mat: teal, tone: fract((Math.abs(nx) > 0.5 ? y : x + 4) / 0.075) < 0.16 ? 0.74 : 1 }))
    .add(shape((x, y, z) => Math.max(Math.abs(flat(y - 0.62, z) - 0.47) - 0.022, Math.abs(x) - 0.7, 0.86 - y), [0, 0.98, 0], 0.8), (x) => ({ mat: iron, tone: fract((x + 4) / 0.09) < 0.4 ? 0.95 : 1.25 }))
    .add(shape((x, y, z) => Math.max(flat(y - 0.62, z) - 0.45, Math.abs(Math.abs(x) - 0.61) - 0.012, 0.88 - y), [0, 0.96, 0], 0.75), { mat: teal, tone: 0.95 })
    .add(box(0.26, 0.55, 0.27, 0.14, 0.26, 0.012), { mat: dark, tone: 0.9 }, { shadow: false })
    .add(box(-0.24, 0.62, 0.28, 0.13, 0.11, 0.012), lit, { shadow: false })
    .add(together(box(-0.24, 0.62, 0.36, 0.012, 0.11, 0.014), box(-0.24, 0.62, 0.36, 0.13, 0.011, 0.014), box(-0.24, 0.5, 0.375, 0.16, 0.016, 0.03)), { mat: cream, tone: 1 })
    .add(box(0, 0.25, 0, 0.62, 0.03, 0.3), wood)
    .add(together(box(0.26, 0.2, 0.46, 0.15, 0.018, 0.07), box(0.26, 0.1, 0.56, 0.15, 0.018, 0.07), pole([0.12, 0.28, 0.38], [0.12, 0.02, 0.66], 0.018), pole([0.4, 0.28, 0.38], [0.4, 0.02, 0.66], 0.018)), wood)
    .add(together(cylinder(-0.42, 1.22, -0.1, 0.045, 0.2), cone(-0.42, 1.46, -0.1, 0.085, 0.01, 0.045)), iron)
    .lamp([-0.24, 0.62, 0.7], { reach: 0.8, power: 0.8, group: 1 });
  for (const x of [-0.42, 0.44]) {
    hut.add(tipped(ring(x, 0.17, 0.34, 0.145, 0.022), [x, 0.17, 0.34], [1, 0, 0], Math.PI / 2), iron).add(sphere(x, 0.17, 0.345, 0.032), red);
    for (let k = 0; k < 4; k++) hut.add(pole([x - Math.cos(k * 0.785) * 0.14, 0.17 - Math.sin(k * 0.785) * 0.14, 0.34], [x + Math.cos(k * 0.785) * 0.14, 0.17 + Math.sin(k * 0.785) * 0.14, 0.34], 0.011), red);
  }
  for (let k = 0; k < 4; k++) hut.with(kit.bush(0.05, "leaf", { dots: k % 2 ? gold : red, dotCount: 6 }), [-0.33 + k * 0.06, 0.5, 0.42]);
  const [spin, size] = [0.36, 1.16];
  scene.put(hut, H, { yaw: spin, size });
  const onHut = (x: number, y: number, z: number): Vec3 => [H[0] + (x * Math.cos(spin) + z * Math.sin(spin)) * size, H[1] + y * size, H[2] + (z * Math.cos(spin) - x * Math.sin(spin)) * size];
  const hinge = scene.part({ pivot: onHut(0.13, 0.55, 0.36) });
  scene.put(new Thing().add(box(0.26, 0.55, 0.36, 0.135, 0.255, 0.014), (_x, y) => ({ mat: cream, tone: Math.abs(y - 0.55) < 0.012 ? 0.7 : 1 })).add(sphere(0.36, 0.53, 0.38, 0.016), brass), H, { yaw: spin, size, part: hinge });
  const puffs = scene.burst({ at: onHut(-0.42, 1.55, -0.1), count: 34, mat: [kit.mat("smoke"), white], r: 0.09, speed: 0.55, gravity: -0.35, seconds: 3.4, spread: 0.35, wide: 0.05 });

  // ── the shepherd, who has nothing to do ──
  const S: Vec3 = [-1.42, 0, 0.52];
  scene.put(new Thing().add(tipped(cylinder(0, 0.17, 0, 0.17, 0.3, 0.04), [0, 0.17, 0], [0, 0, 1], Math.PI / 2), (x, y, z, nx) => ({ mat: gold, tone: Math.abs(nx) > 0.7 ? 0.78 + 0.2 * fract(flat(y - 0.17, z) / 0.045) : 0.88 + 0.2 * noise(x * 30, y * 12, z * 12) })), S, { yaw: 0.3 });
  const naps = scene.part({ pivot: [S[0], 0.33, S[2]], axis: [Math.cos(0.3), 0, -Math.sin(0.3)], swing: 0.03, beats: 5 });
  scene.put(person(kit, { coat: "pine", legs: dark, skin, hat: "none", sits: true }).add(cylinder(0, 0.29, 0.01, 0.1, 0.014, 0.01), { mat: wood, tone: 1.2 }).add(ellipsoid(0, 0.305, -0.005, 0.062, 0.045, 0.062), { mat: wood, tone: 1.3 }), [S[0], 0.31, S[2] + 0.02], { yaw: 0.3, size: 1.35, part: naps });
  scene.add(melted(0.01, pole([S[0] + 0.26, 0, S[2] + 0.18], [S[0] + 0.2, 0.86, S[2] + 0.08], 0.017), pole([S[0] + 0.2, 0.86, S[2] + 0.08], [S[0] + 0.12, 0.96, S[2] + 0.08], 0.017), pole([S[0] + 0.12, 0.96, S[2] + 0.08], [S[0] + 0.05, 0.88, S[2] + 0.08], 0.017)), wood);
  // What he dreams of: sheep over a fence, one after the other.
  const B: Vec3 = [S[0] + 0.12, 1.84, S[2] - 0.1];
  const bubble = scene.part({ pivot: [B[0], B[1], B[2]], away: true });
  scene.put(cloud(kit, 1.7, 4), [B[0], B[1] - 0.32, B[2] - 0.16], { part: bubble });
  for (const [x, y, r] of [[-0.14, -0.52, 0.065], [-0.1, -0.74, 0.042]]) scene.add(sphere(B[0] + x, B[1] + y, B[2], r), puff, { part: bubble, shadow: false });
  const seen: Vec3 = [Math.sin(-0.24) * 0.62, 0.16, Math.cos(-0.24) * 0.62];
  picture(scene, ["b   b", "bbbbb", "b   b", "bbbbb", "b   b"], [B[0] + seen[0], B[1] - 0.1 + seen[1], B[2] + seen[2]], { b: wood }, { size: 0.044, part: bubble });
  const counted = scene.part({ pivot: B, away: true });
  picture(scene, [" wwwww  ", "wwwwwwbb", "wwwwwwb ", " b  b   "], [B[0] + seen[0] * 1.15, B[1] - 0.04 + seen[1], B[2] + seen[2] * 1.15], { w: heather, b: coal }, { size: 0.044, part: counted });

  // ── the gate, a sign, and somebody behind the wall ──
  const G: Vec3 = [1.2, 0, -1.02];
  scene.add(together(pole([G[0], 0, G[2]], [G[0], 0.56, G[2]], 0.04), pole([1.96, 0, G[2]], [1.96, 0.56, G[2]], 0.04)), wood);
  const gate = scene.part({ pivot: [G[0], 0, G[2]] });
  scene.add(together(...[0.12, 0.24, 0.36, 0.46].map((y) => box(G[0] + 0.37, y, G[2], 0.35, 0.018, 0.014)), pole([G[0] + 0.04, 0.12, G[2]], [G[0] + 0.7, 0.46, G[2]], 0.016), box(G[0] + 0.71, 0.29, G[2], 0.018, 0.2, 0.016)), { mat: wood, tone: 1.25 }, { part: gate });
  const N: Vec3 = [-2.78, 0, 1.62];
  scene.add(pole([N[0], 0, N[2]], [N[0], 0.72, N[2]], 0.024), iron);
  const flips = scene.part({ pivot: [N[0], 0.84, N[2]] });
  const sign = (x: number, y: number) => Math.max(Math.abs(x - N[0]) * 0.87 + (y - 0.92) * 0.5 - 0.17, 0.62 - y);
  scene.add(shape((x, y, z) => Math.max(sign(x, y), Math.abs(z - N[2]) - 0.022), [N[0], 0.9, N[2]], 0.5), (x, y) => ({ mat: sign(x, y) > -0.05 ? red : wool, tone: 1.05 }), { part: flips });
  picture(scene, [" bbbb ", "bbbbbb", " bbbb ", " b  b "], [N[0], 0.76, N[2] + 0.04], { b: black }, { size: 0.042, part: flips });
  const F: Vec3 = [2.72, fell(2.72, -1.18) - 0.32, -1.2];
  const fox = scene.part({ pivot: F, shown: [0, 0.42, 0] });
  scene.put(
    new Thing()
      .add(melted(0.03, ellipsoid(0, 0.36, 0, 0.12, 0.105, 0.105), ellipsoid(0, 0.33, 0.12, 0.045, 0.04, 0.08), ellipsoid(0, 0.14, -0.02, 0.1, 0.17, 0.1)), (x, y, z) => ({ mat: (z > 0.07 && y < 0.345) || (y < 0.26 && z > 0.02 && Math.abs(x) < 0.06) ? wool : rust, tone: 1 }))
      .add(together(...[-1, 1].map((s) => cone(s * 0.075, 0.48, -0.01, 0.045, 0.004, 0.07))), (_x, y) => ({ mat: y > 0.51 ? black : rust, tone: 1 }))
      .add(together(sphere(0, 0.345, 0.2, 0.02), sphere(-0.05, 0.385, 0.092, 0.016), sphere(0.05, 0.385, 0.092, 0.016)), black),
    F, { yaw: -0.3, size: 1.2, part: fox });

  // ── a kite over the fell ──
  const K: Vec3 = [2.35, 2.0, -1.5];
  const flies = scene.part({ pivot: [2.35, 1.0, -1.5], axis: [0, 0, 1], swing: 0.09, beats: 4 });
  scene.add(shape((x, y, z) => Math.max((Math.abs(x - K[0]) + Math.abs(y - K[1]) * 0.72 - 0.25) * 0.75, Math.abs(z - K[2]) - 0.018), K, 0.4), (x, y) => ({ mat: x > K[0] === y > K[1] ? red : gold, tone: 1.1 }), { part: flies });
  for (let k = 0; k < 8; k++) scene.disc({ at: [K[0] + Math.sin(k * 0.9) * 0.05, K[1] - 0.4 - k * 0.075, K[2]], faces: [0, 0, 1], r: k % 2 ? 0.034 : 0.018, mat: k % 2 ? teal : white, moves: DISC.part + flies });
  scene.add(pole([K[0] + 0.02, K[1] - 0.95, K[2]], [2.2, fell(2.2, -1.4) + 0.05, -1.4], 0.009), white, { shadow: false });

  // ── the dog ──
  const field = { from: [-1.0, 0, -0.62] as Vec3, to: [3.1, 0, 1.95] as Vec3 };
  const collie = running(scene, kit, dogOf(kit, { coat: coal, marks: wool, pattern: "bib", ears: "down", tail: "flag", legs: 0.19, collar: red }), [-0.72, 0, 1.12], { yaw: 0.55, size: 1.3, ...field, speed: 2.3, strolls: 45, leap: 0.9 });

  // ── the flock ──
  type Dress = "plain" | "black" | "jumper" | "ram" | "lamb";
  const sheep = (home: Vec3, yaw: number, dress: Dress, start: number) => {
    const small = dress === "lamb" ? 0.68 : dress === "ram" ? 1.2 : 1;
    const [fleece, face] = [dress === "black" ? coal : wool, dress === "lamb" ? cream : coal];
    const way: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
    const who = scene.follower({ home, front: way, ...field, speed: 1.9 + 0.3 * fract(start), shy: { near: 1.05, of: collie.who } });
    const s = small * 1.16;
    const at = (x: number, y: number, z: number): Vec3 => [home[0] + (x * Math.cos(yaw) + z * Math.sin(yaw)) * s, y * s, home[2] + (z * Math.cos(yaw) - x * Math.sin(yaw)) * s];
    const body = new Thing().add(together(...[-1, 1].flatMap((x) => [-1, 1].map((z) => pole([x * 0.085, 0.16, z * 0.12], [x * 0.085, 0.01, z * 0.125], 0.03)))), face).with(shadeOn(kit, 0.19, 0.26));
    const coat = uneven(melted(0.05, ellipsoid(0, 0.265, 0, 0.17, 0.155, 0.235), sphere(0, 0.29, 0.13, 0.13)), 0.024, 15, start);
    if (dress === "ram") body.add(ellipsoid(0, 0.25, 0, 0.115, 0.105, 0.2), bare);
    else body.add(coat, (_x, y, z) => (dress === "jumper" && z > -0.12 && z < 0.16 ? { mat: [red, gold, teal][Math.floor(fract((z + 1) / 0.21) * 3)], tone: 1.05 } : { mat: fleece, tone: 0.92 + 0.35 * (y - 0.2) }));
    const part = scene.part({ pivot: at(0, 0.1, 0), axis: way, swing: 0.1, start, with: { who, pace: TAU / (0.42 * small) } });
    scene.put(body, home, { yaw, size: s, part });
    const fleeceOn = dress === "ram" ? scene.part({ pivot: at(0, 0.1, 0), axis: way, swing: 0.1, start, with: { who, pace: TAU / (0.42 * small) } }) : null;
    if (fleeceOn) scene.put(new Thing().add(coat, (_x, y) => ({ mat: fleece, tone: 0.92 + 0.35 * (y - 0.2) })), home, { yaw, size: s, part: fleeceOn });
    const head = new Thing()
      .add(melted(0.02, ellipsoid(0, 0, 0.05, 0.062, 0.07, 0.075), ellipsoid(0, -0.035, 0.11, 0.042, 0.045, 0.055)), face)
      .add(together(...[-1, 1].map((k) => tipped(ellipsoid(k * 0.09, 0.02, 0.02, 0.046, 0.017, 0.026), [k * 0.06, 0.02, 0.02], [0, 0, 1], -k * 0.3))), face)
      .add(uneven(sphere(0, 0.065, 0.005, 0.062), 0.016, 18), fleece);
    for (const k of [-1, 1]) head.disc({ at: [k * 0.052, 0.02, 0.112], faces: [k * 0.5, 0.2, 1], r: 0.013, mat: face === coal ? white : black, light: [1, 1, 0, 0] });
    if (dress === "ram") for (const k of [-1, 1]) head.add(melted(0.01, pole([k * 0.05, 0.075, 0.0], [k * 0.13, 0.08, -0.035], 0.03), pole([k * 0.13, 0.08, -0.035], [k * 0.155, 0.0, 0.0], 0.028), pole([k * 0.155, 0.0, 0.0], [k * 0.135, -0.03, 0.06], 0.022, 0.014)), { mat: cream, tone: 0.8 });
    if (dress === "black") head.add(sphere(0, -0.085, 0.045, 0.034), brass);
    const nods = scene.part({ pivot: at(0, 0.33, 0.21), axis: [way[2], 0, -way[0]], swing: 0.52, beats: 1 + (Math.round(start) % 3), start, with: { who } });
    scene.put(head, at(0, 0.36, 0.25), { yaw, size: s, part: nods });
    return { who, part, fleeceOn, at };
  };
  const ram = sheep([0.55, 0, 0.1], 0.75, "ram", 1.1);
  const jumper = sheep([1.35, 0, 1.12], -0.9, "jumper", 2.3);
  const bell = sheep([2.35, 0, 0.35], -1.9, "black", 3.7);
  const lamb = sheep([0.45, 0, 1.55], 1.9, "lamb", 4.4);
  sheep([1.55, 0, -0.25], 2.3, "plain", 0.3);
  sheep([2.75, 0, 1.2], -0.5, "plain", 5.2);
  sheep([0.95, 0, 0.72], -2.3, "plain", 2.9);

  // ── what a touch does ──
  const notes = (at: Vec3, mat: number, who?: number) => burstOf(scene, { speed: 0.8, gravity: -0.1, seconds: 2.2, whole: true, ...(who !== undefined && { who, at }) }, pictures(NOTE, { x: mat }, [0, 1, 2].map((k) => ({ at: [at[0] + (k - 1) * 0.24, at[1], at[2] + 0.1] as Vec3, way: [(k - 1) * 0.4, 0.9, 0] as Vec3, start: 0.2 * k }))));
  const bark = notes([-0.72, 1.05, 1.25], white, collie.who);
  const ding = notes(bell.at(0, 0.62, 0.2), gold, bell.who);
  const clip = scene.burst({ at: ram.at(0, 0.32, 0.1), who: ram.who, count: 90, mat: [wool, white], r: 0.05, speed: 1.05, gravity: 1.7, seconds: 1.9, spread: 1.5, wide: 0.16 });
  scene.spot("Shear the ram", { who: ram.who, at: ram.at(0, 0.3, 0) }, 0.34, act.go(ram.fleeceOn!, 9, { move: [0, -60, 0] }), act.burst(clip), act.hop({ who: ram.who }, 0.45, 0.18, { after: 0.1 }), act.swing({ who: ram.who }, 1.2, { turn: 0.4, after: 0.6 }));
  scene.spot("Let the lamb bounce", { who: lamb.who, at: lamb.at(0, 0.3, 0) }, 0.28, ...[0, 0.42, 0.84].map((after) => act.hop({ who: lamb.who }, 0.4, 0.32, { after })), act.spin({ who: lamb.who }, 0.7, 1, { move: [0, 0.5, 0], after: 1.3 }));
  scene.spot("Ring the black sheep's bell", { who: bell.who, at: bell.at(0, 0.35, 0.1) }, 0.34, act.swing({ who: bell.who }, 1.3, { turn: 0.45 }), act.burst(ding, 0.1));
  scene.spot("Twirl the sheep in the jumper", { who: jumper.who, at: jumper.at(0, 0.32, 0) }, 0.34, act.spin({ who: jumper.who }, 1.5, 2, { move: [0, 0.2, 0] }));
  scene.spot("Ask the dog to bark", { who: collie.who, at: [-0.68, 0.45, 1.18] }, 0.36, act.hop(collie.head, 0.24, 0.03, { turn: -0.24 }), act.hop(collie.head, 0.24, 0.03, { turn: -0.24, after: 0.34 }), act.hop({ who: collie.who }, 0.35, 0.12, { after: 0.1 }), act.burst(bark));
  scene.spot("Look into the shepherd's dream", [S[0], 0.66, S[2]], 0.36, act.go(bubble, 6, { move: [0, 0.02, 0] }), ...[0.5, 2.1, 3.7].flatMap((after) => [act.pass(counted, 1.6, [0.52, 0, 0.13], after), act.bow(counted, 0.9, [0, 0.27, 0], after + 0.35)]), act.bow(naps, 6, [0, 0, 0]));
  scene.spot("Open or close the gate", [G[0] + 0.38, 0.3, G[2]], 0.42, act.flip(gate, 1.1, { turn: -1.05 }));
  scene.spot("Call the fox out", [F[0], 0.45, F[2] + 0.1], 0.3, act.go(fox, 3.2, { move: [0, 0.42, 0] }), act.swing(fox, 1.3, { turn: 0.45, after: 1.1 }));
  scene.spot("Loop the kite", K, 0.36, act.spin(flies, 1.8, 1), act.bow(flies, 1.8, [0, 0.12, 0]));
  scene.spot("Shake the rowan tree", [T[0] + 0.55, T[1] + 0.85, T[2]], 0.4, act.swing(rowan, 1.5, { turn: 0.12 }), act.burst(scene.burst({ at: [T[0] + 0.55, T[1] + 0.72, T[2] + 0.15], count: 46, mat: [red, kit.mat("pine")], r: 0.026, speed: 0.6, gravity: 2.2, seconds: 1.5, spread: 1.4, wide: 0.3 })));
  scene.spot("Light the stove in the hut", onHut(-0.1, 0.8, 0.3), 0.55, act.go(hinge, 3.4, { turn: -1.9 }), act.burst(puffs, 0.3));
  scene.spot("Spin the sheep sign", [N[0], 0.84, N[2]], 0.3, act.spin(flips, 1.8, 3));
  return scene;
}

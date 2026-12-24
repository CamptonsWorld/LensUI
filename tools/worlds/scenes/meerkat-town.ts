import { burstOf } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, clamp, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, tipped, together, type Vec3 } from "../shapes";

/** Half the length of the hill, its back, and the plane where it is cut open. */
const [W, BACK, CUT] = [2.25, -1.02, 0.92];

/** The rooms below: the middle, half the width and half the height of each. */
const ROOMS: { at: [number, number]; w: number; h: number }[] = [
  { at: [-1.4, 0.3], w: 0.52, h: 0.33 },
  { at: [0.02, 0.24], w: 0.6, h: 0.36 },
  { at: [1.43, 0.3], w: 0.52, h: 0.33 },
];
/** The way out of each hole, x and z. */
const HOLES: [number, number][] = [[-1.62, 0.32], [-0.78, 0.24], [0.36, 0.34], [1.12, 0.06], [1.78, 0.34]];

export function meerkatTown(): Scene {
  const scene = new Scene("meerkat-town", "Meerkat town", { rock: "#A8806A", grass: "#A9AE55", wall: "#F0C68C", roof: "#E08B3E", wood: "#8A5638", water: "#6FB7D6", light: "#FFCB62", pine: "#5C7A3E", cloth: "#D9543F", bloom: "#EE9FA6", metal: "#8C94A6", snow: "#FFF6E6" });
  scene.about = "A family of meerkats stands guard up top, while the pups have school in the burrow underneath.";
  scene.words = "meerkat meerkats africa savanna savannah burrow tunnel giraffe eagle acacia desert sunset animals family watching school";
  scene.view = { yaw: 0.2, pitch: 0.24, distance: 17, target: [0, 1.0, 0] };
  scene.headroom = 0.08;
  scene.light = "dusk";
  scene.key = [-0.52, 0.6, 0.62];
  scene.lampColour = "#FFDC9C";
  scene.sky = skyLike("soft-peach-mist", { stops: ["#B4456A", "#E4684F", "#F6954A", "#FCC55E", "#FFE9A6"], brightness: 1 });
  const kit = new Kit(scene, 404);
  const [white, black, wood, dark, leaf, red, brass] = [kit.mat("white"), kit.mat("black"), kit.mat("wood"), kit.mat("dark"), kit.mat("leaf"), kit.mat("cloth"), kit.mat("brass")];
  const sand = kit.mat("dune", { surface: "wall", gain: 0.98, grain: 0.08 });
  const earth = kit.mat("earth", { surface: "roof", gain: 0.78, grain: 0.12 });
  const deep = kit.mat("deep", { surface: "wood", gain: 0.92, grain: 0.12 });
  const cave = kit.mat("cave", { surface: "wood", gain: 1, glow: 0.2, grain: 0.1 });
  const straw = kit.mat("straw", { surface: "light", gain: 0.82, grain: 0.14 });
  const fur = kit.mat("fur", { surface: "wall", gain: 0.84, glow: 0.2, grain: 0.06 });
  const belly = kit.mat("belly", { surface: "snow", gain: 0.94, glow: 0.24, grain: 0.04 });
  const spots = kit.mat("spots", { surface: "wood", gain: 1.02, grain: 0.05 });
  const hide = kit.mat("hide", { surface: "light", gain: 0.9, grain: 0.05 });
  const stone = kit.mat("stone");
  const sun = kit.mat("sun", { surface: "light", gain: 1.12, glow: 0.9, grain: 0, soft: true });

  // ── the hill, cut open in front ──
  const land = (x: number, z: number) => 0.92 + 0.22 * Math.exp(-(((x + 0.15) / 0.6) ** 2) - ((z + 0.1) / 0.6) ** 2) + 0.05 * noise(x * 1.7, 2, z * 1.7) + HOLES.reduce((sum, [a, b]) => sum + 0.07 * Math.exp(-(((flat(x - a, z - b) - 0.15) / 0.06) ** 2)), 0);
  const edge = (y: number, z: number) => W + 0.07 * noise(1, y * 3, z * 2.4) - 0.22 * Math.max(0, 0.35 - y) - 0.14 * Math.max(0, -z - 0.5);
  const under = (x: number) => -0.26 + 0.07 * noise(x * 1.6, 1, 4) + 0.24 * Math.max(0, Math.abs(x) - 1.6);
  const room = (x: number, y: number, z: number) => Math.max(CUT - 0.4 - z, ...[Math.min(...ROOMS.map(({ at, w, h }) => (flat((x - at[0]) / w, (y - at[1]) / h) - 1) * h), ...[[-1.0, 0.16, -0.45, 0.1], [0.5, 0.1, 1.05, 0.16]].map(([a, b, c, d]) => { const u = clamp((x - a) / (c - a), 0, 1); return flat(x - mix(a, c, u), y - mix(b, d, u)) - 0.12; }))]);
  const well = (x: number, y: number, z: number) => Math.min(...HOLES.map(([a, b]) => Math.max(flat(x - a, z - b) - 0.118, 0.42 - y)));
  scene.add(shape((x, y, z) => Math.max((y - land(x, z)) * 0.82, Math.abs(x) - edge(y, z), z - CUT, BACK - 0.06 * noise(x * 2, y * 2, 1) - z, under(x) - y, -room(x, y, z), -well(x, y, z)) * 0.9, [0, 0.6, 0], 2.7), (x, y, z, _nx, ny, nz) => {
    if (nz < -0.6 && z < BACK + 0.1) return null;
    const depth = land(x, z) - y;
    if (room(x, y, z) < 0.02 && z < CUT - 0.01) return { mat: cave, tone: ny > 0.4 ? 1.35 : 0.95 + 0.25 * clamp((z - CUT + 0.4) / 0.4, 0, 1) };
    if (well(x, y, z) < 0.02 && depth > 0.05) return { mat: dark, tone: 0.7 };
    if (depth < 0.06) return { mat: sand, tone: 1.02 };
    const layer = depth + 0.03 * Math.sin(x * 3.1) + 0.02 * noise(x * 6, y * 6, 2);
    if (layer < 0.17) return { mat: sand, tone: 0.84 };
    if (layer < 0.2) return { mat: earth, tone: 0.82 };
    return layer < 0.56 ? { mat: earth, tone: 1 + 0.1 * noise(x * 5, y * 9, 1) } : { mat: deep, tone: layer < 0.6 ? 0.76 : 1 };
  });
  // Stones and an old shell in the cut.
  for (const [x, y, r] of [[-0.72, 0.62, 0.05], [-2.05, 0.3, 0.06], [0.76, 0.66, 0.05], [2.06, 0.62, 0.055], [-0.74, -0.12, 0.06], [0.76, -0.1, 0.05], [-1.98, 0.7, 0.035]]) scene.add(ellipsoid(x, y, CUT - 0.01, r * 1.25, r * 0.85, 0.03), { mat: stone, tone: 1.15 });
  for (let k = 0; k < 42; k++) {
    const a = k * 0.36;
    scene.disc({ at: [-0.72 + 0.0055 * a * Math.cos(a), 0.4 + 0.0055 * a * Math.sin(a), CUT + 0.006], faces: [0, 0, 1], r: 0.0115, mat: belly, tone: 0.86, light: [0.9, 0.7, 0, 0] });
  }

  // ── grass, an acacia, a giraffe, a hill of termites ──
  const open = (x: number, z: number) => Math.min(...HOLES.map(([a, b]) => flat(x - a, z - b))) > 0.25 && Math.abs(x) < W - 0.12;
  kit.tufts(150, [2.1, 0.84], land, open, { mat: straw, flowers: [straw, white], tall: 0.15 });
  const trunk = (from: Vec3, to: Vec3, a: number, b: number) => pole(from, to, a, b);
  const T: Vec3 = [-1.78, land(-1.78, -0.62), -0.62];
  scene.add(melted(0.04, trunk([T[0], T[1] - 0.05, T[2]], [T[0] + 0.1, T[1] + 0.55, T[2]], 0.06, 0.042), trunk([T[0] + 0.1, T[1] + 0.52, T[2]], [T[0] - 0.2, T[1] + 1.02, T[2] + 0.05], 0.036, 0.02), trunk([T[0] + 0.1, T[1] + 0.52, T[2]], [T[0] + 0.42, T[1] + 1.05, T[2] - 0.05], 0.036, 0.02), trunk([T[0] + 0.06, T[1] + 0.6, T[2]], [T[0] + 0.12, T[1] + 1.05, T[2] + 0.2], 0.03, 0.018)), { mat: wood, tone: 1.1 });
  const crown = scene.part({ pivot: [T[0] + 0.1, T[1] + 0.5, T[2]], axis: [0, 0, 1], swing: 0.012, beats: 3 });
  scene.add(melted(0.05, ...[[-0.24, 1.08, 0.04, 0.34], [0.42, 1.12, -0.05, 0.38], [0.1, 1.2, 0.16, 0.36], [0.08, 1.16, -0.22, 0.32]].map(([dx, dy, dz, r]) => ellipsoid(T[0] + dx, T[1] + dy, T[2] + dz, r, 0.085, r * 0.8))), (x, y, z, _nx, ny) => ({ mat: leaf, tone: (ny > 0.2 ? 1.2 : 0.8) + 0.14 * noise(x * 14, y * 14, z * 14) }), { part: crown });
  const G: Vec3 = [-0.86, land(-0.86, -0.78), -0.78];
  const patch = (x: number, y: number, z: number): Paint => {
    const n = noise(x * 8.5 + 3, y * 7.5, z * 8.5);
    return { mat: Math.abs(n) > 0.11 && y > G[1] + 0.42 ? spots : hide, tone: 1.02 };
  };
  scene.add(melted(0.05, ellipsoid(G[0] - 0.02, G[1] + 0.86, G[2], 0.27, 0.17, 0.15), pole([G[0] + 0.17, G[1] + 0.92, G[2]], [G[0] + 0.33, G[1] + 1.52, G[2] + 0.12], 0.115, 0.062), ...[[-0.2, 0.08], [-0.17, -0.09], [0.16, 0.08], [0.2, -0.08]].map(([dx, dz]) => pole([G[0] + dx, G[1] + 0.8, G[2] + dz], [G[0] + dx, G[1] + 0.01, G[2] + dz], 0.05, 0.03))), (x, y, z) => patch(x, y, z));
  scene.add(melted(0.02, pole([G[0] - 0.27, G[1] + 0.92, G[2]], [G[0] - 0.38, G[1] + 0.56, G[2]], 0.017, 0.014), sphere(G[0] - 0.385, G[1] + 0.53, G[2], 0.03)), { mat: spots, tone: 0.9 });
  const NECK: Vec3 = [G[0] + 0.335, G[1] + 1.53, G[2] + 0.125];
  const tall = scene.part({ pivot: NECK, axis: [0, 0, 1], swing: 0.06, beats: 2, watch: { front: [0.25, -0.05, 0.96], most: 0.7 } });
  const muzzle = new Thing()
    .add(melted(0.04, ellipsoid(0, 0.055, 0, 0.082, 0.085, 0.095), ellipsoid(0, 0.02, 0.15, 0.052, 0.05, 0.095)), (x, y, z) => ({ mat: z > 0.19 ? belly : Math.abs(noise(x * 13, y * 13, z * 13)) > 0.2 && z < 0.08 ? spots : hide, tone: 1.05 }))
    .add(together(...[-1, 1].flatMap((s) => [pole([s * 0.035, 0.12, -0.02], [s * 0.045, 0.205, -0.03], 0.015), sphere(s * 0.045, 0.21, -0.03, 0.022)])), (_x, y) => ({ mat: y > 0.19 ? dark : hide, tone: 1 }))
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.12, 0.085, -0.02, 0.055, 0.026, 0.018))), { mat: hide, tone: 0.95 });
  for (const s of [-1, 1]) {
    for (const dy of [0, 0.018]) muzzle.disc({ at: [s * 0.066, 0.075 + dy, 0.082], faces: [s * 0.55, 0.1, 1], r: 0.0175, mat: black, light: [1, 0.8, 0, 0] });
    muzzle.disc({ at: [s * 0.064, 0.098, 0.089], faces: [s * 0.4, 0.1, 1], r: 0.0085, mat: white, light: [1, 0.8, 0, 0] });
    muzzle.disc({ at: [s * 0.022, 0.03, 0.246], faces: [0, 0.1, 1], r: 0.0115, mat: dark, light: [1, 0.8, 0, 0] });
  }
  scene.put(muzzle, NECK, { yaw: 0.25, size: 1.15, part: tall });
  // The sun, as low as it goes.
  const SUN: Vec3 = [0.3, 1.72, BACK - 0.4];
  scene.add(tipped(cylinder(SUN[0], SUN[1], SUN[2], 0.66, 0.02, 0.01), SUN, [1, 0, 0], Math.PI / 2), (_x, _y, _z, _nx, _ny, nz) => (nz < 0.5 ? null : { mat: sun, tone: 1 }), { shadow: false });
  const M: Vec3 = [1.9, land(1.9, -0.5), -0.5];
  scene.add(melted(0.06, ...[[0, 0, 0.17, 0.85], [-0.14, 0.05, 0.11, 0.5], [0.13, 0.08, 0.1, 0.62], [0.02, 0.16, 0.12, 0.42]].map(([dx, dz, r, h]) => pole([M[0] + dx, M[1] - 0.05, M[2] + dz], [M[0] + dx * 0.7, M[1] + h, M[2] + dz * 0.6], r, r * 0.34))), (x, y, z) => ({ mat: earth, tone: 1.08 + 0.16 * noise(x * 9, y * 14, z * 9) }));
  for (const [dx, y] of [[-0.05, 0.3], [0.06, 0.52], [-0.02, 0.68]]) scene.disc({ at: [M[0] + dx, M[1] + y, M[2] + 0.24 - y * 0.2], faces: [0, 0.2, 1], r: 0.024, mat: dark, light: [0.8, 0.7, 0, 0] });

  // ── the people of the town ──
  const kat = (o: { arm?: "up" | "down" } = {}) => {
    const body = new Thing()
      .add(melted(0.04, ellipsoid(0, 0.15, 0, 0.09, 0.155, 0.082), ellipsoid(0, 0.31, 0.004, 0.066, 0.11, 0.062)), (x, y, z) => ({ mat: z > 0.028 && Math.abs(x) < 0.062 - 0.03 * Math.abs(y - 0.2) ? belly : fur, tone: z < -0.03 && fract(y / 0.07) < 0.35 ? 0.8 : 1.02 }))
      .add(melted(0.015, pole([-0.066, 0.345, 0.02], [-0.046, 0.215, 0.078], 0.024, 0.018), pole([0.066, 0.345, 0.02], o.arm === "up" ? [0.17, 0.42, 0.06] : [0.046, 0.215, 0.078], 0.024, 0.018)), { mat: fur, tone: 0.86 })
      .add(together(ellipsoid(-0.055, 0.022, 0.06, 0.036, 0.022, 0.062), ellipsoid(0.055, 0.022, 0.06, 0.036, 0.022, 0.062)), { mat: fur, tone: 0.9 })
      .add(melted(0.01, pole([0, 0.06, -0.06], [0.1, 0.025, -0.16], 0.026, 0.02), pole([0.1, 0.025, -0.16], [0.24, 0.03, -0.17], 0.02, 0.013)), (x) => ({ mat: x > 0.19 ? dark : fur, tone: 0.95 }));
    const head = new Thing()
      .add(melted(0.022, ellipsoid(0, 0.055, 0.0, 0.078, 0.066, 0.076), ellipsoid(0, 0.036, 0.076, 0.036, 0.03, 0.05)), (x, y, z) => ({ mat: z > 0.05 && y < 0.05 && Math.abs(x) < 0.05 ? belly : fur, tone: 1.05 }))
      .add(together(ellipsoid(-0.076, 0.062, -0.012, 0.018, 0.026, 0.02), ellipsoid(0.076, 0.062, -0.012, 0.018, 0.026, 0.02)), { mat: dark, tone: 0.95 });
    for (const s of [-1, 1]) {
      for (const [dx, dy, r] of [[0, 0, 0.0205], [0.009, -0.007, 0.0175], [-0.004, 0.007, 0.0175]]) head.disc({ at: [s * (0.034 + dx), 0.07 + dy, 0.074 - 0.24 * dx], faces: [s * 0.4, 0.15, 1], r, mat: dark, light: [1, 0.8, 0, 0] });
      head.disc({ at: [s * 0.032, 0.073, 0.082], faces: [s * 0.3, 0.1, 1], r: 0.0105, mat: black, light: [1, 0.8, 0, 0] });
      head.disc({ at: [s * 0.032 - 0.003, 0.079, 0.086], faces: [0, 0.1, 1], r: 0.0062, mat: white, light: [1, 0.9, 0, 0] });
    }
    for (const dx of [-0.006, 0.006]) head.disc({ at: [dx, 0.043, 0.128], faces: [0, 0.2, 1], r: 0.0125, mat: black, light: [1, 0.8, 0, 0] });
    return { body, head, neck: [0, 0.405, 0.004] as Vec3 };
  };
  const FRONT: Vec3 = [Math.sin(0.2), 0, Math.cos(0.2)];
  const heads: number[] = [];
  /** One that stands: its head looks at you, its body stays. */
  const stands = (at: Vec3, yaw: number, size: number, o: Parameters<typeof kat>[0] = {}) => {
    const k = kat(o);
    const c = [Math.sin(yaw), Math.cos(yaw)];
    const pivot: Vec3 = [at[0] + c[0] * k.neck[2] * size, at[1] + k.neck[1] * size, at[2] + c[1] * k.neck[2] * size];
    const part = scene.part({ pivot, axis: [c[0], 0, c[1]], swing: 0.06, beats: 3 + (heads.length % 2), start: heads.length * 1.3, watch: { front: [c[0], 0, c[1]], most: 0.8 } });
    scene.put(k.body, at, { yaw, size });
    scene.put(k.head, pivot, { yaw, size: size * 1.06, part });
    heads.push(part);
    return part;
  };
  // Those in the holes turn as a whole, and are gone when somebody calls.
  const watchers = HOLES.map(([x, z], k) => {
    const y = land(x, z) - 0.33;
    const part = scene.part({ pivot: [x, y + 0.36, z], axis: [0, 1, 0], swing: 0.12, beats: 2 + (k % 3), start: k * 1.4, watch: { front: FRONT, most: 0.42 } });
    const it = kat();
    scene.put(new Thing().with(it.body, [0, 0, 0]).with(it.head, it.neck, 0, 1.06), [x, y, z], { yaw: 0.2, size: 1.28 + 0.1 * (k % 2), part });
    return part;
  });
  // The lookout on a dead tree, and a mother with her youngest.
  const B: Vec3 = [0.74, land(0.74, -0.36), -0.36];
  scene.add(melted(0.03, pole([B[0] + 0.12, B[1] - 0.05, B[2]], [B[0] + 0.05, B[1] + 0.52, B[2]], 0.06, 0.045), pole([B[0] + 0.05, B[1] + 0.5, B[2]], [B[0] - 0.14, B[1] + 0.74, B[2] + 0.02], 0.045, 0.035), pole([B[0] + 0.07, B[1] + 0.36, B[2]], [B[0] + 0.4, B[1] + 0.82, B[2] - 0.05], 0.034, 0.014), pole([B[0] + 0.28, B[1] + 0.62, B[2] - 0.03], [B[0] + 0.42, B[1] + 0.6, B[2]], 0.018, 0.01)), (x, y) => ({ mat: wood, tone: 1.1 + 0.2 * noise(x * 20, y * 5, 1) }));
  const lookout = stands([B[0] - 0.13, B[1] + 0.765, B[2] + 0.02], 0.2, 1.3, { arm: "up" });
  stands([-0.2, land(-0.2, 0.42), 0.42], 0.05, 1.12);
  const child = kat();
  scene.put(new Thing().with(child.body, [0, 0, 0]).with(child.head, child.neck, -0.5, 1.12), [0.02, land(0.02, 0.5), 0.5], { yaw: -0.25, size: 0.74 });

  // ── below: beds, a school, and what there is for supper ──
  const floor = (k: number) => ROOMS[k].at[1] - ROOMS[k].h + 0.015;
  const pups = scene.part({ pivot: [-1.42, floor(0), 0.7], axis: [0, 1, 0], move: [0, 0.012, 0], beats: 4 });
  for (const [x, m] of [[-1.62, red], [-1.4, kit.mat("water")], [-1.18, leaf]] as const) {
    scene.add(box(x, floor(0) + 0.045, 0.7, 0.092, 0.05, 0.16, 0.015), { mat: wood, tone: 1.35 });
    scene.add(ellipsoid(x, floor(0) + 0.1, 0.76, 0.084, 0.055, 0.12), (_x, _y, z) => ({ mat: m, tone: fract(z / 0.05) < 0.3 ? 0.75 : 1.05 }), { part: pups });
    const it = kat();
    scene.put(it.head, [x, floor(0) + 0.125, 0.6], { yaw: 0.2, size: 0.92 });
  }
  const S = { x: 0.02, y: floor(1) };
  scene.add(box(S.x + 0.14, S.y + 0.47, CUT - 0.37, 0.17, 0.115, 0.015, 0.006), (x, y) => ({ mat: Math.abs(x - S.x - 0.14) > 0.152 || Math.abs(y - S.y - 0.47) > 0.098 ? brass : dark, tone: 1 }));
  for (const [row, j] of ["#...........#", "##....#....##", ".###.###.###.", "..#########..", "....#####....", ".....###....."].map((r, i) => [r, i] as const)) [...row].forEach((c, i) => c === "#" && scene.disc({ at: [S.x + 0.14 + (i - 6) * 0.0185, S.y + 0.515 - j * 0.0185, CUT - 0.35], faces: [0, 0, 1], r: 0.0135, mat: white, light: [1, 0.8, 0, 0] }));
  const teacher = scene.part({ pivot: [S.x - 0.33, S.y + 0.3, 0.64], axis: [0, 0, 1], swing: 0.05, beats: 5 });
  scene.put(new Thing().with(kat({ arm: "up" }).body, [0, 0, 0]).with(kat().head, [0, 0.405, 0.004], 0, 1.06).add(pole([0.17, 0.42, 0.06], [0.3, 0.52, 0.02], 0.012, 0.008), { mat: brass, tone: 1.1 }), [S.x - 0.33, S.y, 0.64], { yaw: 0.5, size: 1.02, part: teacher });
  const pupils = scene.part({ pivot: [S.x + 0.16, S.y, 0.78], axis: [0, 0, 1], move: [0, 0.008, 0], beats: 5 });
  [0.0, 0.2, 0.4].forEach((dx, k) => scene.put(new Thing().with(kat({ arm: k === 1 ? "up" : "down" }).body, [0, 0, 0]).with(kat().head, [0, 0.405, 0.004], 0, 1.06), [S.x + dx, S.y, 0.77 - 0.03 * k], { yaw: -0.35 + 0.1 * k, size: 0.7, part: pupils }));
  const [lx, ly] = [ROOMS[2].at[0], floor(2)];
  scene.add(together(box(lx - 0.04, ly + 0.3, CUT - 0.31, 0.33, 0.012, 0.09, 0.004)), { mat: wood, tone: 1.4 });
  for (let k = 0; k < 5; k++) scene.put(new Thing().add(melted(0.012, ellipsoid(0, 0.05, 0, 0.042, 0.045, 0.04), cylinder(0, 0.095, 0, 0.028, 0.012, 0.005)), (_x, y) => ({ mat: y > 0.085 ? wood : [red, brass, leaf, kit.mat("water"), kit.mat("bloom")][k], tone: 1.1 })), [lx - 0.3 + k * 0.13, ly + 0.31, CUT - 0.29]);
  for (const [dx, m, s] of [[-0.24, black, 1], [-0.07, kit.mat("water"), 1.15], [0.12, red, 1]] as const) {
    scene.add(ellipsoid(lx + dx, ly + 0.045 * s, 0.78, 0.066 * s, 0.042 * s, 0.05 * s), (x) => ({ mat: m, tone: Math.abs(x - lx - dx) < 0.008 ? 0.6 : 1.15 }));
    for (const a of [-1, 0, 1]) scene.add(pole([lx + dx + a * 0.035, ly + 0.03, 0.82], [lx + dx + a * 0.05, ly + 0.002, 0.86], 0.0085), { mat: dark, tone: 1 }, { shadow: false });
  }
  const cook = stands([lx + 0.3, ly, 0.68], -0.5, 1);
  // Lights, from fireflies in jars.
  for (const { at, h } of ROOMS) {
    const y = at[1] + h - 0.1;
    scene.add(pole([at[0] - 0.14, y + 0.12, 0.74], [at[0] - 0.14, y + 0.02, 0.74], 0.008), dark, { shadow: false });
    scene.add(ellipsoid(at[0] - 0.14, y, 0.74, 0.03, 0.036, 0.03), kit.mat("lit2"), { shadow: false });
    scene.lamp([at[0] - 0.14, y - 0.02, 0.82], { reach: 0.95, power: 1.5, group: 1, halo: 0.35 });
  }

  // ── little ones in a hurry, a beetle with a ball, and an eagle ──
  const RUN: Vec3 = [-0.1, 0.02, 0.86];
  const chase = scene.part({ pivot: [RUN[0], RUN[1] + 0.1, RUN[2]], axis: [0, 0, 1], away: true });
  for (let k = 0; k < 3; k++) {
    const at = -0.17 * k;
    scene.put(new Thing()
      .add(melted(0.02, ellipsoid(0, 0.075, 0, 0.075, 0.034, 0.034), ellipsoid(0.085, 0.105, 0, 0.034, 0.032, 0.032), ellipsoid(0.12, 0.098, 0, 0.022, 0.014, 0.016)), (_x, y) => ({ mat: y < 0.062 ? belly : fur, tone: 1.05 }))
      .add(together(pole([0.05, 0.06, 0.02], [0.085, 0.008, 0.024], 0.013), pole([-0.05, 0.06, 0.02], [-0.08, 0.008, 0.024], 0.013), pole([-0.07, 0.085, 0], [-0.17, 0.12, 0], 0.013, 0.008)), { mat: fur, tone: 0.9 })
      .disc({ at: [0.1, 0.115, 0.032], faces: [0.3, 0.1, 1], r: 0.0115, mat: black, light: [1, 0.8, 0, 0] }), [RUN[0] + at, RUN[1] - 0.02, RUN[2]], { part: chase });
  }
  const D: Vec3 = [-1.18, land(-1.18, 0.7) + 0.06, 0.7];
  const ball = scene.part({ pivot: D, axis: [0, 0, 1] });
  scene.add(sphere(D[0], D[1], D[2], 0.068), (x, y, z) => ({ mat: wood, tone: 0.95 + 0.35 * noise(x * 22, y * 22, z * 22) }), { part: ball });
  scene.put(new Thing().add(melted(0.012, ellipsoid(0, 0.03, 0, 0.046, 0.028, 0.032), sphere(0.045, 0.026, 0, 0.018)), (x, _y, z) => ({ mat: Math.abs(z) < 0.006 && x < 0.03 ? dark : black, tone: 1.4 })), [D[0] - 0.12, D[1] - 0.06, D[2]]);
  const sky: Vec3 = [0.2, 2.34, 0.45];
  const eagle = scene.part({ pivot: sky, axis: [1, 0, 0], swing: 0.12, beats: 4, away: true });
  const wings = ([[-0.2, 0.86, -0.5], [-0.2, -0.52, 0.84]] as Vec3[]).flatMap((d) => {
    const out = (u: number, x: number): Vec3 => [x + d[0] * u, d[1] * u, d[2] * u];
    return [...[-0.09, -0.03, 0.03, 0.09].map((x) => pole(out(0.02, x), out(0.36, x * 1.15), 0.036, 0.03)), ...[-0.13, -0.075, -0.02, 0.035, 0.085].map((x, k) => pole(out(0.34, x * 0.85), out(0.56 + 0.025 * k, x * 1.5 - 0.05), 0.024, 0.012))];
  });
  scene.put(new Thing()
    .add(melted(0.02, ...wings), (_x, y, z) => ({ mat: spots, tone: Math.hypot(y, z) > 0.38 ? 0.7 : 1.05 }))
    .add(melted(0.03, ellipsoid(0, 0, 0, 0.17, 0.07, 0.068), pole([-0.12, 0, 0], [-0.3, -0.005, 0], 0.035, 0.055)), (x) => ({ mat: x < -0.2 ? white : spots, tone: 1.05 }))
    .add(ellipsoid(0.2, 0.025, 0, 0.066, 0.056, 0.054), { mat: white, tone: 1.05 })
    .add(ellipsoid(0.268, 0.008, 0, 0.034, 0.02, 0.018), { mat: brass, tone: 1.2 })
    .disc({ at: [0.222, 0.04, 0.054], faces: [0.3, 0.1, 1], r: 0.0135, mat: black, light: [1, 0.8, 0, 0] }), sky, { size: 1.15, part: eagle });

  // ── what there is to touch ──
  const lift = 0.52;
  const hidden = [...watchers.map((w, k) => act.go(w, 3.4 + 0.35 * k, { move: [0, -lift, 0], after: 0.1 + 0.07 * k }))];
  const dust = scene.burst({ at: [0.36, land(0.36, 0.42) + 0.12, 0.5], count: 70, mat: sand, r: 0.024, speed: 1.1, gravity: 3, seconds: 1.4, spread: 0.7, way: [0.5, 1, 0.3] });
  const ants = scene.burst({ at: [M[0], M[1] + 0.6, M[2] + 0.2], count: 90, mat: dark, r: 0.0125, speed: 0.9, gravity: 1.8, seconds: 1.9, spread: 1, way: [0, 0.8, 0.6], wide: 0.06 });
  const leaves = scene.burst({ at: [T[0] + 0.1, T[1] + 1.08, T[2] + 0.1], count: 80, mat: leaf, r: 0.024, speed: 0.55, gravity: 0.75, seconds: 2.6, spread: 1, wide: 0.42 });
  const zeds = burstOf(scene, { speed: 0.42, gravity: 0, seconds: 2.4 }, [0, 1, 2].flatMap((k) => ["####", "  # ", " #  ", "####"].flatMap((row, j) => [...row].flatMap((c, i) => (c === "#" ? [{ at: [-1.62 + k * 0.22 + (i - 1.5) * 0.026, 0.72 + (1.5 - j) * 0.026, CUT + 0.05] as Vec3, faces: [0.1, 1, 0.1] as Vec3, r: 0.021, mat: white, start: k * 0.5, light: [1, 0.9, 0, 0] as [number, number, number, number] }] : [])))));
  scene.spot("Wake the pups in their beds", [[-1.62, floor(0) + 0.12, 0.72], [-1.18, floor(0) + 0.12, 0.72]], 0.15, act.hop(pups, 0.5, 0.05), act.burst(zeds));
  scene.spot("Put up a paw at school", [[S.x, S.y + 0.2, 0.8], [S.x + 0.4, S.y + 0.2, 0.75]], 0.14, act.hop(pupils, 0.4, 0.08), act.hop(pupils, 0.4, 0.06, { after: 0.45 }), act.swing(teacher, 1.4, { turn: 0.22, after: 0.3 }));
  scene.spot("Greet the cook in the larder", [lx + 0.29, ly + 0.28, 0.72], 0.2, act.bow(cook, 1.2, [-0.02, -0.03, 0.05]));
  scene.spot("Send the pups through the tunnel", [[-0.86, 0.14, CUT], [-0.56, 0.1, CUT]], 0.13, act.pass(chase, 3, [1.95, 0.02, 0]));
  scene.spot("Push the beetle's ball along", D, 0.14, act.go(ball, 4, { move: [0.52, 0.0, 0.04], turn: -7.6 }));
  scene.spot("Dig up some sand", [HOLES[2][0], land(...HOLES[2]) + 0.1, HOLES[2][1]], 0.2, act.bow(watchers[2], 0.35, [0, -0.1, 0.03]), act.bow(watchers[2], 0.35, [0, -0.1, 0.03], 0.4), act.burst(dust, 0.1), act.burst(dust, 1.45));
  scene.spot("Call the eagle over the town", [B[0] - 0.13, B[1] + 1.15, B[2] + 0.05], 0.26, act.pass(eagle, 4.2, [3.1, 0, 0]), act.bow(lookout, 3.6, [0, -0.09, 0.04], 0.2), ...hidden);
  scene.spot("Blow the whistle for hiding", [[HOLES[3][0], land(...HOLES[3]) + 0.2, HOLES[3][1]], [HOLES[4][0], land(...HOLES[4]) + 0.2, HOLES[4][1]]], 0.2, ...hidden.map((h, k) => ({ ...h, after: 0.1 * k })));
  scene.spot("Offer the giraffe a leaf", NECK, 0.26, act.bow(tall, 1.6, [0.06, -0.12, 0.14]), act.swing(tall, 1.6, { turn: 0.12, after: 1.4 }));
  scene.spot("Shake the acacia tree", [[T[0] - 0.2, T[1] + 1.1, T[2]], [T[0] + 0.4, T[1] + 1.12, T[2]]], 0.24, act.swing(crown, 1.4, { turn: 0.09 }), act.burst(leaves));
  scene.spot("Tap on the termites' hill", [M[0], M[1] + 0.5, M[2] + 0.1], 0.26, act.burst(ants));
  scene.spot("Cover or light the firefly jars", [[ROOMS[0].at[0] - 0.14, ROOMS[0].at[1] + 0.23, 0.76], [ROOMS[2].at[0] - 0.14, ROOMS[2].at[1] + 0.23, 0.76]], 0.07, act.lamps(1));
  return scene;
}

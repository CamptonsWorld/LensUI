import { burstOf, comes, person, upright } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function tailorsShop(): Scene {
  const scene = new Scene("tailors-shop", "Tailor's shop", { rock: "#8D88C2", grass: "#73C494", wall: "#FFE9CC", roof: "#EC8550", wood: "#A46D48", water: "#4F97DE", light: "#FFE08C", pine: "#2A8080", cloth: "#DC4560", bloom: "#FFACC8", metal: "#98A6C0", snow: "#FFFFFF" });
  scene.about = "Scissors, an iron and a needle finish the order by themselves while the tailor dozes.";
  scene.words = "sewing machine clothes fabric cloth dress gown suit cat yarn wool mouse hat buttons thread magic enchanted fashion dressmaker";
  scene.view = { yaw: 0.28, pitch: 0.27, distance: 17, target: [0, 0.82, 0] };
  scene.light = "dusk";
  scene.lampColour = "#FFE2AE";
  scene.sky = skyLike("pattern-leaded-glass", { stops: ["#2C3767", "#7A4470", "#D9805F", "#F6DCA8"] });
  const kit = new Kit(scene, 1849);
  const [white, black, wood, red, gold, pink, green, blue, lilac, teal, orange, steel, dark, skin] = [kit.mat("white", { glow: 0.3 }), kit.mat("black"), kit.mat("wood", { gain: 1.15, glow: 0.18 }), kit.mat("cloth", { glow: 0.28 }), kit.mat("brass", { glow: 0.35 }), kit.mat("bloom", { glow: 0.35 }), kit.mat("green", { surface: "grass", glow: 0.28 }), kit.mat("blue", { surface: "water", glow: 0.28 }), kit.mat("lilac", { surface: "rock", gain: 1.1, glow: 0.28 }), kit.mat("teal", { surface: "pine", gain: 1.1, glow: 0.28 }), kit.mat("roof", { glow: 0.28 }), kit.mat("metal", { gain: 1.15, glow: 0.3 }), kit.mat("dark"), kit.mat("skin", { surface: "wall", gain: 1, glow: 0.5 })];
  const paper = kit.mat("wall", { gain: 1, glow: 0.35 });
  const cloths = [red, blue, gold, green, pink, lilac, teal, orange, white];

  // ── a floor of boards, and a wall of cloth ──
  const BACK = -1.56;
  kit.slab({ w: 2.52, d: 1.72, deep: 0.26, paint: (x, z) => {
    if (Math.abs(x - 0.35) < 1.5 && Math.abs(z - 1.02) < 0.5) { const edge = Math.min(1.5 - Math.abs(x - 0.35), 0.5 - Math.abs(z - 1.02)); return { mat: edge < 0.05 ? gold : edge < 0.12 ? red : teal, tone: edge > 0.12 && fract((x + z) / 0.2) < 0.16 ? 1.25 : 0.95 }; }
    const board = Math.floor((x + 9) / 0.28);
    return { mat: wood, tone: fract((x + 9) / 0.28) < 0.07 ? 0.5 : 0.72 + 0.18 * fract(board * 0.37) };
  }, side: () => ({ mat: wood, tone: 0.55 }) });
  scene.add(box(0, 1.02, BACK, 2.44, 1.02, 0.07), (x, y, _z, _nx, ny, nz) => {
    if (nz < 0.5) return { mat: wood, tone: ny > 0.5 ? 1 : 0.6 };
    if (y < 0.52) return { mat: wood, tone: y > 0.47 || fract((x + 9) / 0.4) < 0.07 ? 0.62 : 0.95 };
    return { mat: fract((x + 9) / 0.26) < 0.5 ? paper : pink, tone: 0.98 };
  });
  // Three shelves of rolled cloth, their ends towards us.
  const SHELF = { x0: -1.34, x1: 0.56, y: [0.78, 1.16, 1.54], z: BACK + 0.24 };
  scene.add(together(...[...SHELF.y, 1.93].map((y) => box((SHELF.x0 + SHELF.x1) / 2, y - 0.02, SHELF.z, 0.99, 0.022, 0.2)), ...[SHELF.x0 - 0.03, (SHELF.x0 + SHELF.x1) / 2, SHELF.x1 + 0.03].map((x) => box(x, 1.34, SHELF.z, 0.025, 0.6, 0.2))), { mat: wood, tone: 0.85 });
  SHELF.y.forEach((y, row) => {
    for (let i = 0; i < 8; i += 1) {
      const x = SHELF.x0 + 0.1 + i * 0.236 + (i > 3 ? 0.045 : 0);
      const r = 0.098 + 0.012 * fract(i * 0.61 + row * 0.37);
      const mat = cloths[(i * 5 + row * 4) % cloths.length];
      scene.add(tipped(cylinder(x, y + r, SHELF.z + 0.02, r, 0.2, 0.01), [x, y + r, SHELF.z + 0.02], [1, 0, 0], Math.PI / 2), (px, py, _pz, _nx, _ny, nz) => {
        const d = flat(px - x, py - y - r);
        return nz > 0.6 ? { mat: d < 0.03 ? wood : mat, tone: fract((d + Math.atan2(py - y - r, px - x) * 0.0055) / 0.035) < 0.3 ? 0.66 : 1.1 } : { mat, tone: 0.9 };
      });
      if (row < 2 && i % 3 === 1) scene.add(box(x, y + r * 2 + 0.05, SHELF.z + 0.06, 0.09, 0.04, 0.12, 0.02), { mat: cloths[(i + row * 3 + 2) % cloths.length], tone: 0.95 });
    }
  });

  // ── the large table, a red cloth, and scissors that need nobody ──
  const T: Vec3 = [-0.12, 0.62, -0.3];
  scene.add(together(box(T[0], T[1] - 0.03, T[2], 0.92, 0.035, 0.44, 0.012), ...[-0.8, 0.8].flatMap((x) => [-0.34, 0.34].map((z) => box(T[0] + x, 0.29, T[2] + z, 0.045, 0.3, 0.045))), box(T[0], 0.2, T[2], 0.8, 0.025, 0.3)), (_x, y, z) => ({ mat: wood, tone: y > 0.56 ? 1.05 + 0.08 * Math.sin(z * 40) : 0.75 }));
  const slit = (x: number, z: number) => x > T[0] + 0.28 && Math.abs(z - T[2] - 0.05) < 0.02;
  scene.add(melted(0.02, box(T[0] + 0.18, T[1] + 0.022, T[2] + 0.04, 0.6, 0.02, 0.36, 0.012), box(T[0] + 0.18, T[1] - 0.16, T[2] + 0.45, 0.6, 0.2, 0.018, 0.01)), (x, y, z) => ({ mat: slit(x, z) && y > T[1] ? wood : red, tone: y > T[1] ? (Math.abs(z - T[2] - 0.05) < 0.014 && fract(x / 0.075) < 0.5 ? 1.6 : 1) : 0.92 + 0.14 * Math.sin(x * 26) }));
  const CUT: Vec3 = [T[0] + 0.42, T[1] + 0.12, T[2] + 0.05];
  const blades = [-1, 1].map((s) => {
    const part = scene.part({ pivot: CUT, axis: [0.25, 1, 0], near: { reach: 0.32, turn: s * 0.24 } });
    scene.put(new Thing()
      .add(shape((x, y, z) => Math.max(Math.abs(y) - 0.02, x - 0.02, -0.44 - x, s * z - 0.052 * clamp((x + 0.44) / 0.3, 0, 1), -s * z - 0.012) * 0.8, [-0.2, 0, 0], 0.26), { mat: steel, tone: 1.15 })
      .add(together(pole([0, 0, 0], [0.17, 0, -s * 0.085], 0.024), shape((x, y, z) => flat(flat((x - 0.27) / 1.25, z + s * 0.115) - 0.072, y) - 0.024, [0.27, 0, -s * 0.115], 0.13)), teal), CUT, { part, yaw: s * 0.22, size: 1.05 });
    return part;
  });
  scene.add(sphere(CUT[0], CUT[1] + 0.03, CUT[2], 0.026), gold, { part: blades[1] });

  // A needle that sews on its own, with its thread in a loop behind it.
  const N: Vec3 = [T[0] - 0.12, T[1] + 0.24, T[2] + 0.28];
  const needle = scene.part({ pivot: N, axis: [0, 0, 1], near: { reach: 0.22, move: [0, 0.08, 0] } });
  scene.add(tipped(together(cone(N[0], N[1], N[2], 0.005, 0.024, 0.2), sphere(N[0], N[1] + 0.21, N[2], 0.032)), N, [0, 0, 1], -0.35), { mat: steel, tone: 1.25 }, { part: needle, shadow: false });
  const loop = (u: number): Vec3 => [N[0] + 0.075 - 0.52 * u, N[1] + 0.2 + 0.24 * Math.sin(u * Math.PI * 1.35), N[2] + 0.05 * Math.sin(u * 7)];
  for (let i = 0; i < 46; i += 1) scene.disc({ at: loop(i / 45), faces: [0.2, 0.3, 1], r: 0.019, mat: gold, tone: 1.2, moves: 32 + needle });
  const stitches = burstOf(scene, { speed: 0, gravity: 0, seconds: 6 }, Array.from({ length: 12 }, (_, i) => ({ at: [N[0] - 0.06 + i * 0.068, T[1] + 0.05, N[2]] as Vec3, faces: [0, 1, 0.4] as Vec3, r: 0.026, mat: gold, start: i / 11 })));

  // A jar of buttons, spools, a pincushion like a tomato.
  const JAR: Vec3 = [T[0] - 0.68, T[1] + 0.005, T[2] - 0.12];
  const jar = scene.part({ pivot: [JAR[0] + 0.08, JAR[1], JAR[2]], axis: [0, 0, 1] });
  scene.add(melted(0.01, cylinder(JAR[0], JAR[1] + 0.12, JAR[2], 0.1, 0.12, 0.03), cylinder(JAR[0], JAR[1] + 0.25, JAR[2], 0.075, 0.03)), (x, y, z) => (y > JAR[1] + 0.23 ? { mat: gold, tone: 1 } : { mat: cloths[Math.floor(Math.abs(noise(x * 13, y * 13, z * 13)) * 17) % 8], tone: 1.12 }), { part: jar });
  for (const [x, z, mat] of [[-0.42, -0.24, blue], [-0.26, -0.3, green], [-0.58, 0.22, orange]] as const) scene.add(together(cylinder(T[0] + x, T[1] + 0.075, T[2] + z, 0.046, 0.05), cylinder(T[0] + x, T[1] + 0.018, T[2] + z, 0.055, 0.014), cylinder(T[0] + x, T[1] + 0.135, T[2] + z, 0.055, 0.014)), (_x, y) => ({ mat: Math.abs(y - T[1] - 0.075) < 0.047 ? mat : wood, tone: 1.1 }));
  scene.add(ellipsoid(T[0] - 0.42, T[1] + 0.055, T[2] + 0.1, 0.085, 0.062, 0.085), (x, _y, z) => ({ mat: red, tone: Math.abs(Math.sin(Math.atan2(z - T[2] - 0.1, x - T[0] + 0.42) * 3)) < 0.16 ? 0.7 : 1.1 }));
  for (const [a, mat] of [[0.4, white], [1.8, gold], [3.3, blue], [4.9, white]] as const) scene.add(sphere(T[0] - 0.42 + Math.cos(a) * 0.05, T[1] + 0.15, T[2] + 0.1 + Math.sin(a) * 0.05, 0.019), mat);

  // ── the tailor, asleep ──
  const A: Vec3 = [-1.92, 0, -0.92];
  scene.put(new Thing().add(melted(0.04, box(0, 0.17, 0, 0.27, 0.14, 0.24, 0.05), box(0, 0.45, -0.22, 0.27, 0.36, 0.07, 0.07), box(-0.27, 0.27, 0.02, 0.06, 0.2, 0.24, 0.05), box(0.27, 0.27, 0.02, 0.06, 0.2, 0.24, 0.05)), (x, y) => ({ mat: green, tone: fract((x + 9) / 0.12) < 0.14 || fract(y / 0.12) < 0.12 ? 0.75 : 1 })), A, { yaw: 0.55 });
  const tailor = scene.part({ pivot: [A[0] + 0.04, 0.3, A[2] + 0.06], near: { reach: 0.42, at: [A[0] + 0.05, 0.62, A[2] + 0.1], move: [0, 0.03, 0], turn: 0.16 } });
  scene.put(new Thing()
    .with(person(kit, { coat: white, legs: dark, skin, hat: "none", sits: true }), [0, 0, 0])
    .add(melted(0.01, cone(0, 0.09, 0.012, 0.076, 0.05, 0.06), sphere(0, 0.14, 0.01, 0.045)), (x, _y, z) => ({ mat: z > 0.045 && Math.abs(x) < 0.018 ? white : lilac, tone: 1 }))
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.052, 0.255, -0.012, 0.024, 0.03, 0.035)), ...[-1, 1].map((s) => capsule([s * 0.006, 0.222, 0.062], [s * 0.05, 0.212, 0.05], 0.014))), { mat: steel, tone: 1.2 })
    .add(together(...[-1, 1].map((s) => tipped(ring(s * 0.026, 0.252, 0.058, 0.02, 0.006), [s * 0.026, 0.252, 0.058], [1, 0, 0], Math.PI / 2))), gold)
    .add(together(capsule([-0.05, 0.19, 0.03], [-0.045, 0.05, 0.09], 0.012), capsule([0.05, 0.19, 0.03], [0.055, 0.02, 0.085], 0.012)), (_x, y) => ({ mat: gold, tone: fract(y / 0.03) < 0.4 ? 0.6 : 1.2 })), [A[0] + 0.02, 0.31, A[2] + 0.04], { yaw: 0.55, size: 1.75, part: tailor });
  const Z = ["1111", "0010", "0100", "1111"];
  const snore = burstOf(scene, { speed: 0.02, gravity: -0.2, seconds: 3.2 }, [[0.12, 0.98, 0.034, 0], [0.32, 1.12, 0.044, 0.45], [0.56, 1.3, 0.055, 0.9]].flatMap(([x, y, s, start]) => Z.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [A[0] + x + i * s, y - j * s, A[2] + 0.2] as Vec3, faces: [0.28, 0.1, 1] as Vec3, r: s * 0.72, mat: white, start }] : [])))));

  // ── the sewing machine ──
  const M: Vec3 = [-1.66, 0.5, 0.72];
  scene.add(together(box(M[0], M[1] - 0.025, M[2], 0.46, 0.028, 0.25, 0.012), ...[-0.34, 0.34].flatMap((x) => [capsule([M[0] + x, 0.03, M[2] - 0.18], [M[0] + x, M[1] - 0.05, M[2] + 0.08], 0.024), capsule([M[0] + x, 0.03, M[2] + 0.18], [M[0] + x, M[1] - 0.05, M[2] - 0.08], 0.024)]), box(M[0], 0.09, M[2], 0.34, 0.016, 0.1)), (_x, y) => ({ mat: y > M[1] - 0.06 ? wood : black, tone: y > M[1] - 0.06 ? 1.1 : 1.3 }));
  scene.add(melted(0.025, box(M[0], M[1] + 0.03, M[2], 0.33, 0.028, 0.12, 0.015), box(M[0] + 0.24, M[1] + 0.17, M[2], 0.06, 0.14, 0.07, 0.02), box(M[0] - 0.02, M[1] + 0.3, M[2], 0.29, 0.05, 0.062, 0.03), box(M[0] - 0.26, M[1] + 0.25, M[2], 0.05, 0.075, 0.055, 0.02)), (x, y, z) => ({ mat: (z > M[2] + 0.05 && Math.abs(y - M[1] - 0.3 - 0.012 * Math.sin(x * 40)) < 0.014) || (z > M[2] + 0.1 && y < M[1] + 0.04 && y > M[1] + 0.02) ? gold : black, tone: 1.15 }));
  scene.add(together(cylinder(M[0] - 0.1, M[1] + 0.4, M[2], 0.036, 0.045), cylinder(M[0] - 0.1, M[1] + 0.355, M[2], 0.045, 0.01)), { mat: red, tone: 1.1 });
  const WHEEL: Vec3 = [M[0] + 0.33, M[1] + 0.27, M[2]];
  const wheel = scene.part({ pivot: WHEEL, axis: [1, 0, 0], near: { reach: 0.4, at: [M[0], M[1] + 0.2, M[2]], turn: 1.4 } });
  scene.add(without(upright(WHEEL[0], WHEEL[1], WHEEL[2], 0.105, 0.024), ...[0, 1, 2].map((i) => upright(WHEEL[0], WHEEL[1] + 0.055 * Math.cos(i * 2.094), WHEEL[2] + 0.055 * Math.sin(i * 2.094), 0.026, 0.1))), { mat: gold, tone: 1.1 }, { part: wheel });
  const punch = scene.part({ pivot: [M[0] - 0.26, M[1] + 0.13, M[2]] });
  scene.add(together(pole([M[0] - 0.26, M[1] + 0.07, M[2]], [M[0] - 0.26, M[1] + 0.2, M[2]], 0.015), box(M[0] - 0.26, M[1] + 0.09, M[2] + 0.01, 0.028, 0.01, 0.03)), { mat: steel, tone: 1.2 }, { part: punch });
  const hem = scene.part({ pivot: [M[0] - 0.2, M[1] + 0.06, M[2]] });
  scene.add(melted(0.02, box(M[0] - 0.28, M[1] + 0.066, M[2] + 0.02, 0.24, 0.012, 0.17, 0.01), box(M[0] - 0.52, M[1] - 0.09, M[2] + 0.02, 0.014, 0.16, 0.17, 0.01)), (x, y, z) => ({ mat: blue, tone: Math.abs(z - M[2]) < 0.014 && fract((x - y) / 0.05) < 0.5 ? 1.7 : 1 }), { part: hem });

  // ── a gown and a suit with nobody in them ──
  const G: Vec3 = [1.06, 0, -0.92];
  scene.add(together(cylinder(G[0], 0.02, G[2], 0.17, 0.022, 0.01), pole([G[0], 0, G[2]], [G[0], 0.55, G[2]], 0.024)), wood);
  const gown = scene.part({ pivot: G, near: { reach: 0.46, at: [G[0], 0.6, G[2]], turn: 1 } });
  scene.add(shape((x, y, z) => {
    const [r, a] = [flat(x - G[0], z - G[2]), Math.atan2(z - G[2], x - G[0])];
    const u = clamp((y - 0.14) / 0.56, 0, 1);
    const wide = mix(0.47, 0.115, u ** 0.62) + 0.018 * (1 - u) * Math.cos(a * 11) + 0.022 * (1 - fract((y - 0.14) / 0.187)) * (y < 0.68 ? 1 : 0);
    return Math.max(r - wide, 0.13 - y, y - 0.72) * 0.55;
  }, [G[0], 0.42, G[2]], 0.6), (_x, y) => ({ mat: fract((y - 0.14) / 0.187) < 0.16 ? gold : pink, tone: 0.9 + 0.2 * fract((y - 0.14) / 0.187) }), { part: gown });
  scene.add(melted(0.03, cylinder(G[0], 0.76, G[2], 0.105, 0.08, 0.02), ellipsoid(G[0], 0.9, G[2], 0.135, 0.1, 0.095)), (_x, y, z) => ({ mat: y > 0.95 ? skin : y < 0.74 ? gold : pink, tone: z > G[2] + 0.05 && Math.abs(y - 0.86) < 0.012 ? 0.7 : 1.1 }), { part: gown });
  scene.add(together(sphere(G[0] - 0.14, 0.93, G[2], 0.06), sphere(G[0] + 0.14, 0.93, G[2], 0.06), sphere(G[0], 0.74, G[2] - 0.12, 0.055), ellipsoid(G[0] - 0.07, 0.72, G[2] - 0.13, 0.07, 0.035, 0.03), ellipsoid(G[0] + 0.07, 0.72, G[2] - 0.13, 0.07, 0.035, 0.03)), { mat: gold, tone: 1.1 }, { part: gown });
  scene.add(together(cylinder(G[0], 1.03, G[2], 0.036, 0.05), sphere(G[0], 1.1, G[2], 0.042)), wood, { part: gown });
  const U: Vec3 = [1.96, 0, -0.78];
  scene.add(cylinder(U[0], 0.02, U[2], 0.17, 0.022, 0.01), wood);
  const suit = scene.part({ pivot: U, near: { reach: 0.46, at: [U[0], 0.62, U[2]], turn: -0.55, move: [0, 0.03, 0] } });
  scene.put(new Thing()
    .add(together(...[-1, 1].map((s) => melted(0.01, capsule([s * 0.075, 0.06, 0], [s * 0.065, 0.46, 0], 0.062), ellipsoid(s * 0.08, 0.035, 0.05, 0.05, 0.035, 0.095)))), (_x, y, z) => ({ mat: y < 0.075 ? black : lilac, tone: y < 0.075 ? 1.3 : fract(_x / 0.036) < 0.3 && z > 0 ? 0.75 : 0.95 }))
    .add(melted(0.03, box(0, 0.65, 0, 0.13, 0.2, 0.075, 0.03), box(0, 0.8, 0, 0.17, 0.05, 0.075, 0.03), capsule([-0.18, 0.8, 0], [-0.25, 0.52, 0.06], 0.05), capsule([0.18, 0.8, 0], [0.32, 0.66, 0.12], 0.05), box(-0.06, 0.42, -0.07, 0.05, 0.14, 0.018, 0.01), box(0.06, 0.42, -0.07, 0.05, 0.14, 0.018, 0.01)), (x, y, z): Paint => ({ mat: z > 0.05 && Math.abs(x) < 0.02 + (y - 0.55) * 0.22 && y > 0.55 ? white : blue, tone: z > 0.05 && Math.abs(Math.abs(x) - 0.035 - (y - 0.55) * 0.24) < 0.016 ? 0.6 : 0.8 }))
    .add(together(ellipsoid(-0.035, 0.815, 0.085, 0.035, 0.022, 0.016), ellipsoid(0.035, 0.815, 0.085, 0.035, 0.022, 0.016), sphere(0, 0.7, 0.085, 0.013), sphere(0, 0.64, 0.085, 0.013)), red)
    .add(together(sphere(-0.255, 0.49, 0.065, 0.044), sphere(0.33, 0.65, 0.13, 0.044)), white)
    .add(together(sphere(0.33, 0.65, 0.13, 0.05), pole([0.35, 0.02, 0.24], [0.33, 0.7, 0.13], 0.018)), (_x, y) => ({ mat: y > 0.6 ? white : dark, tone: 1 })), U, { yaw: -0.15, size: 1.15, part: suit });

  // ── the iron, which has the trousers to do ──
  const I: Vec3 = [1.5, 0.46, 0.42];
  scene.add(together(shape((x, y, z) => Math.max(Math.abs(y - I[1] + 0.02) - 0.024, Math.abs(z - I[2]) - 0.17 * Math.sqrt(clamp((I[0] + 0.62 - x) / 0.3, 0, 1)), x - I[0] - 0.62, I[0] - 0.52 - x) * 0.7, I, 0.66), capsule([I[0] - 0.3, 0.02, I[2] - 0.12], [I[0] + 0.24, I[1] - 0.05, I[2]], 0.018), capsule([I[0] + 0.3, 0.02, I[2] + 0.12], [I[0] - 0.24, I[1] - 0.05, I[2]], 0.018)), (x, y) => ({ mat: y > I[1] - 0.05 ? white : steel, tone: y > I[1] - 0.05 && fract((x + 9) / 0.17) < 0.5 ? 0.85 : 1.05 }));
  scene.add(together(box(I[0] + 0.02, I[1] + 0.018, I[2] + 0.05, 0.42, 0.014, 0.05, 0.01), box(I[0] + 0.02, I[1] + 0.018, I[2] - 0.05, 0.42, 0.014, 0.05, 0.01)), { mat: teal, tone: 1 });
  const IRON: Vec3 = [I[0] - 0.24, I[1] + 0.03, I[2]];
  const iron = scene.part({ pivot: IRON });
  scene.add(shape((x, y, z) => Math.max(Math.abs(z - IRON[2]) - 0.088 * Math.sqrt(clamp((IRON[0] + 0.17 - x) / 0.2, 0, 1)) + (y - IRON[1]) * 0.25, IRON[1] - y, y - IRON[1] - 0.1, IRON[0] - 0.12 - x) * 0.7, [IRON[0] + 0.02, IRON[1] + 0.05, IRON[2]], 0.2), (_x, y) => ({ mat: y < IRON[1] + 0.028 ? steel : red, tone: 1.15 }), { part: iron });
  scene.add(together(capsule([IRON[0] - 0.09, IRON[1] + 0.09, IRON[2]], [IRON[0] - 0.08, IRON[1] + 0.18, IRON[2]], 0.018), capsule([IRON[0] - 0.09, IRON[1] + 0.185, IRON[2]], [IRON[0] + 0.07, IRON[1] + 0.185, IRON[2]], 0.026), capsule([IRON[0] + 0.06, IRON[1] + 0.09, IRON[2]], [IRON[0] + 0.05, IRON[1] + 0.18, IRON[2]], 0.018)), black, { part: iron });
  const steam = scene.burst({ at: [I[0] + 0.05, I[1] + 0.08, I[2]], count: 60, mat: kit.mat("mist"), r: 0.05, speed: 0.35, gravity: -0.35, seconds: 3.4, spread: 0.7, wide: 0.26, way: [0, 1, 0] });

  // ── a cat, and wool ──
  const C: Vec3 = [-0.5, 0, 1.06];
  const cat = scene.part({ pivot: C });
  scene.put(kit.cat(kit.mat("tabby", { surface: "wood", gain: 1.5, glow: 0.4 })), C, { yaw: 1.05, size: 1.15, part: cat, looks: 0.8 });
  const Y: Vec3 = [0.02, 0.13, 1.2];
  const ball = scene.part({ pivot: Y, axis: [0, 0, -1], near: { reach: 0.24, move: [0.15, 0, 0], turn: 1.15 } });
  scene.add(sphere(...Y, 0.13), (x, y, z) => ({ mat: pink, tone: fract((x - Y[0] + (y - Y[1]) * 0.8) / 0.045) < 0.34 || fract((z - Y[2] - (y - Y[1]) * 0.7) / 0.05) < 0.2 ? 0.66 : 1.08 }), { part: ball });
  scene.add(together(...Array.from({ length: 14 }, (_, i) => { const at = (k: number): Vec3 => [Y[0] - 0.08 - k * 0.068, 0.016, Y[2] + 0.12 + 0.07 * Math.sin(k * 0.9)]; return capsule(at(i), at(i + 1), 0.018); })), { mat: pink, tone: 1 });

  // ── a measuring tape that creeps over the floor like a snake ──
  const TAPE: Vec3 = [-0.75, 0.012, 1.61];
  const LONG = 0.105;
  const ticks = (s: number): Paint => ({ mat: fract(s / 0.05) < 0.3 ? black : gold, tone: 1.1 });
  const rears: [number, number][] = [[-0.075, 0.012], [-0.01, 0.018], [0.04, 0.07], [0.05, 0.14], [0.052, 0.2], [0.09, 0.245], [0.15, 0.25]];
  const cobra = new Thing()
    .add(together(...rears.slice(1).flatMap(([z, y], i) => [-0.028, 0, 0.028].map((x) => pole([x, rears[i][1], rears[i][0]], [x, y, z], 0.017)))), (_x, y, z) => ticks(y + z))
    .add(box(0, 0.252, 0.172, 0.046, 0.014, 0.03, 0.005), { mat: steel, tone: 1.35 })
    .add(together(sphere(-0.03, 0.283, 0.125, 0.023), sphere(0.03, 0.283, 0.125, 0.023)), { mat: white, tone: 1.1 })
    .add(together(sphere(-0.033, 0.287, 0.144, 0.0125), sphere(0.033, 0.287, 0.144, 0.0125)), black);
  const { who: creeps } = comes(scene, cobra, TAPE, { yaw: Math.PI / 2, size: 1.3, rocks: 0.1, beats: 6, from: [-2.1, TAPE[1], 1.6], to: [1.75, TAPE[1], 1.63], speed: 0.95, strolls: 8 });
  for (let k = 1; k <= 8; k += 1) {
    const at: Vec3 = [TAPE[0] - 0.06 - k * LONG, TAPE[1], TAPE[2]];
    const who = scene.follower({ home: at, front: [1, 0, 0], after: { who: creeps, gap: 0.06 + k * LONG } });
    const part = scene.part({ pivot: at, axis: [0, 1, 0], swing: 0.4, move: [0, 0, 0.026], start: k * 0.9, with: { who, pace: 15 } });
    scene.put(new Thing().add(box(0, 0, 0, LONG * 0.62, 0.008, 0.046, 0.004), (x) => ticks(x + k * LONG)), at, { part });
  }

  // ── a top hat on its boxes, and who lives under it ──
  const H: Vec3 = [2.12, 0, 1.24];
  scene.add(together(cylinder(H[0], 0.13, H[2], 0.27, 0.13, 0.01), cylinder(H[0], 0.245, H[2], 0.285, 0.03, 0.01)), (x, y, z) => ({ mat: y > 0.215 ? gold : fract(Math.atan2(z - H[2], x - H[0]) * 2.55) < 0.5 ? white : lilac, tone: 1 }));
  const MOUSE: Vec3 = [H[0], 0.275, H[2]];
  const mouse = scene.part({ pivot: MOUSE, near: { reach: 0.34, at: [H[0], 0.42, H[2]], turn: 0.5, stays: 1 } });
  scene.put(new Thing()
    .add(melted(0.015, ellipsoid(0, 0.065, 0, 0.055, 0.065, 0.05), sphere(0, 0.148, 0.01, 0.048), cone(0, 0.138, 0.06, 0.012, 0.012, 0.012)), { mat: steel, tone: 1.05 })
    .add(together(sphere(-0.048, 0.2, 0, 0.034), sphere(0.048, 0.2, 0, 0.034), sphere(0, 0.14, 0.075, 0.014)), pink)
    .add(together(sphere(-0.02, 0.16, 0.052, 0.011), sphere(0.02, 0.16, 0.052, 0.011)), black)
    .add(ellipsoid(0, 0.055, 0.025, 0.05, 0.045, 0.036), red), MOUSE, { yaw: -0.1, size: 1.1, part: mouse });
  const hat = scene.part({ pivot: [H[0], 0.3, H[2]], axis: [0.3, 0, 1], near: { reach: 0.34, at: [H[0], 0.42, H[2]], move: [-0.03, 0.1, 0], turn: 0.3, stays: 1 } });
  scene.add(without(together(cylinder(H[0], 0.45, H[2], 0.135, 0.165, 0.02), cylinder(H[0], 0.295, H[2], 0.225, 0.016, 0.01)), cylinder(H[0], 0.4, H[2], 0.112, 0.17)), (_x, y) => ({ mat: Math.abs(y - 0.345) < 0.03 ? red : black, tone: 1.25 }), { part: hat });

  // ── light ──
  const L: Vec3 = [T[0] + 0.1, 1.86, T[2] + 0.14];
  scene.add(together(cone(L[0], L[1], L[2], 0.27, 0.07, 0.1), pole([L[0], L[1] + 0.08, L[2]], [L[0], L[1] + 0.42, L[2]], 0.018)), { mat: teal, tone: 1.05 }, { shadow: false });
  scene.add(ellipsoid(L[0], L[1] - 0.09, L[2], 0.19, 0.045, 0.19), kit.mat("lit"), { shadow: false });
  scene.lamp([L[0], L[1] - 0.2, L[2] + 0.1], { reach: 2.7, power: 1, halo: 0.25 });
  scene.lamp([1.6, 1.3, 0.1], { reach: 1.7, power: 0.5, halo: 0 });

  // ── what flies when something is touched ──
  const buttons = scene.burst({ at: [JAR[0] - 0.08, JAR[1] + 0.2, JAR[2] + 0.1], count: 80, mat: [red, blue, gold, green, pink, white], r: 0.032, speed: 1, gravity: 2, seconds: 1.7, spread: 0.7, wide: 0.06, way: [-0.35, 0.9, 0.5] });
  const glitter = scene.burst({ at: [G[0], 0.75, G[2] + 0.1], count: 80, mat: [gold, white, kit.mat("glow")], r: 0.026, speed: 0.8, gravity: 0.4, seconds: 2.6, spread: 1.4, wide: 0.2, way: [0, 0.8, 0.3] });

  // ── touches ──
  scene.spot("Spill the jar of buttons", [JAR[0], JAR[1] + 0.14, JAR[2]], 0.17, act.go(jar, 3.4, { turn: 1.25 }), act.burst(buttons, 0.7));
  scene.spot("Let the needle sew a seam", N, 0.2, act.go(needle, 7, { move: [0.74, 0, 0] }), ...Array.from({ length: 7 }, (_, i) => act.bow(needle, 0.36, [0, -0.15, 0], 0.1 + i * 0.36)), act.burst(stitches, 0.3));
  scene.spot("Let the scissors cut the cloth", [CUT[0], CUT[1], CUT[2]], 0.28, ...blades.flatMap((part, i) => [act.go(part, 6, { move: [-0.3, 0, 0] }), act.swing(part, 3.4, { turn: i ? 0.3 : -0.3 })]));
  scene.spot("Wake the tailor", [A[0] + 0.05, 0.62, A[2] + 0.1], 0.4, act.burst(snore), act.swing(tailor, 1.6, { turn: 0.12 }), act.hop(tailor, 0.5, 0.26, { after: 1.9 }), act.swing(tailor, 1.6, { turn: 0.5, after: 2.3 }));
  scene.spot("Run the sewing machine", [M[0], M[1] + 0.2, M[2]], 0.4, act.spin(wheel, 4, 9), ...Array.from({ length: 12 }, (_, i) => act.bow(punch, 0.26, [0, -0.055, 0], 0.4 + i * 0.27)), act.go(hem, 6.4, { move: [-0.17, 0, 0], after: 0.4 }));
  scene.spot("Twirl the ball gown", [G[0], 0.6, G[2]], 0.44, act.spin(gown, 4.2, 4), act.hop(gown, 1.1, 0.12, { after: 1.4 }), act.burst(glitter, 0.6));
  scene.spot("Dance with the empty suit", [U[0], 0.62, U[2]], 0.42, act.hop(suit, 0.45, 0.1), act.hop(suit, 0.45, 0.1, { after: 0.5 }), act.spin(suit, 1.2, 1, { after: 1 }), act.swing(suit, 2, { turn: 0.5, after: 2.2 }), act.hop(suit, 0.6, 0.16, { after: 2.3 }));
  scene.spot("Press the trousers", [IRON[0], IRON[1] + 0.1, IRON[2]], 0.26, act.go(iron, 2, { move: [0.5, 0, 0] }), act.go(iron, 2, { move: [0.42, 0, 0], after: 2.1 }), act.burst(steam, 0.4));
  scene.spot("Roll the ball of wool away", [Y[0], Y[1], Y[2]], 0.22, act.go(ball, 5, { move: [0.95, 0, 0.04], turn: 0.95 / 0.13 }), act.go(cat, 5, { move: [0.62, 0, 0.05], after: 0.35 }), ...[0.4, 0.9, 1.4].map((t) => act.hop(cat, 0.45, 0.16, { after: t })));
  scene.spot("Lift the top hat", [H[0], 0.48, H[2]], 0.28, act.go(hat, 4, { move: [-0.1, 0.42, 0], turn: 0.4 }), act.hop(mouse, 0.5, 0.1, { after: 1.4 }), act.swing(mouse, 1.4, { turn: 0.7, after: 1.8 }));
  scene.spot("Switch the lamp over the table", L, 0.34, act.lamps(0));
  return scene;
}

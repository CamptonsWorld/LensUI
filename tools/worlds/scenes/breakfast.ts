import { lathe, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, uneven, without, type Vec3 } from "../shapes";

export function breakfast(): Scene {
  const scene = new Scene("breakfast", "Breakfast", { rock: "#9A8C82", grass: "#7DBB5A", wall: "#F6E2B8", roof: "#EE8A32", wood: "#B9743E", water: "#5A9BD8", light: "#FFCE4A", pine: "#4A2C20", cloth: "#DB3F36", bloom: "#F6A7A0", metal: "#C3C3CC", snow: "#FFFCF4" });
  scene.about = "Pancakes, toast and an egg on a checked cloth, with someone very small rowing across the cereal.";
  scene.words = "food morning kitchen pancakes honey bread egg milk";
  scene.view = { yaw: 0.4, pitch: 0.56, distance: 17, target: [0, 0.18, 0] };
  scene.light = "day";
  scene.key = [-0.5, 0.62, 0.6];
  scene.sky = skyLike("pattern-copper-tiles");
  const kit = new Kit(scene, 730);
  const [white, blue, red, yellow, orange, brown, steel, leaf, pink, cream, dark] = [kit.mat("white", { glow: 0.2 }), kit.mat("water"), kit.mat("cloth"), kit.mat("brass", { gain: 1.02 }), kit.mat("roof"), kit.mat("wood"), kit.mat("metal", { gain: 1.25 }), kit.mat("leaf"), kit.mat("bloom"), kit.mat("wall"), kit.mat("dark")];

  // ── a round table under a checked cloth whose hem hangs in folds ──
  const R = 2.3;
  const hem = (x: number, z: number, y: number) => R + 0.03 + clamp(-y / 0.6, 0, 1) * (0.05 + 0.06 * Math.sin(Math.atan2(z, x) * 22));
  scene.add(shape((x, y, z) => Math.max(flat(x, z) - hem(x, z, y), y, -0.62 - 0.05 * Math.sin(Math.atan2(z, x) * 11) - y) * 0.8, [0, -0.3, 0], 2.5), (x, y, z, _nx, ny) => {
    if (ny < -0.6) return { mat: brown, tone: 0.5 };
    const a = (Math.atan2(z, x) / 6.2832) * 42;
    const [u, v] = ny > 0.6 ? [x / 0.34, z / 0.34] : [a, y / 0.34];
    const n = (fract(u / 2) < 0.5 ? 1 : 0) + (fract(v / 2) < 0.5 ? 1 : 0);
    return n === 2 ? { mat: blue, tone: 0.95 } : n === 1 ? { mat: kit.mat("pale blue", { surface: "water", gain: 1.5, grain: 0.06 }), tone: 1.05 } : { mat: white, tone: 1 };
  });
  scene.add(together(cylinder(0, -0.95, 0, 0.16, 0.4), cylinder(0, -1.32, 0, 0.7, 0.05, 0.02)), { mat: brown, tone: 0.85 });
  const plate = (x: number, z: number, r: number) => scene.add(shape((px, y, pz) => { const q = flat(px - x, pz - z); return Math.abs(y - 0.03 - 0.07 * clamp((q - r * 0.62) / (r * 0.38), 0, 1)) - 0.02 + Math.max(0, q - r) * 1.2; }, [x, 0.05, z], r + 0.05), (px, _y, pz) => { const q = flat(px - x, pz - z); return q > r * 0.9 ? red : { mat: white, tone: 1.02 }; });

  // ── pancakes with butter, berries and syrup. Somebody has brought a sledge ──
  const P: Vec3 = [0.12, 0.07, 0.72];
  plate(P[0], P[2], 0.76);
  const cake = (n: number): Vec3 => [P[0] + 0.03 * Math.sin(n * 2.3), P[1] + 0.045 + n * 0.1, P[2] + 0.03 * Math.cos(n * 1.7)];
  const flap = scene.part({ pivot: cake(4), axis: [1, 0, 0] });
  for (let n = 0; n < 5; n++) { const c = cake(n); scene.add(uneven(cylinder(c[0], c[1], c[2], 0.5 - n * 0.012, 0.045, 0.04), 0.02, 5, n), (x, y, z, _nx, ny) => (Math.abs(ny) > 0.55 ? { mat: brown, tone: flat(x - c[0], z - c[2]) > 0.42 ? 1.35 : 1.05 + 0.2 * noise(x * 7, y, z * 7) } : { mat: cream, tone: 0.98 }), { part: n === 4 ? flap : undefined }); }
  const top = cake(4)[1] + 0.05;
  scene.add(tipped(box(P[0], top + 0.04, P[2], 0.1, 0.045, 0.1, 0.012), [P[0], top, P[2]], [0, 1, 0], 0.4), { mat: yellow, tone: 1.15 }, { part: flap });
  const syrup = kit.mat("syrup", { surface: "roof", gain: 0.95, glow: 0.12 });
  scene.add(uneven(cylinder(P[0], top + 0.006, P[2], 0.27, 0.016, 0.01), 0.05, 5, 7), syrup, { part: flap });
  for (const [a, long] of [[0.2, 0.42], [1.35, 0.5], [2.1, 0.3], [2.9, 0.46], [4.2, 0.34], [5.3, 0.44]] as const) { const [cx, cz] = [Math.cos(a), Math.sin(a)]; scene.add(melted(0.03, capsule([P[0] + cx * 0.49, top - 0.03, P[2] + cz * 0.49], [P[0] + cx * 0.53, top - long, P[2] + cz * 0.53], 0.036), sphere(P[0] + cx * 0.535, top - long - 0.01, P[2] + cz * 0.535, 0.048)), syrup); }
  for (const [x, z, m] of [[-0.3, 0.52, red], [-0.18, 0.6, blue], [0.46, 0.42, red], [0.56, 0.28, blue], [0.36, 0.55, blue]] as const) scene.add(sphere(P[0] + x, 0.14, P[2] + z, 0.062), (px, py) => ({ mat: m === blue ? kit.mat("berry", { surface: "water", gain: 0.62 }) : m, tone: px < P[0] + x - 0.02 && py > 0.16 ? 1.6 : 1.05 }));
  const S: Vec3 = [P[0] + 0.17, top + 0.02, P[2] + 0.18];
  const sledge = scene.part({ pivot: S, axis: [-0.72, 0, 0.7], near: { reach: 0.24, at: [S[0], S[1] + 0.2, S[2]], turn: 0.12 } });
  scene.put(new Thing().add(box(0, 0.045, 0, 0.09, 0.014, 0.16, 0.01), red).add(together(...[-0.07, 0.07].map((x) => capsule([x, 0.018, -0.15], [x, 0.03, 0.18], 0.016))), steel).with(person(kit, { coat: "leaf", legs: "water", hat: "hood", hatMat: "cloth", sits: true, wave: true }), [0, 0.0, -0.05], 0, 0.92), S, { yaw: 0.8, size: 1.1, part: sledge });

  // ── the toaster, with two slices that wait for their moment ──
  const T: Vec3 = [-1.22, 0, -0.72];
  scene.put(new Thing().add(without(box(0, 0.36, 0, 0.56, 0.32, 0.34, 0.12), box(0, 0.62, -0.13, 0.4, 0.2, 0.065), box(0, 0.62, 0.13, 0.4, 0.2, 0.065)), (x, y, z, _nx, ny) => (y < 0.12 ? dark : ny > 0.7 && Math.abs(Math.abs(z) - 0.13) < 0.085 && Math.abs(x) < 0.42 ? dark : { mat: steel, tone: 0.92 + 0.35 * Math.exp(-(((y - 0.52) / 0.05) ** 2)) - 0.2 * Math.exp(-(((y - 0.24) / 0.05) ** 2)) })).add(together(box(0.6, 0.42, 0, 0.05, 0.03, 0.09, 0.015), capsule([0.56, 0.24, 0.12], [0.6, 0.24, 0.12], 0.045)), red).add(together(...[-0.4, 0.4].map((x) => box(x, 0.03, 0, 0.09, 0.03, 0.28, 0.01))), dark), T, { yaw: 0.35 });
  const toast = [-0.13, 0.13].map((z, i) => {
    const at: Vec3 = [T[0] + z * Math.sin(0.35), 0.62, T[2] + z * Math.cos(0.35)];
    const part = scene.part({ pivot: at, axis: [Math.sin(0.35), 0, Math.cos(0.35)], near: { reach: 0.42, at: [T[0], 0.7, T[2]], move: [0, 0.14, 0], stays: 0.8 } });
    scene.put(new Thing().add(melted(0.03, box(0, 0, 0, 0.3, 0.26, 0.036, 0.03), capsule([-0.2, 0.23, 0], [0.2, 0.23, 0], 0.075)), (x, y, _z, _nx, _ny, nz) => (Math.abs(nz) < 0.6 || Math.abs(x) > 0.27 || y > 0.27 ? { mat: brown, tone: 1 } : { mat: cream, tone: 0.9 - 0.2 * noise(x * 7, y * 7, i) })), at, { yaw: 0.35, part });
    return part;
  });

  // ── a red pot, and a mug it pours into ──
  const C: Vec3 = [0.66, 0, -1.08];
  const pot = scene.part({ pivot: [C[0], 0.5, C[2]], axis: [0, 0, 1], near: { reach: 0.42, at: [C[0], 0.5, C[2]], turn: -0.12 } });
  scene.put(
    new Thing()
      .add(lathe([0, 0, 0], [[0, 0.31], [0.05, 0.34], [0.5, 0.27], [0.8, 0.2], [0.84, 0.21]]), (x, y, z) => (y > 0.78 || y < 0.05 ? dark : flat(fract((Math.atan2(z, x) / 6.2832) * 9 + (Math.floor(y / 0.17) % 2) * 0.5) - 0.5, fract(y / 0.17) - 0.5) < 0.2 ? white : red))
      .add(together(cone(0, 0.88, 0, 0.19, 0.06, 0.05), sphere(0, 0.97, 0, 0.05)), (_x, y) => (y > 0.93 ? dark : red))
      .add(capsule([0.24, 0.36, 0], [0.5, 0.74, 0], 0.062), { mat: red, tone: 1.05 })
      .add(melted(0.02, capsule([-0.24, 0.7, 0], [-0.5, 0.66, 0], 0.036), capsule([-0.5, 0.66, 0], [-0.46, 0.3, 0], 0.036), capsule([-0.46, 0.3, 0], [-0.3, 0.2, 0], 0.036)), dark),
    C,
    { part: pot }
  );
  const M: Vec3 = [1.62, 0, -0.74];
  scene.put(new Thing().add(without(lathe([0, 0, 0], [[0, 0.17], [0.03, 0.2], [0.36, 0.2]]), cylinder(0, 0.27, 0, 0.165, 0.18)), (_x, y) => (Math.abs(y - 0.2) < 0.06 ? yellow : white)).add(cylinder(0, 0.29, 0, 0.17, 0.012), { mat: kit.mat("coffee", { surface: "wood", gain: 0.62 }), tone: 1 }).add(tipped(ring(0.25, 0.2, 0, 0.085, 0.026), [0.25, 0.2, 0], [1, 0, 0], Math.PI / 2), white).with(kit.steam(50, 0.07), [0, 0.34, 0]), M);

  // ── an egg in its cup, and who lives in it ──
  const E: Vec3 = [-1.38, 0, 0.56];
  scene.add(lathe(E, [[0, 0.17], [0.04, 0.16], [0.1, 0.07], [0.16, 0.08], [0.3, 0.2], [0.33, 0.21]]), (x, y, z) => (Math.abs(y - 0.24) < 0.03 ? red : fract((Math.atan2(z - E[2], x - E[0]) / 6.2832) * 8) < 0.2 && y > 0.2 ? blue : white));
  const shell = kit.mat("shell", { surface: "wall", gain: 1.08, grain: 0.05 });
  const [blunt, tall] = [ellipsoid(E[0], 0.42, E[2], 0.2, 0.22, 0.2), ellipsoid(E[0], 0.42, E[2], 0.2, 0.3, 0.2)];
  const crack = (x: number, z: number) => 0.5 + 0.03 * Math.asin(Math.sin(Math.atan2(z - E[2], x - E[0]) * 7));
  const eggSkin = shape((x, y, z) => Math.abs((y > 0.42 ? tall : blunt).dist(x, y, z)) - 0.02, [E[0], 0.45, E[2]], 0.36);
  scene.add(shape((x, y, z) => Math.max(eggSkin.dist(x, y, z), y - crack(x, z), 0.2 - y), [E[0], 0.4, E[2]], 0.34), shell);
  const lid = scene.part({ pivot: [E[0] - 0.15, 0.54, E[2]], axis: [0, 0, 1], near: { reach: 0.32, at: [E[0], 0.5, E[2]], turn: 0.55, stays: 1 } });
  scene.add(shape((x, y, z) => Math.max(eggSkin.dist(x, y, z), crack(x, z) - 0.004 - y), [E[0], 0.6, E[2]], 0.28), shell, { part: lid });
  const chick = scene.part({ pivot: [E[0], 0.4, E[2]], shown: [0, 0.26, 0], near: { reach: 0.32, at: [E[0], 0.5, E[2]], move: [0, 0.1, 0], stays: 0.9 } });
  const down = kit.mat("down", { surface: "light", gain: 1.02, glow: 0.3 });
  scene.put(new Thing().add(melted(0.02, sphere(0, 0, 0, 0.12), sphere(0, 0.13, 0.015, 0.09), ellipsoid(-0.11, 0.0, 0, 0.03, 0.055, 0.06), ellipsoid(0.11, 0.0, 0, 0.03, 0.055, 0.06)), down).add(ellipsoid(0, 0.12, 0.105, 0.026, 0.02, 0.04), orange).add(together(sphere(-0.045, 0.155, 0.085, 0.015), sphere(0.045, 0.155, 0.085, 0.015)), kit.mat("black"), { shadow: false }), [E[0], 0.36, E[2]], { yaw: 0.4, part: chick });

  // ── a bowl of cereal that somebody rows on ──
  const B: Vec3 = [1.42, 0, 0.46];
  scene.add(without(shape((x, y, z) => Math.max(flat(x - B[0], z - B[2]) - 0.26 - 0.34 * Math.sqrt(clamp(y / 0.36, 0, 1)), y - 0.38, -y) * 0.75, [B[0], 0.2, B[2]], 0.66), shape((x, y, z) => (flat(x - B[0], z - B[2]) - 0.2 - 0.34 * Math.sqrt(clamp((y - 0.05) / 0.32, 0, 1))) * 0.75, [B[0], 0.25, B[2]], 0.6)), (_x, y) => (Math.abs(y - 0.3) < 0.035 ? orange : { mat: blue, tone: 1.05 }));
  scene.add(cylinder(B[0], 0.27, B[2], 0.5, 0.012), { mat: white, tone: 1.02 });
  for (let i = 0; i < 30; i++) { const a = i * 2.4; const r = 0.08 + 0.4 * Math.sqrt(kit.rnd()); if (Math.abs(r - 0.25) < 0.12) continue; const at: Vec3 = [B[0] + Math.cos(a) * r, 0.295, B[2] + Math.sin(a) * r]; scene.add(ring(...at, 0.042, 0.021), { mat: [orange, yellow, brown, pink][i % 4], tone: 1.15 }); }
  const boat = scene.part({ pivot: [B[0], 0.3, B[2]], axis: [0, 1, 0], swing: 0.12, beats: 2, near: { reach: 0.42, at: [B[0], 0.42, B[2]], turn: 0.4 } });
  scene.put(kit.boat(0.56, { hull: "cloth", stripe: "cloth", oars: true }).with(person(kit, { coat: "pine", legs: "dark", hat: "straw", hatMat: "wall", sits: true }), [0, 0.08, -0.02], 0, 0.92), [B[0], 0.27, B[2] + 0.24], { yaw: Math.PI / 2, part: boat });

  // ── a little radio, juice, honey and the bee that found it ──
  const D: Vec3 = [-0.36, 0, -1.6];
  const radio = scene.part({ pivot: D, axis: [0, 0, 1], near: { reach: 0.4, at: [D[0], 0.3, D[2]], turn: 0.07 } });
  scene.add(melted(0.02, box(D[0], 0.27, D[2], 0.42, 0.25, 0.15, 0.06)), (x, y, _z, _nx, _ny, nz) => { const [u, v] = [x - D[0], y - 0.27]; if (nz > 0.6) { if (flat(u + 0.17, v) < 0.17) return fract((x + y) / 0.05) < 0.4 || fract((x - y) / 0.05) < 0.4 ? { mat: yellow, tone: 0.85 } : dark; if (Math.abs(v - 0.09) < 0.06 && u > 0.04 && u < 0.34) return Math.abs(u - 0.2) < 0.012 ? red : cream; if (flat(u - 0.1, v + 0.1) < 0.04 || flat(u - 0.26, v + 0.1) < 0.04) return cream; } return { mat: leaf, tone: 1.05 }; }, { part: radio });
  scene.add(pole([D[0] + 0.32, 0.5, D[2]], [D[0] + 0.6, 1.02, D[2]], 0.016), steel, { part: radio });
  const J: Vec3 = [-0.92, 0, 1.42];
  scene.add(lathe(J, [[0, 0.12], [0.4, 0.15]]), (_x, y) => (y > 0.33 ? { mat: kit.mat("glass", { surface: "snow", gain: 1.05 }), tone: 1 } : { mat: orange, tone: 1.15 }));
  scene.add(tipped(cylinder(J[0] + 0.15, 0.42, J[2], 0.1, 0.02), [J[0] + 0.15, 0.42, J[2]], [0, 0, 1], 1.35), (x, y, z) => (Math.abs(fract((Math.atan2(y - 0.42, z - J[2]) / 6.2832) * 8) - 0.5) < 0.1 || Math.hypot(x - J[0] - 0.15, y - 0.42, z - J[2]) > 0.082 ? cream : orange));
  const H: Vec3 = [1.0, 0, 1.5];
  scene.add(lathe(H, [[0, 0.16], [0.05, 0.2], [0.22, 0.2], [0.27, 0.15], [0.31, 0.16]]), (_x, y) => (y > 0.27 ? white : { mat: kit.mat("honey", { surface: "light", gain: 0.92, glow: 0.18 }), tone: 1 }));
  scene.add(together(pole([H[0], 0.24, H[2]], [H[0] + 0.24, 0.64, H[2] - 0.06], 0.02), tipped(cylinder(H[0] + 0.02, 0.3, H[2], 0.05, 0.05, 0.02), [H[0], 0.3, H[2]], [0, 0, 1], -0.5)), { mat: brown, tone: 1.2 });
  const Z: Vec3 = [H[0] - 0.3, 0.62, H[2] + 0.1];
  const bee = scene.part({ pivot: [H[0], 0.6, H[2]], axis: [0, 1, 0], swing: 0.5, move: [0, 0.05, 0], beats: 3, near: { reach: 0.34, at: [H[0], 0.5, H[2]], turn: 0.9, move: [0, 0.14, 0] } });
  scene.add(ellipsoid(...Z, 0.05, 0.05, 0.075), (_x, _y, z) => (fract((z - Z[2]) / 0.05) < 0.5 ? { mat: kit.mat("black"), tone: 1 } : { mat: down, tone: 1.1 }), { part: bee });
  scene.add(together(...[-1, 1].map((s) => tipped(ellipsoid(Z[0] + s * 0.05, Z[1] + 0.06, Z[2], 0.055, 0.012, 0.035), Z, [0, 0, 1], s * 0.5))), kit.mat("wing", { surface: "snow", gain: 1.1, glow: 0.3 }), { part: bee, shadow: false });
  // A fork and a knife, and a napkin under them.
  scene.add(tipped(box(-0.82, 0.012, 0.86, 0.13, 0.012, 0.42), [-0.82, 0, 0.86], [0, 1, 0], 0.12), (x, _y, z) => (Math.abs(fract(x / 0.09) - 0.5) < 0.1 && Math.abs(z - 0.86) < 0.4 ? pink : { mat: red, tone: 1.1 }));
  scene.add(tipped(together(capsule([-0.82, 0.045, 1.18], [-0.82, 0.045, 0.72], 0.02), ...[-0.045, -0.015, 0.015, 0.045].map((x) => capsule([-0.82 + x, 0.05, 0.7], [-0.82 + x, 0.055, 0.52], 0.012))), [-0.82, 0, 0.86], [0, 1, 0], 0.12), steel);

  // Ants have found the table. Each of them carries something, and the first one knows the way.
  const loads: Thing[] = [
    new Thing().add(melted(0.02, ellipsoid(0, 0, 0, 0.05, 0.04, 0.05), sphere(0, -0.03, 0.012, 0.028)), red).add(cylinder(0, 0.04, 0, 0.032, 0.008), leaf),
    new Thing().add(sphere(0, -0.012, 0, 0.034), kit.mat("berry", { surface: "water", gain: 0.62 })),
    new Thing().add(box(0, -0.01, 0, 0.034, 0.026, 0.034, 0.006), { mat: yellow, tone: 1.12 }),
    new Thing().add(ring(0, -0.022, 0, 0.034, 0.016), orange),
    new Thing().add(box(0, -0.012, 0, 0.04, 0.024, 0.03, 0.01), { mat: cream, tone: 1 }),
    new Thing().add(ellipsoid(0, -0.02, 0, 0.026, 0.012, 0.052), leaf),
  ];
  const first: Vec3 = [0.12, 0, 1.86];
  const black = kit.mat("black");
  const ants = loads.map((load, i) => {
    const at: Vec3 = [first[0] - i * 0.26, 0, first[2]];
    const front: Vec3 = [1, 0, 0];
    const who = scene.follower(i ? { home: at, front, after: { who: 0, gap: i * 0.26 } } : { home: at, front, from: [-1.05, 0, 1.72], to: [0.95, 0, 1.98], speed: 1.1, strolls: 7 });
    const ant = new Thing()
      .add(together(ellipsoid(0, 0.05, -0.062, 0.033, 0.03, 0.044), ellipsoid(0, 0.05, -0.004, 0.019, 0.02, 0.028), sphere(0, 0.06, 0.05, 0.027)), black)
      .add(together(...[-1, 1].flatMap((s) => [...[-0.034, 0, 0.034].map((z) => capsule([s * 0.012, 0.05, z * 0.5], [s * 0.066, 0.004, z * 1.5], 0.0095)), capsule([s * 0.01, 0.075, 0.062], [s * 0.03, 0.1, 0.098], 0.008), capsule([s * 0.014, 0.055, 0.02], [s * 0.026, 0.105, 0.026], 0.0085)])), black, { shadow: false })
      .with(load, [0, 0.145, 0.02]);
    scene.put(ant, at, { yaw: Math.PI / 2, size: 1.45, part: scene.part({ pivot: at, axis: front, swing: 0.13, start: i, with: { who, pace: 30 } }) });
    return who;
  });

  const crumbs = scene.burst({ at: [T[0], 0.72, T[2]], count: 60, mat: [brown, cream], r: 0.024, speed: 1.3, gravity: 2.4, seconds: 1.1, spread: 0.8, wide: 0.2, light: [1, 1, 0, 0] });
  const pour = scene.burst({ at: [M[0], 0.98, M[2]], count: 110, mat: kit.mat("poured coffee", { surface: "wood", gain: 0.8, glow: 0.1 }), r: 0.032, speed: 0.55, gravity: 2.2, seconds: 0.6, spread: 0.1, way: [0, -1, 0], wide: 0.02, light: [1, 1, 0, 0] });
  const tune = scene.burst({ at: [D[0], 0.62, D[2] + 0.12], count: 30, mat: [kit.mat("note", { surface: "cloth", gain: 1.1, glow: 0.4, soft: true }), kit.mat("note gold", { surface: "light", gain: 1.1, glow: 0.5, soft: true })], r: 0.04, speed: 0.75, gravity: -0.15, seconds: 1.8, spread: 0.8, wide: 0.2, light: [1, 1, 0, 0] });
  const milk = scene.burst({ at: [B[0], 0.34, B[2]], count: 60, mat: white, r: 0.028, speed: 1.0, gravity: 2.4, seconds: 0.85, spread: 1, wide: 0.24, light: [1, 1, 0, 0] });
  const peep = scene.burst({ at: [E[0], 0.92, E[2]], count: 16, mat: [down, kit.mat("heart", { surface: "cloth", gain: 1.2, glow: 0.4, soft: true })], r: 0.034, speed: 0.6, gravity: 0, seconds: 1.2, spread: 0.9, light: [1, 1, 0, 0] });
  scene.spot("Make the toast jump", [T[0], 0.7, T[2]], 0.42, act.hop(toast[0], 0.95, 0.95, { turn: 0.5 }), act.hop(toast[1], 0.95, 0.8, { turn: -0.5, after: 0.12 }), act.burst(crumbs));
  scene.spot("Pour the coffee", [C[0], 0.5, C[2]], 0.42, act.go(pot, 4.6, { turn: -0.85, move: [0.36, 0.72, 0.16] }), act.burst(pour, 1.55), act.burst(pour, 2.05), act.burst(pour, 2.55));
  scene.spot("Flip the top pancake", [P[0] - 0.2, top, P[2]], 0.34, act.spin(flap, 1.25, 1, { move: [0, 1.05, 0] }), act.spin(sledge, 1.25, 1, { move: [0, 1.35, 0] }));
  scene.spot("Sledge down the syrup", [S[0] + 0.05, S[1] + 0.2, S[2]], 0.24, act.go(sledge, 3.6, { move: [0.62, -top + 0.05, 0.64] }), act.bow(sledge, 1.3, [0.05, 0.3, 0.05], 0.05), act.bow(sledge, 1.4, [0.25, 0.42, 0.25], 2.2));
  scene.spot("Wake the chick", [E[0], 0.5, E[2]], 0.32, act.go(lid, 3.4, { turn: 1.5, move: [-0.06, 0.04, 0] }), act.go(chick, 3.4, { move: [0, 0.26, 0], after: 0.02 }), act.hop(chick, 0.35, 0.06, { after: 1.4 }), act.hop(chick, 0.35, 0.06, { after: 1.75 }), act.burst(peep, 1.4));
  scene.spot("Row across the cereal", [B[0], 0.42, B[2]], 0.42, act.spin(boat, 4.2, 1), act.burst(milk, 0.4), act.burst(milk, 2.2));
  scene.spot("Turn up the radio", [D[0], 0.3, D[2]], 0.4, act.swing(radio, 2, { turn: 0.16 }), act.hop(radio, 0.35, 0.09), act.hop(radio, 0.35, 0.09, { after: 0.5 }), act.hop(radio, 0.35, 0.09, { after: 1.0 }), act.burst(tune), act.burst(tune, 0.9));
  scene.spot("Make the ants jump", { who: ants[0], at: [first[0], 0.14, first[2]] }, 0.2, ...[0, 0.9].flatMap((later) => ants.map((who, i) => act.hop({ who }, 0.4, 0.13, { after: later + i * 0.11 }))));
  scene.spot("Tease the bee", [H[0], 0.5, H[2]], 0.34, act.spin(bee, 2.6, 4, { move: [0, 0.3, 0] }));
  return scene;
}

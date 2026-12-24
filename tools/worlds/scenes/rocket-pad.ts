import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, flag, lathe, leaning, person, wheel } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, type Vec3 } from "../shapes";

export function rocketPad(): Scene {
  const scene = new Scene("rocket-pad", "Launch day", { rock: "#A9A6B8", grass: "#8DB255", wall: "#FFE6C2", roof: "#F06A35", wood: "#A0704A", water: "#3E9DB8", light: "#FFD166", pine: "#3C8A62", cloth: "#EF4056", bloom: "#FF9CA8", metal: "#8C97B8", snow: "#FFFFFF" });
  scene.about = "A rocket that lifts off after a countdown and lands on its tail, a crowd, a fuel truck and an alligator.";
  scene.words = "space spaceship astronaut florida coast crocodile palms";
  scene.view = { yaw: -0.4, pitch: 0.27, distance: 18, target: [0, 0.75, 0] };
  scene.light = "dusk";
  scene.headroom = 0.1;
  scene.sky = skyLike("light-edge-of-night", { stops: ["#1B1E52", "#3C3F8F", "#8C62A8", "#F08A76", "#FFD9A0"] });
  const kit = new Kit(scene, 1969);
  const [concrete, asphalt, grass, sand, white, orange, red, steel, iron, black, blue, gold] = [kit.mat("rock"), kit.mat("iron"), kit.mat("grass"), kit.mat("sand"), kit.mat("white"), kit.mat("roof"), kit.mat("cloth"), kit.mat("metal"), kit.mat("iron"), kit.mat("black"), kit.mat("water"), kit.mat("brass")];

  const visor = kit.mat("visor", { surface: "water", gain: 0.55, glow: 0.2 });

  // ── the coast: a pad with a road round it, a lagoon in the corner ──
  const [W, D] = [2.42, 1.82];
  const P: Vec3 = [0.5, 0.16, -0.46];
  const R = 1.22;
  const lagoon = (x: number, z: number) => flat((x - 2.1) / 1.05, (z - 1.5) / 0.8) - 1 + 0.05 * Math.sin(Math.atan2(z - 1.5, x - 2.1) * 5);
  const ground = (x: number, z: number) => (lagoon(x, z) < 0 ? -0.1 * clamp(-lagoon(x, z) / 0.16, 0, 1) : 0) + 0.02 * noise(x * 1.4, 1, z * 1.4) * clamp(flat(x - P[0], z - P[2]) - 1.4, 0, 1);
  const way = (x: number, z: number) => Math.min(Math.abs(flat(x - P[0], z - P[2]) - R) - 0.14, Math.max(Math.abs(z + 0.42 - 0.1 * Math.sin(x * 2)) - 0.12, x + 0.7, -1.62 - x));
  kit.slab({
    w: W, d: D, deep: 0.62, hill: ground,
    paint: (x, z) => {
      const road = way(x, z);
      const q = flat(x - P[0], z - P[2]);
      if (road < 0) return Math.abs(q - R) < 0.018 && fract((Math.atan2(z - P[2], x - P[0]) / 6.283) * 22) < 0.5 ? { mat: white, tone: 0.9 } : { mat: asphalt, tone: 0.95 + 0.1 * noise(x * 6, 1, z * 6) };
      if (road < 0.03) return { mat: sand, tone: 0.9 };
      if (q < R) return { mat: concrete, tone: 0.86 + 0.08 * noise(x * 4, 2, z * 4) };
      const wet = lagoon(x, z);
      if (wet < 0.14 + 0.05 * noise(x * 4, 3, z * 4)) return { mat: sand, tone: 0.98 };
      return { mat: grass, tone: 0.92 + 0.2 * noise(x * 2.4, 1, z * 2.4) };
    },
    side: (x, y, z, below) => (below < 0.07 ? { mat: grass, tone: 0.8 } : { mat: fract((y + 0.03 * noise(x * 2, 1, z * 2)) / 0.24) < 0.4 ? kit.mat("wood") : sand, tone: 0.8 + 0.14 * noise(x * 6, y * 6, z * 6) }),
  });
  kit.pool((x, z) => Math.max(lagoon(x, z) + 0.03, x - W + 0.01, z - D + 0.01), -0.035, [1.9, 1.3], 1.4);

  // ── the pad: a table with a trench for the fire ──
  const table = (x: number, z: number) => { const [u, v] = [Math.abs(x - P[0]), Math.abs(z - P[2])]; return Math.max(u, v, (u + v) * 0.74) - 0.78; };
  const trench = (x: number, z: number) => Math.max(Math.abs(x - P[0]) - 0.17, P[2] - 0.2 - z);
  scene.add(shape((x, y, z) => Math.max(table(x, z) + 0.3 * clamp(y - 0.02, 0, 0.2), y - 0.16, -0.05 - y, -Math.max(trench(x, z), 0.03 - y)) * 0.8, [P[0], 0.05, P[2]], 1.05), (x, y, z, _nx, ny) => {
    if (y < 0.05 && trench(x, z) < 0.02 && ny > 0.4) return { mat: iron, tone: 0.8 };
    if (ny < 0.5) return fract((x + z) / 0.16) < 0.5 && y > 0.05 && Math.abs(trench(x, z)) > 0.05 ? { mat: gold, tone: 1 } : { mat: concrete, tone: 0.72 };
    const q = flat(x - P[0], z - P[2]);
    if (Math.abs(q - 0.5) < 0.022) return { mat: white, tone: 1 };
    return { mat: concrete, tone: (fract(x / 0.24) < 0.08 || fract(z / 0.24) < 0.08 ? 0.82 : 1.04) - 0.3 * clamp(0.34 - q, 0, 0.3) };
  });
  scene.add(together(...[0, 1, 2, 3].map((i) => { const a = 0.785 + i * 1.571; return pole([P[0] + Math.cos(a) * 0.3, P[1] - 0.02, P[2] + Math.sin(a) * 0.3], [P[0] + Math.cos(a) * 0.19, P[1] + 0.14, P[2] + Math.sin(a) * 0.19], 0.03); }), ring(P[0], P[1] + 0.13, P[2], 0.2, 0.026)), { mat: steel, tone: 0.9 });

  scene.add(box(P[0], 0.06, P[2] + 0.28, 0.19, 0.024, 0.54), { mat: iron, tone: 0.8 });

  // ── the rocket, with its fire waiting inside ──
  const rocket = scene.part({ pivot: P });
  const [B, H] = [P[1] + 0.2, 1.62];
  scene.add(lathe([P[0], B, P[2]], [[0.0, 0.13], [0.06, 0.175], [0.2, 0.195], [0.7, 0.2], [1.06, 0.2], [1.24, 0.185], [1.4, 0.15], [1.54, 0.09], [H, 0.0]]), (x, y, z) => {
    const [v, a] = [y - B, Math.atan2(z - P[2], x - P[0])];
    if (v > 1.36) return { mat: orange, tone: 1 };
    if (v > 1.31 || Math.abs(v - 0.98) < 0.022) return { mat: steel, tone: 0.9 };
    if (v < 0.16) return { mat: orange, tone: 0.95 };
    if (v > 0.2 && v < 0.36) return fract((a / 6.283) * 8 + (v > 0.28 ? 0.5 : 0)) < 0.5 ? { mat: black, tone: 1.3 } : { mat: white, tone: 0.98 };
    const port = flat((a - 1.95) * 0.2, v - 1.13);
    if (port < 0.045) return { mat: kit.mat("lit2"), tone: 1 };
    if (port < 0.075) return { mat: gold, tone: 1 };
    if (flat((a - 1.95) * 0.2, v - 0.82) < 0.07) return { mat: blue, tone: 1 };
    return { mat: white, tone: 0.98 };
  }, { part: rocket });
  for (let i = 0; i < 4; i += 1) {
    const a = 0.4 + i * 1.571;
    const [cx, cz] = [P[0] + Math.sin(a) * 0.265, P[2] + Math.cos(a) * 0.265];
    scene.add(lathe([cx, B - 0.02, cz], [[0, 0.05], [0.05, 0.075], [0.62, 0.078], [0.74, 0.05], [0.84, 0]]), (_x, y) => (y > B + 0.6 ? { mat: orange, tone: 1.05 } : Math.abs(y - B - 0.12) < 0.03 || Math.abs(y - B - 0.5) < 0.025 ? { mat: steel, tone: 0.8 } : { mat: white, tone: 0.94 }), { part: rocket });
    scene.add(cone(cx, B - 0.05, cz, 0.07, 0.03, 0.04), { mat: iron, tone: 1.1 }, { part: rocket });
  }
  scene.add(cone(P[0], B - 0.04, P[2], 0.13, 0.07, 0.06), { mat: iron, tone: 1.1 }, { part: rocket });
  const fire = scene.part({ pivot: P, shown: [0, -0.62, 0] });
  const [hot, flame] = [kit.mat("glow"), kit.mat("blaze", { surface: "roof", gain: 1.05, glow: 0.95 })];
  scene.add(shape((x, y, z) => { const v = (B + 0.64 - y) / 0.6; const r = 0.115 * Math.sqrt(clamp(1 - v, 0, 1)) * (0.8 + 0.4 * clamp(v * 4, 0, 1)); return Math.max(flat(x - P[0], z - P[2]) - r, y - B - 0.66, B + 0.04 - y) * 0.7; }, [P[0], B + 0.34, P[2]], 0.36), (x, y, z) => ({ mat: flat(x - P[0], z - P[2]) < 0.07 || y > B + 0.42 ? hot : flame, tone: 1 }), { part: fire, shadow: false });

  // ── the tower: a lattice, a lift, an arm to the hatch ──
  const T: Vec3 = [P[0] + 0.68, 0.1, P[2] - 0.08];
  const [TW, TH] = [0.15, 2.05];
  const levels = Array.from({ length: 9 }, (_, i) => T[1] + (i / 8) * TH);
  scene.add(together(...[-1, 1].flatMap((a) => [-1, 1].map((b) => pole([T[0] + a * TW, T[1] - 0.05, T[2] + b * TW], [T[0] + a * TW, T[1] + TH, T[2] + b * TW], 0.022)))), { mat: orange, tone: 1.0 });
  for (const [i, y] of levels.entries()) {
    scene.add(together(...[-1, 1].flatMap((s) => [pole([T[0] - TW, y, T[2] + s * TW], [T[0] + TW, y, T[2] + s * TW], 0.017), pole([T[0] + s * TW, y, T[2] - TW], [T[0] + s * TW, y, T[2] + TW], 0.017)])), { mat: orange, tone: 1.1 });
    if (i < 8) scene.add(together(pole([T[0] + (i % 2 ? -TW : TW), y, T[2] + TW], [T[0] + (i % 2 ? TW : -TW), levels[i + 1], T[2] + TW], 0.014), pole([T[0] - TW, y, T[2] + (i % 2 ? -TW : TW)], [T[0] - TW, levels[i + 1], T[2] + (i % 2 ? TW : -TW)], 0.014)), { mat: orange, tone: 0.85 });
  }
  scene.add(together(box(T[0], T[1] + TH + 0.02, T[2], TW + 0.04, 0.025, TW + 0.04, 0.005), pole([T[0], T[1] + TH, T[2]], [T[0], T[1] + TH + 0.46, T[2]], 0.016)), steel);
  scene.disc({ at: [T[0], T[1] + TH + 0.48, T[2]], faces: [-0.3, 0.2, 1], r: 0.045, mat: flame, moves: DISC.twinkle });
  const lift = scene.part({ pivot: T });
  scene.add(box(T[0], T[1] + 0.16, T[2] + 0.02, 0.09, 0.12, 0.09, 0.01), (_x, y) => (Math.abs(y - T[1] - 0.18) < 0.045 ? kit.mat("lit2") : { mat: kit.mat("trim"), tone: 1 }), { part: lift });
  const ARM: Vec3 = [T[0] - TW, B + 1.13, T[2] + 0.08];
  const arm = scene.part({ pivot: [T[0] - TW, ARM[1], T[2] + 0.08], axis: [0, 1, 0] });
  scene.add(together(box(ARM[0] - 0.12, ARM[1] - 0.07, ARM[2], 0.14, 0.02, 0.05, 0.004), box(ARM[0] - 0.12, ARM[1] + 0.05, ARM[2] + 0.045, 0.14, 0.012, 0.01), box(ARM[0] - 0.12, ARM[1] + 0.05, ARM[2] - 0.045, 0.14, 0.012, 0.01)), { mat: orange, tone: 1.1 }, { part: arm });
  scene.add(box(ARM[0] - 0.27, ARM[1], ARM[2], 0.055, 0.09, 0.07, 0.012), { mat: white, tone: 0.95 }, { part: arm });

  // ── the fuel truck on the ring road ──
  const truck = scene.part({ pivot: [P[0], 0, P[2]], axis: [0, 1, 0] });
  const lorry = new Thing()
    .add(tipped(cylinder(0, 0.2, -0.06, 0.1, 0.2, 0.05), [0, 0.2, -0.06], [1, 0, 0], Math.PI / 2), (_x, _y, z) => (Math.abs(z + 0.06) < 0.045 ? { mat: red, tone: 1 } : { mat: white, tone: 1 }))
    .add(together(box(0, 0.17, 0.23, 0.095, 0.085, 0.07, 0.02), box(0, 0.27, 0.21, 0.08, 0.05, 0.05, 0.015)), (_x, y, z) => (y > 0.24 && y < 0.305 && z > 0.2 ? kit.mat("lit2") : { mat: red, tone: 1 }))
    .add(box(0, 0.085, 0, 0.07, 0.022, 0.28, 0.006), iron);
  for (const s of [-1, 1]) for (const z of [-0.18, -0.06, 0.2]) lorry.with(wheel(kit, 0.055, 0.03, black, steel), [s * 0.09, 0.055, z]);
  const start = 0.3;
  scene.put(lorry, [P[0] + Math.sin(start) * R, 0.005, P[2] + Math.cos(start) * R], { yaw: start + Math.PI / 2, size: 1.12, part: truck });

  // ── the control room: screens in the window, a dish and a flag on the roof ──
  const C: Vec3 = [-1.66, 0, -0.98];
  for (const [z, r] of [[-0.2, 0.11], [0.06, 0.09], [0.3, 0.12]] as const) scene.put(kit.bush(r, "leaf"), [C[0] - 0.58, -0.07, C[2] + z]);
  scene.add(box(C[0], 0.22, C[2], 0.52, 0.37, 0.42, 0.012), (x, y, z, nx, _ny, nz) => {
    const [u, v] = [nz > 0.5 ? x - C[0] : z - C[2], y];
    const wide = nz > 0.5 ? 0.42 : 0.32;
    if ((nz > 0.5 || nx > 0.5) && Math.abs(v - 0.34) < 0.14 && Math.abs(u) < wide) {
      const cell = [Math.floor((u + 1) / 0.14), Math.floor(v / 0.1)];
      if (fract((u + 1) / 0.14) < 0.14) return { mat: iron, tone: 0.8 };
      return { mat: (cell[0] + cell[1]) % 3 === 0 ? kit.mat("screen", { surface: "water", gain: 1.1, glow: 0.8, group: 1 }) : kit.mat("lit2"), tone: 1 };
    }
    if (Math.abs(v - 0.55) < 0.024) return { mat: red, tone: 1 };
    return { mat: kit.mat("trim"), tone: 0.95 };
  });
  scene.lamp([C[0] + 0.1, 0.32, C[2] + 0.75], { reach: 0.9, power: 0.5, group: 1, halo: 0 });
  const DISH: Vec3 = [C[0] - 0.12, 0.9, C[2] - 0.05];
  scene.add(together(cylinder(DISH[0], 0.64, DISH[2], 0.1, 0.05), pole([DISH[0], 0.6, DISH[2]], [DISH[0], 0.88, DISH[2]], 0.03)), steel);
  const dish = scene.part({ pivot: DISH, axis: [0, 1, 0], swing: 0.4, beats: 1 });
  const bowl = new Thing().add(shape((x, y, z) => { const q = flat(x, y); return Math.max(Math.abs(z - 1.3 * q * q) - 0.022, q - 0.27) * 0.7; }, [0, 0, 0.05], 0.32), (_x, _y, z, _nx, _ny, nz) => ({ mat: white, tone: nz > 0 && z > 0.05 ? 1.02 : 0.92 })).add(together(pole([0, 0, 0], [0, 0, 0.2], 0.015), sphere(0, 0, 0.21, 0.032)), red);
  scene.put(leaning(bowl, [1, 0, 0], -0.5), [DISH[0], DISH[1] + 0.06, DISH[2]], { yaw: -0.75, part: dish });
  const pennant = scene.part();
  scene.add(pole([C[0] + 0.38, 0.55, C[2] + 0.24], [C[0] + 0.38, 1.5, C[2] + 0.24], 0.016), { mat: steel, tone: 1.2 });
  scene.put(flag(kit, 0.001, ["cloth", "white"], { w: 0.34, tall: 0.22 }), [C[0] + 0.38, 1.46, C[2] + 0.24], { part: pennant });

  // ── a tank that breathes cold air, and a water tower ──
  const K: Vec3 = [-0.62, 0, -1.4];
  scene.add(together(...[0, 1, 2, 3].map((i) => pole([K[0] + Math.cos(i * 1.571 + 0.5) * 0.2, -0.02, K[2] + Math.sin(i * 1.571 + 0.5) * 0.2], [K[0] + Math.cos(i * 1.571 + 0.5) * 0.17, 0.3, K[2] + Math.sin(i * 1.571 + 0.5) * 0.17], 0.024))), steel);
  scene.add(sphere(K[0], 0.4, K[2], 0.26), (_x, y) => (Math.abs(y - 0.4) < 0.026 ? { mat: blue, tone: 1 } : { mat: white, tone: 1 }));
  scene.put(kit.steam(26, 0.08), [K[0] + 0.05, 0.64, K[2]]);
  const Q: Vec3 = [2.05, 0, -1.34];
  scene.add(together(cylinder(Q[0], 0.5, Q[2], 0.05, 0.5), ...[0, 1, 2].map((i) => pole([Q[0] + Math.cos(i * 2.094) * 0.24, -0.02, Q[2] + Math.sin(i * 2.094) * 0.24], [Q[0] + Math.cos(i * 2.094) * 0.13, 1.0, Q[2] + Math.sin(i * 2.094) * 0.13], 0.022))), steel);
  scene.add(melted(0.05, ellipsoid(Q[0], 1.14, Q[2], 0.27, 0.2, 0.27), cylinder(Q[0], 1.32, Q[2], 0.06, 0.04)), (x, y, z) => (Math.abs(y - 1.12) < 0.05 ? (fract((Math.atan2(z - Q[2], x - Q[0]) / 6.283) * 10) < 0.5 ? red : white) : { mat: white, tone: 0.95 }));

  // ── the crowd on the grass, their van, a camera, and the clock everybody looks at ──
  const fans: [number, number, number, Parameters<typeof person>[1]][] = [
    [-2.0, 1.0, 0.8, { coat: "cloth", legs: "water", hat: "cap", hatMat: "white", wave: true }],
    [-1.7, 1.2, 0.7, { coat: "water", legs: "dark", hat: "none", wave: true }],
    [-1.42, 0.98, 0.5, { coat: "light" as never, legs: "metal", hat: "straw", hatMat: "wall" }],
    [-2.04, 1.42, 0.7, { coat: "pine", legs: "wall", hat: "none" }],
    [-1.36, 1.46, 0.4, { coat: "bloom", legs: "wall", hat: "cap", hatMat: "bloom", wave: true }],
  ];
  const crowds = [0, 1].map(() => scene.part());
  for (const [i, [x, z, yaw, o]] of fans.entries()) {
    const coat = o?.coat === ("light" as never) ? kit.mat("brass") : o?.coat;
    scene.put(person(kit, { ...o, coat }).add(o?.hat === "none" ? ellipsoid(0, 0.4, -0.012, 0.063, 0.045, 0.06) : sphere(0, 0.37, 0, 0.02), kit.mat("dark")), [x, ground(x, z), z], { yaw: yaw + 1.2, size: i === 3 ? 0.76 : 0.96, part: crowds[i % 2] });
  }
  const V: Vec3 = [-2.06, 0, 0.36];
  const van = new Thing()
    .add(box(0, 0.24, 0, 0.17, 0.17, 0.34, 0.05), (x, y, z, nx) => (y > 0.27 && y < 0.36 && (Math.abs(nx) > 0.6 ? Math.abs(fract((z + 1) / 0.17) - 0.5) < 0.36 : Math.abs(x) < 0.13) ? { mat: visor, tone: 1 } : y > 0.24 ? { mat: white, tone: 1 } : { mat: blue, tone: 0.95 }))
    .add(box(0, 0.42, 0, 0.12, 0.012, 0.24, 0.004), steel);
  for (const s of [-1, 1]) for (const z of [-0.21, 0.21]) van.with(wheel(kit, 0.065, 0.035, black, kit.mat("trim")), [s * 0.15, 0.065, z]);
  scene.put(van, V, { yaw: 1.25, size: 1.05 });
  const EYE: Vec3 = [-1.0, 0, 1.24];
  scene.add(together(...[0, 1, 2].map((i) => pole([EYE[0] + Math.cos(i * 2.094 + 0.4) * 0.12, 0, EYE[2] + Math.sin(i * 2.094 + 0.4) * 0.12], [EYE[0], 0.3, EYE[2]], 0.014))), steel);
  const lens = new Thing().add(box(0, 0, -0.04, 0.05, 0.05, 0.05, 0.01), black).add(tipped(cylinder(0, 0, 0.09, 0.042, 0.09), [0, 0, 0.09], [1, 0, 0], Math.PI / 2), { mat: kit.mat("trim"), tone: 1 });
  scene.put(lens, [EYE[0], 0.34, EYE[2]], { yaw: 2.4 });
  scene.put(person(kit, { coat: "dark", legs: "metal", hat: "cap", hatMat: "dark" }), [EYE[0] - 0.13, 0, EYE[2] + 0.12], { yaw: 2.4, size: 0.96 });
  const N: Vec3 = [-0.36, -0.07, 1.58];
  scene.add(box(N[0], 0.05, N[2] - 0.02, 0.34, 0.1, 0.05, 0.01), concrete);
  scene.add(box(N[0], 0.33, N[2], 0.4, 0.24, 0.05, 0.012), (x, y, _z, _nx, _ny, nz) => (nz > 0.5 && Math.abs(x - N[0]) < 0.36 && Math.abs(y - 0.33) < 0.2 ? { mat: black, tone: 0.8 } : { mat: steel, tone: 1.1 }));
  const DIGITS: Record<string, string[]> = { "3": ["1110", "0001", "0110", "0001", "1110"], "2": ["1110", "0001", "0110", "1000", "1111"], "1": ["0100", "1100", "0100", "0100", "1110"], "0": ["0110", "1001", "1001", "1001", "0110"], ":": ["0", "1", "0", "1", "0"] };
  const amber = kit.mat("amber", { surface: "light", gain: 1, glow: 0.95 });
  const dots = (word: string, size: number, x0: number) => {
    const out: { at: Vec3; faces: Vec3; r: number; mat: number }[] = [];
    let across = x0;
    for (const c of word) { for (const [j, row] of DIGITS[c].entries()) for (const [i, bit] of [...row].entries()) if (bit === "1") out.push({ at: [across + i * size, 0.33 + (2 - j) * size, N[2] + 0.06], faces: [0, 0, 1], r: size * 0.62, mat: amber }); across += (DIGITS[c][0].length + 1) * size; }
    return out;
  };
  const idle = scene.part({ pivot: N });
  for (const d of dots("10:00", 0.03, N[0] - 0.285)) scene.disc({ ...d, moves: DISC.part + idle, tone: 1 });
  const count = ["3", "2", "1"].map((c) => burstOf(scene, { speed: 0.001, gravity: 0, seconds: 1.5 }, dots(c, 0.066, N[0] - 0.1).map((d) => ({ ...d, start: 0 }))));

  // ── the lagoon: palms, an alligator, a flamingo ──
  for (const [x, z, h, lean] of [[2.24, 0.42, 1.15, 0.12], [1.62, -1.58, 1.0, -0.1], [-1.06, -1.58, 1.05, 0.1]] as const) scene.put(kit.palm(h, { lean, fronds: 8, nuts: false }), [x, ground(x, z), z]);
  const A: Vec3 = [1.78, -0.06, 1.34];
  const scaly = kit.mat("pine");
  const gator = scene.part({ pivot: A, axis: [0, 1, 0], swing: 0.04, beats: 1, shown: [-0.3, 0.1, 0] });
  const jaw = scene.part({ pivot: [A[0] - 0.2, A[1] + 0.1, A[2] + 0.06], axis: [0.3, 0, 1], shown: [-0.3, 0.1, 0] });
  scene.add(melted(0.05, capsule([A[0] + 0.28, A[1] + 0.02, A[2] - 0.08], [A[0] - 0.12, A[1] + 0.05, A[2] + 0.03], 0.085), capsule([A[0] + 0.28, A[1] + 0.02, A[2] - 0.08], [A[0] + 0.56, A[1] + 0.01, A[2] + 0.06], 0.04), capsule([A[0] - 0.14, A[1] + 0.035, A[2] + 0.04], [A[0] - 0.44, A[1] + 0.03, A[2] + 0.13], 0.045)), (x, y, z) => ({ mat: scaly, tone: y > A[1] + 0.08 && fract((x - z * 0.3) / 0.07) < 0.4 ? 1.35 : 0.95 }), { part: gator });
  scene.add(melted(0.03, capsule([A[0] - 0.17, A[1] + 0.105, A[2] + 0.05], [A[0] - 0.44, A[1] + 0.09, A[2] + 0.13], 0.042), sphere(A[0] - 0.17, A[1] + 0.15, A[2] + 0.09, 0.036), sphere(A[0] - 0.19, A[1] + 0.15, A[2] + 0.01, 0.036)), { mat: scaly, tone: 1.15 }, { part: jaw });
  for (const [dx, dz] of [[-0.195, 0.115], [-0.215, 0.025]] as const) scene.add(sphere(A[0] + dx, A[1] + 0.16, A[2] + dz, 0.02), white, { part: jaw });
  for (let i = 0; i < 6; i += 1) scene.add(cone(A[0] - 0.24 - i * 0.034, A[1] + 0.065, A[2] + 0.105 + i * 0.011, 0.004, 0.013, 0.02), white, { part: jaw });
  const flamingo = new Thing().add(melted(0.02, ellipsoid(0, 0.32, -0.02, 0.055, 0.06, 0.1), capsule([0, 0.34, 0.06], [0, 0.44, 0.12], 0.02), capsule([0, 0.44, 0.12], [0, 0.55, 0.08], 0.018), sphere(0, 0.56, 0.1, 0.034)), { mat: kit.mat("bloom"), tone: 1.1 }).add(cone(0, 0.545, 0.15, 0.016, 0.004, 0.03), black).add(together(pole([0.01, 0, 0], [0.015, 0.28, -0.02], 0.012), pole([0.015, 0.16, 0], [-0.02, 0.2, 0.08], 0.011)), kit.mat("bloom"));
  for (const [x, z, yaw, size] of [[2.18, 1.0, -1.0, 1], [1.98, 0.9, 0.4, 0.82]] as const) scene.put(flamingo, [x, -0.05, z], { yaw, size });
  kit.tufts(170, [2.3, 1.7], ground, (x, z) => way(x, z) > 0.08 && flat(x - P[0], z - P[2]) > R + 0.2 && lagoon(x, z) > 0.1 && !(Math.abs(x - C[0]) < 0.62 && Math.abs(z - C[2]) < 0.52), { mat: "grass", flowers: ["white", "bloom"], often: 0.1 });

  // ── astronauts, by the steps of the pad ──
  const suit = (wave: boolean) => person(kit, { coat: orange, legs: orange, skin: "white", hat: "none", wave }).add(sphere(0, 0.385, 0, 0.076), white).add(ellipsoid(0, 0.385, 0.045, 0.056, 0.046, 0.044), { mat: visor, tone: 1 }).add(box(0, 0.27, -0.07, 0.05, 0.065, 0.03, 0.012), white);
  const crew = scene.part({ pivot: [-0.62, 0.02, 0.24] });
  for (const [i, [x, z]] of ([[-0.62, 0.3], [-0.78, 0.18], [-0.94, 0.06]] as const).entries()) scene.put(suit(i !== 1), [x, 0.01, z], { yaw: 1.0, size: 0.94, part: crew });

  // ── floodlights ──
  for (const [x, z, yaw] of [[-0.55, 0.62, 2.35], [1.72, 0.32, -2.2]] as const) {
    scene.add(pole([x, 0, z], [x, 0.52, z], 0.022), steel);
    const [sx, sz] = [Math.sin(yaw), Math.cos(yaw)];
    scene.add(tipped(box(x, 0.56, z, 0.08, 0.055, 0.045, 0.01), [x, 0.56, z], [0, 1, 0], yaw), iron);
    scene.disc({ at: [x + sx * 0.05, 0.57, z + sz * 0.05], faces: [sx, 0.35, sz], r: 0.055, mat: kit.mat("lit") });
    scene.lamp([x + sx * 0.3, 0.62, z + sz * 0.3], { reach: 1.5, power: 0.75, halo: 0.3 });
  }

  // ── what flies when something is touched ──
  const puff = kit.mat("plume", { surface: "snow", gain: 0.98, soft: true });
  const plume = [puff, kit.mat("smoke"), puff];
  const boom = burstOf(scene, { speed: 0.95, gravity: -0.05, seconds: 4 }, Array.from({ length: 280 }, (_, i) => { const a = i * 2.4; const out = 0.35 + 0.65 * fract(i * 0.618); return { at: [P[0] + Math.cos(a) * 0.16, P[1] + 0.02 + 0.1 * fract(i * 0.37), P[2] + Math.sin(a) * 0.16] as Vec3, faces: [Math.cos(a) * out, 0.1 + 0.3 * fract(i * 0.73), Math.sin(a) * out + 0.1] as Vec3, r: i % 5 === 0 ? 0.06 : 0.125, mat: i % 5 === 0 ? flame : plume[i % 3], tone: 0.72 + 0.4 * fract(i * 0.41), start: fract(i * 0.29) }; }));
  const cheer = scene.burst({ at: [-1.72, 0.55, 1.2], count: 90, mat: [red, gold, white, blue], r: 0.024, speed: 1.2, gravity: 1.6, seconds: 2, spread: 0.9, wide: 0.34, light: [1, 1, 0.4, 0.4] });
  const flash = scene.burst({ at: [EYE[0] + 0.14, 0.38, EYE[2] - 0.14], count: 26, mat: hot, r: 0.05, speed: 0.6, gravity: 0, seconds: 0.35, spread: 2, wide: 0.03, light: [1, 1, 1, 0] });
  const splash = scene.burst({ at: [A[0] - 0.4, 0.0, A[2] + 0.16], count: 46, mat: white, r: 0.024, speed: 0.8, gravity: 2.2, seconds: 0.8, spread: 0.9, wide: 0.12 });

  const UP: { move: Vec3; after: number } = { move: [0, 15, 0], after: 3.9 };
  scene.spot("Launch the rocket", [P[0], B + 0.72, P[2]], 0.6,
    act.go(idle, 9, { move: [0, 0, -0.25] }), ...count.map((c, i) => act.burst(c, 1.1 + i * 0.95)),
    act.go(arm, 14, { turn: 1.7, after: 0.2 }), act.burst(boom, 3.5), act.go(rocket, 10, UP), act.go(fire, 10, UP),
    ...[0, 1, 2, 3, 4].map((i) => act.go(fire, 3.4, { move: [0, -0.62, 0], after: 3.3 + i * 3.4 * 0.62 })),
    act.burst(boom, 12.1), act.hop(crowds[0], 0.5, 0.14, { after: 4.4 }), act.hop(crowds[1], 0.5, 0.16, { after: 4.7 }), act.burst(cheer, 13.8));
  scene.spot("Send the lift up the tower", [T[0], T[1] + 0.2, T[2] + 0.12], 0.2, act.go(lift, 6, { move: [0, 1.62, 0] }));
  scene.spot("Walk the astronauts out", [-0.78, 0.24, 0.18], 0.24, act.go(crew, 8, { move: [0.86, 0, 0.24] }), ...[0, 1, 2, 3, 4].map((i) => act.hop(crew, 0.6, 0.03, { after: i * 0.6 })));
  scene.spot("Drive the fuel truck round", [P[0] + Math.sin(start) * R, 0.2, P[2] + Math.cos(start) * R], 0.28, act.spin(truck, 6.5, 1));
  scene.spot("Turn the radar dish", [DISH[0] + 0.04, DISH[1] + 0.06, DISH[2]], 0.28, act.spin(dish, 4, 1));
  scene.spot("Raise or lower the flag", [C[0] + 0.52, 1.36, C[2] + 0.24], 0.2, act.flip(pennant, 1.6, { move: [0, -0.62, 0] }));
  scene.spot("Cheer with the crowd", [-1.72, 0.26, 1.18], 0.36, ...[0, 0.55, 1.1].flatMap((t) => [act.hop(crowds[0], 0.5, 0.15, { after: t }), act.hop(crowds[1], 0.5, 0.17, { after: t + 0.25 })]), act.burst(cheer, 0.2));
  scene.spot("Take a photo", [EYE[0], 0.36, EYE[2]], 0.17, act.burst(flash), act.burst(flash, 0.5), act.burst(flash, 1.0));
  scene.spot("Wake the alligator", [A[0] - 0.1, A[1] + 0.1, A[2] + 0.04], 0.3, act.go(gator, 4, { move: [-0.24, 0.04, 0.1] }), act.go(jaw, 4, { move: [-0.24, 0.04, 0.1] }), ...[0.8, 1.35].flatMap((t) => [act.hop(jaw, 0.5, 0.0, { turn: -0.75, after: t }), act.burst(splash, t - 0.6)]).slice(0, 3));
  scene.spot("Switch the control room's screens", [C[0], 0.34, C[2] + 0.43], 0.4, act.lamps(1));
  scene.spot("Switch the floodlights", [-0.55, 0.56, 0.62], 0.16, act.lamps(0));
  void pennant;
  return scene;
}

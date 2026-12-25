import { burstOf } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, pole, shape, sphere, together, turned, without, type Vec3 } from "../shapes";

export function dollsHouse(): Scene {
  const scene = new Scene("dolls-house", "Doll's house", { rock: "#A996E4", grass: "#7ED3A4", wall: "#FFE0C2", roof: "#F0627E", wood: "#B97F55", water: "#69B7EA", light: "#FFD56E", pine: "#2F9C93", cloth: "#E44A68", bloom: "#FFAFC6", metal: "#8D97B4", snow: "#FFFFFF" });
  scene.about = "Somebody is busy in every room behind the open front. On the rug, a toy car drives to your pointer.";
  scene.words = "dollhouse toys toy playroom piano kitchen bathroom attic ghost home family dog cute children";
  scene.view = { yaw: 0.3, pitch: 0.2, distance: 17, target: [0, 1.3, 0] };
  scene.light = "dusk";
  scene.lampColour = "#FFE4BE";
  scene.sky = skyLike("look-teal-desk", { stops: ["#1E6B78", "#2B8790", "#46A3A4", "#74BEB4"] });
  const kit = new Kit(scene, 811);
  const [white, black, wood, red, gold, skin] = [kit.mat("white", { glow: 0.3 }), kit.mat("black"), kit.mat("wood"), kit.mat("cloth", { glow: 0.3 }), kit.mat("brass", { gain: 0.85, glow: 0.35 }), kit.mat("skin", { surface: "wall", gain: 1.08, glow: 0.5 })];
  const [cream, pink, mint, blue, lilac, teal, roof] = [kit.mat("cream", { surface: "wall", gain: 1.08, glow: 0.45 }), kit.mat("pink", { surface: "bloom", glow: 0.3 }), kit.mat("mint", { surface: "grass", gain: 1.15, glow: 0.3 }), kit.mat("blue", { surface: "water", gain: 1.22, glow: 0.3 }), kit.mat("lilac", { surface: "rock", gain: 1.15, glow: 0.3 }), kit.mat("teal", { surface: "pine", gain: 1.1, glow: 0.3 }), kit.mat("roof")];
  const maple = kit.mat("maple", { surface: "wood", gain: 1.4, glow: 0.35 });

  // ── the floor of the bedroom, with a rug ──
  kit.slab({ w: 2.75, d: 1.85, deep: 0.22, paint: (x, z) => {
    const rug = flat(x / 2.45, (z - 0.35) / 1.4);
    if (rug < 1) {
      if (rug > 0.9) return { mat: fract(Math.atan2(z - 0.35, x) * 11) < 0.5 ? cream : red, tone: 1 };
      if (rug > 0.82) return { mat: gold, tone: 1 };
      return { mat: lilac, tone: fract(rug * 9) < 0.12 ? 1.25 : 0.9 };
    }
    const board = Math.floor((x + 9) / 0.34);
    return { mat: maple, tone: fract((x + 9) / 0.34) < 0.05 ? 0.6 : 0.86 + 0.2 * fract(board * 0.37) };
  }, side: () => ({ mat: wood, tone: 0.7 }) });

  // ── the house: two floors with two rooms each, and an attic under the roof ──
  const [W, BACK, FRONT] = [1.5, -1.0, 0.16];
  const FLOOR = [0.14, 1.04, 1.94];
  const [RIDGE, SLOPE] = [3.06, 0.68];
  const mid = (BACK + FRONT) / 2;
  const half = (FRONT - BACK) / 2;
  const roofAt = (x: number) => RIDGE - Math.abs(x) * SLOPE;
  const wallpaper = (x: number, y: number, z: number): Paint => {
    const along = Math.abs(z - BACK) < 0.06 ? x : z;
    if (y > FLOOR[2]) return { mat: lilac, tone: fract((along + 9) / 0.2) < 0.14 ? 0.7 : 1 };
    if (y < FLOOR[1]) {
      if (x < 0) return y < 0.42 ? { mat: white, tone: fract((along + 9) / 0.12) < 0.1 || fract(y / 0.12) < 0.1 ? 0.8 : 1 } : { mat: mint, tone: 0.98 };
      return y < 0.4 ? { mat: maple, tone: fract((along + 9) / 0.24) < 0.08 ? 0.7 : 0.85 } : { mat: teal, tone: fract((along + 9) / 0.13) < 0.5 ? 0.92 : 1.12 };
    }
    if (x < 0) return { mat: y < 1.44 && (fract((along + 9) / 0.17) < 0.2 || fract((y + 9) / 0.17) < 0.2) ? white : blue, tone: 1 };
    const dot = flat(fract((along + 9) / 0.17 + 0.5 * Math.floor((y + 9) / 0.12)) - 0.5, fract((y + 9) / 0.12) - 0.5) < 0.2;
    return { mat: dot ? white : pink, tone: 1 };
  };
  const door = (y: number) => box(0, y + 0.3, FRONT - 0.32, 0.1, 0.3, 0.16);
  const shell = without(together(
    box(0, 1.04, BACK, W, 0.92, 0.035),
    ...[-1, 1].map((s) => box(s * W, 1.04, mid, 0.04, 0.92, half)),
    ...FLOOR.map((y) => box(0, y - 0.035, mid, W + 0.02, 0.035, half)),
    box(0, 1.04, mid, 0.03, 0.9, half),
    shape((x, y, z) => Math.max(y - roofAt(x), 1.9 - y, Math.abs(z - BACK) - 0.035) * 0.8, [0, 2.4, BACK], 1.7)
  ), door(FLOOR[0]), door(FLOOR[1]));
  scene.add(shell, (x, y, z, nx, ny, nz) => {
    if (nz < -0.6 || (Math.abs(nx) > 0.6 && Math.abs(x) > W + 0.01)) return { mat: cream, tone: fract((y + 9) / 0.13) < 0.12 ? 0.72 : 0.9 };
    if (nz > 0.6 && z > FRONT - 0.05) return { mat: white, tone: 1.02 };
    if (ny > 0.6) {
      if (y > FLOOR[1] + 0.3) return { mat: maple, tone: fract((x + 9) / 0.18) < 0.07 ? 0.65 : 0.95 };
      if (x < 0) return { mat: (Math.floor((x + 9) / 0.16) + Math.floor((z + 9) / 0.16)) % 2 ? white : y < 0.5 ? red : blue, tone: 0.98 };
      return { mat: y < 0.5 ? maple : lilac, tone: fract((x + 9) / 0.18) < 0.07 && y < 0.5 ? 0.65 : 1 };
    }
    if (ny < -0.6) return { mat: cream, tone: 0.9 };
    return wallpaper(x, y, z);
  });
  scene.add(shape((x, y, z) => Math.max(Math.abs((y - roofAt(x) - 0.03) * 0.83) - 0.045, Math.abs(z - mid) - half - 0.09, 1.86 - y, Math.abs(x) - W - 0.17) * 0.9, [0, 2.45, mid], 1.95), (_x, y, z, _nx, ny) => {
    if (ny < -0.2) return { mat: maple, tone: 0.7 };
    if (z > FRONT + 0.05) return { mat: white, tone: 1.05 };
    const row = Math.floor(y / 0.12);
    const edge = fract(y / 0.12);
    return { mat: roof, tone: edge < 0.16 ? 0.66 : 0.9 + 0.22 * fract(Math.sin(row * 12.9 + Math.floor((z + 9 + (row % 2) * 0.08) / 0.16) * 78.2) * 43758.5) };
  });
  scene.add(box(0.86, 2.86, -0.62, 0.13, 0.32, 0.13), (_x, y) => ({ mat: y > 3.08 ? cream : red, tone: fract(y / 0.09) < 0.15 ? 0.7 : 0.95 }));
  scene.put(kit.smoke(10, "smoke", 0.055), [0.86, 3.2, -0.62]);

  // The front is two doors on hinges. They stand open towards us.
  const LEAF = W - 0.02;
  const facade = (s: number) => {
    const windows = [[0.36, 1.46], [0.98, 1.46], ...(s < 0 ? [[0.36, 0.58], [0.98, 0.58]] : [[1.02, 0.58]])];
    const hole = ([u, v]: number[]) => box(s * u, v, 0, 0.17, 0.2, 0.1);
    const t = new Thing();
    t.add(without(box(s * LEAF / 2, 1.02, 0, LEAF / 2, 0.9, 0.03), ...windows.map(hole)), (_x, y) => ({ mat: cream, tone: fract((y + 9) / 0.13) < 0.12 ? 0.75 : 1 }));
    for (const [u, v] of windows) {
      t.add(together(box(s * u, v, 0, 0.17, 0.014, 0.02), box(s * u, v, 0, 0.014, 0.2, 0.02)), white);
      for (const k of [-1, 1]) t.add(box(s * u + k * 0.235, v, 0, 0.055, 0.21, 0.045, 0.006), { mat: teal, tone: 1 });
      t.add(box(s * u, v - 0.24, 0, 0.21, 0.035, 0.075, 0.01), { mat: wood, tone: 1.1 });
      for (let i = 0; i < 9; i += 1) t.disc({ at: [s * u + kit.between(-0.18, 0.18), v - 0.18, kit.between(-0.07, 0.07)], faces: [0, 1, kit.between(-1, 1)], r: 0.035, mat: i % 3 ? pink : mint, tone: 1.05 });
    }
    if (s > 0) t.add(box(0.36, 0.5, 0, 0.17, 0.36, 0.042, 0.02), (x, y) => ({ mat: red, tone: Math.abs(Math.abs(x - 0.36) - 0.09) < 0.012 || Math.abs(y - 0.5) < 0.014 ? 0.7 : 1 })).add(sphere(0.48, 0.48, 0, 0.055), gold);
    return t;
  };
  const OPEN = [1.98, 2.45];
  const doors = [-1, 1].map((s, i) => {
    const hinge: Vec3 = [s * W, 0, FRONT + 0.05];
    const part = scene.part({ pivot: hinge });
    // Its own things run from the hinge towards the middle when it is shut, so it is built turned.
    scene.put(facade(-s), hinge, { yaw: s * OPEN[i], part });
    return part;
  });

  // ── the family: wooden dolls with round heads ──
  const doll = (coat: number, hair: number, o: { bun?: boolean; hat?: number; bow?: number; arms?: number } = {}): Thing => {
    const t = new Thing()
      .add(cone(0, 0.12, 0, 0.1, 0.052, 0.12), (_x, y) => ({ mat: coat, tone: y < 0.03 ? 0.7 : 1 }))
      .add(sphere(0, 0.315, 0, 0.088), (x, y, z) => (y > 0.33 + (z > 0.02 ? 0.045 - 0.4 * Math.abs(x) : -0.07) ? { mat: hair, tone: 1 } : { mat: skin, tone: 1 }))
      .add(together(sphere(-0.032, 0.318, 0.082, 0.013), sphere(0.032, 0.318, 0.082, 0.013)), black)
      .add(together(sphere(-0.052, 0.288, 0.07, 0.012), sphere(0.052, 0.288, 0.07, 0.012)), pink);
    const up = o.arms ?? 0.02;
    t.add(together(...[-1, 1].map((s) => capsule([s * 0.062, 0.2, 0], [s * 0.12, 0.17 + up, 0.07], 0.022))), { mat: coat, tone: 1.15 });
    if (o.bun) t.add(sphere(0, 0.415, -0.03, 0.045), hair);
    if (o.hat !== undefined) t.add(together(cylinder(0, 0.4, 0, 0.055, 0.05, 0.01), cylinder(0, 0.36, 0, 0.085, 0.012)), o.hat);
    if (o.bow !== undefined) t.add(together(sphere(-0.05, 0.4, 0.02, 0.03), sphere(0.0, 0.405, 0.03, 0.018), sphere(0.05, 0.4, 0.02, 0.03)), o.bow);
    return t;
  };
  const dark = kit.mat("dark");
  const lampAt = (at: Vec3) => scene.lamp(at, { reach: 1.1, power: 0.8, halo: 0 });
  const bulb = (x: number, top: number, z: number, shade: number) => {
    scene.add(together(pole([x, top, z], [x, top - 0.13, z], 0.011), cone(x, top - 0.16, z, 0.085, 0.03, 0.045)), shade, { shadow: false });
    scene.add(sphere(x, top - 0.21, z, 0.035), kit.mat("lit"), { shadow: false });
    lampAt([x, top - 0.3, z + 0.12]);
  };

  // The kitchen: a stove, a pan, a table with a dog under it.
  const K: Vec3 = [-0.36, FLOOR[0], -0.68];
  scene.add(box(K[0], K[1] + 0.17, K[2], 0.24, 0.17, 0.17, 0.02), (x, y, _z, _nx, ny) => (ny > 0.6 ? { mat: dark, tone: 1 } : { mat: Math.abs(x - K[0]) < 0.15 && Math.abs(y - K[1] - 0.13) < 0.08 ? black : white, tone: 1.05 }));
  scene.add(together(box(K[0], K[1] + 0.62, K[2] - 0.1, 0.25, 0.03, 0.1, 0.01), box(K[0], K[1] + 0.76, K[2] - 0.14, 0.1, 0.12, 0.06, 0.01)), { mat: red, tone: 1 });
  scene.add(together(cylinder(K[0] - 0.02, K[1] + 0.365, K[2] + 0.03, 0.11, 0.02), pole([K[0] - 0.1, K[1] + 0.37, K[2] + 0.05], [K[0] - 0.27, K[1] + 0.39, K[2] + 0.09], 0.018)), black);
  const PAN: Vec3 = [K[0] - 0.02, K[1] + 0.4, K[2] + 0.03];
  const pancake = scene.part({ pivot: PAN, axis: [1, 0, 0], near: { reach: 0.26, turn: Math.PI, move: [0, 0.1, 0] } });
  scene.add(cylinder(...PAN, 0.088, 0.017, 0.012), { mat: gold, tone: 1.1 }, { part: pancake });
  const COOK: Vec3 = [-0.76, FLOOR[0], -0.5];
  const cook = scene.part({ pivot: COOK });
  scene.put(doll(red, dark, { hat: white }), COOK, { yaw: 0.75, size: 1.25, part: cook, looks: 0.9 });
  const T: Vec3 = [-1.16, FLOOR[0], -0.36];
  scene.add(together(cylinder(T[0], T[1] + 0.3, T[2], 0.23, 0.02, 0.008), pole([T[0], T[1], T[2]], [T[0], T[1] + 0.3, T[2]], 0.026)), (x, y, z) => ({ mat: y > T[1] + 0.27 ? ((Math.floor((x + 9) / 0.07) + Math.floor((z + 9) / 0.07)) % 2 ? red : white) : maple, tone: 1 }));
  scene.add(together(cylinder(T[0] - 0.05, T[1] + 0.335, T[2] + 0.03, 0.08, 0.012), cylinder(T[0] + 0.1, T[1] + 0.35, T[2] - 0.04, 0.035, 0.035)), white);
  const DOG: Vec3 = [-1.0, FLOOR[0], 0.0];
  const dog = scene.part({ pivot: DOG });
  scene.put(new Thing()
    .add(melted(0.02, ellipsoid(0, 0.13, 0, 0.07, 0.07, 0.12), sphere(0, 0.21, 0.11, 0.07), ellipsoid(0, 0.19, 0.18, 0.035, 0.03, 0.04), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => capsule([a * 0.045, 0.1, b * 0.075], [a * 0.045, 0.025, b * 0.08], 0.024))), capsule([0, 0.16, -0.1], [0.02, 0.24, -0.16], 0.018)), (x, y, z) => ({ mat: maple, tone: z > 0.13 && y < 0.2 ? 1.4 : fract(x * 6 + z * 5) < 0.3 ? 0.6 : 1.05 }))
    .add(together(ellipsoid(-0.07, 0.2, 0.1, 0.02, 0.055, 0.035), ellipsoid(0.07, 0.2, 0.1, 0.02, 0.055, 0.035)), dark)
    .add(together(sphere(0, 0.205, 0.215, 0.016), sphere(-0.03, 0.235, 0.17, 0.011), sphere(0.03, 0.235, 0.17, 0.011)), black), DOG, { yaw: 0.9, size: 1.2, part: dog, looks: 1.0 });
  bulb(-1.16, FLOOR[1] - 0.07, -0.35, red);

  // The living room: a piano, a fire, somebody who listens.
  const P: Vec3 = [0.97, FLOOR[0], -0.8];
  scene.add(together(box(P[0], P[1] + 0.27, P[2], 0.3, 0.27, 0.1, 0.01), box(P[0], P[1] + 0.24, P[2] + 0.13, 0.3, 0.025, 0.09, 0.006)), (x, _y, z, _nx, ny) => (z > P[2] + 0.1 && ny > 0.5 ? { mat: fract((x + 9) / 0.1) < 0.3 ? black : white, tone: 1.05 } : { mat: wood, tone: 0.95 }));
  const PLAYER: Vec3 = [P[0] + 0.12, P[1] + 0.12, P[2] + 0.4];
  const player = scene.part({ pivot: PLAYER });
  scene.add(cylinder(PLAYER[0], P[1] + 0.07, PLAYER[2], 0.1, 0.05), red);
  scene.put(doll(lilac, gold, { bun: true, arms: 0.05 }), PLAYER, { yaw: -2.5, size: 1.15, part: player });
  const F: Vec3 = [0.4, FLOOR[0], -0.9];
  scene.add(without(box(F[0], F[1] + 0.19, F[2], 0.25, 0.19, 0.1, 0.01), box(F[0], F[1] + 0.13, F[2] + 0.08, 0.15, 0.15, 0.1)), (_x, y, z) => ({ mat: y > F[1] + 0.33 ? maple : z < F[2] + 0.01 ? black : white, tone: 1 }));
  scene.put(kit.flames(0.17, 0.08, { count: 34, sparks: 3 }), [F[0], F[1] + 0.03, F[2] + 0.03]);
  scene.lamp([F[0], F[1] + 0.2, F[2] + 0.4], { reach: 0.85, power: 0.6, group: 1, halo: 0.4 });
  const CLOCK: Vec3 = [F[0], F[1] + 0.49, F[2] + 0.02];
  scene.add(together(box(CLOCK[0], CLOCK[1], CLOCK[2], 0.1, 0.11, 0.05, 0.01), shape((x, y, z) => Math.max(y - CLOCK[1] - 0.2 + Math.abs(x - CLOCK[0]) * 0.8, CLOCK[1] + 0.08 - y, Math.abs(z - CLOCK[2]) - 0.065) * 0.75, [CLOCK[0], CLOCK[1] + 0.13, CLOCK[2]], 0.17)), (x, y, z) => ({ mat: z > CLOCK[2] + 0.04 && flat(x - CLOCK[0], y - CLOCK[1] + 0.01) < 0.075 ? (Math.abs(x - CLOCK[0]) < 0.014 && y > CLOCK[1] - 0.02 ? black : white) : y > CLOCK[1] + 0.1 ? red : maple, tone: 1 }));
  const cuckoo = scene.part({ pivot: CLOCK, near: { reach: 0.26, move: [0, 0, 0.14], stays: 0.8 } });
  scene.add(together(sphere(CLOCK[0], CLOCK[1] + 0.11, CLOCK[2] - 0.05, 0.048), ellipsoid(CLOCK[0], CLOCK[1] + 0.12, CLOCK[2] + 0.005, 0.016, 0.016, 0.03)), (_x, _y, z) => ({ mat: z > CLOCK[2] - 0.01 ? red : gold, tone: 1.25 }), { part: cuckoo });
  const SOFA: Vec3 = [0.2, FLOOR[0], -0.3];
  scene.add(melted(0.02, box(SOFA[0], SOFA[1] + 0.09, SOFA[2], 0.13, 0.07, 0.25, 0.03), box(SOFA[0] - 0.1, SOFA[1] + 0.2, SOFA[2], 0.05, 0.16, 0.25, 0.03), ...[-1, 1].map((s) => box(SOFA[0] + 0.01, SOFA[1] + 0.14, SOFA[2] + s * 0.25, 0.13, 0.11, 0.045, 0.03))), { mat: red, tone: 1 });
  scene.put(doll(gold, dark, { hat: dark }), [SOFA[0] + 0.05, SOFA[1] + 0.15, SOFA[2]], { yaw: 1.1, size: 1.1 });
  bulb(1.0, FLOOR[1] - 0.07, -0.3, gold);

  // The bathroom: a tub full of foam.
  const B: Vec3 = [-0.86, FLOOR[1], -0.46];
  scene.add(without(ellipsoid(B[0], B[1] + 0.2, B[2], 0.4, 0.19, 0.21), ellipsoid(B[0], B[1] + 0.25, B[2], 0.35, 0.17, 0.17), box(B[0], B[1] + 0.42, B[2], 0.5, 0.12, 0.3)), { mat: white, tone: 1.08 });
  scene.add(together(...[-1, 1].flatMap((a) => [-1, 1].map((b) => sphere(B[0] + a * 0.24, B[1] + 0.03, B[2] + b * 0.11, 0.035)))), gold);
  for (let i = 0; i < 46; i += 1) { const [a, r] = [kit.between(0, 6.28), Math.sqrt(kit.between(0, 1))]; scene.disc({ at: [B[0] + Math.cos(a) * r * 0.33, B[1] + 0.28 + kit.between(0, 0.05), B[2] + Math.sin(a) * r * 0.15], faces: [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4 + 0.3], r: kit.between(0.03, 0.055), mat: i % 4 ? white : pink, tone: 1.1 }); }
  scene.put(doll(skin, gold, { arms: 0.12 }), [B[0] - 0.13, B[1] + 0.1, B[2] - 0.03], { yaw: 0.5, size: 1.15 });
  const DUCK: Vec3 = [B[0] + 0.17, B[1] + 0.35, B[2] + 0.02];
  const duck = scene.part({ pivot: DUCK, near: { reach: 0.3, turn: 0.9, move: [0, 0.03, 0] } });
  scene.add(melted(0.012, ellipsoid(DUCK[0], DUCK[1], DUCK[2], 0.045, 0.035, 0.06), sphere(DUCK[0], DUCK[1] + 0.055, DUCK[2] + 0.035, 0.033)), { mat: gold, tone: 1.25 }, { part: duck });
  scene.add(sphere(DUCK[0], DUCK[1] + 0.05, DUCK[2] + 0.075, 0.014), { mat: red, tone: 1.2 }, { part: duck });
  scene.add(together(pole([B[0] + 0.42, B[1], B[2] - 0.1], [B[0] + 0.42, B[1] + 0.68, B[2] - 0.1], 0.014), pole([B[0] + 0.42, B[1] + 0.68, B[2] - 0.1], [B[0] + 0.2, B[1] + 0.7, B[2] - 0.06], 0.014), cone(B[0] + 0.2, B[1] + 0.67, B[2] - 0.06, 0.05, 0.02, 0.03)), gold);
  scene.add(together(cone(-0.3, FLOOR[1] + 0.14, -0.86, 0.06, 0.09, 0.14), cylinder(-0.3, FLOOR[1] + 0.3, -0.84, 0.14, 0.035, 0.02)), white);
  scene.add(shape((x, y, z) => Math.max(flat((x + 0.3) / 1, (y - FLOOR[1] - 0.64) / 1.25) - 0.11, Math.abs(z + 0.955) - 0.014), [-0.3, FLOOR[1] + 0.64, -0.955], 0.15), (x, y) => ({ mat: flat((x + 0.3) / 1, (y - FLOOR[1] - 0.64) / 1.25) > 0.088 ? gold : blue, tone: 1.35 }));
  bulb(-0.6, FLOOR[2] - 0.07, -0.3, blue);

  // The bedroom: one bed, two children, no intention of sleeping.
  const BED: Vec3 = [0.76, FLOOR[1], -0.5];
  scene.add(together(box(BED[0], BED[1] + 0.13, BED[2], 0.42, 0.045, 0.28, 0.01), box(BED[0] + 0.42, BED[1] + 0.22, BED[2], 0.03, 0.22, 0.29, 0.01), box(BED[0] - 0.42, BED[1] + 0.14, BED[2], 0.03, 0.14, 0.29, 0.01)), { mat: maple, tone: 0.95 });
  scene.add(box(BED[0], BED[1] + 0.21, BED[2], 0.4, 0.05, 0.27, 0.035), (x, _y, z) => ({ mat: x > BED[0] + 0.16 ? white : (Math.floor((x + 9) / 0.12) + Math.floor((z + 9) / 0.12)) % 2 ? lilac : gold, tone: 1 }));
  scene.add(ellipsoid(BED[0] + 0.29, BED[1] + 0.28, BED[2], 0.09, 0.05, 0.17), white);
  const kids = [[BED[0] - 0.18, BED[2] + 0.06, 0.5, mint, dark], [BED[0] + 0.1, BED[2] - 0.05, -0.3, blue, gold]].map(([x, z, yaw, coat, hair], i) => {
    const at: Vec3 = [x, BED[1] + 0.26, z];
    const part = scene.part({ pivot: at });
    scene.put(doll(coat, hair, { arms: 0.12, bow: i ? red : undefined }), at, { yaw, size: 0.92, part, looks: 0.8 });
    return part;
  });
  scene.put(new Thing().add(melted(0.015, ellipsoid(0, 0.08, 0, 0.065, 0.075, 0.055), sphere(0, 0.18, 0.01, 0.055), sphere(-0.045, 0.23, 0, 0.022), sphere(0.045, 0.23, 0, 0.022), sphere(-0.05, 0.02, 0.05, 0.028), sphere(0.05, 0.02, 0.05, 0.028)), { mat: maple, tone: 1.15 }).add(together(sphere(-0.02, 0.19, 0.062, 0.009), sphere(0.02, 0.19, 0.062, 0.009), sphere(0, 0.17, 0.068, 0.011)), black), [0.24, FLOOR[1], -0.06], { yaw: 0.4, size: 1.3 });
  bulb(0.6, FLOOR[2] - 0.07, -0.25, pink);

  // The attic: boxes, a trunk, and who lives in it.
  const TR: Vec3 = [0.0, FLOOR[2], -0.5];
  scene.add(box(TR[0], TR[1] + 0.11, TR[2], 0.23, 0.11, 0.15, 0.01), (x, y) => ({ mat: Math.abs(Math.abs(x - TR[0]) - 0.14) < 0.022 || y > TR[1] + 0.19 ? gold : dark, tone: 1.1 }));
  const lid = scene.part({ pivot: [TR[0], TR[1] + 0.22, TR[2] - 0.15], axis: [1, 0, 0], near: { reach: 0.36, turn: -0.6, stays: 1 } });
  scene.add(shape((x, y, z) => Math.max(flat((y - TR[1] - 0.22) * 1.5, z - TR[2]) - 0.15, TR[1] + 0.22 - y, Math.abs(x - TR[0]) - 0.23) * 0.7, [TR[0], TR[1] + 0.27, TR[2]], 0.29), (x) => ({ mat: Math.abs(Math.abs(x - TR[0]) - 0.14) < 0.022 ? gold : dark, tone: 1.15 }), { part: lid });
  const G: Vec3 = [TR[0], TR[1] - 0.24, TR[2]];
  const ghost = scene.part({ pivot: G, shown: [0.12, 0.42, 0.1], near: { reach: 0.36, move: [0.03, 0.2, 0.03], at: [TR[0], TR[1] + 0.22, TR[2]], stays: 1 } });
  scene.add(melted(0.03, sphere(G[0], G[1] + 0.32, G[2], 0.105), shape((x, y, z) => Math.max(flat(x - G[0], z - G[2]) - 0.1 - 0.018 * Math.sin(Math.atan2(z - G[2], x - G[0]) * 5), G[1] + 0.06 - y, y - G[1] - 0.3) * 0.8, [G[0], G[1] + 0.18, G[2]], 0.18), capsule([G[0] - 0.09, G[1] + 0.24, G[2]], [G[0] - 0.16, G[1] + 0.29, G[2] + 0.05], 0.028), capsule([G[0] + 0.09, G[1] + 0.24, G[2]], [G[0] + 0.16, G[1] + 0.29, G[2] + 0.05], 0.028)), kit.mat("ghost", { surface: "snow", gain: 1.1, glow: 0.75 }), { part: ghost, shadow: false });
  scene.add(together(ellipsoid(G[0] - 0.035, G[1] + 0.34, G[2] + 0.1, 0.016, 0.024, 0.012), ellipsoid(G[0] + 0.035, G[1] + 0.34, G[2] + 0.1, 0.016, 0.024, 0.012), ellipsoid(G[0], G[1] + 0.285, G[2] + 0.104, 0.016, 0.02, 0.01)), black, { part: ghost, shadow: false });
  scene.put(kit.crate(0.24), [-0.72, FLOOR[2], -0.6], { yaw: 0.2 });
  scene.add(box(0.7, FLOOR[2] + 0.08, -0.4, 0.13, 0.08, 0.1, 0.006), (x) => ({ mat: Math.abs(x - 0.7) < 0.024 ? red : white, tone: 0.95 }));
  scene.add(shape((x, y, z) => Math.max(flat(x + 0.42, y - 2.5) - 0.15, Math.abs(z - BACK - 0.03) - 0.02), [-0.42, 2.5, BACK + 0.03], 0.17), (x, y) => ({ mat: flat(x + 0.42, y - 2.5) > 0.122 || Math.abs(x + 0.42) < 0.016 || Math.abs(y - 2.5) < 0.016 ? white : blue, tone: 1.2 }));
  scene.lamp([0.36, 2.5, -0.05], { reach: 1.1, power: 0.8, halo: 0 });
  scene.add(sphere(0.36, 2.5, -0.35, 0.042), kit.mat("lit"), { shadow: false });
  scene.add(pole([0.36, 2.8, -0.35], [0.36, 2.54, -0.35], 0.016), dark, { shadow: false });

  // ── on the rug: a car with a key, blocks, a ball ──
  const CAR: Vec3 = [-0.95, 0, 1.32];
  const driver = scene.follower({ home: CAR, front: [1, 0, 0], from: [-1.55, 0, 1.28], to: [1.42, 0, 1.44], speed: 1.8 });
  const car = scene.part({ pivot: CAR, axis: [1, 0, 0], swing: 0.035, with: { who: driver, pace: 15 } });
  scene.put(new Thing()
    .add(melted(0.025, box(0, 0.1, 0, 0.12, 0.065, 0.24, 0.04), ellipsoid(0, 0.18, -0.02, 0.095, 0.09, 0.13)), (_x, y, z) => ({ mat: y > 0.17 && y < 0.235 && Math.abs(z + 0.02) < 0.115 ? blue : gold, tone: y > 0.17 && y < 0.235 ? 1.3 : 1.12 }))
    .add(together(...[-1, 1].flatMap((a) => [-1, 1].map((b) => turned(shape((x, y, z) => Math.max(flat(y - 0.05, z - b * 0.14) - 0.052, Math.abs(x - a * 0.12) - 0.022), [a * 0.12, 0.05, b * 0.14], 0.06), 0, 0, 0)))), black)
    .add(together(sphere(-0.07, 0.11, 0.235, 0.022), sphere(0.07, 0.11, 0.235, 0.022)), white), CAR, { yaw: Math.PI / 2, size: 1.25, part: car });
    // The key in its back turns as it goes.
    const KEY: Vec3 = [CAR[0] - 0.4, 0.25, CAR[2]];
    const key = scene.part({ pivot: KEY, axis: [1, 0, 0], with: { who: driver, rolls: 3 } });
    scene.add(together(pole([KEY[0] + 0.15, KEY[1], KEY[2]], KEY, 0.02), sphere(KEY[0] - 0.02, KEY[1], KEY[2] - 0.06, 0.046), sphere(KEY[0] - 0.02, KEY[1], KEY[2] + 0.06, 0.046)), red, { part: key });
  const BLOCKS: [Vec3, number, number][] = [[[1.62, 0.13, 0.86], red, 0.3], [[1.95, 0.13, 0.72], blue, -0.2], [[1.78, 0.39, 0.78], gold, 0.1]];
  BLOCKS.forEach(([at, mat, yaw]) => scene.add(turned(box(...at, 0.13, 0.13, 0.13, 0.014), at[0], at[2], yaw), (x, y, z) => ({ mat: Math.max(Math.abs(x - at[0]), Math.abs(y - at[1]), Math.abs(z - at[2])) > 0.105 && [Math.abs(x - at[0]) > 0.085, Math.abs(y - at[1]) > 0.085, Math.abs(z - at[2]) > 0.085].filter(Boolean).length > 1 ? mat : white, tone: 1 })));
  const BALL: Vec3 = [0.95, 0.17, 1.42];
  const ball = scene.part({ pivot: BALL, axis: [-0.97, 0, -0.24], near: { reach: 0.62, turn: 0.5 / 0.17, move: [0.12, 0, -0.485], of: [driver] } });
  scene.add(sphere(...BALL, 0.17), (x, y, z) => ({ mat: [red, white, blue, white, gold, white][Math.floor(((Math.atan2(z - BALL[2], x - BALL[0]) / 6.283 + 0.5) * 6)) % 6], tone: Math.abs(y - BALL[1]) > 0.15 ? 1.2 : 1 }), { part: ball });

  // ── somebody much larger, who sits behind the house and stretches to look over the roof ──
  const C: Vec3 = [-1.16, 1.38, -1.42];
  const fur = kit.mat("fur", { surface: "wood", gain: 1.6, glow: 0.45, grain: 0.1 });
  const cat = scene.part({ pivot: C, shown: [-0.08, 1.22, 0], near: { reach: 0.8, move: [-0.05, 0.86, 0], at: [-0.55, 2.8, -0.3], stays: 1.5 } });
  const stripes = (x: number, y: number): Paint => ({ mat: fur, tone: fract(y / 0.17 + 0.25 * Math.sin((x - C[0]) * 5)) < 0.3 ? 0.62 : 1 });
  scene.add(ellipsoid(C[0], 0.62, C[2], 0.46, 0.68, 0.36), stripes, { shadow: false });
  scene.add(melted(0.06, ellipsoid(C[0], C[1], C[2], 0.46, 0.38, 0.33), ...[-1, 1].map((s) => cone(C[0] + s * 0.29, C[1] + 0.4, C[2], 0.15, 0.02, 0.15)), ellipsoid(C[0], C[1] - 0.12, C[2] + 0.27, 0.18, 0.12, 0.1)), (x, y, z) => (z > C[2] + 0.28 && y < C[1] - 0.02 ? { mat: white, tone: 1 } : { mat: fur, tone: y > C[1] + 0.16 && z > C[2] && fract((x - C[0]) / 0.13 + 0.5) < 0.35 ? 0.62 : 1 }), { part: cat, shadow: false });
  scene.add(cylinder(C[0], 0.7, C[2], 0.27, 0.62, 0.1), (x, y, z) => (z > C[2] + 0.15 && Math.abs(x - C[0]) < 0.14 ? { mat: white, tone: 1 } : stripes(x, y)), { part: cat, shadow: false });
  scene.add(together(...[-1, 1].map((s) => ellipsoid(C[0] + s * 0.18, C[1] + 0.07, C[2] + 0.28, 0.095, 0.09, 0.06))), (x, y) => ({ mat: Math.abs(Math.abs(x - C[0]) - 0.18) < 0.03 && Math.abs(y - C[1] - 0.07) < 0.07 ? black : mint, tone: 1.3 }), { part: cat, shadow: false });
  scene.add(ellipsoid(C[0], C[1] - 0.05, C[2] + 0.375, 0.05, 0.035, 0.03), pink, { part: cat, shadow: false });

  // ── what flies when something is touched ──
  const NOTE = ["0011", "0010", "0010", "1110", "1110"];
  const notes = burstOf(scene, { speed: 0.02, gravity: -0.34, seconds: 2.6 }, [[-0.28, 0.72, 0], [0.02, 0.8, 0.35], [0.2, 0.7, 0.7]].flatMap(([x, y, start], k) => NOTE.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [P[0] + x + i * 0.032, P[1] + y - j * 0.032, P[2] + 0.62] as Vec3, faces: [0.3, 0.1, 1] as Vec3, r: 0.023, mat: [gold, white, pink][k], start }] : [])))));
  const foam = scene.burst({ at: [B[0], B[1] + 0.34, B[2] + 0.1], count: 120, mat: [white, white, blue], r: 0.045, speed: 0.75, gravity: 0.9, seconds: 1.8, spread: 0.9, wide: 0.24, way: [0, 1, 0.45] });
  const chirp = scene.burst({ at: [CLOCK[0], CLOCK[1] + 0.12, CLOCK[2] + 0.2], count: 12, mat: gold, r: 0.02, speed: 0.5, gravity: 0.3, seconds: 0.8, spread: 1.2, way: [0, 0.4, 1] });
  const dust = scene.burst({ at: [TR[0], TR[1] + 0.26, TR[2] + 0.1], count: 40, mat: kit.mat("mist"), r: 0.045, speed: 0.4, gravity: -0.1, seconds: 1.6, spread: 1.1, wide: 0.16, way: [0, 0.7, 0.7] });

  // ── touches ──
  scene.spot("Call the cuckoo out", [CLOCK[0], CLOCK[1] + 0.06, CLOCK[2]], 0.15, ...[0, 0.7, 1.4].flatMap((t) => [act.bow(cuckoo, 0.6, [0, 0, 0.24], t)]), act.burst(chirp, 0.2));
  scene.spot("Flip the pancake", [PAN[0], PAN[1], PAN[2]], 0.17, act.hop(pancake, 0.9, 0.3, { turn: Math.PI * 2 }), act.hop(cook, 0.5, 0.05), act.hop(cook, 0.4, 0.06, { after: 0.9 }));
  scene.spot("Pet the dog", [DOG[0], DOG[1] + 0.2, DOG[2]], 0.2, act.hop(dog, 0.4, 0.08), act.hop(dog, 0.4, 0.1, { after: 0.4 }), act.swing(dog, 1.4, { turn: 0.3, after: 0.8 }));
  scene.spot("Play the piano", [P[0], P[1] + 0.36, P[2] + 0.25], 0.26, act.swing(player, 2.4, { turn: 0.22 }), act.hop(player, 0.4, 0.05, { after: 0.4 }), act.hop(player, 0.4, 0.05, { after: 1.1 }), act.burst(notes));
  scene.spot("Light or put out the fire", [F[0], F[1] + 0.2, F[2] + 0.1], 0.2, act.lamps(1));
  scene.spot("Splash in the bath", [B[0], B[1] + 0.32, B[2] + 0.05], 0.3, act.burst(foam), act.hop(duck, 0.9, 0.26, { turn: Math.PI * 2 }), act.hop(duck, 0.5, 0.08, { after: 0.9 }));
  scene.spot("Jump on the bed", [BED[0] - 0.05, BED[1] + 0.42, BED[2]], 0.34, ...[0, 0.62, 1.24, 1.86].map((t) => act.hop(kids[0], 0.55, 0.15, { after: t })), ...[0.3, 0.92, 1.54, 2.16].map((t, i) => act.hop(kids[1], 0.55, 0.16, { after: t, turn: i === 2 ? Math.PI * 2 : 0 })));
  scene.spot("Open the trunk in the attic", [TR[0], TR[1] + 0.24, TR[2]], 0.24, act.go(lid, 5, { turn: -1.7 }), act.burst(dust, 0.4), act.go(ghost, 4, { move: [0.12, 0.42, 0.1], after: 0.5 }), act.swing(ghost, 2.4, { turn: 0.45, after: 1.3 }));
  scene.spot("Wind up the toy car", { who: driver, at: [CAR[0], 0.16, CAR[2]] }, 0.3, act.hop(car, 0.25, 0.05), act.spin(key, 0.9, 2), act.spin({ who: driver, through: [CAR[0], 0, CAR[2] - 0.3], along: [0, 1, 0] }, 2.8, 2, { after: 0.3 }));
  scene.spot("Shut the front for a moment", [-W - 0.28, 1.05, 0.9], 0.55, act.go(doors[0], 7, { turn: OPEN[0] }), act.go(doors[1], 7, { turn: -OPEN[1] }));
  scene.spot("Call the cat behind the house", [0.45, 2.85, -0.3], 0.42, act.go(cat, 6, { move: [-0.08, 1.22, 0] }), act.swing(cat, 2.4, { turn: 0.16, after: 1.9 }));
  scene.spot("Switch the lights in the house", [0, 1.35, 0.15], 0.9, act.lamps(0));
  return scene;
}

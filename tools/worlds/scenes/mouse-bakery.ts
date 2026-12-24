import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, leaning } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function mouseBakery(): Scene {
  const scene = new Scene("mouse-bakery", "Mouse bakery", { rock: "#D8744F", grass: "#8CCB72", wall: "#FFEBC6", roof: "#DE8F3E", wood: "#A5663C", water: "#6DB9E0", light: "#FFD05E", pine: "#5FBFA2", cloth: "#EC4455", bloom: "#FFAEC4", metal: "#AAB4C8", snow: "#FFFFFF" });
  scene.about = "A loaf cut open on a bread board. One mouse bakes, one sells and one sleeps in a matchbox.";
  scene.words = "mice kitchen food cosy cozy cute shop baker";
  scene.view = { yaw: 0.3, pitch: 0.24, distance: 17.4, target: [0, 0.9, 0] };
  scene.light = "dusk";
  scene.headroom = 0.12;
  scene.sky = skyLike("nature-afternoon-wall", { stops: ["#D79A66", "#E9BD8A", "#F6DDB4", "#FFF3DA"] });
  const kit = new Kit(scene, 733);
  const [crust, crumb, cream, white, red, pink, gold, wood, dark, mint, blue, black] = [kit.mat("crust", { surface: "roof", gain: 0.98, glow: 0.24, grain: 0.1 }), kit.mat("crumb", { surface: "wall", gain: 1.12, glow: 0.68 }), kit.mat("cream", { surface: "wall", gain: 1.12, glow: 0.6 }), kit.mat("soft white", { surface: "snow", gain: 1.08, glow: 0.74 }), kit.mat("jam red", { surface: "cloth", glow: 0.25 }), kit.mat("rose", { surface: "bloom", glow: 0.35 }), kit.mat("butter", { surface: "light", gain: 0.98, glow: 0.35 }), kit.mat("wood"), kit.mat("dark"), kit.mat("mint", { surface: "pine", gain: 1.1, glow: 0.5 }), kit.mat("night blue", { surface: "water", gain: 1, glow: 0.45 }), kit.mat("black")];

  // ── the bread board ──
  const [W, D] = [2.5, 1.55];
  scene.add(shape((x, y, z) => { const [a, b] = [Math.max(0, Math.abs(x) - W + 0.4), Math.max(0, Math.abs(z) - D + 0.4)]; return Math.max(flat(a, b) - 0.4, Math.abs(y + 0.1) - 0.1); }, [0, -0.1, 0], 3.1), (x, y, z, _nx, ny) => {
    if (ny < 0.5) return { mat: wood, tone: y > -0.04 ? 1.15 : 0.9 + 0.16 * noise(x * 2, y * 26, z * 2) };
    const [a, b] = [Math.max(0, Math.abs(x) - W + 0.52), Math.max(0, Math.abs(z) - D + 0.52)];
    if (Math.abs(flat(a, b) - 0.4) < 0.025 && (a > 0 || b > 0)) return { mat: wood, tone: 0.7 };
    const plank = Math.floor((z + 9) / 0.42);
    return { mat: plank % 3 === 1 ? wood : kit.mat("maple", { surface: "wood", gain: 1.42, glow: 0.12 }), tone: 0.98 + 0.12 * noise(x * 1.2, plank * 3, z * 16) };
  });

  // ── the loaf and its rooms ──
  const L: Vec3 = [-0.3, 0.72, -0.3];
  const [RX, RY, RZ, CUT, END] = [1.86, 1.42, 1.12, 0.14, 1.12];
  const whole = ellipsoid(L[0], L[1], L[2], RX, RY, RZ);
  const rind = (x: number, y: number, z: number) => 1 - Math.hypot((x - L[0]) / RX, (y - L[1]) / RY, (z - L[2]) / RZ);
  // Middle, half width, floor, height.
  const rooms: [number, number, number, number][] = [[-1.2, 0.61, 0.14, 0.84], [0.27, 0.71, 0.14, 0.86], [-0.34, 0.95, 1.14, 0.66]];
  const roomAt = (x: number, y: number) => (y > 1.05 ? 2 : x < -0.52 ? 0 : 1);
  const hollowed = (x: number, y: number, z: number) => {
    let d = 9;
    const back = clamp((CUT - z) / 0.95, 0, 1);
    for (const [cx, w, floor, h] of rooms) {
      const p = Math.cbrt((Math.abs(x - cx) / (w * (1 - 0.13 * back))) ** 3 + (Math.abs(y - floor - h * 0.34) / (h * 0.66)) ** 3);
      d = Math.min(d, Math.max((p - 1) * 0.5, floor - y, -0.9 - z));
    }
    d = Math.min(d, Math.max(0.14 - y, y - 0.66, -0.85 - x, x + 0.25, -0.5 - z), Math.max(Math.abs(x - 0.3) - 0.13, 0.8 - y, y - 1.2, -0.36 - z));
    return d - 0.008 * noise(x * 9, y * 9, z * 9);
  };
  scene.add(shape((x, y, z) => Math.max(whole.dist(x, y, z), 0.005 - y, z - CUT, x - END, -hollowed(x, y, z)) * 0.72, L, 2.3), (x, y, z, nx, ny, nz) => {
    const skin = rind(x, y, z);
    if ((nz > 0.7 && z > CUT - 0.04) || (nx > 0.7 && x > END - 0.04)) {
      if (skin < 0.045) return { mat: crust, tone: 0.8 };
      if (skin < 0.075) return { mat: crust, tone: 1.15 };
      const hole = noise(x * 8.5, y * 8.5, z * 3 + 4);
      return { mat: crumb, tone: hole > 0.46 ? 0.8 : 1.0 + 0.05 * hole };
    }
    if (skin > 0.06) {
      const room = roomAt(x, y);
      if (ny > 0.6) return { mat: kit.mat("biscuit", { surface: "roof", gain: 1.12, glow: 0.45 }), tone: fract((x + 9) / 0.17) < 0.12 ? 0.72 : 1 };
      if (ny < -0.6) return { mat: crumb, tone: 0.85 };
      if (room === 1) return { mat: fract((x + 9) / 0.16) < 0.5 ? mint : cream, tone: 0.92 };
      if (room === 2) return { mat: blue, tone: noise(x * 10, y * 10, 3) > 0.62 ? 1.6 : 0.86 };
      return { mat: crumb, tone: 0.95 };
    }
    // Slashes from the baker's blade, and flour that stayed on top.
    const slash = fract((x - L[0] + (z - L[2]) * 0.55) / 0.56 + 0.5);
    if (y > 1.24 && slash < 0.24) return { mat: crumb, tone: 0.84 + 0.2 * Math.sin(slash * 26) };
    if (ny > 0.35 && noise(x * 7, y * 7, z * 7) > 0.42) return { mat: cream, tone: 0.9 };
    return { mat: crust, tone: 0.86 + 0.22 * noise(x * 4, y * 4, z * 4) - (slash < 0.3 && y > 1.2 ? 0.2 : 0) };
  });

  // ── a mouse on its hind legs, 0.3 high ──
  const grey = kit.mat("mouse grey", { surface: "metal", gain: 1.3, glow: 0.62 });
  const brown = kit.mat("mouse brown", { surface: "wood", gain: 1.5, glow: 0.55 });
  const mouse = (coat: number, o: { hat?: boolean; apron?: boolean; scarf?: number; cap?: boolean; tail?: number } = {}): Thing => {
    const t = new Thing()
      .add(melted(0.02, ellipsoid(0, 0.105, 0, 0.074, 0.1, 0.068), ellipsoid(0, 0.235, 0.015, 0.06, 0.056, 0.062), ellipsoid(0, 0.222, 0.078, 0.028, 0.024, 0.036), capsule([-0.06, 0.15, 0.03], [-0.045, 0.125, 0.1], 0.019), capsule([0.06, 0.15, 0.03], [0.045, 0.125, 0.1], 0.019)), (x, y, z) => {
        if (o.scarf !== undefined && Math.abs(y - 0.185) < 0.02) return { mat: o.scarf, tone: 1.1 };
        if (o.apron && z > 0.02 && y < 0.17 && Math.abs(x) < 0.056) return { mat: white, tone: 1 };
        return { mat: coat, tone: !o.apron && z > 0.045 && y < 0.16 && Math.abs(x) < 0.04 ? 1.35 : 1 };
      })
      .add(together(ellipsoid(-0.062, 0.302, -0.01, 0.048, 0.05, 0.018), ellipsoid(0.062, 0.302, -0.01, 0.048, 0.05, 0.018)), (x, y, z) => ({ mat: z > -0.004 && flat(Math.abs(x) - 0.062, y - 0.302) < 0.032 ? pink : coat, tone: 1 }))
      .add(together(sphere(-0.031, 0.25, 0.068, 0.015), sphere(0.031, 0.25, 0.068, 0.015), sphere(0, 0.226, 0.116, 0.014)), black)
      .add(together(ellipsoid(-0.036, 0.013, 0.03, 0.026, 0.016, 0.044), ellipsoid(0.036, 0.013, 0.03, 0.026, 0.016, 0.044)), pink);
    const s = o.tail ?? 1;
    if (s) t.add(together(capsule([0, 0.04, -0.06], [s * 0.05, 0.03, -0.14], 0.014), capsule([s * 0.05, 0.03, -0.14], [s * 0.13, 0.05, -0.17], 0.013), capsule([s * 0.13, 0.05, -0.17], [s * 0.17, 0.11, -0.17], 0.012)), pink);
    if (o.hat) t.add(cylinder(0, 0.312, 0, 0.04, 0.03), white).add(melted(0.02, sphere(-0.025, 0.37, 0, 0.038), sphere(0.028, 0.366, 0.01, 0.038), sphere(0, 0.385, -0.01, 0.038)), { mat: white, tone: 1.1 });
    if (o.cap) t.add(cone(0, 0.33, -0.01, 0.062, 0.012, 0.06), (_x, y) => ({ mat: fract(y / 0.05) < 0.5 ? red : white, tone: 1 })).add(sphere(0, 0.4, -0.01, 0.022), white);
    return t;
  };

  // ── the bakehouse: an oven of bricks with a macaroni for a chimney, and a table ──
  const O: Vec3 = [-1.44, 0.14, -0.48];
  const [MOUTH, SILL] = [0.17, 0.2];
  const bricks = kit.masonry("brick", kit.mat("brick", { surface: "rock", glow: 0.25 }));
  const arch = (x: number, y: number) => flat(x - O[0], Math.max(0, y - O[1] - SILL)) - MOUTH;
  const mouth = shape((x, y, z) => Math.max(arch(x, y), O[1] + 0.08 - y, O[2] - 0.12 - z), [O[0], O[1] + 0.2, O[2] + 0.2], 0.6);
  scene.add(without(shape((x, y, z) => Math.max(ellipsoid(O[0], O[1] + 0.14, O[2], 0.39, 0.42, 0.36).dist(x, y, z), O[1] - y), [O[0], O[1] + 0.22, O[2]], 0.5), mouth), (x, y, z) => {
    const edge = arch(x, y);
    if (z > O[2] + 0.05 && edge < 0.06 && y > O[1] + 0.06) return edge < 0.008 ? { mat: black, tone: 1.2 } : { mat: cream, tone: fract(Math.atan2(x - O[0], y - O[1] - SILL) * 2.2) < 0.2 ? 0.7 : 0.95 };
    return bricks(Math.atan2(x - O[0], z - O[2]) * 0.36, y, x, y, z);
  });
  scene.put(kit.flames(0.2, 0.1, { count: 38, sparks: 4 }), [O[0], O[1] + 0.12, O[2]]);
  scene.lamp([O[0], O[1] + 0.24, O[2] + 0.5], { reach: 1.1, power: 0.5, group: 1, halo: 0.45 });
  const pasta = (_x: number, y: number) => ({ mat: gold, tone: fract(y / 0.07) < 0.3 ? 0.82 : 1.08 });
  scene.add(pole([O[0], O[1] + 0.5, O[2]], [O[0], O[1] + 0.95, O[2]], 0.07), pasta);
  const CHIM: Vec3 = [-1.46, 2.12, -0.5];
  scene.add(without(pole([CHIM[0], 1.4, CHIM[2]], CHIM, 0.095), cylinder(CHIM[0], CHIM[1], CHIM[2], 0.055, 0.12)), pasta);
  scene.put(kit.smoke(11, "smoke", 0.055), [CHIM[0], CHIM[1], CHIM[2]]);

  const peel = scene.part({ pivot: O, shown: [0, 0.03, 0.5] });
  const PZ = O[2] + 0.16;
  scene.add(together(box(O[0], O[1] + 0.115, PZ, 0.13, 0.016, 0.14, 0.01), pole([O[0], O[1] + 0.12, PZ + 0.1], [O[0] + 0.02, O[1] + 0.12, PZ + 0.62], 0.02)), { mat: brown, tone: 1.15 }, { part: peel });
  scene.add(ellipsoid(O[0], O[1] + 0.17, PZ, 0.12, 0.086, 0.105), (x, _y, z) => ({ mat: Math.min(Math.abs(x - O[0] - (z - PZ)), Math.abs(x - O[0] + (z - PZ))) < 0.024 ? cream : crust, tone: 1.12 }), { part: peel });

  const T: Vec3 = [-0.88, 0.14, -0.14];
  scene.add(together(box(T[0], T[1] + 0.19, T[2], 0.23, 0.02, 0.14, 0.008), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => box(T[0] + a * 0.18, T[1] + 0.085, T[2] + b * 0.1, 0.024, 0.09, 0.024)))), { mat: brown, tone: 0.95 });
  const DOUGH: Vec3 = [T[0] - 0.02, T[1] + 0.21, T[2] + 0.02];
  const dough = scene.part({ pivot: DOUGH, axis: [0, 0, 1] });
  scene.add(melted(0.03, ellipsoid(DOUGH[0], DOUGH[1] + 0.035, DOUGH[2], 0.13, 0.058, 0.09), sphere(DOUGH[0] + 0.05, DOUGH[1] + 0.065, DOUGH[2], 0.05)), { mat: cream, tone: 1.1 }, { part: dough });
  const BAKER: Vec3 = [T[0] + 0.02, T[1] + 0.02, T[2] - 0.3];
  const baker = scene.part({ pivot: BAKER });
  scene.put(mouse(grey, { hat: true, apron: true }), BAKER, { yaw: 0.25, size: 1.7, part: baker });
  scene.lamp([T[0], 0.8, T[2] + 0.1], { reach: 0.9, power: 0.35, halo: 0 });

  // ── the shop: a counter of cakes, a bell, a shelf of bread ──
  const C: Vec3 = [0.28, 0.14, -0.08];
  const DESK = C[1] + 0.27;
  scene.add(box(C[0], C[1] + 0.125, C[2], 0.5, 0.125, 0.1), (x, y) => ({ mat: y < C[1] + 0.045 ? brown : fract((x + 9) / 0.15) < 0.5 ? red : white, tone: 1 }));
  scene.add(box(C[0], DESK - 0.012, C[2], 0.53, 0.02, 0.13, 0.008), { mat: brown, tone: 1.2 });
  const cupcake = (icing: number) => new Thing().add(cone(0, 0.035, 0, 0.042, 0.056, 0.035), (x, _y, z) => ({ mat: fract(Math.atan2(x, z) * 1.6) < 0.5 ? gold : white, tone: 1 })).add(melted(0.015, sphere(0, 0.09, 0, 0.054), sphere(0, 0.13, 0, 0.032)), icing).add(sphere(0, 0.168, 0, 0.019), red);
  scene.put(cupcake(pink), [C[0] - 0.02, DESK, C[2] + 0.03]);
  scene.put(cupcake(mint), [C[0] + 0.12, DESK, C[2] - 0.01]);
  const CAKE: Vec3 = [C[0] + 0.31, DESK, C[2] + 0.01];
  scene.add(together(cylinder(CAKE[0], CAKE[1] + 0.03, CAKE[2], 0.02, 0.03), cylinder(CAKE[0], CAKE[1] + 0.065, CAKE[2], 0.11, 0.012)), { mat: white, tone: 1 });
  scene.add(cylinder(CAKE[0], CAKE[1] + 0.125, CAKE[2], 0.088, 0.052, 0.014), (x, y, z, _nx, ny) => (ny > 0.6 || y > CAKE[1] + 0.15 - 0.018 * Math.sin(Math.atan2(x - CAKE[0], z - CAKE[2]) * 7) ? { mat: pink, tone: 1.05 } : { mat: brown, tone: 1.25 }));
  scene.add(sphere(CAKE[0], CAKE[1] + 0.2, CAKE[2], 0.028), { mat: red, tone: 1.1 });
  const BUN: Vec3 = [C[0] - 0.23, DESK + 0.05, C[2] + 0.05];
  const bun = scene.part({ pivot: BUN });
  scene.add(ellipsoid(...BUN, 0.085, 0.058, 0.072), (x, y, z) => ({ mat: y > BUN[1] + 0.02 && noise(x * 30, y * 30, z * 30) > 0.3 ? white : crust, tone: 1.2 }), { part: bun });
  const BELL: Vec3 = [C[0] - 0.42, DESK + 0.035, C[2] + 0.04];
  const bell = scene.part({ pivot: BELL, axis: [0, 0, 1] });
  scene.add(shape((x, y, z) => Math.max(Math.hypot(x - BELL[0], y - BELL[1], z - BELL[2]) - 0.075, BELL[1] - 0.012 - y), BELL, 0.1), { mat: gold, tone: 1.05 }, { part: bell });
  scene.add(sphere(BELL[0], BELL[1] + 0.088, BELL[2], 0.018), { mat: dark, tone: 1 }, { part: bell });
  scene.add(cylinder(BELL[0], BELL[1] - 0.024, BELL[2], 0.088, 0.012), dark);
  const KEEPER: Vec3 = [C[0] - 0.2, C[1] + 0.1, C[2] - 0.32];
  const keeper = scene.part({ pivot: KEEPER });
  scene.put(mouse(brown, { apron: true, scarf: red }), KEEPER, { yaw: 0.35, size: 1.75, part: keeper });
  const SHELF = 0.62;
  scene.add(box(-0.1, SHELF, -0.78, 0.33, 0.016, 0.09), { mat: brown, tone: 0.95 });
  scene.add(together(...[-0.31, -0.1, 0.1].map((x) => ellipsoid(x, SHELF + 0.07, -0.75, 0.09, 0.062, 0.06))), { mat: crust, tone: 1.25 });
  const hung = (x: number, top: number, y: number, z: number) => { scene.add(together(pole([x, top, z], [x, y + 0.05, z], 0.012), sphere(x, y, z, 0.052)), kit.mat("lit"), { shadow: false }); };
  scene.lamp([C[0] - 0.06, 0.8, 0.05], { reach: 1.0, power: 0.45, halo: 0 });
  hung(C[0] - 0.06, 0.99, 0.86, -0.3);
  // A frill like a cake case over the shop, sugar lumps for steps.
  scene.add(shape((x, y, z) => Math.max(Math.abs(z - CUT - 0.03) - 0.028, y - 1.1, 0.97 - 0.045 * Math.abs(Math.sin((x + 9) * 19.6)) - y, Math.abs(x - 0.27) - 0.7) * 0.7, [0.27, 1.02, CUT + 0.03], 0.75), (x) => ({ mat: fract((x + 9) / 0.3206) < 0.5 ? red : white, tone: 1 }));
  for (const x of [0.38, 0.56, 0.74]) scene.add(box(x, 0.045, CUT + 0.11, 0.08, 0.045, 0.075, 0.014), { mat: white, tone: 1.05 });

  // ── a small customer ──
  const SMALL: Vec3 = [0.1, 0, 0.66];
  const small = scene.part({ pivot: SMALL });
  scene.put(mouse(white, { scarf: blue, tail: -1 }), SMALL, { yaw: -2.4, size: 1.5, part: small });
  scene.add(together(cylinder(SMALL[0] - 0.02, 0.055, SMALL[2] + 0.3, 0.09, 0.055), tipped(ring(SMALL[0] - 0.02, 0.11, SMALL[2] + 0.3, 0.085, 0.012), [SMALL[0] - 0.02, 0.11, SMALL[2] + 0.3], [1, 0, 0], Math.PI / 2)), (x, y, z) => ({ mat: brown, tone: (Math.floor(y / 0.03) + Math.floor((x + z + 9) / 0.045)) % 2 ? 1.25 : 0.95 }));

  // ── upstairs: a bed in a matchbox, sacks of flour, a ladder of toothpicks ──
  const A: Vec3 = [-0.84, 1.14, -0.2];
  scene.add(without(box(A[0], A[1] + 0.065, A[2], 0.37, 0.065, 0.19, 0.006), box(A[0], A[1] + 0.12, A[2], 0.34, 0.09, 0.16)), (x, y, z) => (z > A[2] + 0.16 ? { mat: Math.abs(x - A[0]) < 0.14 && Math.abs(y - A[1] - 0.065) < 0.036 ? gold : red, tone: 1 } : { mat: cream, tone: 0.95 }));
  scene.add(ellipsoid(A[0] - 0.22, A[1] + 0.12, A[2], 0.1, 0.05, 0.13), { mat: white, tone: 1.05 });
  scene.add(shape((x, y, z) => Math.max(ellipsoid(A[0] + 0.13, A[1] + 0.08, A[2], 0.22, 0.13, 0.17).dist(x, y, z), A[1] + 0.05 - y), [A[0] + 0.13, A[1] + 0.12, A[2]], 0.3), (x, _y, z) => ({ mat: [pink, white, gold, mint][(Math.floor((x + 9) / 0.1) + 2 * Math.floor((z + 9) / 0.1)) % 4], tone: 1 }));
  const HIP: Vec3 = [A[0] + 0.12, A[1] + 0.16, A[2]];
  const sleeper = scene.part({ pivot: HIP, axis: [0, 0, 1] });
  scene.put(leaning(mouse(grey, { cap: true, tail: 0 }), [0, 0, 1], Math.PI / 2), HIP, { size: 1.5, part: sleeper });
  const sack = (): Thing => new Thing().add(melted(0.03, ellipsoid(0, 0.095, 0, 0.1, 0.1, 0.08), cylinder(0, 0.2, 0, 0.03, 0.02), ellipsoid(0, 0.235, 0, 0.055, 0.022, 0.04)), (x, y, z) => (Math.abs(y - 0.19) < 0.014 ? { mat: red, tone: 1 } : { mat: z > 0.04 && flat(x, y - 0.1) < 0.036 ? gold : cream, tone: 0.98 }));
  scene.put(sack(), [0.08, A[1], -0.56], { yaw: 0.2, size: 1.3 });
  scene.put(sack(), [-0.22, A[1], -0.6], { yaw: 0.5, size: 1.3 });
  scene.add(together(...[-1, 1].map((s) => pole([0.3 + s * 0.085, 0.14, -0.3], [0.3 + s * 0.085, 1.4, -0.32], 0.014)), ...Array.from({ length: 9 }, (_v, i) => pole([0.215, 0.26 + i * 0.13, -0.3], [0.385, 0.26 + i * 0.13, -0.3], 0.012))), { mat: gold, tone: 0.92 });
  scene.lamp([-0.3, 1.6, 0.02], { reach: 1.0, power: 0.4, halo: 0 });
  hung(-0.3, 1.79, 1.6, -0.3);

  // ── a wooden spoon for a slide ──
  const [TOP, FOOT]: Vec3[] = [[0.46, 1.16, 0.14], [1.62, 0.12, 0.92]];
  const spoon = kit.mat("spoon", { surface: "wood", gain: 1.6, glow: 0.2 });
  scene.add(pole(TOP, FOOT, 0.045, 0.055), { mat: spoon, tone: 1 });
  scene.add(without(ellipsoid(FOOT[0] + 0.14, FOOT[1] - 0.06, FOOT[2] + 0.1, 0.28, 0.1, 0.2), ellipsoid(FOOT[0] + 0.14, FOOT[1] + 0.01, FOOT[2] + 0.1, 0.23, 0.08, 0.15)), { mat: spoon, tone: 1 });
  const S0: Vec3 = [0.42, 1.18, 0.08];
  const load = scene.part({ pivot: S0 });
  scene.put(sack(), S0, { yaw: 0.5, size: 1.25, part: load });

  // ── the knife, and the end of the loaf ──
  const KN: Vec3 = [END + 0.03, 1.34, 0.2];
  const knife = scene.part({ pivot: KN });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - KN[0]) - 0.021, y - 1.5, 1.2 + 0.018 * Math.abs(Math.sin(z * 34)) - y, z - 0.86, -1.2 - z + 0.5 * (y - 1.2)) * 0.8, [KN[0], 1.35, -0.15], 1.1), (_x, y) => ({ mat: kit.mat("steel", { surface: "metal", gain: 1.35, glow: 0.35 }), tone: y > 1.43 ? 0.8 : 1.1 }), { part: knife });
  scene.add(box(KN[0], 1.37, 1.12, 0.045, 0.072, 0.29, 0.03), (_x, y, z) => ({ mat: Math.abs(fract((z - 0.92) / 0.17) - 0.5) < 0.12 && Math.abs(y - 1.37) < 0.024 ? gold : dark, tone: 1.1 }), { part: knife });
  const FALL: Vec3 = [END + 0.2, 0.02, L[2]];
  const heel = scene.part({ pivot: FALL, axis: [0, 0, 1], shown: [0.7, 0, 0] });
  scene.add(shape((x, y, z) => Math.max(whole.dist(x, y, z), 0.005 - y, END + 0.055 - x) * 0.9, [END + 0.25, L[1], L[2]], 1.15), (x, y, z, nx) => {
    const skin = rind(x, y, z);
    if (nx < -0.7) return skin < 0.05 ? { mat: crust, tone: 0.85 } : { mat: crumb, tone: noise(x * 8.5, y * 8.5, z * 8.5) > 0.46 ? 0.82 : 1.02 };
    return { mat: crust, tone: 0.9 + 0.2 * noise(x * 4, y * 4, z * 4) };
  }, { part: heel });

  // ── a cheese, a jar of jam, and a pretzel over the roof ──
  const CR = 0.23;
  const CH: Vec3 = [-1.42, CR, 1.1];
  const cheese = scene.part({ pivot: CH, axis: [0, 0, 1] });
  scene.add(shape((x, y, z) => {
    const [a, b, c] = [x - CH[0], y - CH[1], z - CH[2]];
    const wheel = Math.max(flat(a, b) - CR, Math.abs(c) - 0.1);
    const turn = Math.atan2(b, a);
    const slice = Math.max(Math.abs(turn - 0.7) - 0.42, 0.02 - flat(a, b)) * flat(a, b);
    const holes = Math.min(...[[0.09, -0.1, 0.1, 0.045], [-0.1, 0.06, 0.1, 0.05], [-0.06, -0.12, 0.1, 0.035], [0.0, 0.14, 0.1, 0.034]].map(([u, v, w, r]) => Math.hypot(a - u, b - v, c - w) - r));
    return Math.max(wheel, -slice, -holes) * 0.8;
  }, CH, CR + 0.12), (x, y, _z, _nx, _ny, nz) => (flat(x - CH[0], y - CH[1]) > CR - 0.028 && Math.abs(nz) < 0.7 ? { mat: red, tone: 1 } : { mat: gold, tone: Math.abs(nz) > 0.7 ? 1.05 : 0.9 }), { part: cheese });

  const J: Vec3 = [-2.12, 0, 0.74];
  scene.add(cylinder(J[0], 0.24, J[2], 0.23, 0.24, 0.05), (x, y, z) => {
    const u = Math.atan2(x - J[0], z - J[2]) - 0.3;
    if (Math.abs(u) < 0.72 && Math.abs(y - 0.23) < 0.1) { const s = flat(u * 0.23, y - 0.225 + 0.012) ; return s < 0.05 ? { mat: red, tone: 1.1 } : Math.abs(u * 0.23) < 0.03 && y > 0.27 && y < 0.3 ? { mat: kit.mat("leaf"), tone: 1 } : { mat: cream, tone: 1.05 }; }
    return { mat: kit.mat("jam", { surface: "cloth", gain: 0.72, glow: 0.35 }), tone: y > 0.4 ? 1.7 : 1 };
  });
  const HINGE: Vec3 = [J[0] - 0.06, 0.46, J[2] - 0.19];
  const lid = scene.part({ pivot: HINGE, axis: [0.95, 0, -0.3] });
  scene.add(cylinder(J[0], 0.52, J[2], 0.215, 0.035, 0.012), (x, _y, z) => ({ mat: (Math.floor((x + 9) / 0.075) + Math.floor((z + 9) / 0.075)) % 2 ? red : white, tone: 1 }), { part: lid });
  scene.add(cylinder(J[0], 0.478, J[2], 0.17, 0.012), { mat: red, tone: 0.75 });

  const SIGN: Vec3 = [-0.4, 2.52, -0.3];
  const sign = scene.part({ pivot: SIGN, swing: 0.25, beats: 1 });
  const loop: [number, number][] = [[0, 0.42], [0.3, 0.68], [0.64, 0.5], [0.7, 0.1], [0.42, -0.36], [0, -0.58], [-0.42, -0.36], [-0.7, 0.1], [-0.64, 0.5], [-0.3, 0.68], [0, 0.42]];
  const inSign = ([u, v]: [number, number], out = 0): Vec3 => [SIGN[0] + u * 0.3, SIGN[1] + v * 0.3, SIGN[2] + out];
  scene.add(melted(0.012, ...loop.slice(1).map((p, i) => capsule(inSign(loop[i]), inSign(p), 0.04)), ...[-1, 1].flatMap((s) => [capsule(inSign([0, 0.42], s * 0.03), inSign([s * 0.14, 0.02], 0.03), 0.036), capsule(inSign([s * 0.14, 0.02], 0.03), inSign([s * 0.42, -0.36], 0.04), 0.036)])), (x, y, z) => ({ mat: noise(x * 40, y * 40, z * 40) > 0.6 ? white : crust, tone: 1.1 }), { part: sign });
  scene.add(pole([SIGN[0], 2.05, SIGN[2]], [SIGN[0], SIGN[1] - 0.16, SIGN[2]], 0.02), { mat: gold, tone: 0.95 });

  // ── a mouse in the crust ──
  const NEST: Vec3 = [0.66, 1.42, -0.16];
  const peeker = scene.part({ pivot: NEST, shown: [0, 0.46, 0.05] });
  scene.put(mouse(brown, { tail: 0 }), NEST, { yaw: 0.3, size: 1.4, part: peeker });
  scene.add(shape((x, y, z) => Math.max(whole.dist(x, y, z) - 0.02, flat(x - NEST[0], z - NEST[2]) - 0.17, 1.6 - y), [NEST[0], 1.85, NEST[2]], 0.32), (x, _y, z) => (flat(x - NEST[0], z - NEST[2]) > 0.135 ? { mat: crumb, tone: 0.9 } : { mat: dark, tone: 0.6 }));

  // ── lights along the crust, crumbs on the board ──
  const rim = (deg: number): Vec3 => { const a = (deg * Math.PI) / 180; return [L[0] + Math.cos(a) * 1.6, L[1] + Math.sin(a) * 1.215, CUT + 0.03]; };
  const spots = [170, 143, 116, 90, 64, 38];
  for (let i = 1; i < spots.length; i += 1) scene.put(kit.string(rim(spots[i - 1]), rim(spots[i]), 5, { sag: 0.05, lights: "lit" }), [0, 0, 0]);
  for (let i = 0; i < 40; i += 1) { const [x, z] = [kit.between(-W + 0.3, W - 0.2), kit.between(0.25, D - 0.1)]; for (const [a, b] of [[0, 0], [kit.between(-0.03, 0.03), kit.between(-0.03, 0.03)]]) scene.disc({ at: [x + a, 0.014, z + b], faces: [-0.2, 1, 0.3], r: kit.between(0.018, 0.032), mat: i % 3 ? crumb : crust, tone: 1 }); }

  // ── what flies when something is touched ──
  const flour = (at: Vec3, count: number, wide: number) => scene.burst({ at, count, mat: [white, cream], r: 0.034, speed: 0.75, gravity: 0.7, seconds: 1.5, spread: 1.3, wide, way: [0, 0.8, 0.3], light: [1, 0.8, 0.6, 0.3] });
  const puff = flour([DOUGH[0], DOUGH[1] + 0.05, DOUGH[2] + 0.06], 60, 0.1);
  const landing = flour([FOOT[0] + 0.12, FOOT[1] + 0.05, FOOT[2] + 0.1], 110, 0.14);
  const crumbs = scene.burst({ at: [KN[0], 1.2, 0.1], count: 90, mat: [crumb, crust], r: 0.024, speed: 0.8, gravity: 2.6, seconds: 1.5, spread: 1, wide: 0.3, way: [0.3, 0.8, 0.6] });
  const HEART = ["01010", "11111", "11111", "01110", "00100"];
  const love = burstOf(scene, { speed: 0.02, gravity: -0.3, seconds: 2.6 }, [[-0.12, 0.66, 0], [0.12, 0.74, 0.5]].flatMap(([x, y, start]) => HEART.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [SMALL[0] + x + (i - 2) * 0.034, y - j * 0.034, SMALL[2] + 0.1] as Vec3, faces: [0.3, 0.1, 1] as Vec3, r: 0.024, mat: red, start }] : [])))));
  const ding = burstOf(scene, { speed: 0.55, gravity: 0, seconds: 0.7 }, Array.from({ length: 16 }, (_v, i) => { const a = (i / 16) * 6.283; return { at: [BELL[0], BELL[1] + 0.06, BELL[2] + 0.06] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.2] as Vec3, r: 0.02, mat: gold }; }));
  const hot = scene.burst({ at: [O[0], O[1] + 0.28, 0.2], count: 36, mat: kit.mat("mist"), r: 0.04, speed: 0.4, gravity: -0.35, seconds: 1.8, spread: 0.7, wide: 0.08, way: [0, 1, 0.2] });

  // ── touches ──
  scene.spot("Ring the shop bell", BELL, 0.14, act.swing(bell, 0.9, { turn: 0.3 }), act.burst(ding), act.hop(keeper, 0.5, 0.16, { after: 0.25 }), act.hop(keeper, 0.45, 0.1, { after: 0.8 }));
  scene.spot("Knead the dough", [DOUGH[0], DOUGH[1] + 0.06, DOUGH[2]], 0.2, ...[0, 0.55, 1.1].flatMap((t) => [act.hop(baker, 0.5, 0.11, { after: t }), act.bow(dough, 0.3, [0, -0.03, 0], t + 0.45)]), act.swing(dough, 1.8, { turn: 0.2, after: 0.4 }), act.burst(puff, 0.5));
  scene.spot("Pull the bread from the oven", [O[0], O[1] + 0.13, 0.12], 0.17, act.go(peel, 4, { move: [0.02, 0.03, 0.5] }), act.burst(hot, 1.3));
  scene.spot("Light or put out the fire", [O[0], O[1] + 0.36, O[2] + 0.3], 0.26, act.lamps(1));
  scene.spot("Sell the small mouse a bun", [SMALL[0], 0.26, SMALL[2]], 0.28, act.go(bun, 5, { move: [SMALL[0] - 0.13 - BUN[0], 0.27 - BUN[1], SMALL[2] - 0.12 - BUN[2]], after: 0.2 }), act.bow(bun, 1.9, [0, 0.26, 0], 0.2), act.hop(keeper, 0.5, 0.1), act.burst(love, 2), act.hop(small, 0.5, 0.14, { after: 2.1 }));
  scene.spot("Wake the mouse upstairs", [A[0] - 0.12, A[1] + 0.18, A[2]], 0.28, act.go(sleeper, 4.6, { turn: -1.25 }), act.swing(sleeper, 1.4, { turn: 0.09, after: 1.5 }));
  scene.spot("Slide the sack down the spoon", [S0[0], S0[1] + 0.14, S0[2]], 0.24, act.go(load, 4.4, { move: [FOOT[0] + 0.12 - S0[0], FOOT[1] - 0.03 - S0[1], FOOT[2] + 0.1 - S0[2]] }), act.burst(landing, 1.5));
  scene.spot("Call the mouse from the crust", [NEST[0], 1.94, NEST[2]], 0.24, act.go(peeker, 4, { move: [0, 0.46, 0.05] }), act.swing(peeker, 1.6, { turn: 0.5, after: 1.4 }));
  scene.spot("Cut the end off the loaf", [KN[0] + 0.02, 1.3, 0.95], 0.4, act.swing(knife, 2.6, { move: [0, 0, 0.24] }), act.bow(knife, 3, [0, -1.05, 0], 0.2), act.burst(crumbs, 0.5), act.go(heel, 6, { turn: -1.28, after: 1.5 }));
  scene.spot("Roll the cheese along the board", CH, 0.27, act.go(cheese, 5, { move: [1.45, 0, 0], turn: -1.45 / CR }));
  scene.spot("Open or close the jam jar", [J[0], 0.42, J[2]], 0.3, act.flip(lid, 0.9, { turn: -1.75 }));
  scene.spot("Switch the lights in the bakery", [-0.3, 1.5, CUT], 0.6, act.lamps(0));
  void DISC;
  void mix;
  return scene;
}

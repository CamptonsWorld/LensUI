import { comes, lathe, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, tipped, together, type Vec3 } from "../shapes";

export function sushiBar(): Scene {
  const scene = new Scene("sushi-bar", "Sushi bar", { rock: "#6E6A7E", grass: "#6DBB74", wall: "#EBD2A8", roof: "#FF8450", wood: "#9C623E", water: "#3478C0", light: "#FFC860", pine: "#24402F", cloth: "#D93A3E", bloom: "#FFA8A0", metal: "#A8A6BA", snow: "#FFFBF4" });
  scene.about = "A round counter where the plates come past by themselves, a chef in the middle and a cat that brings luck.";
  scene.words = "japan japanese food restaurant fish conveyor sake";
  scene.view = { yaw: 0.36, pitch: 0.46, distance: 17.7, target: [0, 0.62, -0.1] };
  scene.light = "dusk";
  scene.sky = skyLike("glass-fluted-dusk");
  const kit = new Kit(scene, 57);
  const [wood, cream, white, red, blue, salmon, seaweed, gold, green, pink, steel, dark, stone] = [kit.mat("wood"), kit.mat("wall"), kit.mat("white", { glow: 0.08 }), kit.mat("cloth"), kit.mat("water"), kit.mat("roof"), kit.mat("pine", { gain: 0.8 }), kit.mat("brass", { gain: 1.05 }), kit.mat("leaf"), kit.mat("bloom"), kit.mat("metal", { gain: 1.2 }), kit.mat("dark"), kit.mat("stone")];

  // ── the room: a floor of boards and the wall behind with its shelf and print ──
  const [W, FRONT, BACK] = [2.2, 1.9, -1.62];
  scene.add(box(0, -0.16, (FRONT + BACK) / 2, W, 0.16, (FRONT - BACK) / 2, 0.02), (x, y, z, _nx, ny) => (ny < 0.6 ? { mat: y > -0.07 ? wood : stone, tone: 0.85 + 0.1 * noise(x * 5, y * 8, z * 5) } : flat(x, z) > 1.9 && flat(x, z) < 1.96 ? { mat: red, tone: 0.8 } : { mat: wood, tone: 0.78 + 0.16 * shadeOf(Math.floor(x / 0.2), 7) - (fract(x / 0.2) < 0.08 ? 0.25 : 0) }));
  const H = 2.05;
  /** The print: a wave that rolls to the right, and a red sun. */
  const print = (u: number, v: number): Paint => {
    if (flat(u - 0.42, v - 0.16) < 0.17) return red;
    const crest = 0.02 + 0.3 * Math.exp(-(((u + 0.36) / 0.26) ** 2)) + 0.05 * Math.sin(u * 9);
    if (v < crest - 0.06) return { mat: blue, tone: fract((v - crest) / 0.09) < 0.3 ? 1.7 : 0.9 };
    return v < crest ? white : { mat: cream, tone: 1.05 };
  };
  scene.add(box(0, H / 2, BACK + 0.05, W, H / 2, 0.06, 0.01), (x, y, _z, _nx, _ny, nz) => {
    if (nz < 0.5) return { mat: wood, tone: 0.7 };
    if (Math.abs(x - 0.86) < 0.82 && Math.abs(y - 1.4) < 0.4) return Math.abs(x - 0.86) > 0.78 || Math.abs(y - 1.4) > 0.36 ? dark : print(x - 0.86, y - 1.36);
    if (x < -0.72 && x > -1.72 && y < 1.36) return { mat: dark, tone: 0.8 };
    return fract((x + 3) / 0.55) < 0.07 || y < 0.5 || Math.abs(y - 1.92) < 0.05 ? { mat: wood, tone: 0.95 + 0.1 * noise(x * 3, y * 12, 1) } : { mat: cream, tone: 0.85 };
  });
  // The curtain in the doorway: five strips that part when somebody comes through.
  const curtain = [-1, 1].map((s) => scene.part({ pivot: [-1.22 + s * 0.44, 1.38, BACK + 0.16], axis: [0, 1, 0], swing: 0.04, beats: 2, near: { reach: 0.5, at: [-1.22, 1.05, BACK + 0.2], turn: s * 0.7, stays: 1 } }));
  scene.add(capsule([-1.78, 1.4, BACK + 0.16], [-0.66, 1.4, BACK + 0.16], 0.024), wood);
  for (let i = 0; i < 4; i++) { const x = -1.6 + i * 0.253; scene.add(box(x, 1.12, BACK + 0.16, 0.115, 0.27, 0.016), (px, y) => (flat(px - x, y - 1.13) < 0.075 && flat(px - x, y - 1.13) > 0.036 ? white : { mat: blue, tone: 0.9 }), { part: curtain[i < 2 ? 0 : 1] }); }
  scene.add(box(0.86, 0.78, BACK + 0.24, 0.82, 0.024, 0.15, 0.008), { mat: wood, tone: 1.1 });

  // ── the round counter with the belt that goes round on it ──
  const [IN, OUT, TOP] = [0.78, 1.28, 0.52];
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - (IN + OUT) / 2) - (OUT - IN) / 2, y - TOP, -y), [0, TOP / 2, 0], 1.42), (x, y, z, _nx, ny) => {
    const [r, a] = [flat(x, z), Math.atan2(z, x)];
    if (ny > 0.6) return r > 1.18 || r < 0.86 ? { mat: wood, tone: 1.2 + 0.08 * Math.sin(r * 90) } : dark;
    return y > TOP - 0.06 ? gold : fract((a / 6.2832) * 44) < 0.14 ? { mat: wood, tone: 0.55 } : { mat: wood, tone: 0.95 };
  });
  const belt = scene.part({ pivot: [0, 0, 0], axis: [0, 1, 0], turns: 1 });
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - 1.02) - 0.15, Math.abs(y - TOP - 0.008) - 0.014), [0, TOP, 0], 1.2), (x, _y, z) => ({ mat: steel, tone: fract((Math.atan2(z, x) / 6.2832) * 36 + (flat(x, z) - 1.02) ** 2 * 18) < 0.16 ? 0.4 : 0.85 }), { part: belt });
  const rice = (x: number, long = 0.075): Thing => new Thing().add(melted(0.02, ellipsoid(x, 0.045, 0, 0.042, 0.036, long)), { mat: white, tone: 1.05 });
  const maki = (x: number, z: number, mid: number): Thing => new Thing().add(cylinder(x, 0.045, z, 0.052, 0.036, 0.008), (px, _y, pz, _nx, ny) => (ny < 0.6 ? seaweed : flat(px - x, pz - z) < 0.02 ? mid : flat(px - x, pz - z) < 0.042 ? white : seaweed));
  const slab = (x: number, mat: number, stripes = false): Thing => new Thing().add(melted(0.01, ellipsoid(x, 0.086, 0, 0.05, 0.022, 0.098)), (_x, _y, z) => (stripes && fract(z / 0.05) < 0.32 ? white : { mat, tone: 1.1 }));
  const dishes: Thing[] = [
    rice(-0.055).with(slab(-0.055, salmon, true)).with(rice(0.055)).with(slab(0.055, salmon, true)),
    maki(-0.06, 0.05, salmon).with(maki(0.06, 0.05, green)).with(maki(0, -0.055, red)),
    rice(-0.055).with(slab(-0.055, gold)).with(rice(0.055)).with(slab(0.055, gold)).add(box(0, 0.09, 0, 0.11, 0.024, 0.016), seaweed),
    new Thing().add(lathe([0, 0, 0], [[0.02, 0.085], [0.13, 0.06]]), (_x, y) => (y > 0.115 ? { mat: wood, tone: 0.8 } : { mat: gold, tone: 1.15 })).add(sphere(0, 0.15, 0, 0.03), red),
    rice(-0.055).with(slab(-0.055, red)).with(rice(0.055)).with(slab(0.055, red)),
    maki(-0.055, 0.0, gold).with(maki(0.055, 0.0, gold)),
    rice(-0.055).with(slab(-0.055, pink, true)).with(rice(0.055)).with(slab(0.055, pink, true)),
    new Thing().add(together(sphere(-0.05, 0.06, 0.03, 0.045), sphere(0.05, 0.06, 0.03, 0.045), sphere(0, 0.06, -0.05, 0.045)), (x) => ({ mat: x < -0.02 ? pink : x > 0.02 ? green : white, tone: 1.1 })),
    maki(-0.06, 0.05, green).with(maki(0.06, 0.05, red)).with(maki(0, -0.055, gold)),
  ];
  const rims = [red, blue, gold, green, white];
  dishes.forEach((d, i) => {
    const a = (i / dishes.length) * Math.PI * 2 + 0.2;
    scene.put(new Thing().add(cylinder(0, 0.012, 0, 0.145, 0.012, 0.006), (x, _y, z) => (flat(x, z) > 0.115 ? rims[i % 5] : white)).with(d, [0, 0.006, 0]), [Math.sin(a) * 1.02, TOP + 0.018, Math.cos(a) * 1.02], { yaw: a, size: 1.12, part: belt });
  });

  // ── the chef at a board in the middle, with a knife and a roll in the air ──
  scene.add(box(0, 0.24, 0.24, 0.4, 0.24, 0.2, 0.02), (_x, y, _z, _nx, ny) => (ny > 0.6 ? { mat: cream, tone: 1.05 } : { mat: wood, tone: y > 0.42 ? 1.1 : 0.8 }));
  const C: Vec3 = [0, 0.1, -0.2];
  const chef = scene.part({ pivot: C, axis: [1, 0, 0], move: [0, 0.008, 0], beats: 2 });
  scene.put(person(kit, { coat: "white", legs: "dark", hat: "none" }).add(together(cylinder(0, 0.425, 0, 0.06, 0.035, 0.01), sphere(0, 0.475, 0, 0.062)), (_x, y) => (y < 0.425 ? red : white)).add(box(0, 0.36, 0.055, 0.032, 0.008, 0.012), dark), C, { yaw: 0.1, size: 1.75, part: chef, looks: 0.35 });
  const N: Vec3 = [0.2, 0.56, 0.27];
  const knife = scene.part({ pivot: N, axis: [1, 0, 0] });
  scene.add(together(box(N[0], N[1] + 0.02, N[2] + 0.06, 0.012, 0.045, 0.12, 0.004), box(N[0], N[1] + 0.045, N[2] - 0.12, 0.016, 0.018, 0.06, 0.006)), (_x, _y, z) => (z < N[2] - 0.06 ? { mat: wood, tone: 0.8 } : kit.mat("blade", { surface: "snow", gain: 1.05, glow: 0.35 })), { part: knife });
  scene.add(melted(0.02, ellipsoid(0.24, 0.52, 0.3, 0.11, 0.05, 0.075)), (x) => (fract(x / 0.05) < 0.3 ? white : { mat: salmon, tone: 1.12 }));
  const roll = scene.part({ pivot: [-0.2, 0.545, 0.28], axis: [0, 0, 1], near: { reach: 0.3, move: [0, 0.1, 0], turn: 1.2 } });
  scene.add(tipped(cylinder(-0.2, 0.545, 0.28, 0.062, 0.12, 0.01), [-0.2, 0.545, 0.28], [0, 0, 1], Math.PI / 2), (x, y, z) => (Math.abs(x + 0.2) < 0.108 ? seaweed : flat(y - 0.545, z - 0.28) < 0.026 ? salmon : white), { part: roll });

  // ── the guests on their stools. One of them has just tried the wasabi ──
  const guests = ([[-1.5, 0.42, "leaf", "brass"], [-0.72, 1.46, "cloth", "none"], [1.56, 0.32, "bloom", "none"], [1.02, 1.3, "water", "wall"]] as const).map(([x, z, coat, hat], i) => {
    const part = scene.part({ pivot: [x, 0.36, z], axis: [0, 1, 0] });
    scene.add(together(cylinder(x, 0.33, z, 0.15, 0.03, 0.015), pole([x, 0, z], [x, 0.32, z], 0.032), cylinder(x, 0.016, z, 0.12, 0.016, 0.006)), (_x, y) => (y > 0.29 ? red : { mat: steel, tone: 0.9 }));
    scene.put(person(kit, { coat, legs: "dark", hat: hat === "none" ? "none" : "cap", hatMat: hat === "none" ? undefined : hat, sits: true, wave: i === 1 }).add(melted(0.02, sphere(0, 0.262, -0.02, 0.06), ellipsoid(0, 0.22, -0.045, 0.045, 0.06, 0.03)), [dark, wood, dark, gold][i]), [x, 0.33, z], { yaw: Math.atan2(-x, -z), size: 1.4, part, looks: 0.7 });
    return part;
  });

  // ── on the shelf and the counter: the cat, bottles, tea and a little lantern ──
  const L: Vec3 = [1.36, 0.8, BACK + 0.26];
  const cat = scene.part({ pivot: L });
  scene.put(
    new Thing()
      .add(melted(0.03, ellipsoid(0, 0.11, 0, 0.1, 0.12, 0.085), sphere(0, 0.27, 0.01, 0.095), cone(-0.06, 0.37, 0, 0.036, 0.006, 0.036), cone(0.06, 0.37, 0, 0.036, 0.006, 0.036)), (x, y, z) => (Math.abs(y - 0.19) < 0.022 ? red : flat(x, y - 0.17) < 0.032 && z > 0 ? gold : (y > 0.345 && Math.abs(x) > 0.035) ? red : white))
      .add(together(sphere(-0.036, 0.285, 0.095, 0.013), sphere(0.036, 0.285, 0.095, 0.013)), dark, { shadow: false })
      .add(ellipsoid(0.03, 0.1, 0.09, 0.05, 0.07, 0.02), gold),
    L,
    { size: 1.25, part: cat }
  );
  const S: Vec3 = [L[0] - 0.13, L[1] + 0.2, L[2] + 0.03];
  const paw = scene.part({ pivot: S, axis: [1, 0, 0], swing: 0.35, beats: 6 });
  scene.add(melted(0.01, capsule(S, [S[0] - 0.02, S[1] + 0.17, S[2] + 0.03], 0.032), sphere(S[0] - 0.02, S[1] + 0.2, S[2] + 0.04, 0.042)), (_x, y) => (y > S[1] + 0.19 ? pink : white), { part: paw });
  const bottles: [number, number, number][] = [[0.18, 0.3, green], [0.32, 0.24, blue], [0.46, 0.32, dark], [0.6, 0.22, white], [0.76, 0.28, red], [0.92, 0.25, gold]];
  for (const [x, h, m] of bottles) scene.add(lathe([x, 0.8, BACK + 0.26], [[0, 0.046], [h * 0.6, 0.05], [h * 0.78, 0.02], [h, 0.024]]), (_x, y) => (Math.abs(y - 0.8 - h * 0.32) < 0.035 ? cream : { mat: m, tone: 1.2 }));
  const T: Vec3 = [-0.94, TOP, 0.86];
  const pot = scene.part({ pivot: [T[0], T[1] + 0.12, T[2]], axis: [0, 0, 1], near: { reach: 0.32, turn: -0.2, move: [0, 0.05, 0] } });
  scene.put(new Thing().add(together(ellipsoid(0, 0.08, 0, 0.1, 0.075, 0.1), sphere(0, 0.16, 0, 0.026), capsule([0.08, 0.07, 0], [0.17, 0.14, 0], 0.024)), (_x, y) => (Math.abs(y - 0.085) < 0.022 ? white : { mat: blue, tone: 1.15 })).add(together(capsule([-0.07, 0.14, 0], [-0.03, 0.24, 0], 0.013), capsule([-0.03, 0.24, 0], [0.06, 0.22, 0], 0.013)), gold), [T[0] + 0.02, T[1], T[2] - 0.02], { part: pot, size: 1.15 });
  scene.add(lathe([T[0] + 0.3, T[1], T[2] + 0.14], [[0, 0.045], [0.1, 0.058]]), (_x, y) => (y > T[1] + 0.085 ? { mat: green, tone: 1.3 } : { mat: red, tone: 1.1 }));
  // A frame with paper lanterns down both sides, so the shelf and the print stay in sight.
  const [IN_FRONT, HIGH] = [0.95, H - 0.06];
  for (const side of [-1, 1]) {
    const x = side * (W - 0.05);
    scene.add(together(pole([x, 0, IN_FRONT], [x, HIGH + 0.05, IN_FRONT], 0.036), capsule([x, HIGH, BACK + 0.08], [x, HIGH, IN_FRONT + 0.06], 0.034)), { mat: wood, tone: 1.05 });
    for (const z of [-0.95, -0.1, 0.72]) scene.put(kit.paperLantern(0.14, { lit: "lit", cord: 0.08 }), [x, HIGH - 0.3, z]);
    scene.lamp([x * 0.9, HIGH - 0.45, -0.75], { reach: 1.9, power: 0.55, group: 0 });
    scene.lamp([x * 0.86, HIGH - 0.45, 0.6], { reach: 1.8, power: 0.5, group: 0 });
  }
  scene.lamp([0, 1.55, 0.35], { reach: 1.8, power: 0.55, group: 0 });

  // ── a carp streamer that swims through the room, in three pieces, one after the other ──
  const [carp, scales] = [kit.mat("carp", { surface: "cloth", gain: 1.1, glow: 0.42 }), kit.mat("carp white", { surface: "snow", gain: 0.95, glow: 0.5 })];
  const piece = (long: number, front: number, back: number): Thing => {
    const wide = (z: number) => mix(back, front, clamp(z / long + 0.5, 0, 1));
    const skin = shape((x, y, z) => Math.max(flat(x * 1.25, y) - wide(z), Math.abs(z) - long / 2) * 0.8, [0, 0, 0], flat(long / 2, front) + 0.02);
    return new Thing().add(skin, (x, y, z) => {
      const row = Math.floor((z + 9) / 0.075);
      const around = Math.atan2(y, Math.abs(x)) / 0.62 + (row & 1) * 0.5;
      const arc = fract((z + 9) / 0.075) - 0.5 + 1.6 * (fract(around) - 0.5) ** 2;
      return { mat: y < -0.45 * wide(z) || Math.abs(arc) < 0.13 ? scales : carp, tone: 1.1 };
    });
  };
  const head = new Thing()
    .add(melted(0.03, ellipsoid(0, 0, 0.02, 0.112, 0.135, 0.13)), (_x, y, z) => ({ mat: y < -0.06 || z > 0.115 ? scales : carp, tone: 1.12 }))
    .add(together(...[-1, 1].map((k) => sphere(k * 0.088, 0.035, 0.05, 0.042))), scales)
    .add(together(...[-1, 1].map((k) => sphere(k * 0.122, 0.037, 0.058, 0.021))), dark, { shadow: false })
    .add(ellipsoid(0, -0.01, 0.145, 0.05, 0.045, 0.02), dark, { shadow: false })
    .with(piece(0.2, 0.135, 0.125), [0, 0, -0.1]);
  const tail = piece(0.24, 0.1, 0.045).add(shape((x, y, z) => Math.max(Math.abs(x) - 0.026, Math.abs(y) - 0.04 - (-0.1 - z) * 0.85, z + 0.1, -0.28 - z + 0.5 * Math.max(0, 0.09 - Math.abs(y))) * 0.7, [0, 0, -0.19], 0.24), { mat: carp, tone: 1.2 });
  const SWIMS: Vec3 = [0.3, 1.72, 1.35];
  const swims = { yaw: Math.PI / 2, size: 1.15, rocks: 0.1, bobs: 0.03, beats: 8 };
  const { who: leads } = comes(scene, head, SWIMS, { ...swims, from: [-1.5, 1.0, 1.7], to: [2.0, 2.2, 1.75], speed: 1.0, strolls: 14 });
  [piece(0.24, 0.125, 0.1), tail].forEach((thing, i) => comes(scene, thing, [SWIMS[0] - 0.33 - i * 0.26, SWIMS[1], SWIMS[2]], { ...swims, after: { who: leads, gap: 0.33 + i * 0.26 } }));

  // ── who comes through the curtain with a ship full of sushi ──
  const E: Vec3 = [-1.22, 0, BACK - 0.42];
  const waiter = scene.part({ pivot: E, axis: [0, 1, 0], shown: [0, 0, 1.06], near: { reach: 0.5, at: [-1.22, 1.05, BACK + 0.2], move: [0, 0, 0.42], stays: 0.8 } });
  scene.put(person(kit, { coat: "water", legs: "dark", hat: "cap", hatMat: "white" }).with(kit.boat(0.42, { hull: "wood", stripe: "brass", oars: false }), [0, 0.24, 0.13], Math.PI / 2).with(rice(0).with(slab(0, salmon, true)), [-0.08, 0.27, 0.13], 0.5, 0.8).with(rice(0).with(slab(0, gold)), [0.07, 0.27, 0.13], -0.4, 0.8), [E[0], 0, E[2] - 0.2], { yaw: 0.3, size: 1.55, part: waiter });

  const flames = [kit.mat("flame", { surface: "light", gain: 0.72, glow: 1, soft: true }), kit.mat("flame edge", { surface: "roof", gain: 1, glow: 0.8, soft: true })];
  const G: Vec3 = [-1.5, 0.98, 0.42];
  const hot = scene.burst({ at: [G[0] + 0.12, G[1] - 0.08, G[2] - 0.04], count: 190, mat: flames, r: 0.046, speed: 2.1, gravity: -0.4, seconds: 1.15, spread: 0.2, way: [0.9, 0.42, -0.3], wide: 0.03, light: [1, 1, 0, 0] });
  const coins = scene.burst({ at: [L[0], L[1] + 0.35, L[2] + 0.12], count: 70, mat: kit.mat("coin", { surface: "light", gain: 1.05, glow: 0.5 }), r: 0.034, speed: 1.2, gravity: 2, seconds: 1.5, spread: 0.9, way: [0, 0.9, 0.5], wide: 0.08, light: [1, 1, 0, 0] });
  const slices = scene.burst({ at: [0.3, 0.58, 0.34], count: 34, mat: [salmon, white], r: 0.032, speed: 0.9, gravity: 2.2, seconds: 0.9, spread: 0.7, way: [0.4, 0.8, 0.4], light: [1, 0.8, 0.6, 0] });
  const tea = scene.burst({ at: [T[0] + 0.3, T[1] + 0.34, T[2] + 0.13], count: 90, mat: kit.mat("tea", { surface: "grass", gain: 1.25, glow: 0.35 }), r: 0.026, speed: 0.4, gravity: 1.8, seconds: 0.5, spread: 0.08, way: [0, -1, 0], wide: 0.014, light: [1, 1, 0, 0] });
  scene.spot("Speed up the belt", [0.98, TOP + 0.08, 0.3], 0.34, act.spin(belt, 4.6, 2));
  scene.spot("Slice the salmon", [0.22, 0.6, 0.28], 0.26, ...[0, 0.26, 0.52, 0.78, 1.04].map((t) => act.hop(knife, 0.24, 0.13, { turn: -0.4, after: t })), act.burst(slices, 0.14), act.burst(slices, 1.1), act.swing(chef, 1.4, { turn: 0.06 }));
  scene.spot("Throw a roll in the air", [-0.22, 0.56, 0.28], 0.24, act.spin(roll, 1.3, 3, { move: [0, 1.05, 0] }), act.bow(chef, 0.5, [0, 0.05, 0]), act.bow(chef, 0.4, [0, -0.04, 0], 1.1));
  scene.spot("Try the hot wasabi", [G[0], G[1] - 0.25, G[2]], 0.36, act.burst(hot, 0.25), act.burst(hot, 1.0), act.hop(guests[0], 0.45, 0.2, { after: 0.2 }), act.hop(guests[0], 0.45, 0.16, { after: 0.95 }), act.swing(guests[0], 1.8, { turn: 0.35, after: 0.2 }));
  scene.spot("Wave to the lucky cat", [L[0], L[1] + 0.22, L[2]], 0.34, act.swing(paw, 2.4, { turn: 1.0 }), act.burst(coins), act.hop(cat, 0.4, 0.1), act.hop(cat, 0.4, 0.08, { after: 0.45 }));
  scene.spot("Pour some tea", [T[0] + 0.05, T[1] + 0.12, T[2]], 0.28, act.go(pot, 3, { turn: -0.75, move: [0.05, 0.24, 0.14] }), act.burst(tea, 1.05), act.burst(tea, 1.4));
  scene.spot("Call the waiter", [-1.22, 1.05, BACK + 0.2], 0.4, act.go(waiter, 5.4, { move: [0, 0, 1.08] }), act.go(curtain[0], 5.0, { turn: -0.9 }), act.go(curtain[1], 5.0, { turn: 0.9 }));
  scene.spot("Switch the lanterns", [0, H - 0.3, BACK + 1.05], 0.4, act.lamps(0));
  return scene;
}

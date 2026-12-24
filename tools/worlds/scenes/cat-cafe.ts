import { catOf, mouseOf, watching, type CatOptions } from "../animals";
import { burstOf, roundTrip } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, cylinder, ellipsoid, flat, fract, melted, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

const [WIDE, DEEP, TALL] = [2.05, 1.4, 2.2];
const [BACK, RIGHT] = [-DEEP + 0.07, WIDE - 0.07];
/** Which way the guests look when nothing moves: at whoever comes in. */
const FACE = -0.46;

/** A paw of one large and four small rounds: how far a place lies outside it. */
const paw = (u: number, v: number): number => Math.min(flat(u * 0.82, v + 0.26) - 0.42, ...[[-0.62, 0.2], [-0.24, 0.58], [0.24, 0.58], [0.62, 0.2]].map(([a, b]) => flat((u - a) * 1.12, v - b) - 0.2));

export function catCafe(): Scene {
  const scene = new Scene("cat-cafe", "Cat café", { rock: "#8D8797", grass: "#7DBE84", wall: "#CDEBDD", roof: "#EE8B3F", wood: "#B87D50", water: "#6EC3E2", light: "#FFD27A", pine: "#2C7A78", cloth: "#E2525F", bloom: "#F79FBE", metal: "#8894AA", snow: "#FFFAF0" });
  scene.about = "Cats come to this café for milk and cake, and their heads follow your pointer. The barista is a dog.";
  scene.words = "cat cats kitten kitty coffee shop café paw dog corgi mouse goldfish robot vacuum wool milk cake cosy pets watching";
  scene.view = { yaw: FACE, pitch: 0.27, distance: 15.6, target: [0.02, 0.88, 0] };
  scene.light = "dusk";
  scene.key = [-0.5, 0.7, 0.62];
  scene.lampColour = "#FFE0A8";
  scene.sky = skyLike("soft-peach-mist", { stops: ["#54468C", "#8A6BB4", "#D88DB6", "#F9B7A2", "#FFE6C2"], brightness: 1 });
  const kit = new Kit(scene, 911);
  const [white, black, wood, dark, wall, teal, red, pink, steel, brass, cream] = [kit.mat("white"), kit.mat("black"), kit.mat("wood", { gain: 1.12 }), kit.mat("dark"), kit.mat("wall", { gain: 1.2 }), kit.mat("pine", { gain: 1.2 }), kit.mat("cloth"), kit.mat("bloom"), kit.mat("iron", { gain: 1.3 }), kit.mat("brass"), kit.mat("cream", { surface: "snow", gain: 0.94, grain: 0.05 })];
  const ginger = kit.mat("ginger");
  const grey = kit.mat("greyfur", { surface: "rock", gain: 1.12, grain: 0.08 });
  const smoke = kit.mat("greymarks", { surface: "rock", gain: 0.62, grain: 0.08 });
  const cocoa = kit.mat("cocoa", { surface: "wood", gain: 0.5, grain: 0.06 });
  const box1 = kit.mat("card", { surface: "wood", gain: 1.42, grain: 0.05 });
  const water = kit.mat("bowl", { surface: "water", gain: 1.05, glow: 0.3, grain: 0.03 });
  const neon = kit.mat("neonpaw", { surface: "bloom", gain: 1.2, glow: 0.8, group: 0 });
  const lit = kit.mat("lit2");
  const eyes = kit.mat("cateyes", { surface: "light", gain: 1.1, glow: 0.62, grain: 0.02 });

  // ── the room: two walls with white boards below, a round rug with a paw ──
  const planks = kit.mat("planks", { surface: "wood", gain: 1.42, grain: 0.06 });
  const RUG: [number, number] = [-0.02, 0.62];
  kit.slab({ w: WIDE, d: DEEP, deep: 0.22, paint: (x, z) => {
    const [u, v] = [(x - RUG[0]) / 1.05, (z - RUG[1]) / 0.62];
    const d = flat(u, v);
    if (d < 1) return paw(u * 1.75, -v * 1.75 - 0.05) < 0 ? { mat: red, tone: 1 } : { mat: d > 0.86 && d < 0.94 ? red : cream, tone: d > 0.94 ? 0.86 : 1 };
    const row = Math.floor((z + 9) / 0.135);
    const end = fract((x + 9) / 0.78 + shadeOf(row, 3));
    return { mat: planks, tone: fract((z + 9) / 0.135) < 0.14 || end < 0.025 ? 0.66 : 0.9 + 0.18 * shadeOf(row, Math.floor((x + 9) / 0.78 + shadeOf(row, 3))) };
  }, side: () => ({ mat: wood, tone: 0.55 }) });
  const papered = (u: number, y: number): Paint => {
    if (y < 0.62) return { mat: white, tone: y > 0.565 ? 1 : y < 0.09 ? 0.86 : fract(u / 0.15) < 0.1 ? 0.66 : 0.94 };
    return { mat: wall, tone: y > TALL - 0.06 ? 0.78 : fract(u / 0.2) < 0.5 ? 1.04 : 0.94 };
  };
  const [L, R, LOW, HIGH] = [-1.4, -0.34, 0.76, 1.72];
  const opening = box((L + R) / 2, (LOW + HIGH) / 2, BACK - 0.03, (R - L) / 2, (HIGH - LOW) / 2, 0.2);
  scene.add(without(box(0, TALL / 2, BACK - 0.03, WIDE, TALL / 2, 0.07), opening), (x, y, _z, _nx, ny, nz) => (nz < 0.5 ? { mat: white, tone: ny > 0.5 ? 1 : 0.8 } : papered(x + 9, y)));
  scene.add(box(RIGHT + 0.03, TALL / 2, -0.4, 0.07, TALL / 2, DEEP - 0.4), (_x, y, z, nx, ny) => (nx > -0.5 ? { mat: white, tone: ny > 0.5 ? 1 : 0.7 } : papered(z + 9, y)));

  // ── the window with its seat, curtains, and a robin outside ──
  scene.add(together(box((L + R) / 2, 1.24, BACK - 0.03, 0.018, 0.48, 0.02), box((L + R) / 2, 1.4, BACK - 0.03, 0.53, 0.018, 0.02), box((L + R) / 2, HIGH + 0.03, BACK + 0.05, 0.6, 0.035, 0.03), box(L - 0.03, 1.24, BACK + 0.05, 0.035, 0.52, 0.03), box(R + 0.03, 1.24, BACK + 0.05, 0.035, 0.52, 0.03)), { mat: white, tone: 1.05 });
  for (const s of [-1, 1]) {
    const at = s < 0 ? L - 0.02 : R + 0.02;
    scene.add(shape((x, y, z) => Math.max(Math.abs(x - at + s * 0.05) - 0.1 - 0.05 * Math.max(0, y - 1.2), Math.abs(y - 1.28) - 0.5, Math.abs(z - BACK - 0.12 - 0.016 * Math.sin(x * 62)) - 0.022) * 0.7, [at, 1.28, BACK + 0.12], 0.55), (_x, y) => ({ mat: pink, tone: Math.abs(y - 1.02) < 0.03 ? 0.7 : 1 }));
  }
  scene.add(pole([L - 0.2, 1.81, BACK + 0.12], [R + 0.2, 1.81, BACK + 0.12], 0.02), brass);
  scene.add(box((L + R) / 2, 0.3, BACK + 0.23, 0.66, 0.3, 0.2, 0.012), (x, y) => ({ mat: white, tone: y > 0.57 ? 1.05 : Math.abs(Math.abs(x - (L + R) / 2) - 0.32) < 0.27 && y > 0.09 && y < 0.5 ? (Math.abs(Math.abs(x - (L + R) / 2) - 0.32) > 0.245 || y < 0.115 || y > 0.475 ? 0.66 : 0.92) : 0.96 }));
  scene.add(box((L + R) / 2, 0.64, BACK + 0.23, 0.64, 0.045, 0.19, 0.035), (x) => ({ mat: teal, tone: fract((x + 9) / 0.21) < 0.08 ? 0.72 : 1 }));
  scene.add(together(box((L + R) / 2, 0.7, BACK - 0.2, 0.56, 0.055, 0.075, 0.012)), { mat: red, tone: 0.95 });
  for (let k = 0; k < 9; k++) scene.put(kit.bush(0.07, "leaf", { dots: k % 2 ? red : white, dotCount: 9 }), [L + 0.08 + k * 0.115, 0.765, BACK - 0.2]);
  const robin = scene.part({ pivot: [-0.62, 0.98, BACK - 0.2], axis: [0, 0, 1], swing: 0.06, beats: 5 });
  scene.put(kit.bird(cocoa, dark, "brass"), [-0.62, 0.86, BACK - 0.2], { yaw: 0.2, size: 1.15, part: robin });
  scene.add(ellipsoid(-0.6, 0.955, BACK - 0.12, 0.045, 0.055, 0.03), { mat: red, tone: 1.1 }, { part: robin, shadow: false });

  // ── the guests ──
  const cat = (o: Omit<CatOptions, "eyes">) => catOf(kit, { eyes, ...o });
  const heads: number[] = [];
  const sat = (o: Omit<CatOptions, "eyes">, at: Vec3, yaw: number, size = 0.7, most = 0.85) => heads.push(watching(scene, cat(o), at, { yaw: FACE + yaw, size, most, start: (heads.length * 1.7) % 6 })) - 1;
  const tabby = sat({ coat: grey, marks: smoke, pattern: "tabby", pose: "loaf" }, [-1.1, 0.685, BACK + 0.25], 0.25, 0.74);
  // The black one sits on a shelf, beside the best cup of the house.
  const SHELF: Vec3 = [RIGHT - 0.2, 1.3, 0.05];
  sat({ coat: black, marks: white, whiskers: white }, [SHELF[0] + 0.02, SHELF[1] + 0.02, SHELF[2] - 0.1], -0.45, 0.7);
  const dropper = heads[1];
  sat({ coat: cream, marks: cocoa, pattern: "points", whiskers: white, pose: "side" }, [0.34, 0.655, BACK + 0.52], 0.38, 0.74, 0.7);
  const lounger = heads[2];

  // ── a tree for cats, with a house for the smallest ──
  const T: Vec3 = [-1.74, 0, -0.93];
  scene.add(box(T[0], 0.03, T[2], 0.27, 0.03, 0.27, 0.015), { mat: teal, tone: 0.9 });
  scene.add(together(pole([T[0] + 0.12, 0.05, T[2] - 0.1], [T[0] + 0.12, 1.34, T[2] - 0.1], 0.05), pole([T[0] - 0.14, 0.05, T[2] + 0.06], [T[0] - 0.14, 0.98, T[2] + 0.06], 0.045)), (_x, y) => ({ mat: box1, tone: fract(y / 0.05) < 0.4 ? 0.7 : 1 }));
  const den = [T[0], 0.36, T[2] + 0.02] as Vec3;
  const out = [Math.sin(FACE), Math.cos(FACE)];
  scene.add(shape((x, y, z) => {
    const [dx, dy, dz] = [x - den[0], y - den[1], z - den[2]];
    const front = dx * out[0] + dz * out[1];
    const side = dx * out[1] - dz * out[0];
    return Math.max(Math.max(Math.abs(side) - 0.225, Math.abs(dy) - 0.2, Math.abs(front) - 0.2), -Math.max(flat(side, dy + 0.01) - 0.15, -front - 0.1));
  }, den, 0.45), (x, y, z) => ({ mat: flat((x - den[0]) * out[1] - (z - den[2]) * out[0], y - den[1] + 0.01) < 0.185 && (x - den[0]) * out[0] + (z - den[2]) * out[1] > 0.185 ? white : teal, tone: 1 }));
  scene.add(together(box(T[0] - 0.08, 0.98, T[2] + 0.1, 0.2, 0.025, 0.2, 0.012), box(T[0] + 0.08, 1.36, T[2] - 0.08, 0.25, 0.03, 0.22, 0.015)), { mat: teal, tone: 1.05 });
  sat({ coat: ginger, marks: white, pattern: "socks" }, [T[0] + 0.08, 1.385, T[2] - 0.06], 0.3, 0.7);
  const climber = heads[3];
  const small = catOf(kit, { eyes, coat: white, marks: ginger, pattern: "patches" });
  heads.push(watching(scene, { body: new Thing(), head: small.head, neck: [0, 0, 0] }, [den[0] + out[0] * 0.1, 0.285, den[2] + out[1] * 0.1], { yaw: FACE, size: 0.68, most: 0.5, start: 2 }));
  const hook: Vec3 = [T[0] - 0.02, 0.955, T[2] + 0.3];
  const toy = scene.part({ pivot: hook, axis: [out[0], 0, out[1]], swing: 0.16, beats: 6 });
  scene.add(pole(hook, [hook[0], hook[1] - 0.17, hook[2]], 0.009), { mat: white, tone: 1 }, { part: toy, shadow: false });
  scene.put(kit.fish(0.2, red, pink, { stripes: "white" }), [hook[0], hook[1] - 0.24, hook[2]], { yaw: FACE - Math.PI / 2, part: toy });

  // ── two tables, a guest at each ──
  const table = (x: number, z: number, cloth: number) => {
    scene.add(together(cylinder(x, 0.025, z, 0.13, 0.025, 0.01), pole([x, 0.04, z], [x, 0.4, z], 0.026)), steel);
    scene.add(cylinder(x, 0.42, z, 0.27, 0.022, 0.012), (px, py, pz, _nx, ny) => ({ mat: ny > 0.5 && flat(px - x, pz - z) < 0.245 ? cloth : white, tone: py > 0.42 ? 1.05 : 0.85 }));
  };
  const stool = (x: number, z: number) => {
    scene.add(together(cylinder(x, 0.26, z, 0.17, 0.035, 0.03)), { mat: red, tone: 1 });
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) scene.add(pole([x + a * 0.07, 0.24, z + b * 0.07], [x + a * 0.13, 0.0, z + b * 0.13], 0.02), dark);
  };
  const cup = (t: Thing | Scene, x: number, y: number, z: number, mat: number, part?: number) => {
    const o = part === undefined ? {} : { part };
    t.add(without(melted(0.02, cylinder(x, y + 0.05, z, 0.062, 0.05, 0.015)), cylinder(x, y + 0.1, z, 0.048, 0.03)), (px, py, pz) => (flat(px - x, pz - z) < 0.05 && py > y + 0.05 ? { mat: cream, tone: 1.05 } : { mat, tone: 1 }), o);
    t.add(tipped(ring(x + 0.068, y + 0.05, z, 0.03, 0.011), [x + 0.068, y + 0.05, z], [1, 0, 0], Math.PI / 2), { mat, tone: 1 }, o);
  };
  stool(-0.62, -0.28);
  table(-0.5, 0.18, cream);
  sat({ coat: white, marks: ginger, pattern: "patches" }, [-0.62, 0.29, -0.27], 0.1, 0.74);
  cup(scene, -0.62, 0.44, 0.24, pink);
  scene.add(cylinder(-0.35, 0.452, 0.2, 0.1, 0.012, 0.006), white);
  scene.add(shape((x, y, z) => Math.max(Math.abs(y - 0.5) - 0.045, flat(x + 0.42, z - 0.2) - 0.135, -(x + 0.42) * 0.5 + Math.abs(z - 0.2) * 0.87), [-0.35, 0.5, 0.2], 0.12), (_x, y) => ({ mat: y > 0.53 ? red : Math.abs(y - 0.5) < 0.012 ? pink : cream, tone: 1.05 }));
  stool(0.62, -0.12);
  table(0.72, 0.36, pink);
  sat({ coat: black, marks: white, pattern: "socks", whiskers: white }, [0.62, 0.29, -0.11], -0.05, 0.74);
  // Milk in a tall glass, with a straw.
  scene.add(cylinder(0.84, 0.53, 0.33, 0.05, 0.09, 0.008), (_x, y) => ({ mat: y > 0.585 ? water : white, tone: 1.05 }));
  scene.add(pole([0.84, 0.6, 0.33], [0.78, 0.75, 0.33], 0.013), { mat: red, tone: 1 }, { shadow: false });
  scene.add(cylinder(0.6, 0.452, 0.42, 0.11, 0.012, 0.006), white);
  for (const [x, z, y] of [[0.56, 0.4, 0.485], [0.65, 0.4, 0.485], [0.6, 0.46, 0.485], [0.605, 0.42, 0.53]]) scene.put(kit.fish(0.12, brass, "brass"), [x, y, z], { yaw: x * 9 });

  // ── the counter: a dog, a goldfish, and a machine for the coffee ──
  const C = { x: 0.84, z: BACK + 0.5 };
  scene.add(box(C.x, 0.3, C.z, 0.86, 0.3, 0.16, 0.01), (x, y, _z, _nx, _ny, nz) => ({ mat: teal, tone: nz < 0.5 ? 0.85 : y < 0.07 ? 0.6 : Math.min(fract((x + 9) / 0.39), 1 - fract((x + 9) / 0.39)) < 0.07 || y > 0.52 || y < 0.12 ? 0.78 : 1.02 }));
  scene.add(box(C.x, 0.625, C.z + 0.02, 0.91, 0.03, 0.21, 0.012), { mat: wood, tone: 1.08 });
  const dog = new Thing();
  dog
    .add(melted(0.06, ellipsoid(0, 0.62, 0, 0.17, 0.27, 0.13), ellipsoid(0, 0.82, 0.02, 0.13, 0.13, 0.11)), (x, y, z) => (z > 0.06 && Math.abs(x) < 0.12 ? (y < 0.77 ? { mat: red, tone: 1 } : { mat: white, tone: 1 }) : { mat: ginger, tone: 1 }))
    .add(melted(0.03, ellipsoid(0, 1.06, 0.02, 0.17, 0.145, 0.14), ellipsoid(0, 1.0, 0.13, 0.085, 0.07, 0.1)), (x, y, z) => ({ mat: Math.abs(x) < 0.035 + 0.05 * Math.max(0, 1.05 - y) * 9 && z > 0.04 ? white : ginger, tone: 1.05 }))
    .add(ellipsoid(0, 1.035, 0.225, 0.034, 0.026, 0.024), black)
    .add(ellipsoid(0.012, 0.935, 0.18, 0.028, 0.034, 0.016), { mat: pink, tone: 1.05 })
    .add(pole([0.15, 0.78, 0.06], [0.2, 0.69, 0.24], 0.05, 0.045), (_x, _y, z) => ({ mat: z > 0.19 ? white : ginger, tone: 1 }));
  for (const s of [-1, 1]) {
    dog.add(tipped(shape((x, y, z) => Math.max(Math.abs(x - s * 0.12) + (y - 1.16) * 0.42 - 0.075, 1.12 - y, Math.abs(z) - 0.034) * 0.85, [s * 0.12, 1.24, 0], 0.16), [s * 0.12, 1.14, 0], [0, 0, 1], -s * 0.24), (x, _y, z) => (z > 0.02 && Math.abs(Math.abs(x) - 0.145) < 0.032 ? { mat: pink, tone: 1 } : { mat: ginger, tone: 1.05 }));
    for (const dy of [0, 0.018]) dog.disc({ at: [s * 0.078, 1.08 + dy, 0.158], faces: [s * 0.2, 0.05, 1], r: 0.019, mat: black, light: [1, 1, 0, 0] });
    dog.disc({ at: [s * 0.078 + 0.008, 1.1, 0.166], faces: [0, 0, 1], r: 0.009, mat: white, light: [1, 1, 0, 0] });
  }
  // The cap of a barista, between the ears.
  dog.add(melted(0.01, ellipsoid(0, 1.2, 0.0, 0.082, 0.06, 0.08), cylinder(0, 1.175, 0.03, 0.09, 0.014, 0.008)), { mat: teal, tone: 1.1 });
  const D: Vec3 = [1.08, 0, BACK + 0.17];
  scene.put(dog, D, { yaw: FACE * 0.6 });
  const treats = scene.part({ pivot: [D[0] - 0.14, 0.8, D[2] + 0.02], axis: [0.35, 0, 1] });
  scene.add(pole([D[0] - 0.12, 0.8, D[2] + 0.04], [D[0] - 0.29, 1.0, D[2] + 0.13], 0.052, 0.046), (x) => ({ mat: x < D[0] - 0.25 ? white : ginger, tone: 1 }), { part: treats });
  const PACK: Vec3 = [D[0] - 0.33, 1.15, D[2] + 0.14];
  scene.add(tipped(box(PACK[0], PACK[1], PACK[2], 0.095, 0.13, 0.05, 0.008), PACK, [0, 0, 1], 0.2), (_x, y) => ({ mat: y > PACK[1] + 0.08 ? red : water, tone: 1.05 }), { part: treats });
  scene.put(kit.fish(0.12, white, white), [PACK[0], PACK[1] - 0.01, PACK[2] + 0.052], { yaw: -Math.PI / 2, part: treats });
  // The machine.
  const M: Vec3 = [1.55, 0.655, C.z - 0.02];
  scene.add(together(box(M[0], M[1] + 0.03, M[2], 0.17, 0.03, 0.14, 0.012), box(M[0], M[1] + 0.2, M[2] - 0.07, 0.16, 0.18, 0.06, 0.012), box(M[0], M[1] + 0.33, M[2], 0.18, 0.075, 0.13, 0.02)), (_x, y) => ({ mat: y > M[1] + 0.27 ? red : steel, tone: 1.1 }));
  scene.add(together(cylinder(M[0] - 0.07, M[1] + 0.235, M[2] + 0.06, 0.036, 0.025, 0.006), cylinder(M[0] + 0.07, M[1] + 0.235, M[2] + 0.06, 0.036, 0.025, 0.006), pole([M[0] - 0.07, M[1] + 0.23, M[2] + 0.07], [M[0] - 0.09, M[1] + 0.22, M[2] + 0.19], 0.017), pole([M[0] + 0.07, M[1] + 0.23, M[2] + 0.07], [M[0] + 0.09, M[1] + 0.22, M[2] + 0.19], 0.017)), dark);
  for (const [dx, m] of [[-0.12, pink], [-0.02, white], [0.09, teal]]) cup(scene, M[0] + dx, M[1] + 0.405, M[2], m);
  cup(scene, M[0] - 0.07, M[1] + 0.06, M[2] + 0.07, white);
  for (const k of [0, 1, 2]) scene.disc({ at: [M[0] - 0.05 + k * 0.05, M[1] + 0.34, M[2] + 0.136], faces: [0, 0, 1], r: 0.015, mat: k ? white : lit, light: [1, 0.5, 0, 0] });
  // The goldfish. Its bowl is open towards the room, so everyone can see in.
  const B: Vec3 = [0.8, 0.8, C.z + 0.09];
  scene.add(shape((x, y, z) => {
    const [dx, dy, dz] = [x - B[0], y - B[1], z - B[2]];
    const d = Math.hypot(dx, dy, dz);
    return Math.max(d - 0.15, 0.128 - d, dy - 0.1, dx * out[0] + dz * out[1] - 0.045, -dy - 0.14);
  }, B, 0.16), (_x, y) => ({ mat: y < B[1] - 0.09 ? brass : y > B[1] + 0.065 ? white : water, tone: 1.05 }));
  const gold = scene.part({ pivot: [B[0], B[1] - 0.01, B[2]], axis: [0, 1, 0], swing: 0.5, beats: 3 });
  scene.put(kit.fish(0.135, ginger, red), [B[0] + out[0] * 0.03, B[1] - 0.012, B[2] + out[1] * 0.03], { yaw: FACE + Math.PI / 2 + 0.2, part: gold });
  // Cups on a board over the counter, and what there is today.
  scene.add(box(1.08, 1.5, BACK + 0.14, 0.52, 0.02, 0.1, 0.008), { mat: wood, tone: 1.05 });
  for (let k = 0; k < 6; k++) cup(scene, 0.66 + k * 0.17, 1.52, BACK + 0.14, [red, white, teal, pink, brass, white][k]);
  scene.add(box(1.08, 1.83, BACK + 0.06, 0.46, 0.19, 0.025, 0.008), (x, y, z, _nx, _ny, nz) => ({ mat: nz > 0.5 && Math.abs(x - 1.08) < 0.43 && Math.abs(y - 1.83) < 0.16 && z > BACK ? black : wood, tone: 1.05 }));
  const chalk = (rows: string[], x: number, y: number, mat: number) => rows.forEach((row, j) => [...row].forEach((c, i) => c === "#" && scene.disc({ at: [x + (i - row.length / 2) * 0.02, y + (rows.length / 2 - j) * 0.02, BACK + 0.092], faces: [0, 0, 1], r: 0.0145, mat, light: [1, 0.6, 0, 0] })));
  chalk(["  #  #  ", " #  #   ", "  #  #  ", "        ", "####### ", "#     ##", "#     ##", "#     # ", " #####  "], 0.8, 1.83, white);
  chalk(["   ####   #", " ##    # ##", "# #     ###", "#       ###", " ##    # ##", "   ####   #"], 1.09, 1.83, brass);
  chalk(["  ##  ", "  ##  ", " #### ", "#    #", "#    #", "######", "######", "######", "######"], 1.36, 1.83, white);

  // ── the shelves on the right, a mouse below them, a paw of neon ──
  const board = (z: number, y: number, half: number) => scene.add(together(box(RIGHT - 0.2, y, z, 0.2, 0.022, half, 0.01), pole([RIGHT - 0.02, y - 0.16, z - half * 0.6], [RIGHT - 0.28, y - 0.02, z - half * 0.6], 0.017), pole([RIGHT - 0.02, y - 0.16, z + half * 0.6], [RIGHT - 0.28, y - 0.02, z + half * 0.6], 0.017)), { mat: wood, tone: 1.08 });
  board(SHELF[2] + 0.02, SHELF[1], 0.36);
  board(0.62, 0.86, 0.2);
  board(-0.72, 0.98, 0.2);
  for (let k = 0; k < 6; k++) scene.add(box(RIGHT - 0.17, 0.985 + 0.02 * (k % 3), 0.48 + k * 0.05, 0.1, 0.105 + 0.02 * (k % 3), 0.021, 0.005), { mat: [red, teal, brass, pink, white, teal][k], tone: 1 });
  scene.add(sphere(RIGHT - 0.18, 1.08, -0.72, 0.085), { mat: red, tone: 1 });
  scene.put(kit.weed(0.34, { mat: "leaf", blades: 11, wide: 0.05 }), [RIGHT - 0.18, 1.12, -0.72]);
  const mug = scene.part({ pivot: [SHELF[0] - 0.05, SHELF[1] + 0.08, SHELF[2] + 0.27], axis: [out[1], 0, -out[0]] });
  cup(scene, SHELF[0] - 0.05, SHELF[1] + 0.022, SHELF[2] + 0.27, red, mug);
  const PAW: Vec3 = [0.18, 1.62, BACK + 0.06];
  for (let i = -26; i <= 26; i++) for (let j = -26; j <= 26; j++) {
    const [u, v] = [i / 20, j / 20];
    if (Math.abs(paw(u, v)) < 0.056) scene.disc({ at: [PAW[0] + u * 0.235, PAW[1] + v * 0.235, PAW[2]], faces: [0, 0, 1], r: 0.0125, mat: neon, light: [1, 0.4, 0, 0] });
  }
  scene.lamp([PAW[0], PAW[1], PAW[2] + 0.16], { reach: 0.75, power: 0.6, group: 0, halo: 0 });
  const HOLE: Vec3 = [-0.92, 0, BACK + 0.43];
  scene.add(shape((x, y, z) => Math.max(Math.abs(z - HOLE[2]) - 0.014, flat(x - HOLE[0], Math.max(0, y - 0.09)) - 0.1, -y), [HOLE[0], 0.09, HOLE[2]], 0.15), { mat: black, tone: 0.6 }, { shadow: false });
  const mouse = scene.part({ pivot: [HOLE[0], 0.05, HOLE[2] - 0.1], axis: [0, 1, 0], away: true });
  scene.put(mouseOf({ white, pink, black }, smoke), [HOLE[0], 0.005, HOLE[2] - 0.1], { yaw: -0.2, size: 0.66, part: mouse });
  const CHEESE: Vec3 = [-1.22, 0, -0.2];
  scene.add(shape((x, y, z) => {
    const [dx, dz] = [x - CHEESE[0], z - CHEESE[2]];
    return Math.max(Math.abs(y - 0.05) - 0.05, flat(dx + 0.09, dz) - 0.2, -(dx + 0.09) * 0.5 + Math.abs(dz) * 0.87, -Math.min(Math.hypot(dx - 0.01, y - 0.07, dz - 0.06) - 0.03, Math.hypot(dx - 0.07, y - 0.03, dz - 0.05) - 0.022));
  }, [CHEESE[0], 0.05, CHEESE[2]], 0.16), { mat: brass, tone: 1.15 });

  // ── on the floor: a box, a ball of wool, and a machine that cleans ──
  const X: Vec3 = [1.44, 0, 0.9];
  scene.put(new Thing().add(without(box(0, 0.17, 0, 0.27, 0.17, 0.22, 0.008), box(0, 0.24, 0, 0.245, 0.2, 0.195)), (x, y, z, _nx, _ny, nz) => (nz > 0.5 && y > 0.05 && paw(x / 0.17, (y - 0.16) / 0.17) < 0 ? { mat: cocoa, tone: 1 } : { mat: box1, tone: y > 0.325 ? 1.15 : z > 0.15 ? 1 : 0.8 }))
    .add(tipped(box(-0.36, 0.34, 0, 0.09, 0.009, 0.21, 0.004), [-0.27, 0.34, 0], [0, 0, 1], 0.5), { mat: box1, tone: 1.1 })
    .add(tipped(box(0.36, 0.34, 0, 0.09, 0.009, 0.21, 0.004), [0.27, 0.34, 0], [0, 0, 1], -0.6), { mat: box1, tone: 0.95 }), X, { yaw: FACE });
  sat({ coat: ginger, marks: cream, pattern: "tabby" }, [X[0], 0.035, X[2] - 0.02], 0, 0.76);
  const hidden = heads[7];
  const WOOL: Vec3 = [0.2, 0.12, 0.66];
  const wool = scene.part({ pivot: WOOL, axis: [0, 0, 1] });
  scene.add(sphere(WOOL[0], WOOL[1], WOOL[2], 0.115), (x, y, z) => ({ mat: red, tone: fract((x - WOOL[0]) * 9 + (y - WOOL[1]) * (z > WOOL[2] ? 16 : -14) + (z - WOOL[2]) * 7) < 0.36 ? 0.62 : 1.05 }), { part: wool });
  for (let k = 0; k < 64; k++) scene.disc({ at: [WOOL[0] + 0.08 + k * 0.009, 0.014, WOOL[2] + 0.05 + 0.06 * Math.sin(k * 0.16)], faces: [0, 1, 0.3], r: 0.0115, mat: red, light: [0.8, 0.8, 0, 0] });
  const V: Vec3 = [-0.6, 0, 1.1];
  const robot = scene.part({ pivot: V, axis: [0, 1, 0] });
  const kitten = catOf(kit, { eyes, coat: smoke, marks: white, pattern: "socks", pose: "loaf" });
  scene.put(new Thing()
    .add(cylinder(0, 0.06, 0, 0.24, 0.05, 0.02), (_x, y, z) => ({ mat: y < 0.045 ? dark : z > 0.17 && y < 0.09 ? teal : white, tone: y > 0.09 ? 1.02 : 0.9 }))
    .add(cylinder(0, 0.115, 0, 0.17, 0.008, 0.004), steel)
    .with(kitten.body, [0, 0.12, -0.02], 0, 0.56)
    .with(kitten.head, [0, 0.12 + kitten.neck[1] * 0.56, -0.02 + kitten.neck[2] * 0.56], 0.85, 0.62), V, { yaw: -Math.PI / 2, part: robot });

  // ── a string of bulbs, and a cat that sleeps through all of it ──
  scene.put(kit.string([-1.98, 2.17, BACK + 0.12], [-0.1, 2.18, BACK + 0.14], 8, { sag: 0.1, lights: "lit2" }), [0, 0, 0]);
  scene.put(kit.string([-0.1, 2.18, BACK + 0.14], [RIGHT - 0.05, 2.18, 0.7], 10, { sag: 0.1, lights: "lit2" }), [0, 0, 0]);
  scene.lamp([-0.5, 1.7, 0.35], { reach: 1.9, power: 1.15, group: 1, halo: 0 });
  scene.lamp([0.75, 1.6, 0.6], { reach: 1.7, power: 1.05, group: 1, halo: 0 });
  const BED: Vec3 = [0.72, 0, 1.1];
  scene.add(without(melted(0.02, cylinder(BED[0], 0.08, BED[2], 0.27, 0.08, 0.04)), ellipsoid(BED[0], 0.17, BED[2], 0.215, 0.1, 0.215)), (x, y, z) => (flat(x - BED[0], z - BED[2]) < 0.215 && y > 0.05 ? { mat: pink, tone: 1 } : { mat: box1, tone: fract(y / 0.05) < 0.3 ? 0.66 : fract(Math.atan2(z - BED[2], x - BED[0]) * 5) < 0.2 ? 0.8 : 1 }));
  const sleeper = catOf(kit, { eyes, coat: cream, marks: ginger, pattern: "tabby", pose: "loaf", asleep: true });
  scene.put(new Thing().with(sleeper.body, [0, 0, 0]).with(sleeper.head, [sleeper.neck[0], sleeper.neck[1] - 0.05, sleeper.neck[2] + 0.03], 0.3), [BED[0], 0.075, BED[2]], { yaw: FACE + 0.5, size: 0.66 });
  scene.lamp([1.05, 1.4, C.z + 0.25], { reach: 1.2, power: 0.9, group: 1, halo: 0 });

  // ── what there is to touch ──
  const heart = (at: Vec3, s = 0.026) => ["## ## ", "######", "######", " #### ", "  ##  "].flatMap((row, j) => [...row].flatMap((c, i) => (c === "#" ? [{ at: [at[0] + (i - 2.5) * s * out[1], at[1] + (2.5 - j) * s, at[2] - (i - 2.5) * s * out[0]] as Vec3, faces: [0, 1, 0.2] as Vec3, r: 0.02, mat: red, start: 0, light: [1, 0.7, 0, 0] as [number, number, number, number] }] : [])));
  const loves = burstOf(scene, { speed: 0.5, gravity: 0.12, seconds: 2 }, [...heart([0.0, 1.0, BACK + 0.62]), ...heart([0.22, 1.1, BACK + 0.62]).map((d) => ({ ...d, start: 1 }))]);
  const crumbs = scene.burst({ at: [PACK[0], PACK[1] + 0.16, PACK[2]], count: 60, mat: brass, r: 0.022, speed: 1.4, gravity: 3.4, seconds: 1.5, spread: 0.7, way: [0.1, 1, 0.5] });
  const smash = scene.burst({ at: [SHELF[0] - 0.48, 0.06, SHELF[2] - 0.15], count: 70, mat: cream, r: 0.022, speed: 1.3, gravity: 4, seconds: 1.2, spread: 0.9, way: [0, 1, 0] });
  const splash = scene.burst({ at: [B[0], B[1] + 0.12, B[2]], count: 46, mat: water, r: 0.018, speed: 1.1, gravity: 4, seconds: 1, spread: 0.6, way: [0, 1, 0] });
  const steam = scene.burst({ at: [M[0] - 0.05, M[1] + 0.2, M[2] + 0.13], count: 90, mat: white, r: 0.04, speed: 0.6, gravity: -0.5, seconds: 2.4, spread: 0.5, way: [-0.2, 1, 0.3] });

  scene.spot("Make the goldfish jump", B, 0.17, act.hop(gold, 0.9, 0.36, { turn: Math.PI * 2 }), act.burst(splash), act.burst(splash, 1.02), act.swing(lounger, 0.9, { turn: 0.3, after: 0.1 }));
  scene.spot("Stroke the cat on the counter", [0.14, 0.86, BACK + 0.55], 0.25, act.swing(lounger, 1.6, { turn: 0.3 }), act.burst(loves));
  scene.spot("Steam the milk for a latte", [M[0], M[1] + 0.2, M[2] + 0.05], 0.24, act.burst(steam));
  scene.spot("Shake the box of treats", [D[0] - 0.12, 1.08, D[2] + 0.1], 0.32, act.swing(treats, 1.5, { turn: 0.5 }), act.burst(crumbs, 0.25), ...heads.map((h, k) => act.hop(h, 0.42, 0.07, { after: 0.45 + 0.06 * k })), ...heads.map((h, k) => act.hop(h, 0.42, 0.05, { after: 0.95 + 0.06 * k })));
  scene.spot("Let the cat drop a cup", [SHELF[0], SHELF[1] + 0.24, SHELF[2] + 0.02], 0.34, act.bow(dropper, 0.7, [-0.03, -0.02, 0.06]), act.go(mug, 2.6, { move: [-0.43, -1.28, -0.42], turn: 4.4, after: 0.3 }), act.burst(smash, 1.2));
  scene.spot("Call the mouse from its hole", [HOLE[0], 0.1, HOLE[2] + 0.02], 0.22, act.go(mouse, 3.4, { move: [-0.1, 0, 0.76] }), act.spin(mouse, 0.5, 1, { after: 1.45 }), ...heads.slice(3).map((h, k) => act.hop(h, 0.4, 0.05, { after: 0.5 + 0.07 * k })));
  scene.spot("Knock on the cardboard box", [X[0], 0.28, X[2]], 0.36, act.hop(hidden, 1.1, 0.2), act.swing(hidden, 1.4, { turn: 0.35 }));
  scene.spot("Roll the ball of wool", WOOL, 0.17, act.go(wool, 3.6, { move: [-0.95, 0, 0.05], turn: 8.3 }));
  scene.spot("Send the kitten for a ride", [V[0], 0.22, V[2]], 0.32, ...roundTrip(robot, 5.5, [-1.1, 0, -0.2]));
  scene.spot("Swing the toy fish", [hook[0], hook[1] - 0.2, hook[2]], 0.18, act.swing(toy, 2.4, { turn: 0.9 }), act.bow(climber, 0.7, [0, -0.03, 0.05]));
  scene.spot("Whistle for the robin", [-0.62, 1.05, BACK - 0.1], 0.22, act.go(robin, 3.4, { move: [-0.35, 0.45, -0.35] }), act.swing(robin, 3, { turn: 0.3 }), act.swing(heads[tabby], 1.4, { turn: 0.3, after: 0.2 }));
  scene.spot("Switch the lamps", [[-1.7, 2.1, BACK + 0.12], [1.7, 2.08, 0.4]], 0.17, act.lamps(1));
  return scene;
}

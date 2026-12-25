import { burstOf, gear, leaning, person, route } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, without, type Shape, type Vec3 } from "../shapes";
import { birdOf, flies } from "../wings";

const TAU = Math.PI * 2;
const [WIDE, DEEP, TALL] = [2.0, 1.42, 2.36];
const [BACK, RIGHT] = [-DEEP + 0.07, WIDE - 0.07];

/** A round thing that hangs on the back wall, its face towards +z. */
const disk = (x: number, y: number, z: number, r: number, half: number): Shape => tipped(cylinder(x, y, z, r, half, Math.min(0.012, half)), [x, y, z], [1, 0, 0], Math.PI / 2);
/** Whether a place on a dial is a mark of the hours. */
const mark = (u: number, v: number, r: number) => {
  const [d, n] = [flat(u, v), Math.atan2(u, v) / (TAU / 12)];
  return d > r * 0.72 && d < r * 0.92 && Math.abs(n - Math.round(n)) * (TAU / 12) * d < (Math.round(n) % 3 === 0 ? 0.021 : 0.011);
};
/** Whether a place on a dial lies under a hand that points at `turn`, 0 to 1 round the dial. */
const under = (u: number, v: number, turn: number, long: number, thick: number) => {
  const [a, b] = [Math.sin(turn * TAU), Math.cos(turn * TAU)];
  const along = clamp(u * a + v * b, 0, long);
  return flat(u - a * along, v - b * along) < thick;
};

export function clockShop(): Scene {
  const scene = new Scene("clock-shop", "Clockmaker's shop", { rock: "#8C8F9E", grass: "#7CC07A", wall: "#FFD6AC", roof: "#F08A4B", wood: "#A5673F", water: "#5AA6DE", light: "#FFE28E", pine: "#2F8C86", cloth: "#DB4A5C", bloom: "#B78CF0", metal: "#A3AEC4", snow: "#FFFFFF" });
  scene.about = "The big dial tells your own time. Everything else that ticks in this shop is waiting to be mended.";
  scene.words = "clock clocks watch time cuckoo pendulum owl cat mouse hourglass gears alarm repair workshop dinosaur steampunk antique";
  scene.view = { yaw: -0.5, pitch: 0.25, distance: 17.5, target: [0, 0.94, 0] };
  scene.light = "dusk";
  scene.key = [-0.45, 0.7, 0.6];
  scene.lampColour = "#FFE3B0";
  scene.sky = skyLike("pattern-copper-tiles", { stops: ["#7C4227", "#AC6538", "#D98F55", "#F6C88A", "#FFF0D2"] });
  const kit = new Kit(scene, 1200);
  const [white, black, wood, gold, red, green, paper, lilac, steel, blue, orange, skin] = [kit.mat("white", { glow: 0.42 }), kit.mat("black"), kit.mat("wood", { gain: 1.15, glow: 0.22 }), kit.mat("brass", { glow: 0.42 }), kit.mat("cloth", { glow: 0.3 }), kit.mat("green", { surface: "grass", gain: 1, glow: 0.35 }), kit.mat("paper", { surface: "pine", gain: 1, glow: 0.42 }), kit.mat("bloom", { glow: 0.45 }), kit.mat("metal", { glow: 0.3 }), kit.mat("blue", { surface: "water", gain: 1, glow: 0.35 }), kit.mat("roof", { glow: 0.35 }), kit.mat("skin", { surface: "wall", gain: 0.93, glow: 0.5 })];
  const swirl = kit.mat("swirl", { surface: "water", gain: 1.25, glow: 1, soft: true });

  // ── the room: two walls, and a rug like a dial ──
  const RUG: [number, number] = [0.16, 0.42];
  kit.slab({ w: WIDE, d: DEEP, deep: 0.24, paint: (x, z) => {
    const [u, v] = [(x - RUG[0]) / 1.12, (z - RUG[1]) / 0.72];
    const d = flat(u, v);
    if (d < 1) return d > 0.93 ? { mat: gold, tone: 0.95 } : { mat: d > 0.86 || mark(u * 1.1, v * 1.1, 1.04) ? gold : red, tone: d > 0.86 ? 0.8 : mark(u * 1.1, v * 1.1, 1.04) ? 1.05 : 0.82 };
    const [i, j] = [Math.floor((x + 9) / 0.34), Math.floor((z + 9) / 0.34)];
    return { mat: wood, tone: fract(((i + j) % 2 ? x : z) / 0.17 + 9) < 0.09 ? 0.46 : (i + j) % 2 ? 0.86 : 0.7 };
  }, side: () => ({ mat: wood, tone: 0.55 }) });
  const papered = (u: number, y: number): Paint => {
    if (y < 0.6) return { mat: wood, tone: y > 0.55 ? 0.66 : Math.min(fract(u / 0.42), 1 - fract(u / 0.42)) * 0.42 < 0.035 || y < 0.09 ? 0.66 : 0.98 };
    return { mat: paper, tone: y > TALL - 0.07 ? 0.6 : fract(u / 0.24) < 0.5 ? 1.02 : 0.88 };
  };
  scene.add(box(0, TALL / 2, BACK - 0.03, WIDE, TALL / 2, 0.07), (x, y, _z, _nx, ny, nz) => (nz < 0.5 ? { mat: wood, tone: ny > 0.5 ? 0.95 : 0.6 } : papered(x + 9, y)));
  scene.add(box(RIGHT + 0.03, TALL / 2, -0.56, 0.07, TALL / 2, DEEP - 0.56), (_x, y, z, nx, ny) => (nx > -0.5 ? { mat: wood, tone: ny > 0.5 ? 0.95 : 0.6 } : papered(z + 9, y)));

  // ── the large clock, which is right ──
  const [C, CR]: [Vec3, number] = [[-0.36, 1.6, BACK + 0.09], 0.5];
  scene.add(without(disk(C[0], C[1], C[2], CR + 0.07, 0.055), disk(C[0], C[1], C[2] + 0.05, CR, 0.035)), (x, y, z, _nx, _ny, nz) => {
    const [u, v] = [x - C[0], y - C[1]];
    if (nz < 0.5 || flat(u, v) > CR - 0.01) return { mat: flat(u, v) > CR + 0.03 ? wood : gold, tone: z > C[2] ? 1.1 : 0.75 };
    return { mat: mark(u, v, CR) ? black : white, tone: 1.08 };
  });
  const hands = [scene.part({ pivot: C, axis: [0, 0, 1], hand: "hour" }), scene.part({ pivot: C, axis: [0, 0, 1], hand: "minute" })];
  scene.add(pole([C[0], C[1] - 0.07, C[2] + 0.055], [C[0], C[1] + 0.26, C[2] + 0.055], 0.034, 0.024), { mat: black, tone: 1.1 }, { part: hands[0], shadow: false });
  scene.add(together(pole([C[0], C[1] - 0.09, C[2] + 0.085], [C[0], C[1] + 0.4, C[2] + 0.085], 0.024, 0.014)), { mat: red, tone: 1 }, { part: hands[1], shadow: false });
  scene.add(sphere(C[0], C[1], C[2] + 0.09, 0.042), gold, { shadow: false });

  // ── a grandfather clock with a mouse ──
  const G: Vec3 = [-1.56, 0, BACK + 0.24];
  const pane = box(G[0], 0.72, G[2] + 0.13, 0.1, 0.36, 0.13);
  scene.add(without(together(box(G[0], 0.12, G[2], 0.24, 0.13, 0.17, 0.015), box(G[0], 0.72, G[2], 0.175, 0.5, 0.13, 0.01), box(G[0], 1.42, G[2], 0.235, 0.23, 0.16, 0.015), tipped(cylinder(G[0], 1.63, G[2], 0.2, 0.15, 0.01), [G[0], 1.63, G[2]], [1, 0, 0], Math.PI / 2)), pane), (x, y, z, _nx, _ny, nz) => {
    if (pane.dist(x, y, z) < 0.02) return { mat: wood, tone: 0.42 };
    const [u, v] = [x - G[0], y - 1.47];
    if (nz > 0.6 && flat(u, v) < 0.185) return mark(u, v, 0.18) || under(u, v, 0.86, 0.09, 0.016) || under(u, v, 0.4, 0.14, 0.011) ? black : { mat: flat(u, v) > 0.165 ? gold : white, tone: 1.05 };
    return { mat: wood, tone: Math.abs(y - 0.25) < 0.02 || Math.abs(y - 1.2) < 0.02 ? 0.6 : 0.92 + 0.06 * Math.sin(y * 30) };
  });
  scene.add(together(sphere(G[0], 1.88, G[2], 0.045), sphere(G[0] - 0.2, 1.72, G[2], 0.034), sphere(G[0] + 0.2, 1.72, G[2], 0.034)), gold);
  const pendulum = scene.part({ pivot: [G[0], 1.1, G[2] + 0.06], axis: [0, 0, 1], swing: 0.13, beats: 10 });
  scene.add(together(pole([G[0], 1.08, G[2] + 0.06], [G[0], 0.56, G[2] + 0.06], 0.012), disk(G[0], 0.54, G[2] + 0.07, 0.066, 0.016)), { mat: gold, tone: 1.25 }, { part: pendulum, shadow: false });
  const M: Vec3 = [G[0] + 0.27, 0, G[2] + 0.29];
  const mouse = scene.part({ pivot: M, near: { reach: 0.24, at: [M[0], 0.14, M[2]], move: [0, 0.05, 0], turn: 0.7 } });
  scene.put(new Thing()
    .add(melted(0.015, ellipsoid(0, 0.065, 0, 0.055, 0.065, 0.05), sphere(0, 0.148, 0.01, 0.048), cone(0, 0.138, 0.06, 0.012, 0.012, 0.012)), { mat: steel, tone: 1.12 })
    .add(together(sphere(-0.048, 0.2, 0, 0.034), sphere(0.048, 0.2, 0, 0.034), sphere(0, 0.14, 0.075, 0.014), capsule([0, 0.02, -0.04], [0.09, 0.02, -0.11], 0.012)), { mat: skin, tone: 1 })
    .add(together(sphere(-0.02, 0.16, 0.052, 0.011), sphere(0.02, 0.16, 0.052, 0.011)), black), M, { yaw: -0.6, size: 1.2, part: mouse });
  const ONE = ["010", "110", "010", "010", "111"];
  const struck = burstOf(scene, { speed: 0.02, gravity: -0.16, seconds: 2.4 }, ONE.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [0, 1, 2, 3].map((k) => ({ at: [G[0] - 0.085 + i * 0.07 + (k % 2) * 0.035, 2.3 - j * 0.07 - Math.floor(k / 2) * 0.035, G[2] + 0.1] as Vec3, faces: [-0.4, 0.1, 1] as Vec3, r: 0.028, mat: gold })) : []))));

  // ── a cuckoo clock, and an owl whose eyes never rest ──
  const K: Vec3 = [0.55, 1.68, BACK + 0.13];
  const eaves = (x: number, y: number) => Math.abs(x - K[0]) * 0.72 + (y - K[1] - 0.29) * 0.7;
  scene.add(without(shape((x, y, z) => Math.max(Math.abs(x - K[0]) - 0.17, K[1] - 0.2 - y, eaves(x, y), Math.abs(z - K[2]) - 0.09) * 0.8, [K[0], K[1], K[2]], 0.36), box(K[0], K[1] + 0.13, K[2] + 0.08, 0.055, 0.06, 0.09)), (x, y, z, _nx, _ny, nz) => {
    const [u, v] = [x - K[0], y - K[1] + 0.06];
    if (Math.abs(u) < 0.06 && Math.abs(y - K[1] - 0.13) < 0.07 && z < K[2] + 0.07) return { mat: wood, tone: 0.4 };
    if (nz > 0.6 && flat(u, v) < 0.1) return under(u, v, 0.1, 0.05, 0.012) || under(u, v, 0.62, 0.075, 0.009) ? black : { mat: white, tone: 1.05 };
    return { mat: wood, tone: 1.12 + 0.1 * noise(x * 20, y * 20, z * 5) };
  });
  scene.add(shape((x, y, z) => Math.max(Math.abs(eaves(x, y) - 0.02) - 0.022, Math.abs(x - K[0]) - 0.27, Math.abs(z - K[2]) - 0.14) * 0.8, [K[0], K[1] + 0.2, K[2]], 0.36), (x, y, z) => ({ mat: red, tone: fract(z / 0.07 + 0.3 * noise(x * 9, y * 9, 0)) < 0.2 ? 0.7 : 1 }));
  scene.add(together(...[-0.1, 0, 0.1].map((x) => ellipsoid(K[0] + x, K[1] - 0.245 + Math.abs(x) * 0.3, K[2] + 0.07, 0.045, 0.028, 0.03))), green);
  for (const [x, y] of [[-0.07, 0.62], [0.08, 0.5]]) scene.add(together(pole([K[0] + x, K[1] - 0.2, K[2]], [K[0] + x, K[1] - y, K[2]], 0.009), ellipsoid(K[0] + x, K[1] - y - 0.06, K[2], 0.03, 0.065, 0.03)), (_x, yy) => ({ mat: yy > K[1] - y ? gold : wood, tone: fract(yy / 0.03) < 0.4 ? 0.6 : 1 }));
  // The cuckoo sits in its window, and leaves it for whoever points.
  const small = new Thing();
  small.add(melted(0.015, ellipsoid(0, -0.02, -0.06, 0.036, 0.036, 0.06), sphere(0, 0.018, -0.015, 0.034)), { mat: blue, tone: 1.2 });
  small.add(tipped(cone(0, 0.012, 0.032, 0.014, 0.003, 0.018), [0, 0.012, 0.032], [1, 0, 0], Math.PI / 2), gold).add(together(sphere(-0.014, 0.028, 0.014, 0.0085), sphere(0.014, 0.028, 0.014, 0.0085)), black);
  const WINDOW: Vec3 = [K[0], K[1] + 0.125, K[2] + 0.08];
  const { who: cuckoo } = flies(scene, birdOf(kit, { coat: blue, belly: white, beak: gold, wing: blue, tips: white, tail: "long" }), WINDOW, { yaw: 0, size: 0.8, flaps: 0.6, beats: 28, rest: new Thing().with(small, [0, 0, 0], 0, 1.25), from: [-1.5, 0.55, 0.28], to: [1.35, 2.05, 0.34], speed: 2.2, strolls: 9 });
  const calls = burstOf(scene, { speed: 0.02, gravity: -0.3, seconds: 2.2 }, [0, 0.6].flatMap((start, k) => ["0011", "0010", "0010", "1110", "1110"].flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [K[0] - 0.02 + k * 0.17 + i * 0.045, K[1] + 0.52 + k * 0.08 - j * 0.045, K[2] + 0.2] as Vec3, faces: [-0.4, 0.1, 1] as Vec3, r: 0.031, mat: [red, blue][k], start }] : [])))));

  const O: Vec3 = [1.28, 1.64, BACK + 0.12];
  scene.add(melted(0.03, ellipsoid(O[0], O[1], O[2], 0.2, 0.27, 0.09), cone(O[0] - 0.12, O[1] + 0.26, O[2], 0.05, 0.005, 0.06), cone(O[0] + 0.12, O[1] + 0.26, O[2], 0.05, 0.005, 0.06)), (x, y, _z, _nx, _ny, nz) => {
    const [u, v] = [x - O[0], y - O[1] + 0.09];
    if (nz > 0.3 && flat(u, v) < 0.115) return mark(u, v, 0.11) || under(u, v, 0.3, 0.05, 0.013) || under(u, v, 0.94, 0.08, 0.01) ? black : { mat: white, tone: 1.05 };
    return { mat: orange, tone: fract(y / 0.07 + 0.5 * Math.abs(Math.sin(u * 30))) < 0.24 ? 0.72 : 0.98 };
  });
  scene.add(together(...[-1, 1].map((s) => disk(O[0] + s * 0.082, O[1] + 0.12, O[2] + 0.085, 0.076, 0.016))), (x, y) => ({ mat: flat(Math.abs(x - O[0]) - 0.082, y - O[1] - 0.12) > 0.06 ? gold : white, tone: 1.12 }), { shadow: false });
  scene.add(cone(O[0], O[1] + 0.055, O[2] + 0.105, 0.012, 0.028, 0.032), gold);
  const eyes = scene.part({ pivot: [O[0], O[1] + 0.12, O[2] - 0.05], move: [0.027, 0, 0], beats: 8, watch: { front: [0, 0, 1], most: 0.24 } });
  scene.add(together(...[-1, 1].map((s) => disk(O[0] + s * 0.082, O[1] + 0.12, O[2] + 0.106, 0.032, 0.012))), black, { part: eyes, shadow: false });

  // ── a shelf of others that wait ──
  scene.add(box(0.72, 0.98, BACK + 0.2, 1.08, 0.022, 0.13), { mat: wood, tone: 0.8 });
  const waiting: [number, number, number, number, number, number][] = [[-0.2, 0.1, 0.15, red, 0.2, 0.7], [0.08, 0.085, 0.09, blue, 0.55, 0.1], [0.36, 0.12, 0.17, gold, 0.9, 0.35], [1.14, 0.08, 0.1, green, 0.05, 0.5], [1.42, 0.11, 0.14, lilac, 0.7, 0.9], [1.68, 0.075, 0.09, orange, 0.35, 0.15]];
  waiting.forEach(([x, r, up, mat, h, m], i) => {
    const at: Vec3 = [x, 1.0 + up, BACK + 0.2];
    scene.add(i % 3 === 0 ? together(disk(at[0], at[1], at[2], r, 0.05), box(at[0], 1.02, at[2], r * 1.25, 0.025, 0.07)) : i % 3 === 1 ? box(at[0], (at[1] + r + 1) / 2, at[2], r * 1.05, (at[1] + r - 1) / 2 + 0.01, 0.06, 0.02) : together(box(at[0], (at[1] + 1) / 2, at[2], r * 0.95, up / 2, 0.06), disk(at[0], at[1], at[2], r, 0.06)), (px, py, _pz, _nx, _ny, nz) => {
      const [u, v] = [px - at[0], py - at[1]];
      return nz > 0.6 && flat(u, v) < r * 0.8 ? (under(u, v, h, r * 0.42, 0.012) || under(u, v, m, r * 0.62, 0.009) ? black : { mat: white, tone: 1.05 }) : { mat, tone: 0.98 };
    });
  });
  scene.put(kit.barrel(0.13), [0.68, 1.0, BACK + 0.2]);
  scene.put(kit.bush(0.1, "grass"), [0.68, 1.15, BACK + 0.2]);

  // ── gears on the side wall, with a crank ──
  const wheels: [number, number, number, number, number][] = [[1.66, -0.62, 0.2, 10, 3], [1.36, -0.12, 0.12, 6, -5]];
  scene.add(box(RIGHT - 0.05, 1.54, -0.44, 0.02, 0.54, 0.64, 0.01), (_x, y, z) => ({ mat: wood, tone: Math.max(Math.abs(y - 1.54) / 0.54, Math.abs(z + 0.44) / 0.64) > 0.93 ? 0.6 : 1.05 }));
  const train = wheels.map(([y, z, r, teeth, turns], i) => {
    const at: Vec3 = [RIGHT - 0.12, y, z];
    const part = scene.part({ pivot: at, axis: [1, 0, 0], turns });
    scene.put(leaning(new Thing().add(gear(r, teeth, 0.018), i ? steel : gold), [0, 0, 1], Math.PI / 2), at, { size: 1.75, part });
    if (i) scene.add(together(capsule([at[0] - 0.02, y, z], [at[0] - 0.05, y - 0.15, z], 0.018), capsule([at[0] - 0.05, y - 0.15, z], [at[0] - 0.16, y - 0.15, z], 0.026)), { mat: red, tone: 1.05 }, { part });
    return part;
  });
  scene.add(sphere(RIGHT - 0.15, 1.66, -0.62, 0.05), wood);

  // ── the bench, and the clockmaker with a glass at her eye ──
  const T: Vec3 = [0.3, 0.64, -0.22];
  scene.add(together(box(T[0], T[1] - 0.03, T[2], 0.92, 0.035, 0.34, 0.012), box(T[0] + 0.62, 0.32, T[2], 0.26, 0.28, 0.28), box(T[0] - 0.84, 0.3, T[2], 0.045, 0.3, 0.28)), (x, y, z, _nx, _ny, nz) => {
    if (y > 0.59) return { mat: wood, tone: 1.12 + 0.08 * Math.sin(z * 40) };
    if (nz > 0.5 && x > T[0] + 0.4) return Math.abs(fract((y - 0.05) / 0.18) - 0.5) < 0.12 && Math.abs(x - T[0] - 0.62) < 0.03 ? gold : { mat: wood, tone: fract((y - 0.05) / 0.18) < 0.1 ? 0.5 : 0.9 };
    return { mat: wood, tone: 0.72 };
  });
  const S: Vec3 = [T[0] + 0.02, 0.5, T[2] - 0.44];
  scene.add(together(cylinder(S[0], 0.45, S[2], 0.16, 0.03), pole([S[0], 0, S[2]], [S[0], 0.45, S[2]], 0.035)), { mat: wood, tone: 0.8 });
  const maker = scene.part({ pivot: S, axis: [1, 0, 0], near: { reach: 0.36, at: [S[0], S[1] + 0.4, S[2] + 0.1], turn: 0.14 } });
  scene.put(new Thing()
    .with(person(kit, { coat: lilac, legs: "dark", skin, hat: "none", sits: true }), [0, 0, 0])
    .add(box(0, 0.09, 0.052, 0.05, 0.075, 0.02, 0.01), green)
    .add(melted(0.02, ellipsoid(0, 0.275, -0.022, 0.06, 0.045, 0.052), sphere(0, 0.335, -0.035, 0.034)), { mat: steel, tone: 1.35 })
    .add(tipped(cylinder(0.02, 0.292, 0.046, 0.018, 0.02), [0.02, 0.292, 0.046], [1, 0, 0], 1.1), { mat: gold, tone: 0.9 })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.02, 0.245, 0.047, 0.01))), black, { shadow: false })
    .add(sphere(0, 0.23, 0.05, 0.009), { mat: skin, tone: 0.8 }), S, { size: 1.85, part: maker });
  // What she is mending: a movement with its gears about it.
  scene.add(disk(T[0] + 0.02, T[1] + 0.12, T[2] + 0.02, 0.12, 0.035), (x, y, _z, _nx, _ny, nz) => ({ mat: nz > 0.5 && fract(flat(x - T[0] - 0.02, y - T[1] - 0.12) / 0.045) < 0.4 ? steel : gold, tone: 1.1 }));
  for (const [x, z, r, mat] of [[-0.18, 0.14, 0.05, gold], [-0.05, 0.22, 0.036, steel], [0.2, 0.18, 0.055, gold], [0.32, 0.08, 0.034, red], [0.12, 0.26, 0.03, blue]] as const) scene.put(new Thing().add(gear(r, 8, 0.012), mat), [T[0] + x, T[1] + 0.02, T[2] + z]);
  scene.add(capsule([T[0] - 0.36, T[1] + 0.02, T[2] + 0.24], [T[0] - 0.14, T[1] + 0.02, T[2] + 0.28], 0.016), (x) => (x < T[0] - 0.25 ? red : steel));
  const parts = scene.burst({ at: [T[0], T[1] + 0.1, T[2] + 0.16], count: 130, mat: [gold, steel, gold, red], r: 0.034, speed: 1.45, gravity: 1.9, seconds: 1.9, spread: 0.8, wide: 0.22, way: [-0.15, 1, 0.8] });

  // The lamp over her work.
  const L: Vec3 = [T[0] + 0.46, T[1] + 0.52, T[2] - 0.02];
  scene.add(together(cylinder(T[0] + 0.78, T[1] + 0.02, T[2] - 0.12, 0.09, 0.02, 0.01), capsule([T[0] + 0.78, T[1] + 0.02, T[2] - 0.12], [T[0] + 0.86, T[1] + 0.34, T[2] - 0.12], 0.016), capsule([T[0] + 0.86, T[1] + 0.34, T[2] - 0.12], [L[0] + 0.05, L[1] + 0.08, L[2]], 0.016)), black);
  scene.add(tipped(cone(L[0], L[1] + 0.03, L[2], 0.12, 0.035, 0.07), L, [0, 0, 1], -0.3), { mat: green, tone: 1.1 }, { shadow: false });
  scene.add(ellipsoid(L[0] - 0.012, L[1] - 0.045, L[2], 0.085, 0.03, 0.085), kit.mat("lit"), { shadow: false });
  scene.lamp([L[0] - 0.04, L[1] - 0.12, L[2] + 0.06], { reach: 2.1, power: 1.05, halo: 0.2 });
  scene.lamp([-1.0, 1.9, -0.3], { reach: 2.2, power: 0.5, halo: 0 });
  scene.lamp([1.2, 1.7, 0.4], { reach: 1.9, power: 0.4, halo: 0 });

  // A tin bird with a key in its back.
  const B: Vec3 = [T[0] - 0.66, T[1] + 0.02, T[2] + 0.02];
  const bird = scene.part({ pivot: B, near: { reach: 0.26, at: [B[0], B[1] + 0.14, B[2]], turn: 0.8 } });
  scene.put(new Thing()
    .add(melted(0.025, ellipsoid(0, 0.1, 0, 0.07, 0.07, 0.1), sphere(0, 0.19, 0.075, 0.052), ellipsoid(0, 0.13, -0.13, 0.03, 0.018, 0.06)), (_x, y, z) => ({ mat: y < 0.08 ? orange : blue, tone: Math.abs(z - 0.02) < 0.012 ? 0.7 : 1.15 }))
    .add(together(cone(0, 0.185, 0.14, 0.014, 0.014, 0.012), capsule([-0.03, 0.04, 0.01], [-0.03, 0, 0.02], 0.012), capsule([0.03, 0.04, 0.01], [0.03, 0, 0.02], 0.012), capsule([0, 0.16, -0.05], [0, 0.22, -0.08], 0.011), shape((x, y, z) => Math.max(Math.abs(flat(Math.abs(x) - 0.028, y - 0.235) - 0.022) - 0.01, Math.abs(z + 0.082) - 0.012), [0, 0.235, -0.082], 0.07)), gold)
    .add(together(sphere(-0.038, 0.205, 0.105, 0.012), sphere(0.038, 0.205, 0.105, 0.012)), black, { shadow: false }), B, { yaw: -0.3, size: 1.25, part: bird });
  const tune = burstOf(scene, { speed: 0.02, gravity: -0.34, seconds: 2.6 }, [[-0.2, 0.46, 0], [0.02, 0.56, 0.35], [-0.12, 0.74, 0.7]].flatMap(([dx, up, start], k) => ["0011", "0010", "0010", "1110", "1110"].flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [B[0] + dx + i * 0.045, B[1] + up - j * 0.045, B[2] + 0.1] as Vec3, faces: [-0.4, 0.1, 1] as Vec3, r: 0.031, mat: [gold, white, orange][k], start }] : [])))));

  // ── an alarm clock on a stool ──
  const A: Vec3 = [0.92, 0.36, 1.0];
  scene.add(together(cylinder(A[0], A[1] - 0.03, A[2], 0.19, 0.028, 0.01), ...[0.5, 2.6, 4.7].map((a) => pole([A[0] + Math.cos(a) * 0.09, A[1] - 0.05, A[2] + Math.sin(a) * 0.09], [A[0] + Math.cos(a) * 0.16, 0, A[2] + Math.sin(a) * 0.16], 0.022))), { mat: wood, tone: 0.95 });
  const alarm = scene.part({ pivot: A, axis: [0.35, 0, 0.94], near: { reach: 0.28, at: [A[0], A[1] + 0.22, A[2]], wakes: true }, swing: 0.06, beats: 40 });
  scene.put(new Thing()
    .add(disk(0, 0.19, 0, 0.155, 0.055), (x, y, _z, _nx, _ny, nz) => {
      const [u, v] = [x, y - 0.19];
      return nz > 0.6 && flat(u, v) < 0.125 ? (mark(u, v, 0.125) || under(u, v, 0.58, 0.06, 0.014) || under(u, v, 0.02, 0.09, 0.011) ? black : { mat: white, tone: 1.1 }) : { mat: red, tone: 1.05 };
    })
    .add(together(...[-1, 1].map((s) => tipped(ellipsoid(s * 0.095, 0.355, 0, 0.066, 0.045, 0.06), [s * 0.095, 0.355, 0], [0, 0, 1], -s * 0.5)), capsule([0, 0.34, 0], [0, 0.4, 0], 0.014), ...[-1, 1].map((s) => capsule([s * 0.1, 0.06, 0], [s * 0.13, 0.005, 0], 0.02))), { mat: gold, tone: 1.1 }), A, { yaw: -0.36, size: 1.12, part: alarm });
  const rings = burstOf(scene, { speed: 0.5, gravity: 0, seconds: 0.9 }, [-1.15, -0.62, 0.62, 1.15].flatMap((a) => [0, 1, 2, 3].map((k) => ({ at: [A[0] + Math.sin(a) * (0.27 + k * 0.036), A[1] + 0.24 + Math.cos(a) * (0.27 + k * 0.036), A[2] + 0.03] as Vec3, faces: [Math.sin(a), Math.cos(a), 0.1] as Vec3, r: 0.027, mat: gold }))));

  // ── an hourglass that turns in its frame ──
  const H: Vec3 = [-0.62, 0.43, 0.86];
  scene.add(together(box(H[0], 0.03, H[2], 0.27, 0.03, 0.15, 0.01), box(H[0] - 0.235, 0.24, H[2], 0.024, 0.22, 0.04), box(H[0] + 0.235, 0.24, H[2], 0.024, 0.22, 0.04), sphere(H[0] - 0.235, H[1], H[2], 0.05), sphere(H[0] + 0.235, H[1], H[2], 0.05)), (_x, y) => ({ mat: y > 0.38 ? gold : wood, tone: 0.9 }));
  const glass = scene.part({ pivot: H, axis: [1, 0, 0], near: { reach: 0.32, turn: 0.42 } });
  scene.add(together(cylinder(H[0], H[1] + 0.3, H[2], 0.17, 0.022, 0.01), cylinder(H[0], H[1] - 0.3, H[2], 0.17, 0.022, 0.01), pole([H[0] - 0.19, H[1], H[2]], [H[0] + 0.19, H[1], H[2]], 0.02)), gold, { part: glass });
  scene.add(shape((x, y, z) => Math.max(flat(x - H[0], z - H[2]) - 0.026 - 0.118 * Math.sin(Math.min(1, Math.abs(y - H[1]) / 0.2) * 1.45) ** 1.3, Math.abs(y - H[1]) - 0.28) * 0.7, H, 0.34), (x, y, z) => {
    const v = y - H[1];
    const sand = (v < 0 && v < -0.1 - flat(x - H[0], z - H[2]) * 0.25) || (v > 0 && v < 0.13);
    return { mat: sand ? gold : kit.mat("glass", { surface: "water", gain: 1.35, glow: 0.7 }), tone: sand ? 1.1 : 1 + 0.2 * noise(x * 14, y * 5, z * 14) };
  }, { part: glass });
  const sand = scene.burst({ at: [H[0], H[1] + 0.02, H[2] + 0.13], count: 70, mat: gold, r: 0.017, speed: 0.05, gravity: 0.28, seconds: 3.4, spread: 0.1, wide: 0.012, way: [0, -1, 0] });

  // ── a cat that looks a little too long at a pocket watch ──
  const P: Vec3 = [-1.2, 0.62, 0.74];
  scene.add(together(cylinder(P[0], 0.02, P[2] - 0.24, 0.13, 0.02, 0.01), pole([P[0], 0, P[2] - 0.24], [P[0], 0.76, P[2] - 0.24], 0.02), capsule([P[0], 0.76, P[2] - 0.24], [P[0], 0.79, P[2]], 0.018)), gold);
  const watch = scene.part({ pivot: [P[0], 0.78, P[2]], axis: [0, 0, 1], near: { reach: 0.36, at: [P[0], 0.45, P[2]], wakes: true }, swing: 0.45, beats: 9 });
  for (let k = 0; k < 8; k += 1) scene.disc({ at: [P[0], 0.77 - k * 0.036, P[2]], faces: [0, 0, 1], r: 0.017, mat: gold, moves: 32 + watch, light: [0.9, 0.8, 0.6, 0] });
  scene.add(together(disk(P[0], P[1] - 0.25, P[2], 0.115, 0.024), sphere(P[0], P[1] - 0.115, P[2], 0.026)), (x, y, _z, _nx, _ny, nz) => {
    const [u, v] = [x - P[0], y - P[1] + 0.25];
    return nz > 0.6 && flat(u, v) < 0.09 ? (under(u, v, 0.15, 0.045, 0.013) || under(u, v, 0.5, 0.07, 0.01) ? black : { mat: white, tone: 1.1 }) : { mat: gold, tone: 1.05 };
  }, { part: watch, shadow: false });
  const Q: Vec3 = [-1.66, 0.1, 0.66];
  scene.add(ellipsoid(Q[0], 0.06, Q[2], 0.25, 0.07, 0.22), (x, _y, z) => ({ mat: blue, tone: fract(Math.atan2(z - Q[2], x - Q[0]) * 1.9) < 0.12 ? 0.7 : 1 }));
  const cat = scene.part({ pivot: Q });
  scene.put(kit.cat(kit.mat("tabby", { surface: "roof", gain: 1.12, glow: 0.42 })), Q, { yaw: 0.7, size: 1.2, part: cat, looks: 0.8 });
  const spiral = burstOf(scene, { speed: 0.02, gravity: -0.1, seconds: 3 }, Array.from({ length: 56 }, (_, i) => {
    const [a, r] = [i * 0.34, 0.02 + i * 0.0036];
    return { at: [Q[0] + Math.cos(a) * r, 0.78 + Math.sin(a) * r, Q[2] + 0.1] as Vec3, faces: [-0.4, 0.1, 1] as Vec3, r: 0.02, mat: swirl, start: (i / 56) * 0.7 };
  }));

  // ── a cupboard that does not lead where cupboards lead ──
  const D: Vec3 = [1.6, 0, 0.72];
  const [dc, ds] = [Math.cos(-0.62), Math.sin(-0.62)];
  const inside = (x: number, y: number, z: number): Vec3 => [D[0] + x * dc + z * ds, y, D[2] - x * ds + z * dc];
  const cupboard = new Thing()
    .add(without(together(box(0, 0.6, 0, 0.27, 0.6, 0.17, 0.012), box(0, 1.22, 0, 0.31, 0.035, 0.21, 0.01), box(0, 0.03, 0, 0.3, 0.035, 0.2, 0.01)), box(0, 0.61, 0.1, 0.21, 0.52, 0.17)), (x, y, z) => {
      if (Math.abs(x) < 0.215 && y > 0.08 && y < 1.14 && z < 0.12) {
        const [r, a] = [flat(x, (y - 0.61) * 0.5), Math.atan2((y - 0.61) * 0.5, x)];
        return fract(r / 0.12 + a / TAU) < 0.5 ? { mat: swirl, tone: 1.2 } : { mat: kit.mat("night", { surface: "water", gain: 0.7, glow: 0.6 }), tone: 0.8 };
      }
      return { mat: lilac, tone: Math.abs(y - 1.22) < 0.05 || y < 0.07 ? 0.66 : 0.9 };
    });
  scene.put(cupboard, D, { yaw: -0.62 });
  const hinge = inside(-0.21, 0, 0.18);
  const door = scene.part({ pivot: hinge, near: { reach: 0.46, at: inside(0, 0.62, 0.2), turn: -0.55, stays: 1 } });
  scene.put(new Thing().add(box(0.21, 0.61, 0.012, 0.215, 0.53, 0.02, 0.008), (x, y, _z, _nx, _ny, nz) => {
    if (flat(x - 0.37, y - 0.6) < 0.03 && nz > 0) return gold;
    if (nz > 0.5 && flat((x - 0.21) / 0.8, y - 0.9) < 0.08) return { mat: swirl, tone: 1.1 };
    return { mat: lilac, tone: Math.min(0.215 - Math.abs(x - 0.21), Math.abs(y - 0.62), 0.53 - Math.abs(y - 0.61)) < 0.03 ? 0.66 : 0.98 };
  }), hinge, { yaw: -0.62, part: door });
  const dino = scene.part({ pivot: inside(0, 0, -0.17), shown: [ds * 0.56, 0, dc * 0.56], near: { reach: 0.46, at: inside(0, 0.62, 0.2), move: [ds * 0.2, 0, dc * 0.2], stays: 0.8 } });
  scene.put(new Thing()
    .add(melted(0.04, ellipsoid(0, 0.24, -0.02, 0.1, 0.13, 0.1), capsule([0, 0.32, 0.02], [0, 0.48, 0.05], 0.066), ellipsoid(0, 0.56, 0.09, 0.09, 0.075, 0.115), ellipsoid(0, 0.535, 0.2, 0.066, 0.045, 0.07), capsule([-0.055, 0.16, 0], [-0.06, 0.03, 0.02], 0.045), capsule([0.055, 0.16, 0], [0.06, 0.03, 0.02], 0.045)), (_x, y, z) => ({ mat: z > 0.06 && y < 0.36 ? gold : green, tone: 1.12 }))
    .add(together(...[-1, 1].map((s) => sphere(s * 0.062, 0.61, 0.12, 0.03)), ...[-0.035, 0, 0.035].map((x) => cone(x, 0.505, 0.255, 0.004, 0.011, 0.014))), white)
    .add(together(...[-1, 1].map((s) => sphere(s * 0.068, 0.615, 0.142, 0.016)), ...[-1, 1].map((s) => sphere(s * 0.022, 0.562, 0.262, 0.009))), black, { shadow: false })
    .add(together(...[-1, 1].map((s) => capsule([s * 0.08, 0.33, 0.06], [s * 0.07, 0.29, 0.15], 0.02)), ...[0, 1, 2, 3].map((i) => cone(0, 0.64 - i * 0.1, -0.02 - i * 0.028, 0.026, 0.004, 0.034))), { mat: green, tone: 0.75 }), inside(0, 0.02, -0.17), { yaw: -0.62, size: 1.12, part: dino });
  const sparkle = scene.burst({ at: inside(0, 0.66, 0.2), count: 80, mat: [swirl, kit.mat("glow"), blue], r: 0.026, speed: 0.7, gravity: -0.05, seconds: 2.6, spread: 1.1, wide: 0.18, way: [ds, 0.3, dc] });

  // ── what a person can touch ──
  scene.spot("Call the cuckoo out", [K[0], K[1] + 0.12, K[2] + 0.1], 0.26, act.burst(calls, 0.2), ...route(scene, cuckoo, [[-1.2, 1.25, 0.3], [-0.2, 0.85, 0.3], [1.2, 1.5, 0.3]], 0.1).acts);
  scene.spot("Make the owl roll its eyes", [O[0], O[1] + 0.06, O[2] + 0.1], 0.27, act.hop(eyes, 0.7, 0.036), act.bow(eyes, 0.7, [0, -0.036, 0], 0.7), act.hop(eyes, 0.7, 0.036, { after: 1.4 }), act.bow(eyes, 0.7, [0, -0.036, 0], 2.1));
  scene.spot("Send the mouse up the clock", [M[0], 0.14, M[2]], 0.2, act.go(mouse, 4.2, { move: [-0.2, 1.72, -0.16] }), act.burst(struck, 1.4), ...[0, 0.3, 0.6, 0.9, 1.2, 2.7, 3.0, 3.3].map((after) => act.swing(mouse, 0.3, { turn: 0.3, after })));
  scene.spot("Spin the hands of the clock", C, CR, act.spin(hands[1], 4, -6), act.spin(hands[0], 4, -1));
  scene.spot("Crank the gears on the wall", [RIGHT - 0.14, 1.54, -0.42], 0.46, act.spin(train[0], 4, 3), act.spin(train[1], 4, -5));
  scene.spot("Wind up the tin bird", [B[0], B[1] + 0.16, B[2]], 0.2, act.burst(tune), ...[0.1, 0.55, 1, 1.45, 1.9].map((after, i) => act.hop(bird, 0.4, 0.09, { turn: i % 2 ? -0.7 : 0.7, after })));
  scene.spot("Switch the lamp on the bench", L, 0.2, act.lamps(0));
  scene.spot("Let the clockmaker sneeze", [S[0], S[1] + 0.4, S[2] + 0.1], 0.34, act.go(maker, 1.4, { turn: -0.2 }), act.swing(maker, 0.8, { turn: 0.5, after: 1.1 }), act.burst(parts, 1.18));
  scene.spot("Ring the alarm clock", [A[0], A[1] + 0.22, A[2]], 0.24, ...[0, 0.35, 0.7, 1.05, 1.4].flatMap((after) => [act.hop(alarm, 0.34, 0.07, { after }), act.swing(alarm, 0.34, { turn: 0.3, after })]), act.burst(rings, 0), act.burst(rings, 0.95));
  scene.spot("Turn the hourglass over", H, 0.3, act.flip(glass, 1.3, { turn: Math.PI }), act.burst(sand, 1.3));
  scene.spot("Hypnotise the cat", [P[0] - 0.2, 0.4, P[2]], 0.34, act.swing(watch, 4.6, { turn: 0.55 }), act.swing(cat, 4.6, { turn: 0.5 }), act.burst(spiral, 0.8), act.bow(cat, 1.6, [0, -0.06, 0], 3.4));
  scene.spot("Open the door to yesterday", inside(0, 0.62, 0.2), 0.42, act.go(door, 5, { turn: -1.9 }), act.go(dino, 3.4, { move: [ds * 0.56, 0, dc * 0.56], after: 0.9 }), act.swing(dino, 1.4, { turn: 0.4, after: 2.1 }), act.burst(sparkle, 0.6), act.burst(sparkle, 3.2));
  return scene;
}

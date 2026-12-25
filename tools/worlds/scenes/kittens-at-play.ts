import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { catOf, kittenOf, running, watching, type CatOptions } from "../animals";
import { burstOf, HEART, lathe, pictures } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, cylinder, ellipsoid, flat, fract, length, melted, noise, pole, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

const [WIDE, DEEP, TALL] = [2.12, 1.45, 1.86];
const [BACK, RIGHT] = [-DEEP + 0.07, WIDE - 0.07];
const FACE = -0.4;

export function kittensAtPlay(): Scene {
  const scene = new Scene("kittens-at-play", "Kittens at play", { rock: "#8C8A99", grass: "#6FB07A", wall: "#7C9FD6", roof: "#F5883C", wood: "#A8714A", water: "#5CC4E6", light: "#FFD27A", pine: "#3B4F9A", cloth: "#E4505C", bloom: "#F7A3BE", metal: "#8894AA", snow: "#FFF8EC" });
  scene.about = "Your pointer is a dot of light here, and four kittens race after it across the rug.";
  scene.words = "cat cats kitten kittens laser pointer light chase living room sofa wool yarn fish tank aquarium cosy pets evening home";
  scene.view = { yaw: FACE, pitch: 0.36, distance: 15.8, target: [0.05, 0.66, 0] };
  scene.light = "dusk";
  scene.key = [-0.5, 0.74, 0.58];
  scene.lampColour = "#FFDFA6";
  // The bubbles stay in the tank.
  scene.air = { ...scene.air, rise: [1.25, 0.62, 0.34, 1.4] };
  scene.sky = skyLike("soft-peach-mist", { stops: ["#20224C", "#3D3C7C", "#7468AE", "#B79ACB", "#F0D3DE"], brightness: 1 });
  const kit = new Kit(scene, 1409);
  const [white, black, wood, dark, wall, navy, red, pink, brass, leaf] = [kit.mat("white"), kit.mat("black"), kit.mat("wood", { gain: 1.12 }), kit.mat("dark"), kit.mat("wall", { gain: 1.08 }), kit.mat("pine", { gain: 1.1 }), kit.mat("cloth"), kit.mat("bloom"), kit.mat("brass"), kit.mat("leaf")];
  const ginger = kit.mat("fox", { surface: "roof", gain: 1.12, glow: 0.12, grain: 0.07 });
  const grey = kit.mat("greyfur", { surface: "rock", gain: 1.16, grain: 0.08 });
  const smoke = kit.mat("greymarks", { surface: "rock", gain: 0.6, grain: 0.08 });
  const cream = kit.mat("cream", { surface: "snow", gain: 0.93, grain: 0.05 });
  const cocoa = kit.mat("cocoa", { surface: "wood", gain: 0.55, grain: 0.06 });
  const card = kit.mat("card", { surface: "wood", gain: 1.5, grain: 0.05 });
  const gold = kit.mat("mustard", { surface: "light", gain: 1, grain: 0.06 });
  const shadow = kit.mat("under", { surface: "rock", gain: 0.46, grain: 0, soft: true });
  const water = kit.mat("tank", { surface: "water", gain: 1.05, glow: 0.45, grain: 0.03 });
  const lit = kit.mat("lit2");
  const eyes = kit.mat("cateyes", { surface: "light", gain: 1.1, glow: 0.62, grain: 0.02 });

  // ── the room: a floor of boards, a large rug, two walls ──
  const planks = kit.mat("planks", { surface: "wood", gain: 1.36, grain: 0.06 });
  const RUG: Vec3 = [-0.05, 0, 0.58];
  kit.slab({ w: WIDE, d: DEEP, deep: 0.2, paint: (x, z) => {
    const d = flat((x - RUG[0]) / 1.78, (z - RUG[2]) / 0.8);
    if (d < 1) {
      return { mat: d > 0.92 ? red : d > 0.84 || (d > 0.6 && d < 0.65) ? cream : navy, tone: d > 0.97 ? 0.8 : 1 + 0.05 * noise(x * 30, 1, z * 30) };
    }
    const row = Math.floor((z + 9) / 0.15);
    const end = fract((x + 9) / 0.9 + shadeOf(row, 3));
    return { mat: planks, tone: fract((z + 9) / 0.15) < 0.13 || end < 0.022 ? 0.66 : 0.9 + 0.18 * shadeOf(row, Math.floor((x + 9) / 0.9 + shadeOf(row, 3))) };
  }, side: () => ({ mat: wood, tone: 0.55 }) });
  const papered = (u: number, y: number): Paint => {
    if (y < 0.16) return { mat: white, tone: y > 0.13 ? 1.02 : 0.9 };
    if (y > TALL - 0.06) return { mat: white, tone: 0.86 };
    // Small fish, one row after the other.
    const [cu, cy] = [fract(u / 0.34 + (Math.floor((y - 0.16) / 0.23) % 2) * 0.5) - 0.5, fract((y - 0.16) / 0.23) - 0.5];
    const fish = flat(cu * 2.6, cy * 3) < 0.34 || (cu > 0.09 && cu < 0.2 && Math.abs(cy) < (cu - 0.08) * 1.1);
    return { mat: wall, tone: fish ? 1.22 : 0.98 };
  };
  const [L, R, LOW, HIGH] = [-1.18, 0.12, 0.92, 1.56];
  scene.add(without(box(0, TALL / 2, BACK - 0.03, WIDE, TALL / 2, 0.07), box((L + R) / 2, (LOW + HIGH) / 2, BACK - 0.03, (R - L) / 2, (HIGH - LOW) / 2, 0.2)), (x, y, _z, _nx, ny, nz) => (nz < -0.5 ? null : nz < 0.5 ? { mat: white, tone: ny > 0.5 ? 1 : 0.8 } : papered(x + 9, y)));
  scene.add(box(RIGHT + 0.03, TALL / 2, -0.52, 0.07, TALL / 2, DEEP - 0.52), (_x, y, z, nx, ny) => (nx > 0.5 ? null : nx > -0.5 ? { mat: white, tone: ny > 0.5 ? 1 : 0.7 } : papered(z + 9, y)));
  scene.add(together(box((L + R) / 2, 1.24, BACK - 0.03, 0.018, 0.33, 0.02), box((L + R) / 2, 1.26, BACK - 0.03, 0.65, 0.018, 0.02), box((L + R) / 2, HIGH + 0.03, BACK + 0.05, 0.72, 0.035, 0.03), box((L + R) / 2, LOW - 0.02, BACK + 0.08, 0.72, 0.022, 0.06), box(L - 0.03, 1.24, BACK + 0.05, 0.035, 0.34, 0.03), box(R + 0.03, 1.24, BACK + 0.05, 0.035, 0.34, 0.03)), { mat: white, tone: 1.05 });

  // Outside it is getting dark.
  const outside = { light: [1, 1, 0, 0] as [number, number, number, number], faces: [0, 0, 1] as Vec3 };
  const star = kit.mat("star", { surface: "snow", gain: 1.2, glow: 0.9, grain: 0, soft: true });
  for (const [x, y, r] of [[-1.02, 1.24, 0.014], [-0.84, 0.98, 0.012], [-0.7, 1.2, 0.016], [-0.42, 1.0, 0.013], [-0.46, 1.3, 0.012], [0.02, 0.96, 0.014]]) scene.disc({ at: [x - 0.12, y, BACK - 0.42], r, mat: star, moves: DISC.twinkle, start: fract(x * 7.7), ...outside });
  scene.add(tipped(cylinder(-0.2, 1.2, BACK - 0.45, 0.12, 0.02), [-0.2, 1.2, BACK - 0.45], [1, 0, 0], Math.PI / 2), (x, y) => ({ mat: star, tone: flat(x + 0.17, y - 1.23) < 0.035 || flat(x + 0.25, y - 1.16) < 0.022 ? 0.84 : 1 }), { shadow: false });

  // ── the sofa, where their mother lies ──
  const S: Vec3 = [-0.42, 0, BACK + 0.36];
  scene.add(box(S[0], 0.2, S[2] + 0.02, 0.86, 0.13, 0.27, 0.05), { mat: gold, tone: 0.92 });
  scene.add(box(S[0], 0.55, S[2] - 0.22, 0.86, 0.26, 0.08, 0.06), (x) => ({ mat: gold, tone: Math.abs(fract((x - S[0] + 0.86) / 0.573 + 0.0) - 0.5) > 0.485 ? 0.74 : 1 }));
  for (const s of [-1, 1]) scene.add(box(S[0] + s * 0.93, 0.34, S[2] + 0.02, 0.1, 0.27, 0.29, 0.07), { mat: gold, tone: 1.03 });
  for (const s of [-1, 0, 1]) scene.add(box(S[0] + s * 0.56, 0.37, S[2] + 0.06, 0.272, 0.07, 0.24, 0.05), { mat: gold, tone: 1.1 });
  for (const [x, z] of [[-0.85, 0.24], [0.85, 0.24]]) scene.add(cylinder(S[0] + x, 0.04, S[2] + z, 0.035, 0.045), dark);
  scene.add(tipped(box(S[0] - 0.62, 0.58, S[2] - 0.04, 0.17, 0.17, 0.055, 0.05), [S[0] - 0.62, 0.45, S[2]], [1, 0, 0], -0.3), (x, y) => ({ mat: fract((x + y) / 0.11) < 0.5 ? navy : cream, tone: 1 }));
  const mother = watching(scene, catOf(kit, { coat: white, marks: ginger, pattern: "patches", pose: "loaf", eyes, whiskers: "white" }), [S[0] + 0.3, 0.44, S[2] + 0.06], { yaw: FACE + 0.35, size: 1.08, most: 0.8 });

  // ── a tank with two fish, on a low cupboard ──
  const T: Vec3 = [-1.76, 0, BACK + 0.32];
  scene.add(box(T[0], 0.24, T[2], 0.3, 0.24, 0.22, 0.012), (x, y, _z, _nx, ny, nz) => ({ mat: white, tone: nz > 0.5 && ny < 0.5 ? (Math.abs(Math.abs(x - T[0]) - 0.145) < 0.115 && y > 0.07 && y < 0.42 ? 0.98 : 0.8) : 1 }));
  for (const s of [-1, 1]) scene.add(sphere(T[0] + s * 0.05, 0.26, T[2] + 0.235, 0.016), brass);
  scene.add(box(T[0], 0.71, T[2] - 0.13, 0.27, 0.21, 0.03), { mat: water, tone: 0.92 });
  scene.add(together(box(T[0], 0.94, T[2], 0.29, 0.02, 0.2), box(T[0], 0.495, T[2], 0.29, 0.02, 0.2), ...[-1, 1].flatMap((s) => [-1, 1].map((k) => box(T[0] + s * 0.275, 0.715, T[2] + k * 0.185, 0.014, 0.21, 0.014)))), dark);
  scene.add(box(T[0], 0.53, T[2], 0.265, 0.02, 0.17), (x, _y, z) => ({ mat: cream, tone: 0.86 + 0.2 * shadeOf(Math.floor(x * 40), Math.floor(z * 40)) }));
  scene.put(kit.weed(0.26, { blades: 5, wide: 0.05 }), [T[0] - 0.17, 0.55, T[2] - 0.02]);
  scene.put(kit.weed(0.18, { blades: 4, wide: 0.05 }), [T[0] + 0.18, 0.55, T[2] - 0.05]);
  const swims = [0, 1].map((k) => scene.part({ pivot: [T[0], 0.7, T[2] + 0.02], move: [k ? -0.11 : 0.11, 0.02, 0], beats: 3 + k, start: k * 2 }));
  scene.put(kit.fish(0.17, ginger, "white", { stripes: "white", deep: 0.2 }), [T[0] - 0.02, 0.78, T[2] + 0.02], { yaw: Math.PI / 2, part: swims[0] });
  scene.put(kit.fish(0.13, pink, "white"), [T[0] + 0.04, 0.65, T[2] + 0.07], { yaw: -Math.PI / 2, part: swims[1] });
  scene.put(kit.bubbles(4, 0.03), [T[0] + 0.12, 0.56, T[2]], { size: 0.25 });
  scene.lamp([T[0], 0.86, T[2] + 0.1], { reach: 0.5, power: 0.55 });
  const crumbs = scene.burst({ at: [T[0], 0.9, T[2] + 0.03], count: 26, mat: [ginger, red], r: 0.014, speed: 0.1, gravity: 0.13, seconds: 2.4, spread: 0.5, wide: 0.15, way: [0, -1, 0] });

  // ── a lamp, and a table with flowers that will not last ──
  const [lx, lz] = [0.76, BACK + 0.2];
  scene.add(together(cylinder(lx, 0.018, lz, 0.13, 0.018), pole([lx, 0, lz], [lx, 1.16, lz], 0.018)), brass);
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x - lx, z - lz) - 0.2 + (y - 1.24) * 0.42) - 0.014, Math.abs(y - 1.26) - 0.13) * 0.85, [lx, 1.26, lz], 0.26), { mat: lit, tone: 1 }, { shadow: false });
  scene.lamp([lx, 1.24, lz + 0.05], { reach: 1.5, power: 1.05, group: 1 });
  scene.lamp([-0.1, 1.5, 1.1], { reach: 1.9, power: 0.5, group: 1 });
  const V: Vec3 = [1.16, 0.45, BACK + 0.3];
  scene.add(together(cylinder(V[0], 0.42, V[2], 0.24, 0.02, 0.01), pole([V[0], 0.02, V[2]], [V[0], 0.42, V[2]], 0.026), cylinder(V[0], 0.02, V[2], 0.13, 0.018)), { mat: wood, tone: 1.05 });
  const vase = scene.part({ pivot: [V[0] - 0.05, 0.44, V[2]], axis: [0, 0, 1] });
  scene.add(lathe([V[0], 0.44, V[2]], [[0, 0.055], [0.05, 0.085], [0.12, 0.09], [0.2, 0.045], [0.24, 0.055]]), (_x, y) => ({ mat: Math.abs(y - 0.55) < 0.016 ? red : white, tone: 1.02 }), { part: vase });
  for (const [k, [a, b, h]] of ([[-0.09, 0.02, 0.26], [0.08, 0.03, 0.24], [0, -0.04, 0.33], [-0.02, 0.09, 0.2]] as const).entries()) {
    scene.add(pole([V[0], 0.66, V[2]], [V[0] + a, 0.66 + h - 0.04, V[2] + b], 0.011), leaf, { part: vase, shadow: false });
    scene.add(melted(0.02, sphere(V[0] + a, 0.66 + h, V[2] + b, 0.05), ellipsoid(V[0] + a, 0.64 + h, V[2] + b, 0.062, 0.03, 0.062)), (x, y, z) => ({ mat: length(x - V[0] - a, y - 0.67 - h, z - V[2] - b - 0.03) < 0.034 ? gold : k % 2 ? pink : red, tone: 1.05 }), { part: vase });
  }
  const spill = scene.burst({ at: [V[0] - 0.26, 0.5, V[2] + 0.04], count: 46, mat: [kit.mat("splash"), water, pink], r: 0.022, speed: 0.8, gravity: 2.2, seconds: 1.1, spread: 0.9, wide: 0.05, way: [-0.9, 0.5, 0.3] });

  // ── a post to scratch, with a mouse on a string ──
  const P: Vec3 = [1.72, 0, BACK + 0.36];
  scene.add(box(P[0], 0.03, P[2], 0.25, 0.03, 0.25, 0.015), { mat: navy, tone: 1 });
  scene.add(cylinder(P[0], 0.55, P[2], 0.075, 0.52), (_x, y) => ({ mat: card, tone: fract(y / 0.05) < 0.4 ? 0.72 : 1 }));
  scene.add(cylinder(P[0], 1.09, P[2], 0.25, 0.03, 0.015), { mat: navy, tone: 1.1 });
  const hook: Vec3 = [P[0] - 0.13, 1.06, P[2] + 0.2];
  const toy = scene.part({ pivot: hook, axis: [Math.sin(FACE), 0, Math.cos(FACE)], swing: 0.12, beats: 6 });
  scene.add(pole(hook, [hook[0], hook[1] - 0.27, hook[2]], 0.012), { mat: white, tone: 1 }, { part: toy, shadow: false });
  scene.add(melted(0.03, ellipsoid(hook[0], hook[1] - 0.35, hook[2], 0.055, 0.095, 0.055), sphere(hook[0], hook[1] - 0.27, hook[2] + 0.01, 0.042)), { mat: grey, tone: 1.1 }, { part: toy });
  scene.add(together(...[-1, 1].map((s) => sphere(hook[0] + s * 0.045, hook[1] - 0.25, hook[2] + 0.015, 0.026))), pink, { part: toy });

  // ── a box, and who is in it ──
  const B: Vec3 = [1.72, 0, -0.02];
  scene.add(without(box(B[0], 0.17, B[2], 0.27, 0.17, 0.24), box(B[0], 0.22, B[2], 0.245, 0.17, 0.215)), (_x, y, _z, nx, _ny, nz) => ({ mat: card, tone: y > 0.1 && y < 0.16 && Math.abs(nx) + Math.abs(nz) > 0.5 ? 1.12 : 0.92 }));
  for (const s of [-1, 1]) scene.add(tipped(box(B[0] + s * 0.36, 0.335, B[2], 0.1, 0.012, 0.23), [B[0] + s * 0.27, 0.335, B[2]], [0, 0, 1], -s * 0.35), { mat: card, tone: 1.06 });
  scene.add(tipped(box(B[0], 0.335, B[2] + 0.31, 0.25, 0.012, 0.08), [B[0], 0.335, B[2] + 0.24], [1, 0, 0], 0.5), { mat: card, tone: 1.02 });
  const smallest = catOf(kit, { coat: white, marks: ginger, pattern: "patches", eyes });
  const peeks = scene.part({ pivot: [B[0], 0.1, B[2]], shown: [0, 0.25, 0] });
  scene.put(new Thing().with(smallest.body).with(smallest.head, smallest.neck), [B[0], 0.02, B[2]], { yaw: FACE - 0.1, size: 0.72, part: peeks });

  // ── the four who chase the light ──
  const dot = scene.follower({ home: [0, 0.02, 0.6], from: [-1.95, 0.02, -0.6], to: [1.95, 0.02, 1.34], speed: 100 });
  const beam = kit.mat("dot", { surface: "cloth", gain: 1.3, glow: 0.62, grain: 0, soft: true });
  const spark = scene.part({ pivot: [0, 0.02, 0.6], with: { who: dot, when: "called" } });
  scene.add(ellipsoid(0, 0.02, 0.6, 0.1, 0.02, 0.1), (x, _y, z) => ({ mat: flat(x, z - 0.6) < 0.045 ? star : beam, tone: 1.2 }), { part: spark, shadow: false });
  const kitten = (o: Omit<CatOptions, "eyes" | "pose" | "asleep">, at: Vec3, yaw: number, speed: number, beside: Vec3, start: number) => {
    const { rest, run } = kittenOf(kit, { eyes, ...o });
    return running(scene, kit, run, at, { rest, yaw, size: 1.12, from: [-1.8, 0, -0.4], to: [1.8, 0, 1.18], speed, beside, strolls: 36, leap: 0.62, start, shadow });
  };
  const tabby = kitten({ coat: grey, marks: smoke, pattern: "tabby" }, [-1.36, 0, 0.42], FACE + 0.7, 2.9, [-0.54, 0, 0.1], 0);
  const fox = kitten({ coat: ginger, marks: white, pattern: "socks" }, [-0.56, 0, 0.96], FACE + 0.35, 3.5, [0.52, 0, 0.16], 1.4);
  const night = kitten({ coat: black, marks: white, pattern: "socks", whiskers: white }, [0.38, 0, 0.3], FACE - 0.1, 3.1, [-0.16, 0, -0.5], 2.6);
  const latte = kitten({ coat: cream, marks: cocoa, pattern: "points" }, [1.12, 0, 0.92], FACE - 0.4, 2.6, [0.42, 0, -0.4], 3.9);

  // ── a ball of wool ──
  const W: Vec3 = [-1.72, 0.135, 1.06];
  const wool = scene.part({ pivot: W, axis: [0, 0, 1] });
  scene.add(sphere(...W, 0.135), (x, y, z) => ({ mat: red, tone: fract((x * 0.8 + y * 1.3 + 0.5 * Math.sin(z * 22)) / 0.045) < 0.36 ? 0.7 : 1.08 }), { part: wool });
  const thread: Vec3[] = [[-1.72, 0.012, 1.19], [-1.52, 0.012, 1.31], [-1.3, 0.012, 1.25], [-1.12, 0.012, 1.33], [-0.95, 0.012, 1.3]];
  thread.slice(1).forEach((p, i) => scene.add(pole(thread[i], p, 0.015), { mat: red, tone: 1 }, { shadow: false }));

  const love = (at: Vec3, who?: number) => burstOf(scene, { speed: 0.72, gravity: -0.1, seconds: 2, whole: true, ...(who !== undefined && { who, at }) }, pictures(HEART, { x: red }, [-1, 0, 1].map((k) => ({ at: [at[0] + k * 0.18, at[1] + 0.06 * Math.abs(k), at[2] + 0.06] as Vec3, way: [k * 0.35, 0.94, 0] as Vec3, start: 0.12 * (k + 1) }))));
  const purrs = love([1.12, 0.9, 0.92], latte.who);
  const proud = love([S[0] + 0.12, 0.98, S[2] + 0.2]);

  scene.spot("Let the grey kitten pounce", { who: tabby.who, at: [-1.36, 0.36, 0.42] }, 0.36, act.hop({ who: tabby.who }, 0.75, 0.55));
  scene.spot("Tickle the ginger kitten", { who: fox.who, at: [-0.56, 0.36, 0.96] }, 0.36, act.spin({ who: fox.who, through: [-0.56, 0.28, 0.96], along: [Math.sin(FACE + 0.35), 0, Math.cos(FACE + 0.35)] }, 1.2, 1, { move: [0, 0.16, 0] }));
  scene.spot("Let the black kitten twirl", { who: night.who, at: [0.38, 0.36, 0.3] }, 0.36, act.spin({ who: night.who }, 1.6, 3), act.hop({ who: night.who }, 0.4, 0.12, { after: 1.6 }));
  scene.spot("Stroke the cream kitten", { who: latte.who, at: [1.12, 0.36, 0.92] }, 0.36, act.hop({ who: latte.who }, 0.4, 0.09), act.burst(purrs, 0.1));
  scene.spot("Stroke the mother cat", [S[0] + 0.3, 0.6, S[2] + 0.12], 0.34, act.swing(mother, 1.4, { turn: 0.22 }), act.burst(proud, 0.1));
  scene.spot("Roll the ball of wool", W, 0.2, act.go(wool, 2.4, { move: [0.75, 0, 0.02], turn: -6.2 }));
  scene.spot("Call the smallest kitten out", [B[0], 0.25, B[2]], 0.36, act.go(peeks, 2.8, { move: [0, 0.25, 0] }), act.hop(peeks, 0.35, 0.09, { after: 1.15 }));
  scene.spot("Swing the toy mouse", [hook[0], hook[1] - 0.3, hook[2]], 0.24, act.swing(toy, 2.2, { turn: 0.8 }));
  scene.spot("Tip the vase over or upright", [V[0], 0.68, V[2]], 0.28, act.flip(vase, 0.6, { turn: 1.52 }), act.burst(spill, 0.35));
  scene.spot("Feed the fish", [T[0], 0.74, T[2]], 0.34, act.burst(crumbs), act.go(swims[0], 2.6, { move: [0.03, 0.07, 0], after: 0.3 }), act.go(swims[1], 2.6, { move: [-0.02, 0.18, 0], after: 0.5 }));
  scene.spot("Switch the floor lamp", [lx, 1.2, lz], 0.32, act.lamps(1));
  return scene;
}

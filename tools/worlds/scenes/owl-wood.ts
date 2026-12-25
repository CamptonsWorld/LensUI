import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { Drawing } from "../drawing";
import { burstOf, pictures } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, length, melted, mix, noise, pole, remembered, shape, sphere, tipped, together, turning, uneven, type Vec3 } from "../shapes";

/** Half the width and half the depth of the wood. */
const [W, D] = [2.7, 1.08];

interface Owl {
  body: Thing;
  head: Thing;
  /** Its open eyes, drawn over the closed ones. */
  eyes: Thing;
  neck: Vec3;
}

export function owlWood(): Scene {
  const scene = new Scene("owl-wood", "Owl wood", { rock: "#66788A", grass: "#4B7D56", wall: "#F0E4CB", roof: "#8C4E33", wood: "#7A5B45", water: "#58A0C8", light: "#FFD977", pine: "#1E3F47", cloth: "#C85F42", bloom: "#E89AA8", metal: "#A7AEBC", snow: "#F1F6FC" });
  scene.about = "A wood that sleeps until you come by with your light. Then eyes open all over, and every head turns to you.";
  scene.words = "owl owls wood forest night moon eyes dark tree trees bat bats mushroom firefly light wisp oak hollow autumn quiet";
  scene.view = { yaw: 0.1, pitch: 0.17, distance: 17, target: [0, 1.42, 0] };
  scene.light = "night";
  scene.key = [0.42, 0.62, 0.66];
  scene.lampColour = "#FFD08A";
  scene.torch = 1.15;
  scene.sky = skyLike("look-quiet-hills", { stops: ["#04090F", "#08161F", "#0C2430", "#123642", "#1B4C58", "#0A1E2E", "#235C66"], params: { a: 5, b: 0.8, c: 0, d: 0 }, loop: 40 });
  const kit = new Kit(scene, 5150);
  const [white, black, brass, leaf, moss] = [kit.mat("white", { gain: 0.95, glow: 0.2 }), kit.mat("black", { gain: 0.14, grain: 0 }), kit.mat("brass"), kit.mat("leaf", { surface: "pine", gain: 1, grain: 0.1 }), kit.mat("moss", { surface: "grass", gain: 0.72, grain: 0.09 })];
  const bark = kit.mat("bark", { surface: "wood", gain: 0.72, grain: 0.07 });
  const pale = kit.mat("palebark", { surface: "rock", gain: 1.05, grain: 0.06 });
  const crown = kit.mat("crown", { surface: "pine", gain: 0.82, grain: 0.12 });
  const [tan, brown, grey, cream] = [kit.mat("tan", { surface: "wood", gain: 1.5, glow: 0.2, grain: 0.06 }), kit.mat("brownowl", { surface: "wood", gain: 1.02, glow: 0.16, grain: 0.06 }), kit.mat("greyowl", { surface: "rock", gain: 1, glow: 0.18, grain: 0.06 }), kit.mat("cream", { surface: "wall", gain: 0.95, glow: 0.24, grain: 0.05 })];
  const gold = kit.mat("eyeshine", { surface: "light", gain: 1.15, glow: 0.4, grain: 0, soft: true });
  const ember = kit.mat("embereye", { surface: "cloth", gain: 1.4, glow: 0.5, grain: 0, soft: true });
  const jade = kit.mat("jade", { surface: "grass", gain: 1.6, glow: 0.62, grain: 0, soft: true });
  const cap = kit.mat("cap", { surface: "water", gain: 0.72, grain: 0.05 });
  const shine = kit.mat("capshine", { surface: "water", gain: 1.35, glow: 0.84, grain: 0.02, soft: true });
  kit.mat("cloth", { gain: 0.8, grain: 0.04 });
  const den = kit.mat("den", { surface: "light", gain: 0.55, glow: 0.5, grain: 0.03, group: 1 });
  const moon = kit.mat("moon", { surface: "snow", gain: 0.92, glow: 0.8, grain: 0, soft: true });

  // ── the Moon, behind the trees ──
  const M: Vec3 = [0.2, 1.86, -2.2];
  scene.add(tipped(cylinder(M[0], M[1], M[2], 1.02, 0.03), M, [1, 0, 0], Math.PI / 2), (x, y, z) => (z < M[2] ? null : { mat: moon, tone: [[-0.3, 0.25, 0.2], [0.28, -0.2, 0.26], [-0.12, -0.42, 0.13], [0.42, 0.34, 0.12], [-0.55, -0.1, 0.12]].some(([a, b, r]) => flat(x - M[0] - a, y - M[1] - b) < r) ? 0.86 : 1 }), { shadow: false });

  // ── the ground ──
  const lie = (x: number, z: number) => 0.1 * noise(x * 0.8, 3, z * 0.9) + 0.035 * noise(x * 2.4, 5, z * 2.4) + 0.1 * clamp(-z - 0.3, 0, 1);
  const floor = kit.slab({ w: W, d: D, deep: 0.42, hill: lie, paint: (x, z) => ({ mat: moss, tone: 0.86 + 0.16 * noise(x * 3, 1, z * 3) + (flat(x / 1.1 + 0.1, (z - 0.3) / 0.42) < 1 ? -0.16 : 0) }), side: (x, y, z, below) => (below < 0.07 + 0.03 * noise(x * 6, 0, z * 6) ? { mat: moss, tone: 0.7 } : { mat: bark, tone: 0.55 + 0.2 * noise(x * 3, y * 7, z * 3) }) });

  // ── the trees ──
  interface Tree { x: number; z: number; r: number; h: number; mat: number; holes?: { y: number; a: number; r: number; tall: number }[]; lean?: number }
  const trees: Tree[] = [
    { x: -1.72, z: -0.25, r: 0.44, h: 3.2, mat: bark, lean: 0.05, holes: [{ y: 0.94, a: 0.12, r: 0.24, tall: 0.3 }, { y: 2.02, a: 0.3, r: 0.19, tall: 0.22 }] },
    { x: 1.62, z: -0.3, r: 0.42, h: 3.2, mat: bark, lean: -0.06, holes: [{ y: 1.98, a: -0.25, r: 0.21, tall: 0.26 }, { y: 0.56, a: -0.05, r: 0.17, tall: 0.22 }] },
    { x: -0.98, z: -0.9, r: 0.2, h: 3.1, mat: pale, lean: 0.03 },
    { x: 1.02, z: -0.95, r: 0.14, h: 3.1, mat: pale, lean: 0.03 },
    { x: 2.5, z: -0.85, r: 0.19, h: 3, mat: pale, lean: 0.02 },
    { x: -2.55, z: -0.8, r: 0.17, h: 3, mat: pale, lean: -0.02 },
  ];
  for (const [k, t] of trees.entries()) {
    const base = floor(t.x, t.z) - 0.05;
    const mid = (y: number): [number, number] => [t.x + (t.lean ?? 0) * y + 0.05 * Math.sin(y * 1.7 + k), t.z + 0.04 * Math.sin(y * 1.3 + k * 2)];
    const holes = (t.holes ?? []).map((h) => { const [cx, cz] = mid(h.y); return ellipsoid(cx + Math.sin(h.a) * t.r * 0.9, h.y, cz + Math.cos(h.a) * t.r * 0.9, h.r, h.tall, 0.36); });
    const rims = (t.holes ?? []).map((h) => { const [cx, cz] = mid(h.y); return { ...h, cx: cx + Math.sin(h.a) * t.r * 0.95, cz: cz + Math.cos(h.a) * t.r * 0.95 }; });
    const stem = (x: number, y: number, z: number) => {
      const [cx, cz] = mid(y);
      const a = Math.atan2(z - cz, x - cx);
      const flare = Math.exp(-(y - base) * 3.4);
      const groove = Math.abs(Math.sin(a * 6.5 + 1.4 * noise(x * 1.1, y * 0.8, z * 1.1 + k)));
      return (flat(x - cx, z - cz) - t.r * (1 + 0.75 * flare * (1 + 0.5 * Math.cos(a * 5 + k * 1.7))) + (t.mat === bark ? 0.035 * (1 - groove) : 0)) * 0.72;
    };
    const lips = rims.map((h) => tipped(shape((x, y, z) => Math.abs(length((x - h.cx) / (h.r + 0.04), (y - h.y) / (h.tall + 0.04), 0) - 1) * h.r * 0.9 + Math.max(0, Math.abs(z - h.cz) - 0.05) - 0.045, [h.cx, h.y, h.cz], h.tall + 0.16), [h.cx, h.y, h.cz], [0, 1, 0], h.a));
    const whole = shape((x, y, z) => Math.max(melted(0.05, shape(stem, [t.x, t.h / 2, t.z], 9), ...lips).dist(x, y, z), base - y, y - t.h, ...holes.map((h) => -h.dist(x, y, z))), [t.x + (t.lean ?? 0) * 1.6, t.h / 2, t.z], t.h / 2 + 0.6);
    scene.add(remembered(whole, 0.03), (x, y, z, nx, _ny, nz) => {
      if (nz < -0.4) return null;
      const [cx, cz] = mid(y);
      if (holes.some((h) => h.dist(x, y, z) < 0.03) && flat(x - cx, z - cz) < t.r * 0.93) return { mat: den, tone: 0.8 };
      const a = Math.atan2(z - cz, x - cx);
      if (t.mat === pale) return Math.abs(noise(x * 2 + k * 5, y * 13, z * 2)) > 0.62 ? { mat: bark, tone: 0.6 } : { mat: pale, tone: 0.92 + 0.1 * noise(a * 3, y * 2, k) };
      const groove = Math.abs(Math.sin(a * 6.5 + 1.4 * noise(x * 1.1, y * 0.8, z * 1.1 + k)));
      return nx < 0.1 && noise(x * 3, y * 2.2, z * 3) > 0.35 - 0.5 * Math.exp(-y * 1.4) ? { mat: moss, tone: 0.8 } : { mat: bark, tone: 0.62 + 0.5 * groove };
    });
    for (const h of rims) scene.lamp([h.cx - Math.sin(h.a) * 0.12, h.y + h.tall * 0.55, h.cz - 0.05], { reach: 0.75, power: 0.55, group: 1 });
  }
  const limb = (points: Vec3[], r: number) => scene.add(uneven(together(...points.slice(1).map((b, i) => capsule(points[i], b, r * (1 - 0.28 * i / points.length)))), 0.02, 5, 3), (x, y, z, _nx, ny) => (ny > 0.55 && noise(x * 5, 1, z * 5) > -0.1 ? { mat: moss, tone: 0.95 } : { mat: bark, tone: 0.8 + 0.2 * noise(x * 3, y * 8, z * 3) }));
  const BRANCH: Vec3[] = [[-1.4, 1.5, 0], [-0.95, 1.6, 0.22], [-0.42, 1.58, 0.34], [0.12, 1.66, 0.38]];
  const ARM: Vec3[] = [[1.36, 1.12, 0], [0.92, 1.16, 0.28], [0.44, 1.1, 0.42], [0.08, 1.15, 0.46]];
  const HIGH: Vec3[] = [[-1.5, 2.5, -0.1], [-0.75, 2.6, 0.12], [0.1, 2.52, 0.2], [0.8, 2.58, 0.1], [1.5, 2.55, -0.1]];
  limb(BRANCH, 0.075);
  limb(ARM, 0.08);
  limb(HIGH, 0.06);
  for (const [a, b, r] of [[[-1.5, 2.3, -0.2], [-2.5, 2.7, 0], 0.09], [[1.5, 2.2, -0.2], [2.45, 2.75, 0], 0.09], [[0.12, 1.66, 0.38], [0.34, 1.86, 0.4], 0.03]] as [Vec3, Vec3, number][]) scene.add(pole(a, b, r, r * 0.5), { mat: bark, tone: 0.8 });

  // A dark hedge along the back, full of somebody.
  const hedge = Array.from({ length: 13 }, (_, i) => ellipsoid(mix(-W + 0.2, W - 0.2, i / 12), 0.32 + 0.1 * shadeOf(i, 7), -0.72, 0.34, 0.36 + 0.14 * shadeOf(i, 8), 0.28));
  scene.add(remembered(uneven(melted(0.08, ...hedge), 0.09, 7, 11), 0.035), (x, y, z, _nx, ny, nz) => (nz < -0.3 ? null : { mat: crown, tone: 0.56 + 0.24 * ny + 0.14 * noise(x * 8, y * 8, z * 8) }));

  // The crowns close above it all, with leaves hanging into the picture.
  const puffs = Array.from({ length: 30 }, (_, i) => { const x = mix(-W - 0.05, W + 0.05, (i % 15) / 14); const front = i >= 15; return ellipsoid(x + 0.1 * (shadeOf(i, 1) - 0.5), 3 + (front ? -0.02 : 0.16) + 0.16 * shadeOf(i, 2) - 0.045 * x * x * (front ? 0.7 : 1), front ? 0.12 : -0.55, 0.36 + 0.1 * shadeOf(i, 3), 0.3 + 0.08 * shadeOf(i, 4), 0.42); });
  scene.add(remembered(uneven(melted(0.08, ...puffs), 0.11, 6.5, 21), 0.035), (x, y, z, _nx, ny, nz) => (nz < -0.45 || (z < -0.7 && y < 3) ? null : { mat: fract(noise(x * 7, y * 7, z * 7) * 3) < 0.22 ? leaf : crown, tone: 0.75 + 0.32 * ny + 0.16 * noise(x * 8, y * 8, z * 8) }), { sway: () => 0.12 });

  // ── who lives here ──
  const wisp = scene.follower({ home: [0.18, 0.86, 0.72], from: [-2.45, 0.3, 0.66], to: [2.45, 2.45, 0.78], speed: 1.7, strolls: 13 });
  const glows = scene.part({ pivot: [0.18, 0.86, 0.72], move: [0, 0.05, 0], beats: 12, with: { who: wisp } });
  scene.add(sphere(0.18, 0.86, 0.72, 0.045), { mat: gold, tone: 1.2 }, { part: glows, shadow: false });
  for (let k = 0; k < 40; k++) { const [a, r] = [k * 2.4, 0.075 + 0.0036 * k]; scene.disc({ at: [0.18 + Math.cos(a) * r, 0.86 + Math.sin(a) * r, 0.7], faces: [0, 0, 1], r: 0.012 - 0.0001 * k, mat: gold, tone: 0.9, part: glows, light: [1, 1, 0, 0] }); }

  const bars = (mat: number, other: number, step: number) => (x: number, y: number, z: number) => ({ mat: fract(y / step + 0.5 * (Math.round(x / 0.05) % 2)) < 0.32 ? other : mat, tone: 0.95 + 0.08 * noise(x * 20, y * 20, z * 20) });
  /** An owl looks ahead (+z), 0.55 tall. */
  function owl(o: { back: number; front: number; face: number; rim: number; iris: number; flecks?: number; tufts?: boolean; heart?: boolean; chick?: boolean }): Owl {
    const { back, front, face, rim, iris } = o;
    const [wide, tall] = o.chick ? [0.15, 0.15] : [0.142, 0.21];
    const fleck = bars(front, o.flecks ?? front, 0.062);
    const body = new Thing()
      .add(ellipsoid(0, tall, 0, wide, tall, wide * 0.9), (x, y, z) => (z > 0.035 && Math.abs(x) < 0.1 ? fleck(x, y, z) : { mat: back, tone: 0.95 }))
      .add(together(...[-1, 1].map((s) => tipped(ellipsoid(s * wide, tall, -0.01, 0.036, tall * 0.8, 0.092), [s * wide, tall * 1.7, 0], [0, 0, 1], s * 0.12))), (x, y, z) => ({ mat: back, tone: fract(y / 0.056) < 0.35 ? 0.72 : 1.06 + 0.08 * noise(x * 20, y * 20, z * 20) }))
      .add(together(...[-1, 1].flatMap((s) => [-1, 0, 1].map((k) => ellipsoid(s * 0.06 + k * 0.022, 0.012, wide * 0.72 + 0.02, 0.013, 0.014, 0.034)))), brass, { shadow: false });
    const [HW, HH] = o.chick ? [0.145, 0.12] : [0.15, 0.122];
    const head = new Thing().add(melted(0.03, ellipsoid(0, HH * 0.9, 0, HW, HH, 0.12), ...(o.tufts ? [-1, 1].map((s) => tipped(cone(s * 0.1, 0.225, 0.02, 0.05, 0.004, 0.05), [s * 0.1, 0.18, 0], [0, 0, 1], -s * 0.5)) : [])), (x, y, z) => {
      const [u, v] = [Math.abs(x), y - 0.105];
      const d = o.heart ? flat((u - 0.05) / 0.074, (v + 0.01 + (u < 0.03 ? 0.035 : 0)) / 0.09) : flat((u - 0.056) / 0.068, v / 0.072);
      return z < 0.02 || d > 1.16 ? { mat: back, tone: 1 + 0.1 * noise(x * 26, y * 26, z * 26) } : d > 0.94 ? { mat: rim, tone: 0.8 } : { mat: face, tone: 1.02 };
    });
    head.add(tipped(cone(0, 0.075, 0.135, 0.021, 0.003, 0.032), [0, 0.085, 0.13], [1, 0, 0], 2.55), { mat: brass, tone: 0.95 }, { shadow: false });
    const [shut, open] = [new Drawing(0.0135), new Drawing(0.0135)];
    for (const s of [-1, 1]) {
      const e = s * 0.058;
      shut.curve([[e - 0.034, 0.108], [e, 0.094], [e + 0.034, 0.108]], { mat: black, tone: 1 });
      open.spot(e, 0.106, 3.5, { mat: iris, tone: 1 });
      open.spot(e, 0.106, iris === black ? 0 : 1.9, { mat: black, tone: 0.8 });
      open.dot(e + 0.0135, 0.1195, { mat: white, tone: 1.2 });
    }
    const eyes = new Thing();
    shut.put(head, [0, 0, 0.127], { light: [1, 0.9, 0.2, 0.2] });
    open.put(eyes, [0, 0, 0.142], { light: [1, 1, 0, 0] });
    return { body, head, eyes, neck: [0, tall * 1.72, 0.012] };
  }
  const horned = owl({ back: brown, front: tan, face: tan, rim: cream, iris: gold, flecks: brown, tufts: true });
  const barn = owl({ back: tan, front: white, face: white, rim: brown, iris: black, heart: true });
  const snowy = owl({ back: white, front: white, face: white, rim: cream, iris: gold, flecks: grey });
  const little = owl({ back: grey, front: cream, face: cream, rim: grey, iris: ember, flecks: grey });
  const chick = owl({ back: grey, front: cream, face: white, rim: grey, iris: black, chick: true });

  /** An owl on its perch: it looks at the pointer, and opens its eyes when the light comes near. Returns the parts of its head. */
  function perch(o: Owl, at: Vec3, { yaw = 0, size = 1, reach = 0.85, most = 0.72, start = 0, body, near = {} }: { yaw?: number; size?: number; reach?: number; most?: number; start?: number; body?: number; near?: { move?: Vec3 } } = {}): number[] {
    const there = turning([0, 1, 0], yaw);
    const pivot = there(o.neck[0] * size, o.neck[1] * size, o.neck[2] * size).map((v, k) => v + at[k]) as Vec3;
    const front = there(0, 0, 1);
    const how = { pivot, axis: [0, 1, 0] as Vec3, swing: 0.1, beats: 3, start, watch: { front, most } };
    const by = { reach, of: [wisp], at: pivot, ...near };
    const [head, eyes] = [scene.part({ ...how, ...(near.move && { near: by }) }), scene.part({ ...how, near: { ...by, when: "near", stays: 1.4 } })];
    scene.put(o.body, at, { yaw, size, ...(body !== undefined && { part: body }) });
    scene.put(o.head, pivot, { yaw, size, part: head });
    scene.put(o.eyes, pivot, { yaw, size, part: eyes });
    return [head, eyes];
  }
  const each = <T>(parts: number[], what: (part: number) => T) => parts.map(what);

  const H: Vec3 = [0.44, 1.2, 0.4];
  const hornedHead = perch(horned, H, { size: 1.36, yaw: -0.12, reach: 1 });
  const B: Vec3 = [-1.64, 0.5, 0.1];
  const barnHead = perch(barn, B, { size: 1.04, yaw: 0.15 });
  const littleHead = perch(little, [-1.5, 1.66, 0.06], { size: 0.76, yaw: 0.25, near: { move: [0.02, 0, 0.12] }, start: 2 });
  perch(little, [1.4, 1.55, 0.06], { size: 0.9, yaw: -0.2, near: { move: [-0.02, 0, 0.1] }, start: 4 });
  // The snowy owl on a stump.
  const S: Vec3 = [-0.62, floor(-0.62, 0.55) + 0.3, 0.55];
  scene.add(uneven(together(cylinder(S[0], S[1] - 0.17, S[2], 0.2, 0.16, 0.02), cone(S[0], S[1] - 0.3, S[2], 0.29, 0.2, 0.09)), 0.02, 7, 4), (x, _y, z, _nx, ny) => (ny > 0.6 ? { mat: tan, tone: fract(flat(x - S[0], z - S[2]) / 0.05) < 0.3 ? 0.62 : 0.9 } : { mat: bark, tone: 0.75 + 0.4 * Math.abs(Math.sin(Math.atan2(z - S[2], x - S[0]) * 7)) }));
  const snowyHead = perch(snowy, S, { size: 1.12, yaw: 0.1, reach: 0.9, start: 1 });
  // Three chicks in a row on their branch.
  const chicks = [[-0.98, 1.67, 0.22], [-0.66, 1.67, 0.29], [-0.34, 1.66, 0.35]].map((at, i) => {
    const hops = scene.part({ pivot: at as Vec3, axis: [0, 0, 1], swing: 0.05, beats: 6, start: i * 1.4 });
    return { hops, head: perch(chick, at as Vec3, { size: [0.86, 0.78, 0.9][i], yaw: 0.1 * (1 - i), reach: 0.7, body: hops, start: i * 2 }) };
  });
  // One that lives in the ground.
  const G: Vec3 = [1.9, floor(1.9, 0.62), 0.62];
  scene.add(uneven(melted(0.03, ellipsoid(G[0], G[1] - 0.05, G[2] - 0.02, 0.34, 0.16, 0.2)), 0.02, 8, 2), (x, y, z, _nx, ny) => (flat((x - G[0]) / 0.17, (z - G[2] - 0.05) / 0.11) < 1 && ny > 0.4 ? { mat: black, tone: 0.8 } : { mat: ny > 0.5 && noise(x * 8, y, z * 8) > 0 ? moss : bark, tone: 0.8 }));
  const digger = scene.part({ pivot: G, near: { reach: 0.75, of: [wisp], at: [G[0], G[1] + 0.3, G[2]], move: [0, 0.27, 0], stays: 1.5 } });
  scene.put(new Thing().with(little.body).with(little.head, little.neck).with(little.eyes, little.neck), [G[0], G[1] - 0.3, G[2] - 0.02], { size: 0.74, yaw: -0.2, part: digger });

  // An old one that reads by a candle, at the foot of the oak on the right.
  const R: Vec3 = [1.04, floor(1.04, 0.72), 0.72];
  scene.put(kit.mushroom(0.26, 0.2, { cap: "cloth" }), [R[0], R[1], R[2] - 0.05]);
  const elder = owl({ back: grey, front: cream, face: cream, rim: brown, iris: brass, flecks: brown, tufts: true });
  const nods = scene.part({ pivot: [R[0], R[1] + 0.27 + 0.36 * 0.86, R[2] - 0.05], axis: [1, 0, 0], swing: 0.06, beats: 4 });
  scene.put(elder.body, [R[0], R[1] + 0.27, R[2] - 0.05], { size: 0.86 });
  const spectacles = new Drawing(0.0125);
  for (const s of [-1, 1]) spectacles.curve(Array.from({ length: 17 }, (_, i) => [s * 0.058 + 0.05 * Math.cos((i / 16) * Math.PI * 2), 0.104 + 0.05 * Math.sin((i / 16) * Math.PI * 2)]), { mat: brass, tone: 1.2 });
  spectacles.line([[-0.012, 0.108], [0.012, 0.108]], { mat: brass, tone: 1.2 });
  const wise = new Thing().with(elder.head).with(elder.eyes);
  spectacles.put(wise, [0, 0, 0.158], { light: [1, 0.9, 0.2, 0.2] });
  scene.put(wise, [R[0], R[1] + 0.27 + 0.36 * 0.86, R[2] - 0.04], { size: 0.86, part: nods });
  const K: Vec3 = [R[0], R[1] + 0.36, R[2] + 0.17];
  for (const s of [-1, 1]) scene.add(tipped(box(K[0] + s * 0.075, K[1], K[2], 0.075, 0.012, 0.055, 0.004), K, [0, 0, 1], s * 0.24), (_x, _y, _z, _nx, ny) => ({ mat: ny > 0.4 ? white : ember, tone: ny > 0.4 ? 1 : 0.5 }));
  scene.add(tipped(box(K[0], K[1] - 0.012, K[2] + 0.052, 0.15, 0.03, 0.006), K, [1, 0, 0], 0.5), { mat: ember, tone: 0.45 });
  const page = scene.part({ pivot: [K[0], K[1] + 0.012, K[2]], axis: [0, 0, 1] });
  scene.add(tipped(box(K[0] + 0.07, K[1] + 0.022, K[2], 0.068, 0.0135, 0.052), K, [0, 0, 1], 0.24), { mat: white, tone: 1.05 }, { part: page, shadow: false });
  const C: Vec3 = [R[0] + 0.32, floor(R[0] + 0.32, R[2] + 0.1), R[2] + 0.1];
  scene.add(together(cylinder(C[0], C[1] + 0.02, C[2], 0.075, 0.02), cylinder(C[0], C[1] + 0.12, C[2], 0.028, 0.1)), (_x, y) => ({ mat: y > C[1] + 0.045 ? white : brass, tone: 1 }));
  scene.add(melted(0.02, sphere(C[0], C[1] + 0.25, C[2], 0.026), cone(C[0], C[1] + 0.3, C[2], 0.02, 0.003, 0.045)), kit.mat("ember"), { shadow: false });
  scene.lamp([C[0], C[1] + 0.32, C[2] + 0.04], { reach: 1.3, power: 0.9, group: 1, halo: 0.4 });

  // Eyes in the dark that nobody sees until the light is there.
  const dark: [number, number, number, number, number][] = [[-2.36, 0.46, -0.32, 1, 0], [-0.98, 0.5, -0.36, 0.85, 1], [-0.08, 0.42, -0.34, 1.1, 2], [0.62, 0.6, -0.36, 0.8, 0], [2.36, 0.5, -0.32, 1, 1], [-1.02, 2.96, 0.68, 0.95, 2], [0.56, 3.02, 0.68, 1.1, 0], [1.86, 2.86, 0.6, 0.85, 1]];
  for (const [x, y, z, size, k] of dark) {
    const part = scene.part({ pivot: [x, y, z], axis: [0, 0, 1], swing: 0.12, beats: 5, start: k * 2, near: { reach: 0.62, of: [wisp], when: "near", stays: 0.9 } });
    const d = new Drawing(0.0145);
    for (const s of [-1, 1]) { d.spot(s * 0.058 * size, 0, 2.5 * size, { mat: [gold, jade, ember][k], tone: 1.1 }); d.spot(s * 0.058 * size, 0, 1.1 * size, { mat: black, tone: 0.7 }); }
    d.put(scene, [x, y, z], { part, light: [1, 1, 0, 0] });
  }

  // Bats: folded up while they sleep, with their wings out when they are woken.
  const [shutBat, wakeBat] = [["  xx  ", " xxxx ", " xxxx ", " xxxx ", " xxxx ", "  oo  ", " x  x "], ["x         x", "xx  xxx  xx", "xxxxxxxxxxx", "xxxxxxxxxxx", "x xxxxxxx x", "x  xoxox  x", "    x x    "]];
  const bats = [[-0.36, 2.49, 0.24], [0.2, 2.45, 0.28], [0.86, 2.49, 0.18]].map((at, i) => {
    const near = { reach: 0.6, of: [wisp], at: [at[0], at[1] - 0.14, at[2]] as Vec3, stays: 1 };
    const hang = { pivot: at as Vec3, axis: [0, 0, 1] as Vec3, swing: 0.09, beats: 6, start: i * 2.1 };
    const [sleeps, wakes] = [scene.part({ ...hang, near: { ...near, when: "far" } }), scene.part({ ...hang, near: { ...near, when: "near" } })];
    for (const [rows, part] of [[shutBat, sleeps], [wakeBat, wakes]] as [string[], number][]) new Drawing(0.0285).rows(rows, [0, -0.1], { x: { mat: black, tone: 1.7 }, o: { mat: ember, tone: 1.1 } }).put(scene, at as Vec3, { part, light: [1, 0.9, 0, 0] });
    return wakes;
  });
  const flock = burstOf(scene, { speed: 1.5, gravity: -0.12, seconds: 3.4, whole: true }, pictures(["x   x x   x", "xx  xxx  xx", "xxxxxxxxxxx", " xxxxxxxxx ", "  x  x  x  "], { x: brown }, [0, 1, 2, 3, 4].map((k) => ({ at: [-0.3 + 0.34 * k, 2.35 - 0.04 * (k % 2), 0.3] as Vec3, way: [-0.9 + 0.45 * k, 0.24 + 0.16 * (k % 2), 0.5] as Vec3, start: k * 0.12 })), 0.0225));

  // A round window, down in the oak on the right.
  for (let k = -12; k <= 12; k++) for (const [a, b] of [[k * 0.0135, 0], [0, k * 0.0165]]) scene.disc({ at: [1.6 + a, 0.56 + b, 0.14], faces: [0, 0, 1], r: 0.0135, mat: bark, tone: 0.9, light: [1, 0.6, 0, 0] });

  // Mushrooms that shine as the light passes.
  const rings: Vec3[][] = [[[-2.2, 0.2, 0.86], [-2.04, 0.13, 0.98], [-2.38, 0.13, 0.98]], [[0.2, 0.17, 0.86], [0.36, 0.24, 0.72], [0.02, 0.12, 0.96]], [[2.42, 0.22, 0.3], [2.28, 0.13, 0.42]]];
  const lit = rings.map((group) => {
    const at = group[0];
    const part = scene.part({ pivot: [at[0], 0.2, at[2]], near: { reach: 0.62, of: [wisp], when: "near", stays: 1.6 } });
    for (const [x, tall, z] of group) {
      const y = floor(x, z);
      scene.add(pole([x, y - 0.02, z], [x, y + tall, z], 0.024), { mat: cream, tone: 0.9 });
      scene.add(shape((px, py, pz) => Math.max(length(px - x, (py - y - tall) * 1.25, pz - z) - tall * 0.52, y + tall - 0.012 - py) * 0.8, [x, y + tall + 0.05, z], tall * 0.6), { mat: cap, tone: 1 });
      scene.add(shape((px, py, pz) => Math.max(length(px - x, (py - y - tall) * 1.25, pz - z) - tall * 0.52 - 0.014, y + tall - 0.012 - py) * 0.8, [x, y + tall + 0.05, z], tall * 0.6 + 0.02), (px, py, pz) => ({ mat: shine, tone: noise(px * 24, py * 24, pz * 24) > 0.42 ? 1.3 : 0.95 }), { part, shadow: false });
    }
    return part;
  });
  const spores = scene.burst({ at: [0.2, floor(0.2, 0.86) + 0.26, 0.86], count: 40, mat: shine, r: 0.014, speed: 0.55, gravity: -0.12, seconds: 3.4, wide: 0.24, spread: 0.7, way: [0, 1, 0] });

  // Ferns, a hedgehog's leaf heap, fireflies.
  for (const [x, z, size] of [[-2.5, 0.35, 1], [-1.1, -0.45, 0.9], [0.0, -0.35, 0.8], [2.5, 0.0, 1], [-1.36, 0.95, 0.7], [1.5, 0.98, 0.7]] as Vec3[]) {
    const y = floor(x, z);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + x;
      for (let i = 0; i < 13; i++) { const u = i / 12; const [r, h] = [0.3 * u * size, (0.26 * Math.sin(u * 2.3) + 0.02) * size]; scene.disc({ at: [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r * 0.7], faces: [Math.cos(a) * 0.4, 0.5, 0.9], r: 0.026 * (1.15 - u) * size + 0.008, mat: leaf, tone: 1.15 + 0.3 * u, moves: DISC.sway, start: 0.3 * u }); }
    }
  }
  kit.fireflies(26, [2.4, 0.9], [0.4, 1.9]);

  // ── one that flies across the Moon ──
  const flies = scene.part({ pivot: [0.2, 1.8, -1.7], away: true });
  new Drawing(0.027).rows(["   xx               xx   ", " xxxxxx    x x    xxxxxx ", "xxxxxxxxx xxxxx xxxxxxxxx", "x xxxxxxxxxxxxxxxxxxxxx x", "    xxxxxxxxxxxxxxxxx    ", "       xxxxxxxxxxx       ", "          xxxxx          ", "           x x           "], [-0.34, -0.1], { x: { mat: black, tone: 1.1 } }).put(scene, [0.2, 1.8, -1.7], { part: flies, light: [1, 1, 0, 0] });
  const feather = scene.burst({ at: [H[0] + 0.02, H[1] + 0.3, H[2] + 0.2], count: 14, mat: tan, r: 0.022, speed: 0.5, gravity: 0.4, seconds: 3.6, wide: 0.12, spread: 1, way: [0, 0.4, 0.8] });
  const acorns = scene.burst({ at: [-0.2, 2.62, 0.2], count: 16, mat: tan, r: 0.04, speed: 0.3, gravity: 2.6, seconds: 1.9, wide: 1.2, spread: 0.4, way: [0, -0.4, 0.3] });

  // ── what a touch does ──
  scene.spot("Turn the snowy owl's head", [S[0], S[1] + 0.46, S[2]], 0.36, ...each(snowyHead, (p) => act.spin(p, 2.6, 1)));
  scene.spot("Ruffle the horned owl's feathers", [H[0], H[1] + 0.5, H[2]], 0.42, ...each(hornedHead, (p) => act.swing(p, 1.1, { turn: 0.5 })), act.burst(feather, 0.1));
  scene.spot("Let the three chicks hop", [[-0.98, 1.86, 0.26], [-0.34, 1.86, 0.36]], 0.24, ...chicks.flatMap(({ hops, head }, i) => [hops, ...head].flatMap((p) => [act.hop(p, 0.42, 0.13, { after: 0.16 * i }), act.hop(p, 0.42, 0.13, { after: 0.9 + 0.16 * i })])));
  scene.spot("Let the barn owl nod", [B[0], B[1] + 0.34, B[2] + 0.1], 0.32, ...each(barnHead, (p) => act.swing(p, 1.5, { move: [0.07, -0.03, 0] })));
  scene.spot("Call out the little owl", [-1.45, 2.05, 0.15], 0.26, ...each(littleHead, (p) => act.go(p, 1.8, { move: [0.03, 0.02, 0.14] })));
  scene.spot("Turn the old owl's page", [K[0], K[1] + 0.08, K[2] + 0.05], 0.26, act.spin(page, 0.9, 0.5), act.go(page, 1.1, { move: [0, -0.02, -0.004], after: 0.9 }), act.go(nods, 1.4, { turn: 0.2, after: 0.4 }));
  scene.spot("Light or put out the candle", [C[0], C[1] + 0.2, C[2]], 0.2, act.lamps(1));
  scene.spot("Scare up the bats", [[-0.36, 2.34, 0.24], [0.86, 2.34, 0.18]], 0.22, act.burst(flock), ...bats.map((p, i) => act.swing(p, 0.9, { turn: 0.4, after: 0.08 * i })));
  scene.spot("Shake acorns from the branches", [[-2.3, 2.95, 0.3], [2.3, 2.95, 0.3]], 0.3, act.burst(acorns));
  scene.spot("Let the mushrooms puff", [0.2, floor(0.2, 0.86) + 0.2, 0.86], 0.26, act.hop(lit[1], 0.5, 0.04), act.burst(spores));
  scene.spot("Send an owl across the Moon", [M[0] + 0.1, M[1] + 0.1, M[2]], 0.5, act.pass(flies, 3.8, [1.85, 0.16, 0]));
  return scene;
}

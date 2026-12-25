import { burstOf, comes, lightning, upright } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, uneven, without, type Shape, type Vec3 } from "../shapes";

export function madLab(): Scene {
  const scene = new Scene("mad-lab", "Monster lab", { rock: "#7583A0", grass: "#86D957", wall: "#EFE8D0", roof: "#D9793D", wood: "#93613F", water: "#55BCEB", light: "#E8FF96", pine: "#3E6B52", cloth: "#8B57D6", bloom: "#FF94B4", metal: "#9AAAB8", snow: "#FFFFFF" });
  scene.about = "A professor is about to wake somebody large, and a brain in a jar walks to your pointer on six legs.";
  scene.words = "mad scientist laboratory science experiment monster cyclops pyjamas electricity potion chemistry brain skeleton halloween spooky storm mouse rat castle";
  scene.view = { yaw: 0.34, pitch: 0.25, distance: 17, target: [0, 1.0, -0.1] };
  scene.light = "dusk";
  scene.lampColour = "#B9FF8C";
  scene.air.rise[2] = 0.42;
  scene.sky = skyLike("look-crt-green", { stops: ["#17564A", "#218062", "#4FB56C", "#C4F08A"] });
  const kit = new Kit(scene, 1931);
  const [white, black, wood, copper, metal, dark, bone, gold] = [kit.mat("white", { glow: 0.4 }), kit.mat("black"), kit.mat("wood", { gain: 1.2, glow: 0.15 }), kit.mat("copper", { surface: "roof", gain: 1.1, glow: 0.2 }), kit.mat("metal", { glow: 0.15 }), kit.mat("dark"), kit.mat("bone", { surface: "wall", gain: 1.1, glow: 0.45 }), kit.mat("brass", { glow: 0.3 })];
  const [green, acid, blue, pink, purple] = [kit.mat("green", { surface: "grass", gain: 1.05, glow: 0.35 }), kit.mat("acid", { surface: "grass", gain: 1.2, glow: 0.85, soft: true }), kit.mat("blue", { surface: "water", gain: 1.2, glow: 0.85, soft: true }), kit.mat("pink", { surface: "bloom", gain: 1, glow: 0.55 }), kit.mat("purple", { surface: "cloth", gain: 1.15, glow: 0.45 })];
  const stone = kit.mat("stone", { gain: 0.95, glow: 0.12 });
  const glass = kit.mat("glass", { surface: "water", gain: 1.25, glow: 1, soft: true });

  // ── the tower room: flagstones, two walls of large blocks, a tall window ──
  kit.slab({ w: 2.5, d: 1.85, deep: 0.34, paint: (x, z) => {
    const row = Math.floor((z + 9) / 0.42);
    const u = (x + 9 + (row % 2) * 0.29) / 0.58;
    const gap = Math.min(fract(u), 1 - fract(u)) * 0.58 < 0.024 || fract((z + 9) / 0.42) < 0.07;
    return { mat: stone, tone: gap ? 0.42 : 0.78 + 0.24 * fract(Math.sin(row * 7.1 + Math.floor(u) * 13.7) * 437.5) };
  }, side: (x, y, z) => ({ mat: stone, tone: 0.55 + 0.2 * noise(x * 3, y * 6, z * 3) }) });
  const BACK = -1.62;
  const LEFT = -2.28;
  const WIN: Vec3 = [-1.28, 1.36, BACK];
  const arch = (grow: number) => shape((x, y, z) => Math.max(Math.abs(x - WIN[0]) - 0.36 - grow, WIN[1] - 0.62 - grow - y, y > WIN[1] + 0.24 ? flat(x - WIN[0], y - WIN[1] - 0.24) - 0.36 - grow : -9, Math.abs(z - BACK) - 0.3), WIN, 1.1);
  const blocks = (along: number, y: number): Paint => {
    const row = Math.floor((y + 0.4) / 0.24);
    const u = (along + 9 + (row % 2) * 0.24) / 0.48;
    const gap = Math.min(fract(u), 1 - fract(u)) * 0.48 < 0.018 || fract((y + 0.4) / 0.24) < 0.09;
    return { mat: stone, tone: gap ? 0.45 : 0.72 + 0.34 * fract(Math.sin(row * 11.3 + Math.floor(u) * 5.9) * 917.3) };
  };
  // The tops of the walls have crumbled in steps: from where, to where, how high.
  const back = [[-2.38, -1.84, 2.1], [-1.9, -0.66, 2.36], [-0.72, -0.2, 2.1], [-0.26, 1.06, 2.34], [1, 1.62, 2.08], [1.56, 2.38, 1.84]].map(([from, to, h]) => box((from + to) / 2, h / 2, BACK, (to - from) / 2, h / 2, 0.1));
  const left = [[-1.72, -1.1, 2.1], [-1.16, -0.55, 1.84], [-0.61, 0.02, 1.6], [-0.04, 0.42, 1.3]].map(([from, to, h]) => box(LEFT, h / 2, (from + to) / 2, 0.1, h / 2, (to - from) / 2));
  scene.add(without(together(...back), arch(0)), (x, y, z) => (arch(0.09).dist(x, y, BACK) < 0 && Math.abs(z - BACK) < 0.13 ? { mat: bone, tone: 0.72 } : blocks(x, y)));
  scene.add(together(...left), (_x, y, z) => blocks(z, y));
  for (let i = -1; i <= 1; i += 1) scene.add(pole([WIN[0] + i * 0.18, WIN[1] - 0.6, BACK], [WIN[0] + i * 0.18, WIN[1] + (i ? 0.5 : 0.58), BACK], 0.018), dark);
  for (const y of [-0.3, 0.02, 0.3]) scene.add(pole([WIN[0] - 0.34, WIN[1] + y, BACK], [WIN[0] + 0.34, WIN[1] + y, BACK], 0.018), dark);

  // ── the machine: a platform, a slab to lean on, two coils with a ball on top ──
  const M: Vec3 = [0.34, 0.12, -0.72];
  scene.add(together(cylinder(M[0], 0.06, M[2], 0.56, 0.06, 0.015), box(M[0], 0.045, M[2] + 0.56, 0.26, 0.045, 0.1, 0.01)), (x, y, z) => ({ mat: y > 0.1 && flat(x - M[0], z - M[2]) > 0.47 ? (fract(Math.atan2(z - M[2], x - M[0]) * 5.1) < 0.5 ? gold : black) : metal, tone: 0.9 }));
  scene.add(tipped(box(M[0], M[1] + 0.56, M[2] - 0.2, 0.33, 0.62, 0.04, 0.02), [M[0], M[1], M[2] - 0.2], [1, 0, 0], -0.12), (x, y, _z, _nx, _ny, nz) => ({ mat: nz > 0.4 && Math.abs(x - M[0]) > 0.27 ? gold : metal, tone: fract(y / 0.2) < 0.1 ? 0.55 : 0.85 }));
  const COILS: Vec3[] = [[-0.5, 0, -1.2], [1.18, 0, -1.2]];
  for (const [x, , z] of COILS) {
    scene.add(together(cylinder(x, 0.1, z, 0.24, 0.1, 0.02), cylinder(x, 0.86, z, 0.115, 0.68), cylinder(x, 1.55, z, 0.17, 0.02, 0.01)), (_x, y) => (y < 0.21 ? { mat: dark, tone: 1.2 } : { mat: copper, tone: fract(y / 0.085) < 0.4 ? 0.62 : 1.12 }));
    scene.add(sphere(x, 1.74, z, 0.19), { mat: metal, tone: 1.12 });
  }
  scene.add(together(...COILS.map(([x, , z], i) => capsule([x, 0.08, z + 0.2], [M[0] + (i ? 0.42 : -0.42), 0.05, M[2] + 0.12], 0.035))), dark);

  // ── somebody large ──
  const body = scene.part({ pivot: M });
  const arms = scene.part({ pivot: [M[0], M[1] + 0.66, M[2]], axis: [1, 0, 0], near: { reach: 0.55, turn: -0.4, stays: 1 } });
  // A round purple monster in striped pyjamas and a nightcap, with one eye and three teeth.
  const stripe = kit.mat("stripe", { surface: "water", gain: 0.95, glow: 0.35 });
  const pyjamas = (along: number, tone = 1) => ({ mat: fract(along / 0.085) < 0.5 ? stripe : white, tone });
  scene.put(new Thing()
    .add(together(capsule([-0.09, 0.28, 0], [-0.1, 0.1, 0.01], 0.085), capsule([0.09, 0.28, 0], [0.1, 0.1, 0.01], 0.085)), (x) => pyjamas(x, 0.9))
    .add(together(ellipsoid(-0.105, 0.045, 0.05, 0.075, 0.05, 0.11), ellipsoid(0.105, 0.045, 0.05, 0.075, 0.05, 0.11)), purple)
    .add(melted(0.05, ellipsoid(0, 0.44, 0, 0.2, 0.18, 0.14), ellipsoid(0, 0.62, 0, 0.23, 0.12, 0.13)), (x, y, z) => (z > 0.09 && Math.abs(x) < 0.016 && fract(y / 0.11) < 0.3 ? { mat: gold, tone: 1.1 } : pyjamas(x)))
    .add(melted(0.03, ellipsoid(0, 0.84, 0.01, 0.17, 0.15, 0.14), ellipsoid(0, 0.77, 0.07, 0.13, 0.07, 0.09)), (x, y, z) => ({ mat: z > 0.1 && Math.abs(y - 0.765) < 0.014 && Math.abs(x) < 0.09 ? black : purple, tone: 1 }))
    .add(together(...[-1, 1].map((k) => melted(0.01, capsule([k * 0.13, 0.93, 0.01], [k * 0.2, 0.99, 0.01], 0.03), cone(k * 0.215, 1.03, 0.01, 0.028, 0.006, 0.05)))), bone)
    .add(sphere(0, 0.875, 0.115, 0.066), { mat: white, tone: 1.1 }, { shadow: false })
    .add(sphere(0.012, 0.87, 0.168, 0.027), black, { shadow: false })
    .add(together(...[-0.05, 0, 0.05].map((x) => box(x, 0.785, 0.158, 0.013, 0.02, 0.01))), { mat: white, tone: 1.2 }, { shadow: false })
    .add(melted(0.03, ellipsoid(0, 0.965, -0.01, 0.135, 0.06, 0.12), capsule([0, 0.99, -0.01], [0.13, 1.09, -0.02], 0.05), capsule([0.13, 1.09, -0.02], [0.22, 1.0, -0.01], 0.03)), (x, y) => pyjamas(x * 0.4 + y, 1.05))
    .add(sphere(0.235, 0.965, 0, 0.042), { mat: white, tone: 1.1 }), M, { part: body, size: 1.08 });
  scene.add(together(...[-1, 1].map((s) => capsule([M[0] + s * 0.235, M[1] + 0.68, M[2]], [M[0] + s * 0.29, M[1] + 0.42, M[2] + 0.02], 0.068))), (_x, y) => pyjamas(y, 0.95), { part: arms });
  scene.add(together(...[-1, 1].map((s) => melted(0.02, sphere(M[0] + s * 0.295, M[1] + 0.33, M[2] + 0.03, 0.066), capsule([M[0] + s * 0.27, M[1] + 0.31, M[2] + 0.04], [M[0] + s * 0.24, M[1] + 0.28, M[2] + 0.05], 0.024)))), purple, { part: arms });

  // ── the lever, and the professor who may pull it ──
  const L: Vec3 = [-0.62, 0, -0.1];
  scene.add(melted(0.02, box(L[0], 0.24, L[2], 0.2, 0.24, 0.13, 0.02), tipped(box(L[0], 0.5, L[2] - 0.02, 0.2, 0.09, 0.12, 0.02), [L[0], 0.48, L[2]], [1, 0, 0], -0.4)), (x, y, z, _nx, ny, nz) => {
    if (nz > 0.6 && y < 0.42) for (const [u, v, m] of [[-0.1, 0.3, gold], [0.0, 0.3, green], [0.1, 0.3, copper]] as const) if (flat(x - L[0] - u, y - v) < 0.032) return { mat: m, tone: 1.2 };
    if (ny > 0.4 && nz > 0.2 && flat((x - L[0]) * 1, (z - L[2]) * 1.2) < 0.075) return { mat: white, tone: 1.1 };
    return { mat: y > 0.46 ? metal : purple, tone: y < 0.08 ? 0.45 : y > 0.46 ? 1.1 : 0.72 };
  });
  const lever = scene.part({ pivot: [L[0] + 0.25, 0.42, L[2]], axis: [1, 0, 0], near: { reach: 0.34, turn: 0.2, at: [L[0] + 0.27, 0.72, L[2] - 0.12] } });
  scene.add(upright(L[0] + 0.235, 0.42, L[2], 0.07, 0.03), dark);
  scene.add(tipped(together(pole([L[0] + 0.27, 0.42, L[2]], [L[0] + 0.27, 0.86, L[2]], 0.026), sphere(L[0] + 0.27, 0.9, L[2], 0.062)), [L[0] + 0.27, 0.42, L[2]], [1, 0, 0], -0.55), (_x, y) => ({ mat: y > 0.74 ? kit.mat("cloth", { glow: 0.5 }) : metal, tone: 1.15 }), { part: lever });
  const S: Vec3 = [-0.98, 0, 0.3];
  const prof = scene.part({ pivot: S });
  const hair = [-1, 0, 1].flatMap((i) => [sphere(i * 0.055, 0.44, -0.03, 0.045), sphere(i * 0.085, 0.4, -0.02, 0.042)]);
  scene.put(new Thing()
    .add(together(capsule([-0.035, 0.02, 0], [-0.03, 0.12, 0], 0.028), capsule([0.035, 0.02, 0], [0.03, 0.12, 0], 0.028)), dark)
    .add(melted(0.03, cone(0, 0.19, 0, 0.1, 0.055, 0.11), sphere(0, 0.29, 0, 0.055)), (x, y, z) => ({ mat: z > 0.02 && Math.abs(x) < 0.012 + Math.max(0, y - 0.22) * 0.3 ? purple : white, tone: 0.98 }))
    .add(together(capsule([-0.065, 0.28, 0], [-0.15, 0.36, 0.05], 0.025), capsule([0.065, 0.28, 0], [0.16, 0.35, 0.05], 0.025)), white)
    .add(together(sphere(-0.16, 0.375, 0.055, 0.03), sphere(0.17, 0.365, 0.055, 0.03)), copper)
    .add(sphere(0, 0.385, 0.005, 0.066), kit.mat("skin", { surface: "wall", gain: 0.95, glow: 0.5 }))
    .add(uneven(melted(0.02, ...hair, cone(0, 0.485, -0.03, 0.05, 0.006, 0.05), cone(-0.1, 0.46, -0.03, 0.035, 0.005, 0.045), cone(0.1, 0.46, -0.03, 0.035, 0.005, 0.045)), 0.012, 20, 4), { mat: white, tone: 1.1 })
    .add(together(sphere(-0.028, 0.392, 0.06, 0.026), sphere(0.028, 0.392, 0.06, 0.026)), (_x, y) => ({ mat: y > 0.4 ? glass : dark, tone: 1 }), { shadow: false }), S, { yaw: 0.75, size: 1.5, part: prof, looks: 0.9 });

  // ── a bench of glass along the left wall ──
  const BENCH = { x: LEFT + 0.36, z0: -1.3, z1: 0.12 };
  scene.add(together(box(BENCH.x, 0.5, (BENCH.z0 + BENCH.z1) / 2, 0.24, 0.035, 0.74, 0.01), ...[BENCH.z0 + 0.08, BENCH.z1 - 0.02].flatMap((z) => [-0.18, 0.18].map((x) => box(BENCH.x + x, 0.24, z, 0.03, 0.24, 0.03)))), (_x, y, z) => ({ mat: wood, tone: y > 0.46 ? 0.9 + 0.1 * noise(1, 2, z * 9) : 0.7 }));
  const flask = (t: Thing, at: Vec3, r: number, liquid: number, o: { tall?: number } = {}) => {
    const tall = o.tall ?? 0;
    const round: Shape = tall ? cylinder(at[0], at[1] + tall / 2, at[2], r, tall / 2, r * 0.4) : melted(0.02, sphere(at[0], at[1] + r, at[2], r), cone(at[0], at[1] + r * 0.7, at[2], r * 1.05, r * 0.7, r * 0.7));
    const up = tall || r * 1.7;
    t.add(round, (_x, y) => ({ mat: liquid, tone: y > at[1] + up * 0.72 ? 0.7 : 1 }), { shadow: false });
    if (!tall) t.add(together(cylinder(at[0], at[1] + r * 2.1, at[2], r * 0.34, r * 0.6), cylinder(at[0], at[1] + r * 2.7, at[2], r * 0.46, 0.012, 0.01)), { mat: metal, tone: 1.15 });
    else t.add(cylinder(at[0], at[1] + tall + 0.012, at[2], r * 0.8, 0.024), wood);
    return t;
  };
  const still = new Thing();
  flask(still, [BENCH.x, 0.535, -1.1], 0.115, blue);
  flask(still, [BENCH.x + 0.06, 0.535, -0.78], 0.055, purple, { tall: 0.22 });
  flask(still, [BENCH.x + 0.02, 0.535, -0.5], 0.125, acid);
  flask(still, [BENCH.x + 0.1, 0.535, 0.02], 0.05, pink, { tall: 0.18 });
  scene.put(still, [0, 0, 0]);
  scene.put(kit.bubbles(10, 0.09), [BENCH.x + 0.02, 0.72, -0.5]);
  const POUR: Vec3 = [BENCH.x + 0.02, 0.535, -0.2];
  const pour = scene.part({ pivot: [POUR[0], POUR[1] + 0.12, POUR[2]], axis: [1, 0, 0] });
  scene.put(flask(new Thing(), POUR, 0.095, pink), [0, 0, 0], { part: pour });
  scene.add(together(...[0.2, 0.75, 1.3].map((z, i) => box(LEFT + 0.2, 1.25, -1.45 + z, 0.1, 0.03, i === 1 ? 0.24 : 0.24))), wood);
  for (let i = 0; i < 9; i += 1) {
    const [z, h] = [-1.42 + i * 0.165, kit.between(0.12, 0.24)];
    scene.add(box(LEFT + 0.2, 1.28 + h / 2, z, 0.07, h / 2, 0.045, 0.01), (_x, y) => ({ mat: [purple, copper, green, bone, pink][i % 5], tone: Math.abs(y - 1.28 - h * 0.7) < 0.02 ? 0.5 : 0.85 }));
  }

  // ── a brain that is still thinking, in a jar that walks on six legs ──
  const J: Vec3 = [1.46, 0, 0.78];
  const [LOOK, TALL] = [-0.1, 1.3];
  const round = (r: number, y: number, a: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];
  const jar = new Thing()
    .add(together(cylinder(0, 0.2, 0, 0.18, 0.026, 0.01), cylinder(0, 0.7, 0, 0.17, 0.026, 0.01), sphere(0, 0.735, 0, 0.034)), gold)
    .add(together(...[-1, 1].map((s) => capsule([s * 0.035, 0.38, -0.03], [s * 0.09, 0.24, -0.04], 0.0135))), copper);
  // Glass is what shines on it at the sides: in front it would hide the face.
  for (const [a, from, to] of [[-1.25, 0, 18], [-1.02, 9, 16], [1.25, 0, 18], [1.02, 2, 6]]) for (let k = from; k < to; k += 1) jar.disc({ at: round(0.168, 0.24 + k * 0.026, a), faces: round(1, 0, a), r: 0.0185, mat: glass, light: [1, 1, 0, 0] });
  const { who: walker } = comes(scene, jar, J, { yaw: LOOK, size: TALL, hops: [0.018, 0.24], from: [-1.95, 0, 1.47], to: [2.1, 0, 1.5], speed: 1.5, strolls: 12 });
  // Three legs step while the other three stand.
  for (const k of [0, 1]) {
    const legs = [0, 1, 2].map((i) => ((i * 2 + k + 0.5) * Math.PI) / 3).map((a) => together(capsule(round(0.12, 0.185, a), round(0.215, 0.26, a), 0.0195), capsule(round(0.215, 0.26, a), round(0.262, 0.016, a), 0.0175)));
    scene.put(new Thing().add(together(...legs), copper), J, { yaw: LOOK, size: TALL, part: scene.part({ pivot: J, swing: k ? 0.24 : -0.24, with: { who: walker, pace: (Math.PI * 2) / 0.48 } }) });
  }
  const brain = scene.part({ pivot: [J[0], 0.44 * TALL, J[2]], move: [0, 0.012, 0], beats: 5, with: { who: walker } });
  scene.put(
    new Thing()
      .add(without(uneven(melted(0.016, ellipsoid(-0.056, 0.47, -0.01, 0.08, 0.098, 0.115), ellipsoid(0.056, 0.47, -0.01, 0.08, 0.098, 0.115), ellipsoid(0, 0.37, -0.04, 0.04, 0.045, 0.05)), 0.018, 15, 5), box(0, 0.58, 0, 0.0085, 0.065, 0.18)), (x, y, z) => ({ mat: pink, tone: fract(6 * noise(x * 13, y * 13, z * 13)) < 0.28 ? 0.62 : 1.05 }), { shadow: false })
      .add(together(...[-1, 1].map((s) => sphere(s * 0.055, 0.455, 0.095, 0.038))), white, { shadow: false })
      .add(together(...[-1, 1].map((s) => sphere(s * 0.058, 0.455, 0.125, 0.019))), black, { shadow: false }),
    J,
    { yaw: LOOK, size: TALL, part: brain, looks: 0.8 }
  );

  // ── a cupboard with somebody in it ──
  const C: Vec3 = [1.98, 0, -1.2];
  scene.add(without(box(C[0], 0.72, C[2], 0.34, 0.72, 0.22, 0.02), box(C[0], 0.72, C[2] + 0.1, 0.28, 0.64, 0.26)), (x, _y, z) => ({ mat: z < C[2] - 0.12 && Math.abs(x - C[0]) < 0.3 ? purple : wood, tone: 0.8 }));
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - C[0]) - 0.4, y - 1.62 + Math.abs(x - C[0]) * 0.35, 1.44 - y, Math.abs(z - C[2]) - 0.26) * 0.85, [C[0], 1.5, C[2]], 0.5), { mat: wood, tone: 0.9 });
  const HINGE: Vec3 = [C[0] + 0.32, 0.72, C[2] + 0.24];
  const door = scene.part({ pivot: HINGE, near: { reach: 0.42, turn: 0.35, stays: 0.8, at: [C[0], 0.75, C[2] + 0.24] } });
  scene.add(box(C[0], 0.72, C[2] + 0.24, 0.32, 0.69, 0.03, 0.01), (x, y) => ({ mat: Math.abs(x - C[0]) < 0.07 && Math.abs(y - 1.05) < 0.07 && Math.abs(x - C[0]) < 1.12 - y ? black : wood, tone: Math.abs(Math.abs(x - C[0]) - 0.2) < 0.016 || Math.abs(Math.abs(y - 0.72) - 0.5) < 0.016 ? 0.55 : 0.98 }), { part: door });
  scene.add(sphere(C[0] - 0.25, 0.72, C[2] + 0.28, 0.035), gold, { part: door });
  const bones = scene.part({ pivot: [C[0], 0.1, C[2]] });
  const BONES: Vec3 = [C[0], 0.09, C[2] + 0.04];
  const ivory = kit.mat("ivory", { surface: "wall", gain: 1.2, glow: 0.8 });
  scene.put(new Thing()
    .add(melted(0.02, sphere(0, 0.86, 0, 0.1), box(0, 0.76, 0.03, 0.055, 0.04, 0.05, 0.015)), ivory)
    .add(together(sphere(-0.04, 0.85, 0.075, 0.032), sphere(0.04, 0.85, 0.075, 0.032), sphere(0, 0.805, 0.09, 0.014), box(0, 0.75, 0.085, 0.045, 0.006, 0.01)), black, { shadow: false })
    .add(together(pole([0, 0.3, 0], [0, 0.74, 0], 0.024), ...[0.5, 0.57, 0.64].map((y, i) => tipped(ring(0, y, 0, 0.085 + i * 0.01, 0.016), [0, y, 0], [1, 0, 0], 0.1)), capsule([-0.14, 0.69, 0], [0.14, 0.69, 0], 0.022), ellipsoid(0, 0.33, 0, 0.085, 0.05, 0.05)), ivory)
    .add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.05, 0.32, 0], [s * 0.065, 0.02, 0], 0.022), sphere(s * 0.06, 0.17, 0, 0.03)]), capsule([0.14, 0.69, 0], [0.18, 0.5, 0.02], 0.019), capsule([0.18, 0.5, 0.02], [0.16, 0.32, 0.05], 0.018), capsule([-0.14, 0.69, 0], [-0.21, 0.82, 0.05], 0.019), capsule([-0.21, 0.82, 0.05], [-0.17, 1.0, 0.08], 0.018), sphere(-0.165, 1.03, 0.08, 0.035)), ivory), BONES, { part: bones, size: 1.12 });

  // ── a mouse who makes the electricity ──
  const W: Vec3 = [-1.5, 0.52, 1.1];
  scene.put(kit.crate(0.36), [W[0], 0, W[2]], { yaw: 0.12 });
  scene.add(pole([W[0], 0.36, W[2] - 0.12], [W[0], W[1] + 0.1, W[2] - 0.12], 0.024), metal);
  const HUB: Vec3 = [W[0], W[1] + 0.1, W[2]];
  const wheel = scene.part({ pivot: HUB, axis: [0, 0, 1], turns: -9, near: { reach: 0.36, wakes: true } });
  scene.add(tipped(shape((x, y, z) => {
    const [d, a] = [flat(x - HUB[0], z - HUB[2]), Math.atan2(z - HUB[2], x - HUB[0])];
    const rim = Math.max(Math.abs(d - 0.235) - 0.018, Math.abs(y - HUB[1]) - 0.075);
    const spoke = Math.max(Math.abs(Math.sin(a * 2)) * d * 0.5 - 0.018, d - 0.24, Math.abs(y - HUB[1] + 0.06) - 0.016);
    return Math.min(rim, spoke) * 0.75;
  }, HUB, 0.27), HUB, [1, 0, 0], Math.PI / 2), (x, y) => ({ mat: fract(Math.atan2(y - HUB[1], x - HUB[0]) * 1.91) < 0.5 ? copper : gold, tone: 1.05 }), { part: wheel });
  const mouse = scene.part({ pivot: [HUB[0], HUB[1] - 0.14, HUB[2]] });
  scene.add(melted(0.015, ellipsoid(HUB[0], HUB[1] - 0.13, HUB[2] + 0.02, 0.1, 0.06, 0.055), sphere(HUB[0] + 0.1, HUB[1] - 0.1, HUB[2] + 0.02, 0.046), cone(HUB[0] + 0.16, HUB[1] - 0.115, HUB[2] + 0.02, 0.012, 0.012, 0.012)), { mat: white, tone: 0.95 }, { part: mouse });
  scene.add(together(sphere(HUB[0] + 0.075, HUB[1] - 0.045, HUB[2] + 0.055, 0.03), sphere(HUB[0] + 0.075, HUB[1] - 0.045, HUB[2] - 0.015, 0.03), sphere(HUB[0] + 0.155, HUB[1] - 0.105, HUB[2] + 0.02, 0.014), capsule([HUB[0] - 0.09, HUB[1] - 0.13, HUB[2] + 0.02], [HUB[0] - 0.19, HUB[1] - 0.07, HUB[2] + 0.05], 0.013)), pink, { part: mouse });
  scene.add(sphere(HUB[0] + 0.125, HUB[1] - 0.085, HUB[2] + 0.06, 0.013), black, { part: mouse, shadow: false });
  const BULB: Vec3 = [-0.98, 0.42, 1.2];
  scene.add(together(cylinder(BULB[0], 0.1, BULB[2], 0.13, 0.1, 0.02), cylinder(BULB[0], 0.26, BULB[2], 0.05, 0.08), capsule([W[0] + 0.1, 0.03, W[2] + 0.1], [BULB[0], 0.03, BULB[2]], 0.025)), (_x, y) => ({ mat: y > 0.2 ? gold : dark, tone: 1 }));
  scene.add(sphere(...BULB, 0.095), { mat: kit.mat("bulb", { surface: "snow", gain: 0.8, glow: 0.25 }), tone: 0.8 });

  // ── a barrel that isn't empty ──
  const T: Vec3 = [2.1, 0, -0.12];
  scene.put(kit.barrel(0.46), T, { size: 1 });
  scene.add(cylinder(T[0], 0.452, T[2], 0.15, 0.012), { mat: acid, tone: 0.9 });
  const arm = scene.part({ pivot: [T[0], 0.2, T[2]], axis: [0, 0, 1], shown: [0, 0.62, 0], near: { reach: 0.36, move: [0, 0.24, 0], stays: 1, at: [T[0], 0.42, T[2]] } });
  const bend = (u: number): Vec3 => [T[0] + 0.07 * Math.sin(u * 5.2) * (0.4 + u), -0.26 + u * 0.66, T[2] + 0.04 * Math.sin(u * 4)];
  scene.add(melted(0.03, ...Array.from({ length: 12 }, (_, i) => capsule(bend(i / 12), bend((i + 1) / 12), 0.088 * (1 - i / 17)))), (x, y, z, _nx, _ny, nz) => ({ mat: nz > 0.55 && flat(x - bend((y + 0.26) / 0.66)[0], fract(y / 0.09) * 0.09 - 0.045) < 0.028 ? pink : purple, tone: z > T[2] ? 1.1 : 0.85 }), { part: arm, shadow: false });

  // ── a skull on a pile of books, between two candles ──
  const K: Vec3 = [0.36, 0, 1.12];
  [[0.2, 0.045, purple, 0.1], [0.18, 0.04, copper, -0.25], [0.15, 0.035, green, 0.2]].reduce((y, [w, h, m, yaw]) => { scene.put(new Thing().add(box(0, h, 0, w, h, w * 0.72, 0.012), (x, _y, _z, nx, ny) => ({ mat: Math.abs(ny) < 0.5 && (nx > 0.5 || x > -w * 0.8) ? bone : m, tone: 0.95 })), [K[0], y, K[2]], { yaw }); return y + h * 2; }, 0);
  const skull = scene.part({ pivot: [K[0], 0.24, K[2]] });
  const jaw = scene.part({ pivot: [K[0], 0.24, K[2]] });
  for (const part of [skull, jaw]) scene.watches(part, [K[0], 0, K[2]], 0, 0.9);
  scene.add(melted(0.03, sphere(K[0], 0.41, K[2], 0.125), box(K[0], 0.315, K[2] + 0.05, 0.075, 0.03, 0.06, 0.015)), bone, { part: skull });
  scene.add(together(sphere(K[0] - 0.05, 0.4, K[2] + 0.1, 0.04), sphere(K[0] + 0.05, 0.4, K[2] + 0.1, 0.04), sphere(K[0], 0.345, K[2] + 0.115, 0.017)), black, { part: skull, shadow: false });
  scene.add(melted(0.015, box(K[0], 0.258, K[2] + 0.04, 0.07, 0.02, 0.065, 0.014)), (x) => ({ mat: bone, tone: fract(x / 0.032) < 0.25 ? 0.6 : 1 }), { part: jaw });
  for (const [x, h] of [[-0.3, 0.2], [0.32, 0.28]]) {
    scene.add(together(cylinder(K[0] + x, h / 2, K[2] - 0.02, 0.055, h / 2, 0.02), sphere(K[0] + x + 0.045, h * 0.7, K[2] + 0.01, 0.022)), bone);
    scene.put(kit.flames(0.11, 0.028, { count: 12, sparks: 0 }), [K[0] + x, h + 0.02, K[2] - 0.02]);
  }
  scene.lamp([K[0], 0.45, K[2] + 0.2], { reach: 0.95, power: 0.6, group: 1, halo: 0.4 });

  // ── what the light comes from ──
  scene.lamp([M[0], 1.7, M[2] + 0.45], { reach: 3.2, power: 1.5, halo: 0 });
  scene.lamp([BENCH.x + 0.4, 0.85, -0.5], { reach: 1.1, power: 0.6, halo: 0.3 });
  scene.lamp([J[0], 0.72, J[2] + 0.1], { reach: 0.9, power: 0.6, halo: 0.45 });
    const LAMP: Vec3 = [M[0], 1.98, M[2] + 0.1];
  scene.add(together(cone(LAMP[0], LAMP[1], LAMP[2], 0.3, 0.07, 0.1), cylinder(LAMP[0], LAMP[1] + 0.13, LAMP[2], 0.06, 0.05), pole([LAMP[0], LAMP[1] + 0.15, LAMP[2]], [LAMP[0], LAMP[1] + 0.15, BACK], 0.026)), { mat: metal, tone: 0.9 }, { shadow: false });
  scene.add(ellipsoid(LAMP[0], LAMP[1] - 0.09, LAMP[2], 0.22, 0.05, 0.22), kit.mat("lit"), { shadow: false });

  // ── what flies when something is touched ──
  const HEAD: Vec3 = [M[0], M[1] + 1.05, M[2] + 0.05];
  const bolts = COILS.map(([x, , z], i) => lightning(kit, [x, 1.74, z + 0.12], [HEAD[0] + (i ? 0.16 : -0.16), HEAD[1] - 0.2, HEAD[2] + 0.1], { seed: 3 + i * 4, r: 0.042 }));
  const storm = lightning(kit, [WIN[0] + 0.12, 3.5, BACK - 0.3], [WIN[0] - 0.05, 0.9, BACK - 0.3], { seed: 6, r: 0.06 });
  const mixed = scene.burst({ at: [BENCH.x + 0.06, 0.88, -0.45], count: 90, mat: [acid, pink, purple, blue], r: 0.07, speed: 0.75, gravity: -0.35, seconds: 2.4, spread: 0.6, wide: 0.06, way: [0.25, 1, 0.2] });
  const thoughts = scene.burst({ who: walker, at: [J[0], 0.6, J[2] + 0.05], count: 26, mat: glass, r: 0.024, speed: 0.12, gravity: -0.14, seconds: 1.6, spread: 0.5, wide: 0.12, way: [0, 1, 0] });
  const shining = burstOf(scene, { speed: 0.02, gravity: 0, seconds: 4.4 }, Array.from({ length: 90 }, (_, i) => {
    const [a, b] = [i * 2.39996, Math.acos(1 - (2 * (i + 0.5)) / 90)];
    const way: Vec3 = [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)];
    return { at: [BULB[0] + way[0] * 0.1, BULB[1] + way[1] * 0.1, BULB[2] + way[2] * 0.1] as Vec3, faces: way, r: 0.05, mat: kit.mat("lit"), start: 0.4 * ((i * 0.618) % 1), light: [1, 1, 0, 0] as [number, number, number, number] };
  }));
  const HA = ["1010010", "1010101", "1110111", "1010101", "1010101"];
  const laugh = burstOf(scene, { speed: 0.02, gravity: -0.3, seconds: 1.9 }, [[-0.42, 0.98, 0], [-0.02, 1.1, 0.8]].flatMap(([x, y, start]) => HA.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [S[0] + x + i * 0.045, S[1] + y - j * 0.045, S[2] + 0.1] as Vec3, faces: [0.33, 0.1, 1] as Vec3, r: 0.032, mat: kit.mat("lit"), start }] : [])))));

  // ── touches ──
  const steps = [0, 0.5, 1, 1.5].map((t) => 3.1 + t);
  scene.spot("Pull the large lever", [L[0] + 0.27, 0.72, L[2] - 0.12], 0.24, act.go(lever, 2.6, { turn: 1.15 }), act.burst(storm, 0.9), ...[1.2, 1.9, 2.6].map((t) => act.burst(bolts[0], t)), ...[1.5, 2.2].map((t) => act.burst(bolts[1], t)), act.swing(body, 1.6, { turn: 0.12, after: 1.2 }), act.go(body, 6, { move: [0, 0, 0.42], after: 2.6 }), act.go(arms, 6, { move: [0, 0, 0.42], turn: -1.45, after: 2.6 }), ...steps.slice(0, 2).map((t) => act.hop(body, 0.45, 0.05, { after: t })), act.hop(prof, 0.5, 0.18, { after: 2.8 }), act.hop(prof, 0.5, 0.18, { after: 3.4 }));
  scene.spot("Make the professor laugh", [S[0], 0.45, S[2]], 0.3, ...[0, 0.42, 0.84].map((t) => act.hop(prof, 0.4, 0.09, { after: t })), act.swing(prof, 1.6, { turn: 0.25 }), act.burst(laugh, 0.1));
  scene.spot("Tickle the brain in the jar", { who: walker, at: [J[0], 0.58, J[2]] }, 0.32, act.swing(brain, 1.8, { turn: 0.5 }), act.hop(brain, 0.6, 0.07), act.hop(brain, 0.6, 0.05, { after: 0.7 }), act.burst(thoughts));
  scene.spot("Mix two potions", [BENCH.x + 0.05, 0.7, -0.35], 0.26, act.go(pour, 3.2, { turn: -1.25, move: [0, 0.3, -0.06] }), act.burst(mixed, 1.5));
  scene.spot("Run the mouse in its wheel", [HUB[0], HUB[1], HUB[2]], 0.27, act.spin(wheel, 4.6, -5), ...[0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((t) => act.hop(mouse, 0.45, 0.03, { after: 0.2 + t })), act.burst(shining, 0.6));
  scene.spot("Open the skeleton's cupboard", [C[0], 0.75, C[2] + 0.2], 0.42, act.go(door, 6, { turn: 1.9 }), act.go(bones, 4.6, { move: [0, 0, 0.24], after: 0.8 }), act.swing(bones, 2.6, { turn: 0.4, after: 1.7 }), ...[2.4, 2.9].map((t) => act.hop(bones, 0.4, 0.06, { after: t })));
  scene.spot("Knock on the barrel", [T[0], 0.3, T[2]], 0.28, act.go(arm, 4.6, { move: [0, 0.62, 0], after: 0.3 }), act.swing(arm, 3, { turn: 0.32, after: 1.2 }));
  scene.spot("Make the skull talk", [K[0], 0.38, K[2]], 0.2, ...[0, 0.32, 0.64, 1.1, 1.42].map((t) => act.bow(jaw, 0.3, [0, -0.045, 0.015], t)), ...[0, 0.64, 1.1].map((t) => act.hop(skull, 0.3, 0.035, { after: t })));
  scene.spot("Light or put out the candles", [K[0] + 0.32, 0.36, K[2]], 0.16, act.lamps(1));
  scene.spot("Call the storm at the window", [WIN[0], WIN[1], BACK], 0.5, act.burst(storm), act.burst(storm, 0.75), act.hop(prof, 0.4, 0.12, { after: 0.3 }));
  scene.spot("Switch the green light", LAMP, 0.36, act.lamps(0));
  return scene;
}

import { critterOf } from "../critters";
import { burstOf, lathe } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { box, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, tipped, together, without, type Shape, type Vec3 } from "../shapes";
import { COLOURS, hover, starLane } from "../star-lane";

const EVEN: [number, number, number, number] = [0.92, 0.85, 0, 0];
const TAU = Math.PI * 2;

/** Who looks out of the windows, 11 squares wide, and what the room behind them is made of. */
const GUESTS: { rows: string[]; room: "ice" | "dark" | "pane" }[] = [
  { room: "ice", rows: ["..g.....g..", "...g...g...", "..ggggggg..", ".gkwgggwkg.", ".gwwgggwwg.", ".ggggggggg.", "..gkkkkkg..", "...ggggg..."] },
  { room: "dark", rows: [".o.......o.", ".oo.....oo.", ".ooooooooo.", ".okwoookwo.", ".okkoookko.", ".ooooroooo.", "..owwkwwo..", "...wwwww..."] },
  { room: "ice", rows: [".....r.....", ".....r.....", ".sssssssss.", ".skkkkkkks.", ".skokkkoks.", ".skkkkkkks.", ".sswkwkwss.", "..sssssss.."] },
  { room: "pane", rows: ["...vvvvv...", "..vvvvvvv..", ".vvwkvkwvv.", ".vvwwvwwvv.", ".vvvvvvvvv.", "..vvvvvvv..", ".vv.v.v.vv.", ".v.vv.vv.v."] },
  { room: "dark", rows: [".pp.....pp.", ".ppppppppp.", ".pkpppppkp.", ".ppppppppp.", ".pprrrrrpp.", ".pprkrkrpp.", ".pprrrrrpp.", "..ppppppp.."] },
];

export function doughnutStation(): Scene {
  const scene = new Scene("doughnut-station", "Doughnut station", { ...COLOURS, grass: "#93DD5B", roof: "#A274EA", wood: "#DB9A52", bloom: "#FF86C0" });
  scene.about = "Doughnuts, coffee and a parking place on a biscuit. Point at the windows to see who is in there for breakfast.";
  scene.words = "space station donut café coffee cup cookie biscuit diner breakfast monster alien robot waiter milkshake straw spoon mouse swim saucer ufo rocket comet planet cherry sprinkles neon sign car drive-in";
  const kit = new Kit(scene, 1961);
  const lane = starLane(scene, kit, { rocks: (x, y) => !(y > -0.75 && Math.abs(x) < 3.5) });
  const { red, cream, steel, dark, gold, leaf, white, blue, rose, black, lit, glass, ice } = lane.mats;
  const [icing, dough, crumb, coffee, fur, green, pane, pink, cyan] = [
    kit.mat("icing", { surface: "bloom", gain: 1, glow: 0.42, grain: 0.02 }),
    kit.mat("dough", { surface: "wood", gain: 1.1, glow: 0.36, grain: 0.08 }),
    kit.mat("crumb", { surface: "light", gain: 0.86, glow: 0.42, grain: 0.16 }),
    kit.mat("coffee", { surface: "wood", gain: 0.52, glow: 0.34, grain: 0.04 }),
    kit.mat("fur", { surface: "roof", gain: 0.98, glow: 0.36, grain: 0.1 }),
    kit.mat("alien", { surface: "grass", gain: 1, glow: 0.5, grain: 0.03 }),
    kit.mat("pane", { surface: "light", gain: 1, glow: 0.62, group: 1, grain: 0.02 }),
    kit.mat("neon pink", { surface: "bloom", gain: 1.1, glow: 0.8, group: 1, soft: true, grain: 0 }),
    kit.mat("neon cyan", { surface: "water", gain: 1.4, glow: 0.8, group: 1, soft: true, grain: 0 }),
  ];
  const TINTS: Record<string, number> = { g: green, w: white, k: black, o: gold, r: red, s: steel, b: blue, v: fur, p: rose };
  /** A small picture that faces the viewer, (0, 0) in its middle. */
  const face = (t: Thing, rows: string[], at: Vec3, size: number, tone = 1) => rows.forEach((row, j) => [...row].forEach((c, i) => TINTS[c] !== undefined && t.disc({ at: [at[0] + (i - (row.length - 1) / 2) * size, at[1] + ((rows.length - 1) / 2 - j) * size, at[2]], faces: [0, 0.1, 1], r: size * 0.78, mat: TINTS[c], tone, light: EVEN })));

  // ── the doughnut: a ring that stands up, its icing towards us ──
  const C: Vec3 = [-0.12, 0.72, -0.62];
  const YAW = 0.3;
  const [R, T, ICE] = [0.86, 0.43, 0.035];
  const AXIS: Vec3 = [Math.sin(YAW), 0, Math.cos(YAW)];
  /** From a place in front of the ring to the scene. */
  const there = ([x, y, z]: Vec3): Vec3 => [C[0] + x * Math.cos(YAW) + z * Math.sin(YAW), C[1] + y, C[2] - x * Math.sin(YAW) + z * Math.cos(YAW)];
  const edge = (a: number) => 0.34 + 0.13 * Math.sin(5 * a + 1) + 0.1 * Math.sin(9 * a + 2.2);
  const iced = (x: number, y: number, z: number) => z / T - edge(Math.atan2(y, x));
  const torus = shape((x, y, z) => flat(flat(x, y) - R, z) - T - ICE * clamp(iced(x, y, z) * 7, 0, 1), [0, 0, 0], R + T + 0.06);
  const BITE = 0.72;
  const teeth: Vec3[] = [-0.26, 0, 0.26].map((d) => [(R + T + 0.03 - 0.06 * Math.abs(d)) * Math.cos(BITE + d), (R + T + 0.03 - 0.06 * Math.abs(d)) * Math.sin(BITE + d), 0.02]);
  const bite: Shape = shape((x, y, z) => Math.min(...teeth.map(([tx, ty]) => flat(x - tx, y - ty) - 0.235 - 0.03 * z)), [teeth[1][0], teeth[1][1], 0], 0.75);
  const skin = (x: number, y: number, z: number): Paint => {
    const much = iced(x, y, z);
    if (much > 0.02) return { mat: icing, tone: much < 0.14 ? 1.12 : 1 + 0.06 * noise(x * 5, y * 5, z * 5) };
    return { mat: dough, tone: Math.abs(z + 0.1) < 0.035 ? 1.3 : 0.94 + 0.12 * noise(x * 7, y * 7, z * 7) };
  };
  const spins = { pivot: C, axis: AXIS };
  const ring = new Thing().add(without(torus, bite), (x, y, z, _nx, _ny, nz) => (nz < -0.55 ? null : torus.dist(x, y, z) < -0.014 ? { mat: crumb, tone: noise(x * 22, y * 22, z * 22) > 0.3 ? 0.72 : 1.05 } : skin(x, y, z)));
  const chunk = new Thing().add(shape((x, y, z) => Math.max(torus.dist(x, y, z), bite.dist(x, y, z) - 0.004), bite.centre, bite.reach + 0.1), (x, y, z, _nx, _ny, nz) => (nz < -0.55 || bite.dist(x, y, z) > -0.012 ? null : skin(x, y, z)));
  /** A place on the front of the icing. */
  const front = (a: number, out: number, up = 0.012): { at: Vec3; faces: Vec3 } => {
    const deep = Math.sqrt(Math.max(0, (T + ICE) ** 2 - out ** 2));
    return { at: [(R + out) * Math.cos(a), (R + out) * Math.sin(a), deep + up], faces: [(out / T) * Math.cos(a), (out / T) * Math.sin(a), deep / T] };
  };
  const WINDOWS = [1.86, 2.76, 3.66, 4.56, 5.46];
  const near = (a: number) => Math.min(...WINDOWS.map((w) => Math.abs(((a - w + Math.PI * 3) % TAU) - Math.PI)));
  for (let i = 0, put = 0; put < 92 && i < 900; i++) {
    const [a, out] = [kit.rnd() * TAU, kit.between(-0.33, 0.33)];
    const { at, faces } = front(a, out);
    if (iced(...at) < 0.3 || (near(a) * R < 0.32 && Math.abs(out) < 0.31)) continue;
    const t = bite.dist(...at) < 0.05 ? (bite.dist(...at) < -0.05 ? chunk : null) : ring;
    if (!t) continue;
    const turn = kit.rnd() * Math.PI;
    const mat = [ice, gold, red, white, leaf][put++ % 5];
    for (const k of [-1.5, -0.5, 0.5, 1.5]) t.disc({ at: [at[0] + Math.cos(turn) * k * 0.0145, at[1] + Math.sin(turn) * k * 0.0145, at[2] - 0.02 * Math.abs(k) * Math.abs(out)], faces, r: 0.0158, mat, tone: 1.12, light: EVEN });
  }
  const turning = [scene.part(spins), scene.part(spins)];
  WINDOWS.forEach((a, i) => {
    const [x, y] = [R * Math.cos(a), R * Math.sin(a)];
    const z = T + ICE;
    ring.add(tipped(cylinder(x, y, z - 0.06, 0.262, 0.09, 0.014), [x, y, z - 0.06], [1, 0, 0], Math.PI / 2), (X, Y, Z) => (Z > z && flat(X - x, Y - y) < 0.214 ? { mat: pane, tone: 0.92 } : { mat: cream, tone: 1.04 }));
    // Whoever sits there comes to the window when somebody is near.
    const guest = scene.part({ ...spins, near: { reach: 0.46, when: "near", at: there([x, y, z + 0.05]), of: [lane.rabbit], stays: 0.6 } });
    const t = new Thing();
    const { rows, room } = GUESTS[i];
    for (let u = -11; u <= 11; u++) for (let v = -11; v <= 11; v++) if (flat(u, v) < 11.4) t.disc({ at: [x + u * 0.0188, y + v * 0.0188, z + 0.04], faces: [0, 0.1, 1], r: 0.0146, mat: { ice, dark, pane }[room], tone: room === "dark" ? 0.8 : 1.1, light: EVEN });
    face(t, rows, [x, y - 0.012, z + 0.052], 0.0305, 1.06);
    scene.put(t, C, { yaw: YAW, part: guest });
    turning.push(guest);
  });
  scene.put(ring, C, { yaw: YAW, part: turning[0] });
  scene.put(chunk, C, { yaw: YAW, part: turning[1] });
  // Whipped cream and a cherry on top, with a light in it.
  const TOP: Vec3 = there([0, R + T + 0.02, 0]);
  const swirl = lathe([0, 0, 0], [[-0.06, 0.24], [0.02, 0.25], [0.07, 0.19], [0.1, 0.19], [0.15, 0.13], [0.18, 0.13], [0.24, 0.04]]);
  const topping = new Thing().add(swirl, (x, y, z) => ({ mat: white, tone: fract((Math.atan2(z, x) / TAU) * 6 + y * 5) < 0.22 ? 0.82 : 1.02 }));
  const cherry = scene.part({ ...spins });
  topping.add(sphere(0, 0.29, 0, 0.095), (x, y) => ({ mat: red, tone: x < -0.03 && y > 0.32 ? 1.6 : 1.12 })).add(melted(0.004, pole([0, 0.37, 0], [0.05, 0.47, 0], 0.013), pole([0.05, 0.47, 0], [0.12, 0.52, 0], 0.013)), leaf);
  scene.put(topping, TOP, { part: cherry });
  turning.push(cherry);
  scene.lamp([TOP[0], TOP[1] + 0.3, TOP[2] + 0.12], { reach: 0.6, power: 0.5, halo: 0.24, group: 1, part: cherry });

  // ── a monster holds on behind it and looks at the bite ──
  const M: Vec3 = [1.2, 1.5, -1.12];
  const looms = scene.part({ pivot: M, axis: [0, 0, 1], swing: 0.03, beats: 4, move: [0, 0.03, 0] });
  const wool = (x: number, y: number, z: number) => 0.022 * noise(x * 24, y * 24, z * 24);
  const monster = new Thing()
    .add(shape((x, y, z) => ellipsoid(0, 0, 0, 0.45, 0.47, 0.36).dist(x, y, z) - wool(x, y, z), [0, 0, 0], 0.52), (x, y, z) => ({ mat: fur, tone: (y > 0.2 && noise(x * 7 + 3, y * 7, z * 7) > 0.34 ? 1.7 : 0.92) + 0.4 * noise(x * 20, y * 20, z * 20) + 0.2 * y }))
    .add(shape((x, y, z) => ellipsoid(0.3, -0.6, -0.1, 0.42, 0.42, 0.32).dist(x, y, z) - wool(x, y, z), [0.3, -0.6, -0.1], 0.5), (x, y, z) => ({ mat: fur, tone: (noise(x * 6 + 1, y * 6, z * 6) > 0.32 ? 1.6 : 0.84) + 0.4 * noise(x * 20, y * 20, z * 20) }))
    // Ears that hang down, and one horn in the middle.
    .add(together(...[-1, 1].map((s) => tipped(ellipsoid(s * 0.44, 0.12, 0.06, 0.09, 0.24, 0.05), [s * 0.4, 0.3, 0], [0, 0, 1], s * 0.42))), (_x, y, _z, _nx, _ny, nz) => ({ mat: nz > 0.5 && y < 0.24 ? rose : fur, tone: nz > 0.5 && y < 0.24 ? 0.9 : 1.1 }))
    .add(tipped(cone(0, 0.54, 0.02, 0.07, 0.01, 0.13), [0, 0.42, 0], [0, 0, 1], -0.12), (_x, y) => ({ mat: gold, tone: fract(y / 0.07) < 0.4 ? 0.8 : 1.1 }))
    .add(together(...[-1, 1].map((s) => tipped(cylinder(s * 0.15, 0.1, 0.33, 0.125, 0.025, 0.01), [s * 0.15, 0.1, 0.33], [1, 0, 0], Math.PI / 2 - 0.12))), { mat: white, tone: 1.1 }, { shadow: false });
  // Its mouth is open, with four teeth.
  for (let u = -0.2; u <= 0.2; u += 0.0145) for (let v = -0.17; v <= 0; v += 0.0145) {
    if (flat(u / 0.2, (v + 0.02) / 0.15) > 1) continue;
    const tooth = v > -0.055 && Math.abs(fract(u / 0.1 + 0.5) - 0.5) < 0.3 - 4 * Math.abs(v + 0.01);
    monster.disc({ at: [u, v - 0.1, 0.375 - 0.35 * u * u + 0.12 * v], faces: [0, 0, 1], r: 0.0125, mat: tooth ? white : v < -0.09 ? red : black, tone: tooth ? 1.1 : 1, light: EVEN });
  }
  scene.put(monster, M, { part: looms });
  const pupils = scene.part({ pivot: [M[0], M[1] + 0.1, M[2]], axis: [0, 0, 1], swing: 0.03, beats: 4, move: [0, 0.03, 0], watch: { front: [0, 0, 1], most: 0.2 } });
  for (const s of [-1, 1]) for (let i = 0; i < 22; i++) {
    const r = 0.056 * Math.sqrt((i + 0.5) / 22);
    scene.disc({ at: [M[0] + s * 0.14 + r * Math.cos(i * 2.4), M[1] + 0.1 + r * Math.sin(i * 2.4), M[2] + 0.41], faces: [0, 0, 1], r: 0.0165, mat: i === 9 || i === 12 ? white : black, part: pupils, light: EVEN });
  }
  // Two paws on the rim.
  const paws = new Thing();
  for (const [a, lean] of [[0.2, 0.3], [1.3, -0.3]]) {
    const [x, y] = [(R + T - 0.01) * Math.cos(a), (R + T - 0.01) * Math.sin(a)];
    const at: Vec3 = [x, y, 0.16];
    paws.add(melted(0.04, ellipsoid(...at, 0.13, 0.11, 0.17), ...[-1, 0, 1].map((k) => sphere(at[0] - 0.07 * Math.cos(a) - k * 0.075 * Math.sin(a + lean * 0.2), at[1] - 0.07 * Math.sin(a) + k * 0.075 * Math.cos(a), 0.3, 0.055))), (X, Y, Z) => ({ mat: fur, tone: 1.3 + 0.3 * noise(X * 22, Y * 22, Z * 22) }));
    for (const k of [-1, 0, 1]) paws.disc({ at: [at[0] - 0.12 * Math.cos(a) - k * 0.075 * Math.sin(a), at[1] - 0.12 * Math.sin(a) + k * 0.075 * Math.cos(a), 0.345], faces: [0, 0.2, 1], r: 0.024, mat: gold, light: EVEN });
  }
  scene.put(paws, C, { yaw: YAW });
  const MOUTH = there([teeth[1][0] - 0.1, teeth[1][1] - 0.05, 0.3]);
  const crumbs = scene.burst({ at: MOUTH, count: 46, mat: [dough, icing, crumb, icing], r: 0.027, speed: 1.5, gravity: 1.5, seconds: 1.8, ball: true, wide: 0.24 });

  // ── a cup of coffee to bathe in ──
  const K: Vec3 = [-2.42, -0.06, -0.35];
  const floats = scene.part({ move: [0, 0.028, 0], beats: 3, start: 1 });
  const cupShape = lathe([0, 0, 0], [[0.02, 0.24], [0.06, 0.34], [0.2, 0.45], [0.42, 0.52], [0.66, 0.54]]);
  const inside = lathe([0, 0, 0], [[0.1, 0.3], [0.2, 0.395], [0.42, 0.468], [0.7, 0.49]]);
  const cup = new Thing()
    .add(lathe([0, 0, 0], [[-0.05, 0.3], [-0.03, 0.5], [0.0, 0.7], [0.06, 0.78]]), (x, y, z) => (y > 0.015 && flat(x, z) > 0.69 ? { mat: red, tone: 1.06 } : { mat: white, tone: 1 }))
    .add(without(cupShape, inside), (x, y, z, _nx, _ny, nz) => (nz < -0.6 && flat(x, z) > 0.5 ? null : Math.abs(y - 0.39) < 0.075 ? { mat: red, tone: 1.05 } : { mat: white, tone: 1.02 }))
    .add(tipped(shape((x, y, z) => flat(flat(x + 0.6, y - 0.36) - 0.15, z) - 0.042, [-0.6, 0.36, 0], 0.22), [-0.5, 0.36, 0], [0, 1, 0], 0.5), (x) => (x > -0.47 ? null : { mat: white, tone: 1 }))
    .add(cylinder(0, 0.5, 0, 0.478, 0.012, 0.004), (x, _y, z) => ({ mat: coffee, tone: flat(x, z) > 0.42 ? 1.5 : 1 + 0.26 * (Math.sin(flat(x - 0.1, z) * 30) > 0.72 ? 1 : 0) }));
  hover(cup, ice, 0, -0.09, 0.3, 0.3);
  // Two who sit in it, up to their shoulders.
  scene.put(cup, K, { part: floats });
  const bathes = (thing: Thing, at: Vec3, yaw: number, size: number) => {
    const place: Vec3 = [K[0] + at[0], K[1] + at[1], K[2] + at[2]];
    scene.put(thing, place, { yaw, size, part: scene.part({ pivot: place, move: [0, 0.028, 0], beats: 3, start: 1, watch: { front: [Math.sin(yaw), 0, Math.cos(yaw)], most: 0.7 } }) });
  };
  const greenHead = new Thing()
    .add(melted(0.03, ellipsoid(0, 0.12, 0, 0.125, 0.12, 0.11), ellipsoid(0, 0, 0, 0.11, 0.06, 0.09)), { mat: green, tone: 1.04 })
    .add(together(...[-1, 1].map((s) => pole([s * 0.05, 0.22, 0], [s * 0.1, 0.33, 0], 0.014))), green)
    .add(together(...[-1, 1].map((s) => sphere(s * 0.1, 0.345, 0, 0.026))), gold);
  for (const x of [-0.055, 0, 0.055]) for (const [r, m, z] of [[0.028, white, 0.112], [0.0145, black, 0.122]] as const) greenHead.disc({ at: [x, 0.145 + (x ? 0 : 0.03), z], faces: [x, 0.1, 1], r, mat: m, light: EVEN });
  for (let u = -4; u <= 4; u++) greenHead.disc({ at: [u * 0.0125, 0.075 + 0.0012 * u * u, 0.112 - 0.0008 * u * u], faces: [0, 0, 1], r: 0.0095, mat: black, light: EVEN });
  bathes(greenHead, [-0.23, 0.6, 0.12], 0.35, 1.1);
  const bear = critterOf(kit, "bear", { fur: dough, pale: cream });
  const hot = new Thing().with(bear.head).add(ellipsoid(0, -0.05, -0.01, 0.13, 0.09, 0.09), { mat: dough, tone: 1 }).add(box(0, 0.19, 0, 0.062, 0.022, 0.055, 0.014), { mat: white, tone: 1.1 });
  bathes(hot, [0.17, 0.64, 0.16], -0.3, 1.36);
  scene.put(kit.steam(26, 0.34), [K[0], K[1] + 0.56, K[2] - 0.1]);
  // A duck of yellow rubber goes round.
  const duck = new Thing().add(melted(0.03, ellipsoid(0, 0.02, 0, 0.058, 0.04, 0.045), sphere(0.03, 0.085, 0, 0.036), ellipsoid(-0.055, 0.045, 0, 0.022, 0.02, 0.02)), { mat: gold, tone: 1.12 }).add(ellipsoid(0.072, 0.08, 0, 0.02, 0.01, 0.018), red);
  scene.put(duck, [K[0], K[1] + 0.52, K[2] - 0.34], { size: 1.1, part: scene.part({ pivot: K, turns: 1, move: [0, 0.028, 0], beats: 3, start: 1 }) });
  // The spoon is a diving board, and a mouse stands at the end of it.
  const [END, REST]: Vec3[] = [[K[0] - 0.95, K[1] + 0.98, K[2] + 0.2], [K[0] + 0.02, K[1] + 0.63, K[2] - 0.42]];
  scene.add(together(pole([K[0] - 0.42, K[1] + 0.69, K[2] + 0.12], REST, 0.02), pole(END, [K[0] - 0.42, K[1] + 0.69, K[2] + 0.12], 0.026)), { mat: steel, tone: 1.2 }, { part: floats });
  scene.add(tipped(ellipsoid(END[0] - 0.06, END[1] + 0.02, END[2], 0.16, 0.025, 0.1), END, [0, 0, 1], -0.34), { mat: steel, tone: 1.2 }, { part: floats });
  const DIVE: Vec3 = [END[0] + 0.0, END[1] + 0.03, END[2]];
  const diver = critterOf(kit, "mouse", { fur: steel, pale: white, legs: red, left: "up", right: "up" });
  const dives = scene.part({ pivot: [DIVE[0], DIVE[1] + 0.2, DIVE[2]], axis: [0, 0, -1], move: [0, 0.028, 0], beats: 3, start: 1 });
  scene.put(new Thing().with(diver.body).with(diver.head, diver.neck), DIVE, { yaw: 0.5, size: 0.98, part: dives });
  const splash = scene.burst({ at: [K[0] - 0.1, K[1] + 0.54, K[2] + 0.12], count: 44, mat: [coffee, dough, white], r: 0.026, speed: 1.9, gravity: 3.6, seconds: 1.3, spread: 0.5, wide: 0.12 });

  // A straw leads from the cup into the station.
  const straw = [[K[0] + 0.26, K[1] + 0.42, K[2] - 0.16], [K[0] + 0.62, K[1] + 1.12, K[2] - 0.3], there([-R - T + 0.05, 0.12, -0.05])] as Vec3[];
  const tube = melted(0.05, pole(straw[0], straw[1], 0.052), pole(straw[1], straw[2], 0.052));
  scene.add(tube, (x, y, z) => ({ mat: fract((x + y * 0.8 + Math.atan2(z - K[2] + 0.2, y) * 0.02) / 0.15) < 0.42 ? red : white, tone: 1.04 }));

  // ── a biscuit to park on ──
  const B: Vec3 = [2.5, -0.08, -0.2];
  const biscuit = shape((x, y, z) => Math.max(flat((x - B[0]) / 1.12, z - B[2]) - 0.72 - 0.032 * Math.sin(Math.atan2(z - B[2], x - B[0]) * 20), Math.abs(y - B[1] + 0.07) - 0.07) * 0.7, [B[0], B[1] - 0.07, B[2]], 0.96);
  const CHIPS = Array.from({ length: 15 }, (_, i) => [B[0] + 0.74 * Math.sqrt((i + 0.5) / 15) * Math.cos(i * 2.4 + 0.6), B[2] + 0.62 * Math.sqrt((i + 0.5) / 15) * Math.sin(i * 2.4 + 0.6)]);
  scene.add(biscuit, (x, y, z) => (y > B[1] - 0.02 ? (CHIPS.some(([cx, cz]) => flat(x - cx, (z - cz) * 1.1) < 0.05) ? { mat: coffee, tone: 1.05 } : { mat: crumb, tone: flat((x - B[0]) / 1.12, z - B[2]) > 0.66 ? 1.2 : 1 }) : { mat: crumb, tone: fract((Math.atan2(z - B[2], x - B[0]) * 20) / TAU + 0.5) < 0.24 ? 0.6 : 0.88 }));
  const glow = new Thing();
  hover(glow, ice, 0, 0, 0.42, 0);
  scene.put(glow, [B[0], B[1] - 0.2, B[2] + 0.62]);
  // A bridge with a rail to the station.
  const [from, to]: Vec3[] = [there([R + T - 0.06, -0.42, 0.1]), [B[0] - 0.66, B[1] - 0.01, B[2]]];
  scene.add(shape((x, y, z) => { const u = clamp((x - from[0]) / (to[0] - from[0]), 0, 1); return Math.max(Math.abs(y - mix(from[1], to[1], u)) - 0.022, Math.abs(z - mix(from[2], to[2], u)) - 0.13, from[0] - 0.1 - x, x - to[0] - 0.12) * 0.9; }, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], 0.85), (x) => ({ mat: steel, tone: fract(x / 0.07) < 0.2 ? 0.8 : 1.06 }));

  // A car with fins, and two who wait in it.
  const CAR: Vec3 = [B[0] + 0.24, B[1] + 0.07, B[2] + 0.22];
  const bobs = { pivot: CAR, move: [0, 0.012, 0] as Vec3, beats: 5 };
  const shell = melted(0.05, ellipsoid(0, 0.13, 0, 0.46, 0.115, 0.19), ellipsoid(-0.3, 0.17, 0, 0.18, 0.085, 0.17));
  const seats = box(-0.05, 0.27, 0, 0.17, 0.12, 0.13, 0.03);
  const fin = (s: number) => shape((x, y, z) => Math.max(Math.abs(z - s * 0.13) - 0.018, 0.16 - y, y - 0.2 - 0.62 * clamp(-0.24 - x, 0, 0.2), -0.47 - x, x + 0.2) * 0.8, [-0.34, 0.24, s * 0.13], 0.22);
  const car = new Thing()
    .add(without(shell, seats), (x, y) => (Math.abs(y - 0.105) < 0.014 ? { mat: steel, tone: 1.4 } : { mat: y < 0.105 ? white : blue, tone: y < 0.105 ? 1 : x > 0.3 ? 1.3 : 1.12 }))
    .add(together(fin(1), fin(-1)), (x) => ({ mat: x < -0.44 ? lit : red, tone: 1.1 }))
    .add(together(...[-0.09, 0.09].map((z) => sphere(0.41, 0.15, z, 0.036))), { mat: lit, tone: 0.95 }, { shadow: false })
    .add(together(...[-0.24, 0.24].map((x) => tipped(cylinder(x, 0.045, 0.14, 0.075, 0.03, 0.01), [x, 0.045, 0.14], [1, 0, 0], Math.PI / 2))), (x, y) => ({ mat: flat(Math.abs(x) - 0.24, y - 0.045) < 0.04 ? ice : dark, tone: 1.2 }));
  for (let u = -0.12; u <= 0.12; u += 0.0135) for (let v = 0; v < 4; v++) if (v === 0 || v === 3 || Math.abs(u) > 0.11) car.disc({ at: [0.16 - 0.022 * v - 0.4 * u * u, 0.24 + 0.022 * v, u], faces: [0.7, 0.4, 0.9], r: 0.0115, mat: glass, light: EVEN });
  hover(car, ice, 0, -0.05, 0.34, 0.14);
  scene.put(car, CAR, { yaw: -0.35, size: 1.24, part: scene.part(bobs) });
  const passenger = (tint: number, tall: number, eyes: number) => {
    const t = new Thing().add(melted(0.03, ellipsoid(0, 0.1 * tall, 0, 0.062, 0.1 * tall, 0.055), ellipsoid(0, 0.24 * tall, 0, 0.075, 0.066, 0.066)), { mat: tint, tone: 1.06 });
    for (let e = 0; e < eyes; e++) for (const [r, m, z] of [[0.0215, white, 0.068], [0.0115, black, 0.076]] as const) t.disc({ at: [(e - (eyes - 1) / 2) * 0.046, 0.25 * tall, z], faces: [0, 0.1, 1], r, mat: m, light: EVEN });
    return t.add(pole([0, 0.3 * tall, 0], [0.02, 0.4 * tall, 0], 0.0125), tint).add(sphere(0.02, 0.41 * tall, 0, 0.022), gold);
  };
  const [near1, near2]: Vec3[] = [[CAR[0] - 0.17, CAR[1] + 0.12, CAR[2] - 0.02], [CAR[0] + 0.0, CAR[1] + 0.12, CAR[2] - 0.07]];
  const wait = [near1, near2].map((at, i) => {
    const part = scene.part({ ...bobs, pivot: at, watch: { front: [0, 0, 1], most: 0.8 } });
    scene.put(passenger(i ? green : fur, i ? 0.85 : 1.1, i ? 1 : 2), at, { part, size: 1.12 });
    return part;
  });

  // The waiter rolls on one wheel, a tray with two shakes on its hand.
  const W: Vec3 = [B[0] - 0.62, B[1] + 0.005, B[2] + 0.02];
  const rolls = scene.part({ pivot: [W[0], W[1], W[2]], axis: [0, 0, 1], swing: 0.05, beats: 6 });
  const waiter = new Thing()
    .add(sphere(0, 0.07, 0, 0.07), (_x, y) => ({ mat: Math.abs(y - 0.07) < 0.02 ? gold : black, tone: 1.4 }))
    .add(melted(0.02, cylinder(0, 0.25, 0, 0.082, 0.095, 0.03), ellipsoid(0, 0.15, 0, 0.05, 0.04, 0.05)), (x, y, z) => (z > 0.03 && Math.abs(x) < 0.03 && y > 0.29 ? { mat: red, tone: 1.1 } : z > 0.03 && Math.abs(x) < 0.05 ? { mat: white, tone: 1.06 } : { mat: cream, tone: 1.06 }))
    .add(box(0, 0.44, 0, 0.1, 0.072, 0.075, 0.03), (x, y, z) => (z > 0.06 && Math.abs(x) < 0.076 && Math.abs(y - 0.445) < 0.042 ? { mat: dark, tone: 0.8 } : { mat: cream, tone: 1.12 }))
    .add(pole([0, 0.5, 0], [0, 0.58, 0], 0.013), steel)
    .add(sphere(0, 0.6, 0, 0.024), red)
    .add(together(pole([0.08, 0.3, 0.02], [0.17, 0.33, 0.08], 0.021), pole([0.17, 0.33, 0.08], [0.19, 0.42, 0.1], 0.021), pole([-0.08, 0.3, 0.02], [-0.14, 0.2, 0.04], 0.021)), { mat: steel, tone: 1 })
    .add(cylinder(0.19, 0.445, 0.1, 0.105, 0.0165, 0.006), { mat: white, tone: 1.1 });
  for (const [x, y] of [[-0.036, 0.445], [0.036, 0.445]]) for (const [dx, dy] of [[0, 0], [0.0145, 0], [0, 0.0145], [0.0145, 0.0145]]) waiter.disc({ at: [x + dx - 0.007, y + dy, 0.079], faces: [0, 0, 1], r: 0.0115, mat: ice, tone: 1.3, light: EVEN });
  for (const [x, m] of [[0.15, icing], [0.235, cream]] as const) waiter.add(cone(x, 0.505, 0.1, 0.022, 0.034, 0.045), { mat: m, tone: 1.12 }).add(sphere(x, 0.565, 0.1, 0.018), red);
  scene.put(waiter, W, { part: rolls, size: 1.2 });
  const shakes = scene.part({ away: true });
  const pair = new Thing();
  for (const [x, m] of [[-0.1, icing], [0.07, cream]] as const) pair.add(cone(x, 0.05, 0, 0.022, 0.034, 0.045), { mat: m, tone: 1.12 }).add(sphere(x, 0.11, 0, 0.018), red);
  scene.put(pair, [CAR[0] - 0.05, CAR[1] + 0.27, CAR[2] + 0.16], { part: shakes, size: 1.15 });

  // The sign: a cup, an arrow and a word, on a pole that is a stick of rock.
  const S: Vec3 = [B[0] + 0.62, B[1], B[2] - 0.5];
  scene.add(pole([S[0], S[1] - 0.05, S[2]], [S[0], S[1] + 1.72, S[2]], 0.036), (x, y, z) => ({ mat: fract((y + (Math.atan2(z - S[2], x - S[0]) / TAU) * 0.16) / 0.16) < 0.5 ? red : white, tone: 1.04 }));
  scene.add(box(S[0] - 0.16, S[1] + 1.42, S[2] + 0.05, 0.44, 0.27, 0.03, 0.05), { mat: dark, tone: 0.8 });
  const tube2 = (points: [number, number][], mat: number) => points.slice(1).forEach((b, i) => {
    const a = points[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.0135));
    for (let k = 0; k <= n; k++) scene.disc({ at: [S[0] - 0.16 + mix(a[0], b[0], k / n), S[1] + 1.42 + mix(a[1], b[1], k / n), S[2] + 0.095], faces: [0, 0, 1], r: 0.0132, mat, light: [0.2, 0.1, 0.1, 1] });
  });
  const LETTERS: Record<string, [number, number][][]> = { O: [[[0, 0], [0.1, 0], [0.1, 0.17], [0, 0.17], [0, 0]]], P: [[[0, 0], [0, 0.17], [0.1, 0.17], [0.1, 0.085], [0, 0.085]]], E: [[[0.1, 0], [0, 0], [0, 0.17], [0.1, 0.17]], [[0, 0.085], [0.08, 0.085]]], N: [[[0, 0], [0, 0.17], [0.1, 0], [0.1, 0.17]]] };
  [..."OPEN"].forEach((c, i) => LETTERS[c].forEach((line) => tube2(line.map(([x, y]) => [x - 0.36 + i * 0.155, y - 0.2]), pink)));
  tube2([[-0.3, 0.18], [-0.27, 0.04], [-0.13, 0.04], [-0.1, 0.18], [-0.3, 0.18]], cyan);
  tube2([[-0.1, 0.16], [-0.05, 0.14], [-0.06, 0.09], [-0.115, 0.08]], cyan);
  for (const x of [-0.24, -0.17]) tube2([[x, 0.2], [x + 0.02, 0.215], [x, 0.23]], pink);
  tube2([[0.34, 0.12], [0.06, 0.12], [0.12, 0.18]], pane);
  tube2([[0.06, 0.12], [0.12, 0.06]], pane);
  scene.lamp([S[0] - 0.16, S[1] + 1.42, S[2] + 0.3], { reach: 1.2, power: 0.5, group: 1, halo: 0.5 });

  // ── somebody who takes the short way through ──
  const ufo = new Thing()
    .add(lathe([0, 0, 0], [[-0.05, 0.08], [-0.02, 0.2], [0.0, 0.26], [0.03, 0.18], [0.06, 0.1]]), (_x, y) => ({ mat: Math.abs(y) < 0.012 ? gold : steel, tone: 1.16 }))
    .add(ellipsoid(0, 0.09, 0, 0.055, 0.075, 0.05), { mat: green, tone: 1.05 });
  for (const s of [-1, 1]) ufo.disc({ at: [s * 0.021, 0.115, 0.052], faces: [0, 0, 1], r: 0.0135, mat: black, light: EVEN });
  for (let i = 0; i <= 26; i++) { const a = (i / 26) * Math.PI; ufo.disc({ at: [0.115 * Math.cos(a), 0.05 + 0.13 * Math.sin(a), 0.02], faces: [0, 0.2, 1], r: 0.0112, mat: glass, light: EVEN }); }
  const flies = scene.part({ away: true, pivot: C, axis: [0, 0, 1], swing: 0.12, beats: 14 });
  scene.put(ufo, [C[0], C[1], C[2]], { part: flies, size: 1.25 });

  // ── what a touch does ──
  const sugar = burstOf(scene, { speed: 0.5, gravity: 0.9, seconds: 2.6 }, Array.from({ length: 90 }, (_, i) => {
    const a = (i / 90) * TAU * 3.3;
    return { at: there([(R + 0.3 * Math.sin(i * 1.7)) * Math.cos(a), R + T + 0.45 + 0.2 * Math.sin(i * 2.9), 0.5]), faces: [0.2 * Math.cos(a), -1, 0.1] as Vec3, r: 0.0165, mat: [white, ice, gold][i % 3], start: (i % 30) / 30, light: EVEN };
  }));
  const around = (seconds: number, turns: number) => turning.map((part) => act.spin(part, seconds, turns));
  scene.spot("Let the monster take a bite", [M[0] - 0.2, M[1], M[2] + 0.4], 0.5, act.go(looms, 1.7, { turn: 0.24, move: [-0.24, -0.16, 0.12] }), act.go(pupils, 1.7, { turn: 0.24, move: [-0.24, -0.16, 0.12] }), act.go(turning[1], 1.2, { move: [0, -60, 0], after: 0.42, holds: 11 }), act.burst(crumbs, 0.55), act.swing(looms, 1.6, { turn: 0.05, after: 1.7 }), act.burst(sugar, 11.4));
  scene.spot("Spin the doughnut", there([-R, 0, 0.4]), 0.4, ...around(3.6, 1));
  scene.spot("Shake sugar over the doughnut", [TOP[0], TOP[1] + 0.2, TOP[2]], 0.32, act.burst(sugar), act.hop(cherry, 0.7, 0.22), act.spin(cherry, 0.7, 0));
  scene.spot("Fly a saucer through the hole", [C[0] + 0.05, C[1], C[2] + 0.2], 0.36, act.pass(flies, 3.4, [1.5, -1.1, 4]));
  scene.spot("Let the mouse dive in", [DIVE[0], DIVE[1] + 0.2, DIVE[2]], 0.34, act.go(dives, 2.6, { move: [0.86, -0.82, -0.08], holds: 0.6 }), act.bow(dives, 0.9, [0, 0.34, 0]), act.spin(dives, 0.95, 1), act.burst(splash, 0.72));
  scene.spot("Send the waiter with the milkshakes", [W[0] + 0.05, W[1] + 0.34, W[2]], 0.34, act.go(rolls, 4.4, { move: [0.42, 0, 0.16], holds: 0.4 }), act.go(shakes, 6, { move: [0, 0.03, 0], after: 1.6 }), ...wait.flatMap((p, i) => [act.hop(p, 0.5, 0.09, { after: 1.8 + i * 0.15 }), act.hop(p, 0.5, 0.06, { after: 2.4 + i * 0.15 })]));
  scene.spot("Switch the neon sign", [S[0] - 0.16, S[1] + 1.42, S[2]], 0.42, act.lamps(1));
  lane.calls(
    [...wait.map((p, i) => act.hop(p, 0.6, 0.1, { after: lane.caravanAt(2.4) + i * 0.2 }))],
    [act.go(pupils, 1.2, { move: [-0.03, 0.03, 0], after: lane.cometAt(1.2) })]
  );
  return scene;
}

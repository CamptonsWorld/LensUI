import { chick, crab } from "../animals";
import { burstOf, lathe, leaning } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, step, tipped, together, type Vec3 } from "../shapes";

const TAU = Math.PI * 2;
/** Below 0 on the island. */
const shore = (x: number, z: number) => (flat(x / 1.46, z / 1.04) - 1) * 1.15 + 0.05 * noise(x * 2.6, 3, z * 2.6);
const sandAt = (x: number, z: number) => {
  const u = clamp(-shore(x, z) / 0.8, 0, 1);
  return 0.03 + 0.3 * u * (2 - u) + 0.018 * noise(x * 3, 5, z * 3);
};

export function castaway(): Scene {
  const scene = new Scene("castaway", "Castaway", { rock: "#A79C94", grass: "#4DBB4E", wall: "#FFE0A0", roof: "#D8415E", wood: "#A0683A", water: "#1FB8C9", light: "#FFD75E", pine: "#4460C4", cloth: "#FF7043", bloom: "#FFB99A", metal: "#8C98AE", snow: "#FFFFFF" });
  scene.about = "One palm, one sailor and a hen on the smallest island in the sea. It isn't quite an island.";
  scene.words = "desert island beach shipwreck sailor robinson stranded sos raft palm coconut hammock whale message bottle gramophone cruise ship liner boot fishing tropical ocean summer";
  scene.view = { yaw: 0.3, pitch: 0.34, distance: 19, target: [0, 0.44, 0] };
  scene.light = "day";
  scene.headroom = 0.34;
  scene.lampColour = "#FFDC9A";
  scene.sky = skyLike("pack-alabaster-daylight", { stops: ["#0B7FA0", "#25B0C6", "#7FDCE4", "#D9F6F2", "#FFFBE8"], loop: 40 });
  const kit = new Kit(scene, 1719);
  const [sand, damp, wood, dark, red, white, straw, skin, beard, black, brass, lit, stone, blue, pale, cream] = [
    kit.mat("sand", { gain: 1.3, glow: 0.3 }), kit.mat("damp sand", { surface: "wall", gain: 1.06, glow: 0.26 }), kit.mat("wood", { gain: 1.15, glow: 0.42 }), kit.mat("dark", { glow: 0.42 }), kit.mat("roof", { glow: 0.45 }), kit.mat("white", { glow: 0.66 }),
    kit.mat("straw", { surface: "light", gain: 0.74, glow: 0.45 }), kit.mat("bloom", { glow: 0.5, grain: 0.04 }), kit.mat("beard", { surface: "wood", gain: 0.92, glow: 0.4 }), kit.mat("black"), kit.mat("brass", { glow: 0.4 }), kit.mat("lit"),
    kit.mat("stone", { glow: 0.42 }), kit.mat("whale", { surface: "pine", gain: 1.12, glow: 0.4, grain: 0.08 }), kit.mat("speckle", { surface: "water", gain: 1.35, glow: 0.4 }), kit.mat("belly", { surface: "snow", gain: 1.0, glow: 0.62 }),
  ];
  const [coral, navy] = [kit.mat("cloth", { glow: 0.5 }), kit.mat("navy", { surface: "pine", gain: 0.9, glow: 0.45 })];
  kit.mat("water", { gain: 1.2, glow: 0.2 });

  // ── the sea, round, with something asleep in it ──
  const SEA = 2.64;
  kit.sea({ w: SEA, d: SEA, y: 0, deep: 0.72, edge: 0.26, shore, round: true });
  const RISE = 0.62;
  const HEAD = -1.33;
  const whale = scene.part({ shown: [0, RISE, 0] });
  const YC = -0.63;
  const [LONG, WIDE, TALL] = [2.2, 1.12, 0.56];
  const round = (u: number) => (u > 0 ? (1 - Math.min(1, u) ** 3.4) ** 0.5 : 0.13 + 0.87 * (1 - Math.min(1, -u) ** 1.7));
  // Its mouth runs from the tip of its nose back along its side, and turns up at the end.
  const mouth = (z: number) => YC + 0.16 + 0.17 * step(1.5, 1.08, z);
  const deepBlue = (x: number, y: number, z: number): Paint => {
    const m = mouth(z);
    if (z > 1.05 && Math.abs(y - m) < 0.02) return { mat: black, tone: 1 };
    if (y < m) return { mat: cream, tone: fract((flat(x * 0.6, y - YC) + 0.02 * z) / 0.085) < 0.26 ? 0.72 : 1 };
    return noise(x * 7, y * 7, z * 5) > 0.44 ? pale : { mat: blue, tone: 0.9 + 0.12 * noise(x * 2, y * 2, z * 2) };
  };
  const giant = new Thing()
    .add(shape((x, y, z) => {
      const r = Math.max(0.03, round(z / LONG));
      return Math.max((flat(x / (WIDE * r), (y - YC) / ((y < YC ? 0.72 : 1) * TALL * (0.25 + 0.75 * r))) - 1) * TALL * r * 0.62, z - LONG, -LONG - 0.05 - z);
    }, [0, YC, 0], 2.5), deepBlue, { shadow: false })
    .add(ellipsoid(0, YC + TALL * 0.93, 1.5, 0.09, 0.05, 0.12), { mat: blue, tone: 0.7 }, { shadow: false });
  for (const s of [-1, 1]) giant.add(sphere(s * 0.865, YC + 0.37, 1.27, 0.075), white, { shadow: false }).add(sphere(s * 0.9, YC + 0.38, 1.295, 0.054), black, { shadow: false }).add(sphere(s * 0.93, YC + 0.41, 1.315, 0.02), white, { shadow: false });
  scene.put(giant, [0, 0, 0], { yaw: HEAD, part: whale });
  const ahead = (z: number, x = 0): Vec3 => [Math.sin(HEAD) * z + Math.cos(HEAD) * x, 0, Math.cos(HEAD) * z - Math.sin(HEAD) * x];
  const ROOT = ahead(-LONG + 0.14);
  // The tail waits folded into its back. It comes up turning, so that the flukes stand upright and face the eye.
  const tail = scene.part({ pivot: [ROOT[0], YC, ROOT[2]], axis: [-0.704, 0.588, -0.398], shown: [0.1, RISE + 0.4, 0] });
  scene.put(new Thing().add(melted(0.06, capsule([0, 0, -0.06], [0, 0, 0.42], 0.075), ...[-1, 1].map((s) => tipped(ellipsoid(s * 0.23, 0, 0.5, 0.27, 0.05, 0.11), [0, 0, 0.46], [0, 1, 0], -s * 0.42))), (x, y, z) => (noise(x * 9, y * 9, z * 9) > 0.45 ? pale : blue), { shadow: false }), [ROOT[0], YC, ROOT[2]], { yaw: HEAD, part: tail });
  scene.put(kit.bubbles(16, 0.12), [ahead(1.8)[0], 0.03, ahead(1.8)[2]]);

  // ── the island ──
  const land = scene.part();
  const on = (x: number, z: number, up = 0): Vec3 => [x, sandAt(x, z) + up, z];
  scene.add(shape((x, y, z) => Math.max(shore(x, z) * 0.8, y - sandAt(x, z), -0.09 - y) * 0.72, [0, 0.05, 0], 1.55), (x, y, z) => {
    const s = shore(x, z);
    return { mat: s > -0.09 || y < 0.04 ? damp : sand, tone: 0.98 + 0.07 * noise(x * 5, 1, z * 5) + 0.07 * noise(x * 19, 2, z * 19) };
  }, { part: land });
  const PALM = on(-0.42, -0.3);
  const MAST = on(0.92, -0.38);
  const palm = scene.part({ pivot: PALM, axis: [0, 0, 1], swing: 0.022, beats: 3 });
  const LEAN = 0.42;
  scene.put(kit.palm(1.36, { lean: LEAN, fronds: 10 }), PALM, { yaw: Math.PI - 0.15, size: 1.2, part: palm });
  for (const [x, z, r] of [[-1.08, -0.36, 0.1], [-0.9, -0.5, 0.07]]) scene.put(kit.boulder(r, Math.round(r * 90), { mat: "stone" }), on(x, z), { part: land });
  // A cry for help, laid in stones.
  const letters = ["###.###.###", "#...#.#.#..", "###.#.#.###", "..#.#.#...#", "###.###.###"];
  letters.forEach((row, j) => [...row].forEach((c, i) => {
    if (c !== "#") return;
    const [x, z] = [-0.72 + i * 0.07 + j * 0.012, 0.3 + j * 0.082];
    scene.add(ellipsoid(x, sandAt(x, z) + 0.018, z, 0.034, 0.026, 0.036), { mat: stone, tone: 1.0 + 0.1 * ((i * 7 + j * 3) % 3) }, { part: land });
  }));

  // ── the mast of the old ship, with a shirt for a flag and a lantern ──
  scene.put(new Thing()
    .add(pole([0, -0.1, 0], [0.05, 1.42, 0], 0.05, 0.034), (x, y, z) => ({ mat: wood, tone: 0.88 + 0.14 * noise(x * 9, y * 14, z * 9) }))
    .add(pole([-0.34, 1.12, 0], [0.42, 1.2, 0], 0.024, 0.02), { mat: wood, tone: 0.9 })
    .add(cone(0.05, 1.45, 0, 0.034, 0.012, 0.05), { mat: wood, tone: 1.1 })
    .add(shape((x, y, z) => {
      const [u, v] = [x - 0.24, y - 1.02];
      const body = Math.max(Math.abs(u) - 0.1, Math.abs(v) - 0.13 - 0.02 * Math.sin(u * 60));
      const arms = Math.max(Math.abs(u) - 0.2, Math.abs(v - 0.085) - 0.045);
      return Math.max(Math.min(body, arms), Math.abs(z - 0.02 * Math.sin(v * 16)) - 0.02) * 0.8;
    }, [0.24, 1.02, 0], 0.32), (x, y) => ({ mat: Math.abs(y - 0.96) < 0.028 ? white : red, tone: 1 + 0.12 * Math.sin(x * 40) }))
    .add(pole([-0.24, 1.13, 0], [-0.24, 0.97, 0], 0.008), dark)
    .add(box(-0.24, 0.9, 0, 0.045, 0.06, 0.045, 0.01), lit, { shadow: false })
    .add(together(box(-0.24, 0.975, 0, 0.056, 0.014, 0.056, 0.006), box(-0.24, 0.832, 0, 0.056, 0.012, 0.056, 0.006)), dark)
    .lamp([-0.24, 0.9, 0], { reach: 1.3, power: 1.5, halo: 0.55 }), MAST, { yaw: 0.12, part: land });

  // ── a hammock between the two, with somebody asleep in it ──
  const [A, B]: Vec3[] = [[PALM[0] + 0.04, PALM[1] + 0.62, PALM[2] + 0.05], [MAST[0], MAST[1] + 0.62, MAST[2] + 0.04]];
  const MID: Vec3 = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2];
  const HALF = (B[0] - A[0]) / 2;
  const hammock = scene.part({ pivot: MID, axis: [B[0] - A[0], 0, B[2] - A[2]], swing: 0.05, beats: 5, near: { reach: 0.55, turn: 0.2 } });
  const sag = (x: number) => -0.3 * (1 - (x / HALF) ** 2);
  const cradle = new Thing()
    .add(shape((x, y, z) => {
      const w = 0.17 * Math.sqrt(Math.max(0.02, 1 - (x / (HALF * 0.86)) ** 2));
      return Math.max(Math.abs(x) - HALF * 0.84, Math.abs(z) - w, Math.abs(y - sag(x) - 3.2 * z * z) - 0.018) * 0.7;
    }, [0, -0.15, 0], HALF + 0.05), (x) => ({ mat: fract((x + 9) / 0.12) < 0.5 ? coral : white, tone: 1 }))
    .add(together(...[-1, 1].flatMap((s) => [-0.06, 0, 0.06].map((z) => capsule([s * HALF, 0, 0], [s * HALF * 0.82, sag(HALF * 0.82) + 0.01, z], 0.009)))), dark)
    // The sailor: head to the left, a hat over the eyes, one foot out.
    .add(capsule([-0.13, -0.18, 0], [0.09, -0.22, 0], 0.076), (x) => ({ mat: fract((x + 9) / 0.062) < 0.5 ? white : navy, tone: 1 }))
    .add(together(capsule([0.1, -0.22, -0.035], [0.3, -0.11, -0.03], 0.034), capsule([0.1, -0.22, 0.05], [0.24, -0.17, 0.12], 0.034)), { mat: dark, tone: 1.3 })
    .add(together(capsule([0.3, -0.11, -0.03], [0.35, -0.07, -0.03], 0.026), capsule([0.24, -0.17, 0.12], [0.27, -0.3, 0.17], 0.026), sphere(0.28, -0.33, 0.19, 0.03)), skin)
    .add(capsule([-0.1, -0.15, 0.06], [0.02, -0.12, 0.085], 0.024), skin)
    .add(sphere(-0.25, -0.115, 0.01, 0.07), skin)
    .add(melted(0.02, ellipsoid(-0.19, -0.1, 0.03, 0.058, 0.05, 0.058), ellipsoid(-0.13, -0.085, 0.035, 0.05, 0.03, 0.035)), { mat: beard, tone: 1 })
    .add(tipped(together(cylinder(-0.29, -0.05, 0.02, 0.105, 0.012, 0.008), cone(-0.29, -0.015, 0.02, 0.058, 0.034, 0.034)), [-0.29, -0.05, 0.02], [0, 0, 1], 0.55), straw);
  scene.put(cradle, MID, { yaw: -Math.atan2(B[2] - A[2], B[0] - A[0]), part: hammock });
  const zed = (at: Vec3, size: number, start: number) => ["111", "001", "010", "100", "111"].flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [at[0] + (i - 1) * size, at[1] + (2 - j) * size, at[2]] as Vec3, faces: [0.12, 1, 0] as Vec3, r: size * 0.62, mat: white, start }] : [])));
  const snore = burstOf(scene, { speed: 0.02, gravity: -0.3, seconds: 2.6 }, [...zed([MID[0] - 0.24, MID[1] + 0.16, MID[2] + 0.1], 0.034, 0), ...zed([MID[0] - 0.05, MID[1] + 0.2, MID[2] + 0.1], 0.046, 1)]);

  // ── a crab with a helmet, and the coconut it plays with ──
  const CRAB = on(-1.02, 0.02);
  const crabby = scene.part({ pivot: CRAB, near: { reach: 0.34, move: [-0.15, 0, 0.06], stays: 0.6 } });
  scene.put(crab(kit, "cloth").add(shape((x, y, z) => Math.max(sphere(0, 0.11, 0, 0.1).dist(x, y, z), 0.135 - y), [0, 0.17, 0], 0.1), { mat: dark, tone: 1.1 }), CRAB, { yaw: 0.35, size: 1.15, part: crabby, looks: 0.7 });
  const CROWN: Vec3 = [PALM[0] - 1.2 * LEAN * 0.97 + 0.02, PALM[1] + 1.2 * 1.21, PALM[2] + 0.2];
  const nut = scene.part({ pivot: CROWN, axis: [0, 0, 1] });
  scene.add(sphere(...CROWN, 0.075), (x, y, z) => ({ mat: dark, tone: 1.1 + 0.3 * noise(x * 20, y * 20, z * 20) }), { part: nut });
  const DOWN: Vec3 = [CRAB[0] - CROWN[0], CRAB[1] + 0.32 - CROWN[1], CRAB[2] - CROWN[2] + 0.02];
  const bonk = scene.burst({ at: [CRAB[0], CRAB[1] + 0.34, CRAB[2]], count: 12, mat: [lit, white], r: 0.026, speed: 0.75, gravity: 0.6, seconds: 0.9, spread: 1.4, wide: 0.05 });

  // ── a gramophone on a crate from the wreck ──
  const CRATE = on(1.1, 0.24);
  scene.put(kit.crate(0.25), CRATE, { yaw: 0.35, part: land });
  const TOP: Vec3 = [CRATE[0], CRATE[1] + 0.25, CRATE[2]];
  const horn = scene.part({ pivot: [TOP[0], TOP[1] + 0.12, TOP[2]], axis: [0.35, 0, 0.94] });
  scene.put(new Thing()
    .add(box(0, 0.05, 0, 0.115, 0.05, 0.115, 0.012), { mat: dark, tone: 1.25 })
    .add(cylinder(0, 0.112, 0, 0.098, 0.01, 0.004), (x, _y, z) => (flat(x, z) < 0.034 ? red : { mat: black, tone: fract(flat(x, z) / 0.022) < 0.5 ? 1 : 1.8 }))
    .add(pole([0.115, 0.055, 0.02], [0.19, 0.055, 0.02], 0.009), brass)
    .add(pole([0.19, 0.055, 0.02], [0.19, 0.0, 0.02], 0.009), brass), TOP, { yaw: 0.35, part: land });
  const bell = lathe([0, 0, 0], [[0, 0.018], [0.12, 0.026], [0.22, 0.055], [0.29, 0.11], [0.325, 0.17], [0.335, 0.178]]);
  scene.put(leaning(new Thing().add(shape((x, y, z) => Math.max(bell.dist(x, y, z), -(bell.dist(x, y + 0.012, z) + 0.012)) * 0.8, bell.centre, bell.reach), (x, y, z) => ({ mat: brass, tone: fract((Math.atan2(z, x) / TAU) * 8 + 0.06) < 0.13 ? 0.76 : y > 0.31 ? 1.35 : 1.12 })), [0.42, 0, -0.9], 0.8).add(capsule([0, 0, 0], [0.0, -0.05, 0.02], 0.016), brass), [TOP[0] - 0.06, TOP[1] + 0.15, TOP[2] - 0.02], { part: horn });
  const note = (at: Vec3, size: number, start: number, mat: number) => ["0011", "0010", "0010", "1110", "1110"].flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [at[0] + (i - 1.5) * size, at[1] + (2 - j) * size, at[2]] as Vec3, faces: [0.2, 1, 0.1] as Vec3, r: size * 0.68, mat, start }] : [])));
  const tune = burstOf(scene, { speed: 0.02, gravity: -0.32, seconds: 2.4 }, [...note([TOP[0] - 0.02, TOP[1] + 0.56, TOP[2] + 0.3], 0.044, 0, red), ...note([TOP[0] - 0.3, TOP[1] + 0.5, TOP[2] + 0.3], 0.044, 1, navy)]);

  // ── the signal fire ──
  const FIRE = on(0.46, 0.44);
  for (let i = 0; i < 7; i += 1) scene.put(kit.boulder(0.055, i + 1, { mat: "stone" }), [FIRE[0] + Math.cos(i * 0.9) * 0.2, FIRE[1], FIRE[2] + Math.sin(i * 0.9) * 0.2], { part: land });
  for (let i = 0; i < 4; i += 1) scene.add(pole([FIRE[0] + Math.cos(i * 1.57) * 0.14, FIRE[1] + 0.01, FIRE[2] + Math.sin(i * 1.57) * 0.14], [FIRE[0], FIRE[1] + 0.15, FIRE[2]], 0.026, 0.02), dark, { part: land });
  const flame = scene.part({ pivot: FIRE, axis: [0, 0, 1], swing: 0.07, move: [0, 0.018, 0], beats: 11 });
  scene.put(kit.flames(0.32, 0.12, { count: 60, sparks: 0 }), [FIRE[0], FIRE[1] + 0.03, FIRE[2]], { part: flame });
  scene.lamp([FIRE[0], FIRE[1] + 0.26, FIRE[2]], { reach: 1.25, power: 1.7, halo: 0.5, group: 1 });

  // ── a rod over the front, and what bites ──
  const ROD = on(0.62, 0.8);
  const rod = scene.part({ pivot: ROD, axis: [-1, 0, 0.5], swing: 0.012, beats: 4 });
  const TIP: Vec3 = [ROD[0] + 0.3, ROD[1] + 0.58, ROD[2] + 0.58];
  scene.put(kit.boulder(0.09, 4, { mat: "stone" }), ROD, { part: land });
  scene.add(pole([ROD[0], ROD[1] - 0.05, ROD[2]], TIP, 0.02, 0.009), wood, { part: rod });
  for (let y = TIP[1]; y > -0.2; y -= 0.022) scene.disc({ at: [TIP[0], y, TIP[2] + 0.004], faces: [0, 0.2, 1], r: 0.0085, mat: white, part: rod });
  scene.put(new Thing()
    .add(melted(0.03, capsule([0, 0.02, 0], [0, 0.14, 0], 0.052), ellipsoid(0.055, -0.03, 0, 0.1, 0.045, 0.05)), (_x, y) => ({ mat: y > 0.13 ? red : dark, tone: 1.35 }))
    .add(box(0.045, -0.072, 0, 0.11, 0.012, 0.052, 0.008), black), [TIP[0], -0.36, TIP[2]], { yaw: 0.2, part: rod });
  const drip = scene.burst({ at: [TIP[0], 0.08, TIP[2]], count: 34, mat: [kit.mat("splash", { glow: 0.5 }), white], r: 0.022, speed: 1.1, gravity: 3, seconds: 0.9, spread: 0.8, wide: 0.08 });

  // ── a letter in a bottle ──
  const BOTTLE: Vec3 = [-0.24, 0.05, 1.7];
  const bottle = scene.part({ pivot: BOTTLE, axis: [0, 0, 1], swing: 0.07, move: [0, 0.02, 0], beats: 4, near: { reach: 0.4, turn: 0.35 } });
  const glass = kit.mat("bottle", { surface: "grass", gain: 0.94, glow: 0.6 });
  scene.put(leaning(new Thing()
    .add(lathe([0, 0, 0], [[-0.02, 0.05], [0, 0.082], [0.2, 0.084], [0.27, 0.05], [0.31, 0.032], [0.39, 0.032], [0.395, 0.042], [0.42, 0.042]]), (_x, y, _z, nx) => (y > 0.03 && y < 0.2 ? { mat: white, tone: nx < -0.5 ? 1.05 : 0.9 } : { mat: glass, tone: nx < -0.4 ? 1.3 : 0.95 }))
    .add(cylinder(0, 0.44, 0, 0.028, 0.032, 0.006), wood)
    .add(cylinder(0, 0.115, 0, 0.088, 0.012, 0.004), red), [0, 0, 1], -0.75), [BOTTLE[0] - 0.1, BOTTLE[1] - 0.04, BOTTLE[2]], { yaw: 0.15, part: bottle });
  const SHEET: Vec3 = [BOTTLE[0] - 0.02, -0.5, BOTTLE[2] - 0.2];
  const letter = scene.part({ pivot: SHEET, axis: [0, 0, 1], shown: [0, 1.12, 0] });
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.27, Math.abs(y) - 0.21 - 0.012 * Math.sin(x * 40), Math.abs(z - 0.5 * x * x) - 0.014) * 0.85, [0, 0, 0], 0.36), (x, y) => {
      if (flat(x + 0.04, y - 0.01) < 0.13 + 0.02 * Math.sin(Math.atan2(y, x) * 5)) return { mat: sand, tone: 0.86 };
      return { mat: white, tone: Math.abs(x) > 0.25 || Math.abs(y) > 0.19 ? 0.82 : 1 };
    })
    .add(together(tipped(box(-0.0, 0.03, 0.016, 0.052, 0.012, 0.008), [0, 0.03, 0], [0, 0, 1], 0.78), tipped(box(0, 0.03, 0.016, 0.052, 0.012, 0.008), [0, 0.03, 0], [0, 0, 1], -0.78)), red, { shadow: false }), SHEET, { yaw: 0.3, part: letter });
  for (let k = 0; k < 6; k += 1) scene.put(new Thing().disc({ at: [-0.21 + k * 0.032, -0.14 + 0.022 * k + 0.014 * Math.sin(k * 1.6), 0.026], faces: [0, 0, 1], r: 0.0125, mat: black }), SHEET, { yaw: 0.3, part: letter });

  // ── a hen with a raft of her own ──
  const RAFT: Vec3 = [1.74, 0.06, 1.42];
  const sails = scene.follower({ home: RAFT, front: [Math.sin(0.35), 0, Math.cos(0.35)], from: [-1.75, RAFT[1], 2.05], to: [2.0, RAFT[1], 2.25], speed: 0.8, strolls: 40 });
  const raft = scene.part({ pivot: RAFT, swing: 0.05, move: [0, 0.018, 0], beats: 3, with: { who: sails } });
  const captain = chick(kit, white, "brass")
    .add(melted(0.03, ellipsoid(0, 0.08, -0.08, 0.05, 0.055, 0.05), ellipsoid(0, 0.14, -0.125, 0.026, 0.055, 0.028)), white)
    .add(together(sphere(0, 0.21, 0.03, 0.02), sphere(0, 0.218, 0.0, 0.024), sphere(0, 0.208, -0.03, 0.02), ellipsoid(0, 0.115, 0.066, 0.014, 0.022, 0.012)), red);
  scene.put(new Thing()
    .add(together(...[-2, -1, 0, 1, 2].map((k) => capsule([k * 0.1, 0, -0.27 - 0.02 * (k & 1)], [k * 0.1, 0, 0.27 + 0.03 * ((k + 2) % 2)], 0.052))), (x, y, z) => ({ mat: wood, tone: Math.abs(z) > 0.29 ? 1.25 : 0.86 + 0.14 * noise(x * 20, y * 20, z * 4) }))
    .add(together(box(0, 0.045, 0.18, 0.25, 0.012, 0.022), box(0, 0.045, -0.18, 0.25, 0.012, 0.022)), dark)
    .add(pole([0, 0.03, -0.05], [0, 0.78, -0.05], 0.018, 0.012), wood)
    .add(shape((x, y, z) => {
      const v = (0.72 - y) / 0.5;
      return Math.max(Math.abs(x) - 0.06 - 0.2 * v, Math.abs(y - 0.47) - 0.25, Math.abs(z + 0.03 - 0.06 * Math.sin(Math.PI * clamp(v, 0, 1)) * (1 - (x / 0.3) ** 2)) - 0.014) * 0.8;
    }, [0, 0.47, 0], 0.4), (x, y) => ({ mat: Math.abs(x - 0.06) < 0.055 && Math.abs(y - 0.38) < 0.055 ? navy : fract((y + 0.03) / 0.17) < 0.5 ? coral : white, tone: 1 }))
    .with(captain, [0.05, 0.05, 0.17], 0.55, 1.4), RAFT, { yaw: 0.35, size: 0.92, part: raft });

  // ── a cruise ship that never stops ──
  const FAR = 2.33;
  const liner = scene.part({});
  const SHIP: Vec3 = [FAR * Math.sin(-2.24), 0.03, FAR * Math.cos(-2.24)];
  const deck = (y: number, w: number, long: number, back: number) => box(0, y, back, w, 0.038, long, 0.02);
  scene.put(new Thing()
    .add(shape((x, y, z) => {
      const w = 0.085 * (z > 0.12 ? Math.sqrt(Math.max(0.002, 1 - ((z - 0.12) / 0.3) ** 2)) : 1);
      return Math.max(Math.abs(x) - w * (0.8 + 1.2 * clamp(y, 0, 0.16)), -0.36 - z, z - 0.42, y - 0.13 - 0.1 * Math.max(0, z) ** 2, -0.06 - y) * 0.8;
    }, [0, 0.03, 0.02], 0.45), (_x, y) => (y > 0.098 ? { mat: white, tone: 1 } : y > 0.07 ? red : { mat: navy, tone: 1 }))
    .add(together(deck(0.165, 0.076, 0.27, -0.05), deck(0.24, 0.064, 0.21, -0.07), deck(0.31, 0.05, 0.13, -0.05)), (_x, y, _z, nx) => (Math.abs(nx) > 0.6 && [0.165, 0.24].some((v) => Math.abs(y - v) < 0.014) ? { mat: lit, tone: 1 } : { mat: white, tone: 1 }))
    .add(together(...[-0.13, -0.01].map((z) => tipped(cylinder(0, 0.4, z, 0.032, 0.07, 0.006), [0, 0.33, z], [1, 0, 0], -0.16))), (_x, y) => (y > 0.43 ? { mat: black, tone: 1.4 } : y > 0.4 ? white : red)), SHIP, { yaw: Math.atan2(-SHIP[2], SHIP[0]), size: 1.5, part: liner });

  // ── a flare ──
  const TUBE = on(0.16, 0.66);
  scene.add(tipped(cylinder(TUBE[0], TUBE[1] + 0.1, TUBE[2], 0.03, 0.12, 0.008), TUBE, [0, 0, 1], -0.14), (_x, y) => ({ mat: y > TUBE[1] + 0.17 ? white : red, tone: 1.1 }), { part: land });
  const glare = kit.mat("flare", { surface: "cloth", gain: 1.2, glow: 1, soft: true });
  const spark = kit.mat("spark", { surface: "light", gain: 1.1, glow: 1, soft: true });
  const HIGH: Vec3 = [TUBE[0] + 0.16, 2.3, TUBE[2]];
  const trail = burstOf(scene, { speed: 0.12, gravity: 0.1, seconds: 1.3 }, Array.from({ length: 46 }, (_, k) => {
    const u = k / 45;
    return { at: [mix(TUBE[0] + 0.02, HIGH[0], u), mix(TUBE[1] + 0.26, HIGH[1], u), HIGH[2]] as Vec3, faces: [0, 0, 1] as Vec3, r: 0.034 - 0.014 * u, mat: k % 3 ? spark : glare, start: u, light: [1, 1, 0, 0] as [number, number, number, number] };
  }));
  const star = scene.burst({ at: HIGH, count: 110, mat: [glare, spark, glare], r: 0.042, speed: 1.15, gravity: 0.55, seconds: 2.3, ball: true, light: [1, 1, 0, 0] });

  // ── the whale wakes ──
  const BLOW = ahead(1.5);
  const spray = [kit.mat("splash"), white];
  const spout = scene.burst({ at: [BLOW[0], RISE + YC + TALL, BLOW[2]], count: 130, mat: spray, r: 0.044, speed: 2.5, gravity: 3.1, seconds: 1.7, spread: 0.3, wide: 0.05 });
  const foam = burstOf(scene, { speed: 0.8, gravity: 2.1, seconds: 1.2 }, Array.from({ length: 150 }, (_, k) => {
    const a = (k / 150) * TAU;
    const [along, side] = [Math.cos(a), Math.sin(a)];
    const at = ahead(along * 2.2, side * 1.2 * round(along * 0.9));
    return { at: [at[0], 0.04, at[2]] as Vec3, faces: [at[0] * 0.3, 1, at[2] * 0.3] as Vec3, r: 0.03 + 0.02 * ((k * 7) % 3) * 0.5, mat: spray[k % 2], start: fract(k * 0.618) };
  }));

  const up = (part: number) => act.go(part, 9, { move: [0, RISE, 0] });
  scene.spot("Drop a coconut on the crab", [CROWN[0], CROWN[1], CROWN[2]], 0.3, act.swing(palm, 1.5, { turn: 0.07 }), act.go(nut, 3, { move: DOWN, turn: 2.6 }), act.burst(bonk, 1.0), act.hop(crabby, 0.5, 0.05, { after: 1.05 }), act.hop(crabby, 0.7, 0.22, { after: 1.75 }));
  scene.spot("Dance with the crab", [CRAB[0], CRAB[1] + 0.14, CRAB[2]], 0.26, act.spin(crabby, 1.6, 2, { move: [0, 0.12, 0] }), act.swing(crabby, 1.6, { move: [0.14, 0, 0], after: 1.6 }));
  scene.spot("Rock the sailor's hammock", [MID[0], MID[1] - 0.12, MID[2] + 0.08], 0.4, act.swing(hammock, 3, { turn: 0.5 }), act.burst(snore, 0.2));
  scene.spot("Play the gramophone", [TOP[0], TOP[1] + 0.22, TOP[2] + 0.06], 0.27, act.swing(horn, 2.6, { turn: 0.16 }), act.burst(tune), act.hop(crabby, 0.6, 0.1, { after: 0.4 }), act.hop(crabby, 0.6, 0.1, { after: 1.05 }), act.hop(crabby, 0.6, 0.1, { after: 1.7 }));
  scene.spot("Reel in an old boot", [TIP[0], TIP[1] - 0.16, TIP[2]], 0.3, act.go(rod, 3.6, { turn: 0.62 }), act.burst(drip, 0.45));
  scene.spot("Read the letter in the bottle", [BOTTLE[0], BOTTLE[1] + 0.1, BOTTLE[2]], 0.28, act.swing(bottle, 1.4, { turn: 0.3 }), act.go(letter, 6, { move: [0, 1.12, 0] }));
  scene.spot("Let the hen sail round", { who: sails, at: [RAFT[0], RAFT[1] + 0.28, RAFT[2]] }, 0.34, act.spin(raft, 3.4, 1, { move: [0, 0, 0.16] }));
  scene.spot("Let the liner sail right past", [SHIP[0], 0.32, SHIP[2]], 0.42, act.spin(liner, 14, -1));
  scene.spot("Send up a flare", [TUBE[0], TUBE[1] + 0.12, TUBE[2]], 0.17, act.burst(trail), act.burst(star, 0.32));
  scene.spot("Light or put out the fire", [FIRE[0], FIRE[1] + 0.14, FIRE[2]], 0.2, act.lamps(1));
  scene.spot("Switch the lantern on the mast", [MAST[0] - 0.24, MAST[1] + 0.92, MAST[2]], 0.2, act.lamps(0));
  scene.spot("Wake the whale under the island", [-0.2, 0.12, 0.5], 1.05, ...[land, palm, hammock, crabby, nut, rod, horn, flame, whale].map(up), act.go(tail, 9, { move: [0, RISE, 0], turn: 2.0 }), act.burst(foam, 0.7), act.burst(spout, 2.6), act.burst(spout, 4.5), act.burst(foam, 7.2));
  return scene;
}

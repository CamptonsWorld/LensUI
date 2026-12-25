import { goat } from "../animals";
import { burstOf, gabled, leaning, person } from "../extras";
import { Kit } from "../kit";
import { LINE, land } from "../line";
import { COLOURS, pane, railway } from "../railway";
import { act, Scene, Thing } from "../sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, together, uneven, type Shape, type Vec3 } from "../shapes";

export function snowPass(): Scene {
  const scene = new Scene("snow-pass", "Snow pass", { ...COLOURS, bloom: "#B489FF", roof: "#9C4A3E" });
  scene.about = "A mountain railway in the snow, cut open. Three bears, a miner and a yeti live right above the tunnel.";
  scene.words = "train railway steam express tunnel mountain alps snow winter ski skier cable car gondola yeti bears crystal mine miner ibex goat climber ice waterfall rescue dog chapel bell avalanche";
  const kit = new Kit(scene, 811);
  const { rnd } = kit;
  // Where the mountain is cut open, how far back the tunnel goes, and where the floor of the rooms lies.
  const [CUT, WALL, FLOOR] = [0.56, -0.28, 0.86];
  const inside = (x: number) => x > -2.28 && x < 1.98;
  const line = railway(scene, kit, { masts: [-5.2, -3.9, -2.56, 2.2, 3.5, 4.8], wires: (x) => !inside(x) });
  const [snow, rock, stone, dark, black, white, brass, red, lit, metal] = [kit.mat("snow", { gain: 1.36, glow: 0.24 }), kit.mat("rock"), kit.mat("stone"), kit.mat("dark"), kit.mat("black"), kit.mat("white", { glow: 0.42 }), kit.mat("brass"), line.red, kit.mat("lit"), kit.mat("metal")];
  kit.mat("sand", { glow: 0.5 });
  const [timber, icy, cave, fur, brown, blue, violet] = [
    kit.mat("timber", { surface: "wood", gain: 1.12, glow: 0.4, grain: 0.1 }),
    kit.mat("icy", { surface: "water", gain: 1.28, glow: 0.36, grain: 0.08 }),
    kit.mat("cave", { surface: "rock", gain: 0.62, glow: 0.42, grain: 0.14 }),
    kit.mat("fur", { surface: "snow", gain: 1.1, glow: 0.62, grain: 0.24 }),
    kit.mat("brown", { surface: "wood", gain: 1.3, glow: 0.56, grain: 0.1 }),
    kit.mat("blue", { surface: "water", gain: 0.92, glow: 0.5, grain: 0.06 }),
    kit.mat("violet", { surface: "bloom", gain: 0.96, glow: 0.62, grain: 0.08 }),
  ];

  // ── the land: a ski slope on the left, flat snow in front ──
  const ends = (x: number) => clamp((LINE.half - Math.abs(x)) / 0.9, 0, 1);
  const slope = (x: number, z: number) => ends(x) * clamp((-0.46 - z) * 2.4, 0, 1) * (0.3 * Math.max(0, Math.min(x, -1.9) + 4.4) + 0.5 * Math.max(0, -0.5 - z)) * clamp((2.4 - x) * 2, 0, 1);
  const ground = land(scene, {
    hill: (x, z) => slope(x, z) + 0.03 * noise(x * 2, 1, z * 2) * clamp((-0.5 - z) * 4, 0, 1),
    paint: (x, y, z, up, below) => {
      if ((up > 0.45 && below < 0.08) || below < 0.1 + 0.04 * noise(x * 5, 2, z * 5)) return { mat: snow, tone: 0.98 + 0.06 * noise(x * 2.4, 1, z * 2.4) };
      return { mat: rock, tone: (fract((y + 0.1 * noise(x * 1.1, y, 4)) / 0.2) < 0.45 ? 1.06 : 0.74) + 0.12 * noise(x * 7, y * 7, 2) };
    },
  });

  // ── the mountain, cut open: a gallery for the trains, and three rooms above it ──
  const RIDGE: [number, number][] = [[-9, -0.4], [-2.5, -0.4], [-2.3, 0.52], [-2.1, 1.12], [-1.8, 1.52], [-1.32, 1.8], [-0.95, 1.66], [-0.5, 1.8], [-0.05, 2.12], [0.22, 2.02], [0.6, 1.74], [0.95, 1.6], [1.36, 1.72], [1.72, 1.52], [1.96, 1.05], [2.12, 0.4], [2.24, -0.4], [9, -0.4]];
  const ridge = (x: number) => {
    const i = Math.max(1, RIDGE.findIndex(([at]) => at >= x));
    const [a, b] = [RIDGE[i - 1], RIDGE[i]];
    return mix(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]), 0, 1));
  };
  const top = (x: number, z: number) => ridge(x + 0.05 * noise(x * 4, 3, z * 4)) - 0.16 * clamp(z + 0.5, 0, 1.1) - 0.24 * clamp(-0.9 - z, 0, 1) + 0.05 * noise(x * 5, 1, z * 5);
  /** A room: its middle, half its width, how high it is, and how far back. */
  const ROOMS = { bears: [-1.14, 0.52, 0.5, -0.12], yeti: [0.16, 0.6, 0.56, -0.12], mine: [1.34, 0.36, 0.55, -0.12] } as const;
  const room = ([cx, wide, high, back]: readonly [number, number, number, number], x: number, y: number, z: number) => {
    const [dx, dy] = [Math.abs(x - cx) - wide + 0.14, Math.abs(y - FLOOR - high / 2) - high / 2 + 0.14];
    const round = flat(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - 0.14;
    // The floor is flat right into its corners.
    return Math.max(Math.min(round, Math.max(Math.abs(x - cx) - wide, Math.abs(y - FLOOR - 0.12) - 0.12)), back - z);
  };
  const tunnel = (_x: number, y: number, z: number) => Math.max(y - 0.69 - 0.03 * Math.sin((z - 0.14) * 3), WALL - z);
  const hollow = (x: number, y: number, z: number) => Math.min(tunnel(x, y, z), room(ROOMS.bears, x, y, z), room(ROOMS.yeti, x, y, z), room(ROOMS.mine, x, y, z));
  scene.add(shape((x, y, z) => Math.max((y - top(x, z)) * 0.4, z - CUT - 0.012 * noise(x * 8, y * 8, 3), LINE.back - z, -0.05 - y, -hollow(x, y, z)) * 0.85, [-0.1, 0.9, -0.6], 3), (x, y, z, _nx, ny, nz) => {
    const under = top(x, z) - y;
    if (z < CUT - 0.05 && under > 0.12) {
      if (y < 0.75 && z > WALL - 0.05) return { mat: cave, tone: (ny < -0.5 ? 0.8 : fract((y + (Math.floor(y / 0.12) % 2) * 0.1) / 0.24) < 0.5 ? 1.25 : 1.1) + 0.1 * noise(x * 7, y * 7, z * 7) };
      if (room(ROOMS.bears, x, y, z) < 0.04) return { mat: timber, tone: ny > 0.6 ? 0.82 + 0.1 * (Math.floor(x / 0.09) % 2) : fract(x / 0.13) < 0.12 ? 0.86 : 1.1 };
      if (room(ROOMS.yeti, x, y, z) < 0.04) return { mat: icy, tone: ny > 0.6 ? 0.96 : 0.84 + 0.14 * noise(x * 6, y * 6, z * 6) };
      if (room(ROOMS.mine, x, y, z) < 0.04) return { mat: cave, tone: 1.0 + 0.24 * noise(x * 8, y * 8, z * 8) };
    }
    if (ny > 0.42 && under < 0.2) return snow;
    if (nz > 0.6 && z > CUT - 0.05) {
      if (under < 0.11 + 0.05 * noise(x * 6, 1, 1)) return { mat: snow, tone: 0.96 };
      if (hollow(x, y, z) < 0.045) return { mat: stone, tone: 1.24 };
      return { mat: rock, tone: (fract((y + 0.12 * x + 0.08 * noise(x * 2, y, 4)) / 0.3) < 0.42 ? 0.98 : 0.8) + 0.12 * noise(x * 8, y * 8, 2) };
    }
    return noise(x * 4, y * 3, z * 4) > 0.3 ? snow : { mat: rock, tone: 0.95 + 0.14 * noise(x * 6, y * 6, z * 6) };
  });
  for (const x of [-2.22, 1.92]) scene.add(box(x, 0.77, 0.14, 0.075, 0.085, 0.43, 0.012), (_x, _y, z) => ({ mat: stone, tone: fract(z / 0.18) < 0.12 ? 0.8 : 1.26 }));
  for (const x of [-1.36, -0.5, 0.36, 1.2]) scene.add(together(box(x, 0.34, CUT - 0.02, 0.026, 0.35, 0.026, 0.006), box(x, 0.66, CUT - 0.02, 0.13, 0.024, 0.028, 0.006)), dark);
  for (const x of [-1.8, -0.93, -0.07, 0.78, 1.6]) {
    scene.add(ellipsoid(x, 0.4, WALL + 0.05, 0.034, 0.042, 0.03), kit.mat("lit2"), { shadow: false });
    scene.lamp([x, 0.4, WALL + 0.16], { reach: 0.66, power: 0.7, group: 1 });
  }

  // ── the three bears ──
  const bear = (r: number): Thing =>
    new Thing()
      .add(melted(0.03, ellipsoid(0, -r * 1.9, -0.01, r * 1.25, r * 1.6, r), sphere(0, 0, 0, r)), brown)
      .add(together(sphere(-r * 0.74, r * 0.78, 0, r * 0.36), sphere(r * 0.74, r * 0.78, 0, r * 0.36)), { mat: brown, tone: 0.86 })
      .add(ellipsoid(0, -r * 0.24, r * 0.84, r * 0.46, r * 0.36, r * 0.36), { mat: timber, tone: 1.3 })
      .add(ellipsoid(0, -r * 0.06, r * 1.18, r * 0.2, r * 0.15, r * 0.1), black)
      .disc({ at: [-r * 0.4, r * 0.3, r * 0.98], faces: [-0.3, 0.2, 1], r: r * 0.17, mat: black })
      .disc({ at: [r * 0.4, r * 0.3, r * 0.98], faces: [0.3, 0.2, 1], r: r * 0.17, mat: black });
  const BED = FLOOR + 0.1;
  const [parents, cub] = [scene.part(), scene.part()];
  for (const [x, r, part] of [[-1.41, 0.092, parents], [-1.12, 0.082, parents], [-0.87, 0.064, cub]] as const) {
    scene.put(leaning(bear(r), [1, 0, 0], -0.12), [x, BED + 0.105, 0.09], { part });
    scene.add(box(x, BED + 0.075, -0.01, r * 1.35, 0.075, 0.035, 0.03), { mat: white, tone: 1.05 });
  }
  scene.add(together(box(-1.14, FLOOR + 0.17, -0.085, 0.46, 0.17, 0.02, 0.012), box(-1.14, FLOOR + 0.04, 0.2, 0.44, 0.04, 0.27, 0.012)), { mat: blue, tone: 0.8 });
  scene.add(box(-1.14, BED - 0.01, 0.29, 0.43, 0.055, 0.18, 0.04), (_x, _y, z) => (z < 0.18 ? { mat: white, tone: 1.05 } : { mat: red, tone: 1.02 }));
  const lantern = scene.part({ pivot: [-1.27, 1.34, 0.12], axis: [0, 0, 1], swing: 0.05, beats: 6 });
  scene.add(pole([-1.27, 1.37, 0.12], [-1.27, 1.24, 0.12], 0.01), black, { part: lantern });
  scene.add(ellipsoid(-1.27, 1.205, 0.12, 0.034, 0.036, 0.034), lit, { part: lantern, shadow: false });
  scene.lamp([-1.2, 1.2, 0.3], { reach: 0.7, power: 0.75 });

  // ── the yeti at home: an armchair, a fire, and very large feet ──
  const Y: Vec3 = [0.02, FLOOR, 0.06];
  const shaggy = (s: Shape) => shape((x, y, z) => (s.dist(x, y, z) + 0.016 * noise(x * 16, y * 7, z * 16)) * 0.8, s.centre, s.reach + 0.03);
  scene.add(melted(0.02, box(Y[0], FLOOR + 0.17, Y[2] - 0.12, 0.21, 0.17, 0.05, 0.04), box(Y[0], FLOOR + 0.075, Y[2] + 0.02, 0.2, 0.07, 0.13, 0.03), capsule([Y[0] - 0.2, FLOOR + 0.17, Y[2] - 0.08], [Y[0] - 0.2, FLOOR + 0.16, Y[2] + 0.13], 0.042), capsule([Y[0] + 0.2, FLOOR + 0.17, Y[2] - 0.08], [Y[0] + 0.2, FLOOR + 0.16, Y[2] + 0.13], 0.042)), { mat: red, tone: 0.98 });
  const [yeti, feet] = [scene.part({ pivot: [Y[0], FLOOR + 0.12, Y[2]], axis: [0, 0, 1], swing: 0.03, beats: 2 }), scene.part({ pivot: [Y[0] + 0.01, FLOOR + 0.12, Y[2] + 0.1], axis: [0, 0, 1] })];
  scene.put(
    new Thing()
      .add(shaggy(melted(0.07, ellipsoid(0, 0.2, 0, 0.15, 0.15, 0.11), ellipsoid(0, 0.38, 0.03, 0.115, 0.11, 0.1))), (_x, y) => ({ mat: fur, tone: 0.9 + 0.3 * y }))
      .add(shaggy(together(capsule([-0.13, 0.27, 0.03], [-0.19, 0.17, 0.12], 0.042), capsule([0.13, 0.27, 0.03], [0.2, 0.2, 0.12], 0.042))), { mat: fur, tone: 0.94 })
      .add(ellipsoid(0, 0.372, 0.1, 0.075, 0.068, 0.045), { mat: blue, tone: 1.15 }, { shadow: false })
      .disc({ at: [-0.032, 0.395, 0.147], faces: [-0.1, 0.1, 1], r: 0.015, mat: black })
      .disc({ at: [0.032, 0.395, 0.147], faces: [0.1, 0.1, 1], r: 0.015, mat: black })
      .disc({ at: [-0.018, 0.342, 0.145], faces: [0, 0, 1], r: 0.0095, mat: white })
      .disc({ at: [0, 0.338, 0.147], faces: [0, 0, 1], r: 0.0095, mat: white })
      .disc({ at: [0.018, 0.342, 0.145], faces: [0, 0, 1], r: 0.0095, mat: white }),
    Y,
    { part: yeti }
  );
  for (const x of [-0.075, 0.095]) {
    scene.put(
      new Thing()
        .add(shaggy(capsule([0, 0.12, 0.08], [0, 0.1, 0.24], 0.05)), { mat: fur, tone: 0.96 })
        .add(ellipsoid(0, 0.135, 0.29, 0.058, 0.088, 0.03), { mat: blue, tone: 1.1 })
        .add(together(...[-0.042, -0.014, 0.014, 0.042].map((dx) => sphere(dx, 0.222 - 3 * dx * dx, 0.29, 0.0175))), { mat: blue, tone: 1.3 }),
      [Y[0] + x, FLOOR, Y[2]],
      { part: feet }
    );
  }
  scene.add(cylinder(Y[0] + 0.2, FLOOR + 0.24, Y[2] + 0.15, 0.03, 0.03, 0.006), { mat: brass, tone: 1.25 }, { part: yeti });
  const hearth = kit.mat("hearth", { surface: "light", gain: 1, glow: 0.9, grain: 0.05, soft: true });
  const H: Vec3 = [0.58, FLOOR, -0.03];
  scene.add(shape((x, y, z) => Math.max(box(H[0], FLOOR + 0.17, H[2], 0.13, 0.17, 0.08, 0.02).dist(x, y, z), -Math.max(Math.abs(x - H[0]) - 0.08, y - FLOOR - 0.2, 0.01 - z)), [H[0], FLOOR + 0.17, H[2]], 0.26), (x, y, z) => ({ mat: z < 0.035 && Math.abs(x - H[0]) < 0.085 && y < FLOOR + 0.2 ? black : stone, tone: 0.9 + 0.3 * fract(Math.sin(Math.floor(x / 0.07) * 5 + Math.floor(y / 0.06) * 9) * 41) }));
  scene.add(pole([H[0], FLOOR + 0.32, H[2]], [H[0], 1.98, H[2] - 0.3], 0.05), { mat: stone, tone: 1.3 });
  for (let i = 0; i < 26; i++) scene.disc({ at: [H[0] + kit.between(-0.055, 0.055), FLOOR + 0.03 + 0.11 * rnd() ** 1.5, 0.045], faces: [0, 0.3, 1], r: 0.02, mat: hearth, tone: i % 3 ? 1 : 0.7 });
  scene.lamp([H[0] - 0.02, FLOOR + 0.12, 0.2], { reach: 0.6, power: 0.8 });
  scene.put(kit.smoke(10, line.steam, 0.045), [H[0], 2.02, H[2] - 0.3]);
  scene.add(ellipsoid(0.1, FLOOR + 0.008, 0.36, 0.34, 0.012, 0.14), (x, _y, z) => (flat((x - 0.1) / 0.34, (z - 0.36) / 0.14) > 0.72 ? white : red));
  // A shelf with three snow globes, and a picture of the yeti's mother.
  scene.add(box(-0.32, FLOOR + 0.27, -0.06, 0.1, 0.012, 0.045, 0.004), dark);
  for (const [i, mat] of [red, violet, brass].entries()) scene.add(sphere(-0.385 + i * 0.065, FLOOR + 0.31, -0.05, 0.026), mat);

  // ── the miner and the crystals ──
  const gems: Vec3[] = [[1.55, 0.32, -0.35], [1.63, 0.2, 0.5], [1.47, 0.18, -0.7], [1.04, 0.16, 0.4], [1.57, 0.13, 0.9]];
  for (const [i, [x, h, lean]] of gems.entries()) scene.add(shape((X, Y2, Z) => { const [u, v, w] = [X - x - lean * (Y2 - FLOOR) * 0.6, Y2 - FLOOR, Z - 0.02 - i * 0.045]; const wide = 0.055 * (h / 0.22) ** 0.5; return Math.max(Math.abs(u) + Math.abs(w) - wide * clamp((h - v) / (h * 0.35), 0, 1), -v, v - h) * 0.6; }, [x, FLOOR + h / 2, 0.05], h * 0.7), (X) => ({ mat: violet, tone: X < x + 0.004 ? 1.25 : 0.95 }), { shadow: false });
  scene.lamp([1.3, FLOOR + 0.3, 0.42], { reach: 0.5, power: 0.5 });
  const M: Vec3 = [1.17, FLOOR, 0.3];
  scene.put(person(kit, { coat: red, legs: blue, hat: "cap", hatMat: white }), M, { yaw: 0.8, size: 0.86 });
  scene.add(sphere(M[0] + 0.045, FLOOR + 0.355, M[2] + 0.055, 0.02), lit, { shadow: false });
  const PICK: Vec3 = [M[0] + 0.09, FLOOR + 0.16, M[2] + 0.07];
  const pick = scene.part({ pivot: PICK, axis: [0, 0, 1] });
  scene.add(pole(PICK, [PICK[0] + 0.03, PICK[1] + 0.22, PICK[2]], 0.014), timber, { part: pick });
  scene.add(together(capsule([PICK[0] + 0.03, PICK[1] + 0.215, PICK[2]], [PICK[0] - 0.07, PICK[1] + 0.175, PICK[2]], 0.017), capsule([PICK[0] + 0.03, PICK[1] + 0.215, PICK[2]], [PICK[0] + 0.13, PICK[1] + 0.175, PICK[2]], 0.017)), { mat: metal, tone: 1.1 }, { part: pick });

  // ── the frozen waterfall and the cliff it hangs from ──
  const cliff = (x: number, z: number) => 1.12 + 0.1 * Math.sin(x * 2.2) + 0.06 * noise(x * 4, 2, z * 4) - 0.9 * clamp((x - 3.5) / 1.3, 0, 1);
  scene.add(shape((x, y, z) => Math.max((y - cliff(x, z)) * 0.6, 2.24 + 0.05 * noise(y * 5, 1, z * 5) - x, x - 4.85, z + 0.56 + 0.05 * noise(x * 4, y * 4, 1) + 0.12 * y, LINE.back - z, -0.05 - y) * 0.75, [3.5, 0.5, -1.2], 1.8), (x, y, z, _nx, ny) =>
    ny > 0.42 || cliff(x, z) - y < 0.06 ? snow : { mat: rock, tone: (fract((y + 0.05 * noise(x * 3, y, 2)) / 0.22) < 0.5 ? 1.0 : 0.84) + 0.14 * noise(x * 7, y * 7, z * 7) });
  const FALL = 2.62;
  const frozen: Shape[] = [];
  for (let i = 0; i < 15; i++) {
    const x = FALL - 0.29 + i * 0.0415;
    const low = 0.02 + (i % 3 === 1 ? 0 : 0.16 + 0.3 * rnd());
    frozen.push(pole([x, 1.16, -0.66 + 0.05 * Math.sin(i)], [x, low, -0.52 + 0.05 * Math.sin(i * 1.7)], 0.034, 0.014));
  }
  scene.add(melted(0.03, ...frozen, box(FALL, 1.13, -0.78, 0.3, 0.035, 0.2, 0.03)), (x, y) => ({ mat: icy, tone: 0.98 + 0.2 * Math.sin(x * 55) + 0.1 * Math.sin(y * 14 + x * 20) }));
  scene.add(ellipsoid(FALL, 0.0, -0.46, 0.4, 0.035, 0.1), { mat: icy, tone: 1.12 });
  const C: Vec3 = [2.6, 0.56, -0.44];
  const climber = scene.part({ pivot: [C[0], 1.2, C[2] - 0.1], axis: [0, 0, 1] });
  scene.put(new Thing()
    .add(together(capsule([-0.03, 0.02, 0], [-0.03, 0.12, 0.02], 0.024), capsule([0.05, 0.05, -0.02], [0.03, 0.14, 0.03], 0.024)), dark)
    .add(ellipsoid(0, 0.2, 0.02, 0.055, 0.08, 0.05), { mat: red, tone: 1.1 })
    .add(together(capsule([-0.045, 0.24, 0], [-0.09, 0.35, -0.03], 0.022), capsule([0.045, 0.24, 0], [0.08, 0.31, -0.03], 0.022)), { mat: red, tone: 1.1 })
    .add(sphere(0, 0.31, 0.02, 0.046), { mat: white, tone: 1.05 })
    .add(together(pole([-0.09, 0.35, -0.02], [-0.1, 0.41, -0.05], 0.011), pole([0.08, 0.31, -0.02], [0.09, 0.38, -0.05], 0.011)), black), C, { size: 1.05, part: climber });
  for (let y = 0.82; y < 1.2; y += 0.014) scene.disc({ at: [C[0], y, C[2] - 0.0], faces: [0, 0.2, 1], r: 0.0085, mat: red, moves: 32 + climber });

  // ── an ibex on the shoulder of the mountain ──
  const I: Vec3 = [1.86, 1.2, 0.02];
  scene.add(uneven(box(1.84, 1.06, -0.02, 0.12, 0.13, 0.14, 0.03), 0.03, 9, 4), (_x, _y, _z, _nx, ny) => (ny > 0.5 ? snow : rock));
  const ibex = scene.part({ pivot: [I[0], I[1], I[2]], axis: [0, 0, 1] });
  scene.put(goat(kit, timber), I, { yaw: Math.PI / 2, size: 0.95, part: ibex });

  // ── ammonites in the rock below the line ──
  for (const [x, y, size] of [[-3.3, -0.26, 0.12], [0.62, -0.3, 0.15], [2.3, -0.24, 0.1]] as const) for (let k = 0; k < 74; k++) {
    const [a, r] = [k * 0.23, size * (0.12 + 0.88 * (k / 74))];
    scene.disc({ at: [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.92, LINE.front + 0.012], faces: [0, 0.1, 1], r: 0.0165, mat: line.cream, tone: 0.82 });
  }

  // ── the village on the slope: a chalet, a chapel, pines, a skier, a cable car ──
  const on = (x: number, z: number): Vec3 => [x, ground(x, z), z];
  const boards = (mat: number) => (_x: number, y: number) => ({ mat, tone: fract(y / 0.075) < 0.2 ? 0.84 : 1.06 });
  const snowy = (_x: number, _y: number, _z: number, _nx: number, ny: number) => (ny > 0.2 ? snow : { mat: dark, tone: 1.1 });
  const chalet = gabled({ w: 0.27, d: 0.22, h: 0.27, up: 0.17, walls: boards(timber), roof: snowy }).add(box(0, 0.255, 0.25, 0.27, 0.012, 0.035, 0.004), dark).add(box(0, 0.09, 0.225, 0.045, 0.09, 0.008, 0.004), dark);
  for (const [x, y] of [[-0.16, 0.12], [0.16, 0.12], [-0.12, 0.34], [0, 0.34], [0.12, 0.34]] as const) pane(chalet, kit, x, y, 0.232, 0.085, 0.085);
  chalet.add(box(0.13, 0.46, -0.08, 0.035, 0.12, 0.035, 0.006), stone).with(kit.smoke(8, line.steam, 0.04), [0.13, 0.6, -0.08]);
  scene.put(chalet, on(-3.86, -1.42), { yaw: 0.12, size: 1.05 });
  scene.put(chalet, on(-5.05, -1.3), { yaw: 0.2 });
  const K: Vec3 = on(-3.06, -0.92);
  const chapel = gabled({ w: 0.17, d: 0.15, h: 0.25, up: 0.16, walls: boards(red), roof: snowy })
    .add(box(0, 0.36, 0.12, 0.062, 0.36, 0.062, 0.006), { mat: red, tone: 1.12 })
    .add(cone(0, 0.84, 0.12, 0.1, 0.004, 0.13), { mat: dark, tone: 1.2 })
    .add(sphere(0, 0.98, 0.12, 0.016), brass)
    .add(box(0, 0.075, 0.185, 0.034, 0.075, 0.006, 0.004), dark);
  for (const x of [-0.115, 0.115]) pane(chapel, kit, x, 0.17, 0.158, 0.045, 0.1);
  for (let i = 0; i < 20; i++) chapel.disc({ at: [-0.03 + 0.02 * (i % 4), 0.565 + 0.02 * Math.floor(i / 4), 0.185], faces: [0, 0, 1], r: 0.0145, mat: black });
  scene.put(chapel, K);
  const bell = scene.part({ pivot: [K[0], K[1] + 0.65, K[2] + 0.2], axis: [0, 0, 1] });
  scene.add(cone(K[0], K[1] + 0.605, K[2] + 0.2, 0.036, 0.014, 0.034), { mat: brass, tone: 1.3 }, { part: bell });
  const RUN: [Vec3, Vec3] = [[-2.62, 0, -1.62], [-3.98, 0, -0.6]];
  for (const end of RUN) end[1] = slope(end[0], end[2]) + 0.03;
  const down: Vec3 = [RUN[1][0] - RUN[0][0], RUN[1][1] - RUN[0][1], RUN[1][2] - RUN[0][2]];
  const heading = Math.atan2(down[0], down[2]);
  const skier = scene.part({ pivot: [RUN[0][0], RUN[0][1], RUN[0][2]] });
  scene.put(new Thing().with(leaning(person(kit, { coat: red, legs: "dark", hat: "hood", hatMat: blue }), [1, 0, 0], 0.22), [0, 0.02, 0]).add(together(box(-0.04, 0.0, 0.03, 0.016, 0.01, 0.24, 0.004), box(0.04, 0.0, 0.03, 0.016, 0.01, 0.24, 0.004), pole([-0.12, 0.2, 0.02], [-0.16, 0.02, -0.1], 0.01), pole([0.12, 0.2, 0.02], [0.16, 0.02, -0.1], 0.01)), { mat: metal, tone: 0.8 }), RUN[0], { yaw: heading, size: 0.72, part: skier });
  for (const [x, z, h] of [[-3.28, -1.78, 0.62], [-2.98, -1.84, 0.5], [-4.56, -1.7, 0.7], [-4.66, -1.0, 0.5], [-5.5, -0.9, 0.5], [-3.5, -0.62, 0.36], [-4.36, -1.86, 0.5], [3.1, -0.62, 0.5], [3.72, -0.7, 0.6], [4.4, -0.66, 0.5], [5.3, -0.9, 0.56], [5.0, -1.5, 0.7]] as const) scene.put(kit.pine(h, h * 0.36, { snow: 0.5, tiers: 4 }), x > 2 ? [x, 0, z + 0.12] : on(x, z), { yaw: h * 9 });
  for (const [x, z, h] of [[2.96, -1.1, 0.42], [3.4, -1.4, 0.5], [-1.62, -0.6, 0.3]] as const) scene.put(kit.pine(h, h * 0.36, { snow: 0.5, tiers: 3 }), [x, x > 0 ? cliff(x, z) - 0.03 : top(x, z) - 0.03, z], { yaw: h * 5 });
  const [LOW, HIGH]: Vec3[] = [[-4.9, 0.98, -1.05], [-1.3, 2.0, -0.7]];
  for (let k = 0; k <= 260; k++) { const u = k / 260; scene.disc({ at: [mix(LOW[0], HIGH[0], u), mix(LOW[1], HIGH[1], u) - 0.12 * Math.sin(Math.PI * u), mix(LOW[2], HIGH[2], u)], faces: [0, 0.3, 1], r: 0.0085, mat: kit.mat("iron") }); }
  scene.add(pole([LOW[0], ground(LOW[0], LOW[2]) - 0.05, LOW[2]], [LOW[0], LOW[1] + 0.06, LOW[2]], 0.03), dark);
  scene.add(pole([HIGH[0], 1.6, HIGH[2]], [HIGH[0], HIGH[1] + 0.05, HIGH[2]], 0.026), dark);
  const mid: Vec3 = [mix(LOW[0], HIGH[0], 0.52), mix(LOW[1], HIGH[1], 0.52) - 0.12, mix(LOW[2], HIGH[2], 0.52)];
  const car = scene.part({ pivot: mid, axis: [0, 0, 1], move: [(HIGH[0] - LOW[0]) * 0.34, (HIGH[1] - LOW[1]) * 0.34, (HIGH[2] - LOW[2]) * 0.34], beats: 1 });
  scene.put(new Thing()
    .add(together(pole([0, 0, 0], [0, -0.1, 0], 0.011), box(0, 0.004, 0, 0.04, 0.012, 0.012, 0.004)), black)
    .add(box(0, -0.2, 0, 0.13, 0.1, 0.08, 0.03), (x, y, _z, _nx, ny) => (y > -0.19 && y < -0.13 && ny < 0.6 && fract((x + 0.13) / 0.0867) > 0.2 ? { mat: lit, tone: 0.92 } : { mat: red, tone: ny > 0.6 ? 1.1 : 1 })), mid, { size: 1.1, part: car });

  // ── in front: a dog that has found somebody, and a snowman ──
  const D: Vec3 = [-1.72, 0, 1.02];
  const dog = scene.part({ pivot: [D[0] - 0.1, 0.03, D[2]], axis: [0, 0, 1] });
  scene.put(new Thing()
    .add(melted(0.025, ellipsoid(0, 0.135, -0.02, 0.06, 0.06, 0.11), ellipsoid(0, 0.215, 0.11, 0.052, 0.05, 0.052), ellipsoid(0, 0.195, 0.165, 0.03, 0.026, 0.03)), (x, y, z) => ({ mat: z > 0.14 || (z > 0.08 && Math.abs(x) < 0.018) || y < 0.1 ? white : brown, tone: 1.05 }))
    .add(together(...[[-1, 0.06], [1, 0.06], [-1, -0.09], [1, -0.09]].map(([s, z]) => capsule([s * 0.034, 0.1, z], [s * 0.036, 0.015, z + 0.01], 0.02))), { mat: white, tone: 0.98 })
    .add(together(ellipsoid(-0.052, 0.21, 0.1, 0.014, 0.036, 0.026), ellipsoid(0.052, 0.21, 0.1, 0.014, 0.036, 0.026)), dark)
    .add(capsule([0, 0.16, -0.12], [0, 0.25, -0.19], 0.02), brown)
    .add(cylinder(0, 0.13, 0.13, 0.028, 0.024, 0.006), { mat: red, tone: 1.1 })
    .disc({ at: [0, 0.205, 0.196], faces: [0, 0.2, 1], r: 0.011, mat: black })
    .disc({ at: [-0.034, 0.232, 0.146], faces: [-0.6, 0.2, 1], r: 0.0095, mat: black })
    .disc({ at: [0.034, 0.232, 0.146], faces: [0.6, 0.2, 1], r: 0.0095, mat: black }), D, { yaw: Math.PI / 2 - 0.35, size: 1.4, part: dog });
  const N: Vec3 = [-1.12, 0, 1.02];
  scene.add(uneven(ellipsoid(N[0], 0, N[2], 0.28, 0.14, 0.19), 0.03, 9, 7), { mat: snow, tone: 1 });
  const [legs, found] = [scene.part({ pivot: [N[0], 0.12, N[2]], axis: [0, 0, 1], swing: 0.12, beats: 8 }), scene.part({ pivot: N, shown: [0, 0.42, 0] })];
  scene.add(together(capsule([N[0] - 0.045, 0.08, N[2]], [N[0] - 0.075, 0.27, N[2]], 0.03), capsule([N[0] + 0.045, 0.08, N[2]], [N[0] + 0.08, 0.24, N[2] + 0.02], 0.03)), { mat: blue, tone: 0.9 }, { part: legs });
  scene.add(together(ellipsoid(N[0] - 0.09, 0.3, N[2] + 0.02, 0.05, 0.028, 0.034), ellipsoid(N[0] + 0.1, 0.265, N[2] + 0.04, 0.05, 0.028, 0.034)), dark, { part: legs });
  scene.put(person(kit, { coat: red, legs: blue, hat: "hood", hatMat: blue, wave: true }), [N[0], -0.36, N[2]], { yaw: 0.2, size: 0.8, part: found });
  const S: Vec3 = [1.72, 0, 1.0];
    scene.put(new Thing()
    .add(melted(0.01, sphere(0, 0.09, 0, 0.115), sphere(0, 0.25, 0, 0.082), sphere(0, 0.375, 0, 0.06)), { mat: white, tone: 1.02 })
    .add(together(pole([-0.07, 0.26, 0.01], [-0.18, 0.33, 0.03], 0.01), pole([0.07, 0.26, 0.01], [0.18, 0.31, 0.03], 0.01)), dark)
    .add(cone(0, 0.37, 0.075, 0.014, 0.002, 0.02), brass)
    .add(cylinder(0, 0.318, 0, 0.064, 0.014, 0.008), red)
    .disc({ at: [-0.02, 0.39, 0.06], faces: [0, 0.1, 1], r: 0.0095, mat: black })
    .disc({ at: [0.02, 0.39, 0.06], faces: [0, 0.1, 1], r: 0.0095, mat: black })
    .disc({ at: [0, 0.27, 0.084], faces: [0, 0.1, 1], r: 0.01, mat: black })
    .disc({ at: [0, 0.22, 0.083], faces: [0, 0.1, 1], r: 0.01, mat: black }), S);
  scene.add(together(cylinder(S[0], 0.426, S[2], 0.074, 0.008, 0.004), cylinder(S[0], 0.47, S[2], 0.045, 0.04, 0.006)), black);

  // ── what a touch throws up ──
  const flakes = [white, snow];
  const slide = scene.burst({ at: [-1.95, 1.3, 0.1], count: 230, mat: flakes, r: 0.056, speed: 0.95, gravity: 1.9, seconds: 2.6, spread: 0.7, wide: 0.24, way: [-0.8, 0.25, 0.4], light: [1, 0.8, 0, 0] });
  const portal = scene.burst({ at: [-2.2, 0.88, 0.5], count: 46, mat: flakes, r: 0.032, speed: 0.2, gravity: 1.7, seconds: 1.5, spread: 1, wide: 0.1 });
  const whirl = scene.burst({ at: [2.0, 0.12, 0.1], count: 60, mat: flakes, r: 0.034, speed: 0.8, gravity: 0.5, seconds: 1.8, spread: 1.2, wide: 0.12, way: [-0.6, 0.8, 0.6] });
  const dig = scene.burst({ at: [N[0] - 0.12, 0.1, N[2] + 0.06], count: 60, mat: flakes, r: 0.03, speed: 1.0, gravity: 2.4, seconds: 1.4, spread: 0.7, wide: 0.08, way: [-0.7, 1, 0.1] });
  const sparks = scene.burst({ at: [1.46, FLOOR + 0.2, 0.2], count: 44, mat: [violet, lit], r: 0.017, speed: 0.72, gravity: 0.9, seconds: 1.1, spread: 1.2, wide: 0.03, way: [-0.4, 1, 0.8] });
  const chips = scene.burst({ at: [C[0], C[1] + 0.32, C[2]], count: 34, mat: [icy, white], r: 0.022, speed: 0.5, gravity: 1.8, seconds: 1.5, spread: 1, wide: 0.05, way: [0, 0.4, 1] });
  const spill = scene.burst({ at: [Y[0] + 0.2, FLOOR + 0.3, Y[2] + 0.18], count: 26, mat: [timber, brass], r: 0.019, speed: 0.75, gravity: 2.2, seconds: 1.1, spread: 0.8, wide: 0.02 });
  const ding = burstOf(scene, { speed: 0.55, gravity: -0.05, seconds: 1.5 }, Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return { at: [K[0] + Math.cos(a) * 0.07, K[1] + 0.61 + Math.sin(a) * 0.07, K[2] + 0.25] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.1] as Vec3, r: 0.021, mat: lit, light: [1, 0.9, 0, 0] as [number, number, number, number] }; }));

  // ── what to touch ──
  line.calls(
    [act.burst(portal, line.steamAt(-2.2)), act.swing(lantern, 3.4, { turn: 0.6, after: line.steamAt(-1.3) }), act.hop(cub, 0.5, 0.05, { after: line.steamAt(-1.1) }), act.hop(yeti, 0.4, 0.03, { after: line.steamAt(0) }), act.hop(yeti, 0.4, 0.03, { after: line.steamAt(0) + 0.45 })],
    [act.burst(whirl, line.expressAt(1.9)), act.swing(lantern, 2.6, { turn: -0.5, after: line.expressAt(-1.0) })]
  );
  scene.spot("Wake the three bears", [-1.14, BED + 0.08, 0.1], 0.34, act.swing(lantern, 3, { turn: 0.5 }), act.go(parents, 3.4, { move: [0, 0.09, 0], after: 0.1 }), ...[0.35, 1.05, 1.75].map((after) => act.hop(cub, 0.62, 0.17, { after })));
  scene.spot("Tickle the yeti's feet", [Y[0], FLOOR + 0.18, Y[2] + 0.2], 0.3, act.swing(feet, 2.4, { turn: 0.75 }), act.swing(yeti, 2.4, { turn: -0.24 }), ...[0, 0.42, 0.84, 1.26].map((after) => act.hop(yeti, 0.4, 0.045, { after })), act.burst(spill, 0.15));
  scene.spot("Strike the violet crystal", [1.4, FLOOR + 0.16, 0.2], 0.26, act.hop(pick, 0.7, 0, { turn: 0.7 }), act.hop(pick, 0.34, 0, { turn: -0.62, after: 0.7 }), act.burst(sparks, 0.86), act.hop(pick, 0.34, 0, { turn: -0.62, after: 1.2 }));
  scene.spot("Send the skier down the slope", [RUN[0][0], RUN[0][1] + 0.14, RUN[0][2]], 0.3, act.go(skier, 6, { move: down }), act.hop(skier, 0.55, 0.12, { after: 1.05 }));
  scene.spot("Ring the chapel bell", [K[0], K[1] + 0.5, K[2] + 0.15], 0.28, act.swing(bell, 3, { turn: 0.75 }), act.burst(ding, 0.1));
  scene.spot("Set off an avalanche", [-1.75, 1.42, 0.2], 0.3, act.burst(slide));
  scene.spot("Let the climber slip", [C[0], C[1] + 0.2, C[2]], 0.32, act.burst(chips), act.go(climber, 3.6, { move: [0, -0.26, 0.04] }), act.swing(climber, 3.2, { turn: 0.24, after: 0.2 }));
  scene.spot("Make the ibex jump the gap", [I[0], I[1] + 0.18, I[2]], 0.26, act.go(ibex, 4.4, { move: [0.62, 0.03, -0.62] }), act.hop(ibex, 1.5, 0.24), act.hop(ibex, 1.5, 0.24, { after: 2.75 }));
  scene.spot("Help the dog dig", [-1.4, 0.14, 1.05], 0.36, act.swing(dog, 1.5, { turn: 0.24 }), act.burst(dig, 0.1), act.go(legs, 4, { move: [0, -0.4, 0], after: 0.55 }), act.go(found, 4, { move: [0, 0.42, 0], after: 0.95 }), act.hop(dog, 0.5, 0.08, { after: 2.1 }));
  scene.spot("Switch the tunnel lamps", [-0.07, 0.5, 0.3], 0.3, act.lamps(1));
  return scene;
}

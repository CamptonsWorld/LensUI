import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { crab } from "../animals";
import { burstOf, lathe, leaning, written } from "../extras";
import { Kit } from "../kit";
import { COLOURS, coral, octopus, seabed, seaway } from "../sea-floor";
import { act, Scene, Thing } from "../sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, uneven, unit, type Vec3 } from "../shapes";

export function sunkenGalleon(): Scene {
  const scene = new Scene("sunken-galleon", "Sunken galleon", { ...COLOURS, grass: "#8FC06A", pine: "#2A8590", roof: "#FF9A3C", wood: "#B07A52", bloom: "#C583F0" });
  scene.about = "A treasure ship lies on the sand, cut open. Her bony crew still plays cards, and a school of fish has lessons.";
  scene.words = "pirate ship wreck shipwreck skeleton captain treasure chest gold crown cannon eel octopus cards hammock shark hammerhead school blackboard bell anchor whale submarine ocean sea underwater";
  const kit = new Kit(scene, 1609);
  const { rnd } = kit;
  const sea = seaway(scene, kit);
  const [plank, dark, inside, moss, weed, orange, violet, gold, bone, black, brass, iron, lantern, sail, board, grey] = [
    kit.mat("plank", { surface: "wood", gain: 1.06, glow: 0.3, grain: 0.14 }),
    kit.mat("dark", { gain: 0.6, glow: 0.24 }),
    kit.mat("inside", { surface: "wood", gain: 0.84, glow: 0.62, grain: 0.08 }),
    kit.mat("moss", { surface: "grass", gain: 0.84, glow: 0.3, grain: 0.24 }),
    kit.mat("weed", { surface: "pine", gain: 1.14, glow: 0.36, grain: 0.18 }),
    kit.mat("orange", { surface: "roof", gain: 1.06, glow: 0.5, grain: 0.06 }),
    kit.mat("violet", { surface: "bloom", gain: 1, glow: 0.46, grain: 0.08 }),
    kit.mat("gold", { surface: "light", gain: 0.94, glow: 0.52, grain: 0.2 }),
    kit.mat("bone", { surface: "wall", gain: 1.04, glow: 0.66, grain: 0.04 }),
    kit.mat("black"),
    kit.mat("brass"),
    kit.mat("iron"),
    kit.mat("lit2"),
    kit.mat("sail", { surface: "wall", gain: 0.8, glow: 0.36, grain: 0.1 }),
    kit.mat("board", { surface: "pine", gain: 0.5, glow: 0.5, grain: 0.05 }),
    kit.mat("grey", { surface: "metal", gain: 1.0, glow: 0.4, grain: 0.05 }),
  ];
  const ground = seabed(scene, kit, { hill: (x, z) => 0.2 * clamp((-0.8 - z) * 1.1, 0, 1) * clamp((5.2 - Math.abs(x)) * 1.2, 0, 1) * (1 + 0.6 * noise(x * 1.2, 4, z * 1.4)) + 0.05 * Math.exp(-(((x + 0.2) / 2.6) ** 2)) * clamp(1 - Math.abs(z + 0.1) / 0.8, 0, 1) });

  // ── the ship lies with her bow a little up; everything aboard leans with her ──
  const LIST = 0.055;
  const aboard = ([x, y, z]: Vec3): Vec3 => [x * Math.cos(LIST) - y * Math.sin(LIST), x * Math.sin(LIST) + y * Math.cos(LIST) + 0.02, z];
  const put = (t: Thing, at: Vec3, o: { yaw?: number; size?: number; part?: number } = {}) => scene.put(leaning(new Thing().with(t, [0, 0, 0], o.yaw ?? 0, o.size ?? 1), [0, 0, 1], LIST), aboard(at), { part: o.part });
  const [STERN, BOW, MIDDLE, CUT] = [-2.66, 2.36, -0.3, 0.04];
  const DECK = 1.24;
  const top = (x: number) => (x < -1.22 ? 1.95 : x < -1.16 ? 1.95 - (x + 1.22) * 7.5 : x > 1.62 ? 1.46 : 1.34 + 0.02 * x * x);
  const keel = (x: number) => (x > 1.1 ? -0.2 + 0.98 * ((x - 1.1) / 1.26) ** 2.1 : -0.2);
  const beam = (x: number, y: number) => 0.64 * (x > 0.7 ? Math.max(0, 1 - ((x - 0.7) / 1.72) ** 2.1) : 1 - 0.2 * ((0.7 - x) / 3.4) ** 2) * (1 - 0.5 * clamp((0.62 - y) / 0.8, 0, 1) ** 1.8);
  /** The rooms: from left to right, from the floor to the ceiling. */
  const ROOMS = { cabin: [-2.42, -1.34, DECK + 0.02, 1.85], bunk: [-2.42, -1.42, 0.68, 1.16], cards: [-1.3, 0.34, 0.68, 1.16], guns: [0.46, 1.66, 0.68, 1.16], hold: [-2.16, -0.62, 0.1, 0.6], school: [-0.48, 1.4, 0.1, 0.6] } as const;
  const room = ([x0, x1, y0, y1]: readonly [number, number, number, number], x: number, y: number) => Math.max(Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2, Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2);
  const rooms = (x: number, y: number) => Math.min(...Object.values(ROOMS).map((r) => room(r, x, y)));
  const back = (x: number, y: number) => MIDDLE - beam(x, y) + 0.09;
  // Her side is torn open in front: broken planks stand up along the keel and at the bow.
  const torn = (x: number, y: number) => Math.min(y - 0.1 - 0.07 * Math.abs(Math.sin(x * 9.1)) * fract(Math.sin(Math.floor(x / 0.17) * 7.7) * 31), 1.78 - x - 0.1 * fract(Math.sin(Math.floor(y / 0.1) * 5.3) * 17), x - STERN - 0.09, 2.07 - y);
  const [red, blue, cut] = [sea.red, kit.mat("blue", { surface: "water", gain: 0.86, glow: 0.5, grain: 0.05 }), kit.mat("cut", { surface: "wall", gain: 0.66, glow: 0.42, grain: 0.1 })];
  const WALLS: [keyof typeof ROOMS, number, number][] = [["cabin", board, 1.5], ["bunk", blue, 0.6], ["cards", inside, 1.08], ["guns", red, 0.5], ["hold", inside, 0.62], ["school", sail, 0.86]];
  const hull = new Thing().add(
    shape((x, y, z) => {
      const outer = Math.max((Math.abs(z - MIDDLE) - beam(x, y)) * 0.85, keel(x) - y, y - top(x), STERN - x, x - BOW) * 0.85;
      // What is taken out: the rooms, the front, and all there is above her decks between the bulwarks.
      const above = Math.max((x < -1.2 ? 1.87 : DECK) - y, STERN + 0.06 - x, Math.abs(z - MIDDLE) - beam(x, y) + 0.055, x - BOW + 0.34);
      return Math.max(outer, -Math.max(rooms(x, y), back(x, y) - z), Math.min(torn(x, y), z - CUT - 0.012 * noise(x * 9, y * 9, 1)), -above);
    }, [-0.15, 0.8, MIDDLE], 2.9),
    (x, y, z, _nx, ny, nz) => {
      if (rooms(x, y) < 0.012 && z < CUT - 0.01) {
        if (ny > 0.6) return { mat: inside, tone: fract(x / 0.12) < 0.12 ? 0.8 : 1.16 };
        if (ny < -0.5) return { mat: inside, tone: 0.6 };
        const [mat, tone] = WALLS.find(([r]) => room(ROOMS[r], x, y) < 0.02)!.slice(1) as [number, number];
        return { mat, tone: tone * (fract(y / 0.09) < 0.14 ? 0.8 : 1 + 0.06 * noise(x * 5, y * 12, 2)) };
      }
      if (nz > 0.5 && z < CUT + 0.03 && torn(x, y) > -0.02) return { mat: cut, tone: fract((y + 0.3 * noise(x * 2, y * 2, 1)) / 0.06) < 0.24 ? 0.82 : 1 };
      if (ny > 0.55) return noise(x * 3.6, 2, z * 3.6) > 0.12 ? { mat: moss, tone: 0.95 } : { mat: plank, tone: fract(z / 0.09) < 0.14 ? 0.7 : 1.05 };
      if (noise(x * 2.6, y * 4, z * 2.6) > 0.3) return { mat: noise(x * 6, y * 6, 3) > 0.1 ? weed : moss, tone: 0.9 + 0.16 * noise(x * 11, y * 11, z * 11) };
      const down = top(x) - y;
      if (down < 0.05) return { mat: brass, tone: 0.95 };
      return { mat: down > 0.62 ? dark : plank, tone: (fract(y / 0.088) < 0.15 ? 0.66 : 0.98) + 0.1 * noise(x * 4, y * 14, z * 2) };
    }
  );
  // Ribs between the rooms, as a ship has them.
  for (const x of [-2.02, -1.7, -0.86, -0.42, 0.02, 0.86, 1.26]) hull.add(box(x, 0.92, -0.66, 0.02, 0.25, 0.05, 0.006), { mat: dark, tone: 1.35 });
  hull.add(pole([1.9, 1.3, MIDDLE], [3.02, 1.72, MIDDLE], 0.05, 0.026), { mat: plank, tone: 0.96 });
  hull.add(together(box(-1.9, 1.99, MIDDLE - 0.52, 0.7, 0.014, 0.016, 0.006), ...[-2.5, -2.2, -1.9, -1.6, -1.3].map((x) => box(x, 1.95, MIDDLE - 0.52, 0.016, 0.06, 0.016, 0.006))), brass);
  scene.put(leaning(hull, [0, 0, 1], LIST), [0, 0.02, 0]);
  // A golden woman at the bow.
  put(new Thing().add(melted(0.03, sphere(0.05, 0.27, 0, 0.056), ellipsoid(0.02, 0.13, 0, 0.062, 0.1, 0.06), pole([0, 0.06, 0], [-0.13, -0.16, 0], 0.066, 0.03), pole([0.03, 0.19, 0.045], [0.16, 0.16, 0.07], 0.022, 0.018)), gold).add(ellipsoid(0.02, 0.285, -0.01, 0.06, 0.06, 0.07), { mat: brass, tone: 1.1 }), [2.42, 0.96, MIDDLE], { size: 1.15 });

  // ── masts: one with its crow's nest and what is left of a sail, one broken off ──
  const M = { x: -0.16, z: MIDDLE - 0.02 };
  const mast = (y: number): Vec3 => aboard([M.x + 0.12 * (y - DECK), y, M.z]);
  scene.add(pole(mast(DECK - 0.04), mast(2.42), 0.046, 0.026), { mat: plank, tone: 0.9 });
  const [yardA, yardB] = [aboard([-0.82, 1.98, M.z + 0.05]), aboard([0.98, 2.1, M.z + 0.05])];
  scene.add(pole(yardA, yardB, 0.024, 0.02), { mat: plank, tone: 0.82 });
  scene.add(shape((x, y, z) => {
    const u = (x - yardA[0]) / (yardB[0] - yardA[0]);
    const hang = yardA[1] + (yardB[1] - yardA[1]) * u - y;
    const rag = 0.12 + 0.34 * fract(Math.sin(Math.floor(u * 11) * 12.9) * 43.7) * (u > 0.52 ? 1 : 0.35);
    return Math.max(Math.abs(z - M.z - 0.06 - 0.05 * Math.sin(hang * 7 + u * 5)) - 0.018, -hang, hang - rag, 0.03 - u, u - 0.97, flat((u - 0.74) * 1.7, hang - 0.13) > 0.045 ? -1 : 1) * 0.6;
  }, [0.05, 1.9, M.z + 0.06], 1.1), (x, y) => ({ mat: sail, tone: 0.86 + 0.16 * noise(x * 5, y * 5, 1) }), { sway: (_x, y) => clamp((2.05 - y) * 0.7, 0, 0.35) });
  const NEST = mast(2.1);
  scene.add(lathe([NEST[0], NEST[1] - 0.05, NEST[2]], [[0, 0.09], [0.13, 0.125]]), (_x, y) => ({ mat: y > NEST[1] + 0.05 ? brass : plank, tone: 0.95 }));
  const [F0, F1] = [aboard([1.06, DECK - 0.03, MIDDLE]), aboard([1.12, 1.72, MIDDLE])];
  scene.add(shape((x, y, z) => Math.max(pole(F0, F1, 0.05, 0.044).dist(x, y, z), y - F1[1] + 0.12 * fract(Math.sin(Math.floor(x / 0.018) * 9.1 + Math.floor(z / 0.03) * 3) * 17)), [(F0[0] + F1[0]) / 2, (F0[1] + F1[1]) / 2, MIDDLE], 0.36), { mat: plank, tone: 0.92 });
  scene.add(pole([1.42, 1.62, 0.3], [3.36, 0.06, 0.42], 0.042, 0.026), (x) => ({ mat: noise(x * 6, 1, 1) > 0.25 ? moss : plank, tone: 0.92 }));

  // Her flag still flies at the stern.
  const [P0, P1] = [aboard([-2.52, 1.9, MIDDLE - 0.4]), aboard([-2.52, 2.5, MIDDLE - 0.4])];
  scene.add(pole(P0, P1, 0.022, 0.016), { mat: plank, tone: 1.1 });
  const FLAG = ["..........", "...####...", "..######..", "..#.##.#..", "..######..", "...####...", ".#..##..#.", "..##..##..", "...####...", "..##..##.."];
  for (let i = 0; i < 30; i++) for (let j = 0; j < 20; j++) {
    const [u, v] = [i / 29, j / 19];
    if (u > 0.93 + 0.07 * Math.sin(v * 19)) continue;
    const mark = FLAG[Math.floor(v * 9.99)]?.[Math.floor(clamp(u * 1.18 - 0.09, 0, 0.999) * 10)] === "#";
    scene.disc({ at: [P1[0] + 0.02 + u * 0.56, P1[1] - 0.02 - v * 0.38 - 0.05 * u, P1[2] + 0.05 * Math.sin(u * 7)], faces: unit([-0.35 * Math.cos(u * 7), 0, 1]), r: 0.0175, mat: mark ? bone : black, tone: mark ? 1 : 1.5, moves: DISC.sway, start: 0.55 * u, light: [0.9, 0.6 + 0.35 * Math.sin(u * 7), 0, 0] });
  }

  // ── the crew ──
  const bones = (hands: [Vec3, Vec3], o: { sits?: boolean; coat?: number; scarf?: number; head?: boolean } = {}): Thing => {
    const t = new Thing();
    const low = o.sits ? -0.07 : 0;
    const legs = o.sits ? [-1, 1].flatMap((s) => [pole([s * 0.03, 0.09, 0], [s * 0.045, 0.1, 0.11], 0.014), pole([s * 0.045, 0.1, 0.11], [s * 0.045, 0.0, 0.12], 0.0135)]) : [-1, 1].map((s) => pole([s * 0.028, 0.15, 0], [s * 0.034, 0, 0], 0.0145));
    t.add(together(...legs, ellipsoid(0, 0.16 + low, 0, 0.046, 0.026, 0.032)), bone);
    if (o.coat !== undefined) t.add(melted(0.02, cone(0, 0.225 + low, 0, 0.075, 0.05, 0.085), sphere(0, 0.29 + low, 0, 0.048)), (x, _y, z) => (z > 0.01 && Math.abs(x) < 0.017 ? bone : { mat: o.coat!, tone: 1 }));
    else t.add(ellipsoid(0, 0.25 + low, 0, 0.055, 0.066, 0.04), (x, y) => (Math.abs(x) < 0.0125 || fract((y - low) / 0.032) < 0.55 ? bone : { mat: dark, tone: 0.8 }));
    hands.forEach((hand, i) => {
      const s = i ? 1 : -1;
      const shoulder: Vec3 = [s * 0.062, 0.29 + low, 0];
      const elbow: Vec3 = [(shoulder[0] + hand[0]) / 2 + s * 0.035, (shoulder[1] + hand[1]) / 2 - 0.035, hand[2] / 2];
      t.add(together(pole(shoulder, elbow, o.coat === undefined ? 0.0135 : 0.024), pole(elbow, hand, o.coat === undefined ? 0.0125 : 0.021, 0.0125)), o.coat ?? bone).add(sphere(...hand, 0.02), bone);
    });
    return o.head === false ? t : t.with(skull(o.scarf), [0, 0.35 + low, 0]);
  };
  const skull = (scarf?: number): Thing => {
    const t = new Thing().add(melted(0.014, sphere(0, 0.055, 0, 0.086), box(0, -0.012, 0.028, 0.044, 0.024, 0.038, 0.01)), (_x, y, z) => (scarf !== undefined && y > 0.098 + 0.2 * z ? { mat: scarf, tone: 1 } : bone));
    for (const s of [-1, 1]) t.disc({ at: [s * 0.036, 0.06, 0.093], faces: [s * 0.25, 0.1, 1], r: 0.0275, mat: black, light: [1, 1, 0, 0] });
    return t.disc({ at: [0, 0.022, 0.1], faces: [0, 0, 1], r: 0.012, mat: black, light: [1, 1, 0, 0] });
  };

  // ── the captain at his desk, the ship's lantern beside him ──
  const at = (r: keyof typeof ROOMS, x: number, z: number, up = 0): Vec3 => [ROOMS[r][0] + x, ROOMS[r][2] + up, z];
  put(new Thing()
    .add(together(box(0, 0.165, 0, 0.27, 0.014, 0.11, 0.005), box(-0.2, 0.08, 0, 0.05, 0.08, 0.09, 0.005), box(0.2, 0.08, 0, 0.05, 0.08, 0.09, 0.005)), { mat: dark, tone: 1.6 })
    .add(box(-0.02, 0.183, 0.02, 0.11, 0.005, 0.07), { mat: sail, tone: 1.2 })
    .add(pole([0.06, 0.18, 0.02], [0.1, 0.26, 0.0], 0.009, 0.004), sea.pale)
    .add(cylinder(-0.2, 0.2, 0.02, 0.03, 0.024, 0.006), brass), at("cabin", 0.44, -0.16));
  put(bones([[-0.05, 0.2, 0.15], [0.07, 0.21, 0.15]], { sits: true, coat: red }), at("cabin", 0.44, -0.32, 0.02), { size: 0.92 });
  const HAT = aboard(at("cabin", 0.44, -0.335, 0.368));
  const hat = scene.part({ pivot: HAT, axis: [0, 0, 1] });
  scene.put(leaning(new Thing().add(melted(0.02, shape((x, y, z) => Math.max(Math.abs(y - 0.028 - 0.3 * x * x * 4) - 0.016, flat(x * 0.72, z) - 0.09) * 0.7, [0, 0.03, 0], 0.14), ellipsoid(0, 0.055, -0.01, 0.066, 0.052, 0.056)), (x, _y, z) => (flat(x * 0.72, z) > 0.078 ? gold : { mat: black, tone: 1.5 })).disc({ at: [0, 0.062, 0.05], faces: [0, 0.1, 1], r: 0.022, mat: bone }), [1, 0, 0], -0.26), HAT, { part: hat });
  put(new Thing().add(box(0, 0, 0, 0.17, 0.1, 0.008, 0.003), (x, y) => (flat(x - 0.06, y - 0.02) < 0.022 ? red : noise(x * 14, y * 14, 5) > 0.05 ? { mat: moss, tone: 0.9 } : { mat: bone, tone: 0.86 })), at("cabin", 0.84, -0.72, 0.2));
  put(new Thing().add(pole([0, 0.1, 0], [0, 0, 0], 0.008), black).add(ellipsoid(0, -0.05, 0, 0.042, 0.05, 0.042), lantern, { shadow: false }).add(together(cylinder(0, 0.0, 0, 0.04, 0.008), cylinder(0, -0.1, 0, 0.04, 0.008)), brass).lamp([0.02, -0.06, 0.16], { reach: 0.85, power: 0.95, halo: 0.13, group: 1 }), at("cabin", 0.16, -0.12, 0.47));

  // ── one asleep in a hammock ──
  const swing = scene.part({ pivot: aboard(at("bunk", 0.5, -0.24, 0.5)), axis: [0, 0, 1], swing: 0.05, beats: 5 });
  put(new Thing()
    .add(shape((x, y, z) => { const sag = 0.17 + 1.05 * x * x; return Math.max(Math.abs(y - sag - 1.3 * z * z) - 0.016, Math.abs(x) - 0.4, Math.abs(z) - 0.12) * 0.6; }, [0, 0.24, 0], 0.46), (x) => ({ mat: fract(x / 0.1) < 0.5 ? red : orange, tone: 0.92 }))
    .add(together(pole([-0.39, 0.33, 0], [-0.44, 0.49, 0], 0.01), pole([0.39, 0.33, 0], [0.44, 0.49, 0], 0.01)), sail)
    .add(ellipsoid(0.06, 0.225, 0.02, 0.2, 0.05, 0.075), { mat: moss, tone: 1.1 })
    .with(leaning(skull(), [0, 0, 1], 0.8), [-0.17, 0.25, 0.04])
    .add(together(...[-1, 1].map((s) => pole([0.24, 0.24, 0.02 + s * 0.03], [0.33, 0.33, 0.02 + s * 0.035], 0.0135))), bone), at("bunk", 0.5, -0.24), { part: swing });
  const Z = ["111", "001", "010", "100", "111"];
  const snore = burstOf(scene, { speed: 0.03, gravity: -0.12, seconds: 4.4 }, [0, 1, 2].flatMap((k) => Z.flatMap((row, j) => [...row].flatMap((v, i) => (v === "1" ? [{ at: [-2.02 + 0.17 * k + i * 0.042, 1.24 + 0.06 * k - j * 0.042, 0.24] as Vec3, faces: [0.3, 0.2, 0.2] as Vec3, r: 0.029, mat: sea.pale, start: k * 0.45, light: [1, 1, 0, 0] as [number, number, number, number] }] : [])))));

  // ── a game of cards: two of the crew against an octopus with four hands ──
  put(kit.barrel(0.16), at("cards", 0.8, -0.1));
  const table = at("cards", 0.8, -0.1, 0.165);
  for (const [i, [x, z, mat]] of ([[-0.05, 0.02, bone], [0.02, 0.05, red], [0.055, -0.01, bone]] as const).entries()) put(new Thing().add(box(0, 0.004, 0, 0.02, 0.004, 0.028), { mat, tone: 1.1 }), [table[0] + x, table[1], table[2] + z], { yaw: i * 0.8 });
  const cards = (n: number, mat: number) => { const t = new Thing(); for (let i = 0; i < n; i++) t.add(tipped(box(0, 0.032, i * 0.004, 0.017, 0.03, 0.003), [0, 0, 0], [0, 0, 1], (i - (n - 1) / 2) * -0.3), { mat: i % 2 ? sea.pale : mat, tone: 1.05 }); return t; };
  const [player, heads] = [scene.part({ pivot: aboard(at("cards", 0.42, -0.14)), axis: [0, 0, 1], swing: 0.03, beats: 4 }), scene.part({ pivot: aboard(at("cards", 1.1, -0.2, 0.3)), axis: [0, 1, 0] })];
  put(new Thing().with(octopus(kit, violet, gold), [0, 0, 0], 0.3, 0.92).with(cards(3, red), [0.2, 0.13, 0.2]).with(cards(3, blue), [-0.17, 0.12, 0.21]), at("cards", 0.36, -0.2, 0.02), { part: player });
  for (const [x, z, yaw, scarf] of [[0.9, -0.34, -0.1, red], [1.3, -0.2, -0.4, blue]] as const) {
    const up = x < 1 ? 0.035 : 0.01;
    put(new Thing().with(bones([[-0.06, 0.12, 0.13], [0.05, 0.12, 0.13]], { sits: true, head: false })).with(cards(3, orange), [0.01, 0.1, 0.15]), at("cards", x, z, up), { yaw, size: 0.84 });
    put(skull(scarf), at("cards", x, z, up + 0.232), { yaw, size: 0.92, part: heads });
  }
  put(kit.crate(0.12), at("cards", 1.3, -0.24)); put(kit.crate(0.12), at("cards", 0.9, -0.38));
  put(new Thing().add(pole([0, 0.06, 0], [0, 0, 0], 0.008), black).add(ellipsoid(0, -0.035, 0, 0.034, 0.038, 0.034), lantern, { shadow: false }).lamp([0, -0.05, 0.18], { reach: 0.8, power: 0.9, halo: 0.11, group: 1 }), at("cards", 0.72, -0.1, 0.44));
  const win = scene.burst({ at: aboard(at("cards", 0.5, 0.02, 0.3)), count: 40, mat: [sea.pale, red, blue, gold], r: 0.03, speed: 0.75, gravity: 0.35, seconds: 1.9, spread: 0.8, wide: 0.08 });

  // ── a moray eel at home in a gun ──
  const GUN = at("guns", 0.5, -0.2);
  const TURN = 0.98;
  const way = (far: number, up: number): Vec3 => aboard([GUN[0] + Math.sin(TURN) * far, GUN[1] + up, GUN[2] + Math.cos(TURN) * far]);
  const gun = scene.part({ pivot: aboard(GUN), axis: [0, 0, 1] });
  put(new Thing()
    .add(shape((x, y, z) => { const r = z > 0.2 ? 0.066 : 0.09 - 0.06 * (z + 0.2) * 0.5; const d = flat(x, y - 0.2); return Math.max(d - r - (Math.abs(z - 0.3) < 0.02 || Math.abs(z + 0.02) < 0.018 ? 0.014 : 0), Math.abs(z - 0.06) - 0.27, z > 0.1 ? 0.045 - d : -1) * 0.8; }, [0, 0.2, 0.06], 0.32), { mat: grey, tone: 0.72 })
    .add(sphere(0, 0.2, -0.24, 0.035), { mat: grey, tone: 0.72 })
    .add(box(0, 0.1, -0.02, 0.09, 0.05, 0.17, 0.01), { mat: plank, tone: 1.1 })
    .add(together(...[-1, 1].flatMap((s) => [-0.12, 0.1].map((z) => tipped(cylinder(s * 0.1, 0.055, z, 0.055, 0.016, 0.005), [s * 0.1, 0.055, z], [0, 0, 1], Math.PI / 2)))), { mat: dark, tone: 1.6 }), GUN, { yaw: TURN, part: gun });
  const eel = scene.part({ pivot: way(0.3, 0.2), axis: [0, 1, 0], move: [0.012, 0, 0.008], beats: 4 });
  const wavy = Array.from({ length: 13 }, (_, i): Vec3 => [0.018 * Math.sin(i * 0.9) * clamp((8 - i) / 6, 0, 1), 0.012 * Math.sin(i * 0.7), -0.03 - i * 0.045]);
  put(new Thing()
    .add(together(...wavy.slice(1).map((p, i) => capsule(wavy[i], p, 0.036 - 0.0015 * i))), (_x, _y, z) => ({ mat: moss, tone: fract(z / 0.05) < 0.4 ? 0.8 : 1.16 }))
    .add(melted(0.02, sphere(0, 0.004, 0, 0.046), ellipsoid(0, 0.016, 0.05, 0.034, 0.02, 0.05), ellipsoid(0, -0.022, 0.042, 0.03, 0.013, 0.042)), { mat: moss, tone: 1.2 })
    .add(together(sphere(-0.031, 0.034, 0.022, 0.0165), sphere(0.031, 0.034, 0.022, 0.0165)), sea.pale, { shadow: false })
    .disc({ at: [-0.041, 0.038, 0.032], faces: [-0.8, 0.3, 0.6], r: 0.0095, mat: black }).disc({ at: [0.041, 0.038, 0.032], faces: [0.8, 0.3, 0.6], r: 0.0095, mat: black }), [GUN[0] + Math.sin(TURN) * 0.36, GUN[1] + 0.2, GUN[2] + Math.cos(TURN) * 0.36], { yaw: TURN, part: eel, size: 1.05 });
  const bang = scene.burst({ at: way(0.42, 0.2), count: 90, mat: kit.mat("splash"), r: 0.034, speed: 1.2, gravity: -0.45, seconds: 1.9, spread: 0.34, wide: 0.04, way: [Math.sin(TURN), 0.12, Math.cos(TURN)] });
  put(new Thing().add(together(sphere(0, 0.04, 0, 0.04), sphere(0.085, 0.04, 0.01, 0.04), sphere(0.042, 0.04, 0.07, 0.04), sphere(0.042, 0.105, 0.028, 0.04)), { mat: iron, tone: 1.2 }), at("guns", 0.1, -0.12));
  put(kit.barrel(0.26), at("guns", 0.14, -0.5));

  // ── the treasure ──
  const heap = uneven(melted(0.05, ellipsoid(0.42, 0.0, -0.3, 0.42, 0.17, 0.3), ellipsoid(1.12, 0.0, -0.32, 0.36, 0.24, 0.3), ellipsoid(0.76, 0, -0.1, 0.4, 0.07, 0.17)), 0.03, 14, 7);
  put(new Thing().add(shape((x, y, z) => Math.max(heap.dist(x, y, z), 0.005 - y, z - CUT), heap.centre, heap.reach), (x, y, z) => ({ mat: noise(x * 24, y * 24, z * 24) > 0.52 ? bone : gold, tone: 0.86 + 0.3 * fract(Math.sin(Math.floor(x * 40) * 7 + Math.floor(z * 40) * 13 + Math.floor(y * 40) * 5) * 43) })), at("hold", 0, 0));
  for (const [x, y, z, mat] of [[0.2, 0.15, -0.2, red], [0.5, 0.18, -0.18, blue], [1.05, 0.26, -0.24, violet], [1.32, 0.14, -0.12, red], [0.98, 0.09, -0.02, blue], [0.34, 0.07, 0.0, violet]] as const) put(new Thing().add(shape((X, Y, Zz) => (Math.abs(X) + Math.abs(Y) * 1.2 + Math.abs(Zz) - 0.04) * 0.6, [0, 0, 0], 0.045), { mat, tone: 1.2 }), at("hold", x, z, y));
  const [CX, CZ] = [0.7, -0.2];
  put(new Thing()
    .add(shape((x, y, z) => Math.max(box(0, 0.085, 0, 0.19, 0.085, 0.12, 0.006).dist(x, y, z), -box(0, 0.12, 0, 0.165, 0.07, 0.095).dist(x, y, z)), [0, 0.085, 0], 0.25), (x, y) => (Math.abs(Math.abs(x) - 0.12) < 0.018 || y > 0.15 ? brass : { mat: red, tone: 0.86 }))
    .add(uneven(ellipsoid(0, 0.12, 0, 0.16, 0.05, 0.09), 0.02, 22, 3), { mat: gold, tone: 1.1 }), at("hold", CX, CZ, 0.06), { size: 1.05 });
  const hinge = aboard(at("hold", CX, CZ - 0.12, 0.06 + 0.178));
  const lid = scene.part({ pivot: hinge, axis: [1, 0, 0] });
  put(new Thing().add(shape((x, y, z) => Math.max(flat(y, z * 0.92) - 0.115, -y, Math.abs(x) - 0.195) * 0.9, [0, 0.05, 0], 0.24), (x, y, z) => (Math.abs(Math.abs(x) - 0.12) < 0.018 || y < 0.02 || (Math.abs(x) < 0.03 && z > 0.09) ? brass : { mat: red, tone: 0.98 })), at("hold", CX, CZ, 0.06 + 0.18), { size: 1.05, part: lid });
  const coins = scene.burst({ at: aboard(at("hold", CX, CZ + 0.04, 0.28)), count: 60, mat: [gold, gold, bone], r: 0.024, speed: 0.62, gravity: 0.5, seconds: 1.7, spread: 0.6, wide: 0.1 });
  scene.lamp(aboard(at("hold", 0.72, 0.02, 0.32)), { reach: 0.7, power: 0.62 });
  put(crab(kit, orange).add(shape((x, y, z) => Math.max(Math.abs(flat(x, z + 0.02) - 0.046) - 0.009, y - 0.196 - 0.024 * Math.cos(Math.atan2(z + 0.02, x) * 5), 0.155 - y) * 0.7, [0, 0.18, -0.02], 0.075), gold), at("hold", 1.16, -0.16, 0.2), { size: 0.86 });

  // ── a school of fish, with its teacher at the board ──
  put(new Thing().add(box(0, 0, 0, 0.25, 0.125, 0.012, 0.004), (x, y) => (Math.abs(x) > 0.23 || Math.abs(y) > 0.107 ? { mat: plank, tone: 1.25 } : board)).add(together(box(-0.2, -0.17, -0.01, 0.014, 0.06, 0.012), box(0.2, -0.17, -0.01, 0.014, 0.06, 0.012)), { mat: plank, tone: 1.1 }), at("school", 0.62, -0.42, 0.232));
  const word = aboard(at("school", 0.62, -0.402, 0.15));
  written(scene, "SEA", { at: word, size: 0.032, mat: sea.pale });
  const glasses = new Thing();
  for (const s of [-1, 1]) {
    glasses.disc({ at: [s * 0.056, 0.014, 0.096], faces: [s, 0, 0.4], r: 0.0165, mat: black, light: [1, 1, 0, 0] });
    for (let k = 0; k < 16; k++) glasses.disc({ at: [s * 0.057, 0.016 + 0.043 * Math.sin((k / 8) * Math.PI), 0.088 + 0.043 * Math.cos((k / 8) * Math.PI)], faces: [s, 0, 0.3], r: 0.0115, mat: gold });
  }
  put(new Thing().with(kit.fish(0.36, violet, orange, { deep: 0.62 })).add(together(...[-1, 1].map((s) => ellipsoid(s * 0.036, 0.016, 0.088, 0.018, 0.034, 0.034))), sea.pale, { shadow: false }).with(glasses), at("school", 0.24, -0.2, 0.17), { yaw: 1.0 });
  const pupils = scene.part({ pivot: aboard(at("school", 1.32, -0.2, 0.2)), axis: [0, 1, 0], move: [0, 0.012, 0], beats: 7 });
  for (const [i, [x, z, y]] of ([[1.0, -0.06, 0.15], [1.26, -0.06, 0.17], [1.52, -0.06, 0.15], [1.12, -0.42, 0.25], [1.38, -0.42, 0.27], [1.64, -0.38, 0.25]] as const).entries()) put(kit.fish(0.175, i % 3 === 1 ? gold : orange, i % 3 === 1 ? orange : sea.pale, { deep: 0.6 }), at("school", x, z, y), { yaw: -1.35 + 0.1 * (i % 2), part: pupils });
  for (const [z, up] of [[-0.02, 0.055], [-0.4, 0.13]] as const) put(new Thing().add(together(box(0, up, 0, 0.42, 0.012, 0.045, 0.004), box(-0.34, up / 2, 0, 0.012, up / 2, 0.035), box(0.34, up / 2, 0, 0.012, up / 2, 0.035)), { mat: plank, tone: 1.2 }), at("school", 1.32, z));
  put(new Thing().add(pole([0, 0.06, 0], [0, 0, 0], 0.008), black).add(ellipsoid(0, -0.03, 0, 0.032, 0.036, 0.032), lantern, { shadow: false }).lamp([0, -0.05, 0.18], { reach: 0.8, power: 0.85, group: 1 }), at("school", 0.98, -0.2, 0.45));

  // ── on deck: the bell, the wheel and the lookout ──
  const B: Vec3 = [0.56, DECK, MIDDLE + 0.26];
  put(new Thing().add(together(box(-0.13, 0.19, 0, 0.018, 0.19, 0.018, 0.005), box(0.13, 0.19, 0, 0.018, 0.19, 0.018, 0.005), box(0, 0.385, 0, 0.17, 0.02, 0.026, 0.006)), { mat: plank, tone: 1.1 }), B);
  const bell = scene.part({ pivot: aboard([B[0], B[1] + 0.37, B[2]]), axis: [0, 0, 1] });
  put(new Thing().add(lathe([0, 0, 0], [[-0.17, 0.09], [-0.145, 0.074], [-0.07, 0.056], [-0.02, 0.03]]), { mat: gold, tone: 0.92 }).add(sphere(0, -0.18, 0, 0.022), black), [B[0], B[1] + 0.37, B[2]], { part: bell });
  const [BX, BY, BZ] = aboard([B[0], B[1] + 0.24, B[2] + 0.1]);
  const ding = burstOf(scene, { speed: 0.42, gravity: 0, seconds: 1.3 }, [0, 0.3, 0.6].flatMap((start) => Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * Math.PI * 2;
    return { at: [BX + Math.cos(a) * 0.12, BY + Math.sin(a) * 0.12, BZ] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.15] as Vec3, r: 0.026, mat: i % 2 ? gold : sea.pale, start, light: [1, 1, 0, 0] as [number, number, number, number] };
  })));
  const W: Vec3 = [-1.66, 1.88, MIDDLE + 0.16];
  put(new Thing().add(box(0, 0.09, -0.04, 0.045, 0.1, 0.04, 0.008), { mat: dark, tone: 1.5 }), W);
  const wheel = scene.part({ pivot: aboard([W[0], W[1] + 0.2, W[2] + 0.03]), axis: [0, 0, 1] });
  const helm = new Thing().add(tipped(ring(0, 0, 0, 0.128, 0.0165), [0, 0, 0], [1, 0, 0], Math.PI / 2), { mat: plank, tone: 1.3 }).add(sphere(0, 0, 0, 0.032), brass);
  for (let k = 0; k < 8; k++) for (let r = 0.03; r < 0.2; r += 0.014) helm.disc({ at: [Math.cos((k / 4) * Math.PI) * r, Math.sin((k / 4) * Math.PI) * r, 0.004], faces: [0, 0, 1], r: r > 0.155 ? 0.0145 : 0.0105, mat: plank, tone: 1.3 });
  put(helm, [W[0], W[1] + 0.2, W[2] + 0.03], { part: wheel });
  const lookout = scene.part({ pivot: [NEST[0], NEST[1], NEST[2]], axis: [0, 0, 1], swing: 0.06, beats: 3 });
  scene.put(new Thing().with(bones([[-0.12, 0.33, 0.12], [0.02, 0.35, 0.1]], { scarf: red })).add(pole([0.02, 0.385, 0.08], [0.045, 0.41, 0.24], 0.018, 0.027), brass), [NEST[0], NEST[1] - 0.12, NEST[2]], { yaw: 0.55, size: 0.94, part: lookout });

  // ── a hammerhead that keeps watch over the bow ──
  const K: Vec3 = [1.72, 1.86, MIDDLE - 0.2];
  const shark = scene.part({ pivot: K, axis: unit([0.1, 1, 0.14]), turns: 1 });
  scene.put(
    new Thing()
      .add(melted(0.05, ellipsoid(0, 0, 0, 0.1, 0.105, 0.36), ellipsoid(0, 0.01, 0.32, 0.075, 0.055, 0.12), box(0, 0.01, 0.43, 0.185, 0.022, 0.045, 0.02), ellipsoid(0, 0.015, -0.38, 0.034, 0.042, 0.16)), (_x, y) => (y < -0.035 ? sea.pale : { mat: grey, tone: 1 }))
      .add(together(
        shape((x, y, z) => Math.max(Math.abs(x) - 0.015, y - 0.25, 0.05 - y, Math.abs(z + 0.02 + (y - 0.08) * 0.55) - 0.1 * (1 - (y - 0.06) / 0.2) - 0.012) * 0.7, [0, 0.15, -0.04], 0.16),
        shape((x, y, z) => Math.max(Math.abs(x) - 0.014, Math.abs(y - 0.03) - 0.17, Math.abs(z + 0.53 + Math.abs(y - 0.03) * 0.7) - 0.05) * 0.7, [0, 0.03, -0.58], 0.22),
        ...[-1, 1].map((s) => tipped(ellipsoid(s * 0.2, -0.06, 0.06, 0.13, 0.014, 0.05), [s * 0.08, -0.05, 0.08], [0, 1, 0], s * 0.45))
      ), { mat: grey, tone: 0.9 })
      .add(together(sphere(-0.185, 0.012, 0.43, 0.02), sphere(0.185, 0.012, 0.43, 0.02)), black, { shadow: false }),
    [K[0] + 0.78, K[1], K[2]],
    { part: shark, size: 0.92 }
  );

  // ── on the sand: anchor, barrels, a gun, coral ──
  scene.put(leaning(new Thing().add(together(box(0, 0.33, 0, 0.026, 0.33, 0.026, 0.008), box(0, 0.6, 0, 0.17, 0.024, 0.024, 0.008), shape((x, y, z) => Math.max(Math.abs(flat(x, y - 0.3) - 0.28) - 0.03, y - 0.17, Math.abs(z) - 0.03), [0, 0.1, 0], 0.32), ...[-1, 1].map((s) => cone(s * 0.27, 0.2, 0, 0.055, 0.004, 0.06))), { mat: iron, tone: 1.4 }).add(tipped(ring(0, 0.71, 0, 0.05, 0.014), [0, 0.71, 0], [1, 0, 0], Math.PI / 2), { mat: iron, tone: 1.4 }), [0, 0, 1], -0.38), [3.05, -0.05, 0.62], { yaw: -0.3 });
  scene.put(kit.barrel(0.3), [-3.12, 0.01, 0.42]);
  scene.put(leaning(kit.barrel(0.28), [1, 0, 0], Math.PI / 2), [-3.42, 0.1, 0.32], { yaw: 0.7 });
  for (const [x, y, z, kind, h, mat] of [
    [-2.9, 0, -0.55, "fan", 0.5, violet], [2.5, 0, 0.34, "branches", 0.3, orange], [2.86, 0.04, -0.72, "fan", 0.62, violet], [-1.0, 1.24, -0.62, "branches", 0.24, orange], [1.86, 1.3, -0.3, "brain", 0.13, moss], [-4.3, 0, 0.1, "branches", 0.42, orange], [4.4, 0, 0.0, "fan", 0.5, violet], [-3.72, 0, -0.9, "brain", 0.3, weed], [0.2, 0, 0.44, "brain", 0.08, orange], [1.72, 0, 0.42, "fan", 0.2, violet], [3.7, 0, -0.3, "brain", 0.22, moss],
  ] as const) scene.put(coral(kit, kind, h, mat), [x, y + (Math.abs(x) > 2.8 ? ground(x, z) : 0), z], { yaw: rnd() * 0.6 });
  for (let i = 0; i < 70; i++) {
    const [x, z] = [kit.between(-5.6, 5.6), kit.between(-1.6, 0.6)];
    if (Math.abs(x) < 2.8 && z < 0.44) continue;
    const h = kit.between(0.12, 0.36);
    for (let y = 0; y < h; y += 0.02) scene.disc({ at: [x + 0.03 * Math.sin(y * 9 + i), ground(x, z) + y, z], faces: [0, 0.2, 1], r: 0.016 * (1 - 0.5 * (y / h)), mat: i % 3 ? weed : moss, tone: 0.8 + 0.9 * y, moves: DISC.sway, start: clamp(y * 1.2, 0, 1) });
  }
  scene.put(kit.bubbles(10, 0.03), [aboard([1.4, 0, 0])[0], 1.3, -0.2]);
  scene.put(kit.bubbles(10, 0.03), [-2.72, 0.05, 0.3]);

  // ── what can be touched ──
  scene.spot("Open or shut the treasure chest", aboard(at("hold", CX, -0.05, 0.2)), 0.3, act.flip(lid, 0.8, { turn: -1.25 }), act.burst(coins, 0.4));
  scene.spot("Let the fish out of school", aboard(at("school", 1.32, -0.15, 0.2)), 0.44, act.go(pupils, 6.4, { move: [1.4, 0.5, 0.92] }), act.bow(pupils, 6.4, [0, 0.36, 0]));
  scene.spot("Fire the eel from the cannon", way(0.2, 0.2), 0.32, act.swing(gun, 0.6, { move: [-0.1, 0, -0.07] }), act.burst(bang), act.go(eel, 3, { move: [Math.sin(TURN) * 0.42, 0.04, Math.cos(TURN) * 0.42] }));
  scene.spot("Let the octopus win at cards", aboard(at("cards", 0.62, -0.1, 0.22)), 0.4, act.hop(player, 0.8, 0.07), act.burst(win, 0.15), act.spin(heads, 1.5, 1, { move: [0, 0.12, 0], after: 0.35 }));
  scene.spot("Rock the skeleton in his hammock", aboard(at("bunk", 0.5, -0.1, 0.24)), 0.34, act.swing(swing, 3.2, { turn: 0.34 }), act.burst(snore, 0.3));
  scene.spot("Raise the captain's hat", aboard(at("cabin", 0.44, -0.2, 0.36)), 0.3, act.hop(hat, 1.5, 0.09, { turn: 0.35 }));
  scene.spot("Switch the ship's lanterns", aboard(at("cabin", 0.16, -0.1, 0.42)), 0.17, act.lamps(1));
  scene.spot("Ring the ship's bell", [BX, BY, BZ - 0.1], 0.24, act.swing(bell, 2.4, { turn: 0.6 }), act.burst(ding, 0.1));
  scene.spot("Spin the ship's wheel", aboard([W[0], W[1] + 0.2, W[2]]), 0.24, act.spin(wheel, 2.6, 2));
  scene.spot("Send the hammerhead round the mast", K, 0.6, act.spin(shark, 4.2, 2));
  sea.calls([act.swing(lookout, 2.4, { turn: 0.3, after: sea.whaleAt(0.4) }), act.hop(hat, 1.5, 0.09, { turn: 0.35, after: sea.whaleAt(-1.6) })], [act.hop(player, 0.7, 0.05, { after: sea.subAt(-1) }), act.swing(eel, 1.4, { move: [0.05, 0, 0.03], after: sea.subAt(1.1) })]);
  return scene;
}

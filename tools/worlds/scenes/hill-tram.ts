import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { shadeOn } from "../animals";
import { burstOf, comes, leaning, person, roundTrip } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, together, without, type Vec3 } from "../shapes";

/** How much the street climbs, and how high it is at `x`. */
const CLIMB = 0.27;
const street = (x: number) => clamp((x + 1.95) * CLIMB, 0, 1.12);
/** Where the upper street ends in a wall, and where the lower one ends in the sea. */
const [WALL, QUAY] = [0.5, 1.24];
const STEPS = { from: 1.02, run: 0.165, rise: 0.14, count: 8 };

export function hillTram(): Scene {
  const scene = new Scene("hill-tram", "Hill tram", { rock: "#DCC7AC", grass: "#5DB456", wall: "#FFEFD2", roof: "#E9743A", wood: "#96643F", water: "#2BB2D8", light: "#FFCB2E", pine: "#2A5FCB", cloth: "#FF7F8C", bloom: "#EE4FA4", metal: "#7D8798", snow: "#FFFFFF" });
  scene.about = "A yellow tram climbs a steep street by the sea, past washing on a line and sardines on a grill.";
  scene.words = "lisbon portugal portuguese tramway street hill steep harbour azulejo tiles church bell guitar fado oranges gulls pigeons football boat cat cafe summer";
  scene.view = { yaw: 0.3, pitch: 0.37, distance: 17, target: [0, 0.45, 0] };
  scene.key = [-0.34, 0.56, 0.78];
  scene.light = "day";
  scene.lampColour = "#FFDFA6";
  scene.sky = skyLike("soft-rose-smoke", { stops: ["#2F86CF", "#6FBBE6", "#B9E1F0", "#FBE9CC", "#FFD3A3"], loop: 40 });
  const kit = new Kit(scene, 1901);
  const [stone, cream, white, tile, yellow, coral, terracotta, orange, sea, green, bloom, iron, dark, wood, glass, lit, black] = [kit.mat("stone", { glow: 0.42 }), kit.mat("wall", { glow: 0.5 }), kit.mat("white", { glow: 0.55 }), kit.mat("tile", { surface: "pine", gain: 1.12, glow: 0.4, grain: 0.03 }), kit.mat("yellow", { surface: "light", gain: 0.94, glow: 0.5, grain: 0.03 }), kit.mat("cloth", { glow: 0.45 }), kit.mat("roof", { glow: 0.36 }), kit.mat("orange", { surface: "roof", gain: 1.16, glow: 0.5 }), kit.mat("teal", { surface: "water", gain: 1, glow: 0.42, grain: 0.04 }), kit.mat("leaf", { glow: 0.3 }), kit.mat("bloom", { glow: 0.4 }), kit.mat("iron"), kit.mat("dark"), kit.mat("wood"), kit.mat("glass", { surface: "pine", gain: 0.62, grain: 0.03 }), kit.mat("lit"), kit.mat("black")];
  const skins = [kit.mat("fair", { surface: "wall", gain: 0.96, glow: 0.5 }), kit.mat("tan", { surface: "rock", gain: 0.98, glow: 0.5 }), kit.mat("brown", { surface: "wood", gain: 1.12, glow: 0.4 })];

  // ── the hill, the wall and the quay ──
  const land = (x: number, z: number) => Math.max(Math.abs(x - 0.06) - 2.66, -1.45 - z);
  const blocks = (u: number, v: number) => (fract(v / 0.13) < 0.13 || fract((u + 9 + (Math.floor(v / 0.13) % 2) * 0.14) / 0.28) < 0.07 ? 0.78 : 0.96 + 0.08 * noise(Math.floor(u / 0.28) * 3, Math.floor(v / 0.13) * 5, 1));
  /** A picture made of tiles: a ship under a sun, in blue on white. */
  const mural = (u: number, v: number): Paint => {
    const rim = Math.max(Math.abs(u) - 0.5, Math.abs(v) - 0.165);
    if (rim > -0.036) return { mat: fract((u + v + 9) / 0.09) < 0.5 ? yellow : tile, tone: 1 };
    if (v < -0.055 + 0.018 * Math.sin(u * 22)) return { mat: tile, tone: fract((u + 9) / 0.12 + 0.5 * Math.floor(v / 0.03)) < 0.3 ? 1.4 : 1 };
    const ship = Math.max(Math.abs(u + 0.06) - 0.15 - v * 0.6, -0.06 - v, v - 0.005);
    const sails = Math.min(Math.max(Math.abs(u + 0.13) - 0.055 + 0.4 * (v - 0.05), Math.abs(v - 0.06) - 0.045), Math.max(Math.abs(u - 0.0) - 0.055 + 0.4 * (v - 0.06), Math.abs(v - 0.068) - 0.055));
    if (ship < 0 || sails < 0 || flat(u - 0.3, v - 0.055) < 0.04) return { mat: tile, tone: sails < 0 ? 1.35 : 0.85 };
    return { mat: white, tone: 1 };
  };
  scene.add(shape((x, y, z) => Math.max(land(x, z), z - WALL, y - street(x), -1.05 - y) * 0.9, [0.06, 0, -0.5], 3.1), (x, y, z, _nx, ny, nz) => {
    if (ny > 0.6) {
      if (z > -0.1 && z < 0.43 && x < 2.3) {
        if (Math.min(Math.abs(z - 0.04), Math.abs(z - 0.29)) < 0.02) return { mat: iron, tone: 1.15 };
        return { mat: stone, tone: 0.74 + 0.16 * noise(Math.floor(x / 0.09), 1, Math.floor(z / 0.09)) };
      }
      return { mat: cream, tone: fract((x + z + 9) / 0.16) < 0.12 || fract((x - z + 9) / 0.16) < 0.12 ? 0.76 : 0.94 };
    }
    if (nz > 0.5 && y > 0) return Math.max(Math.abs(x - 0.36) - 0.62, Math.abs(y - 0.265) - 0.205) < 0 ? mural((x - 0.36) / 1.24, (y - 0.265) / 1.24) : { mat: cream, tone: blocks(x, y) };
    return { mat: stone, tone: y < -0.25 ? 0.66 : 0.8 + 0.12 * noise(x * 3, y * 6, z * 3) };
  });
  scene.add(shape((x, y, z) => Math.max(land(x, z), WALL - 0.05 - z, z - QUAY, y, -1.05 - y), [0.06, -0.5, 0.85], 2.85), (x, y, z, _nx, ny) => {
    if (ny > 0.6) return z > QUAY - 0.1 ? { mat: stone, tone: 1.02 } : { mat: Math.sin(z * 17 + 1.7 * Math.sin(x * 5.2)) > 0.35 ? glass : cream, tone: 0.96 };
    return { mat: stone, tone: y < -0.24 ? 0.6 : blocks(x + z, y + 1) * 0.92 };
  });
  kit.sea({ w: 2.95, d: 1.95, y: -0.27, deep: 0.8, shore: (x, z) => Math.max(land(x, z), z - QUAY) });

  // A low wall along the drop, and the steps down.
  scene.add(shape((x, y, z) => Math.max(Math.abs(z - WALL + 0.035) - 0.04, Math.abs(x + 0.42) - 1.4, y - street(x) - 0.075, street(x) - 0.05 - y) * 0.9, [-0.42, 0.45, WALL], 1.5), { mat: white, tone: 1 });
  const stair = (x: number) => STEPS.rise * clamp(Math.floor((x - STEPS.from) / STEPS.run) + 1, 0, STEPS.count);
  scene.add(shape((x, y, z) => Math.max(Math.abs(z - WALL - 0.17) - 0.18, STEPS.from - x, x - 2.71, y - stair(x), -0.1 - y) * 0.8, [1.87, 0.5, WALL + 0.17], 1.12), (x, y, z, _nx, ny, nz) => {
    if (ny > 0.6) return { mat: white, tone: 0.98 };
    if (nz > 0.5) {
      const door = Math.min(flat(x - 2.32, y - 0.36) - 0.15, Math.max(Math.abs(x - 2.32) - 0.15, Math.abs(y - 0.18) - 0.18));
      if (door < 0) return { mat: Math.abs(x - 2.32) < 0.012 ? dark : wood, tone: fract((x + 9) / 0.075) < 0.2 ? 0.8 : 1.1 };
      if (door < 0.045) return { mat: tile, tone: 1.1 };
      return { mat: cream, tone: blocks(x, y) };
    }
    return { mat: tile, tone: fract((z + 9) / 0.09) < 0.5 ? 1.5 : 0.95 };
  });

  // ── houses, each a little higher than the last ──
  type Look = { mat: number; shutters: number; tiled?: boolean; shop?: number; cols?: number };
  const townhouse = (w: number, h: number, seed: number, o: Look): Thing => {
    const [cols, d] = [o.cols ?? 2, 0.9];
    const front = (x: number, y: number): Paint => {
      if (Math.abs(x) > w / 2 - 0.035 || y > h - 0.05) return { mat: white, tone: 0.98 };
      const col = Math.floor(((x + w / 2) / w) * cols);
      const u = x + w / 2 - ((col + 0.5) * w) / cols;
      if (y < 0.4) {
        if (o.shop !== undefined) {
          const pane = Math.max(Math.abs(x + 0.06) - w / 2 + 0.17, Math.abs(y - 0.19) - 0.12);
          if (pane < 0) return { mat: lit, tone: 0.95 };
          return pane < 0.03 ? { mat: o.shutters, tone: 1 } : { mat: o.mat, tone: 0.95 };
        }
        const door = Math.max(Math.abs(u) - 0.075, Math.abs(y - 0.14) - 0.17);
        if (col === seed % cols && door < 0.028) return door < 0 ? { mat: o.shutters, tone: fract((u + 9) / 0.05) < 0.25 ? 0.8 : 1 } : { mat: white, tone: 1 };
      }
      const row = Math.floor((y - 0.06) / 0.37);
      const v = y - 0.06 - (row + 0.52) * 0.37;
      const pane = Math.max(Math.abs(u) - 0.055, Math.abs(v) - 0.095);
      if (row * 0.37 + 0.4 < h) {
        if (pane < 0) return Math.abs(u) < 0.011 ? { mat: white, tone: 0.95 } : { mat: noise(col * 7 + seed, row * 5, 3) > 0.05 ? lit : glass, tone: 1 };
        if (pane < 0.022) return { mat: white, tone: 1.02 };
        if (Math.max(Math.abs(Math.abs(u) - 0.1) - 0.026, Math.abs(v) - 0.1) < 0) return { mat: o.shutters, tone: fract((v + 9) / 0.05) < 0.4 ? 0.8 : 1 };
      }
      if (o.tiled && Math.abs(fract((x + 9) / 0.13) - 0.5) + Math.abs(fract((y + 9) / 0.13) - 0.5) < 0.27) return { mat: white, tone: 1 };
      return { mat: o.mat, tone: 0.98 + 0.05 * noise(x * 5, y * 5, seed) };
    };
    const t = new Thing()
      .add(box(0, h / 2 - 0.2, -d / 2, w / 2, h / 2 + 0.2, d / 2, 0.006), (x, y, _z, nx, _ny, nz) => (nz > 0.5 ? front(x, y) : { mat: o.mat, tone: nx < -0.5 ? 0.92 : 0.86 }))
      .add(shape((x, y, z) => Math.max(Math.abs(x) - w / 2 - 0.045, y - h - 0.3 * (1 - Math.abs(z + d / 2) / (d / 2 + 0.07)), h - 0.012 - y) * 0.85, [0, h + 0.14, -d / 2], 0.72), (x, y, _z, nx) => ({ mat: terracotta, tone: Math.abs(nx) > 0.6 || y < h + 0.012 ? 0.75 : fract((x + 9) / 0.075) < 0.36 ? 0.8 : 1.06 }));
    if (seed % 2) t.add(box(w * 0.24, h + 0.24, -d * 0.62, 0.055, 0.13, 0.055, 0.008), { mat: white, tone: 0.95 }).add(box(w * 0.24, h + 0.38, -d * 0.62, 0.07, 0.018, 0.07, 0.006), terracotta);
    return t;
  };
  /** A balcony with a railing and flowers. */
  const balcony = (w: number, pots: number): Thing => {
    const t = new Thing().add(box(0, 0, 0.07, w, 0.018, 0.075, 0.006), white);
    t.add(shape((x, y, z) => Math.max(Math.abs(y - 0.075) - 0.075, Math.max(Math.abs(Math.max(Math.abs(x) - w, z - 0.135)) - 0.012, -z), y > 0.13 ? -1 : 0.013 - Math.abs(fract((x + z + 9) / 0.075) - 0.5) * 0.075 - 0.02) * 0.8, [0, 0.08, 0.07], w + 0.12), { mat: iron, tone: 0.9 }, { shadow: false });
    for (let i = 0; i < pots; i += 1) for (let k = 0; k < 9; k += 1) t.disc({ at: [-w + 0.05 + ((2 * w - 0.1) * (i + 0.5)) / pots + kit.between(-0.05, 0.05), 0.15 + kit.between(-0.07, 0.05), 0.155], faces: [kit.between(-0.4, 0.4), 0.4, 1], r: 0.026, mat: k % 3 ? bloom : green, moves: DISC.sway, start: 0.1 });
    return t;
  };
  const FACE = -0.27;
  const homes: [number, number, number, Look][] = [
    [-2.24, 0.66, 0.86, { mat: coral, shutters: green }],
    [-1.57, 0.66, 1.2, { mat: tile, shutters: white, tiled: true }],
    [-0.88, 0.7, 0.98, { mat: yellow, shutters: sea }],
    [-0.16, 0.72, 1.3, { mat: white, shutters: tile }],
    [0.55, 0.68, 1.02, { mat: sea, shutters: cream, shop: 1 }],
    [1.24, 0.68, 1.2, { mat: cream, shutters: green }],
  ];
  homes.forEach(([x, w, h, look], i) => scene.put(townhouse(w, h, i, look), [x, street(x - w / 2) + 0.02, FACE]));
  const shelf = (i: number, u: number, up: number, w: number, pots: number) => scene.put(balcony(w, pots), [homes[i][0] + u, street(homes[i][0] - homes[i][1] / 2) + 0.02 + up, FACE]);
  shelf(0, 0.16, 0.46, 0.13, 2);
  shelf(1, 0, 0.83, 0.28, 4);
  shelf(3, 0.18, 0.83, 0.14, 2);
  shelf(3, -0.18, 0.46, 0.14, 2);
  shelf(5, 0.17, 0.83, 0.14, 2);

  // The greengrocer, with an awning and crates of fruit.
  const [SHOP, FLOOR] = [homes[4][0], street(homes[4][0])];
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - SHOP) - 0.3, Math.abs(y - FLOOR - 0.4 + 0.45 * (z - FACE)) - 0.02, z - FACE - 0.2, FACE - z) * 0.85, [SHOP, FLOOR + 0.36, FACE + 0.1], 0.36), (x) => ({ mat: fract((x + 9) / 0.12) < 0.5 ? white : coral, tone: 1.05 }));
  for (const [dx, mat] of [[-0.2, green], [0, coral], [0.2, orange]] as const) {
    const [x, y] = [SHOP + dx, street(SHOP + dx)];
    scene.put(leaning(new Thing().add(box(0, 0.09, 0, 0.09, 0.06, 0.07, 0.008), (_x, py) => ({ mat: wood, tone: fract(py / 0.05) < 0.3 ? 0.75 : 1.1 })).add(together(...Array.from({ length: 6 }, (_, k) => sphere(-0.055 + (k % 3) * 0.055, 0.165, -0.03 + 0.06 * Math.floor(k / 3), 0.036))), { mat, tone: 1.05 }), [0, 0, 1], 0.2), [x, y, FACE + 0.13]);
  }
  const spill = burstOf(scene, { speed: 1.1, gravity: 0, seconds: 4.2 }, Array.from({ length: 9 }, (_, i) => ({ at: [SHOP + 0.04 - 0.03 * (i % 3), FLOOR + 0.09, FACE + 0.25 + 0.03 * (i % 3)] as Vec3, faces: [-1, -CLIMB, 0.02 + 0.07 * (i % 3)] as Vec3, r: 0.05, mat: i % 2 ? orange : terracotta, start: i / 8, tone: i % 2 ? 0.92 : 0.7, light: [0.85, 0.5, 0.1, 0] as [number, number, number, number] })));

  // Washing over the pavement.
  const [LEFT, RIGHT]: [Vec3, Vec3] = [[-1.2, 1.24, FACE + 0.12], [0.16, 1.52, FACE + 0.12]];
  scene.put(kit.string(LEFT, RIGHT, 0, { sag: 0.05, cord: "dark" }), [0, 0, 0]);
  const laundry = scene.part({ pivot: [-0.5, 1.36, FACE + 0.12], axis: [1, 0, 0], swing: 0.1, beats: 6, near: { reach: 0.42, at: [-0.5, 1.26, FACE + 0.12], turn: 0.4 } });
  ([[0.1, 0.09, 0.2, white], [0.27, 0.075, 0.13, coral], [0.43, 0.1, 0.24, sea], [0.62, 0.07, 0.14, yellow], [0.77, 0.1, 0.2, white], [0.92, 0.06, 0.13, tile]] as const).forEach(([u, w, h, mat], i) => {
    const [x, y] = [LEFT[0] + (RIGHT[0] - LEFT[0]) * u, LEFT[1] + (RIGHT[1] - LEFT[1]) * u - 0.2 * u * (1 - u)];
    const shirt = i % 2 === 1;
    scene.add(shape((px, py, pz) => {
      const [dx, dy] = [Math.abs(px - x), y - py];
      const cut = shirt ? Math.max(Math.min(dx - w * 0.72, Math.max(dx - w * 1.35, dy - 0.055)), dy - h) : Math.max(dx - w, dy - h);
      return Math.max(cut, -dy, Math.abs(pz - LEFT[2] - 0.018 * Math.sin(px * 40)) - 0.019) * 0.8;
    }, [x, y - h / 2, LEFT[2]], 0.24), (px) => ({ mat, tone: mat === white && i === 0 && fract((px + 9) / 0.06) < 0.4 ? 0.85 : 1.05 }), { part: laundry });
  });

  // A neighbour at the window lets a basket down on a rope.
  const NEXT: Vec3 = [homes[5][0] - 0.17, street(homes[5][0] - 0.34) + 0.02 + 0.63, FACE + 0.02];
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.0, 0.0, 0.075, 0.075, 0.05), capsule([-0.05, 0.02, 0.03], [-0.03, -0.03, 0.13], 0.02), capsule([0.05, 0.02, 0.03], [0.03, -0.03, 0.13], 0.02)), coral)
    .add(sphere(0, 0.105, 0.02, 0.056), skins[1])
    .add(melted(0.02, ellipsoid(0, 0.13, -0.0, 0.066, 0.045, 0.06), sphere(0, 0.17, -0.03, 0.035)), { mat: dark, tone: 1 }), NEXT);
  const winch = scene.part({ pivot: [NEXT[0], NEXT[1] - 0.4, NEXT[2] + 0.17], near: { reach: 0.24, at: [NEXT[0], NEXT[1] - 0.44, NEXT[2] + 0.17], move: [0, 0.1, 0] } });
  for (let i = 0; i < 24; i += 1) scene.disc({ at: [NEXT[0], NEXT[1] - 0.02 - i * 0.0165, NEXT[2] + 0.17], faces: [0, 0.1, 1], r: 0.012, mat: wood, light: [1, 0.8, 0, 0] });
  scene.put(new Thing()
    .add(without(cylinder(0, 0.05, 0, 0.075, 0.05, 0.01), cylinder(0, 0.09, 0, 0.055, 0.05, 0.01)), (_x, y) => ({ mat: wood, tone: fract(y / 0.035) < 0.4 ? 0.9 : 1.35 }))
    .add(together(sphere(-0.02, 0.09, 0.01, 0.034), sphere(0.03, 0.09, -0.01, 0.03)), { mat: orange, tone: 1 })
    .add(capsule([-0.03, 0.1, 0], [0.04, 0.19, -0.01], 0.02), { mat: stone, tone: 1.1 }), [NEXT[0], NEXT[1] - 0.52, NEXT[2] + 0.17], { part: winch });

  // ── the tram ──
  const STOP = -1.12;
  const TILT = Math.atan(CLIMB);
  const car = new Thing()
    .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.52 + 0.1 * clamp(y - 0.3, 0, 1), Math.abs(z) - 0.175, Math.abs(y - 0.3) - 0.215) * 0.95 - 0.012, [0, 0.3, 0], 0.62), (x, y, z, nx, ny, nz) => {
      if (ny > 0.6) return { mat: white, tone: 1 };
      if (y < 0.115) return { mat: dark, tone: 0.9 };
      if (y > 0.31 && y < 0.445) {
        const post = Math.abs(nz) > 0.5 ? Math.abs(fract((x + 0.52) / 0.26) - 0.5) * 0.26 > 0.11 : Math.abs(z) > 0.135 || Math.abs(z) < 0.014;
        return post ? { mat: white, tone: 0.98 } : { mat: glass, tone: y > 0.415 ? 1.5 : 1.15 };
      }
      if (y > 0.29) return { mat: white, tone: 1 };
      if (Math.abs(nx) > 0.5 && flat(z, y - 0.215) < 0.045) return { mat: white, tone: 1.1 };
      return { mat: yellow, tone: Math.abs(y - 0.255) < 0.014 ? 0.7 : 1.05 };
    })
    .add(box(0, 0.545, 0, 0.44, 0.022, 0.13, 0.012), { mat: white, tone: 0.9 })
    .add(together(...[-0.3, 0.3].flatMap((x) => [-0.13, 0.13].map((z) => shape((px, y, pz) => Math.max(flat(px - x, y - 0.06) - 0.062, Math.abs(pz - z) - 0.022), [x, 0.06, z], 0.07)))), iron)
    .add(together(pole([0.05, 0.56, 0], [-0.4, 0.9, 0], 0.013), sphere(-0.41, 0.91, 0, 0.022)), iron, { shadow: false })
    .add(together(box(0.56, 0.1, 0, 0.02, 0.035, 0.14, 0.01), box(-0.56, 0.1, 0, 0.02, 0.035, 0.14, 0.01)), iron);
  const HALT: Vec3 = [STOP, street(STOP) + 0.005, 0.165];
  // It never turns round, and stops where somebody points, from the foot of the hill to the church.
  const { who: tram } = comes(scene, leaning(car.with(shadeOn(kit, 0.5, 0.2)), [0, 0, 1], TILT), HALT, { size: 1.05, turns: false, rocks: 0, from: [-1.32, street(-1.32) + 0.005, 0.165], to: [1.4, street(-1.32) + 0.005, 0.165], slope: [CLIMB, 0], speed: 1.15, strolls: 24 });
  const sparks = scene.burst({ who: tram, at: [STOP - 0.38, street(STOP) + 0.86, 0.165], count: 40, mat: [yellow, white], r: 0.024, speed: 0.8, gravity: 1.2, seconds: 0.9, spread: 1.2 });

  // ── the church at the top ──
  const TOP = 1.12;
  const CHURCH: Vec3 = [2.12, TOP, -0.42];
  const gableTop = (x: number) => 0.78 + 0.2 * Math.max(0, 1 - (x / 0.2) ** 2) + 0.1 * Math.max(0, 1 - Math.abs(x) / 0.36);
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.36, z, -0.86 - z, y - (z > -0.06 ? gableTop(x) : 0.76), -0.05 - y) * 0.85, [0, 0.45, -0.43], 0.82), (x, y, _z, _nx, ny, nz) => {
      if (nz < 0.5) return ny > 0.5 && y < 0.8 ? { mat: terracotta, tone: 0.95 } : { mat: white, tone: 0.92 };
      const door = Math.min(flat(x, y - 0.22) - 0.1, Math.max(Math.abs(x) - 0.1, Math.abs(y - 0.11) - 0.11));
      if (door < 0) return { mat: wood, tone: fract((x + 9) / 0.05) < 0.25 ? 0.75 : 1.05 };
      if (door < 0.035) return { mat: stone, tone: 0.9 };
      if (flat(x, y - 0.6) < 0.07) return { mat: lit, tone: 1 };
      if (flat(x, y - 0.6) < 0.1) return { mat: yellow, tone: 0.9 };
      if (y > gableTop(x) - 0.05 || Math.abs(Math.abs(x) - 0.335) < 0.03 || Math.abs(y - 0.45) < 0.02) return { mat: stone, tone: 0.95 };
      return y < 0.42 ? { mat: Math.abs(fract((x + 9) / 0.12) - 0.5) + Math.abs(fract((y + 9) / 0.12) - 0.5) < 0.25 ? white : tile, tone: 1.05 } : { mat: white, tone: 1.02 };
    })
    .add(together(pole([0, 1.04, -0.03], [0, 1.24, -0.03], 0.016), pole([-0.055, 1.17, -0.03], [0.055, 1.17, -0.03], 0.016)), { mat: yellow, tone: 1 }), CHURCH);
  const TOWER: Vec3 = [CHURCH[0] + 0.5, TOP, CHURCH[2] - 0.17];
  scene.put(new Thing()
    .add(without(box(0, 0.6, 0, 0.155, 0.65, 0.155, 0.008), together(shape((x, y) => Math.min(flat(x, y - 1.02) - 0.095, Math.max(Math.abs(x) - 0.095, Math.abs(y - 0.93) - 0.09)), [0, 0.98, 0], 0.4), shape((_x, y, z) => Math.min(flat(z, y - 1.02) - 0.095, Math.max(Math.abs(z) - 0.095, Math.abs(y - 0.93) - 0.09)), [0, 0.98, 0], 0.4))), (x, y, z, _nx, ny) => {
      if (Math.abs(y - 0.76) < 0.025 || y > 1.2) return { mat: stone, tone: 0.95 };
      if (Math.max(Math.abs(x), Math.abs(z)) < 0.14 && ny < 0.5 && y > 0.8) return { mat: stone, tone: 0.8 };
      return { mat: white, tone: 1 };
    })
    .add(melted(0.03, sphere(0, 1.27, 0, 0.145), cone(0, 1.42, 0, 0.05, 0.012, 0.09)), { mat: tile, tone: 1.1 })
    .add(sphere(0, 1.52, 0, 0.028), yellow), TOWER);
  const bell = scene.part({ pivot: [TOWER[0], TOP + 1.06, TOWER[2]], axis: [0, 0, 1], near: { reach: 0.3, at: [TOWER[0], TOP + 1.0, TOWER[2]], wakes: true }, swing: 0.3, beats: 7 });
  scene.add(melted(0.02, cone(TOWER[0], TOP + 0.98, TOWER[2], 0.075, 0.04, 0.055), sphere(TOWER[0], TOP + 1.03, TOWER[2], 0.04)), { mat: yellow, tone: 0.95 }, { part: bell });
  scene.add(sphere(TOWER[0], TOP + 0.91, TOWER[2], 0.022), dark, { part: bell });
  const ding = burstOf(scene, { speed: 0.7, gravity: 0, seconds: 1.5 }, Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * Math.PI * 2;
    return { at: [TOWER[0] + Math.cos(a) * 0.17, TOP + 1.0 + Math.sin(a) * 0.17, TOWER[2] + 0.2] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.1] as Vec3, r: 0.026, mat: yellow, start: 0 };
  }));

  // ── on the square and along the wall ──
  const flock = scene.part({ pivot: [2.0, TOP, 0.1], near: { reach: 0.42, at: [2.02, TOP + 0.08, 0.14], move: [0.06, 0.2, -0.04], turn: 0.3 } });
  for (const [x, z, yaw] of [[1.72, 0.02, 0.6], [1.92, 0.2, -0.8], [2.14, 0.02, 2.2], [2.3, 0.24, -0.4], [2.04, 0.34, 1.4]]) scene.put(kit.bird("metal", "iron", "roof"), [x, TOP + 0.01, z], { yaw, size: 0.62, part: flock });
  scene.add(shape((x, y, z) => Math.max(Math.min(Math.max(Math.abs(x - 2.66) - 0.025, Math.abs(z + 0.02) - 0.48)), Math.min(Math.abs(y - TOP - 0.17) - 0.02, Math.max(y - TOP - 0.17, 0.012 - Math.abs(fract((z + 9) / 0.12) - 0.5) * 0.12 + 0.012)), TOP - y) * 0.7, [2.66, TOP + 0.1, 0], 0.55), { mat: white, tone: 1 });
  const CAT = -0.02;
  const stroll = scene.part({ pivot: [CAT, street(CAT) + 0.075, WALL - 0.035], axis: [0, 1, 0] });
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.105, 0, 0.05, 0.05, 0.115), sphere(0, 0.165, 0.125, 0.05), ...[-1, 1].flatMap((s) => [-0.08, 0.08].map((z) => capsule([s * 0.026, 0.08, z], [s * 0.026, 0.014, z], 0.016)))), { mat: black, tone: 1.5 })
    .add(together(cone(-0.028, 0.218, 0.12, 0.02, 0.002, 0.026), cone(0.028, 0.218, 0.12, 0.02, 0.002, 0.026), capsule([0, 0.12, -0.11], [0, 0.27, -0.17], 0.015)), { mat: black, tone: 1.5 })
    .add(together(sphere(-0.02, 0.175, 0.17, 0.011), sphere(0.02, 0.175, 0.17, 0.011)), { mat: yellow, tone: 1.2 }, { shadow: false }), [CAT, street(CAT) + 0.075, WALL - 0.035], { yaw: Math.PI / 2 - 0.25, size: 1.1, part: stroll, looks: 0.8 });
  // Flowers that hang over the wall.
  for (const [x0, w, n] of [[-1.28, 0.34, 80], [0.98, 0.2, 52]]) for (let i = 0; i < n; i += 1) {
    const [dx, drop] = [kit.between(-w, w), kit.rnd() ** 1.6];
    const y = street(x0 + dx) + 0.13 - drop * Math.min(0.42, street(x0 + dx) + 0.08) * (1 - 0.6 * Math.abs(dx / w));
    scene.disc({ at: [x0 + dx, y, WALL + 0.03 + 0.03 * kit.rnd()], faces: [kit.between(-0.5, 0.5), 0.4, 1], r: 0.034, mat: i % 4 ? bloom : green, moves: DISC.sway, start: 0.15 });
  }

  // ── down on the quay ──
  const parasol = (mat: number): Thing => new Thing()
    .add(pole([0, 0, 0], [0, 0.54, 0], 0.016), wood)
    .add(shape((x, y, z) => Math.max(Math.abs(y - 0.55 + 0.4 * flat(x, z)) - 0.02, flat(x, z) - 0.26) * 0.85, [0, 0.5, 0], 0.32), (x, _y, z) => ({ mat: fract((Math.atan2(z, x) / Math.PI) * 4) < 0.5 ? mat : white, tone: 1.05 }))
    .add(cylinder(0, 0.2, 0, 0.13, 0.014, 0.006), white);
  scene.put(parasol(tile), [-2.12, 0, 0.84]);
  scene.put(parasol(coral), [-1.5, 0, 0.94]);
  const guest = (coat: number, skin: number, hair: number): Thing => new Thing().with(person(kit, { coat, legs: tile, skin: skins[skin], hat: "none", sits: true }), [0, 0.12, 0]).add(ellipsoid(0, 0.392, -0.012, 0.064, 0.044, 0.06), { mat: hair, tone: 1 }).add(cylinder(0, 0.06, 0, 0.065, 0.06, 0.008), wood);
  scene.put(guest(yellow, 0, dark), [-2.33, 0, 0.86], { yaw: 1.3, looks: 0.45 });
  scene.put(guest(white, 2, black), [-1.91, 0, 0.8], { yaw: -1.2, looks: 0.45 });
  scene.put(guest(sea, 1, orange), [-1.28, 0, 0.98], { yaw: -1.3, looks: 0.45 });
  const GRILL: Vec3 = [-0.8, 0, 0.92];
  scene.add(together(box(GRILL[0], 0.2, GRILL[2], 0.2, 0.045, 0.1, 0.008), ...[-1, 1].flatMap((s) => [-1, 1].map((q) => pole([GRILL[0] + s * 0.17, 0, GRILL[2] + q * 0.08], [GRILL[0] + s * 0.17, 0.17, GRILL[2] + q * 0.08], 0.014)))), { mat: kit.mat("metal"), tone: 0.9 });
  for (let i = 0; i < 26; i += 1) scene.disc({ at: [GRILL[0] + kit.between(-0.17, 0.17), 0.25, GRILL[2] + kit.between(-0.08, 0.08)], faces: [0, 1, 0.3], r: 0.024, mat: kit.mat("ember"), moves: DISC.twinkle, start: kit.rnd(), light: [1, 1, 0, 1] });
  const supper = scene.part({ pivot: [GRILL[0], 0.28, GRILL[2]], axis: [1, 0, 0], near: { reach: 0.2, move: [0, 0.045, 0], turn: 0.25 } });
  scene.add(together(...[-0.13, -0.045, 0.045, 0.13].map((dx) => melted(0.01, ellipsoid(GRILL[0] + dx, 0.28, GRILL[2] + 0.01, 0.026, 0.022, 0.075), cone(GRILL[0] + dx, 0.28, GRILL[2] - 0.08, 0.02, 0.02, 0.012)))), { mat: kit.mat("metal"), tone: 1.3 }, { part: supper });
  kit.mat("smoke", { surface: "snow", gain: 0.86, glow: 0.2 });
  scene.put(kit.smoke(16, "smoke", 0.034), [GRILL[0], 0.3, GRILL[2]]);
  const puff = scene.burst({ at: [GRILL[0], 0.32, GRILL[2]], count: 46, mat: kit.mat("smoke"), r: 0.06, speed: 0.6, gravity: -0.4, seconds: 1.8, spread: 0.5 });
  scene.put(new Thing().with(person(kit, { coat: white, legs: dark, skin: skins[1], hat: "none" }), [0, 0, 0]).add(melted(0.02, cylinder(0, 0.44, 0, 0.055, 0.035, 0.01), sphere(0, 0.48, 0, 0.06)), white).add(capsule([0.06, 0.27, 0.02], [0.08, 0.25, 0.15], 0.021), white), [GRILL[0] + 0.32, 0, GRILL[2] - 0.12], { yaw: -0.9, size: 1.08, looks: 0.7 });

  // ── a rooster in all its colours, who struts to whoever points ──
  const ROOSTER: Vec3 = [-0.16, 0, 1.16];
  const proud = new Thing()
    .add(melted(0.04, ellipsoid(0, 0.19, -0.01, 0.08, 0.084, 0.118), capsule([0, 0.22, 0.06], [0, 0.36, 0.085], 0.05), sphere(0, 0.385, 0.09, 0.052)), (_x, y, z) => {
      const row = Math.floor((z + 9) / 0.078);
      const [u, v] = [fract((z + 9) / 0.078) - 0.5, fract((y + (row % 2) * 0.035) / 0.07) - 0.5];
      return y < 0.34 && flat(u, v) < 0.27 ? { mat: [yellow, coral, white][row % 3], tone: 1.1 } : { mat: black, tone: 1.5 };
    })
    .add(together(sphere(0, 0.436, 0.065, 0.024), sphere(0, 0.45, 0.092, 0.026), sphere(0, 0.434, 0.12, 0.022), ellipsoid(0, 0.336, 0.138, 0.016, 0.028, 0.016)), { mat: coral, tone: 0.95 })
    .add(together(pole([0, 0.388, 0.13], [0, 0.374, 0.195], 0.02, 0.005), ...[-1, 1].flatMap((s) => [pole([s * 0.036, 0.13, 0], [s * 0.036, 0.012, 0.008], 0.015), ellipsoid(s * 0.036, 0.011, 0.034, 0.022, 0.011, 0.044)])), { mat: yellow, tone: 1.1 })
    .add(together(sphere(-0.042, 0.396, 0.116, 0.014), sphere(0.042, 0.396, 0.116, 0.014)), { mat: white, tone: 1.15 }, { shadow: false });
  [coral, yellow, green, tile, white].forEach((mat, k) => {
    const a = 0.12 + k * 0.33;
    proud.add(together(capsule([0, 0.22, -0.09], [0, 0.22 + Math.cos(a) * 0.2, -0.11 - Math.sin(a) * 0.17], 0.036), sphere(0, 0.22 + Math.cos(a) * 0.21 - 0.03, -0.14 - Math.sin(a) * 0.2, 0.03)), { mat, tone: 1.1 });
  });
  const { who: rooster } = comes(scene, proud, ROOSTER, { yaw: 0.9, size: 1.36, waddles: [0.12, 0.26], from: [-2.3, 0, 1.14], to: [1.95, 0, 1.18], speed: 1.15, strolls: 7 });
  const plumes = scene.burst({ who: rooster, at: [ROOSTER[0], 0.32, ROOSTER[2]], count: 34, mat: [coral, yellow, green, tile], r: 0.03, speed: 0.8, gravity: 0.7, seconds: 1.7, spread: 0.9, wide: 0.08 });

  // Two children and a ball.
  const BALL: Vec3 = [0.42, 0.055, 1.0];
  const kick = scene.part({ pivot: BALL, axis: [0, 0, 1], near: { reach: 0.2, move: [0, 0.09, 0], turn: 0.6 } });
  scene.add(sphere(...BALL, 0.055), (x, y, z) => ({ mat: noise(x * 26, y * 26, z * 26) > 0.28 ? black : white, tone: 1.05 }), { part: kick });
  const kids = scene.part({ pivot: [0.4, 0, 0.95], near: { reach: 0.4, at: [0.5, 0.3, 0.97], move: [0, 0.07, 0] } });
  scene.put(new Thing().with(person(kit, { coat: coral, legs: white, skin: skins[2], hat: "none", wave: true }), [0, 0, 0]).add(ellipsoid(0, 0.4, -0.008, 0.064, 0.042, 0.06), black), [0.18, 0, 0.94], { yaw: 1.2, size: 0.84, part: kids });
  scene.put(new Thing().with(person(kit, { coat: green, legs: tile, skin: skins[0], hat: "none" }), [0, 0, 0]).add(melted(0.02, ellipsoid(0, 0.4, -0.008, 0.064, 0.042, 0.06), sphere(0, 0.36, -0.07, 0.03)), { mat: yellow, tone: 0.8 }), [0.82, 0, 1.0], { yaw: -1.4, size: 0.84, part: kids });

  // A guitar on the steps.
  const PLAYER: Vec3 = [STEPS.from + STEPS.run * 2.5, STEPS.rise * 3, WALL + 0.2];
  const song = scene.part({ pivot: PLAYER, axis: [0, 0, 1], swing: 0.05, beats: 6 });
  scene.put(new Thing()
    .with(person(kit, { coat: black, legs: black, skin: skins[1], hat: "none", sits: true }), [0, 0, 0])
    .add(ellipsoid(0, 0.268, -0.008, 0.064, 0.042, 0.06), { mat: dark, tone: 0.9 })
    .with(leaning(new Thing().add(together(ellipsoid(-0.05, 0, 0, 0.066, 0.06, 0.026), ellipsoid(0.035, 0, 0, 0.05, 0.046, 0.026)), (x, y) => ({ mat: flat(x - 0.005, y) < 0.02 ? black : orange, tone: 0.95 })).add(pole([0.07, 0, 0.01], [0.24, 0, 0.01], 0.015), dark), [0, 0, 1], 0.4), [0, 0.12, 0.12]), PLAYER, { yaw: 0.1, size: 1.1, part: song });
  scene.put(new Thing()
    .add(melted(0.03, cone(0, 0.15, 0, 0.12, 0.05, 0.14), ellipsoid(0, 0.3, 0, 0.06, 0.06, 0.05)), { mat: black, tone: 1.4 })
    .add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - 0.05 - 0.45 * (0.36 - y)) - 0.02, 0.22 - y, y - 0.35) * 0.8, [0, 0.28, 0], 0.16), coral)
    .add(sphere(0, 0.4, 0.005, 0.058), skins[0])
    .add(melted(0.02, ellipsoid(0, 0.428, -0.012, 0.065, 0.044, 0.06), sphere(0, 0.42, -0.07, 0.035)), { mat: black, tone: 1.2 }), [1.18, 0, WALL + 0.52], { yaw: 0.35, size: 1.06, part: song });
  const NOTE = ["0011", "0010", "0010", "1110", "1110"];
  const notes = burstOf(scene, { speed: 0.02, gravity: -0.26, seconds: 3.4 }, [0, 1].flatMap((k) => NOTE.flatMap((row, j) => [...row].flatMap((v, i) => (v === "1" ? [{ at: [PLAYER[0] - 0.16 + k * 0.3 + i * 0.045, PLAYER[1] + 0.5 + k * 0.1 - j * 0.045, PLAYER[2] + 0.12] as Vec3, faces: [k ? 0.7 : -0.7, 0.2, 0.3] as Vec3, r: 0.031, mat: k ? bloom : tile, start: k }] : [])))));

  // ── lamps, trees, a boat and gulls ──
  for (const [x, y, z] of [[-2.42, 0, 0.6], [-0.38, 0, 0.62], [1.62, street(1.62), 0.44], [2.52, TOP, 0.34]]) scene.put(kit.lampPost(0.6, { post: "iron", reach: 1.1, power: 1.2 }), [x, y, z]);
  const fruit = (): Thing => kit.tree(0.6, 0.27).add(together(...Array.from({ length: 13 }, (_, i) => {
    const [a, u] = [i * 2.39996, 0.75 - (i / 13) * 1.3];
    return sphere(Math.cos(a) * 0.27 * Math.sqrt(1 - u * u), 0.62 + 0.25 * u, Math.sin(a) * 0.27 * Math.sqrt(1 - u * u), 0.042);
  })), { mat: orange, tone: 1.05 });
  for (const [x, z] of [[2.24, 1.04], [-2.44, 0.3]]) scene.put(fruit(), [x, 0, z]);
  const BOAT: Vec3 = [-1.2, -0.24, 1.62];
  const row = scene.part({ pivot: BOAT, axis: [0, 0, 1], swing: 0.05, beats: 5, near: { reach: 0.4, at: [BOAT[0], BOAT[1] + 0.2, BOAT[2]], move: [-0.14, 0, 0.02], turn: 0.05 } });
  scene.put(kit.boat(0.92, { hull: "cloth", stripe: "white" }).with(new Thing().with(person(kit, { coat: white, legs: tile, skin: skins[2], hat: "straw", hatMat: yellow, sits: true }), [0, 0, 0]), [0, 0.12, -0.12]), BOAT, { yaw: -1.35, part: row });
  scene.put(kit.boat(0.7, { hull: "white", stripe: "pine", oars: false }), [1.5, -0.25, 1.62], { yaw: 1.7 });
  const gulls = scene.part({ pivot: [-1.0, 0, 0.6], turns: 1 });
  for (const [a, r, y] of [[0.4, 1.5, 2.0], [1.0, 1.62, 2.22], [3.3, 1.4, 2.1]]) {
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r * 0.9];
    scene.put(kit.bird(white, "metal", yellow, { flying: true }), [-1.0 + x, y, 0.6 + z], { yaw: Math.atan2(z, -x), size: 1.05, part: gulls });
  }

  // ── what a person can touch ──
  scene.spot("Turn the sardines on the grill", [GRILL[0], 0.27, GRILL[2]], 0.19, act.spin(supper, 0.9, 1, { move: [0, 0.3, 0] }), act.burst(puff, 0.7));
  scene.spot("Make the rooster flutter up", { who: rooster, at: [ROOSTER[0], 0.28, ROOSTER[2]] }, 0.24, act.spin({ who: rooster, through: ROOSTER, along: [0, 1, 0] }, 1, 1, { move: [0, 0.4, 0] }), act.burst(plumes, 0.1));
  scene.spot("Kick the ball to a friend", BALL, 0.16, act.go(kick, 3, { move: [0.3, 0, 0], turn: -5 }), act.bow(kick, 1.1, [0, 0.34, 0]), act.bow(kick, 1.1, [0, 0.34, 0], 1.88), act.hop(kids, 0.5, 0.08), act.hop(kids, 0.5, 0.08, { after: 1.2 }));
  scene.spot("Walk the cat along the wall", [CAT, street(CAT) + 0.2, WALL], 0.2, ...roundTrip(stroll, 5, [0.86, 0.86 * CLIMB, 0]));
  scene.spot("Ring the church bell", [TOWER[0], TOP + 1.0, TOWER[2]], 0.24, act.swing(bell, 3.4, { turn: 0.75 }), act.burst(ding, 0.2), act.burst(ding, 1.05), act.burst(ding, 1.9));
  scene.spot("Pull the basket to the window", [NEXT[0], NEXT[1] - 0.44, NEXT[2] + 0.17], 0.2, act.go(winch, 4, { move: [0, 0.38, 0] }));
  scene.spot("Play the guitar on the steps", [PLAYER[0], PLAYER[1] + 0.2, PLAYER[2]], 0.26, act.swing(song, 3, { turn: 0.13 }), act.burst(notes, 0.1), act.burst(notes, 1.8));
  scene.spot("Send the pigeons round the square", [2.02, TOP + 0.08, 0.14], 0.32, act.spin(flock, 4, 1, { move: [-0.4, 1.0, 0.2] }));
  scene.spot("Roll the oranges down the street", [SHOP, FLOOR + 0.16, FACE + 0.14], 0.3, act.burst(spill));
  scene.spot("Row the red boat out", [BOAT[0], BOAT[1] + 0.2, BOAT[2]], 0.4, act.go(row, 6, { move: [-1.0, 0, 0.12] }));
  scene.spot("Shake the washing on the line", [-0.5, 1.26, FACE + 0.12], 0.4, act.swing(laundry, 2.8, { turn: 0.75 }));
  scene.spot("Send the tram up the hill", { who: tram, at: [STOP, street(STOP) + 0.32, 0.17] }, 0.46, act.send(tram, [1.4, street(1.4), 0.165], 5), act.burst(sparks, 0.1), act.burst(sparks, 1.2));
  scene.spot("Switch the lamps in the street", [-0.38, 0.7, 0.62], 0.24, act.lamps(0));
  return scene;
}

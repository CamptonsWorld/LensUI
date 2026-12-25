import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { comes, leaning, lightning, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, noise, placed, pole, shape, sphere, step, tipped, together, uneven, without, type Shape, type Vec3 } from "../shapes";

export function hauntedHouse(): Scene {
  const scene = new Scene("haunted-house", "Haunted house", { rock: "#5A5C74", grass: "#4F6B52", wall: "#7E7594", roof: "#3E3A5C", wood: "#4C3A48", water: "#58A89C", light: "#D6F06A", pine: "#2D4A4A", cloth: "#F07A2B", bloom: "#B08AE0", metal: "#5C6480", snow: "#E4F0E8" });
  scene.about = "A crooked house lit in green, with graves, a vampire and a witch who flies to your pointer.";
  scene.words = "halloween spooky ghost vampire october horror moon owl";
  scene.view = { yaw: 0.4, pitch: 0.28, distance: 17, target: [0, 1.0, 0] };
  scene.lampColour = "#C8F25A";
  scene.sky = skyLike("light-corona", { stops: ["#0A0A1E", "#1C1840", "#3C3070", "#7C6CB4", "#D8F2C0"], brightness: 0.8 });
  scene.air.fall[0] = 0.4;
  const kit = new Kit(scene, 313);
  const [planks, slate, wood, stone, iron, lit] = [kit.mat("old planks", { surface: "wall", gain: 1.05, grain: 0.14 }), kit.mat("roof", { gain: 1.3 }), kit.mat("wood"), kit.mat("stone"), kit.mat("iron"), kit.mat("lit")];
  const pumpkinSkin = kit.mat("cloth");

  // ── the hill ──
  const top = 0.72;
  const { ground } = kit.island({
    r: 2.6,
    seed: 17,
    deep: 1.2,
    hill: (x, z) => top * step(2.1, 0.55, flat(x * 0.9 + 0.1, z + 0.45)) + 0.05 * noise(x * 2.2, 1, z * 2.2),
    paint: (x, z) => {
      const path = Math.abs(x - 0.18 - 0.3 * Math.sin(z * 1.6)) - 0.17;
      return path < 0.03 * noise(x * 9, 1, z * 9) && z > 0.35 ? { mat: stone, tone: 0.86 + 0.24 * shadeOf(Math.floor(x / 0.12 + Math.floor(z / 0.13) * 0.5), Math.floor(z / 0.13)) } : { mat: kit.mat("grass"), tone: 0.72 + 0.28 * noise(x * 2.4, 0, z * 2.4) };
    },
  });
  const here = (x: number, z: number): Vec3 => [x, ground(x, z), z];

  // ── the house: everything leans a little ──
  const lean = (s: Shape, by: number): Shape => shape((x, y, z) => s.dist(x - by * y * y * 0.28, y, z) * 0.9, [s.centre[0] + by * s.centre[1] ** 2 * 0.28, s.centre[1], s.centre[2]], s.reach * 1.1);
  const board = (x: number, y: number, z: number, nx: number) => ({ mat: planks, tone: fract(y / 0.105) < 0.16 ? 0.62 : 0.88 + 0.22 * shadeOf(Math.floor(y / 0.105), Math.floor((Math.abs(nx) > 0.6 ? z : x) / 0.6)) });
  const pane = (x: number, y: number, z: number, w: number, h: number): [Shape, Shape, Shape] => [box(x, y, z, w, h, 0.09), box(x, y, z - 0.05, w, h, 0.012), together(box(x, y, z - 0.012, 0.012, h, 0.012), box(x, y + h * 0.1, z - 0.012, w, 0.012, 0.012), box(x, y - h - 0.03, z + 0.03, w + 0.05, 0.022, 0.05))];
  const house = new Thing();
  const main = [pane(-0.42, 0.5, 0.5, 0.1, 0.17), pane(0.42, 0.5, 0.5, 0.1, 0.17), pane(-0.42, 1.16, 0.5, 0.09, 0.15), pane(0.42, 1.16, 0.5, 0.09, 0.15)];
  const side = [pane(0, 0.55, 0.74, 0.1, 0.16), pane(-0.1, 1.18, 0.74, 0.09, 0.14)].map((p) => p.map((s) => placed(s, [0, 0, 0], Math.PI / 2)) as [Shape, Shape, Shape]);
  house.add(lean(without(box(0, 0.78, 0, 0.74, 0.86, 0.5, 0.01), ...main.map((p) => p[0]), ...side.map((p) => p[0]), box(0, 0.32, 0.5, 0.15, 0.32, 0.09)), 0.09), (x, y, z, nx) => board(x, y, z, nx));
  for (const p of [...main, ...side]) house.add(lean(p[1], 0.09), lit, { shadow: false }).add(lean(p[2], 0.09), wood);
  // A steep roof with a broken edge.
  const slope = shape((x, y, z) => Math.max(Math.abs(z) * 0.87 + (y - 2.42) * 0.5, Math.abs(x) - 0.86, 1.55 - y - 0.03 * noise(x * 12, 1, z * 3)) * 0.8, [0, 1.95, 0], 1.25);
  house.add(lean(slope, 0.09), (x, y, _z, nx) => {
    if (Math.abs(nx) > 0.6) return { mat: planks, tone: 0.78 };
    const row = Math.floor(y / 0.1);
    const u = x / 0.13 + (row & 1) * 0.5;
    const gone = shadeOf(Math.floor(u), row) > 0.93;
    return { mat: slate, tone: gone ? 0.42 : fract(y / 0.1) < 0.18 || fract(u) < 0.1 ? 0.62 : 0.95 + 0.25 * shadeOf(Math.floor(u), row) };
  });
  // The attic's round eye.
  house.add(lean(together(box(0, 1.92, 0.4, 0.21, 0.2, 0.22), shape((x, y, z) => Math.max(Math.abs(x) * 0.7 + (y - 2.34) * 0.71, 2.08 - y, Math.abs(z - 0.42) - 0.27), [0, 2.2, 0.42], 0.4)), 0.09), (x, y, z, nx) => (y > 2.09 ? slate : board(x, y, z, nx)));
  const round = shape((x, y, z) => Math.max(flat(x, y - 1.93) - 0.11, Math.abs(z - 0.63) - 0.014), [0, 1.93, 0.63], 0.13);
  house.add(lean(round, 0.09), lit, { shadow: false }).add(lean(together(box(0, 1.93, 0.645, 0.012, 0.11, 0.012), box(0, 1.93, 0.645, 0.11, 0.012, 0.012)), 0.09), wood);
  // The tower on the left.
  const T: [number, number] = [-0.92, 0.16];
  const eye = pane(T[0], 2.2, T[1] + 0.27, 0.08, 0.15);
  const low = pane(T[0], 1.25, T[1] + 0.27, 0.07, 0.13);
  house.add(lean(without(box(T[0], 1.3, T[1], 0.27, 1.42, 0.27, 0.01), eye[0], low[0]), -0.045), (x, y, z, nx) => board(x, y, z, nx));
  for (const p of [eye, low]) house.add(lean(p[1], -0.045), lit, { shadow: false }).add(lean(p[2], -0.045), wood);
  house.add(lean(shape((x, y, z) => (Math.max(Math.abs(x - T[0]), Math.abs(z - T[1])) - 0.4 * clamp((3.75 - y) / 1.1, 0, 1) ** 1.25 + (y < 2.66 || y > 3.75 ? 0.6 : 0)) * 0.55, [T[0], 3.2, T[1]], 0.8), -0.045), (x, y, z) => ({ mat: slate, tone: fract(y / 0.1) < 0.2 ? 0.62 : 0.95 + 0.2 * shadeOf(Math.floor((x + z) / 0.12), Math.floor(y / 0.1)) }));
  house.add(pole([T[0] - 0.17, 3.6, T[1]], [T[0] - 0.2, 4.0, T[1]], 0.014, 0.004), iron);
  // The porch, its steps and the door.
  house.add(together(box(0, 0.05, 0.72, 0.42, 0.05, 0.24, 0.01), box(0, 0.02, 1.0, 0.26, 0.03, 0.08, 0.01)), { mat: wood, tone: 1.15 });
  house.add(together(pole([-0.36, 0.08, 0.9], [-0.33, 0.74, 0.9], 0.026), pole([0.36, 0.08, 0.9], [0.39, 0.7, 0.9], 0.026)), wood);
  house.add(tipped(box(0.02, 0.8, 0.74, 0.5, 0.025, 0.28, 0.01), [0, 0.8, 0.74], [1, 0, 0.35], 0.18), (x) => ({ mat: slate, tone: fract(x / 0.12) < 0.14 ? 0.62 : 1 }));
  house.add(box(0, 0.32, 0.4, 0.15, 0.32, 0.012), kit.mat("lit"), { shadow: false });
  house.lamp([0, 0.35, 0.95], { reach: 0.9, power: 1.1, halo: 0.35 }).lamp([-0.42, 0.55, 0.85], { reach: 0.6, power: 0.7 }).lamp([0.42, 0.55, 0.85], { reach: 0.6, power: 0.7 }).lamp([T[0], 2.2, T[1] + 0.6], { reach: 0.7, power: 0.8, halo: 0.45 }).lamp([1.1, 0.6, 0], { reach: 0.7, power: 0.7 }).lamp([0.05, 1.93, 0.95], { reach: 0.6, power: 0.6, halo: 0.3 });
  const H: Vec3 = [0.05, top + 0.0, -0.55];
  scene.put(house, H, { yaw: 0.04 });
  const door = scene.part({ pivot: [H[0] - 0.14, H[1] + 0.3, H[2] + 0.5], axis: [0, 1, 0], near: { reach: 0.32, turn: -0.4, stays: 0.8 } });
  scene.add(box(H[0], H[1] + 0.32, H[2] + 0.5, 0.145, 0.315, 0.016), (x, y) => ({ mat: wood, tone: fract((x + 1) / 0.072) < 0.14 ? 0.6 : 0.9 + 0.02 * y }), { part: door });
  scene.disc({ at: [H[0] + 0.1, H[1] + 0.31, H[2] + 0.525], faces: [0, 0, 1], r: 0.02, mat: kit.mat("brass"), part: door });

  // ── bare trees with an owl ──
  const bare = (seed: number): Thing => {
    const t = new Thing();
    const bark = kit.mat("dark", { gain: 0.8 });
    const grow = (from: Vec3, way: Vec3, long: number, r: number, left: number) => {
      const to: Vec3 = [from[0] + way[0] * long, from[1] + way[1] * long, from[2] + way[2] * long];
      t.add(capsule(from, to, r), bark);
      if (!left) return;
      for (let i = 0; i < 2 + (left > 1 ? 1 : 0); i++) {
        const a = i * 2.3 + seed + left;
        const next: Vec3 = [way[0] * 0.55 + Math.cos(a) * 0.62, way[1] * 0.6 + 0.24, way[2] * 0.55 + Math.sin(a) * 0.62];
        const l = Math.hypot(...next);
        grow(to, [next[0] / l, next[1] / l, next[2] / l], long * 0.68, Math.max(0.013, r * 0.6), left - 1);
      }
    };
    grow([0, -0.08, 0], [0.12, 0.99, 0.05], 0.55, 0.068, 3);
    return t;
  };
  scene.put(bare(1.2), here(1.75, -0.15), { yaw: 0.6, size: 1.05 });
  scene.put(bare(3.1), here(-2.1, 0.35), { yaw: 2.0, size: 0.85 });
  const owl: Vec3 = [1.95, here(1.75, -0.15)[1] + 0.98, 0.05];
  scene.put(new Thing().add(ellipsoid(0, 0.09, 0, 0.06, 0.09, 0.055), kit.mat("wood", { gain: 1.05 })).add(together(sphere(-0.026, 0.125, 0.045, 0.021), sphere(0.026, 0.125, 0.045, 0.021)), kit.mat("glow"), { shadow: false }), owl, { yaw: 0.35, looks: 1.2 });

  // ── graves, a fence, pumpkins ──
  const slabs: [number, number, number, number][] = [[-0.62, 1.5, 0.2, 0.06], [-1.25, 1.62, 0.3, -0.09], [-1.75, 0.95, 0.5, 0.1]];
  for (const [x, z, yaw, tilt] of slabs) {
    const s = shape((X, y, Z) => Math.max(Math.abs(X) - 0.13, Math.abs(Z) - 0.035, -y - 0.08, y > 0.2 ? flat(X, y - 0.2) - 0.13 : -1), [0, 0.12, 0], 0.32);
    scene.put(new Thing().add(tipped(uneven(s, 0.012, 14, x), [0, 0, 0], [0, 0, 1], tilt), (X, y, Z) => ({ mat: stone, tone: Z > 0.02 && y > 0.1 && y < 0.25 && Math.abs(X) < 0.08 && fract(y / 0.05) > 0.55 ? 0.6 : 1.05 })).add(ellipsoid(0, 0, 0.24, 0.15, 0.045, 0.2), kit.mat("soil")), here(x, z), { yaw });
  }
  const pumpkin = (r: number, face: boolean): Thing => {
    const t = new Thing();
    const body = shape((x, y, z) => (ellipsoid(0, r * 0.75, 0, r, r * 0.78, r).dist(x, y, z) + 0.05 * r * Math.abs(Math.cos(Math.atan2(z, x) * 4.5))) * 0.85, [0, r * 0.75, 0], r * 1.1);
    const inside = kit.mat("pumpkin light", { surface: "light", gain: 1, glow: 0.95, group: 1 });
    t.add(body, (x, y, z) => {
      const [u, v] = [x / r, y / r - 0.75];
      const eyes = Math.abs(Math.abs(u) - 0.36) < 0.17 - Math.max(0, v - 0.08) * 0.75 && v > 0.08 && v < 0.34;
      const mouth = Math.abs(u) < 0.56 && Math.abs(v + 0.2 - u * u * 0.6) < 0.1 + 0.04 * Math.sign(Math.sin(u * 17));
      if (face && z > 0 && (eyes || mouth)) return inside;
      return { mat: pumpkinSkin, tone: 0.78 + 0.32 * Math.abs(Math.sin(Math.atan2(z, x) * 4.5)) };
    });
    t.add(pole([0, r * 1.42, 0], [r * 0.12, r * 1.85, 0], r * 0.13, r * 0.09), kit.mat("leaf"));
    if (face) t.lamp([0, r * 0.7, r * 1.9], { reach: r * 4.2, power: 1.1, group: 1, halo: 0.2 });
    return t;
  };
  const jack = scene.part({ pivot: here(0.85, 1.5), axis: [0, 0, 1], near: { reach: 0.3, turn: 0.15 } });
  scene.put(pumpkin(0.25, true), here(0.85, 1.5), { yaw: 0.42, part: jack });
  scene.put(pumpkin(0.17, true), here(1.25, 1.32), { yaw: 0.55 });
  scene.put(pumpkin(0.13, false), here(0.62, 1.82), { yaw: 0.2 });
  scene.put(pumpkin(0.15, true), here(-0.42, 0.62), { yaw: 0.3 });
  const posts = (list: [number, number][]) => {
    const t = new Thing();
    for (let i = 0; i < list.length - 1; i++) {
      const [a, b] = [here(...list[i]), here(...list[i + 1])];
      t.add(together(pole([a[0], a[1] + 0.12, a[2]], [b[0], b[1] + 0.12, b[2]], 0.012), pole([a[0], a[1] + 0.3, a[2]], [b[0], b[1] + 0.3, b[2]], 0.012)), iron);
      const n = Math.round(Math.hypot(a[0] - b[0], a[2] - b[2]) / 0.115);
      for (let k = 0; k <= n; k++) {
        const p: Vec3 = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, a[2] + ((b[2] - a[2]) * k) / n];
        t.add(pole([p[0], p[1] - 0.05, p[2]], [p[0], p[1] + 0.42, p[2]], 0.012, 0.004), iron);
      }
    }
    return t;
  };
  scene.put(posts([[-2.35, 0.85], [-1.95, 1.55], [-1.2, 2.1]]));
  scene.put(posts([[0.85, 2.25], [1.6, 1.85], [2.15, 1.15], [2.4, 0.4]]));
  kit.tufts(420, [2.4, 2.3], ground, (x, z) => flat(x, z) < 2.45 && !(Math.abs(x - 0.18 - 0.3 * Math.sin(z * 1.6)) < 0.25 && z > 0.3) && !(Math.abs(x + 0.2) < 1.15 && z > -1.2 && z < 0.1), { tall: 1.5, often: 0 });
  // Mist low over the ground.
  for (let i = 0; i < 90; i++) {
    const [x, z] = [kit.between(-2.4, 2.4), kit.between(0.4, 2.3)];
    if (flat(x, z) > 2.5) continue;
    scene.disc({ at: [x, ground(x, z) + kit.between(0.03, 0.12), z], faces: [0, 1, 0], r: kit.between(0.05, 0.1), mat: kit.mat("low mist", { surface: "water", gain: 0.85, soft: true }), moves: DISC.firefly, start: kit.rnd(), light: [0.55, 0.35, 0.3, 0] });
  }

  // ── bats around the tower, and those who live here ──
  const bats = [1, -2].map((turns, i) => scene.part({ pivot: [H[0] + T[0], 0, H[2] + T[1]], turns, move: [0, 0.12, 0], beats: 5, start: i * 0.4 }));
  bats.forEach((part, i) => {
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + i;
      const [r, y] = [0.75 + 0.2 * k, top + 2.75 + 0.3 * k - i * 0.4];
      const at: Vec3 = [H[0] + T[0] + Math.sin(a) * r, y, H[2] + T[1] + Math.cos(a) * r];
      const flap = together(ellipsoid(0, 0, 0, 0.022, 0.024, 0.04), tipped(ellipsoid(-0.075, 0.012, 0, 0.075, 0.009, 0.04), [0, 0, 0], [0, 0, 1], -0.4), tipped(ellipsoid(0.075, 0.012, 0, 0.075, 0.009, 0.04), [0, 0, 0], [0, 0, 1], 0.4));
      scene.put(new Thing().add(flap, kit.mat("black", { gain: 0.35 })), at, { yaw: a + (i ? -1 : 1) * Math.PI * 0.5, part });
    }
  });
  const sheet = kit.mat("ghost", { surface: "snow", gain: 1.05, glow: 0.34, grain: 0.04 });
  const ghost = (): Thing =>
    new Thing()
      .add(shape((x, y, z) => { const r = y > 0.3 ? Math.sqrt(Math.max(0, 0.0225 - (y - 0.3) ** 2)) : 0.15 + 0.055 * (0.3 - y); return Math.max(flat(x, z) - r - 0.018 * Math.sin(Math.atan2(z, x) * 6) * clamp((0.3 - y) * 4, 0, 1), y - 0.45, 0.02 + 0.03 * Math.sin(Math.atan2(z, x) * 6) - y) * 0.6; }, [0, 0.24, 0], 0.32), sheet)
      .add(together(capsule([0.13, 0.24, 0.04], [0.21, 0.3, 0.09], 0.028), capsule([-0.13, 0.24, 0.04], [-0.21, 0.3, 0.09], 0.028)), sheet)
      .add(together(ellipsoid(-0.05, 0.34, 0.135, 0.02, 0.03, 0.02), ellipsoid(0.05, 0.34, 0.135, 0.02, 0.03, 0.02), ellipsoid(0, 0.26, 0.15, 0.024, 0.032, 0.02)), kit.mat("black"), { shadow: false });
  const wanders = scene.part({ pivot: [-1.3, 0, 1.05], axis: [0, 1, 0], swing: 0.25, move: [0.12, 0.09, 0], beats: 3 });
  scene.put(ghost(), [-1.3, ground(-1.3, 1.05) + 0.22, 1.05], { yaw: 0.45, part: wanders, size: 1.05, looks: 1.0 });
  const inside = scene.part({ pivot: [H[0], H[1], H[2] + 0.1], axis: [0, 1, 0], shown: [0, 0.2, 1.1] });
  scene.put(ghost(), [H[0], H[1] + 0.12, H[2] + 0.1], { yaw: 0.35, part: inside, size: 0.88 });
  const upstairs = scene.part({ pivot: [H[0] + T[0], 3.3, H[2] + T[1]], axis: [0, 1, 0], shown: [0, 1.2, 0.5] });
  scene.put(ghost(), [H[0] + T[0] - 0.02, H[1] + 2.0, H[2] + T[1] - 0.02], { yaw: 0.35, part: upstairs, size: 0.62 });

  const boo = scene.burst({ at: [H[0], H[1] + 0.35, H[2] + 0.75], count: 70, mat: [sheet, kit.mat("glow")], r: 0.035, speed: 0.9, gravity: -0.15, seconds: 1.5, spread: 0.9, way: [0, 0.3, 1], wide: 0.1, light: [1, 1, 0.5, 0] });
  const dirt = scene.burst({ at: [slabs[0][0], ground(slabs[0][0], slabs[0][1]) + 0.05, slabs[0][1] + 0.22], count: 70, mat: kit.mat("soil"), r: 0.036, speed: 1.7, gravity: 3.6, seconds: 1, spread: 0.7, wide: 0.08 });
  const grave = here(slabs[0][0] + 0.06, slabs[0][1] + 0.26);
  const hand = scene.part({ pivot: [grave[0], grave[1] - 0.5, grave[2]], axis: [0, 0, 1], shown: [0, 0.56, 0], near: { reach: 0.34, move: [0, 0.24, 0], at: [grave[0], grave[1] + 0.1, grave[2]], stays: 1 } });
  scene.put(new Thing().add(together(capsule([0, 0, 0], [0, 0.16, 0], 0.03), sphere(0, 0.2, 0, 0.042), ...[-0.038, -0.013, 0.013, 0.038].map((x) => capsule([x, 0.22, 0], [x * 1.5, 0.29, 0.015], 0.011)), capsule([0.035, 0.19, 0], [0.075, 0.23, 0.01], 0.011)), kit.mat("bony", { surface: "snow", gain: 1, glow: 0.2 })), [grave[0], grave[1] - 0.66, grave[2]], { part: hand, size: 2.1 });

  // ── a witch who flies to the pointer, a coffin on the lawn, a spider under the roof, and a storm that waits ──
  const [night, violet] = [kit.mat("witch", { surface: "bloom", gain: 0.62, grain: 0.06 }), kit.mat("witch's hat", { surface: "bloom", gain: 0.95, grain: 0.06 })];
  const witch = new Thing()
    .add(pole([0, 0, -0.32], [0, 0.03, 0.42], 0.02), { mat: wood, tone: 1.7 })
    .add(shape((x, y, z) => { const u = clamp((-0.28 - z) / 0.26, 0, 1); return Math.max(flat(x, y) - 0.03 - 0.075 * u, -0.54 - z, z + 0.28); }, [0, 0, -0.41], 0.18), (x, y) => ({ mat: kit.mat("brass"), tone: 0.8 + 0.3 * Math.abs(Math.sin(Math.atan2(y, x) * 7)) }))
    .add(together(cone(0, 0.13, -0.03, 0.11, 0.05, 0.13), capsule([0, 0.02, 0.02], [0, -0.13, 0.1], 0.035), capsule([0, 0.2, 0.02], [0, 0.06, 0.2], 0.026), ellipsoid(0, 0.12, -0.17, 0.09, 0.1, 0.12)), night)
    .add(together(sphere(0, 0.31, 0.02, 0.062), cone(0, 0.3, 0.1, 0.014, 0.004, 0.03)), { mat: kit.mat("glow"), tone: 0.7 })
    .add(together(cylinder(0, 0.35, 0.01, 0.13, 0.012, 0.008), cone(0, 0.46, -0.01, 0.07, 0.006, 0.12)), (_x, y) => (Math.abs(y - 0.38) < 0.016 ? kit.mat("cloth") : violet));
  const W: Vec3 = [H[0] - 1.85, H[1] + 1.8, H[2] + 0.75];
  const { who: flight } = comes(scene, witch, W, { yaw: 1.2, size: 1.3, rocks: 0.07, bobs: 0.06, beats: 5, from: [-2.1, 0.6, 1.9], to: [2.2, 3.7, 1.95], speed: 2.4, strolls: 17 });
  const stars = scene.burst({ who: flight, at: W, count: 44, mat: [kit.mat("glow"), violet], r: 0.03, speed: 0.6, gravity: 0.6, seconds: 1.6, spread: 1.5, wide: 0.08, light: [1, 1, 0, 0] });

  const C = here(1.5, 0.62);
  const turn = 0.32;
  const coffin = (y: number, half: number, less: number) => shape((x, Y, z) => Math.max(Math.abs(x) + less - (z < -0.13 ? 0.2 - 0.28 * (-0.13 - z) : 0.2 - 0.17 * (z + 0.13)), Math.abs(z) + less - 0.38, Math.abs(Y - y) - half), [0, y, 0], 0.46);
  const within = coffin(0.2, 0.4, 0.035);
  scene.put(new Thing().add(coffin(0.1, 0.11, 0), (x, y, z, _nx, ny) => (ny > 0.6 && within.dist(x, 0.2, z) < 0 ? { mat: pumpkinSkin, tone: 0.42 } : { mat: wood, tone: fract(y / 0.07) < 0.2 ? 0.9 : 1.5 })), C, { yaw: turn });
  const cover = scene.part({ pivot: C, axis: [Math.sin(turn), 0, Math.cos(turn)], near: { reach: 0.38, turn: -0.18, move: [0.08, 0, -0.02], stays: 1 } });
  scene.put(new Thing().add(coffin(0.235, 0.025, -0.015), (x, _y, z) => (Math.abs(x) < 0.02 || Math.abs(z + 0.1) < 0.02 ? kit.mat("brass") : { mat: wood, tone: 1.8 })), C, { yaw: turn, part: cover });
  const foot: Vec3 = [C[0] + Math.sin(turn) * 0.27, C[1] + 0.12, C[2] + Math.cos(turn) * 0.27];
  const count = scene.part({ pivot: foot, axis: [Math.cos(turn), 0, -Math.sin(turn)], shown: [0, 0.6, 0.1] });
  const [cape, pale] = [kit.mat("cape", { surface: "metal", gain: 0.42, glow: 0.12 }), kit.mat("pale", { surface: "snow", gain: 0.95, glow: 0.3 })];
  const vampire = person(kit, { coat: cape, legs: cape, skin: pale, hat: "none" })
    .add(shape((x, y, z) => Math.max(ellipsoid(0, 0.18, -0.03, 0.15, 0.2, 0.06).dist(x, y, z), z), [0, 0.18, -0.03], 0.22), (_x, _y, _z, _nx, _ny, nz) => (nz > 0.2 ? { mat: kit.mat("cloth"), tone: 0.75 } : cape))
    .add(ellipsoid(0, 0.41, -0.028, 0.06, 0.036, 0.052), cape)
    .add(together(sphere(-0.024, 0.38, 0.058, 0.012), sphere(0.024, 0.38, 0.058, 0.012)), kit.mat("cloth"), { shadow: false });
  scene.put(leaning(vampire, [1, 0, 0], -Math.PI / 2), foot, { yaw: turn, size: 1.18, part: count });
  const chill = scene.burst({ at: [C[0], C[1] + 0.25, C[2]], count: 60, mat: [sheet, violet], r: 0.05, speed: 0.65, gravity: -0.12, seconds: 2.4, spread: 1.1, wide: 0.22, light: [0.9, 0.6, 0.3, 0] });

  const S: Vec3 = [H[0] + 0.98, H[1] + 1.28, H[2] + 0.66];
  scene.add(pole([S[0], S[1] - 1.05, S[2]], [S[0], S[1] + 0.32, S[2]], 0.008), { mat: sheet, tone: 0.7 }, { shadow: false });
  const spider = scene.part({ pivot: S, move: [0, 0.03, 0], beats: 2, near: { reach: 0.32, move: [0, -0.2, 0], stays: 0.5 } });
  scene.put(
    new Thing()
      .add(together(ellipsoid(0, 0.02, 0, 0.1, 0.11, 0.09), sphere(0, -0.09, 0.05, 0.06)), (x, y) => (Math.abs(x) < 0.03 && y > 0 && fract(y / 0.05) < 0.5 ? pumpkinSkin : { mat: violet, tone: 0.9 }))
      .add(together(...[-1, 1].flatMap((s) => [0, 1, 2, 3].flatMap((i) => { const [y, z] = [-0.06 + 0.035 * i, 0.06 - 0.03 * i]; const knee: Vec3 = [s * 0.17, y + 0.09 - 0.02 * i, z + 0.05]; return [capsule([s * 0.05, y, z], knee, 0.014), capsule(knee, [s * 0.25, y - 0.09 + 0.05 * i, z + 0.07], 0.011)]; }))), { mat: violet, tone: 0.75 })
      .add(together(sphere(-0.024, -0.085, 0.105, 0.015), sphere(0.024, -0.085, 0.105, 0.015)), kit.mat("glow"), { shadow: false }),
    S,
    { yaw: 0.4, size: 1.05, part: spider }
  );

  const struck: Vec3 = [1.82, here(1.75, -0.15)[1] + 1.3, -0.1];
  const bolt = lightning(kit, [2.5, 4.4, -0.5], struck, { seed: 3 });
  const glare = scene.burst({ at: struck, count: 90, mat: [kit.mat("glow"), pumpkinSkin], r: 0.03, speed: 1.5, gravity: 2, seconds: 1.5, spread: 1.2, wide: 0.1, light: [1, 1, 0, 0] });

  scene.spot("Open the coffin", [C[0], C[1] + 0.18, C[2]], 0.36, act.go(cover, 7, { turn: -0.5, move: [0.36 * Math.cos(turn), -0.05, -0.36 * Math.sin(turn)] }), act.go(count, 6, { turn: 1.52, after: 0.6 }), act.burst(chill, 0.4));
  scene.spot("Lower the giant spider", [S[0], S[1], S[2]], 0.28, act.go(spider, 5, { move: [0, -0.98, 0] }), act.swing(spider, 1.6, { turn: 0.5, after: 1.9 }));
  scene.spot("Make the witch loop the loop", { who: flight, at: [W[0], W[1] + 0.12, W[2]] }, 0.36, act.spin({ who: flight, through: [W[0], W[1] + 0.45, W[2]], along: [Math.cos(1.2), 0, -Math.sin(1.2)] }, 1.5, -1), ...[0.2, 0.6, 1].map((t) => act.burst(stars, t)));
  scene.spot("Strike the tree with lightning", [1.78, here(1.75, -0.15)[1] + 0.85, -0.12], 0.42, act.burst(bolt), act.burst(glare, 0.14), act.lamps(0, 0.16), act.lamps(0, 0.4), act.lamps(0, 0.62), act.lamps(0, 0.8));
  scene.spot("Ring the doorbell", [H[0], H[1] + 0.35, H[2] + 0.55], 0.36, act.go(door, 5, { turn: -1.5 }), act.lamps(0, 0.25), act.lamps(0, 0.7), act.go(inside, 5, { move: [0.1, 0.18, 1.05], after: 0.5 }), act.burst(boo, 0.8));
  scene.spot("Knock on the tower", [H[0] + T[0], H[1] + 2.25, H[2] + T[1] + 0.2], 0.45, act.go(upstairs, 5, { move: [0, 1.75, 0.3] }), ...bats.map((part) => act.spin(part, 4, 2, { move: [0, 0.5, 0] })));
  scene.spot("Switch the pumpkin lights", [0.95, ground(0.9, 1.5) + 0.2, 1.45], 0.42, act.lamps(1), act.hop(jack, 0.7, 0.22, { turn: 0.25 }));
  scene.spot("Disturb the grave", [slabs[0][0], ground(slabs[0][0], slabs[0][1]) + 0.12, slabs[0][1] + 0.1], 0.36, act.go(hand, 5, { move: [0, 0.62, 0] }), act.burst(dirt, 0.15), act.swing(hand, 2.4, { turn: 0.5, after: 1.6 }));
  return scene;
}

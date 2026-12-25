import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { person, route, streak } from "../extras";
import { Kit } from "../kit";
import { act, type Paint, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { above, box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, gable, hollow, melted, noise, pole, random, ring, rough3, shape, sphere, step, together, turned, uneven, without, type Shape, type Vec3 } from "../shapes";
import { flies } from "../wings";

export function observatory(): Scene {
  const scene = new Scene("observatory", "Observatory", {
    rock: "#5C6484",
    grass: "#5B8A72",
    wall: "#C9C2DE",
    roof: "#7C6BD6",
    wood: "#8A5E4E",
    water: "#4FA9D8",
    light: "#FFD27A",
    pine: "#2E6663",
  });
  scene.about = "A stargazer's tower on a floating island. Its dome turns to your pointer, and an owl flies there with a letter.";
  scene.words = "stars astronomy sky waterfall cottage milky way forest";
  scene.view = { yaw: 0.42, pitch: 0.33, distance: 17, target: [0, -0.15, 0] };
  scene.sky = skyLike("lens-nebula");
  const rnd = random(5);

  const rock = scene.material("rock", { surface: "rock", gain: 1, grain: 0.2 });
  const soil = scene.material("soil", { surface: "wood", gain: 0.72, grain: 0.2 });
  const grass = scene.material("grass", { surface: "grass", gain: 0.8, grain: 0.34 });
  const wall = scene.material("wall", { surface: "wall", gain: 1.05, grain: 0.06 });
  const copper = scene.material("dome", { surface: "roof", gain: 1.15, grain: 0.05 });
  const trim = scene.material("trim", { surface: "wall", gain: 1.1, grain: 0.04 });
  const wood = scene.material("wood", { surface: "wood", gain: 1, grain: 0.16 });
  const tiles = scene.material("tiles", { surface: "roof", gain: 0.92, grain: 0.1 });
  const water = scene.material("water", { surface: "water", gain: 1.1, grain: 0.05 });
  const lit = scene.material("window", { surface: "light", gain: 1, glow: 0.92, group: 0, grain: 0.02 });
  const pine = scene.material("pine", { surface: "pine", gain: 0.98, grain: 0.24 });
  const brass = scene.material("brass", { surface: "light", gain: 0.62, grain: 0.05 });
  const lens = scene.material("lens", { surface: "water", gain: 1.5, glow: 0.55, grain: 0 });
  const smoke = scene.material("smoke", { surface: "wall", gain: 0.62, soft: true, grain: 0.1 });
  const spark = scene.material("firefly", { surface: "light", gain: 1, glow: 1, group: 0, grain: 0 });
  const fur = scene.material("cat", { surface: "light", gain: 0.5, grain: 0.06 });
  const petal = scene.material("flower", { surface: "light", gain: 0.95, grain: 0.1 });
  const foam = scene.material("foam", { surface: "water", gain: 1.6, soft: true, grain: 0.1 });
  const inside = scene.material("dome inside", { surface: "roof", gain: 0.5, grain: 0.05 });

  // ── the island ──
  const pond = { x: 1.95, z: 1.35, r: 0.62 };
  const outlet = { x: 0.55, z: 0.83 };
  const edge = (x: number, z: number) => {
    const l = flat(x, z) || 1;
    return 3.15 + 0.42 * noise((x / l) * 1.4 + 3, (z / l) * 1.4, 1.5) + 0.16 * noise((x / l) * 4 + 7, (z / l) * 4, 9.5);
  };
  const ground = (x: number, z: number) => {
    const hill = 0.05 * rough3(x * 0.9, 2.2, z * 0.9) + 0.22 * Math.exp(-((x + 1.9) ** 2 + (z + 1.5) ** 2) * 0.55);
    const dx = x - pond.x;
    const dz = z - pond.z;
    const downstream = dx * outlet.x + dz * outlet.z;
    const across = Math.abs(dx * outlet.z - dz * outlet.x);
    const bed = 0.16 * step(pond.r + 0.1, pond.r - 0.12, flat(dx, dz));
    const stream = downstream > 0 ? 0.13 * step(0.2, 0.13, across) : 0;
    return hill - bed - stream;
  };
  const underside = (x: number, z: number) => {
    const u = Math.min(1, flat(x, z) / edge(x, z));
    return -0.42 - 2.35 * Math.pow(1 - Math.pow(u, 1.7), 0.8) * (0.72 + 0.38 * noise(x * 0.9 + 5, 3.3, z * 0.9)) - 0.35 * Math.abs(noise(x * 2.4, 1.7, z * 2.4));
  };
  scene.add(
    shape(
      (x, y, z) => {
        const ledges = 0.12 * noise(x * 1.7, y * 3.1, z * 1.7) + 0.06 * noise(x * 4.1, y * 6, z * 4.1);
        return Math.max(y - ground(x, z), underside(x, z) - y, flat(x, z) - edge(x, z) + ledges * step(-0.1, -0.4, y)) * 0.55;
      },
      [0, -1.3, 0],
      4.2
    ),
    (x, y, z, _nx, ny) => {
      if (ny > 0.35 && y > ground(x, z) - 0.09) {
        const d = flat(x - pond.x, z - pond.z);
        if (d < pond.r + 0.07 && d > pond.r - 0.2) return { mat: rock, tone: 0.9 };
        return { mat: grass, tone: 0.88 + 0.3 * noise(x * 1.7, 0, z * 1.7) + 0.14 * noise(x * 7, 3, z * 7) };
      }
      if (y > -0.3 - 0.08 * noise(x * 3, 0, z * 3)) return { mat: soil, tone: 0.95 + 0.2 * noise(x * 6, y * 6, z * 6) };
      const layers = Math.sin(y * 11 + 2.2 * noise(x * 1.1, y, z * 1.1));
      return { mat: rock, tone: 0.86 + 0.16 * layers + 0.14 * noise(x * 3, y * 3, z * 3) };
    }
  );

  // Grass hanging over the edge.
  for (let i = 0; i < 900; i++) {
    const a = rnd() * Math.PI * 2;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    const r = edge(cx, cz) - 0.03;
    const top = ground(cx * r * 0.97, cz * r * 0.97);
    const long = 1 + Math.floor(rnd() * 4);
    for (let k = 0; k < long; k++) scene.disc({ at: [cx * (r + 0.03), top - 0.03 - k * 0.055, cz * (r + 0.03)], faces: [cx * 0.9, 0.42, cz * 0.9], r: 0.04, mat: grass, tone: 0.95 - k * 0.12 });
  }

  // Tufts and flowers, wherever nothing stands.
  const FIRE: [number, number] = [-1.12, 1.76];
  const GAZER: [number, number] = [0.86, 1.72];
  const bare = (x: number, z: number) =>
    flat(x - FIRE[0], z - FIRE[1]) > 0.46 && flat(x - GAZER[0], z - GAZER[1]) > 0.3 && flat(x, z) < edge(x, z) - 0.15 && flat(x - 0.35, z + 0.55) > 1.25 && flat(x - pond.x, z - pond.z) > pond.r + 0.1 && !(x > -2.2 && x < -0.6 && z > -1 && z < 0.5);
  for (let i = 0; i < 520; i++) {
    const x = (rnd() - 0.5) * 6.4;
    const z = (rnd() - 0.5) * 6.4;
    if (!bare(x, z)) continue;
    const tall = 2 + Math.floor(rnd() * 3);
    const lean = (rnd() - 0.5) * 0.03;
    for (let k = 0; k < tall; k++) scene.disc({ at: [x + lean * k, ground(x, z) + 0.035 + k * 0.045, z], faces: [0.25, 0.75, 0.6], r: 0.026, mat: grass, moves: DISC.sway, start: (k + 1) / 6, tone: 0.86 + k * 0.16 });
    if (rnd() < 0.1) scene.disc({ at: [x + lean * tall, ground(x, z) + 0.05 + tall * 0.045, z], faces: [0.2, 0.8, 0.55], r: 0.036, mat: petal, moves: DISC.sway, start: tall / 6 });
  }

  // ── the tower ──
  const floor = -0.05;
  const tower = { x: 0.35, z: -0.55, h: 1.32, r: 1.06 };
  const bricks = (x: number, y: number, z: number) => {
    const row = Math.floor(y / 0.115);
    const u = (Math.atan2(z - tower.z, x - tower.x) * tower.r) / 0.24 + (row & 1) * 0.5;
    if (fract(u) < 0.1 || fract(y / 0.115) < 0.16) return 0.74;
    return 0.92 + 0.14 * (Math.abs(Math.sin(Math.floor(u) * 12.98 + row * 78.23) * 43758.5) % 1);
  };
  const aroundTower = (s: Shape, angle: number) => turned(s, tower.x, tower.z, angle);
  const windows = [1.32, -0.35, 0.55];
  const sill = floor + 0.78;
  const holes = windows.map((a) => aroundTower(box(tower.x + 1.06, sill, tower.z, 0.1, 0.17, 0.12, 0.01), a));
  const door = { x: tower.x + 0.28, z: tower.z + 1.05 };
  scene.add(without(cylinder(tower.x, floor + tower.h / 2, tower.z, tower.r, tower.h / 2, 0.02), box(door.x, floor + 0.36, door.z, 0.2, 0.36, 0.14, 0.02), ...holes), (x, y, z) => ({ mat: wall, tone: bricks(x, y, z) }));
  scene.add(cylinder(tower.x, floor + 0.09, tower.z, 1.15, 0.09, 0.02), { mat: rock, tone: 1.1 });
  scene.add(cylinder(tower.x, floor + tower.h + 0.03, tower.z, 1.17, 0.07, 0.02), trim);
  scene.add(ring(tower.x, floor + tower.h - 0.14, tower.z, 1.08, 0.03), trim);

  const planks = (per: number, gap: number, light: number) => (x: number): Paint => ({ mat: wood, tone: Math.abs(fract(x * per) - 0.5) > 0.4 ? gap : light });
  scene.add(box(door.x, floor + 0.36, door.z - 0.08, 0.17, 0.33, 0.03), planks(14, 0.7, 1));
  scene.add(box(door.x, floor + 0.74, door.z, 0.25, 0.035, 0.07, 0.01), trim);
  scene.add(box(door.x - 0.22, floor + 0.37, door.z, 0.03, 0.37, 0.06, 0.01), trim);
  scene.add(box(door.x + 0.22, floor + 0.37, door.z - 0.03, 0.03, 0.37, 0.06, 0.01), trim);
  scene.add(cylinder(door.x + 0.02, floor + 0.05, door.z + 0.17, 0.3, 0.06, 0.02), rock);
  for (const a of windows) {
    scene.add(aroundTower(box(tower.x + 0.99, sill, tower.z, 0.02, 0.16, 0.12), a), lit, { shadow: false });
    scene.add(aroundTower(box(tower.x + 1.035, sill, tower.z, 0.012, 0.17, 0.014), a), wood);
    scene.add(aroundTower(box(tower.x + 1.035, sill, tower.z, 0.012, 0.014, 0.13), a), wood);
    scene.add(aroundTower(box(tower.x + 1.1, sill - 0.2, tower.z, 0.06, 0.025, 0.17, 0.01), a), trim);
  }

  // ── the dome, which turns with its telescope ──
  const dome: Vec3 = [tower.x, floor + tower.h + 0.1, tower.z];
  const radius = 1.03;
  const turning = scene.part({ pivot: dome, swing: 0.42 });
  const aim = { yaw: 0.98, up: 0.62 };
  const [ax, az] = [Math.sin(aim.yaw), Math.cos(aim.yaw)];
  const gaze: Vec3 = [ax * Math.cos(aim.up), Math.sin(aim.up), az * Math.cos(aim.up)];
  scene.watches(turning, dome, aim.yaw, 1.3);
  /** A place on the dome, seen along the telescope: ahead, up, to the side. */
  const alongDome = (x: number, y: number, z: number): Vec3 => {
    const [dx, dz] = [x - dome[0], z - dome[2]];
    return [dx * ax + dz * az, y - dome[1], dx * az - dz * ax];
  };
  const opening = shape(
    (x, y, z) => {
      const [ahead, up, side] = alongDome(x, y, z);
      return Math.max(Math.abs(side) - 0.24, -ahead - 0.28, 0.16 - up);
    },
    dome,
    1.3
  );
  scene.add(
    above(without(hollow(sphere(...dome, radius), 0.045), opening), dome[1] - 0.02),
    (x, y, z, nx, ny, nz) => {
      const [dx, dy, dz] = [x - dome[0], y - dome[1], z - dome[2]];
      if (dx * nx + dy * ny + dz * nz < 0) return inside;
      const seam = Math.abs(fract((Math.atan2(dx, dz) / (Math.PI * 2)) * 14) - 0.5) > 0.45 && dy < 0.93;
      const band = Math.abs(fract(dy * 3.2) - 0.5) > 0.46;
      return { mat: copper, tone: seam ? 0.72 : band ? 0.86 : 1 };
    },
    { part: turning }
  );
  for (const side of [-1, 1]) {
    const rail = shape(
      (x, y, z) => {
        const [ahead, up, s] = alongDome(x, y, z);
        return Math.max(flat(flat(ahead, up) - radius * 0.985, s - side * 0.265) - 0.045, -ahead - 0.3, 0.1 - up);
      },
      dome,
      1.2
    );
    scene.add(rail, trim, { part: turning });
  }
  scene.add(ring(dome[0], dome[1] + 0.02, dome[2], radius + 0.03, 0.045), trim, { part: turning });
  const onAxis = (t: number, up = 0): Vec3 => [dome[0] + gaze[0] * t, dome[1] + 0.12 + gaze[1] * t + up, dome[2] + gaze[2] * t];
  scene.add(
    pole(onAxis(-0.35), onAxis(1.2), 0.16),
    (x, y, z) => {
      const t = (x - dome[0]) * gaze[0] + (y - dome[1] - 0.12) * gaze[1] + (z - dome[2]) * gaze[2];
      return { mat: trim, tone: Math.abs(t - 0.72) < 0.035 ? 0.7 : 1 };
    },
    { part: turning }
  );
  scene.add(pole(onAxis(1.14), onAxis(1.52), 0.2, 0.215), brass, { part: turning });
  scene.add(pole(onAxis(1.5), onAxis(1.535), 0.17), lens, { part: turning });
  scene.add(pole(onAxis(0, 0.24), onAxis(0.85, 0.24), 0.045), brass, { part: turning });

  // ── the cottage ──
  const home = { x: -1.38, z: -0.28 };
  const front = { x: home.x + 0.26, y: floor + 0.66 };
  const entry = home.x - 0.28;
  scene.add(
    without(
      box(home.x, floor + 0.42, home.z, 0.68, 0.46, 0.45, 0.015),
      box(front.x, front.y, home.z + 0.47, 0.17, 0.15, 0.1, 0.01),
      box(home.x - 0.7, floor + 0.62, home.z + 0.02, 0.1, 0.14, 0.13, 0.01),
      box(entry, floor + 0.36, home.z + 0.47, 0.14, 0.3, 0.1, 0.01)
    ),
    (x, y, z) => {
      const beam = Math.abs(Math.abs(x - home.x) - 0.64) < 0.045 || Math.abs(y - floor - 0.1) < 0.04 || (Math.abs(z - home.z) > 0.4 && Math.abs(x - home.x) < 0.03);
      return beam ? { mat: wood, tone: 0.9 } : { mat: wall, tone: 0.9 + 0.08 * noise(x * 7, y * 7, z * 7) };
    }
  );
  scene.add(gable(home.x, floor + 0.87, home.z, 0.67, 0.44, 0.42), wall);
  scene.add(without(gable(home.x, floor + 0.83, home.z, 0.8, 0.62, 0.58, 0.02), gable(home.x, floor + 0.74, home.z, 0.9, 0.62, 0.58, 0.2)), (x, y, z, nx) => {
    if (Math.abs(nx) > 0.7) return wood;
    const down = flat(Math.abs(z - home.z), y - (floor + 1.41)) / 0.105;
    const row = Math.floor(down);
    const u = x / 0.13 + (row & 1) * 0.5;
    if (down - row > 0.8) return { mat: tiles, tone: 0.62 };
    if (fract(u) < 0.12) return { mat: tiles, tone: 0.8 };
    return { mat: tiles, tone: 0.95 + 0.14 * (Math.abs(Math.sin(Math.floor(u) * 7.1 + row * 3.3)) % 1) };
  });
  scene.add(box(front.x, front.y, home.z + 0.41, 0.17, 0.15, 0.01), lit, { shadow: false });
  scene.add(box(front.x, front.y, home.z + 0.445, 0.014, 0.15, 0.012), wood);
  scene.add(box(front.x, front.y, home.z + 0.445, 0.17, 0.014, 0.012), wood);
  scene.add(box(front.x, front.y - 0.18, home.z + 0.5, 0.21, 0.03, 0.06, 0.01), wood);
  scene.add(box(home.x - 0.65, floor + 0.62, home.z + 0.02, 0.01, 0.14, 0.13), lit, { shadow: false });
  scene.add(box(entry, floor + 0.36, home.z + 0.42, 0.13, 0.3, 0.02), planks(16, 0.62, 0.85));
  const flue = { x: home.x - 0.42, z: home.z - 0.12 };
  scene.add(box(flue.x, floor + 1.35, flue.z, 0.1, 0.32, 0.1, 0.01), (_x, y) => ({ mat: rock, tone: fract(y * 9) < 0.18 ? 0.7 : 1 }));
  scene.add(box(flue.x, floor + 1.68, flue.z, 0.13, 0.035, 0.13, 0.01), rock);
  for (let i = 0; i < 150; i++) {
    const at: Vec3 = [flue.x + (rnd() - 0.5) * 0.06, floor + 1.74, flue.z + (rnd() - 0.5) * 0.06];
    scene.disc({ at, faces: [0, 1, 0], r: 0.06 + rnd() * 0.035, mat: smoke, moves: DISC.smoke, start: i / 150, tone: 0.8 + rnd() * 0.3, light: [0.95, 0.6, 0, 0] });
  }

  // A cat on the ridge, ginger so it shows against the pines.
  const cat = { x: home.x + 0.42, y: floor + 1.42, z: home.z };
  const pet = scene.part({ pivot: [cat.x, cat.y, cat.z], axis: [0, 0, 1], swing: 0.02, beats: 2 });
  scene.add(ellipsoid(cat.x, cat.y + 0.09, cat.z, 0.075, 0.1, 0.065), fur, { part: pet });
  scene.add(sphere(cat.x + 0.05, cat.y + 0.22, cat.z + 0.01, 0.062), fur, { part: pet });
  for (const ear of [-1, 1]) scene.add(cone(cat.x + 0.05, cat.y + 0.29, cat.z + 0.01 + ear * 0.035, 0.026, 0.002, 0.03), fur, { part: pet });
  scene.watches(pet, [cat.x, 0, cat.z], Math.PI / 2, 0.9);
  scene.add(capsule([cat.x - 0.06, cat.y + 0.04, cat.z + 0.02], [cat.x - 0.2, cat.y, cat.z + 0.16], 0.022), fur, { part: pet });

  // ── lamps ──
  for (const [x, z] of [[1.42, 0.62], [-0.42, 1.72]]) {
    const y = ground(x, z);
    const h = 0.72;
    scene.add(pole([x, y - 0.05, z], [x, y + h, z], 0.032, 0.024), wood);
    scene.add(cylinder(x, y + 0.05, z, 0.07, 0.05, 0.01), wood);
    scene.add(box(x, y + h + 0.1, z, 0.066, 0.085, 0.066, 0.01), lit, { shadow: false });
    scene.add(cone(x, y + h + 0.225, z, 0.115, 0.015, 0.045), wood, { shadow: false });
    scene.lamp([x, y + h + 0.1, z], { reach: 1.25, power: 1.5, halo: 0.55 });
  }
  scene.lamp([tower.x + 0.62, floor + 0.85, tower.z + 1.35], { reach: 0.7, power: 0.5 });
  scene.lamp([front.x, floor + 0.62, home.z + 0.85], { reach: 0.8, power: 0.85 });
  scene.lamp([dome[0] + 0.1, dome[1] + 0.25, dome[2] + 0.1], { reach: 1, power: 1.5 });

  // Stepping stones from both doors to the edge.
  for (const [x, z, r] of [[0.62, 0.95, 0.2], [0.48, 1.32, 0.17], [0.2, 1.62, 0.2], [0.02, 2.02, 0.18], [-0.2, 2.4, 0.2], [-1.62, 0.42, 0.16], [-1.35, 0.8, 0.18], [-0.95, 1.12, 0.17], [-0.6, 1.42, 0.16]]) {
    scene.add(cylinder(x, ground(x, z), z, r, 0.045, 0.025), rock);
  }

  // ── the pond and the water that falls from it ──
  scene.add(cylinder(pond.x, -0.075, pond.z, pond.r - 0.03, 0.02), water, { shadow: false });
  let run = 0.4;
  while (flat(pond.x + outlet.x * run, pond.z + outlet.z * run) < edge(pond.x + outlet.x, pond.z + outlet.z)) run += 0.02;
  const lip = { x: pond.x + outlet.x * run, z: pond.z + outlet.z * run };
  scene.add(
    shape(
      (x, y, z) => {
        const [dx, dz] = [x - pond.x, z - pond.z];
        const along = dx * outlet.x + dz * outlet.z;
        return Math.max(Math.abs(dx * outlet.z - dz * outlet.x) - 0.13, Math.abs(y + 0.085) - 0.02, along - run - 0.02, 0.35 - along);
      },
      [pond.x + outlet.x * (0.2 + run / 2), -0.085, pond.z + outlet.z * (0.2 + run / 2)],
      0.9
    ),
    water,
    { shadow: false }
  );
  for (let i = 0; i < 640; i++) {
    const w = (rnd() - 0.5) * 0.24;
    const r = 0.036 + rnd() * 0.022;
    const mat = rnd() < 0.5 ? water : foam;
    scene.disc({ at: [lip.x + outlet.z * w - outlet.x * 0.02, -0.075, lip.z - outlet.x * w - outlet.z * 0.02], faces: [outlet.x, 0.2, outlet.z], r, mat, moves: DISC.fall, start: i / 640, tone: 0.8 + rnd() * 0.4, light: [1, 0.9, 0.05, 0] });
  }
  scene.air.fall = [0.42, 3.1, 9];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + rnd() * 0.3;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    if (cx * outlet.x + cz * outlet.z > 0.86) continue; // where the water runs out
    scene.add(uneven(ellipsoid(pond.x + cx * (pond.r + 0.02), -0.02, pond.z + cz * (pond.r + 0.02), 0.11 + rnd() * 0.05, 0.07 + rnd() * 0.03, 0.1), 0.02, 9, i), rock);
  }

  // ── pines, bushes, boulders and a fence ──
  const plantPine = (x: number, z: number, h: number, r: number) => {
    const y = ground(x, z) - 0.04;
    const sway = (_x: number, Y: number) => Math.min(1, clamp((Y - y) / h, 0, 1) ** 1.5);
    scene.add(pole([x, y, z], [x, y + h * 0.35, z], 0.055, 0.045), wood);
    for (let i = 0; i < 4; i++) {
      const half = h * 0.144;
      const mid = y + h * (0.32 + (i / 4) * 0.56);
      const wide = r * (1 - (i / 4) * 0.72);
      const plain = cone(x, mid, z, wide, wide * 0.18, half);
      const boughs = shape(
        (X, Y, Z) => (plain.dist(X, Y, Z) + 0.036 * Math.sin(Math.atan2(Z - z, X - x) * 9 + i * 1.7) + 0.04 * noise(X * 9, Y * 9, Z * 9)) * 0.72,
        plain.centre,
        plain.reach + 0.1
      );
      scene.add(boughs, (_X, Y, _Z, _nx, ny) => ({ mat: pine, tone: 0.72 + (0.5 * (Y - mid + half)) / (half * 2) + (ny > 0.45 ? 0.1 : 0) }), { sway });
    }
  };
  for (const [x, z, h, r] of [[-2.15, -1.55, 2.5, 0.62], [-1.3, -2.15, 2, 0.52], [1.95, -1.55, 2.25, 0.58], [2.45, -0.55, 1.45, 0.42], [-2.6, 0.55, 1.35, 0.4], [0.6, -2.3, 1.7, 0.46]]) plantPine(x, z, h, r);
  [[-0.9, 0.72, 0.17], [-2.18, 0.2, 0.16], [1.6, 0.16, 0.2], [-0.72, -1.25, 0.24], [2.3, 0.35, 0.17]].forEach(([x, z, r], i) =>
    scene.add(uneven(ellipsoid(x, ground(x, z) + r * 0.6, z, r, r * 0.85, r), 0.05, 7, i * 3), (_x, _y, _z, _nx, ny) => ({ mat: pine, tone: 0.95 + 0.35 * ny }), { sway: () => 0.12 })
  );
  [[-1.75, 1.75, 0.2], [2.75, 0.5, 0.18], [0.95, 2.25, 0.15], [-2.4, -0.35, 0.16]].forEach(([x, z, r], i) =>
    scene.add(uneven(ellipsoid(x, ground(x, z) + r * 0.3, z, r, r * 0.75, r * 0.9), 0.05, 4, i * 5), rock)
  );
  const post = (i: number, h: number): Vec3 => {
    const a = 2.02 + i * 0.135;
    const [x, z] = [Math.cos(a) * 2.72, Math.sin(a) * 2.72];
    return [x, ground(x, z) + h, z];
  };
  for (let i = 0; i < 7; i++) {
    scene.add(pole(post(i, -0.05), post(i, 0.3), 0.028), wood);
    if (i < 6) for (const h of [0.13, 0.24]) scene.add(pole(post(i, h), post(i + 1, h), 0.017), wood);
  }

  // ── stones drifting beside the island ──
  const drift = ([[0.09, 0.6, [-3.35, -1.35, 1.3]], [0.12, 2.4, [3.55, -1.75, 0.3]]] as [number, number, Vec3][]).map(([up, start, at]) => scene.part({ move: [0, up, 0], start, near: { reach: 0.7, move: [0, 0.2, 0], at } }));
  for (const [x, y, z, r, k] of [[-3.35, -1.35, 1.3, 0.34, 0], [3.55, -1.75, 0.3, 0.26, 1], [-2.65, -2.35, 1.6, 0.17, 1], [3.05, -0.55, 2.3, 0.15, 0]]) {
    scene.add(uneven(ellipsoid(x, y, z, r, r * 0.8, r * 0.9), r * 0.35, 0.96 / r, x), (_x, Y, _z, _nx, ny) => (ny > 0.6 ? { mat: grass, tone: 0.95 } : { mat: rock, tone: 0.9 + 0.15 * Math.sin(Y * 14) }), { part: drift[k] });
  }

  for (let i = 0; i < 22; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 1.4 + rnd() * 1.9;
    scene.disc({ at: [Math.cos(a) * r, 0.25 + rnd() * 1.1, Math.sin(a) * r], faces: [0, 1, 0], r: 0.03, mat: spark, moves: DISC.firefly, start: i / 22, light: [1, 1, 1, 0] });
  }

  // ── a fire on the grass, somebody with a telescope of their own, and an owl on the tallest pine ──
  const kit = new Kit(scene, 77);
  scene.put(kit.campfire(), [FIRE[0], ground(...FIRE), FIRE[1]], { size: 0.85 });
  const G: Vec3 = [GAZER[0], ground(...GAZER), GAZER[1]];
  const gazer = scene.part({ pivot: G });
  scene.put(person(kit, { coat: copper, legs: "dark", skin: "sand", hat: "cap", hatMat: "cloth" }), G, { yaw: 2.2, size: 1.05, part: gazer, looks: 1.1 });
  const eyepiece: Vec3 = [G[0] + 0.2, G[1] + 0.38, G[2] - 0.12];
  scene.add(together(...[0, 2.1, 4.2].map((a) => pole(eyepiece, [eyepiece[0] + 0.14 * Math.sin(a), G[1], eyepiece[2] + 0.14 * Math.cos(a)], 0.018))), wood);
  scene.add(pole([eyepiece[0] - 0.09, eyepiece[1] - 0.05, eyepiece[2] + 0.06], [eyepiece[0] + 0.23, eyepiece[1] + 0.19, eyepiece[2] - 0.17], 0.036, 0.052), brass);

  const PINE: Vec3 = [-2.15, ground(-2.15, -1.55) + 2.16, -1.55];
  const feathers = scene.material("owl", { surface: "wood", gain: 1.0, glow: 0.32, grain: 0.14 });
  const letter = scene.material("letter", { surface: "wall", gain: 0.98, glow: 0.62, grain: 0.02 });
  const plumage = (x: number, y: number, _z: number, _nx: number, _ny: number, nz: number): Paint => (nz > 0.45 && y < 0.09 ? { mat: trim, tone: fract(y / 0.05 + 0.25 * Math.cos(x * 40)) < 0.3 ? 0.62 : 0.86 } : feathers);
  /** Its head with a face as round as a plate, and eyes that glow. */
  const head = (y: number) =>
    new Thing()
      .add(melted(0.02, ellipsoid(0, y, 0, 0.112, 0.092, 0.085), cone(-0.075, y + 0.1, 0, 0.03, 0.005, 0.038), cone(0.075, y + 0.1, 0, 0.03, 0.005, 0.038)), (x, Y, z) => (z > 0.035 && Math.min(flat(x + 0.045, Y - y - 0.004), flat(x - 0.045, Y - y - 0.004)) < 0.054 ? { mat: trim, tone: 0.86 } : feathers))
      .add(together(sphere(-0.045, y + 0.008, 0.074, 0.03), sphere(0.045, y + 0.008, 0.074, 0.03)), lit, { shadow: false })
      .add(cone(0, y - 0.03, 0.094, 0.006, 0.02, 0.026), { mat: brass, tone: 1.1 });
  const quill = (s: number, k: number): Vec3 => { const [a, far] = [0.42 - k * 0.27, [0.44, 0.47, 0.44, 0.37, 0.28][k]]; return [s * far * Math.cos(a), far * Math.sin(a), -0.02]; };
  const { who: owl } = flies(scene, {
    // It holds a letter with a red seal in its feet.
    body: new Thing().add(melted(0.03, ellipsoid(0, 0, 0, 0.1, 0.135, 0.082), ellipsoid(0, -0.15, -0.03, 0.05, 0.05, 0.025)), plumage).with(head(0.17))
      .add(together(capsule([-0.035, -0.12, 0.03], [-0.035, -0.165, 0.045], 0.014), capsule([0.035, -0.12, 0.03], [0.035, -0.165, 0.045], 0.014)), brass)
      .add(box(0, -0.215, 0.045, 0.1, 0.062, 0.012, 0.004), (x, y) => (flat(x, y + 0.215) < 0.024 ? { mat: copper, tone: 1.5 } : { mat: letter, tone: Math.abs(Math.abs(x) * 0.6 - y - 0.165) < 0.009 ? 0.6 : 1 })),
    wing: (s) => new Thing().add(melted(0.016, ...[0, 1, 2, 3, 4].map((k) => capsule([0, 0, 0], quill(s, k), 0.037 - 0.002 * k))), (x, y) => { const far = flat(x, y); return { mat: feathers, tone: far > 0.36 ? 0.6 : far > 0.29 && far < 0.33 ? 0.7 : 1.05 }; }),
    shoulder: [0.075, 0.06, -0.01],
  }, [PINE[0], PINE[1] + 0.2, PINE[2]], {
    yaw: 0.42, size: 1.36, turns: false, flaps: 0.42, beats: 24, from: [-3.0, 0.2, 2.1], to: [3.0, 3.3, 2.15], speed: 2.6, strolls: 15,
    rest: new Thing().add(ellipsoid(0, 0, 0, 0.1, 0.14, 0.085), plumage).add(together(...[-1, 1].map((s) => ellipsoid(s * 0.09, 0, -0.012, 0.03, 0.11, 0.07))), { mat: feathers, tone: 0.8 }).with(head(0.18)),
  });
  // Once round the tower, close to its dome.
  const way = [1, 2, 3, 4, 5, 6, 7].map((k): Vec3 => { const a = Math.atan2(PINE[0] - tower.x, PINE[2] - tower.z) - (k * Math.PI) / 4; return [tower.x + 1.95 * Math.sin(a), PINE[1] + 0.35 * Math.sin((k * Math.PI) / 4), tower.z + 1.95 * Math.cos(a)]; });
  const patrol = route(scene, owl, [...way, [PINE[0], PINE[1] + 0.2, PINE[2]]], 0.1);

  // ── what a touch does ──
  const star = scene.material("star", { surface: "light", gain: 1.1, glow: 1, soft: true, grain: 0 });
  const stars = scene.burst({ at: onAxis(1.7), count: 120, mat: [star, lens], r: 0.032, speed: 2.4, gravity: 0.35, seconds: 2, spread: 0.32, way: gaze, wide: 0.08, light: [1, 1, 0, 0] });
  const splash = scene.burst({ at: [pond.x, -0.04, pond.z], count: 70, mat: [water, foam], r: 0.034, speed: 1.5, gravity: 3.4, seconds: 1.1, spread: 0.5, wide: 0.05 });
  const wish = streak(scene, [4.1, 2.55, -3.4], [2.2, 1.45, -2.6], [star, star, lens], { seconds: 2.6, count: 130, r: 0.05 });
  scene.spot("Call a shooting star", [G[0] + 0.1, G[1] + 0.3, G[2]], 0.3, act.burst(wish, 0.15), act.hop(gazer, 0.5, 0.12, { after: 0.6 }), act.hop(gazer, 0.5, 0.12, { after: 1.15 }));
  scene.spot("Light or put out the campfire", [FIRE[0], ground(...FIRE) + 0.18, FIRE[1]], 0.34, act.lamps(1));
  scene.spot("Send the owl round the tower", { who: owl, at: [PINE[0], PINE[1] + 0.25, PINE[2]] }, 0.4, ...patrol.acts);
  scene.spot("Send the floating stones round", [-3.35, -1.35, 1.3], 0.5, act.spin(drift[0], 9, 1), act.spin(drift[1], 9, 1));
  scene.spot("Look at another star", [dome[0], dome[1] + 0.6, dome[2]], 0.85, act.spin(turning, 5, 1), act.burst(stars, 2.6));
  scene.spot("Switch the lamps", [front.x, floor + 0.62, home.z + 0.5], 0.36, act.lamps(0));
  scene.spot("Call the cat", [cat.x, cat.y + 0.14, cat.z], 0.28, act.hop(pet, 0.7, 0.24, { turn: 0.2 }));
  scene.spot("Drop a stone in the pond", [pond.x, 0, pond.z], 0.5, act.burst(splash));
  return scene;
}

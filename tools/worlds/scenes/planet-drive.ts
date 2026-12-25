import { comes, crystal, leaning } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, length, melted, noise, pole, ring, shape, sphere, tipped, together, turning, type Vec3 } from "../shapes";

export function planetDrive(): Scene {
  const scene = new Scene("planet-drive", "Neon planet", { rock: "#4A3E86", grass: "#2FB89A", wall: "#F6D9F0", roof: "#FF8A4C", wood: "#7A4A78", water: "#38D8F0", light: "#FFE07A", pine: "#2B2466", cloth: "#F23E8C", bloom: "#FF7AD0", metal: "#8A86C4", snow: "#FFF4FF" });
  scene.about = "A small car drives round and round a tiny planet, and a kid on a hoverboard surfs to your pointer.";
  scene.words = "synthwave retro eighties road palms diner doughnut beach space";
  scene.view = { yaw: 0.28, pitch: 0.34, distance: 19, target: [0, 0.05, 0] };
  scene.key = [-0.4, 0.75, 0.55];
  scene.sky = skyLike("look-sunset-grid", { loop: 40 });
  const kit = new Kit(scene, 607);
  const [land, tar, white, black, iron, pink] = [kit.mat("land", { surface: "pine", gain: 1.15, grain: 0.1 }), kit.mat("tar", { surface: "metal", gain: 0.34, grain: 0.08 }), kit.mat("white"), kit.mat("black"), kit.mat("iron"), kit.mat("cloth")];
  const neon = (name: string, surface: "bloom" | "water" | "light" | "grass" | "roof") => kit.mat(`neon ${name}`, { surface, gain: 1.15, glow: 0.95, group: 0, grain: 0 });
  const line = kit.mat("line", { surface: "bloom", gain: 0.62, glow: 0.7, group: 0, grain: 0 });
  const [rose, blue, gold, mint, amber] = [neon("rose", "bloom"), neon("blue", "water"), neon("gold", "light"), neon("mint", "grass"), neon("amber", "roof")];

  // ── the planet: a road around its middle, neon lines over the rest ──
  // Everything is made with the road going over the top, then leaned towards the eye.
  const C: Vec3 = [0, -0.75, 0];
  const R = 1.5;
  const LEAN = 0.5;
  const lean = turning([1, 0, 0], LEAN);
  const planet = scene.part({ pivot: C, axis: lean(0, 0, 1), turns: 0.5 });
  const lumps = (x: number, y: number, z: number) => 0.06 * clamp((Math.abs(z) - 0.32) / 0.3, 0, 1) * (1 + noise(x * 1.7, y * 1.7, z * 1.7));
  const globe = new Thing().add(
    shape((x, y, z) => (length(x, y, z) - R - lumps(x, y, z)) * 0.85, [0, 0, 0], R + 0.14),
    (x, y, z) => {
      const around = (Math.atan2(y, x) / (Math.PI * 2)) * 48;
      if (Math.abs(z) < 0.3) {
        if (Math.abs(z) > 0.262) return rose;
        return Math.abs(z) < 0.02 && fract(around) < 0.5 ? gold : { mat: tar, tone: 0.95 + 0.16 * noise(x * 7, y * 7, z * 7) };
      }
      // The pole that faces the eye is a round lagoon with a beach.
      const far = Math.acos(clamp(z / R, -1, 1));
      if (far < 0.4) return { mat: kit.mat("water"), tone: 0.78 + 0.2 * noise(x * 4, y * 4, 1) };
      if (far < 0.44) return blue;
      if (far < 0.55) return { mat: kit.mat("sand"), tone: 0.95 };
      const row = (Math.PI / 2 - far + 9) / 0.23;
      if (fract(row) < 0.11 || fract(around / 4) < 0.055 / Math.sin(far)) return line;
      return { mat: land, tone: 0.9 + 0.25 * noise(x * 3, y * 3, z * 3) };
    }
  );
  scene.put(leaning(globe, [1, 0, 0], LEAN), C, { part: planet });
  /** Stands a thing on the planet: `far` around it from the top, in the driving direction, `out` towards the eye. */
  const stand = (t: Thing, far: number, out: number, yaw = 0, size = 1) => {
    const up = R + lumps(Math.sin(far) * R, Math.cos(far) * R, Math.sin(out) * R) - 0.02;
    const there = leaning(leaning(new Thing().with(t, [0, up, 0], yaw, size), [1, 0, 0], out), [0, 0, 1], -far);
    scene.put(leaning(there, [1, 0, 0], LEAN), C, { part: planet });
  };

  // ── along the road: palms, signs, a diner, a petrol station, a small city on the far side ──
  for (let i = 0; i < 8; i++) {
    stand(kit.palm(0.52 + 0.1 * shadeOf(i, 1), { lean: -0.12, fronds: 7, nuts: false }), i * 0.785 + 0.2, -0.32);
    if (i % 2) stand(kit.palm(0.3, { lean: 0.1, fronds: 6, nuts: false }), i * 0.785 + 0.55, 0.36, 0, 0.8);
  }
  const block = (w: number, h: number, d: number, edge: number, seed: number) =>
    new Thing().add(box(0, h / 2, 0, w, h / 2, d, 0.004), (x, y, z, nx, ny) => {
      if (ny > 0.6 || y > h - 0.04) return edge;
      const u = Math.abs(nx) > 0.6 ? z : x;
      return fract(u / 0.075 + 0.5) > 0.45 && fract(y / 0.09) > 0.5 && shadeOf(Math.floor(u / 0.075 + 0.5), Math.floor(y / 0.09) + seed) > 0.42 ? (shadeOf(seed, Math.floor(y / 0.09)) > 0.5 ? gold : blue) : { mat: land, tone: 0.72 };
    });
  const edges = [rose, blue, gold, mint, rose, amber, blue];
  for (let i = 0; i < 7; i++) stand(block(0.1 + 0.05 * shadeOf(i, 1), 0.36 + 0.52 * shadeOf(i, 5), 0.1, edges[i], i), 0.4 + i * 0.19, -0.55 - 0.17 * (i % 2), 0.1 * i);
  for (let i = 0; i < 5; i++) stand(block(0.11, 0.24 + 0.3 * shadeOf(i, 8), 0.1, edges[(i + 3) % 7], i + 20), 3.4 + i * 0.22, -0.55 - 0.16 * (i % 2));
  // The diner, with a round front and a sign as tall as itself.
  const diner = new Thing()
    .add(melted(0.02, box(0, 0.12, 0, 0.3, 0.12, 0.13, 0.02), cylinder(0.3, 0.12, 0, 0.13, 0.12, 0.02)), (_x, y) => (y > 0.21 ? rose : y > 0.09 && y < 0.17 ? gold : { mat: kit.mat("metal"), tone: fract(y / 0.03) < 0.4 ? 0.8 : 1.2 }))
    .add(box(0, 0.26, 0, 0.32, 0.016, 0.16), { mat: iron, tone: 1.3 })
    .add(pole([-0.16, 0.2, 0], [-0.16, 0.62, 0], 0.02), iron)
    .add(box(-0.02, 0.52, 0, 0.17, 0.075, 0.025, 0.02), (x, y) => (Math.abs(x + 0.02) > 0.14 || Math.abs(y - 0.52) > 0.05 ? blue : fract(x / 0.075) < 0.6 ? rose : { mat: black, tone: 1 }))
    .lamp([0.05, 0.14, 0.28], { reach: 0.6, power: 1.4 });
  stand(diner, 1.55, 0.44);
  // A petrol station: a flat roof on two posts, with two pumps.
  const fuel = new Thing()
    .add(box(0, 0.32, 0, 0.26, 0.025, 0.15, 0.008), (_x, y, _z, _nx, ny) => (Math.abs(ny) < 0.5 ? mint : { mat: white, tone: y > 0.32 ? 0.9 : 1.1 }))
    .add(together(pole([-0.19, 0, 0], [-0.19, 0.31, 0], 0.018), pole([0.19, 0, 0], [0.19, 0.31, 0], 0.018)), white)
    .add(together(box(-0.07, 0.08, 0.02, 0.032, 0.08, 0.028, 0.006), box(0.07, 0.08, 0.02, 0.032, 0.08, 0.028, 0.006)), (_x, y) => (y > 0.1 && y < 0.14 ? gold : { mat: pink, tone: 1 }))
    .lamp([0, 0.24, 0.16], { reach: 0.55, power: 1.3 });
  stand(fuel, 3.75, 0.44);
  // A giant doughnut on a post, an arrow full of bulbs, an arch the road goes through.
  const doughnut = new Thing().add(pole([0, 0, 0], [0, 0.42, 0], 0.024), iron).add(tipped(ring(0, 0.58, 0, 0.13, 0.066), [0, 0.58, 0], [1, 0, 0], Math.PI / 2), (x, y, z) => (z > -0.01 ? (shadeOf(Math.floor(x / 0.045), Math.floor(y / 0.045)) > 0.78 ? gold : { mat: kit.mat("bloom"), tone: 1.1 }) : { mat: kit.mat("roof"), tone: 0.9 }));
  stand(doughnut, 2.7, 0.46, 0, 1.05);
  const arrow = new Thing()
    .add(pole([0, 0, 0], [0, 0.5, 0], 0.02), iron)
    .add(shape((x, y, z) => Math.max(Math.abs(z) - 0.022, Math.min(Math.max(Math.abs(x + 0.05) - 0.13, Math.abs(y - 0.46) - 0.05), Math.max(x - 0.24 + Math.abs(y - 0.46) * 1.1, 0.07 - x))), [0.04, 0.46, 0], 0.26), (x, y) => (fract(x / 0.07) < 0.5 && Math.abs(y - 0.46) < 0.026 ? gold : amber));
  stand(arrow, 5.35, 0.44);
  const arch = new Thing();
  for (const [r, mat] of [[0.62, rose], [0.55, blue]] as const) arch.add(shape((x, y, z) => Math.max(flat(flat(y, z) - r, x) - 0.026, -0.04 - y), [0, r / 2, 0], r + 0.1), mat, { shadow: false });
  stand(arch.lamp([0, 0.3, 0], { reach: 0.8, power: 1.2 }), 4.55, 0);
  // Out in the country: crystals, cactuses and stones between the lines.
  for (let i = 0; i < 9; i++) stand(crystal(kit, 0.24 + 0.16 * shadeOf(i, 2), 0.05, i % 2 ? blue : rose, { lean: [0.12 - 0.24 * shadeOf(i, 7), 0.1] }), i * 0.71 + 0.5, 0.7 + 0.16 * shadeOf(i, 4));
  for (let i = 0; i < 6; i++) stand(kit.cactus(0.24 + 0.08 * shadeOf(i, 6)), i * 1.05 + 0.15, 0.6 + 0.08 * shadeOf(i, 9), i);
  for (let i = 0; i < 6; i++) stand(kit.boulder(0.1, i + 2, { mat: "rock" }), i * 1.1 + 0.75, 0.84 + 0.08 * shadeOf(i, 12));
  // The lagoon: parasols on its beach and a float in the shape of a duck.
  for (let i = 0; i < 7; i++) {
    const cloth = [pink, white, kit.mat("water"), kit.mat("roof")][i % 4];
    const shade = new Thing().add(pole([0, 0, 0], [0.02, 0.17, 0], 0.009), white).add(shape((x, y, z) => Math.max(Math.abs(length(x, y - 0.08, z) - 0.12) - 0.012, 0.13 - y), [0, 0.17, 0], 0.13), (x, _y, z) => (fract((Math.atan2(z, x) / 6.2832) * 6) < 0.5 ? cloth : white));
    stand(shade, i * 0.898, 1.07);
  }
  stand(new Thing().add(ring(0, 0.02, 0, 0.09, 0.04), kit.mat("brass", { gain: 1 })).add(melted(0.03, capsule([0, 0.04, 0.08], [0, 0.14, 0.1], 0.03), sphere(0, 0.17, 0.11, 0.042)), kit.mat("brass")).add(sphere(0, 0.165, 0.158, 0.018), kit.mat("roof")), 1.1, 1.38, 0.6);

  // ── the car: a low wedge with its lights on, driving to +x ──
  const over = (x: number, y: number, z = 0): Vec3 => {
    const p = lean(x, R + y, z);
    return [C[0] + p[0], C[1] + p[1], C[2] + p[2]];
  };
  const SIZE = 1.3;
  const car = scene.part({ pivot: over(0, 0.18), axis: lean(0, 0, 1), swing: 0.03, beats: 9, near: { reach: 0.5, turn: 0.24, at: over(0.1, 0.15) } });
  const roofline = (x: number) => (x > 0.12 ? 0.165 - (x - 0.12) * 0.26 : x > -0.03 ? 0.165 + ((0.12 - x) / 0.15) * 0.115 : x > -0.2 ? 0.28 - (-0.03 - x) * 0.06 : 0.27 - (-0.2 - x) * 0.42);
  const paint = kit.mat("car", { surface: "cloth", gain: 1.2, grain: 0.02 });
  const body = new Thing()
    .add(shape((x, y, z) => Math.max(y - roofline(x), 0.055 - y, Math.abs(x) - 0.4, Math.abs(z) - 0.185 + 0.42 * Math.max(0, y - 0.165)) * 0.75, [0, 0.16, 0], 0.46), (x, y, z, nx, ny) => {
      const glass = y > 0.172 && y < roofline(x) + 0.02 && ((x > -0.02 && x < 0.13 && ny > 0.2) || (Math.abs(z) > 0.12 && Math.abs(ny) < 0.75 && x < 0.08 && x > -0.24 && y < roofline(x) - 0.026));
      if (glass) return { mat: iron, tone: 0.9 + 1.1 * Math.max(0, x + 0.02) };
      if (nx < -0.7) return y > 0.1 && y < 0.17 ? { mat: rose, tone: 1.1 } : black;
      if (nx > 0.7) return Math.abs(z) > 0.09 && y > 0.09 ? kit.mat("lit2") : black;
      if (Math.abs(z) > 0.17 && y < 0.09) return black;
      return Math.abs(z) < 0.05 && Math.abs(ny) > 0.6 ? white : { mat: paint, tone: 1 };
    })
    .add(together(...[-1, 1].flatMap((side) => [0.24, -0.23].map((x) => tipped(cylinder(x, 0.075, side * 0.17, 0.082, 0.03, 0.01), [x, 0.075, side * 0.17], [1, 0, 0], Math.PI / 2)))), (x, y, z) => (Math.min(flat(x - 0.24, y - 0.075), flat(x + 0.23, y - 0.075)) < 0.036 && Math.abs(z) > 0.19 ? { mat: kit.mat("metal"), tone: 1.25 } : black))
    .add(together(box(-0.36, 0.275, 0, 0.04, 0.009, 0.19, 0.004), box(-0.35, 0.235, 0.15, 0.012, 0.035, 0.01), box(-0.35, 0.235, -0.15, 0.012, 0.035, 0.01)), paint)
    .lamp([-0.55, 0.14, 0], { reach: 0.4, power: 0.8, group: 0 });
  scene.put(leaning(new Thing().with(body, [0, R - 0.03, 0], 0, SIZE), [1, 0, 0], LEAN), C, { part: car });
  scene.lamp(over(0.85, 0.02), { reach: 0.85, power: 1.7, group: 1, halo: 0.55 });

  // A satellite and a few stones circle high above.
  const HIGH: Vec3 = [-2.1, C[1] + 1.55, 0.5];
  const orbit = scene.part({ pivot: C, axis: [0.25, 1, 0.1], swing: 0.04, beats: 2, near: { reach: 0.7, turn: 0.4, at: HIGH } });
  const dish = new Thing().add(box(0, 0, 0, 0.07, 0.06, 0.06, 0.01), kit.mat("brass")).add(together(box(-0.22, 0, 0, 0.13, 0.055, 0.01), box(0.22, 0, 0, 0.13, 0.055, 0.01)), (x) => ({ mat: blue, tone: fract(x / 0.06) < 0.2 ? 0.4 : 0.85 }));
  scene.put(dish, HIGH, { yaw: 0.6, size: 1.7, part: orbit });

  // ── a kid on a hoverboard, with stripes of light behind ──
  const AIR: Vec3 = [2.05, 0.35, 1.35];
  const suit = kit.mat("suit", { surface: "light", gain: 0.95, glow: 0.55, grain: 0.03 });
  const surfer = new Thing()
    .add(box(0, 0, 0, 0.09, 0.018, 0.28, 0.016), (x, y, z) => (Math.abs(x) > 0.066 || Math.abs(z) > 0.25 || y < -0.012 ? blue : { mat: iron, tone: 1.25 }))
    .add(together(melted(0.02, capsule([0.02, 0.03, -0.13], [-0.025, 0.13, -0.085], 0.034), capsule([-0.025, 0.13, -0.085], [0, 0.23, -0.01], 0.038)), melted(0.02, capsule([0.02, 0.03, 0.14], [-0.025, 0.13, 0.1], 0.034), capsule([-0.025, 0.13, 0.1], [0, 0.23, 0.015], 0.038))), kit.mat("trousers", { surface: "snow", gain: 0.9, glow: 0.5 }))
    .add(melted(0.03, ellipsoid(0, 0.25, 0, 0.06, 0.05, 0.065), ellipsoid(0.01, 0.335, 0.02, 0.066, 0.085, 0.062)), suit)
    .add(together(capsule([0, 0.375, 0.06], [-0.01, 0.37, 0.215], 0.027), capsule([0, 0.375, -0.02], [0.01, 0.43, -0.17], 0.027)), suit)
    .add(sphere(0, 0.475, 0.035, 0.08), (_x, y, z) => (z > 0.062 && Math.abs(y - 0.48) < 0.036 ? blue : white))
    .add(melted(0.01, capsule([0, 0.41, -0.03], [0.01, 0.44, -0.13], 0.02), capsule([0.01, 0.44, -0.13], [-0.01, 0.41, -0.22], 0.016)), rose);
  const RIDES = { from: [-2.7, -1.9, 2.15] as Vec3, to: [2.7, 1.45, 2.2] as Vec3, speed: 2.8, strolls: 10 };
  const HEAD = -0.7;
  const { who: rider } = comes(scene, surfer, AIR, { yaw: HEAD, size: 1.4, rocks: 0.09, bobs: 0.03, beats: 7, ...RIDES });
  const glow = [0, 1, 2, 3].map((k) => {
    const gap = 0.42 + k * 0.27;
    const at: Vec3 = [AIR[0] - Math.sin(HEAD) * gap, AIR[1], AIR[2] - Math.cos(HEAD) * gap];
    const stripes = new Thing();
    ([[rose, -0.05, 0.05], [gold, 0, 0], [blue, 0.05, -0.05]] as const).forEach(([mat, x, y]) => stripes.add(capsule([x, y, -0.14], [x, y, 0.14], 0.026 - k * 0.003), { mat, tone: 0.92 - k * 0.13 }, { shadow: false }));
    return comes(scene, stripes, at, { yaw: HEAD, rocks: 0.05, bobs: 0.03, beats: 7, after: { who: rider, gap } }).who;
  });

  const note = kit.mat("note", { surface: "light", gain: 1.1, glow: 0.95, soft: true });
  const horn = scene.burst({ at: over(0.6, 0.25), count: 34, mat: [note, kit.mat("glow")], r: 0.034, speed: 1.3, gravity: 0.2, seconds: 1.3, spread: 0.6, way: [1, 0.9, 0.3], light: [1, 1, 0, 0] });
  const flame = scene.burst({ at: over(-0.6, 0.12), count: 130, mat: [kit.mat("ember"), kit.mat("fire"), kit.mat("jet", { surface: "water", gain: 1.2, glow: 1, soft: true })], r: 0.04, speed: 1.9, gravity: -0.1, seconds: 0.9, spread: 0.22, way: [-1, 0.06, 0], wide: 0.05, light: [1, 1, 0, 0] });
  const dust = scene.burst({ at: over(0, 0.03), count: 90, mat: [white, kit.mat("sparkle", { surface: "bloom", gain: 1.2, glow: 0.9, soft: true })], r: 0.032, speed: 1.3, gravity: 1.8, seconds: 1.1, spread: 1.6, up: 0.6, wide: 0.24 });
  scene.spot("Flip the car", over(-0.05, 0.25), 0.42, act.spin(car, 1.5, 1), act.hop(car, 1.5, 1.05), act.burst(dust), act.burst(dust, 1.45));
  scene.spot("Honk the horn", over(0.52, 0.12), 0.24, act.burst(horn), act.burst(horn, 0.35), act.hop(car, 0.3, 0.07), act.hop(car, 0.3, 0.07, { after: 0.35 }));
  scene.spot("Put the pedal down", over(-0.62, 0.12), 0.26, ...[0, 0.6, 1.2, 1.8, 2.4].map((after) => act.burst(flame, after)), act.spin(planet, 6, 2));
  scene.spot("Switch the headlights", over(1.0, 0), 0.3, act.lamps(1));
  scene.spot("Switch the neon", [0, C[1] + 0.1, R], 0.62, act.lamps(0));
  const LOOP = { through: [AIR[0], AIR[1] + 0.5, AIR[2]] as Vec3, along: [Math.cos(HEAD), 0, -Math.sin(HEAD)] as Vec3 };
  scene.spot("Loop the hoverboard", { who: rider, at: [AIR[0], AIR[1] + 0.32, AIR[2]] }, 0.42, act.spin({ who: rider, ...LOOP }, 1.5, -1), ...glow.map((who, k) => act.spin({ who, ...LOOP }, 1.5, -1, { after: 0.12 + k * 0.08 })));
  scene.spot("Swing the satellite round", HIGH, 0.45, act.spin(orbit, 7, 2));
  return scene;
}

/** Moon base: a lit dome on grey dust, with a planet behind it. A rover circles a crater, and the rocket leaves and comes back. */
import { lathe, upright } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, length, noise, pole, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function moonBase(): Scene {
  const scene = new Scene("moon-base", "Moon base", { rock: "#8C8FA8", wood: "#5D6078", wall: "#DCE2EE", roof: "#E5643F", metal: "#8996AF", water: "#3A7CD8", light: "#FFDB93", cloth: "#E5643F", snow: "#F4F7FD", bloom: "#7FE0FF" });
  scene.view = { yaw: 0.4, pitch: 0.33, distance: 17, target: [0, 0.75, 0] };
  scene.key = [-0.62, 0.5, 0.6];
  scene.sky = skyLike("nature-orbit-dawn", { handles: [{ x: 0.76, y: 0.3 }], params: { a: 0.62, b: 0.75 }, stops: ["#02030B", "#0A1230", "#2F4FA6", "#7FC0F2", "#F3FBFF"] });
  const kit = new Kit(scene, 31);
  const [dust, white, red, metal, iron, lit, panel] = [kit.mat("dust", { surface: "rock", gain: 1.18, grain: 0.14 }), kit.mat("white"), kit.mat("cloth"), kit.mat("metal"), kit.mat("iron"), kit.mat("lit"), kit.mat("panel", { surface: "water", gain: 0.9, grain: 0.04 })];

  // ── craters ──
  const craters: [number, number, number, number][] = [[0.15, 1.02, 0.62, 0.22], [-2.05, 1.55, 0.36, 0.14], [2.25, 0.35, 0.28, 0.1], [-0.35, -1.6, 0.36, 0.12], [1.3, 1.9, 0.18, 0.07], [-2.4, -0.4, 0.22, 0.08], [2.4, 1.65, 0.26, 0.1]];
  const hill = (x: number, z: number) =>
    craters.reduce((h, [cx, cz, r, deep]) => {
      const d = flat(x - cx, z - cz) / r;
      return h - (d < 1 ? deep * (1 - d * d) : 0) + 0.42 * deep * Math.exp(-(((d - 1.05) / 0.2) ** 2));
    }, 0.03 * noise(x * 1.3, 0, z * 1.3) + 0.012 * noise(x * 5, 2, z * 5));
  kit.slab({
    w: 2.75,
    d: 2.2,
    deep: 0.7,
    hill,
    paint: (x, z) => ({ mat: dust, tone: 0.92 + 0.12 * noise(x * 3, 1, z * 3) }),
    side: (x, y, z, below) => ({ mat: dust, tone: below < 0.12 ? 0.85 : 0.62 + 0.14 * noise(x * 2.4, y * 6, z * 2.4) }),
  });
  for (const [x, z, r] of [[-1.3, 0.75, 0.12], [2.05, -0.35, 0.1], [-0.75, 1.95, 0.14], [0.45, -1.95, 0.16], [2.55, -1.95, 0.12]]) scene.put(kit.boulder(r, x * 5 + 30), [x, hill(x, z), z]);

  // ── the rocket, its pad and its tower ──
  const pad: Vec3 = [-1.45, 0.02, -0.75];
  scene.add(cylinder(pad[0], 0.05, pad[2], 0.62, 0.06, 0.02), (x, _y, z) => ({ mat: Math.abs(flat(x - pad[0], z - pad[2]) - 0.5) < 0.05 && fract((Math.atan2(z - pad[2], x - pad[0]) / 6.283) * 12) < 0.5 ? red : metal, tone: 0.95 }));
  const rocket = scene.part();
  const ship = new Thing();
  ship.add(lathe([0, 0, 0], [[0.2, 0.15], [0.42, 0.235], [0.95, 0.265], [1.5, 0.215], [1.9, 0.12], [2.16, 0.012]]), (_x, y) => (y > 1.62 || Math.abs(y - 0.62) < 0.05 ? red : { mat: white, tone: fract(y / 0.3) < 0.05 ? 0.8 : 1 }));
  ship.add(lathe([0, 0, 0], [[0.1, 0.13], [0.22, 0.08]]), iron).add(sphere(0, 2.18, 0, 0.022), metal);
  for (const y of [1.28, 0.95]) ship.add(tipped(cylinder(0.045, y, 0.24, 0.075, 0.03, 0.01), [0.045, y, 0.24], [1, 0, 0], Math.PI / 2 - 0.12), (x, Y) => (flat(x - 0.045, Y - y) > 0.055 ? metal : lit), { shadow: false });
  const fin = shape((x, y, z) => Math.max(Math.abs(z) - 0.022, 0.12 - x, x - 0.5 + Math.max(0, y - 0.2) * 0.62, 0.02 - y + Math.max(0, 0.42 - x) * 0.55) * 0.8, [0.3, 0.35, 0], 0.5);
  for (const a of [0.5, 2.594, 4.689]) ship.add(tipped(fin, [0, 0, 0], [0, 1, 0], a), red);
  // Its fire waits under the pad and comes up with it.
  const [hot, orange] = [kit.mat("exhaust", { surface: "light", gain: 1, glow: 1, soft: true }), kit.mat("exhaust edge", { surface: "cloth", gain: 1.2, glow: 0.75, soft: true })];
  ship.add(lathe([0, 0, 0], [[-0.6, 0.01], [-0.3, 0.09], [0.02, 0.11]]), (_x, y) => (y < -0.28 ? orange : hot), { shadow: false });
  scene.put(ship, pad, { part: rocket });
  const tower = new Thing();
  for (const [x, z] of [[-0.11, -0.11], [0.11, -0.11], [-0.11, 0.11], [0.11, 0.11]]) tower.add(pole([x, 0, z], [x, 2.05, z], 0.022), red);
  for (let i = 0; i < 6; i++) {
    const y = 0.1 + i * 0.34;
    tower.add(together(box(0, y, 0, 0.13, 0.018, 0.13), pole([-0.11, y, 0.11], [0.11, y + 0.34, 0.11], 0.014), pole([0.11, y, 0.11], [0.11, y + 0.34, -0.11], 0.014)), metal);
  }
  for (const y of [0.92, 1.5]) tower.add(box(0.24, y, 0, 0.16, 0.025, 0.05, 0.01), metal);
  tower.disc({ at: [0, 2.12, 0], faces: [0, 0.4, 1], r: 0.05, mat: kit.mat("lit2"), moves: 14, light: [1, 1, 0, 1] });
  scene.put(tower, [pad[0] - 0.66, 0, pad[2] - 0.12]);

  // ── the dome, a tunnel, and a long module ──
  const dome: Vec3 = [0.95, 0.1, -0.7];
  scene.add(cylinder(dome[0], 0.06, dome[2], 0.84, 0.09, 0.03), kit.mat("wall"));
  scene.add(shape((x, y, z) => Math.max(length(x - dome[0], y - dome[1], z - dome[2]) - 0.76, dome[1] - y), [dome[0], 0.4, dome[2]], 0.86), (x, y, z) => {
    const around = (Math.atan2(z - dome[2], x - dome[0]) / 6.2832) * 14;
    const up = Math.asin(clamp((y - dome[1]) / 0.76, 0, 1)) / 0.36;
    const bar = Math.abs(fract(around + 0.5 * (Math.floor(up) & 1)) - 0.5) > 0.44 || fract(up) < 0.13 || up > 3.9;
    return bar ? metal : { mat: lit, tone: 1 };
  });
  scene.lamp([dome[0], 0.75, dome[2] + 0.95], { reach: 1.3, power: 1.5, halo: 0.6 });
  scene.lamp([dome[0] - 0.8, 0.55, dome[2] + 0.35], { reach: 0.9, power: 0.8 });
  scene.add(without(capsule([0.95, 0.12, 0], [0.95, 0.12, 0.28], 0.24), box(0.95, 0.1, 0.62, 0.3, 0.4, 0.14)), (_x, _y, z) => ({ mat: white, tone: fract(z / 0.13) < 0.16 ? 0.72 : 1 }));
  scene.add(box(0.95, 0.15, 0.485, 0.11, 0.15, 0.02, 0.01), iron);
  scene.add(sphere(0.95, 0.42, 0.44, 0.035), kit.mat("lit2"), { shadow: false });
  scene.lamp([0.95, 0.42, 0.56], { reach: 0.8, power: 0.9, group: 1, halo: 0.35 });
  const hall = capsule([1.98, 0.36, -1.05], [2.45, 0.36, -1.7], 0.27);
  scene.add(hall, (x, y, z) => ({ mat: Math.abs(fract((x * 0.587 - z * 0.81) / 0.3) - 0.5) < 0.06 ? red : white, tone: 0.95 + 0.1 * (y > 0.4 ? 1 : 0) }));
  for (const u of [0.15, 0.5, 0.85]) scene.add(sphere(1.98 + 0.47 * u + 0.2, 0.42, -1.05 - 0.65 * u + 0.15, 0.075), lit, { shadow: false });
  scene.add(together(pole([2.0, 0, -0.95], [2.0, 0.2, -1.05], 0.03), pole([2.45, 0, -1.6], [2.45, 0.2, -1.7], 0.03), capsule([1.6, 0.3, -0.85], [2.0, 0.34, -1.05], 0.13)), metal);

  // ── a dish that sweeps the sky, and panels in the sun ──
  const dish = scene.part({ pivot: [-0.2, 0, -1.35], swing: 0.8, beats: 1 });
  scene.add(pole([-0.2, 0, -1.35], [-0.2, 0.62, -1.35], 0.05, 0.035), metal);
  const bowl = shape((x, y, z) => Math.max(Math.abs(length(x, y - 0.5, z) - 0.5) - 0.02, y - 0.2), [0, 0.12, 0], 0.5);
  scene.put(new Thing().add(tipped(bowl, [0, 0, 0], [1, 0, 0], 0.95), white).add(tipped(together(pole([0, 0, 0], [0, 0.42, 0], 0.014), sphere(0, 0.44, 0, 0.035)), [0, 0, 0], [1, 0, 0], 0.95), red), [-0.2, 0.68, -1.35], { part: dish });
  for (const z of [0.05, 0.62]) {
    const sun = tipped(box(-2.1, 0.36, z, 0.34, 0.016, 0.22), [-2.1, 0.36, z], [1, 0, 0], 0.75);
    scene.add(sun, (x, y, _z, _nx, ny) => (ny < 0 ? metal : { mat: panel, tone: fract(x / 0.17) < 0.1 || fract(y / 0.075) < 0.14 ? 1.5 : 0.95 }));
    scene.add(pole([-2.1, 0, z], [-2.1, 0.35, z], 0.024), metal);
  }

  // ── a rover that drives around the crater ──
  const hub: Vec3 = [0.15, 0, 1.02];
  const drive = scene.part({ pivot: hub, turns: 1 });
  const rover = new Thing()
    .add(box(0, 0.17, 0, 0.13, 0.05, 0.2, 0.02), white)
    .add(box(0, 0.235, -0.08, 0.1, 0.025, 0.1, 0.01), { mat: panel, tone: 1 })
    .add(together(pole([0.05, 0.2, 0.13], [0.05, 0.4, 0.13], 0.014), box(0.05, 0.42, 0.14, 0.05, 0.03, 0.03, 0.01)), metal)
    .add(together(...[-1, 1].flatMap((s) => [-0.17, 0, 0.17].map((z) => upright(s * 0.17, 0.07, z, 0.075, 0.035)))), iron)
    .add(together(sphere(-0.07, 0.17, 0.2, 0.022), sphere(0.07, 0.17, 0.2, 0.022)), lit, { shadow: false });
  scene.put(rover, [hub[0] + Math.sin(0.5) * 1.02, 0.03, hub[2] + Math.cos(0.5) * 1.02], { yaw: 0.5 + Math.PI / 2, part: drive });

  // ── an astronaut with a flag ──
  const who: Vec3 = [1.8, 0.02, 1.2];
  const astronaut = scene.part({ pivot: who });
  scene.put(
    new Thing()
      .add(together(capsule([-0.05, 0.04, 0.01], [-0.045, 0.17, 0], 0.042), capsule([0.05, 0.04, 0.01], [0.045, 0.17, 0], 0.042)), white)
      .add(ellipsoid(0, 0.28, 0, 0.1, 0.12, 0.08), white)
      .add(box(0, 0.3, -0.1, 0.075, 0.1, 0.04, 0.02), metal)
      .add(together(capsule([-0.09, 0.34, 0], [-0.19, 0.24, 0.04], 0.036), capsule([0.09, 0.34, 0], [0.19, 0.46, 0.03], 0.036)), white)
      .add(sphere(0, 0.45, 0, 0.09), (_x, _y, z) => (z > 0.035 ? { mat: kit.mat("brass"), tone: 1.5 } : white))
      .add(box(0.03, 0.31, 0.078, 0.03, 0.02, 0.012), red),
    who,
    { yaw: 0.2, part: astronaut }
  );
  scene.add(pole([2.15, 0, 1.05], [2.15, 0.85, 1.05], 0.016), metal);
  scene.add(box(2.32, 0.72, 1.05, 0.165, 0.1, 0.012), (x, y) => (Math.abs(y - 0.72) < 0.035 || Math.abs(x - 2.25) < 0.03 ? white : red));

  const plume = (at: Vec3, count: number) => scene.burst({ at, count, mat: [kit.mat("mist"), kit.mat("smoke")], r: 0.095, speed: 1.9, gravity: -0.25, seconds: 3, spread: 1, wide: 0.25, up: 0.12, light: [1, 0.9, 0.35, 0] });
  const first = plume([pad[0], 0.16, pad[2]], 130);
  const second = plume([pad[0], 0.3, pad[2]], 90);
  const puff = scene.burst({ at: [who[0], 0.05, who[2]], count: 26, mat: dust, r: 0.04, speed: 0.6, gravity: 0.5, seconds: 1.4, spread: 1, up: 0.3 });
  scene.spot("Launch the rocket", [pad[0], 1.15, pad[2]], 0.75, act.burst(first), act.go(rocket, 10, { move: [0, 15, 0], after: 0.35 }), act.burst(second, 0.7), act.burst(first, 9.6));
  scene.spot("Make the astronaut jump", [who[0], 0.3, who[2]], 0.36, act.hop(astronaut, 2.4, 0.95), act.burst(puff), act.burst(puff, 2.35));
  scene.spot("Switch the dome's lights", [dome[0], 0.5, dome[2]], 0.75, act.lamps(0));
  scene.spot("Turn the dish", [-0.2, 0.75, -1.35], 0.5, act.spin(dish, 5, 1));
  scene.spot("Race the rover", [hub[0], 0.1, hub[2]], 0.62, act.spin(drive, 6, 2));
  return scene;
}

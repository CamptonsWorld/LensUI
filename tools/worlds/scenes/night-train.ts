import { beast, person, roundTrip, upright } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, flat, fract, noise, pole, shape, sphere, step, together, without, type Vec3 } from "../shapes";

export function nightTrain(): Scene {
  const scene = new Scene("night-train", "Night train", { rock: "#565B74", grass: "#4B7C5E", wall: "#E9DCC3", roof: "#8C4A46", wood: "#6E4A3C", water: "#3E6FA8", light: "#FFD07A", pine: "#2C5E55", cloth: "#C93A44", bloom: "#E88AA0", metal: "#707C94", snow: "#F0F0F4" });
  scene.about = "A small station in the hills. The train waits with its lights on, leaves through the tunnel and comes back.";
  scene.words = "railway railroad steam locomotive moon countryside";
  scene.view = { yaw: 0.36, pitch: 0.32, distance: 17, target: [0, 0.6, 0] };
  scene.sky = skyLike("look-quiet-hills", { stops: ["#0A1026", "#1B2550", "#37427F", "#7A6FA8", "#F2C9A8"] });
  const kit = new Kit(scene, 83);
  const [iron, wood, white, red, lit, dark, stone] = [kit.mat("iron"), kit.mat("wood"), kit.mat("white"), kit.mat("cloth"), kit.mat("lit"), kit.mat("dark"), kit.mat("stone")];

  // ── the hill with its tunnel, on the right; the track runs along x ──
  const RAIL = 0.42;
  const rise = (x: number, z: number) => 1.45 * step(1.02, 0.35, Math.max(Math.abs(x - 2.35) / 1.15, Math.abs(z - RAIL + 0.35) / 1.75)) * (0.86 + 0.2 * noise(x * 1.2, 2, z * 1.2)) + 0.5 * step(-0.7, -1.9, z) * (0.8 + 0.4 * noise(x * 0.9, 6, z));
  const inTunnel = (x: number, y: number, z: number) => Math.max(Math.abs(z - RAIL) - 0.33, y - 0.72 + 0.8 * Math.max(0, Math.abs(z - RAIL) - 0.16), 0.02 - y, 1.2 - x);
  const [grass, soil, gravel] = [kit.mat("grass"), kit.mat("soil"), kit.mat("gravel", { surface: "rock", gain: 1.15, grain: 0.34 })];
  scene.add(
    shape((x, y, z) => Math.max(Math.abs(x) - 3.1, Math.abs(z) - 1.95, y - rise(x, z), -0.7 - 0.08 * noise(x * 1.6, 0, z * 1.6) - y, -inTunnel(x, y, z)) * 0.62, [0, 0.3, 0], 3.95),
    (x, y, z, _nx, ny) => {
      if (inTunnel(x, y, z) < 0.05 && y > -0.02 && y < 0.8 && x > 1.2) return { mat: stone, tone: 0.55 };
      if (ny > 0.42 && y > rise(x, z) - 0.1) {
        if (Math.abs(z - RAIL) < 0.4 + 0.05 * noise(x * 6, 1, z * 6) && y < 0.1) return { mat: gravel, tone: 0.95 };
        return { mat: grass, tone: 0.88 + 0.26 * noise(x * 1.8, 0, z * 1.8) };
      }
      return y > rise(x, z) - 0.24 && y < 0.2 ? { mat: soil, tone: 0.95 } : { mat: kit.mat("rock"), tone: 0.82 + 0.16 * Math.sin(y * 10 + noise(x, y, z)) };
    }
  );
  // The arch of the tunnel's mouth.
  scene.add(without(shape((x, y, z) => Math.max(Math.abs(x - 1.24) - 0.07, Math.abs(z - RAIL) - 0.45, y - 0.84 + 0.8 * Math.max(0, Math.abs(z - RAIL) - 0.2), -y), [1.24, 0.42, RAIL], 0.66), shape((_x, y, z) => Math.max(Math.abs(z - RAIL) - 0.31, y - 0.7 + 0.8 * Math.max(0, Math.abs(z - RAIL) - 0.16)), [1.24, 0.3, RAIL], 1.2)), (_x, y, z) => ({ mat: stone, tone: fract(Math.atan2(y - 0.35, z - RAIL) * 3.2) < 0.12 ? 0.6 : 1.05 }));

  // ── rails, sleepers ──
  for (let i = 0; i < 40; i++) scene.add(box(-3 + i * 0.154, 0.03, RAIL, 0.045, 0.022, 0.24, 0.006), { mat: wood, tone: 0.8 });
  for (const z of [RAIL - 0.135, RAIL + 0.135]) scene.add(box(0, 0.075, z, 3.05, 0.022, 0.016), { mat: kit.mat("metal"), tone: 1.15 });

  // ── the train: an engine and two coaches, one moving part ──
  const train = scene.part({ pivot: [0, 0, RAIL] });
  const cars = new Thing();
  const wheels = (x: number, r: number) => together(...[-0.14, 0.14].map((z) => placedWheel(x, r, z)));
  const placedWheel = (x: number, r: number, z: number) => shape((X, y, Z) => Math.max(flat(X - x, y - 0.09 - r) - r, Math.abs(Z - z) - 0.02), [x, 0.09 + r, z], r + 0.02);
  // The engine faces the tunnel (+x).
  cars.add(shape((x, y, z) => Math.max(flat(y - 0.4, z) - 0.155, Math.abs(x - 0.72) - 0.34), [0.72, 0.4, 0], 0.4), (x, y) => (Math.abs(fract((x + 0.05) / 0.2) - 0.5) < 0.08 ? kit.mat("brass") : { mat: iron, tone: 1.15 + 0.2 * (y - 0.4) }));
  cars.add(upright(1.07, 0.4, 0, 0.14, 0.02), { mat: iron, tone: 1.5 });
  cars.add(box(0.7, 0.21, 0, 0.4, 0.035, 0.17, 0.01), red);
  cars.add(together(pole([0.92, 0.52, 0], [0.92, 0.76, 0], 0.05, 0.07), cylinder(0.92, 0.77, 0, 0.085, 0.02, 0.01)), iron);
  cars.add(together(sphere(0.62, 0.56, 0, 0.065), sphere(0.77, 0.56, 0, 0.04)), kit.mat("brass"));
  cars.add(without(box(0.26, 0.5, 0, 0.17, 0.26, 0.2, 0.015), box(0.26, 0.58, 0, 0.11, 0.09, 0.4)), (_x, y) => (y < 0.42 ? red : { mat: iron, tone: 1.2 }));
  cars.add(box(0.26, 0.58, 0, 0.1, 0.085, 0.15), lit, { shadow: false }).add(shape((x, y, z) => Math.max(Math.abs(x - 0.26) - 0.22, Math.abs(y - 0.78 + 0.6 * z * z) - 0.022, Math.abs(z) - 0.24), [0.26, 0.77, 0], 0.34), red);
  cars.add(together(...[0.46, 0.7, 0.94].map((x) => wheels(x, 0.085)), wheels(0.22, 0.06)), red);
  cars.add(box(0.7, 0.16, 0.175, 0.3, 0.014, 0.012), kit.mat("metal"));
  cars.add(sphere(1.12, 0.46, 0, 0.055), kit.mat("lit2"), { shadow: false });
  for (const [k, colour] of [[0, red], [1, red]] as const) {
    const x = -0.44 - k * 0.92;
    cars.add(box(x, 0.42, 0, 0.42, 0.21, 0.19, 0.03), (X, y, z) => {
      const window = Math.abs(fract((X - x) / 0.2) - 0.5) < 0.3 && y > 0.4 && y < 0.55 && Math.abs(X - x) < 0.36 && Math.abs(z) > 0.16;
      if (window) return lit;
      return y > 0.36 && y < 0.39 ? kit.mat("brass") : y > 0.56 ? { mat: kit.mat("wall"), tone: 0.95 } : { mat: colour, tone: 0.95 };
    });
    cars.add(shape((X, y, z) => Math.max(Math.abs(X - x) - 0.44, Math.abs(y - 0.68 + 0.9 * z * z) - 0.022, Math.abs(z) - 0.215) * 0.9, [x, 0.66, 0], 0.5), { mat: iron, tone: 1.3 });
    cars.add(together(wheels(x - 0.25, 0.06), wheels(x + 0.25, 0.06), box(x + 0.46, 0.2, 0, 0.05, 0.02, 0.03)), iron);
  }
  scene.put(cars, [-0.35, 0, RAIL], { part: train });
  // The light from its windows on the ground, and a halo around its lamp.
  for (const x of [-1.7, -0.8]) scene.lamp([x, 0.45, RAIL + 0.42], { reach: 0.7, power: 0.75 });
  scene.lamp([0.9, 0.46, RAIL], { reach: 0.9, power: 1.1, group: 1, halo: 0.5 });
  // Steam from the funnel stands over the place the train waits at, and goes when it goes.
  const steam = kit.mat("steam", { surface: "snow", gain: 0.9, grain: 0.1, soft: true });
  for (let i = 0; i < 60; i++) scene.disc({ at: [0.57 - (i / 60) ** 2 * 0.75 + kit.between(-0.04, 0.04) * (1 + i / 20), 0.85 + (i / 60) * 0.95, RAIL + kit.between(-0.05, 0.05) * (1 + i / 20)], faces: [-0.2, 0.5, 0.8], r: 0.04 + (i / 60) * 0.07, mat: steam, part: train, light: [0.95, 0.8, 0.12, 0] });

  // ── the platform and its station ──
  scene.add(box(-1.05, 0.08, -0.36, 1.55, 0.13, 0.42, 0.02), (x, y, z, _nx, ny) => (ny > 0.5 ? { mat: z > -0.02 ? kit.mat("trim") : stone, tone: (z > -0.02 ? 1 : 1.12) + 0.08 * noise(x * 6, 1, z * 6) } : kit.masonry("brick", stone)(x + z, y, x, y, z)));
  const station: Vec3 = [-1.35, 0.2, -0.62];
  scene.put(kit.house({ w: 0.78, d: 0.32, h: 0.66, roof: 0.42, eave: 0.2, walls: "planks", wallMat: kit.mat("wall"), beamMat: kit.mat("roof"), door: 0.02, windows: [["front", -0.42, 0.36, 0.15, 0.13], ["front", 0.44, 0.36, 0.15, 0.13], ["right", 0, 0.36, 0.1, 0.12]], chimney: { x: -0.52, z: -0.06 } }), station);
  // A clock that shows the time.
  const clock: Vec3 = [-0.18, 0.95, -0.2];
  scene.add(together(pole([clock[0], 0.2, clock[2]], [clock[0], 0.86, clock[2]], 0.024), upright(clock[0], clock[1], clock[2], 0.135, 0.03)), iron);
  for (const s of [-1, 1]) scene.add(shape((x, y, z) => Math.max(flat(x - clock[0], y - clock[1]) - 0.115, Math.abs(z - clock[2] - s * 0.034) - 0.012), clock, 0.14), { mat: white, tone: 1.15 }, { shadow: false });
  for (const [hand, long] of [["hour", 0.06], ["minute", 0.09]] as const) {
    const part = scene.part({ pivot: [clock[0], clock[1], clock[2]], axis: [0, 0, 1], hand });
    for (let i = 0; i < 5; i++) scene.disc({ at: [clock[0], clock[1] + (long * i) / 4, clock[2] + 0.055], faces: [0, 0, 1], r: 0.013, mat: kit.mat("black"), part, light: [0.2, 0.2, 0, 0] });
  }
  scene.put(kit.bench(0.24), [-0.65, 0.2, -0.45]);
  const waits = scene.part({ pivot: [-2.2, 0.2, -0.2], axis: [0, 1, 0] });
  scene.put(person(kit, { coat: "metal", legs: "dark", hat: "cap", hatMat: "cloth", wave: true }), [-2.2, 0.21, -0.2], { yaw: 0.35, part: waits, looks: 0.9 });
  scene.put(new Thing().add(box(0, 0.075, 0, 0.1, 0.075, 0.05, 0.015), kit.mat("brass")).add(box(0, 0.17, 0, 0.03, 0.02, 0.012), dark), [-1.98, 0.21, -0.16], { yaw: 0.2 });
  scene.put(kit.lampPost(0.62, { post: "iron" }), [-2.42, 0.2, -0.32]);
  scene.put(kit.lampPost(0.62, { post: "iron" }), [0.3, 0.2, -0.32]);

  // ── the signal ──
  const mast: Vec3 = [0.72, 0, 1.02];
  scene.add(together(pole([mast[0], -0.05, mast[2]], [mast[0], 1.15, mast[2]], 0.026), sphere(mast[0], 1.18, mast[2], 0.035)), white);
  const arm = scene.part({ pivot: [mast[0], 1.02, mast[2] + 0.04], axis: [0, 0, 1] });
  scene.add(box(mast[0] - 0.2, 1.02, mast[2] + 0.045, 0.2, 0.045, 0.012, 0.005), (x) => (Math.abs(x - mast[0] + 0.3) < 0.025 ? white : red), { part: arm });
  scene.add(sphere(mast[0] + 0.05, 0.92, mast[2] + 0.05, 0.04), kit.mat("lit2"), { shadow: false });

  // ── trees, a pond of flowers, hills behind ──
  for (const [x, z, h, r] of [[-2.7, -1.45, 1.35, 0.45], [-2.05, -1.65, 1.1, 0.4], [-0.1, -1.6, 1.4, 0.48], [0.62, -1.35, 0.95, 0.36], [2.35, -0.75, 0.95, 0.36], [2.75, 1.35, 1.0, 0.38], [1.75, -1.3, 0.9, 0.34], [-2.75, 1.55, 0.85, 0.34], [-0.95, 1.65, 0.6, 0.26]]) scene.put(kit.pine(h, r), [x, rise(x, z) - 0.03, z]);
  scene.put(kit.bush(0.17, "leaf", { dots: "bloom" }), [-1.9, 0, 1.4]);
  scene.put(kit.bush(0.13, "leaf"), [-1.6, 0, 1.55]);
  scene.put(kit.fence([[-3, 0, 1.12], [-2.45, 0, 1.12], [-1.9, 0, 1.12], [-1.35, 0, 1.12], [-0.8, 0, 1.12], [-0.25, 0, 1.12], [0.3, 0, 1.12]]), [0, 0, 0]);
  kit.tufts(420, [3.05, 1.9], rise, (x, z) => Math.abs(z - RAIL) > 0.5 && !(z < 0.1 && z > -0.95 && x < 0.55), { flowers: ["bloom", "white"], often: 0.1 });
  kit.fireflies(9, [2.4, 0.4], [0.3, 0.8]);

  // ── a deer in the meadow ──
  const deerAt: Vec3 = [1.42, 0.02, 1.62];
  const deer = scene.part({ pivot: deerAt });
  const hide = kit.mat("hide", { surface: "wood", gain: 1.45, glow: 0.2, grain: 0.1 });
  scene.put(
    beast(kit, { coat: hide, long: 0.19, wide: 0.075, deep: 0.085, legs: 0.2, neck: [0.06, 0.15], head: 0.07, ears: "up", tail: "short", thick: 0.02, paint: (x, y, z) => ({ mat: noise(x * 30, y * 30, z * 30) > 0.42 && y > 0.3 ? white : hide, tone: 1 }) }).add(
      together(...[-1, 1].flatMap((s) => [capsule([s * 0.025, 0.55, 0.2], [s * 0.09, 0.68, 0.17], 0.011), capsule([s * 0.065, 0.63, 0.18], [s * 0.05, 0.71, 0.22], 0.009)])),
      kit.mat("wall")
    ),
    deerAt,
    { yaw: -Math.PI / 2, part: deer, looks: 0.8 }
  );

  const embers = scene.burst({ at: [0.57, 0.8, RAIL], count: 90, mat: [kit.mat("ember"), kit.mat("fire")], r: 0.026, speed: 2, gravity: 0.7, seconds: 2.1, spread: 0.42, wide: 0.04, light: [1, 1, 0, 0] });
  const whistle = scene.burst({ at: [-0.02, 0.88, RAIL], count: 70, mat: steam, r: 0.05, speed: 1.9, gravity: 0.5, seconds: 1.1, spread: 0.16, wide: 0.02, way: [0.15, 1, 0.1], light: [1, 0.9, 0.2, 0] });
  const lights = scene.burst({ at: [0.1, 0.2, 1.62], count: 60, mat: kit.mat("glow"), r: 0.02, speed: 0.62, gravity: -0.12, seconds: 4, spread: 1.3, wide: 0.75, light: [1, 1, 0, 0] });
  const puff = scene.burst({ at: [0.57, 0.82, RAIL], count: 60, mat: steam, r: 0.075, speed: 1.2, gravity: -0.5, seconds: 2.2, spread: 0.45 });
  const side = scene.burst({ at: [0.4, 0.16, RAIL + 0.2], count: 50, mat: steam, r: 0.055, speed: 0.95, gravity: -0.35, seconds: 1.8, spread: 0.7, way: [0, 0.2, 1] });
  // The engine lets off steam when somebody comes near.
  scene.parts[train].near = { reach: 0.62, at: [0.45, 0.4, RAIL], throws: { bursts: [side], by: [0, 0, 0] }, move: [0.012, 0, 0] };
  scene.spot("Send the train off", [-0.4, 0.42, RAIL], 0.9, act.burst(puff), act.burst(side), act.go(train, 13, { move: [5.4, 0, 0], after: 0.7 }), act.burst(puff, 13.4));
  scene.spot("Blow the train's whistle", [-0.05, 0.72, RAIL + 0.1], 0.26, act.burst(whistle), act.burst(whistle, 0.85), act.swing(train, 1.6, { move: [0.012, 0.006, 0] }));
  scene.spot("Stoke the engine's fire", [0.57, 0.68, RAIL], 0.26, act.burst(embers), act.burst(puff, 0.2), act.lamps(1), act.lamps(1, 0.5));
  scene.spot("Make the deer leap", [deerAt[0], 0.32, deerAt[2]], 0.36, ...roundTrip(deer, 6.4, [-1.85, 0, 0.06]), act.hop(deer, 1.2, 0.42), act.hop(deer, 1.2, 0.42, { after: 1.2 }), act.hop(deer, 1.2, 0.42, { after: 4 }), act.hop(deer, 1.2, 0.42, { after: 5.2 }));
  scene.spot("Stir up the fireflies", [-0.1, 0.12, 1.68], 0.5, act.burst(lights));
  scene.spot("Change the signal", [mast[0], 0.95, mast[2]], 0.32, act.flip(arm, 0.7, { turn: 0.75 }), act.lamps(1));
  scene.spot("Switch the station's lights", [station[0], 0.6, station[2] + 0.3], 0.5, act.lamps(0));
  scene.spot("Wave to the passenger", [-2.2, 0.45, -0.2], 0.24, act.spin(waits, 1.2, 1), act.hop(waits, 0.7, 0.16));
  return scene;
}

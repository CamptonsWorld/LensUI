import { beast, burstOf, lathe, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, ellipsoid, flat, noise, pole, ring, shape, step, together, type Vec3 } from "../shapes";

export function blossomShrine(): Scene {
  const scene = new Scene("blossom-shrine", "Blossom shrine", { rock: "#6E7288", grass: "#7FA65A", wall: "#F0E4D6", roof: "#4C5674", wood: "#7A4A3A", water: "#5FA9C8", light: "#FFD08A", pine: "#5B7F4E", cloth: "#D93B3B", bloom: "#F9A8C6", metal: "#8C8FA0", snow: "#FFF1F6" });
  scene.about = "A red gate, stone steps and two trees in bloom over a pond. Petals fall all the time.";
  scene.words = "japan japanese cherry sakura spring temple torii pink carp fish";
  scene.view = { yaw: 0.4, pitch: 0.34, distance: 17, target: [0, 0.6, 0] };
  scene.light = "dusk";
  scene.sky = skyLike("soft-peach-mist", { stops: ["#3B1F4A", "#8A4A84", "#EE8AA0", "#FFC0A6", "#FFE9DA"], brightness: 0.96 });
  const kit = new Kit(scene, 53);
  const [red, stone, roof, dark, brass, wood] = [kit.mat("cloth"), kit.mat("stone"), kit.mat("roof"), kit.mat("dark"), kit.mat("brass"), kit.mat("wood")];

  const pond = (x: number, z: number) => flat((x - 1.35) / 1.2, z - 1.05) - 0.72 + 0.12 * noise(x * 2, 3, z * 2);
  const hill = (x: number, z: number) => {
    const rise = 0.56 * step(0.75, -0.35, z + 0.5 * Math.max(0, Math.abs(x + 0.35) - 0.9) - 0.25 * noise(x * 1.3, 2, z * 1.3));
    return rise - 0.14 * step(0.14, -0.06, pond(x, z));
  };
  const { ground, edge } = kit.island({
    r: 3,
    seed: 14,
    deep: 2.1,
    hill,
    paint: (x, z) => {
      const way = Math.abs(x + 0.35) < 0.3 && z > 0.6;
      if (way) return { mat: stone, tone: 1.02 + 0.12 * Math.sign(Math.sin(z * 15)) * 0.5 };
      const fallen = noise(x * 3, 7, z * 3) > 0.28 && noise(x * 13, 1, z * 13) > 0.1;
      return fallen ? { mat: kit.mat("bloom"), tone: 0.95 } : null;
    },
  });
  const on = (x: number, z: number, up = 0): Vec3 => [x, ground(x, z) + up, z];
  kit.pool(pond, -0.06, [1.35, 1.05], 1.1);
  for (const [x, z, r] of [[0.62, 0.62, 0.15], [0.5, 1.2, 0.13], [0.95, 1.7, 0.16], [1.7, 1.75, 0.18], [2.15, 1.35, 0.15], [2.1, 0.65, 0.17], [1.35, 0.42, 0.12]]) scene.put(kit.boulder(r, x * 9, { moss: "leaf" }), on(x, z));
  for (const [x, z] of [[1.15, 1.32], [1.75, 0.85], [1.62, 1.25]]) scene.add(cylinder(x, -0.03, z, 0.095, 0.01), { mat: kit.mat("pine"), tone: 1.25 });
  scene.put(new Thing().add(ellipsoid(0, 0.03, 0, 0.045, 0.04, 0.045), kit.mat("bloom")), [1.75, -0.02, 0.85]);

  // ── stone steps up to the terrace ──
  for (let i = 0; i < 6; i++) scene.add(box(-0.35, (0.1 * (i + 1)) / 2 - 0.02, 0.62 - i * 0.19, 0.42, (0.1 * (i + 1)) / 2, 0.1, 0.012), (x, _y, _z, _nx, ny) => ({ mat: stone, tone: (ny > 0.5 ? 1.12 : 0.8) + 0.07 * noise(x * 7, i, 0) }));

  // ── the gate ──
  const gate: Vec3 = [-0.35, 0, 1.35];
  const arch = new Thing();
  for (const side of [-1, 1]) {
    arch.add(pole([side * 0.56, 0, 0], [side * 0.5, 1.42, 0], 0.075, 0.062), red);
    arch.add(cylinder(side * 0.56, 0.05, 0, 0.1, 0.07, 0.02), dark);
  }
  arch.add(box(0, 1.16, 0, 0.74, 0.05, 0.045, 0.01), red);
  arch.add(box(0, 1.3, 0, 0.06, 0.1, 0.035), kit.mat("brass"));
  arch.add(shape((x, y, z) => Math.max(Math.abs(y - 1.46 - 0.11 * (x / 0.9) ** 2) - 0.05, Math.abs(x) - 0.9 - (y - 1.46) * 0.35, Math.abs(z) - 0.075), [0, 1.5, 0], 1.02), (_x, y) => (y > 1.485 + 0.11 * (_x / 0.9) ** 2 ? dark : red));
  scene.put(arch, gate);

  // ── the shrine ──
  const top = 0.56;
  const hall: Vec3 = [-0.35, top - 0.02, -1.15];
  const shrine = new Thing();
  shrine.add(box(0, 0.08, 0, 0.86, 0.09, 0.62, 0.02), stone);
  shrine.add(box(0, 0.48, -0.05, 0.62, 0.33, 0.4, 0.01), (x, y, z, nx) => {
    const u = Math.abs(nx) > 0.6 ? z : x;
    if (y > 0.74 || y < 0.21) return red;
    // Paper screens, lit from behind.
    const bar = Math.abs(((u / 0.115) % 1) - (u < 0 ? -0.5 : 0.5)) > 0.4 || Math.abs((((y - 0.2) / 0.135) % 1) - 0.5) > 0.42;
    return bar ? dark : { mat: kit.mat("lit"), tone: 1 };
  });
  for (const x of [-0.76, -0.26, 0.26, 0.76]) shrine.add(pole([x, 0.1, 0.5], [x, 0.84, 0.5], 0.042), red);
  // A roof that lifts at its corners.
  const lift = (x: number, z: number) => 0.13 * (Math.max(0, Math.abs(x) / 1.05) ** 4 + Math.max(0, Math.abs(z) / 0.85) ** 4);
  const slope = (x: number, z: number) => Math.min(1.5, 0.82 + 0.62 * Math.pow(Math.max(0, 1 - Math.abs(z) / 0.88), 1.5) + lift(x, z));
  shrine.add(
    shape((x, y, z) => Math.max(Math.abs(y - slope(x, z)) - 0.045, Math.abs(x) - 1.02 + 0.22 * Math.max(0, y - 1.05), Math.abs(z) - 0.86) * 0.62, [0, 1.12, 0], 1.45),
    (x, _y, z, _nx, ny) => (ny < 0 ? { mat: wood, tone: 0.9 } : { mat: roof, tone: Math.abs((((x + 9) / 0.095) % 1) - 0.5) > 0.33 ? 0.72 : 1.08 - 0.12 * Math.abs(z) })
  );
  shrine.add(together(capsule([-0.8, 1.47, 0], [0.8, 1.47, 0], 0.05)), roof);
  for (const side of [-1, 1]) shrine.add(together(pole([side * 0.72, 1.44, 0.03], [side * 0.88, 1.78, 0.03], 0.022), pole([side * 0.72, 1.44, -0.03], [side * 0.88, 1.78, -0.03], 0.022)), brass);
  shrine.lamp([0, 0.5, 0.62], { reach: 1.15, power: 1.1, halo: 0.3 }).lamp([0.85, 0.5, 0], { reach: 0.8, power: 0.7 });
  scene.put(shrine, hall);

  // ── the bell in its own frame ──
  const frame: Vec3 = on(1.35, -0.9);
  scene.put(
    new Thing()
      .add(together(...[-0.32, 0.32].flatMap((x) => [pole([x, -0.05, -0.2], [x * 0.9, 0.92, -0.16], 0.036), pole([x, -0.05, 0.2], [x * 0.9, 0.92, 0.16], 0.036)]), box(0, 0.9, 0, 0.38, 0.03, 0.03)), red)
      .add(shape((x, y, z) => Math.max(Math.abs(y - 0.94 - 0.26 * Math.max(0, 1 - Math.abs(z) / 0.4)) - 0.03, Math.abs(z) - 0.38, Math.abs(x) - 0.48) * 0.7, [0, 1.05, 0], 0.66), roof),
    frame
  );
  const bell = scene.part({ pivot: [frame[0], frame[1] + 0.9, frame[2]], axis: [1, 0, 0] });
  scene.put(new Thing().add(pole([0, 0.8, 0], [0, 0.9, 0], 0.014), dark).add(lathe([0, 0, 0], [[0.42, 0.17], [0.48, 0.155], [0.68, 0.13], [0.78, 0.07], [0.81, 0.02]]), (_x, y) => ({ mat: brass, tone: Math.abs(y - 0.5) < 0.02 || Math.abs(y - 0.7) < 0.015 ? 0.7 : 1.05 })), frame, { part: bell });

  // ── stone lanterns, trees, bamboo ──
  const lantern = () =>
    new Thing()
      .add(cylinder(0, 0.03, 0, 0.12, 0.045, 0.015), stone)
      .add(pole([0, 0, 0], [0, 0.3, 0], 0.05, 0.042), stone)
      .add(cylinder(0, 0.32, 0, 0.1, 0.022, 0.01), stone)
      .add(box(0, 0.4, 0, 0.062, 0.062, 0.062, 0.01), kit.mat("lit2"), { shadow: false })
      .add(lathe([0, 0, 0], [[0.455, 0.15], [0.5, 0.1], [0.56, 0.03], [0.6, 0.02]]), stone)
      .lamp([0, 0.4, 0], { reach: 0.95, power: 1.3, halo: 0.4, group: 1 });
  for (const [x, z] of [[-1.05, 0.95], [0.3, 0.95], [-1.05, -0.42], [0.42, -0.42]]) scene.put(lantern(), on(x, z));
  const boughs = scene.part({ pivot: on(-2.05, 0.05), axis: [1, 0, 0.4] });
  scene.put(kit.tree(1.75, 0.95, { mat: "bloom", with: "white", bark: "dark", lean: 0.22 }), on(-2.05, 0.05), { part: boughs });
  scene.put(kit.tree(2.05, 1, { mat: "bloom", with: "white", bark: "dark", lean: -0.2 }), on(2.05, -1.55));
  scene.put(kit.tree(1.15, 0.52, { mat: "bloom", with: "white", bark: "dark" }), on(-1.75, -1.75));
  scene.put(kit.bush(0.24, "leaf", { dots: "bloom" }), on(-1.75, 1.45));
  scene.put(kit.bush(0.18, "leaf"), on(-2.35, 1.05));
  kit.tufts(380, [2.9, 2.9], ground, (x, z) => flat(x, z) < edge(x, z) - 0.1 && pond(x, z) > 0.12 && Math.abs(x + 0.35) > 0.5 && !(z < -0.4 && Math.abs(x + 0.35) < 1.1), { flowers: ["bloom", "white"], often: 0.12 });
  kit.falling(300, [2.9, 2.9], (x, z) => ground(x, z), ["bloom", "white", "bloom"], { height: 3.6, wind: 1.1, sway: 0.17, times: 2, r: 0.027, inside: (x, z) => flat(x, z) < edge(x, z) });

  // ── koi ──
  const koi = scene.part({ pivot: [1.35, 0, 1.05], turns: 1 });
  for (const [a, r] of [[0, 0.42], [2.3, 0.5], [4.4, 0.36]]) scene.put(kit.fish(0.26, a ? "snow" : "cloth", "snow", { stripes: "cloth", deep: 0.24 }), [1.35 + Math.sin(a) * r, -0.035, 1.05 + Math.cos(a) * r * 0.8], { yaw: a + Math.PI / 2, part: koi });
  const jumper: Vec3 = [1.3, -0.3, 1.15];
  const leap = scene.part({ pivot: jumper, axis: [0, 0, 1] });
  scene.put(kit.fish(0.3, "cloth", "snow", { stripes: "snow", deep: 0.28 }), jumper, { yaw: -Math.PI / 2, part: leap });

  // ── a white fox, a lantern for the sky, someone sweeping the path ──
  const den = on(-1.28, 1.62);
  const fox = scene.part({ pivot: den });
  const fur = kit.mat("fur", { surface: "snow", gain: 1, glow: 0.3, grain: 0.05 });
  scene.put(beast(kit, { coat: fur, long: 0.15, wide: 0.075, deep: 0.075, legs: 0.13, neck: [0.02, 0.08], head: 0.075, ears: "up", tail: "bushy", thick: 0.02 }).add(ring(0, 0.27, 0.13, 0.05, 0.022), red), den, { yaw: 0.75, size: 1.2, part: fox, looks: 1 });
  const wisp = kit.mat("fox fire", { surface: "water", gain: 1.5, glow: 1, soft: true });
  const wisps = burstOf(
    scene,
    { speed: 0.42, gravity: -0.22, seconds: 4 },
    Array.from({ length: 9 }, (_, i) => (i / 9) * Math.PI * 2).flatMap((a) =>
      Array.from({ length: 16 }, () => {
        const u = kit.rnd();
        return { at: [den[0] + Math.sin(a) * 0.42 + kit.between(-0.045, 0.045) * (1 - u), den[1] + 0.32 + u * 0.17, den[2] + Math.cos(a) * 0.42 + kit.between(-0.045, 0.045) * (1 - u)] as Vec3, faces: [Math.sin(a), 0.5, Math.cos(a)] as Vec3, r: 0.045 * (1.15 - 0.7 * u), mat: wisp, start: 0.3 * (a / 6.3), light: [1, 1, 0, 0] as [number, number, number, number] };
      })
    )
  );
  const keeper = on(0.55, 2.12);
  scene.put(person(kit, { coat: "metal", legs: "white", hat: "straw", hatMat: "sand", wave: true }), keeper, { yaw: -0.2, looks: 0.8 });
  const glow = kit.mat("sky lantern", { surface: "light", gain: 1.05, glow: 0.8, soft: true });
  const lampAt: Vec3 = [keeper[0] + 0.1, keeper[1] + 0.52, keeper[2] + 0.02];
  // It goes wherever somebody points, as slowly as a lantern does.
  const drifts = scene.follower({ home: lampAt, from: [-2.3, lampAt[1], 2.1], to: [2.3, 3.1, 2.15], speed: 0.85, strolls: 20 });
  const float = scene.part({ pivot: lampAt, swing: 0.05, beats: 3, axis: [0, 0, 1], with: { who: drifts } });
  scene.put(new Thing().add(lathe([0, 0, 0], [[0, 0.075], [0.16, 0.125], [0.24, 0.1], [0.27, 0.03]]), (_x, y) => ({ mat: glow, tone: y < 0.02 ? 0.55 : 1.05 - 0.9 * y }), { shadow: false }).lamp([0, 0.13, 0], { reach: 0.8, power: 0.3, halo: 0.5 }), lampAt, { part: float });
  const sweeper = on(-0.42, 2.42);
  const monk = scene.part({ pivot: sweeper, swing: 0.1, beats: 4 });
  scene.put(person(kit, { coat: kit.mat("robe", { surface: "light", gain: 0.72, grain: 0.1 }), legs: "sand", hat: "none" }), sweeper, { yaw: -0.5, part: monk, looks: 0.6 });
  scene.add(together(pole([sweeper[0] - 0.08, sweeper[1] + 0.34, sweeper[2] + 0.14], [sweeper[0] - 0.24, sweeper[1] + 0.06, sweeper[2] + 0.3], 0.013)), wood, { part: monk });
  scene.add(capsule([sweeper[0] - 0.235, sweeper[1] + 0.07, sweeper[2] + 0.295], [sweeper[0] - 0.29, sweeper[1] + 0.015, sweeper[2] + 0.35], 0.035), kit.mat("sand"), { part: monk });
  const swept = scene.burst({ at: [sweeper[0] - 0.3, sweeper[1] + 0.05, sweeper[2] + 0.3], count: 80, mat: [kit.mat("bloom"), kit.mat("white"), kit.mat("bloom")], r: 0.028, speed: 1.3, gravity: 1.3, seconds: 2.2, spread: 0.7, wide: 0.12, way: [-0.7, 1, 0.35] });

  const splash = scene.burst({ at: [1.3, -0.02, 1.15], count: 46, mat: [kit.mat("splash"), kit.mat("foam")], r: 0.024, speed: 1.35, gravity: 4, seconds: 1.1, spread: 0.6, wide: 0.08 });
  const shower = scene.burst({ at: [-1.95, 1.5, 0.15], count: 170, mat: [kit.mat("bloom"), kit.mat("white")], r: 0.03, speed: 1, gravity: 0.85, seconds: 3.2, spread: 1, wide: 0.6, up: 0.4 });
  scene.spot("Ring the bell", [frame[0], frame[1] + 0.65, frame[2]], 0.4, act.swing(bell, 5, { turn: 0.5 }));
  scene.spot("Shake the blossom", [-1.95, 1.35, 0.05], 0.8, act.swing(boughs, 1.8, { turn: 0.07 }), act.burst(shower, 0.1));
  scene.spot("Call the koi", [1.35, -0.02, 1.05], 0.6, act.burst(splash), act.hop(leap, 1, 0.75, { turn: 0.5 }), act.burst(splash, 0.95), act.spin(koi, 4, 1));
  scene.spot("Make the fox do magic", [den[0], den[1] + 0.22, den[2]], 0.34, act.spin(fox, 1.5, 1, { move: [0, 0.3, 0] }), act.burst(wisps, 0.35));
  scene.spot("Let the sky lantern fly", { who: drifts, at: [lampAt[0], lampAt[1] + 0.1, lampAt[2]] }, 0.32, act.go(float, 9, { move: [0.55, 2.1, -0.5] }));
  scene.spot("Sweep up the petals", [sweeper[0], sweeper[1] + 0.25, sweeper[2]], 0.32, act.swing(monk, 2.2, { turn: 0.8 }), act.burst(swept, 0.12), act.burst(swept, 1.15));
  scene.spot("Switch the stone lanterns", [-0.35, 0.35, 0.95], 0.85, act.lamps(1));
  scene.spot("Switch the shrine's lights", [hall[0], hall[1] + 0.5, hall[2] + 0.4], 0.6, act.lamps(0));
  return scene;
}

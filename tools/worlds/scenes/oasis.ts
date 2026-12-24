/** Oasis: a camp between the dunes, two camels, a pool with palms, and a brass lamp somebody should rub. */
import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, lathe, person, tent } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, step, tipped, together, uneven, without, type Vec3 } from "../shapes";

export function oasis(): Scene {
  const scene = new Scene("oasis", "Oasis", { rock: "#B07A5C", grass: "#6E9E4A", wall: "#F0C182", roof: "#D9824A", wood: "#8A5638", water: "#2FB0B4", light: "#FFCE5C", pine: "#3F7F5C", cloth: "#C93F56", bloom: "#B57BE8", metal: "#8792B0", snow: "#FFF3DE" });
  scene.view = { yaw: 0.42, pitch: 0.34, distance: 17, target: [0, 0.6, 0] };
  scene.light = "dusk";
  scene.key = [-0.55, 0.42, 0.55];
  scene.lampColour = "#FFB04E";
  scene.sky = skyLike("light-dawn-line", { stops: ["#1B2050", "#5B4A8E", "#C97A86", "#F7B071", "#FFE3A8"], brightness: 1 });
  const kit = new Kit(scene, 307);
  const [sand, brass, blue, red, white] = [kit.mat("sand", { gain: 1.42 }), kit.mat("brass"), kit.mat("blue", { surface: "water", gain: 0.8 }), kit.mat("cloth"), kit.mat("white")];

  // ── dunes: a soft climb on one side of each crest and a steep fall on the other ──
  const POOL: [number, number] = [1.05, 0.55];
  const pool = (x: number, z: number) => flat((x - POOL[0]) * 0.85, z - POOL[1]) - 0.62 - 0.09 * noise(x * 2, 4, z * 2);
  const crest = (x: number, z: number, long: number, shift: number) => {
    const f = fract((x * 0.5 + z * 0.8 + 0.42 * noise(x * 0.55, shift, z * 0.55)) / long + shift);
    return f < 0.72 ? step(0, 0.72, f) : 1 - step(0.72, 1, f);
  };
  const camp = (x: number, z: number) => step(0.95, 1.9, flat((x + 0.35) * 0.62, z - 0.72)) * step(0.1, 0.9, pool(x, z));
  const hill = (x: number, z: number) => {
    const back = step(0.2, -1.9, z);
    const dune = (0.3 + 0.62 * back) * crest(x, z, 2.3, 0.35) + 0.08 * crest(x, z, 0.9, 0.1);
    const low = 0.05 * noise(x * 1.2, 1, z * 1.2);
    return low + dune * camp(x, z) + 0.22 * back - 0.3 * step(0.12, -0.3, pool(x, z));
  };
  kit.slab({
    w: 2.85,
    d: 2.15,
    deep: 0.72,
    fine: 0.66,
    hill,
    paint: (x, z) => {
      const p = pool(x, z);
      const green = 0.3 + 0.18 * noise(x * 3, 1, z * 3);
      if (p < green && p > -0.05) return { mat: kit.mat("grass"), tone: 0.86 + 0.2 * noise(x * 5, 0, z * 5) };
      return { mat: sand, tone: 0.95 + 0.1 * Math.sin((x * 0.6 + z * 1.6 + 0.35 * noise(x * 1.8, 6, z * 1.8)) * 21) * camp(x, z) + 0.06 * noise(x * 3, 2, z * 3) };
    },
    side: (x, y, z, below) => ({ mat: below < 0.2 ? sand : kit.mat("rock"), tone: 0.8 + 0.12 * Math.sin((y + 0.05 * noise(x * 2, 0, z * 2)) * 26) + 0.08 * noise(x * 4, y * 8, z * 4) }),
  });
  kit.pool((x, z) => pool(x, z) + 0.03, -0.1, POOL, 0.95);
  for (const [x, z, h, yaw] of [[1.95, 0.05, 1.45, 0.4], [2.1, 0.5, 1.05, -0.5], [1.1, -0.42, 1.25, 1.9], [2.25, 1.25, 0.85, -0.3]]) scene.put(kit.palm(h, { lean: 0.38 }), [x, hill(x, z) - 0.03, z], { yaw });
  for (const [x, z, r] of [[0.4, 0.72, 0.1], [1.5, -0.12, 0.15], [1.8, 1.02, 0.11]]) scene.put(kit.bush(r, "leaf", { dots: "bloom", dotCount: 8 }), [x, hill(x, z) - 0.02, z]);
  kit.tufts(420, [2.2, 1.6], hill, (x, z) => pool(x, z) > 0.02 && pool(x, z) < 0.32, { mat: "leaf", tall: 1.6, flowers: ["white"], often: 0.08 });

  // ── the tent, its carpet and its lamp ──
  const camped: Vec3 = [-1.25, hill(-1.25, 0.12), 0.12];
  const home = tent(kit, 0.72, 0.62, 0.98, "cloth", { stripe: "white" });
  home.add(box(0.05, 0.012, 0.85, 0.5, 0.014, 0.42), (x, _y, z) => {
    const [u, v] = [Math.abs(x - 0.05) / 0.5, Math.abs(z - 0.85) / 0.42];
    if (Math.max(u, v) > 0.88) return brass;
    if (Math.max(u, v) > 0.76) return red;
    return fract(u * 2.5 + v * 2.5) < 0.5 ? kit.mat("bloom") : blue;
  });
  home.lamp([0, 0.5, 0.1], { reach: 1, power: 1.3 }).lamp([0, 0.45, 0.72], { reach: 0.7, power: 0.7 });
  home.add(sphere(0, 0.62, 0.3, 0.055), kit.mat("lit"), { shadow: false }).add(pole([0, 0.68, 0.3], [0, 0.9, 0.3], 0.008), kit.mat("dark"));
  for (const [x, z, mat, yaw] of [[-0.42, 0.5, "bloom", 0.3], [0.4, 0.42, "roof", -0.4], [-0.38, 0.12, "cloth", 1.0]] as const) home.with(new Thing().add(ellipsoid(0, 0.075, 0, 0.14, 0.075, 0.1), kit.mat(mat)), [x, 0, z], yaw);
  scene.put(home, camped, { yaw: 0.45 });
  // The ropes that hold it.
  for (const side of [-1, 1]) scene.put(new Thing().add(together(pole([side * 0.5, 0.62, 0.4], [side * 1.02, 0, 0.62], 0.008), pole([side * 0.5, 0.62, -0.4], [side * 1.02, 0, -0.6], 0.008)), white), camped, { yaw: 0.45 });

  // ── the lamp on the carpet, and who lives in it ──
  const spotAt: Vec3 = [camped[0] + 0.62, camped[1] + 0.03, camped[2] + 0.95];
  const pot = scene.part({ pivot: spotAt, axis: [0, 0, 1] });
  scene.put(
    new Thing()
      .add(together(lathe([0, 0, 0], [[0, 0.07], [0.02, 0.05], [0.05, 0.1], [0.09, 0.105], [0.13, 0.05], [0.16, 0.03], [0.2, 0.012]]), pole([0.08, 0.09, 0], [0.24, 0.15, 0], 0.03, 0.012), tipped(ring(-0.13, 0.1, 0, 0.05, 0.014), [-0.13, 0.1, 0], [1, 0, 0], Math.PI / 2)), (_x, y) => ({ mat: brass, tone: 1.15 + 0.3 * y })),
    spotAt,
    { size: 1.45, yaw: 0.2, part: pot }
  );
  const UP = 1.35;
  const genie = scene.part({ pivot: spotAt, axis: [0, 1, 0], shown: [0, UP, 0] });
  const skin = kit.mat("genie", { surface: "bloom", gain: 1.15, glow: 0.28, grain: 0.05 });
  scene.put(
    new Thing()
      .add(melted(0.07, ellipsoid(0, 0.42, 0, 0.17, 0.14, 0.11), ellipsoid(0, 0.24, 0, 0.1, 0.12, 0.08), pole([0, 0.18, 0], [0.05, 0.0, 0.02], 0.075, 0.03), capsule([0.05, 0.02, 0.02], [-0.03, -0.12, 0], 0.024), capsule([-0.17, 0.46, 0], [-0.26, 0.34, 0.08], 0.045), capsule([-0.26, 0.34, 0.08], [-0.02, 0.37, 0.15], 0.036), capsule([0.17, 0.46, 0], [0.26, 0.33, 0.08], 0.045), capsule([0.26, 0.33, 0.08], [0.02, 0.35, 0.16], 0.036)), skin)
      .add(sphere(0, 0.63, 0.01, 0.092), skin)
      .add(together(ellipsoid(0, 0.7, -0.01, 0.1, 0.05, 0.1), sphere(0, 0.76, -0.01, 0.035)), white)
      .add(together(sphere(0, 0.71, 0.085, 0.022), ring(0, 0.27, 0, 0.09, 0.018)), brass)
      .add(together(sphere(-0.034, 0.645, 0.084, 0.013), sphere(0.034, 0.645, 0.084, 0.013), ellipsoid(0, 0.57, 0.075, 0.03, 0.03, 0.025)), kit.mat("black"), { shadow: false }),
    [spotAt[0], spotAt[1] - UP + 0.62, spotAt[2]],
    { yaw: 0.4, size: 1.05, part: genie }
  );
  const puff = kit.mat("magic", { surface: "bloom", gain: 1.2, glow: 0.55, soft: true });
  const smoke = scene.burst({ at: [spotAt[0] + 0.1, spotAt[1] + 0.25, spotAt[2]], count: 150, mat: [puff, puff, kit.mat("glow")], r: 0.075, speed: 1.15, gravity: -0.1, seconds: 1.9, spread: 0.75, wide: 0.1, light: [1, 1, 0, 0] });
  const glitter = scene.burst({ at: [spotAt[0], spotAt[1] + 1.1, spotAt[2]], count: 90, mat: [kit.mat("glow"), brass], r: 0.024, speed: 0.95, gravity: 0.7, seconds: 1.7, ball: true, wide: 0.12, light: [1, 1, 0, 0] });

  // ── the camels and the one who leads them ──
  const camel = (sits: boolean): Thing => {
    const t = beast(kit, { coat: "roof", long: 0.27, wide: 0.115, deep: 0.13, legs: sits ? 0.03 : 0.34, neck: [0.16, 0.24], head: 0.09, tail: "long", thick: 0.034, ears: "up", paint: (x, y, z) => ({ mat: kit.mat("roof"), tone: 1.02 + 0.1 * noise(x * 9, y * 9, z * 9) }) });
    const back = (sits ? 0.03 : 0.34) + 0.13;
    return t
      .add(uneven(ellipsoid(0, back + 0.15, -0.02, 0.085, 0.13, 0.1), 0.02, 14), { mat: kit.mat("roof"), tone: 0.86 })
      .add(shape((x, y, z) => Math.max(Math.abs(ellipsoid(0, back, 0, 0.125, 0.14, 0.27).dist(x, y, z)) - 0.012, Math.abs(z + 0.02) - 0.15, back - 0.04 - y), [0, back, 0], 0.3), (_x, y, z) => (y < back + 0.0 ? brass : fract(z / 0.075) < 0.5 ? red : blue));
  };
  const stroll = scene.part({ pivot: [0.3, 0.3, -0.35], axis: [0, 1, 0], swing: 0.05, move: [0.03, 0, 0], beats: 2 });
  scene.put(camel(false), [0.32, hill(0.32, -0.35), -0.35], { yaw: 1.2, size: 1.4, part: stroll });
  scene.put(camel(true), [-0.12, hill(-0.12, 0.42) - 0.02, 0.42], { yaw: 0.75, size: 1.25 });
  scene.put(person(kit, { coat: "white", legs: "wood", hat: "hood", hatMat: "white" }), [-0.28, hill(-0.28, 1.62), 1.62], { yaw: 2.7, size: 1.15 });
  scene.put(person(kit, { coat: "bloom", legs: "wood", hat: "hood", hatMat: "bloom", sits: true }), [0.42, hill(0.42, 1.6) - 0.02, 1.6], { yaw: -2.6, size: 1.15 });
  const fire: Vec3 = [0.08, hill(0.08, 1.28), 1.28];
  scene.put(kit.campfire(), fire, { size: 0.9 });
  const flare = scene.burst({ at: [fire[0], fire[1] + 0.2, fire[2]], count: 70, mat: [kit.mat("ember"), kit.mat("fire")], r: 0.032, speed: 1.5, gravity: 0.5, seconds: 1.4, spread: 0.4, wide: 0.06, light: [1, 1, 0, 1] });

  // ── what the sand has left of a temple ──
  const ruin = kit.mat("stone", { surface: "wall", gain: 0.92, grain: 0.1 });
  const block = (x: number, y: number, z: number) => ({ mat: ruin, tone: fract((y + 5) / 0.19) < 0.1 ? 0.7 : 0.92 + 0.1 * noise(x * 6, y * 6, z * 6) });
  const [gx, gz] = [-1.35, -1.45];
  scene.put(
    new Thing()
      .add(uneven(without(box(0, 0.7, 0, 0.62, 0.95, 0.17, 0.015), box(0, 0.3, 0, 0.3, 0.62, 0.3), sphere(0, 0.92, 0, 0.3), box(0.66, 1.62, 0, 0.35, 0.3, 0.3)), 0.03, 8, 2), block)
      .add(uneven(box(1.05, 0.35, 0.1, 0.14, 0.6, 0.14, 0.02), 0.03, 8, 5), block)
      .add(uneven(tipped(box(1.6, 0.1, 0.45, 0.42, 0.13, 0.13, 0.02), [1.6, 0.1, 0.45], [0, 0, 1], 0.22), 0.03, 8, 7), block),
    [gx, hill(gx, gz) - 0.3, gz],
    { yaw: 0.3 }
  );
  for (let i = 0; i < 90; i++) scene.disc({ at: [kit.between(-2.7, 2.6), kit.between(0.5, 1.3), kit.between(-2, -0.9)], faces: [0, 1, 0], r: kit.between(0.012, 0.02), mat: kit.mat("dust", { surface: "wall", gain: 1.1, soft: true }), moves: DISC.firefly, start: kit.rnd(), light: [0.9, 0.9, 0, 0] });

  scene.spot("Rub the lamp", [spotAt[0], spotAt[1] + 0.18, spotAt[2]], 0.34, act.swing(pot, 0.8, { turn: 0.35 }), act.burst(smoke, 0.35), act.go(genie, 7, { move: [0, UP, 0], after: 0.55 }), act.burst(glitter, 1.5));
  scene.spot("Pet the camel", [0.4, hill(0.32, -0.35) + 0.7, -0.35], 0.5, act.hop(stroll, 0.9, 0.12, { turn: 0.15 }));
  scene.spot("Stir the fire", [fire[0], fire[1] + 0.2, fire[2]], 0.3, act.burst(flare));
  scene.spot("Switch the tent's light", [camped[0], camped[1] + 0.6, camped[2] + 0.2], 0.5, act.lamps(0));
  return scene;
}

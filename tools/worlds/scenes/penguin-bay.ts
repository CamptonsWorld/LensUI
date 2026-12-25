import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { chick } from "../animals";
import { cloud, flag } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { capsule, clamp, cone, ellipsoid, facets, flat, fract, melted, noise, pole, ring, shape, sphere, step, tipped, together, without, type Vec3 } from "../shapes";

export function penguinBay(): Scene {
  const scene = new Scene("penguin-bay", "Penguin bay", { rock: "#34435F", grass: "#5FA8A0", wall: "#D9E8F2", roof: "#E8743C", wood: "#8A5E48", water: "#2F93C4", light: "#FFB648", pine: "#2B5C7E", cloth: "#E5484D", bloom: "#F7B0B8", metal: "#8CC4E8", snow: "#F6FBFF" });
  scene.about = "A cold bright day on the ice, with a slide, an igloo and penguins everywhere.";
  scene.words = "winter snow ocean arctic antarctic polar iceberg fishing";
  scene.view = { yaw: 0.4, pitch: 0.36, distance: 17, target: [0, 0.45, 0] };
  scene.light = "day";
  scene.sky = skyLike("soft-lagoon", { stops: ["#1B6FA6", "#4FA9D6", "#A5DAEE", "#DDF2F9", "#FFFDF6"], brightness: 1 });
  scene.air.wave = 0.028;
  const kit = new Kit(scene, 211);
  const [snow, ice, ink, white, beak, blue] = [kit.mat("snow", { gain: 1.42 }), kit.mat("berg", { surface: "metal", gain: 1.1, grain: 0.06 }), kit.mat("ink", { surface: "rock", gain: 0.72, grain: 0.06 }), kit.mat("white"), kit.mat("beak", { surface: "roof", gain: 1.1, grain: 0.04 }), kit.mat("deep ice", { surface: "water", gain: 1.25, grain: 0.08 })];

  // ── a floe to stand on, and the berg behind it with a slide down its side ──
  const outline = (x: number, z: number) => {
    const a = Math.atan2(z, x);
    return flat(x * 0.92, z * 1.12) - (2.25 + 0.2 * Math.sin(a * 3 + 0.6) + 0.13 * Math.sin(a * 7 + 2) + 0.08 * Math.sin(a * 12));
  };
  const run = (z: number) => 0.55 + 0.35 * Math.sin((z + 1.3) * 1.35);
  const slide = (x: number, z: number) => (z < -1.35 || z > 1.95 ? 9 : Math.abs(x - run(z)) - 0.23);
  const slope = (z: number) => 1.5 * clamp((0.75 - z) / 2.1, 0, 1) ** 1.35;
  const floor = (x: number, z: number) => 0.2 + 0.045 * noise(x * 1.7, 1, z * 1.7);
  const hill = (x: number, z: number) => Math.max(floor(x, z), slide(x, z) < 0.24 ? 0.2 + slope(z) + 0.08 * step(0.0, 0.08, slide(x, z)) - 0.35 * step(0.09, 0.24, slide(x, z)) - 0.16 * step(1.5, 2.0, z) : 0);
  const berg = together(facets(-1.05, 0.3, -1.05, 1.15, 26, 5, 1.35), facets(0.5, 0.05, -1.35, 0.95, 22, 9, 1.5), facets(-1.9, 0.15, -0.35, 0.55, 18, 12, 1.1), facets(1.55, 0.1, -0.95, 0.5, 18, 21, 1.2));
  const strata = (x: number, y: number, z: number) => 0.9 + 0.16 * Math.sin(y * 15 + x * 1.4 + 1.5 * noise(x * 1.3, y * 2, z * 1.3)) + 0.1 * noise(x * 5, y * 3, z * 5);
  scene.add(
    shape((x, y, z) => Math.max((y - hill(x, z)) * 0.55, outline(x, z) * 0.8 + 0.1 * noise(x * 3, y * 4, z * 3) * step(0.2, 0, y), -0.55 - y), [0, 0.3, 0], 3),
    (x, y, z, _nx, ny) => {
      if (slide(x, z) < 0.015 && ny > 0.3 && z < 1.98) return { mat: blue, tone: 1.12 + 0.12 * Math.sin(z * 9 + x * 3) };
      if (ny > 0.4 && y > 0.1) return { mat: snow, tone: 0.95 + 0.07 * noise(x * 3, 0, z * 3) };
      return { mat: ice, tone: strata(x, y, z) };
    }
  );
  scene.add(shape((x, y, z) => Math.max(berg.dist(x, y, z), -0.3 - y, -(slide(x, z) + 0.02) * (y > 0.2 + slope(z) - 0.03 ? 1 : 0)), berg.centre, berg.reach), (x, y, z, _nx, ny) => (ny > 0.52 ? { mat: snow, tone: 0.98 } : { mat: ice, tone: strata(x, y, z) }));

  kit.sea({ w: 2.95, d: 2.95, round: true, deep: 0.6, shore: (x, z) => outline(x, z) });
  for (const [x, z, r, s] of [[-2.35, 1.35, 0.2, 3], [2.5, 0.75, 0.22, 7], [2.2, 1.6, 0.13, 4], [-1.55, 2.3, 0.13, 8], [-2.65, 0.2, 0.14, 15]]) scene.add(facets(x, 0.02, z, r, 14, s, 0.8), (_x, _y, _z, _nx, ny) => (ny > 0.55 ? snow : { mat: ice, tone: 1.05 }), { moves: DISC.wave });

  // ── penguins ──
  const penguin = (o: { small?: boolean; scarf?: "cloth" | "leaf" } = {}): Thing => {
    const t = new Thing();
    const down = kit.mat("down", { surface: "metal", gain: 0.72, grain: 0.1 });
    const coat = o.small ? down : ink;
    t.add(melted(0.03, ellipsoid(0, 0.155, 0, 0.085, 0.14, 0.078), sphere(0, 0.305, 0.008, 0.062)), (x, y, z) => {
      const front = y < 0.27 ? z > 0.012 && Math.abs(x) < 0.062 : z > 0.036 && Math.abs(Math.abs(x) - 0.03) < 0.024 && y < 0.33;
      return front ? white : coat;
    });
    t.add(tipped(cone(0, 0.3, 0.085, 0.02, 0.003, 0.03), [0, 0.3, 0.085], [1, 0, 0], Math.PI / 2), beak);
    for (const side of [-1, 1]) {
      t.add(tipped(ellipsoid(side * 0.1, 0.17, 0, 0.014, 0.085, 0.036), [side * 0.085, 0.24, 0], [0, 0, 1], side * 0.38), coat);
      t.add(ellipsoid(side * 0.038, 0.012, 0.035, 0.03, 0.014, 0.05), beak);
      t.add(sphere(side * 0.033, 0.322, 0.056, 0.011), kit.mat("black"), { shadow: false });
    }
    if (!o.small) t.add(ellipsoid(0, 0.25, 0.062, 0.035, 0.02, 0.014), kit.mat("brass"), { shadow: false });
    if (o.scarf) t.add(together(ring(0, 0.248, 0.005, 0.062, 0.022), capsule([0.04, 0.24, 0.07], [0.055, 0.15, 0.09], 0.018)), kit.mat(o.scarf));
    return t;
  };
  const at = (x: number, z: number): Vec3 => [x, hill(x, z), z];
  const waddles = [0, 0.33, 0.66].map((start) => scene.part({ pivot: [0, 0.2, 0], axis: [0, 0, 1], swing: 0.09, beats: 14, start }));
  // Each group rocks around its own feet, so every waddling penguin needs a part of its own.
  const [first, second, third] = waddles;
  const homes: [number, Vec3, number][] = [[first, at(-1.45, 0.95), 0.5], [second, at(-0.72, 1.4), 0.9], [third, at(1.35, 0.95), -0.3]];
  for (const [part, p, yaw] of homes) {
    scene.parts[part].pivot = p;
    scene.put(penguin({ scarf: part === first ? "cloth" : undefined }), p, { yaw, part, size: 1.15, looks: 1 });
  }
  for (const [x, z, yaw, small] of [[-1.72, 0.5, 0.9, 0], [-1.22, 1.22, 0.6, 1], [-1.72, 1.12, 0.2, 1], [1.8, 0.45, 0.2, 0], [1.62, 1.18, 0.6, 1]]) scene.put(penguin({ small: !!small }), at(x, z), { yaw, size: small ? 0.72 : 1.1, looks: 1 });

  // One waits at the top of the slide, one is on its belly half way.
  const rider = scene.part({ pivot: [run(-1.15), 1.45, -1.15], axis: [1, 0, 0] });
  const top: Vec3 = [run(-1.1), 0.2 + slope(-1.1), -1.1];
  scene.put(penguin({ scarf: "leaf" }), top, { yaw: 0.35, part: rider, size: 1.1 });

  // ── the igloo ──
  const home: Vec3 = [-0.72, 0.16, 0.12];
  const dome = without(together(sphere(0, 0, 0, 0.46), shape((x, y, z) => Math.max(flat(x, y) - 0.2, Math.abs(z - 0.42) - 0.16), [0, 0, 0.42], 0.28)), shape((x, y, z) => Math.max(flat(x, y) - 0.135, Math.abs(z - 0.45) - 0.32), [0, 0, 0.45], 0.38));
  scene.put(
    new Thing()
      .add(shape((x, y, z) => Math.max(dome.dist(x, y, z), -y - 0.05), [0, 0.2, 0.1], 0.75), (x, y, z, nx, _ny, nz) => {
        const inside = x * nx + z * nz < -0.05 && z > 0.3;
        const row = Math.floor(y / 0.1);
        const along = Math.atan2(x, z) * 2.2 + (row & 1) * 0.5;
        return inside ? kit.mat("lit") : { mat: snow, tone: fract(y / 0.1) < 0.14 || fract(along) < 0.08 ? 0.74 : 0.93 + 0.08 * shadeOf(Math.floor(along), row) };
      })
      .add(shape((x, y, z) => Math.max(flat(x, y) - 0.13, Math.abs(z - 0.28) - 0.02, -y), [0, 0, 0.28], 0.15), kit.mat("lit"), { shadow: false })
      .lamp([0, 0.13, 0.75], { reach: 0.6, power: 0.9, halo: 0.25 }),
    home,
    { yaw: 0.5, size: 1.18 }
  );
  scene.put(flag(kit, 0.75, ["cloth", "white"], { w: 0.34, tall: 0.2 }), [-1.12, 1.78, -1.0]);

  // ── fishing from the edge of the ice ──
  const [fx, fy, fz] = at(-1.0, 1.62);
  scene.put(penguin(), [fx, fy, fz], { yaw: -0.6, size: 1.12, looks: 0.8 });
  const [grip, tip]: Vec3[] = [[fx - 0.1, fy + 0.2, fz + 0.12], [-1.62, 0.92, 2.22]];
  const rod = scene.part({ pivot: grip, axis: [1, 0, 1], swing: 0.03, beats: 6 });
  scene.add(pole(grip, tip, 0.015), kit.mat("wood"), { part: rod, shadow: false });
  for (let i = 0; i < 38; i++) scene.disc({ at: [tip[0], tip[1] - i * 0.0225, tip[2]], faces: [0, 0.2, 1], r: 0.007, mat: ink, part: rod });
  scene.add(ellipsoid(tip[0], 0.05, tip[2], 0.045, 0.05, 0.045), (_x, y) => (y > 0.055 ? kit.mat("cloth") : white), { part: rod, shadow: false });
  const catches = scene.part({ pivot: [tip[0] + 0.16, -0.3, tip[2]], axis: [0, 0, 1], shown: [0, 0.8, 0] });
  scene.put(kit.fish(0.34, "roof", "brass"), [tip[0] + 0.16, -0.32, tip[2]], { yaw: 1.3, part: catches });

  // ── a hole in the ice, and a seal that looks out of it ──
  const pond: Vec3 = [-0.42, 0.19, 1.05];
  scene.add(shape((x, y, z) => Math.max(flat(x - pond[0], z - pond[2]) - 0.19 - 0.02 * noise(x * 8, 1, z * 8), Math.abs(y - floor(x, z)) - 0.012), pond, 0.28), blue, { shadow: false });
  for (let i = 0; i < 30; i++) scene.disc({ at: [pond[0] + Math.cos(i * 0.2095) * 0.21, floor(pond[0], pond[2]) + 0.012, pond[2] + Math.sin(i * 0.2095) * 0.21], faces: [0, 1, 0], r: 0.03, mat: white });
  const fur = kit.mat("seal", { surface: "wall", gain: 0.62, grain: 0.1 });
  const seal = scene.part({ pivot: pond, axis: [1, 0, 0], swing: 0.06, move: [0, 0.022, 0], beats: 3, shown: [0, 0.3, 0], near: { reach: 0.5, at: [pond[0], pond[1] + 0.12, pond[2]], move: [0, 0.13, 0], stays: 1 } });
  scene.put(
    new Thing()
      .add(melted(0.05, sphere(0, 0.13, 0, 0.115), ellipsoid(0, -0.06, -0.02, 0.13, 0.16, 0.12)), (x, y, z) => ({ mat: fur, tone: 1 + 0.12 * noise(x * 14, y * 14, z * 14) }))
      .add(together(sphere(-0.03, 0.105, 0.095, 0.04), sphere(0.03, 0.105, 0.095, 0.04)), white)
      .add(together(sphere(-0.055, 0.165, 0.085, 0.02), sphere(0.055, 0.165, 0.085, 0.02), sphere(0, 0.135, 0.128, 0.018)), kit.mat("black"), { shadow: false }),
    [pond[0], pond[1] + 0.03, pond[2]],
    { yaw: 0.3, part: seal, size: 1.15, looks: 1 }
  );

  // ── the whale ──
  const whale = scene.part({ pivot: [0.75, 0, 2.5], axis: [0, 0, 1], swing: 0.035, move: [0, 0.03, 0], beats: 3 });
  const back = kit.mat("whale", { surface: "pine", gain: 0.95, grain: 0.06 });
  const big = new Thing()
    .add(melted(0.06, ellipsoid(0, 0.02, 0, 0.27, 0.27, 0.6), ellipsoid(0, 0.0, -0.62, 0.11, 0.11, 0.34)), (x, y, z) => (y < 0.06 ? { mat: white, tone: fract(x / 0.05) < 0.3 ? 0.72 : 0.92 } : { mat: back, tone: 0.95 + 0.1 * noise(x * 6, y * 6, z * 4) }))
    // The tail turns to the eye, so its two halves can be told from there.
    .add(melted(0.03, capsule([0, 0.02, -0.86], [0, 0.32, -1.0], 0.05), ...[-1, 1].map((side) => tipped(ellipsoid(0, 0.4, -1.0 + side * 0.17, 0.035, 0.075, 0.19), [0, 0.36, -1.0], [1, 0, 0], side * 0.42))), back)
    .add(together(sphere(-0.215, 0.1, 0.36, 0.024), sphere(0.215, 0.1, 0.36, 0.024)), kit.mat("black"), { shadow: false });
  scene.put(big, [0.95, 0.02, 2.42], { yaw: 1.85, part: whale });
  kit.surf([0.95, 2.42], 0.4, 0, 46);

  // ── an egg between the seal and the slide, a snowball, a cloud over the berg ──
  const EGG = at(0.06, 0.56);
  const [egg, hatched] = [scene.part({ pivot: [EGG[0], EGG[1] + 0.16, EGG[2]], axis: [0, 0, 1], swing: 0.1, beats: 34, near: { reach: 0.4, wakes: true } }), scene.part({ pivot: EGG, axis: [0, 1, 0], shown: [0, 0.2, 0] })];
  const speckled = kit.mat("egg", { surface: "light", gain: 1.2, glow: 0.2, grain: 0.04 });
  /** Where the shell breaks: up and down all around. */
  const crack = (x: number, z: number) => 0.16 + 0.022 * Math.sin(Math.atan2(z, x) * 7);
  const eggShell = ellipsoid(0, 0.16, 0, 0.125, 0.165, 0.125);
  const spots = (x: number, y: number, z: number) => (noise(x * 16, y * 16, z * 16) > 0.42 ? beak : speckled);
  for (let i = 0; i < 11; i++) scene.put(kit.boulder(0.055, i + 3, { mat: "stone" }), [EGG[0] + Math.cos(i * 0.571) * 0.16, EGG[1] + 0.01, EGG[2] + Math.sin(i * 0.571) * 0.15]);
  scene.put(new Thing().add(shape((x, y, z) => Math.max(eggShell.dist(x, y, z), (y - crack(x, z)) * 0.7), eggShell.centre, eggShell.reach), spots), EGG);
  scene.put(new Thing().add(shape((x, y, z) => Math.max(eggShell.dist(x, y, z), (crack(x, z) + 0.006 - y) * 0.7), eggShell.centre, eggShell.reach), spots), EGG, { part: egg });
  scene.put(chick(kit, kit.mat("fluff", { surface: "metal", gain: 1.25, glow: 0.45, grain: 0.08 }), beak), [EGG[0], EGG[1] + 0.03, EGG[2]], { yaw: 0.4, size: 1.05, part: hatched });

  const PILE = at(-1.1, 0.84);
  const thrown = kit.mat("snowball", { surface: "snow", gain: 1.2, glow: 0.4, grain: 0.03 });
  for (const [x, z] of [[-0.08, -0.05], [0.08, -0.04], [0, 0.09]]) scene.add(sphere(PILE[0] + x, PILE[1] + 0.07, PILE[2] + z, 0.085), thrown);
  const [FROM, TO]: Vec3[] = [[PILE[0], PILE[1] + 0.19, PILE[2]], [1.3, 0.44, 0.98]];
  const ball = scene.part({ pivot: FROM, axis: [0, 0, 1] });
  scene.add(sphere(...FROM, 0.085), thrown, { part: ball });
  const SKY: Vec3 = [1.72, 2.2, -0.75];
  const overhead = scene.part({ pivot: SKY, move: [0.05, 0.03, 0], beats: 2 });
  scene.put(cloud(kit, 0.95, 4), SKY, { part: overhead });

  const spout = scene.burst({ at: [1.05, 0.3, 2.4], count: 130, mat: [white, kit.mat("splash")], r: 0.045, speed: 2.3, gravity: 3.6, seconds: 1.5, spread: 0.32, wide: 0.02 });
  const crash = scene.burst({ at: [0.95, 0.05, 2.5], count: 170, mat: [white, kit.mat("splash")], r: 0.05, speed: 2.0, gravity: 3.8, seconds: 1.4, spread: 1.0, wide: 0.6 });
  const splash = scene.burst({ at: [run(2.0), 0.05, 2.25], count: 80, mat: [white, kit.mat("splash")], r: 0.04, speed: 1.5, gravity: 3.4, seconds: 1.1, spread: 0.75, wide: 0.1 });
  const plop = scene.burst({ at: [tip[0] + 0.1, 0.05, tip[2]], count: 46, mat: [white, kit.mat("splash")], r: 0.035, speed: 1.2, gravity: 3.4, seconds: 0.9, spread: 0.7, wide: 0.08 });
  const spill = scene.burst({ at: [pond[0], pond[1] + 0.06, pond[2]], count: 46, mat: [white, kit.mat("splash")], r: 0.035, speed: 1.2, gravity: 3.6, seconds: 0.9, spread: 0.8, wide: 0.14 });
  const puff = scene.burst({ at: [home[0], home[1] + 0.45, home[2]], count: 60, mat: snow, r: 0.04, speed: 1.3, gravity: 2.4, seconds: 1.2, spread: 1.1, wide: 0.12 });
  const hit = scene.burst({ at: [TO[0] - 0.06, TO[1], TO[2] + 0.06], count: 80, mat: snow, r: 0.036, speed: 1.2, gravity: 2.6, seconds: 1.1, spread: 1.1, wide: 0.05, light: [1, 1, 0, 0] });
  const flakes = scene.burst({ at: [SKY[0], SKY[1] + 0.02, SKY[2]], count: 240, mat: white, r: 0.027, speed: 0.55, gravity: 0.42, seconds: 2.2, spread: 0.24, wide: 0.42, way: [0, -1, 0], light: [1, 1, 0, 0] });
  // Down the slide on its belly: straight to the sea, but bent to the right and down as the slide is. Then back up the same way.
  const bends = [0, 3.25].map((after) => act.bow(rider, 1.75, [0.36, 0, 0], after)).concat([0.3, 3.63].map((after) => act.bow(rider, 1.07, [0, -0.35, 0], after)));
  // The whale blows when somebody points at it.
  scene.parts[whale].near = { reach: 0.9, at: [1.0, 0.2, 2.4], throws: { bursts: [spout], by: [0, 0, 0] }, move: [0, 0.05, 0] };
  scene.spot("Slide down the ice", [top[0], top[1] + 0.2, top[2]], 0.45, act.go(rider, 5, { move: [run(2.0) - top[0], -1.52, 3.25], turn: 1.35 }), ...bends, act.burst(splash, 1.55));
  scene.spot("Make the whale jump", [1.0, 0.15, 2.4], 0.6, act.burst(spout), act.hop(whale, 1.7, 0.85, { turn: 0.55, after: 0.7 }), act.burst(crash, 0.75), act.burst(crash, 2.2));
  scene.spot("Catch a fish", [tip[0], 0.3, tip[2]], 0.4, act.swing(rod, 1.4, { turn: -0.55 }), act.burst(plop), act.hop(catches, 1.2, 1.35, { turn: 2.6 }), act.burst(plop, 1.1));
  scene.spot("Say hello to the seal", [pond[0], pond[1] + 0.2, pond[2]], 0.26, act.hop(seal, 0.8, 0.34), act.burst(spill, 0.1), act.swing(seal, 1.4, { turn: 0.3, after: 0.8 }));
  scene.spot("Tap the igloo", [home[0], home[1] + 0.25, home[2]], 0.42, act.burst(puff), act.lamps(0), ...waddles.map((part, i) => act.hop(part, 0.7, 0.26, { after: i * 0.12 })));
  const THROW = 2.6;
  scene.spot("Throw a snowball", [FROM[0], FROM[1] - 0.04, FROM[2]], 0.26, act.swing(first, 0.9, { turn: -0.4 }), act.go(ball, THROW, { move: [TO[0] - FROM[0], TO[1] - FROM[1], TO[2] - FROM[2]], after: 0.15 }), act.bow(ball, THROW * 0.38, [0, 1.15, 0], 0.15), act.bow(ball, THROW * 0.38, [0, -0.62, 0], 0.15 + THROW * 0.62), act.burst(hit, 0.15 + THROW * 0.35), act.swing(third, 1.8, { turn: -0.75, after: 0.15 + THROW * 0.35 }));
  scene.spot("Hatch the egg", [EGG[0], EGG[1] + 0.16, EGG[2]], 0.24, act.swing(egg, 0.9, { turn: 0.16 }), act.go(egg, 4.6, { move: [-0.02, 0.24, -0.02], turn: 0.35, after: 0.7 }), act.go(hatched, 4.6, { move: [0, 0.19, 0], after: 0.7 }), act.spin(hatched, 1.5, 1, { after: 2.3 }));
  scene.spot("Make the penguins dance", [1.42, 0.45, 0.9], 0.34, ...waddles.flatMap((part, i) => [0, 0.7, 1.4, 2.1].map((t, k) => act.hop(part, 0.6, 0.16, { turn: k & 1 ? -0.5 : 0.5, after: t + i * 0.1 }))));
  scene.spot("Let the cloud snow", [SKY[0], SKY[1] + 0.12, SKY[2]], 0.42, act.swing(overhead, 2.6, { move: [0.1, 0, 0] }), ...[0, 0.6, 1.2, 1.8].map((t) => act.burst(flakes, t)));
  return scene;
}

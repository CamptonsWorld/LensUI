import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { leaning } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { capsule, cone, ellipsoid, facets, flat, fract, melted, noise, shape, sphere, step, tipped, together, type Vec3 } from "../shapes";
import { flies } from "../wings";

export function dinoValley(): Scene {
  const scene = new Scene("dino-valley", "Dinosaur valley", { rock: "#8C7F73", grass: "#7DB04A", wall: "#EADFBE", roof: "#D9783C", wood: "#7C5A40", water: "#3EB6C9", light: "#FFD25E", pine: "#2F7D5C", cloth: "#D8574A", bloom: "#F2A0B4", metal: "#6F8FA8", snow: "#F6FAF0" });
  scene.about = "A pterosaur glides to your pointer, a brachiosaurus turns to look, and an egg is about to hatch.";
  scene.words = "dinosaurs prehistoric jurassic rex jungle animals";
  scene.view = { yaw: 0.4, pitch: 0.32, distance: 17, target: [0, 0.75, 0] };
  scene.light = "day";
  scene.sky = skyLike("soft-lagoon", { stops: ["#2E7F9E", "#62B7BE", "#B4DDC4", "#F3EBC2", "#FFF8E4"], brightness: 1 });
  scene.air.fall = [0.34, 2.05, 7];
  const kit = new Kit(scene, 401);
  const [rock, grass, foam] = [kit.mat("rock", { gain: 1.15 }), kit.mat("grass", { gain: 1.12 }), kit.mat("white")];

  // ── a valley with a cliff behind it and a stream through it ──
  const stream = (x: number, z: number) => {
    const mid = 1.15 - 0.55 * step(-1.2, 1.2, z) + 0.28 * Math.sin(z * 1.9);
    return z < -1.5 ? 9 : Math.abs(x - mid) - (0.2 + 0.24 * step(-1.0, -1.45, z));
  };
  const edge = (x: number) => -1.5 - 0.2 * noise(x * 1.1, 4, 1) + 0.28 * step(0.4, 2.2, Math.abs(x - 1.1));
  const TOP = 2.05;
  const low = (x: number, z: number) => 0.09 * noise(x * 1.1, 2, z * 1.1) + 0.24 * step(-0.6, -2.4, x) - 0.24 * step(0.12, -0.12, stream(x, z));
  const hill = (x: number, z: number) => (z < edge(x) ? TOP : low(x, z));
  kit.slab({
    w: 2.9,
    d: 2.25,
    deep: 0.72,
    fine: 0.75,
    hill: low,
    paint: (x, z) => {
      if (stream(x, z) < 0.1) return { mat: kit.mat("sand"), tone: 0.82 };
      return { mat: grass, tone: 0.92 + 0.24 * noise(x * 1.7, 0, z * 1.7) + 0.08 * noise(x * 7, 1, z * 7) };
    },
    side: (x, y, z, below) => (below > 0.5 ? { mat: rock, tone: 0.86 + 0.16 * Math.sin(y * 13 + noise(x * 2, 1, z * 2)) + 0.06 * noise(x * 5, y * 5, z * 5) } : below < 0.08 ? grass : { mat: kit.mat("soil"), tone: 1 + 0.2 * noise(x * 5, y * 7, z * 5) }),
  });
  scene.add(
    shape((x, y, z) => { const ledge = 0.1 * noise(x * 2.1, y * 2.6, 7) + 0.05 * noise(x * 5, y * 6, 3); return Math.max(z - edge(x) - ledge * step(TOP, TOP - 0.3, y), y - TOP - 0.05 * noise(x * 2, 1, z * 2), Math.abs(x) - 2.9, -2.25 - z, -0.3 - y) * 0.8; }, [0, 0.9, -1.8], 3.2),
    (x, y, z, _nx, ny) => (ny > 0.55 && y > TOP - 0.15 ? { mat: grass, tone: 0.95 + 0.2 * noise(x * 3, 0, z * 3) } : { mat: rock, tone: 0.95 + 0.16 * Math.sin(y * 13 + noise(x * 2, 1, z * 2)) + 0.08 * noise(x * 5, y * 5, z * 5) })
  );
  for (const [x, y, z, r, s] of [[-0.35, 0.8, -1.62, 0.62, 3], [-1.7, 0.55, -1.7, 0.8, 7], [2.35, 0.6, -1.6, 0.75, 11], [-2.55, 0.2, -1.05, 0.4, 5]]) scene.add(facets(x, y, z, r, 20, s, 1.7), (X, Y, Z, _nx, ny) => (ny > 0.7 ? { mat: grass, tone: 0.95 } : { mat: rock, tone: 0.9 + 0.14 * Math.sin(Y * 13 + noise(X * 2, 1, Z * 2)) }));
  kit.pool((x, z) => Math.max(stream(x, z) + 0.02, z - 2.24), -0.12, [0.9, 0.35], 2.4);
  // The fall itself.
  const FALL: Vec3 = [1.14, TOP + 0.03, edge(1.14) + 0.12];
  for (let i = 0; i < 620; i++) scene.disc({ at: [FALL[0] + kit.between(-0.24, 0.24), FALL[1] + kit.between(-0.04, 0.02), FALL[2] + kit.between(-0.03, 0.05)], faces: [0, 0.2, 1], r: kit.between(0.03, 0.05), mat: i % 3 ? kit.mat("splash") : foam, moves: DISC.fall, start: kit.rnd(), light: [1, 0.85, 0, 0] });
  for (let i = 0; i < 90; i++) scene.disc({ at: [FALL[0] + kit.between(-0.36, 0.36), -0.08 + kit.between(0, 0.12), FALL[2] + 0.36 + kit.between(-0.15, 0.2)], faces: [0, 1, 0], r: kit.between(0.04, 0.08), mat: kit.mat("mist"), moves: DISC.steam, start: kit.rnd(), light: [1, 0.9, 0, 0] });

  // ── plants from a long time ago ──
  const fern = (r: number): Thing => {
    const t = new Thing();
    const leaf = kit.mat("leaf");
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283 + kit.rnd() * 0.4;
      const [cx, cz] = [Math.cos(a), Math.sin(a)];
      for (let k = 1; k <= 13; k++) {
        const u = k / 13;
        const wide = 0.24 * r * Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.05));
        const y = r * (1.05 * u - 0.95 * u * u) + 0.02;
        for (const side of [-1, 0, 1]) t.disc({ at: [cx * u * r - cz * side * wide, y - Math.abs(side) * 0.02, cz * u * r + cx * side * wide], faces: [cx * 0.3 - cz * side * 0.4, 0.9, cz * 0.3 + cx * side * 0.4], r: r * 0.085, mat: leaf, moves: DISC.sway, start: 0.1 + 0.4 * u, tone: 0.8 + 0.4 * u });
      }
    }
    return t;
  };
  const here = (x: number, z: number): Vec3 => [x, hill(x, z) - 0.02, z];
  for (const [x, z, r] of [[-2.35, 1.75, 0.42], [-1.05, 1.9, 0.34], [1.85, 1.65, 0.4], [2.4, 0.95, 0.45], [2.55, -0.3, 0.38], [-2.5, 0.35, 0.36], [0.05, -0.65, 0.34], [1.85, -0.7, 0.36], [-0.25, 1.75, 0.24]]) scene.put(fern(r), here(x, z));
  for (const [x, z, h, yaw] of [[-2.25, 0.95, 1.5, 0.5], [2.35, 0.35, 1.75, 2.6], [-0.95, -0.75, 1.55, 1.4]]) scene.put(kit.palm(h, { lean: 0.2, fronds: 11, nuts: false }), here(x, z), { yaw });
  for (const [x, z, h, r] of [[-1.55, 2.14, 1.1, 0.4], [-0.6, -1.95, 0.9, 0.42], [2.2, -1.95, 0.8, 0.4]]) scene.put(kit.tree(h, r, { mat: "pine", with: "leaf" }), [x, hill(x, z) - 0.02, z]);
  kit.tufts(520, [2.8, 2.15], hill, (x, z) => stream(x, z) > 0.12 && z > edge(x) + 0.12 && flat(x + 0.5, z - 1.62) > 0.62, { tall: 1.7, flowers: ["bloom", "brass"], often: 0.1 });

  // ── the long neck. Its head is a part of its own, so it can reach down ──
  const skin = kit.mat("long neck", { surface: "metal", gain: 1.12, grain: 0.1 });
  const belly = kit.mat("belly", { surface: "wall", gain: 0.9, grain: 0.08 });
  const spots = (x: number, y: number, z: number) => ({ mat: skin, tone: noise(x * 5, y * 5, z * 5) > 0.34 ? 0.72 : 1 });
  const big: Vec3 = [-0.95, hill(-0.95, 0.35), 0.35];
  const [cos, sin] = [Math.cos(1.25), Math.sin(1.25)];
  const neck = scene.part({ pivot: [big[0] + 0.5 * sin, big[1] + 1.05, big[2] + 0.5 * cos], axis: [cos, 0, -sin], swing: 0.06, beats: 2, watch: { front: [sin, 0, cos], most: 0.45, upright: true } });
  const body = melted(0.12, ellipsoid(0, 0.82, 0, 0.33, 0.36, 0.55), ellipsoid(0, 0.8, -0.45, 0.24, 0.25, 0.34), capsule([0, 0.72, -0.7], [0.05, 0.5, -1.12], 0.115), capsule([0.05, 0.5, -1.12], [0.2, 0.42, -1.45], 0.06), capsule([0.2, 0.42, -1.45], [0.42, 0.5, -1.68], 0.03), ...[-1, 1].flatMap((x) => [-0.36, 0.36].map((z) => capsule([x * 0.2, 0.62, z], [x * 0.22, 0.05, z], 0.105))));
  scene.put(new Thing().add(body, (x, y, z, _nx, ny) => (ny < -0.45 && y > 0.4 ? belly : spots(x, y, z))), big, { yaw: 1.25, size: 1.12 });
  const long = melted(0.1, capsule([0, 0.95, 0.42], [0, 1.35, 0.72], 0.15), capsule([0, 1.35, 0.72], [0, 1.85, 0.86], 0.1), capsule([0, 1.85, 0.86], [0, 2.16, 0.96], 0.085), ellipsoid(0, 2.22, 1.06, 0.095, 0.085, 0.16), ellipsoid(0, 2.19, 1.18, 0.07, 0.05, 0.09));
  scene.put(
    new Thing()
      .add(long, (x, y, z, _nx, ny) => (ny < -0.35 && y < 2.1 ? belly : spots(x, y, z)))
      .add(together(sphere(-0.075, 2.26, 1.08, 0.02), sphere(0.075, 2.26, 1.08, 0.02), sphere(-0.025, 2.215, 1.262, 0.01), sphere(0.025, 2.215, 1.262, 0.01)), kit.mat("black"), { shadow: false }),
    big,
    { yaw: 1.25, size: 1.12, part: neck }
  );

  // ── three horns, grazing ──
  const horned = kit.mat("three horns", { surface: "roof", gain: 1.0, grain: 0.1 });
  const bone = kit.mat("trim");
  const three = (): Thing =>
    new Thing()
      .add(melted(0.08, ellipsoid(0, 0.4, 0, 0.21, 0.21, 0.36), capsule([0, 0.4, -0.3], [0, 0.18, -0.68], 0.075), ...[-1, 1].flatMap((x) => [-0.2, 0.2].map((z) => capsule([x * 0.13, 0.3, z], [x * 0.14, 0.05, z], 0.07)))), (x, y, z) => ({ mat: horned, tone: 0.98 + 0.12 * noise(x * 7, y * 7, z * 7) }))
      .add(melted(0.05, ellipsoid(0, 0.42, 0.42, 0.12, 0.12, 0.17), ellipsoid(0, 0.35, 0.56, 0.055, 0.06, 0.08)), horned)
      .add(tipped(shape((x, y, z) => Math.max(flat(x, y - 0.6) - 0.25 - 0.018 * Math.cos(Math.atan2(y - 0.6, x) * 9), Math.abs(z - 0.32) - 0.025), [0, 0.6, 0.32], 0.3), [0, 0.5, 0.32], [1, 0, 0], -0.35), (x, y) => (flat(x, y - 0.6) > 0.2 ? kit.mat("cloth") : { mat: horned, tone: 0.85 }))
      .add(together(tipped(cone(-0.07, 0.64, 0.5, 0.026, 0.003, 0.12), [-0.07, 0.52, 0.5], [1, 0, 0], 0.75), tipped(cone(0.07, 0.64, 0.5, 0.026, 0.003, 0.12), [0.07, 0.52, 0.5], [1, 0, 0], 0.75), tipped(cone(0, 0.47, 0.6, 0.022, 0.003, 0.05), [0, 0.42, 0.6], [1, 0, 0], 0.5)), bone)
      .add(together(sphere(-0.105, 0.46, 0.49, 0.017), sphere(0.105, 0.46, 0.49, 0.017)), kit.mat("black"), { shadow: false });
  const graze = scene.part({ pivot: here(1.75, 0.6), swing: 0.05, move: [0, 0.015, 0], beats: 3 });
  scene.put(three(), here(1.75, 0.6), { yaw: -0.95, part: graze, size: 1.1, looks: 0.45 });
  const young = here(1.28, 1.72);
  const calf = scene.part({ pivot: young });
  scene.put(three(), young, { yaw: -0.55, size: 0.6, part: calf, looks: 0.8 });

  // ── a nest: one egg is about to open ──
  const nest: Vec3 = here(-0.5, 1.5);
  for (let i = 0; i < 80; i++) {
    const a = i * 2.4;
    const r = 0.43 + 0.07 * Math.sin(i * 7);
    const twig = (turn: number, up: number): Vec3 => [nest[0] + Math.cos(a + turn) * r, nest[1] + 0.06 + 0.1 * fract(i * up), nest[2] + Math.sin(a + turn) * r];
    scene.add(capsule(twig(0, 0.37), twig(0.55, 0.61), 0.026), { mat: kit.mat("wood"), tone: 0.9 + 0.5 * fract(i * 0.77) });
  }
  const shell = (x: number, y: number, z: number) => (noise(x * 9, y * 9, z * 9) > 0.3 ? { mat: kit.mat("pine"), tone: 1.2 } : { mat: kit.mat("trim"), tone: 1.05 });
  scene.add(ellipsoid(nest[0] - 0.2, nest[1] + 0.18, nest[2] - 0.08, 0.13, 0.18, 0.13), shell);
  scene.add(ellipsoid(nest[0] + 0.15, nest[1] + 0.17, nest[2] - 0.17, 0.12, 0.17, 0.12), shell);
  const E: Vec3 = [nest[0] + 0.07, nest[1] + 0.21, nest[2] + 0.16];
  const egg = ellipsoid(...E, 0.15, 0.205, 0.15);
  const crack = (x: number, z: number) => E[1] + 0.03 + 0.035 * Math.sin(Math.atan2(z - E[2], x - E[0]) * 7);
  scene.add(shape((x, y, z) => Math.max(egg.dist(x, y, z), y - crack(x, z)), E, 0.24), shell);
  const lid = scene.part({ pivot: [E[0] - 0.14, E[1] + 0.05, E[2]], axis: [0, 0, 1], swing: 0.05, beats: 7, near: { reach: 0.34, turn: 0.45, at: E, stays: 1 } });
  scene.add(shape((x, y, z) => Math.max(egg.dist(x, y, z), crack(x, z) - y), [E[0], E[1] + 0.1, E[2]], 0.21), shell, { part: lid });
  const baby = scene.part({ pivot: E, axis: [0, 1, 0], shown: [0, 0.4, 0], near: { reach: 0.34, move: [0, 0.14, 0], stays: 1 } });
  scene.put(
    new Thing()
      .add(melted(0.025, ellipsoid(0, 0, 0, 0.052, 0.06, 0.05), sphere(0, 0.085, 0.015, 0.05), ellipsoid(0, 0.075, 0.06, 0.03, 0.022, 0.03)), (_x, y, z) => (z > 0.03 && y < 0.04 ? belly : { mat: kit.mat("roof"), tone: 1.15 }))
      .add(together(...[0, 1, 2].map((k) => cone(0, 0.125 - k * 0.045, -0.012 - k * 0.024, 0.018, 0.002, 0.04))), kit.mat("leaf"))
      .add(together(sphere(-0.032, 0.105, 0.045, 0.014), sphere(0.032, 0.105, 0.045, 0.014)), kit.mat("black"), { shadow: false }),
    [E[0], E[1] - 0.08, E[2]],
    { yaw: 0.4, part: baby, size: 1.9 }
  );

  // ── wings overhead ──
  const glide = scene.part({ pivot: [0, 0, -0.4], turns: -1, move: [0, 0.14, 0], beats: 3 });
  const flyer = kit.mat("flyer", { surface: "cloth", gain: 0.95, grain: 0.08 });
  const wings = (side: number) => shape((x, y, z) => { const u = (x * side) / 0.62; return Math.max(Math.abs(y - 0.02 - 0.16 * u * (1 - u * 0.7)) - 0.014, -u, u - 1, z - 0.13 * (1 - u) - 0.02 - 0.05 * u, -0.17 * (1 - u) ** 0.7 - 0.02 - z); }, [side * 0.31, 0.03, -0.02], 0.42);
  const leather = (x: number, _y: number, z: number) => ({ mat: flyer, tone: 0.95 + 0.25 * Math.abs(Math.sin(x * 12)) * (z < 0 ? 1 : 0.4) });
  const trunk = new Thing().add(melted(0.03, ellipsoid(0, 0, 0, 0.05, 0.045, 0.15), capsule([0, 0.02, 0.13], [0, 0.07, 0.25], 0.026)), flyer).add(together(tipped(cone(0, 0.08, 0.36, 0.03, 0.004, 0.11), [0, 0.08, 0.36], [1, 0, 0], 1.45), tipped(cone(0, 0.12, 0.17, 0.026, 0.004, 0.09), [0, 0.12, 0.17], [1, 0, 0], -1.15)), kit.mat("roof"));
  const pterosaur = new Thing().add(together(wings(-1), wings(1)), leather).with(trunk);
  for (const [a, y, r, size] of [[0.9, 2.7, 1.5, 1.1], [2.9, 3.0, 1.2, 0.8]]) scene.put(pterosaur, [Math.sin(a) * r, y, -0.4 + Math.cos(a) * r], { yaw: a - Math.PI / 2, part: glide, size });
  // A third one sits at the edge of the cliff, and glides to the pointer.
  const roost: Vec3 = [1.74, TOP + 0.04, edge(1.74) - 0.14];
  const folded = new Thing()
    .with(leaning(trunk, [1, 0, 0], -1), [0, 0.2, 0])
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.075, 0.17, -0.03, 0.03, 0.18, 0.075))), leather)
    .add(together(...[-1, 1].map((s) => capsule([s * 0.03, 0.1, 0], [s * 0.045, 0, 0.03], 0.018))), kit.mat("roof"));
  const { who: glider } = flies(scene, { body: trunk, wing: (side) => new Thing().add(wings(side), leather), shoulder: [0, 0.02, 0] }, roost, { yaw: 0.6, size: 1.4, flaps: 0.4, beats: 15, rest: folded, from: [-2.4, 0.6, 2.05], to: [2.4, 3.4, 2.1], speed: 2.3, strolls: 16 });

  // ── somebody behind the cliff, a stone at its edge, a dragonfly as long as an arm ──
  const RAISED = 1.26;
  const T: Vec3 = [-1.98, TOP - 0.46, -2.66];
  const glance = 1.32;
  const rex = scene.part({ pivot: T, shown: [0, RAISED, 0], near: { reach: 0.7, move: [0, 0.36, 0], at: [T[0], TOP + 0.2, T[2]], stays: 1.2 } });
  const hide = kit.mat("tyrannosaurus", { surface: "cloth", gain: 0.72, grain: 0.1 });
  const stripes = (x: number, y: number, z: number) => ({ mat: hide, tone: fract(z * 4.2 + 0.4 * noise(x * 4, y * 4, z * 4)) < 0.28 && y > -0.02 ? 0.66 : 1.02 });
  /** Its teeth, along both sides of its mouth. */
  const teeth = (y: number, foot: number, top: number) => [-1, 1].flatMap((side) => [0, 1, 2, 3, 4].map((i) => cone(side * (0.112 - 0.006 * i), y, 0.16 + i * 0.075, foot, top, 0.036)));
  scene.put(
    new Thing()
      .add(melted(0.06, ellipsoid(0, 0.06, 0, 0.15, 0.16, 0.2), ellipsoid(0, 0.05, 0.28, 0.115, 0.095, 0.25), capsule([0, -0.02, -0.12], [0, -0.42, -0.36], 0.14), ellipsoid(0, -0.8, -0.36, 0.24, 0.36, 0.28)), (x, y, z, _nx, _ny, nz) => (nz > 0.3 && y < -0.3 ? belly : stripes(x, y, z)))
      .add(together(...[-1, 1].map((side) => melted(0.02, capsule([side * 0.19, -0.6, -0.14], [side * 0.22, -0.66, 0.04], 0.048), capsule([side * 0.22, -0.66, 0.04], [side * 0.2, -0.58, 0.14], 0.032)))), hide)
      .add(together(...teeth(-0.045, 0.004, 0.024)), foam)
      .add(together(sphere(-0.125, 0.15, 0.1, 0.04), sphere(0.125, 0.15, 0.1, 0.04)), kit.mat("brass"))
      .add(together(sphere(-0.156, 0.152, 0.115, 0.018), sphere(0.156, 0.152, 0.115, 0.018), sphere(-0.05, 0.1, 0.52, 0.014), sphere(0.05, 0.1, 0.52, 0.014)), kit.mat("black"), { shadow: false }),
    T,
    { yaw: glance, size: 1.22, part: rex }
  );
  const jaw = scene.part({ pivot: [T[0], T[1] - 0.05, T[2]], axis: [Math.cos(glance), 0, -Math.sin(glance)], shown: [0, RAISED, 0], near: { reach: 0.7, move: [0, 0.36, 0], at: [T[0], TOP + 0.2, T[2]], stays: 1.2 } });
  scene.put(new Thing().add(melted(0.04, ellipsoid(0, -0.09, 0.06, 0.12, 0.05, 0.16), ellipsoid(0, -0.105, 0.29, 0.1, 0.042, 0.21)), (_x, _y, _z, _nx, ny) => (ny > 0.5 ? { mat: kit.mat("bloom"), tone: 0.9 } : hide)), T, { yaw: glance, size: 1.22, part: jaw });

  const ledge: Vec3 = [0.36, TOP + 0.17, edge(0.36) - 0.16];
  const stone = scene.part({ pivot: ledge, axis: [1, 0, 0.25], near: { reach: 0.3, turn: 0.14 } });
  scene.put(new Thing().add(facets(0, 0, 0, 0.2, 14, 23, 1), (x, y, z) => ({ mat: kit.mat("boulder", { surface: "rock", gain: 1.35, glow: 0.16, grain: 0.14 }), tone: 1 + 0.2 * noise(x * 6, y * 6, z * 6) })), ledge, { part: stone });
  const pool: Vec3 = [1.15 - 0.55 * step(-1.2, 1.2, -0.42) + 0.28 * Math.sin(-0.42 * 1.9), -0.52, -0.42];
  const fall: Vec3 = [pool[0] - ledge[0], pool[1] - ledge[1], pool[2] - ledge[2]];
  const gush = scene.burst({ at: [pool[0], -0.06, pool[2]], count: 120, mat: [kit.mat("splash"), foam], r: 0.04, speed: 2.1, gravity: 3.2, seconds: 1.5, spread: 0.6, wide: 0.14 });

  const D: Vec3 = [0.25, 1.02, 1.5];
  const round: Vec3 = [0.75, 0, 0.95];
  const dart = scene.part({ pivot: round, move: [0.02, 0.05, 0], beats: 4, near: { reach: 0.34, turn: 0.6, move: [0, 0.1, 0], at: D } });
  const [azure, gauze] = [kit.mat("dragonfly", { surface: "water", gain: 1.15, grain: 0.05 }), kit.mat("gauze", { surface: "snow", gain: 1, glow: 0.15 })];
  scene.put(
    new Thing()
      .add(melted(0.02, capsule([0, 0, 0.1], [0, 0.01, -0.02], 0.04), capsule([0, 0.01, -0.02], [0, 0.03, -0.38], 0.02)), (_x, _y, z) => ({ mat: azure, tone: z < -0.04 && fract(z / 0.07) < 0.3 ? 0.6 : 1.05 }))
      .add(together(...[-1, 1].flatMap((s) => [0.06, -0.03].map((z, i) => tipped(ellipsoid(s * 0.2, 0.035, z, 0.19, 0.013, 0.042), [0, 0.03, z], [0, 1, 0], s * (i ? 0.22 : -0.22))))), gauze)
      .add(together(sphere(-0.028, 0.01, 0.145, 0.032), sphere(0.028, 0.01, 0.145, 0.032)), kit.mat("cloth")),
    D,
    { yaw: Math.atan2(D[0] - round[0], D[2] - round[2]) + Math.PI / 2, size: 1.25, part: dart }
  );

  const crumbs = scene.burst({ at: [E[0], E[1] + 0.06, E[2]], count: 40, mat: kit.mat("trim"), r: 0.034, speed: 1.3, gravity: 3.2, seconds: 0.9, spread: 0.9, wide: 0.05 });
  const leaves = scene.burst({ at: [2.35, hill(2.35, 0.35) + 1.7, 0.35], count: 40, mat: [kit.mat("leaf"), grass], r: 0.035, speed: 0.7, gravity: 1.1, seconds: 2, spread: 1.2, wide: 0.3 });
  const dust = scene.burst({ at: here(1.75, 0.6), count: 50, mat: kit.mat("sand"), r: 0.05, speed: 0.8, gravity: 0.5, seconds: 1.4, spread: 1.6, wide: 0.3, up: 0.5 });
  scene.spot("Call the tyrannosaurus", [T[0], TOP + 0.1, -2.15], 0.42, act.go(rex, 6.5, { move: [0, RAISED, 0] }), act.go(jaw, 6.5, { move: [0, RAISED, 0] }), act.swing(jaw, 2.4, { turn: 0.5, after: 2.2 }));
  scene.spot("Roll the boulder off the cliff", ledge, 0.3, act.go(stone, 4.2, { move: fall, turn: 5 }), act.bow(stone, 4.2 * 0.38, [0, 1, 0.1]), act.burst(gush, 1.42), act.bow(stone, 4.2 * 0.38, [0, -1.2, -1.05], 4.2 * 0.62));
  scene.spot("Chase the giant dragonfly", D, 0.28, act.spin(dart, 5.5, 2, { move: [0, 0.7, 0] }));
  scene.spot("Play with the baby triceratops", [young[0], young[1] + 0.22, young[2]], 0.28, act.spin(calf, 2.2, 1), ...[0, 1, 2, 3].map((i) => act.hop(calf, 0.5, 0.17, { after: i * 0.54 })));
  scene.spot("Help the egg open", [E[0], E[1] + 0.06, E[2]], 0.38, act.go(lid, 5, { turn: 2.1 }), act.burst(crumbs), act.go(baby, 4.6, { move: [0, 0.4, 0], after: 0.25 }), act.swing(baby, 2, { turn: 0.7, after: 1.3 }));
  scene.spot("Call the brachiosaurus", [big[0] + 0.95 * sin, big[1] + 2.3, big[2] + 0.95 * cos], 0.5, act.go(neck, 5, { turn: 0.95 }));
  scene.spot("Tease the triceratops", here(1.6, 0.68), 0.45, act.hop(graze, 0.7, 0.14, { turn: 0.25 }), act.burst(dust, 0.5), act.burst(leaves, 0.7));
  scene.spot("Send the pterosaurs higher", [0, 2.9, -0.2], 0.7, act.spin(glide, 5, -1, { move: [0, 0.45, 0] }));
  scene.spot("Make the pterosaur do a roll", { who: glider, at: [roost[0], roost[1] + 0.22, roost[2]] }, 0.34, act.spin({ who: glider, through: [roost[0], roost[1] + 0.2, roost[2]], along: [Math.sin(0.6), 0, Math.cos(0.6)] }, 1.3, 1, { move: [0.1, 0.45, 0.3] }));
  return scene;
}

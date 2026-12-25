import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { gnome, lathe } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, ellipsoid, flat, melted, noise, pole, shape, sphere, step, tipped, together, unit, type Vec3 } from "../shapes";
import { flies } from "../wings";

export function mushroomHollow(): Scene {
  const scene = new Scene("mushroom-hollow", "Mushroom hollow", { rock: "#4F5B78", grass: "#3E8A72", wall: "#E8DCCB", roof: "#D8505A", wood: "#6E4F4A", water: "#46D0D8", light: "#FFE08A", pine: "#2E6A62", cloth: "#E2455E", bloom: "#B47CF0", metal: "#7B84A0", snow: "#EEF6FF" });
  scene.about = "A gnome lives in the largest mushroom, and a fairy with a light flies to your pointer.";
  scene.words = "forest fairy magic moss nature flowers";
  scene.view = { yaw: 0.38, pitch: 0.32, distance: 17, target: [0, 0.6, 0] };
  scene.sky = skyLike("lens-nebula", { stops: ["#070A24", "#1A2358", "#3B3F9C", "#6C63C9", "#A8D8E8"] });
  scene.lampColour = "#FFC46B";
  scene.air.fall = [0.35, 2.4, 9];
  const kit = new Kit(scene, 61);
  const spore = kit.mat("spore", { surface: "bloom", gain: 1.4, glow: 0.6, soft: true });
  const [stem, wood, lit, dark] = [kit.mat("trim"), kit.mat("wood"), kit.mat("lit"), kit.mat("dark")];

  // ── moss, and a stream that bends to the edge ──
  const stream = (x: number, z: number) => Math.abs(x - 0.55 - 0.42 * Math.sin(z * 1.5 + 0.4)) - 0.2 - 0.05 * noise(x * 3, 1, z * 3) + 3 * Math.max(0, -0.9 - z);
  const hill = (x: number, z: number) => 0.34 * step(0.2, 2.4, -z - 0.4 * x) + 0.12 * noise(x * 1.2, 5, z * 1.2) - 0.2 * step(0.12, -0.06, stream(x, z));
  const { ground, edge } = kit.island({ r: 2.9, seed: 27, deep: 2, hill, paint: (x, z) => ({ mat: kit.mat(noise(x * 2.6, 3, z * 2.6) > 0.3 ? "leaf" : "grass"), tone: 0.9 + 0.2 * noise(x * 4, 0, z * 4) }) });
  const on = (x: number, z: number, up = 0): Vec3 => [x, ground(x, z) + up, z];
  kit.pool((x, z) => Math.max(stream(x, z), flat(x, z) - edge(x, z) + 0.06), -0.07, [0.6, 0.9], 2.4, "water");
  const lip: Vec3 = [0.55 + 0.42 * Math.sin(2.72 * 1.5 + 0.4), -0.08, 2.72];
  const over = unit([lip[0], 0, lip[2]]);
  for (let i = 0; i < 420; i++) scene.disc({ at: [lip[0] + kit.between(-0.2, 0.2), lip[1], lip[2] + kit.between(-0.03, 0.03)], faces: [over[0], 0.25, over[2]], r: kit.between(0.03, 0.05), mat: kit.mat(i % 4 ? "water" : "splash"), moves: DISC.fall, start: kit.rnd(), light: [1, 0.8, 0.1, 0.2] });

  // ── the house ──
  const home = on(-0.85, -0.45);
  const house = new Thing();
  house.add(melted(0.12, lathe([0, 0, 0], [[-0.1, 0.62], [0.25, 0.5], [0.8, 0.4], [1.3, 0.42]]), ellipsoid(0, 0, 0, 0.7, 0.12, 0.7)), (x, y, z) => ({ mat: stem, tone: 0.9 + 0.1 * Math.sin(Math.atan2(z, x) * 16) + 0.05 * noise(x * 6, y * 3, z * 6) }));
  const cap = shape((x, y, z) => {
    const d = flat(x, z);
    const under = 1.16 + 0.12 * (d / 1.15) ** 2 - 0.2 * Math.max(0, d - 0.95);
    return Math.max(ellipsoid(0, 1.2, 0, 1.18, 0.92, 1.18).dist(x, y, z) + 0.03 * noise(x * 3, y * 3, z * 3), under - y);
  }, [0, 1.6, 0], 1.3);
  house.add(cap, (x, _y, z, _nx, ny) => (ny < -0.25 ? { mat: stem, tone: 0.66 + 0.26 * Number(Math.sin(Math.atan2(z, x) * 44) > 0) } : { mat: kit.mat("cloth"), tone: 0.86 + 0.24 * ny }));
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4;
    const u = 0.2 + 0.72 * Math.sqrt((i + 0.4) / 17);
    house.add(ellipsoid(Math.cos(a) * u * 1.18, 1.2 + 0.91 * Math.sqrt(1 - u * u), Math.sin(a) * u * 1.18, 0.1 + 0.05 * Math.sin(i * 5), 0.05, 0.1 + 0.05 * Math.sin(i * 5)), kit.mat("white"), { shadow: false });
  }
  const arched = (y: number, z: number, w: number, h: number, thick: number) => together(box(0, y + h / 2, z, w, h / 2, thick), tipped(cylinder(0, y + h, z, w, thick), [0, y + h, z], [1, 0, 0], Math.PI / 2));
  house.add(arched(0, 0.54, 0.15, 0.28, 0.03), lit, { shadow: false });
  for (const [a, y] of [[0.75, 0.62], [-0.7, 0.72], [1.6, 0.8]]) {
    const at: Vec3 = [Math.sin(a) * 0.44, y, Math.cos(a) * 0.44];
    house.add(tipped(cylinder(at[0], at[1], at[2], 0.12, 0.035, 0.01), at, [Math.cos(a), 0, -Math.sin(a)], Math.PI / 2), (x, Y, z) => {
      const side = (x - at[0]) * Math.cos(a) - (z - at[2]) * Math.sin(a);
      return flat(side, Y - y) > 0.095 || Math.abs(side) < 0.014 || Math.abs(Y - y) < 0.014 ? wood : lit;
    }, { shadow: false });
    house.lamp([at[0] * 1.8, y, at[2] * 1.8], { reach: 0.85, power: 1 });
  }
  house.add(together(pole([0.42, 1.85, -0.2], [0.42, 2.34, -0.2], 0.075), cylinder(0.42, 2.36, -0.2, 0.1, 0.03, 0.01)), kit.mat("stone")).with(kit.smoke(80), [0.42, 2.4, -0.2]);
  house.with(kit.paperLantern(0.075), [0.27, 0.62, 0.66]);
  scene.put(house, home, { yaw: 0.25 });
  const by = (x: number, y: number, z: number): Vec3 => [home[0] + x * Math.cos(0.25) + z * Math.sin(0.25), home[1] + y, home[2] + z * Math.cos(0.25) - x * Math.sin(0.25)];
  const door = scene.part({ pivot: by(-0.17, 0, 0.6), near: { reach: 0.34, turn: -0.5, stays: 0.8 } });
  scene.put(new Thing().add(arched(0, 0.6, 0.17, 0.3, 0.022), (x) => ({ mat: wood, tone: Math.abs((((x + 1) / 0.08) % 1) - 0.5) > 0.4 ? 0.65 : 1.05 })).add(sphere(0.09, 0.25, 0.635, 0.022), kit.mat("brass")), home, { yaw: 0.25, part: door });
  const way: Vec3 = [Math.sin(0.25) * 0.72, 0.03, Math.cos(0.25) * 0.72];
  const owner = scene.part({ pivot: by(0, 0, 0.12), shown: way });
  scene.put(gnome(kit, "water"), by(0, 0, 0.12), { yaw: 0.35, size: 0.82, part: owner });
  for (let i = 0; i < 6; i++) scene.add(cylinder(-0.62 + 0.1 * Math.sin(i * 1.7), ground(-0.62, 0.35 + i * 0.27) + 0.005, 0.35 + i * 0.27, 0.13 - i * 0.004, 0.025, 0.012), kit.mat("stone"));

  // ── mushrooms that glow: lit from inside, so they keep their own colours ──
  const glowing = (name: string, surface: "bloom" | "water" | "light") => kit.mat(name, { surface, gain: 1.15, glow: 0.5, group: 1, grain: 0.06 });
  const [violet, blue, gold] = [glowing("violet cap", "bloom"), glowing("blue cap", "water"), glowing("gold cap", "light")];
  const shroom = (h: number, r: number, mat: number, lean = 0): Thing => {
    const t = new Thing();
    const at: Vec3 = [lean, h, 0];
    t.add(melted(0.04, pole([0, -0.05, 0], [lean, h, 0], r * 0.2, r * 0.13), ellipsoid(0, 0, 0, r * 0.26, 0.05, r * 0.26)), (_x, y) => ({ mat: stem, tone: 0.75 + 0.4 * (y / h) }));
    t.add(shape((x, y, z) => Math.max(ellipsoid(...at, r, r * 0.72, r).dist(x, y, z), at[1] - y + 0.06 * (flat(x - lean, z) / r) - 0.05), [at[0], at[1] + r * 0.3, 0], r * 1.05), (x, _y, z, _nx, ny) => (ny < -0.2 ? { mat, tone: 1.2 } : { mat, tone: 0.72 + 0.3 * ny - 0.2 * Number(Math.sin(flat(x - lean, z) * 30) > 0.75) }));
    return t.lamp([lean, h * 0.75, 0.1], { reach: r * 2.4, power: 0.8, group: 1 });
  };
  const tall = scene.part({ pivot: on(1.65, -0.6), axis: [0, 0, 1], near: { reach: 0.6, turn: 0.06 } });
  scene.put(shroom(1.55, 0.62, violet, 0.12), on(1.65, -0.6), { part: tall });
  for (const [x, z, h, r, m] of [[2.2, -0.1, 0.85, 0.36, 1], [1.95, 0.55, 0.42, 0.22, 0], [0.6, -1.45, 1.15, 0.46, 1], [-2.15, 0.15, 0.62, 0.3, 2], [-2.4, 0.65, 0.34, 0.18, 2], [1.95, 1.6, 0.28, 0.15, 1], [-1.7, 1.35, 0.4, 0.2, 0], [-1.95, -1.35, 0.95, 0.4, 0], [1.1, 2.0, 0.42, 0.21, 2], [-0.3, 2.1, 0.2, 0.11, 2]]) scene.put(shroom(h, r, [violet, blue, gold][m], kit.between(-0.07, 0.07)), on(x, z), { yaw: x * 3 });

  // A ladybird on a mushroom that gives way under it.
  const [bx, bz] = [1.55, 1.35];
  const springy = scene.part({ pivot: on(bx, bz) });
  scene.put(shroom(0.55, 0.28, blue, 0), on(bx, bz), { part: springy });
  const bug = on(bx, bz, 0.77);
  const ladybird = scene.part({ pivot: bug, axis: [0.3, 0, 1], near: { reach: 0.3, move: [0, 0.09, 0] } });
  scene.put(
    new Thing()
      .add(shape((x, y, z) => Math.max(ellipsoid(0, 0.02, 0, 0.09, 0.085, 0.11).dist(x, y, z), 0.012 - y), [0, 0.05, 0], 0.12), (x, _y, z) => (Math.abs(x) < 0.01 || flat(Math.abs(x) - 0.045, z - 0.035) < 0.022 || flat(Math.abs(x) - 0.05, z + 0.045) < 0.02 ? kit.mat("black") : { mat: kit.mat("cloth"), tone: 1.15 }))
      .add(together(sphere(0, 0.045, 0.105, 0.042), capsule([-0.02, 0.07, 0.12], [-0.05, 0.13, 0.15], 0.009), capsule([0.02, 0.07, 0.12], [0.05, 0.13, 0.15], 0.009)), kit.mat("black"))
      .add(together(sphere(-0.022, 0.058, 0.138, 0.012), sphere(0.022, 0.058, 0.138, 0.012)), kit.mat("white"), { shadow: false }),
    bug,
    { yaw: 0.9, size: 1.35, part: ladybird }
  );

  // Bluebells, large enough to ring.
  const petal = kit.mat("bluebell", { surface: "bloom", gain: 0.92, glow: 0.24, grain: 0.08 });
  const bells = [[-1.18, 1.5, 0.62], [-0.86, 1.62, 0.74], [-0.52, 1.56, 0.56]].map(([x, z, h], i) => {
    const foot = on(x, z);
    scene.put(new Thing().add(together(capsule([0, -0.04, 0], [0.01, h * 0.6, 0], 0.02), capsule([0.01, h * 0.6, 0], [0.06, h, 0], 0.018), capsule([0.06, h, 0], [0.16, h - 0.02, 0.02], 0.015)), kit.mat("leaf")).add(together(ellipsoid(-0.06, 0.12, 0.02, 0.03, 0.14, 0.012), ellipsoid(0.07, 0.1, -0.01, 0.03, 0.12, 0.012)), kit.mat("leaf")), foot, { size: 1.05 });
    const hangs: Vec3 = [foot[0] + 0.168, foot[1] + (h - 0.03) * 1.05, foot[2] + 0.02];
    const part = scene.part({ pivot: hangs, axis: [0, 0, 1], swing: 0.05, beats: 2, start: i * 0.3, near: { reach: 0.2, turn: 0.28 } });
    scene.put(new Thing().add(lathe([0, 0, 0], [[-0.23, 0.135], [-0.2, 0.105], [-0.12, 0.085], [-0.04, 0.062], [0.01, 0.012]]), (x, y, z) => ({ mat: petal, tone: y < -0.19 ? 1.25 : 0.86 + 0.16 * Math.sin(Math.atan2(z, x) * 6) })).add(sphere(0, -0.235, 0, 0.024), kit.mat("brass")), hangs, { part });
    return { part, tune: scene.burst({ at: [hangs[0], hangs[1] - 0.05, hangs[2] + 0.08], count: 16, mat: [spore, kit.mat("glow")], r: 0.03, speed: 0.75, gravity: -0.1, seconds: 2, spread: 0.7, wide: 0.05, light: [1, 1, 0, 0] }) };
  });

  // ── ferns, stones, a snail, a frog ──
  for (const [x, z, h] of [[-2.35, -0.5, 0.6], [2.35, 1.0, 0.5], [-1.2, 1.9, 0.45], [0.05, -1.9, 0.7], [2.0, -1.4, 0.6], [-2.0, 1.05, 0.4]]) scene.put(kit.weed(h, { mat: "pine", blades: 7, wide: 0.9 }), on(x, z));
  for (const [x, z, r] of [[0.1, 0.35, 0.16], [1.15, 0.2, 0.13], [0.3, 1.5, 0.14], [1.1, -0.95, 0.2]]) scene.put(kit.boulder(r, x * 11 + 5, { moss: "leaf" }), on(x, z));
  const trail = on(-1.35, 0.95);
  const crawl = scene.part({ pivot: trail, move: [0.22, 0, 0.08], beats: 1 });
  scene.put(
    new Thing()
      .add(shape((x, y, z) => { const a = Math.atan2(y - 0.13, z + 0.02); return ellipsoid(0, 0.13, -0.02, 0.06, 0.115, 0.115).dist(x, y, z) + 0.008 * Math.sin(a + flat(y - 0.13, z + 0.02) * 60); }, [0, 0.13, -0.02], 0.13), (_x, y, z) => ({ mat: kit.mat("roof"), tone: 0.85 + 0.3 * Math.sin(Math.atan2(y - 0.13, z + 0.02) + flat(y - 0.13, z + 0.02) * 60) }))
      .add(capsule([0, 0.025, -0.16], [0, 0.03, 0.12], 0.032), kit.mat("sand")),
    trail,
    { yaw: 1.2, part: crawl, size: 1.3 }
  );
  const head = scene.part({ pivot: trail, move: [0.22, 0, 0.08], beats: 1, near: { reach: 0.32, move: [-0.08, -0.03, -0.035], stays: 1 } });
  scene.put(new Thing().add(melted(0.02, capsule([0, 0.03, 0.08], [0, 0.11, 0.17], 0.03), capsule([-0.012, 0.13, 0.17], [-0.03, 0.2, 0.19], 0.009), capsule([0.012, 0.13, 0.17], [0.03, 0.2, 0.19], 0.009)), kit.mat("sand")).add(together(sphere(-0.03, 0.205, 0.19, 0.014), sphere(0.03, 0.205, 0.19, 0.014)), dark), trail, { yaw: 1.2, part: head, size: 1.3 });
  scene.add(cylinder(0.8, -0.04, 0.95, 0.14, 0.012), { mat: kit.mat("leaf"), tone: 1.2 });
  const frog = scene.part({ pivot: [0.8, 0, 0.95] });
  const green = kit.mat("frog", { surface: "grass", gain: 1.45, grain: 0.08 });
  scene.put(new Thing().add(melted(0.03, ellipsoid(0, 0.05, 0, 0.055, 0.045, 0.07), ellipsoid(0, 0.085, 0.045, 0.045, 0.032, 0.04), sphere(-0.06, 0.03, -0.03, 0.03), sphere(0.06, 0.03, -0.03, 0.03)), green).add(together(sphere(-0.028, 0.118, 0.055, 0.017), sphere(0.028, 0.118, 0.055, 0.017)), kit.mat("brass")), [0.8, -0.02, 0.95], { yaw: 0.5, part: frog, size: 1.25, looks: 1.0 });

  // ── a fairy on a small mushroom, who brings her light to the pointer ──
  const seat = on(1.1, 2, 0.68);
  const [fair, curls, gown] = [kit.mat("fairy", { surface: "wall", gain: 0.95, glow: 0.46 }), kit.mat("curls", { surface: "wood", gain: 0.9, glow: 0.24 }), kit.mat("gown", { surface: "cloth", gain: 0.95, glow: 0.42 })];
  const gauze = kit.mat("gauze", { surface: "water", gain: 1.25, glow: 0.6, soft: true });
  const fairy = (knee: Vec3, toe: Vec3): Thing =>
    new Thing()
      .add(lathe([0, 0, 0], [[-0.11, 0.105], [-0.04, 0.07], [0.05, 0.036], [0.1, 0.028]]), (x, y, z) => ({ mat: gown, tone: y < -0.085 ? 1.2 : 0.9 + 0.14 * Math.sin(Math.atan2(z, x) * 7) }))
      .add(together(...[-1, 1].map((s) => melted(0.01, capsule([s * 0.026, -0.07, 0], [s * 0.028, ...knee.slice(1)] as Vec3, 0.02), capsule([s * 0.028, ...knee.slice(1)] as Vec3, [s * 0.03, ...toe.slice(1)] as Vec3, 0.0175)))), fair)
      .add(together(sphere(0, 0.155, 0, 0.062), capsule([-0.036, 0.07, 0], [-0.115, 0, 0.05], 0.0175), capsule([0.036, 0.07, 0], [0.125, 0.125, 0.05], 0.0175)), fair)
      .add(melted(0.02, ellipsoid(0, 0.18, -0.016, 0.069, 0.056, 0.064), sphere(0, 0.252, -0.012, 0.034)), curls)
      .add(together(sphere(-0.024, 0.152, 0.054, 0.0135), sphere(0.024, 0.152, 0.054, 0.0135)), dark, { shadow: false })
      .add(sphere(0.137, 0.168, 0.058, 0.04), kit.mat("glow"), { shadow: false })
      .lamp([0.137, 0.168, 0.058], { reach: 0.5, power: 0.4, halo: 0.26 });
  // Two wings of gauze a side, drawn as rows of discs, so that they stay thin.
  const wing = (s: number): Thing => {
    const half = new Thing();
    for (let x = 0.01; x < 0.32; x += 0.0165)
      for (let y = -0.15; y < 0.28; y += 0.0165) {
        const d = Math.min(flat((x - 0.155) / 0.145, (y - 0.07 - x * 0.4) / 0.082), flat((x - 0.1) / 0.092, (y + 0.06) / 0.066)) - 1;
        if (d < 0) for (const f of [1, -1]) half.disc({ at: [s * x, y, 0.004 * f], faces: [0, 0, f], r: 0.0135, mat: gauze, tone: d > -0.24 ? 1.2 : 0.85 });
      }
    return half;
  };
  const { who: guide } = flies(scene, { body: fairy([0, -0.14, -0.02], [0, -0.22, -0.07]), wing, shoulder: [0.012, 0.06, -0.042] }, seat, {
    yaw: 0.35, size: 1.3, turns: false, flaps: 0.2, beats: 40, rest: fairy([0, -0.085, 0.11], [0, -0.2, 0.12]).with(wing(1), [0.012, 0.06, -0.042]).with(wing(-1), [-0.012, 0.06, -0.042]),
    from: [-2.2, 0.5, 2.05], to: [2.2, 3, 2.1], speed: 2, strolls: 14,
  });

  kit.tufts(420, [2.9, 2.9], ground, (x, z) => flat(x, z) < edge(x, z) - 0.1 && stream(x, z) > 0.1 && flat(x + 0.85, z + 0.45) > 0.8, { mat: "leaf", flowers: ["bloom", "splash"], often: 0.14 });
  kit.fireflies(26, [2.6, 2.4], [0.3, 2]);
  // Spores that rise by themselves.
  scene.air.drift = [-2.2, 0.08, 0.2, 2];
  for (let i = 0; i < 70; i++) scene.disc({ at: [kit.between(-2.3, 2.3), kit.between(0.2, 0.9), kit.between(-1.8, 2.2)], faces: [0, 1, 0], r: 0.016, mat: spore, moves: DISC.drift, start: kit.rnd(), light: [1, 1, 0, 0] });

  const spores = scene.burst({ at: [1.77, 1.9, -0.6], count: 120, mat: [spore, kit.mat("glow")], r: 0.026, speed: 0.95, gravity: -0.12, seconds: 3.6, spread: 1, wide: 0.45, up: 0.7 });
  const drops = scene.burst({ at: [0.8, 0, 0.95], count: 34, mat: kit.mat("splash"), r: 0.022, speed: 1.1, gravity: 3.6, seconds: 0.9, spread: 0.7 });
  const dust = scene.burst({ who: guide, at: seat, count: 60, mat: [spore, kit.mat("glow")], r: 0.026, speed: 0.7, gravity: 0.4, seconds: 1.8, spread: 1.5, wide: 0.12, light: [1, 1, 0, 0] });
  scene.spot("Knock on the gnome's door", by(0, 0.28, 0.62), 0.3, act.go(door, 6, { turn: -1.7 }), act.go(owner, 5.2, { move: way, after: 0.45 }), act.swing(owner, 1.8, { turn: 0.5, after: 2.5 }));
  scene.spot("Bounce the ladybird", [bug[0], bug[1] + 0.08, bug[2]], 0.28, act.hop(ladybird, 0.95, 1, { turn: 0.5 }), act.bow(springy, 0.34, [0, -0.09, 0], 0.92), act.hop(ladybird, 0.75, 0.62, { turn: -0.4, after: 1.02 }), act.bow(springy, 0.3, [0, -0.06, 0], 1.75), act.hop(ladybird, 0.52, 0.28, { after: 1.84 }));
  scene.spot("Ring the bluebells", on(-0.72, 1.6, 0.52), 0.42, ...bells.flatMap(({ part, tune }, i) => [act.swing(part, 2.2, { turn: 0.6, after: i * 0.38 }), act.burst(tune, i * 0.38)]));
  scene.spot("Puff out some spores", [1.75, 1.7, -0.6], 0.62, act.swing(tall, 1.8, { turn: 0.12 }), act.burst(spores, 0.1));
  scene.spot("Make the frog jump", [0.8, 0.05, 0.95], 0.28, act.hop(frog, 0.9, 0.55), act.burst(drops, 0.85));
  scene.spot("Tap the snail", [trail[0], trail[1] + 0.15, trail[2]], 0.3, act.go(head, 3, { move: [-0.13, -0.05, -0.06] }));
  scene.spot("Make the fairy scatter fairy dust", { who: guide, at: seat }, 0.36, act.spin({ who: guide, through: seat, along: [0, 1, 0] }, 1.5, 2, { move: [0, 0.3, 0] }), ...[0.1, 0.5, 0.9].map((t) => act.burst(dust, t)));
  scene.spot("Switch the house's lights", [home[0], home[1] + 0.6, home[2] + 0.4], 0.5, act.lamps(0));
  scene.spot("Switch the small mushrooms", [2.15, 0.6, 0.1], 0.5, act.lamps(1));
  return scene;
}

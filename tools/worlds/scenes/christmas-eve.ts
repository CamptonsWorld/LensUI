import { beast, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, uneven, without, type Vec3 } from "../shapes";

export function christmasEve(): Scene {
  const scene = new Scene("christmas-eve", "Christmas Eve", { rock: "#7A86AC", grass: "#3F7A5E", wall: "#F2DDBE", roof: "#B0503E", wood: "#84513A", water: "#6FB2EA", light: "#FFD27A", pine: "#1F6250", cloth: "#DE3440", bloom: "#F4A8B8", metal: "#8E96B4", snow: "#EAF2FF" });
  scene.about = "A house under a big Moon, a sleigh in the air over its roof, and someone stuck in the chimney.";
  scene.words = "xmas winter holiday presents gifts elf decorations";
  scene.view = { yaw: 0.4, pitch: 0.24, distance: 17, target: [0, 1.34, 0] };
  scene.light = "night";
  scene.key = [-0.42, 0.62, 0.66];
  scene.sky = skyLike("look-quiet-hills", { handles: [{ x: 0.24, y: 0.36 }], stops: ["#0E1838", "#1B2E60", "#3E5A96", "#131F48", "#2C4684", "#FFF7DE"] });
  const kit = new Kit(scene, 2412);
  const [snow, white, red, wood, dark, brass, leaf, black] = [kit.mat("snow"), kit.mat("white"), kit.mat("cloth"), kit.mat("wood"), kit.mat("dark"), kit.mat("brass", { gain: 0.95 }), kit.mat("leaf"), kit.mat("black")];

  // ── a garden under snow, with a trodden path to the door ──
  const H: Vec3 = [-0.35, 0, -0.4];
  const [w, d, h, roof] = [1.24, 0.82, 1.06, 1.02];
  const door = -0.6;
  const path = (x: number, z: number) => Math.abs(x - H[0] - door - 0.25 * Math.sin((z - 0.5) * 1.6)) - 0.15 + (z < H[2] + d ? 9 : 0);
  const land = kit.island({
    r: 2.42,
    long: 1.14,
    seed: 24,
    deep: 1.5,
    top: "snow",
    hill: (x, z) => 0.06 * noise(x * 1.2, 4, z * 1.2) - (path(x, z) < 0 ? 0.03 : 0),
    paint: (x, z) => (path(x, z) < 0.03 * noise(x * 8, 1, z * 8) ? { mat: snow, tone: fract(z / 0.13) < 0.4 && Math.abs(path(x, z) + 0.1) < 0.05 ? 0.62 : 0.8 } : { mat: snow, tone: 0.92 + 0.12 * noise(x * 2, 1, z * 2) }),
  });
  const on = (x: number, z: number, up = 0): Vec3 => [x, land.ground(x, z) + up, z];

  // ── the house, its fairy lights, a wreath, presents by the door ──
  const brick = kit.mat("brick", { surface: "roof", gain: 0.92, grain: 0.1 });
  scene.put(kit.house({ w, d, h, roof, walls: "brick", wallMat: brick, door, snow: 0.95, windows: [["front", 0.06, 0.6, 0.2, 0.2], ["front", 0.74, 0.6, 0.2, 0.2], ["right", 0.05, 0.6, 0.2, 0.2], ["right", 0, 1.34, 0.13, 0.15]] }), H);
  const eave: Vec3 = [H[0], h - 0.14, H[2] + d + 0.17];
  scene.put(kit.string([eave[0] - w - 0.12, eave[1], eave[2]], [eave[0] + w + 0.12, eave[1], eave[2]], 15, { sag: 0.05, lights: "lit" }), [0, 0, 0]);
  scene.add(tipped(uneven(ring(H[0] + door, 0.42, H[2] + d + 0.03, 0.08, 0.032), 0.012, 20, 4), [H[0] + door, 0.42, H[2] + d + 0.03], [1, 0, 0], Math.PI / 2), { mat: leaf, tone: 1 });
  scene.add(together(sphere(H[0] + door, 0.335, H[2] + d + 0.065, 0.024), sphere(H[0] + door - 0.03, 0.33, H[2] + d + 0.06, 0.018), sphere(H[0] + door + 0.03, 0.33, H[2] + d + 0.06, 0.018)), red);
  const parcel = (x: number, z: number, s: number, paper: number, bow: number, yaw: number) =>
    scene.put(new Thing().add(box(0, s, 0, s, s, s * 0.9, 0.012), (X, _y, Z) => (Math.abs(X) < s * 0.2 || Math.abs(Z) < s * 0.2 ? bow : paper)).add(together(ellipsoid(-s * 0.35, s * 2.12, 0, s * 0.35, s * 0.2, s * 0.2), ellipsoid(s * 0.35, s * 2.12, 0, s * 0.35, s * 0.2, s * 0.2)), bow), on(x, z), { yaw });
  const blue = kit.mat("water");
  for (const [x, z, s, paper, bow, yaw] of [[-0.35, 0.85, 0.13, red, brass, 0.2], [-0.06, 0.96, 0.1, blue, white, 0.6], [-0.22, 1.12, 0.085, leaf, red, -0.3], [1.42, 1.02, 0.12, blue, brass, 0.4], [1.7, 1.18, 0.1, red, white, -0.2], [1.62, 0.96, 0.09, brass, red, 0.9]] as const) parcel(x, z, s, paper, bow, yaw);

  // ── the chimney, and who is in it ──
  const C: Vec3 = [H[0] - 0.62, 2.62, H[2] + 0.2];
  scene.add(without(box(C[0], C[1] - 0.55, C[2], 0.23, 0.55, 0.23, 0.01), box(C[0], C[1], C[2], 0.17, 0.5, 0.17)), (x, y, z) => kit.masonry("brick", brick)(x + z, y, x, y, z));
  scene.add(without(box(C[0], C[1], C[2], 0.28, 0.045, 0.28, 0.012), box(C[0], C[1], C[2], 0.17, 0.2, 0.17)), kit.mat("stone"));
  scene.add(without(uneven(box(C[0], C[1] + 0.06, C[2], 0.27, 0.035, 0.27, 0.03), 0.02, 8, 1), box(C[0], C[1], C[2], 0.17, 0.3, 0.17)), snow);
  const beard = kit.mat("beard", { surface: "snow", gain: 1.1, glow: 0.4 });
  const santa = scene.part({ pivot: [C[0], C[1], C[2]], axis: [0, 0, 1], swing: 0.05, beats: 3 });
  scene.put(
    person(kit, { coat: "cloth", legs: "cloth", skin: kit.mat("skin", { surface: "wall", gain: 1.05, glow: 0.45 }), hat: "hood", hatMat: "cloth", wave: true })
      .add(uneven(ellipsoid(0, 0.318, 0.036, 0.05, 0.036, 0.034), 0.008, 30, 1), beard)
      .add(together(ring(0, 0.418, -0.006, 0.053, 0.016), sphere(0, 0.51, -0.024, 0.024), sphere(0.13, 0.4, 0.02, 0.026)), beard)
      .add(together(sphere(-0.024, 0.38, 0.056, 0.006), sphere(0.024, 0.38, 0.056, 0.006)), black, { shadow: false }),
    [C[0], C[1] - 0.27, C[2]],
    { yaw: 0.35, size: 2.0, part: santa, looks: 1 }
  );

  // ── the sleigh, with an elf at the reins and four reindeer going up before it ──
  const S: Vec3 = [0.72, 2.5, 0.3];
  // It comes over the garden, wherever somebody points.
  const flight = scene.follower({ home: S, front: [1, 0, 0], from: [-1.15, 2.0, 1.45], to: [1.15, 3.1, 1.5], speed: 1.5, strolls: 14 });
  const sleigh = scene.part({ pivot: S, move: [0, 0.05, 0], beats: 2, with: { who: flight } });
  scene.put(
    new Thing()
      .add(shape((x, y, z) => { const top = 0.24 + 0.2 * Math.max(0, -z - 0.12) * 2 + 0.5 * Math.max(0, z - 0.2) ** 1.4; return Math.max(Math.abs(x) - 0.18, y - top, 0.09 + 0.6 * Math.max(0, Math.abs(z + 0.02) - 0.3) - y, Math.abs(z) - 0.42) * 0.7; }, [0, 0.25, 0], 0.55), (_x, y, z) => (Math.abs(Math.abs(z) - 0.16) < 0.018 || y > 0.24 + 0.36 * Math.max(0, -z - 0.12) ? brass : { mat: red, tone: 1.05 }))
      .add(together(...[-0.14, 0.14].flatMap((x) => [capsule([x, 0.0, -0.44], [x, 0.0, 0.36], 0.017), capsule([x, 0.0, 0.36], [x, 0.12, 0.5], 0.017), capsule([x, 0.12, 0.5], [x, 0.2, 0.44], 0.015), pole([x, 0, -0.24], [x, 0.12, -0.2], 0.014), pole([x, 0, 0.2], [x, 0.12, 0.18], 0.014)])), brass)
      .add(uneven(melted(0.05, sphere(0, 0.45, -0.24, 0.17), sphere(0.02, 0.62, -0.26, 0.08)), 0.02, 9, 3), { mat: kit.mat("sack", { surface: "wood", gain: 1.3, grain: 0.1 }), tone: 1 })
      .add(box(0.08, 0.66, -0.16, 0.055, 0.055, 0.05, 0.008), (x) => (Math.abs(x - 0.08) < 0.016 ? red : leaf))
      .with(person(kit, { coat: "leaf", legs: "cloth", hat: "hood", hatMat: "leaf", sits: true }), [0, 0.22, 0.1], 0, 0.85),
    S,
    { yaw: Math.PI / 2, size: 1.05, part: sleigh }
  );
  const reindeer = (): Thing => {
    const t = beast(kit, { coat: "wood", long: 0.19, wide: 0.07, deep: 0.075, legs: 0.18, neck: [0.05, 0.15], head: 0.07, snout: "sand", tail: "short", ears: "side", thick: 0.021, paint: (_x, y) => ({ mat: wood, tone: y < 0.2 ? 0.85 : 1.15 }) });
    for (const s of [-1, 1]) t.add(together(capsule([s * 0.025, 0.47, 0.17], [s * 0.1, 0.62, 0.12], 0.011), capsule([s * 0.07, 0.56, 0.14], [s * 0.13, 0.59, 0.2], 0.01), capsule([s * 0.1, 0.62, 0.12], [s * 0.06, 0.7, 0.14], 0.01), capsule([s * 0.1, 0.62, 0.12], [s * 0.15, 0.69, 0.08], 0.01)), dark);
    return t.add(ring(0, 0.36, 0.15, 0.055, 0.016), red);
  };
  for (const [i, side] of [[0, -1], [0, 1], [1, -1], [1, 1]]) scene.put(reindeer(), [S[0] + 0.76 + i * 0.52, S[1] + 0.05 + i * 0.12, S[2] + side * 0.15], { yaw: Math.PI / 2, size: 0.92, part: sleigh });
  const reins = new Thing();
  for (const side of [-1, 1]) for (let i = 0; i <= 70; i++) { const u = i / 70; reins.disc({ at: [0.16 + u * 1.3, 0.38 + 0.12 * u - 0.12 * 4 * u * (1 - u) * 0.5, side * (0.06 + 0.12 * u)], faces: [0, 0.5, 1], r: 0.012, mat: brass, light: [1, 1, 0.2, 0] }); }
  scene.put(reins, S, { part: sleigh });

  // ── a tree with coloured lights, a reindeer that has the evening off, a postbox ──
  const T = on(1.78, 0.35, -0.04);
  scene.put(kit.pine(1.55, 0.56, { snow: 0.35 }), T);
  const lights = [kit.mat("lit2"), kit.mat("lamp red", { surface: "cloth", gain: 1.35, glow: 0.92, group: 1 }), kit.mat("lamp blue", { surface: "water", gain: 1.3, glow: 0.92, group: 1 }), kit.mat("lamp green", { surface: "grass", gain: 1.6, glow: 0.92, group: 1 })];
  for (let i = 0; i < 46; i++) {
    const [u, a] = [i / 45, i * 2.4];
    const [r, y] = [0.54 * (1 - u * 0.86) + 0.02, 0.3 + u * 1.12];
    scene.add(sphere(T[0] + Math.cos(a) * r, T[1] + y - 0.05, T[2] + Math.sin(a) * r, 0.034), lights[i % 4], { shadow: false });
  }
  scene.put(new Thing().add(shape((x, y, z) => { const a = Math.atan2(x, y); return Math.max(flat(x, y) - 0.075 - 0.05 * Math.cos(a * 5), Math.abs(z) - 0.024) * 0.6; }, [0, 0, 0], 0.15), lights[0], { shadow: false }).lamp([0, -0.05, 0.12], { reach: 0.9, power: 0.8, group: 1, halo: 0.5 }), [T[0], T[1] + 1.62, T[2]], { yaw: 0.3 });
  scene.lamp([T[0] + 0.2, T[1] + 0.55, T[2] + 0.62], { reach: 1.1, power: 0.9, group: 1 });
  const D = on(-1.92, 0.92, -0.01);
  const deer = scene.part({ pivot: [D[0], D[1], D[2]], axis: [1, 0, 0] });
  scene.put(reindeer(), D, { yaw: 0.75, size: 1.35, part: deer, looks: 0.5 });
  scene.put(new Thing().add(without(cylinder(0, 0.08, 0, 0.1, 0.08, 0.01), cylinder(0, 0.13, 0, 0.075, 0.08)), { mat: kit.mat("metal"), tone: 1.1 }).add(together(...[0, 1, 2, 3].map((i) => capsule([-0.04 + i * 0.026, 0.1, 0.02 * (i % 2)], [-0.06 + i * 0.045, 0.2, 0.03 * (i % 2)], 0.018))), kit.mat("roof")), on(-1.52, 1.32), {});
  const P = on(0.72, 1.42);
  scene.put(new Thing().add(pole([0, -0.05, 0], [0, 0.34, 0], 0.028), wood).add(melted(0.02, box(0, 0.42, 0, 0.09, 0.07, 0.14, 0.03), tipped(cylinder(0, 0.48, 0, 0.088, 0.138, 0.01), [0, 0.48, 0], [1, 0, 0], Math.PI / 2)), (_x, y, z) => (z > 0.12 && y > 0.45 && y < 0.5 ? black : { mat: red, tone: 1.08 })).add(ellipsoid(0, 0.575, 0, 0.09, 0.03, 0.14), snow), P, { yaw: 0.3 });
  const letterAt: Vec3 = [P[0] + 0.04, P[1] + 0.47, P[2] + 0.13];
  const letter = scene.part({ pivot: letterAt, axis: [0, 0, 1], near: { reach: 0.32, turn: 0.35, move: [0, 0.05, 0.02], stays: 0.6 } });
  scene.add(box(letterAt[0], letterAt[1], letterAt[2], 0.12, 0.08, 0.014, 0.003), (x, y) => (flat(x - letterAt[0], y - letterAt[1]) < 0.034 ? red : { mat: kit.mat("paper", { surface: "snow", gain: 1.2, glow: 0.75 }), tone: 1 }), { part: letter });
  scene.put(kit.fence([on(-2.4, 0.2), on(-2.42, 0.8), on(-2.15, 1.55), on(-1.62, 1.95)], { h: 0.24 }), [0, 0, 0]);
  scene.put(kit.pine(0.85, 0.32, { snow: 0.6 }), on(-2.12, -0.62, -0.03));
  scene.put(kit.pine(1.1, 0.4, { snow: 0.6 }), on(1.72, -1.05, -0.03));
  scene.put(kit.lampPost(0.74, { reach: 0.9 }), on(-0.55, 1.95));

  kit.falling(260, [2.5, 2.05], land.ground, ["snow"], { r: 0.022, height: 3.5, sway: 0.09, wind: 0.2, inside: (x, z) => land.edge(x, z) < -0.05 });

  const star = kit.mat("spark", { surface: "light", gain: 1.2, glow: 1, soft: true });
  const powder = kit.mat("powder", { surface: "snow", gain: 1.2, soft: true });
  const trail = scene.burst({ at: [S[0] - 0.1, S[1] + 0.1, S[2]], count: 190, mat: [star, star, powder], r: 0.03, speed: 0.75, gravity: 0.3, seconds: 2.2, spread: 0.9, way: [-1, 0.1, 0], wide: 0.4, light: [1, 1, 0, 0] });
  const soot = scene.burst({ at: [C[0], C[1] + 0.1, C[2]], count: 90, mat: [kit.mat("soot", { surface: "metal", gain: 0.5, soft: true }), kit.mat("smoke")], r: 0.06, speed: 0.75, gravity: 0.35, seconds: 1.5, spread: 0.7, up: 0.3, wide: 0.12 });
  const slide = [-0.75, 0.75].map((x) => scene.burst({ at: [H[0] + x, eave[1] + 0.22, eave[2] + 0.02], count: 170, mat: [powder, snow], r: 0.05, speed: 0.5, gravity: 2.6, seconds: 1.1, spread: 0.5, way: [0, -0.1, 1], wide: 0.55 }));
  const thanks = scene.burst({ at: [D[0] + 0.25, D[1] + 0.95, D[2] + 0.25], count: 13, mat: kit.mat("heart", { surface: "cloth", gain: 1.4, glow: 0.6, soft: true }), r: 0.04, speed: 0.55, gravity: -0.12, seconds: 1.7, spread: 0.6, light: [1, 1, 0, 0] });
  scene.spot("Send the sleigh off", { who: flight, at: [S[0] + 0.35, S[1] + 0.3, S[2]] }, 0.55, act.spin({ who: flight, through: [H[0] - 0.05, 2.4, -1.2], along: [0, 1, 0] }, 9, 1), act.bow({ who: flight }, 9, [0, 0.45, 0]), act.burst(trail, 0.4), act.burst(trail, 1.4));
  scene.spot("Push Santa down the chimney", [C[0], C[1] + 0.28, C[2]], 0.34, act.go(santa, 3.6, { move: [0, -0.62, 0] }), act.swing(santa, 0.9, { turn: 0.22 }), act.burst(soot, 0.85), act.burst(soot, 2.5));
  scene.spot("Slide the snow off the roof", [H[0] + 0.55, h + 0.42, H[2] + 0.62], 0.42, act.burst(slide[0], 0.1), act.burst(slide[1], 0.35), act.burst(slide[0], 0.7));
  scene.spot("Feed the reindeer", [D[0] + 0.1, D[1] + 0.5, D[2] + 0.12], 0.36, act.swing(deer, 1.8, { turn: 0.32 }), act.hop(deer, 0.45, 0.12, { after: 0.7 }), act.burst(thanks, 0.6), act.burst(thanks, 1.2));
  scene.spot("Post a letter to Santa", [P[0], P[1] + 0.42, P[2]], 0.25, act.go(letter, 6, { move: [C[0] - letterAt[0], C[1] + 0.35 - letterAt[1], C[2] - letterAt[2] + 0.35], turn: 0.5 }), act.bow(letter, 2.3, [0.9, 0.35, 0.3]));
  scene.spot("Switch the tree lights", [T[0], T[1] + 0.85, T[2] + 0.3], 0.5, act.lamps(1));
  scene.spot("Switch the fairy lights", [H[0] + 0.4, 0.6, H[2] + d + 0.1], 0.46, act.lamps(0));
  return scene;
}

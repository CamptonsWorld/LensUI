import { dogOf, running, watching, catOf, type RunsOptions } from "../animals";
import { burstOf, HEART, NOTE, person, pictures } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

/** Half the width and the depth of the lawn. */
const [W, D] = [3.15, 2.25];

export function dogPark(): Scene {
  const scene = new Scene("dog-park", "Dog park", { rock: "#A9A6A0", grass: "#79BE50", wall: "#F6E7CF", roof: "#D9733B", wood: "#8F5B3A", water: "#58BEE8", light: "#FFD34F", pine: "#3E6E4C", cloth: "#D9483F", bloom: "#F48FAE", metal: "#7C8AA0", snow: "#F7F5F0" });
  scene.about = "Five dogs off the lead on a summer lawn. They come running to wherever you point.";
  scene.words = "dogs puppy corgi dalmatian dachshund sausage poodle husky pets animals park lawn summer play hot dog squirrel follow pointer chase";
  scene.view = { yaw: 0.26, pitch: 0.42, distance: 17, target: [0, 0.4, 0] };
  scene.light = "day";
  scene.key = [-0.5, 0.72, 0.48];
  scene.lampColour = "#FFE2A8";
  scene.sky = skyLike("pack-kanagawa-wave", { stops: ["#4AA6B8", "#8FD0B4", "#D2EBB4", "#FFF1C4", "#FFFBEA"], brightness: 1 });
  const kit = new Kit(scene, 1201);
  const [white, black, wood, dark, leaf, red, brass, metal, stone] = (["white", "black", "wood", "dark", "leaf", "cloth", "brass", "metal", "stone"] as const).map((name) => kit.mat(name));
  const mown = kit.mat("mown", { surface: "grass", gain: 0.9, grain: 0.1 });
  const gravel = kit.mat("gravel", { surface: "wall", gain: 0.82, grain: 0.16 });
  const orange = kit.mat("fox", { surface: "roof", gain: 1.02, grain: 0.06 });
  const brown = kit.mat("cocoa", { surface: "wood", gain: 0.82, grain: 0.06 });
  const tan = kit.mat("tan", { surface: "wall", gain: 0.72, grain: 0.05 });
  const milk = kit.mat("milk", { surface: "snow", gain: 0.98, glow: 0.1, grain: 0.04 });
  const rose = kit.mat("rose", { surface: "bloom", gain: 0.96, glow: 0.06, grain: 0.05 });
  const grey = kit.mat("fog", { surface: "metal", gain: 1, grain: 0.05 });
  const blue = kit.mat("blue", { surface: "water", gain: 0.92, grain: 0.04 });
  const yellow = kit.mat("yellow", { surface: "light", gain: 0.94, grain: 0.04 });

  // ── the lawn, mown in stripes, with a path along the back ──
  const path = (x: number, z: number) => Math.abs(z + 1.12 + 0.16 * Math.sin(x * 1.1 + 0.6)) - 0.27;
  kit.slab({ w: W, d: D, deep: 0.46, paint: (x, z) => {
    if (path(x, z) < 0) return { mat: gravel, tone: 0.98 + 0.16 * noise(x * 9, 1, z * 9) };
    if (path(x, z) < 0.05) return { mat: stone, tone: 1.1 };
    return { mat: mown, tone: (fract((x + z * 0.35) / 1.3) < 0.5 ? 0.9 : 1.04) + 0.08 * noise(x * 7, 2, z * 7) };
  } });
  const clear = (x: number, z: number) => path(x, z) > 0.12 && (z < -1.5 || z > 1.85 || Math.abs(x) > 2.75);
  kit.tufts(210, [W - 0.12, D - 0.12], () => 0, clear, { flowers: ["white", yellow, rose], often: 0.4, tall: 0.12 });

  // ── who runs about ──
  const lawn: Pick<RunsOptions, "from" | "to" | "strolls"> = { from: [-2.5, 0, -0.45], to: [2.5, 0, 1.75], strolls: 32 };
  const corgi = running(scene, kit, dogOf(kit, { coat: orange, marks: milk, pattern: "bib", ears: "up", tail: "stub", legs: 0.115, long: 1.2, collar: blue }), [-1.75, 0, 1.12], { yaw: 0.55, size: 1.45, ...lawn, speed: 2.4, beside: [-0.85, 0, 0.12], leap: 0.7 });
  const spotty = running(scene, kit, dogOf(kit, { coat: milk, marks: black, pattern: "spots", ears: "down", tail: "flag", legs: 0.27, collar: red }), [-0.8, 0, 0.05], { yaw: 0.25, size: 1.36, ...lawn, speed: 3.6, beside: [-0.5, 0, -0.72], start: 1 });
  const sausage = running(scene, kit, dogOf(kit, { coat: brown, marks: brown, pattern: "plain", ears: "down", tail: "flag", legs: 0.08, long: 1.7, collar: yellow }), [0.12, 0, 1.3], { yaw: 0.75, size: 1.42, ...lawn, speed: 2, beside: [0.03, 0, -0.3], leap: 0.6, start: 2 });
  const poodle = running(scene, kit, dogOf(kit, { coat: rose, tail: "puff", curls: true, legs: 0.2, collar: white }), [1.0, 0, 0.22], { yaw: -0.25, size: 1.36, ...lawn, speed: 2.8, beside: [0.55, 0, -0.72], start: 3 });
  const husky = running(scene, kit, dogOf(kit, { coat: grey, marks: milk, pattern: "bib", ears: "up", tail: "curl", legs: 0.21, collar: red }), [2.0, 0, 1.08], { yaw: -0.5, size: 1.42, ...lawn, speed: 3.2, beside: [0.9, 0, 0.08], start: 4 });

  // ── the oak with somebody in it, and a bench below ──
  const [ox, oz] = [-2.25, -1.72];
  const oak = scene.part({ pivot: [ox, 1.0, oz], axis: [0, 0, 1] });
  scene.add(melted(0.12, pole([ox, -0.05, oz], [ox + 0.03, 1.15, oz], 0.17, 0.12), pole([ox, 0.8, oz], [ox - 0.4, 1.35, oz + 0.05], 0.08, 0.05), pole([ox + 0.02, 0.85, oz], [ox + 0.5, 1.38, oz + 0.1], 0.08, 0.05)), (x, y, z) => ({ mat: flat(x - ox - 0.03, y - 0.72) < 0.075 && z > oz ? black : wood, tone: 0.92 + 0.16 * noise(x * 14, y * 4, z * 14) }));
  scene.put(kit.tree(0.1, 0.74, { mat: leaf, airy: 0.15 }), [ox + 0.04, 1.32, oz], { size: 1.12, part: oak });
  const squirrel = new Thing()
    .add(melted(0.03, ellipsoid(0, 0.07, 0, 0.05, 0.07, 0.05), sphere(0, 0.155, 0.02, 0.046)), orange)
    .add(melted(0.03, pole([0, 0.04, -0.05], [0, 0.17, -0.1], 0.03, 0.045), sphere(0, 0.22, -0.075, 0.045)), { mat: orange, tone: 0.86 })
    .add(together(sphere(-0.022, 0.166, 0.058, 0.011), sphere(0.022, 0.166, 0.058, 0.011)), black);
  const peeks = scene.part({ pivot: [ox + 0.1, 1.4, oz], shown: [0, 0.56, 0] });
  scene.put(squirrel, [ox + 0.1, 1.26, oz], { size: 1.5, part: peeks });
  scene.put(kit.bench(0.4), [-1.2, 0, -1.72], { size: 1.35, yaw: 0.02 });
  const reader = scene.part({ pivot: [-1.32, 0.3, -1.7], axis: [0, 0, 1], swing: 0.03, beats: 3 });
  scene.put(person(kit, { coat: blue, legs: dark, hat: "straw", hatMat: yellow, sits: true }), [-1.34, 0.2, -1.64], { size: 1.65, part: reader });
  scene.add(tipped(box(-1.34, 0.62, -1.36, 0.17, 0.12, 0.012), [-1.34, 0.62, -1.36], [1, 0, 0], -0.25), (x, y) => ({ mat: fract(y / 0.05) < 0.3 && Math.abs(x + 1.34) > 0.02 ? metal : white, tone: 1 }), { part: reader });

  // ── hot dogs ──
  const [sx, sz] = [1.72, -1.74];
  scene.add(box(sx, 0.3, sz, 0.46, 0.2, 0.22, 0.02), (x, y) => ({ mat: y > 0.44 ? metal : fract((x + 5) / 0.23) < 0.5 ? red : white, tone: 1 }));
  for (const s of [-1, 1]) scene.add(tipped(cylinder(sx + s * 0.32, 0.12, sz + 0.23, 0.12, 0.025), [sx + s * 0.32, 0.12, sz + 0.23], [1, 0, 0], Math.PI / 2), (x, y) => ({ mat: flat(x - sx - s * 0.32, y - 0.12) < 0.04 ? brass : dark, tone: 1 }));
  scene.add(pole([sx - 0.36, 0.45, sz], [sx - 0.36, 1.32, sz], 0.022), metal);
  scene.add(shape((x, y, z) => Math.max(flat(x - sx + 0.36, z - sz) - 0.62 + (y - 1.2) * 1.5, 1.2 - y, Math.abs(y - 1.42 + 0.62 * flat(x - sx + 0.36, z - sz) ** 2 * 0.7) - 0.022) * 0.6, [sx - 0.36, 1.3, sz], 0.7), (x, _y, z) => ({ mat: fract((Math.atan2(z - sz, x - sx + 0.36) / (Math.PI * 2)) * 6) < 0.5 ? red : yellow, tone: 1.05 }));
  const sign = scene.part({ pivot: [sx + 0.3, 1.06, sz], axis: [0, 0, 1], swing: 0.05, beats: 4 });
  scene.add(pole([sx + 0.3, 0.45, sz], [sx + 0.3, 1.0, sz], 0.02), metal);
  scene.add(capsule([sx + 0.06, 1.08, sz], [sx + 0.54, 1.08, sz], 0.115), (_x, y) => ({ mat: tan, tone: y > 1.11 ? 1.15 : 1 }), { part: sign });
  scene.add(capsule([sx - 0.02, 1.125, sz + 0.03], [sx + 0.62, 1.125, sz + 0.03], 0.07), (x, y, z) => ({ mat: Math.abs(z - sz - 0.03 - 0.028 * Math.sin(x * 26)) < 0.017 && y > 1.16 ? yellow : red, tone: 1.05 }), { part: sign });
  const cook = scene.part({ pivot: [sx + 0.72, 0, sz], axis: [0, 0, 1], swing: 0.03, beats: 4, start: 1 });
  scene.put(person(kit, { coat: white, legs: dark, hat: "cap", hatMat: red, wave: true }), [sx + 0.72, 0, sz], { yaw: -0.2, size: 1.95, part: cook });
  scene.put(kit.steam(14, 0.12), [sx + 0.1, 0.5, sz]);
  const puff = scene.burst({ at: [sx + 0.1, 0.55, sz + 0.1], count: 26, mat: [kit.mat("mist"), white], r: 0.05, speed: 0.9, gravity: -0.3, seconds: 1.8, spread: 0.4, wide: 0.16 });

  // ── things to climb: a seesaw, a tunnel and a row of poles ──
  const tips = scene.part({ pivot: [0.35, 0.24, -1.72], axis: [0, 0, 1] });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - 0.35) * 0.8 + (y - 0.24) * 0.62, -y, Math.abs(z + 1.72) - 0.13) * 0.8, [0.35, 0.12, -1.72], 0.36), { mat: yellow, tone: 0.95 });
  scene.add(tipped(box(0.35, 0.265, -1.72, 0.78, 0.022, 0.15, 0.01), [0.35, 0.24, -1.72], [0, 0, 1], 0.24), (x) => ({ mat: Math.abs(x - 0.35) > 0.52 ? yellow : blue, tone: fract((x + 5) / 0.13) < 0.16 ? 0.76 : 1 }), { part: tips });
  scene.add(without(tipped(cylinder(2.68, 0.27, 0.42, 0.29, 0.5), [2.68, 0.27, 0.42], [1, 0, 0], Math.PI / 2), tipped(cylinder(2.68, 0.27, 0.42, 0.235, 0.7), [2.68, 0.27, 0.42], [1, 0, 0], Math.PI / 2)), (x, y, z, nx, ny) => ({ mat: (x - 2.68) * nx + (y - 0.27) * ny < 0 ? dark : fract((z + 5) / 0.16) < 0.5 ? blue : yellow, tone: 1 }));
  [-2.72, -2.72, -2.72, -2.72].forEach((x, i) => scene.add(pole([x, 0, -0.42 + i * 0.36], [x, 0.52, -0.42 + i * 0.36], 0.026), (_x, y) => ({ mat: fract(y / 0.17) < 0.5 ? red : white, tone: 1 })));

  // ── a hydrant that everybody likes ──
  const [hx, hz] = [2.72, 1.52];
  scene.add(together(cylinder(hx, 0.16, hz, 0.085, 0.16), sphere(hx, 0.33, hz, 0.085), cylinder(hx, 0.02, hz, 0.12, 0.025), cylinder(hx, 0.3, hz, 0.105, 0.018), capsule([hx - 0.13, 0.22, hz], [hx + 0.13, 0.22, hz], 0.04), cylinder(hx, 0.42, hz, 0.025, 0.03)), (_x, y) => ({ mat: red, tone: y > 0.28 && y < 0.32 ? 1.2 : 1 }));
  const water = scene.burst({ at: [hx, 0.42, hz], count: 90, mat: [kit.mat("splash"), blue, white], r: 0.034, speed: 3.1, gravity: 4.6, seconds: 1.7, spread: 0.3, wide: 0.04 });

  // ── a kennel with somebody small in it ──
  const [kx, kz] = [-0.32, -1.78];
  scene.add(without(box(kx, 0.24, kz, 0.27, 0.24, 0.26, 0.01), together(box(kx, 0.14, kz + 0.2, 0.115, 0.15, 0.3), tipped(cylinder(kx, 0.28, kz + 0.2, 0.115, 0.3), [kx, 0.28, kz + 0.2], [1, 0, 0], Math.PI / 2))), (x, y, z) => ({ mat: z < kz + 0.24 && flat(x - kx, Math.max(0, y - 0.28)) < 0.125 ? black : blue, tone: fract(y / 0.1) < 0.14 ? 0.8 : 1 }));
  scene.add(shape((x, y, z) => Math.max(Math.abs(Math.abs(x - kx) * 0.72 + y - 0.7) - 0.03, 0.44 - y, Math.abs(z - kz) - 0.33) * 0.78, [kx, 0.56, kz], 0.5), { mat: red, tone: 1 });
  scene.add(together(...[-1, 1].flatMap((s) => [sphere(kx + s * 0.055, 0.525, kz + 0.275, 0.022), sphere(kx + s * 0.055, 0.495, kz + 0.275, 0.022)]), box(kx, 0.51, kz + 0.275, 0.05, 0.012, 0.012)), white);
  const pup = dogOf(kit, { coat: tan, marks: brown, pattern: "saddle", legs: 0.09, collar: red });
  const out = scene.part({ pivot: [kx, 0, kz], shown: [0, 0, 0.5] });
  scene.put(new Thing().with(pup.body).with(pup.head, pup.neck).with(pup.front).with(pup.hind), [kx, 0, kz - 0.02], { size: 0.78, part: out });

  // ── a fence at the back, and a cat that has seen enough dogs ──
  scene.put(kit.fence([[-W + 0.1, 0, -D + 0.12], [W - 0.1, 0, -D + 0.12]], { h: 0.44, rails: [0.16, 0.34], mat: white }));
  watching(scene, catOf(kit, { coat: black, marks: white, pattern: "socks", pose: "sits" }), [0.72, 0.5, -D + 0.12], { yaw: 0.1, size: 0.86, most: 0.9 });
  scene.add(box(0.72, 0.48, -D + 0.12, 0.22, 0.022, 0.13), white);
  for (const x of [-2.86, 2.86]) scene.put(kit.lampPost(1.05), [x, 0, x < 0 ? -0.86 : -0.86]);

  // ── what flies about ──
  const disc = scene.part({ pivot: [-2.5, 0.05, 1.85], turns: 0 });
  scene.add(shape((x, y, z) => Math.max(flat(x + 2.5, z - 1.85) - 0.15, Math.abs(y - 0.05) - 0.026 + 0.03 * (flat(x + 2.5, z - 1.85) / 0.15) ** 4) * 0.7, [-2.5, 0.05, 1.85], 0.18), (x, _y, z) => ({ mat: flat(x + 2.5, z - 1.85) < 0.06 ? white : rose, tone: 1.05 }), { part: disc });
  scene.add(sphere(1.55, 0.06, 1.95, 0.062), (x, y) => ({ mat: Math.abs(x - 1.55 - 0.03 * Math.sin(y * 60)) < 0.01 ? white : yellow, tone: 1.1 }));
  kit.butterflies(5, [-1.6, 0.8, 1.3], 0.8, [white, yellow]);
  const hearts = burstOf(scene, { speed: 0.75, gravity: -0.1, seconds: 2, whole: true, who: corgi.who, at: [-1.75, 0.75, 1.12] }, pictures(HEART, { x: red }, [-1, 0, 1].map((k) => ({ at: [-1.75 + k * 0.22, 0.95 + 0.08 * Math.abs(k), 1.2] as Vec3, way: [k * 0.35, 0.94, 0] as Vec3, start: 0.12 * (k + 1) }))));
  const song = burstOf(scene, { speed: 0.8, gravity: -0.1, seconds: 2.2, whole: true, who: husky.who, at: [2.0, 0.85, 1.08] }, pictures(NOTE, { x: blue }, [0, 1, 2].map((k) => ({ at: [2.0 + (k - 1) * 0.22, 1.1, 1.2] as Vec3, way: [(k - 1) * 0.4, 0.9, 0] as Vec3, start: 0.2 * k }))));
  const leaves = scene.burst({ at: [ox + 0.1, 1.5, oz + 0.3], count: 60, mat: [leaf, mown, orange], r: 0.034, speed: 0.7, gravity: 1.1, seconds: 2.2, spread: 1.4, wide: 0.5 });

  // ── what a touch does ──
  const all = (who: number, more: object = {}) => ({ who, ...more });
  scene.spot("Pet the corgi", { who: corgi.who, at: [-1.75, 0.45, 1.12] }, 0.36, act.hop(all(corgi.who), 0.4, 0.14), act.hop(all(corgi.who), 0.4, 0.14, { after: 0.42 }), act.burst(hearts, 0.1));
  scene.spot("Let the dalmatian leap", { who: spotty.who, at: [-0.8, 0.55, 0.05] }, 0.36, act.hop(all(spotty.who), 0.9, 0.75, { turn: 0 }), act.swing(spotty.head, 0.9, { turn: -0.4 }));
  scene.spot("Roll the dachshund over", { who: sausage.who, at: [0.12, 0.32, 1.3] }, 0.36, act.spin(all(sausage.who, { through: [0.12, 0.25, 1.3], along: [Math.sin(0.75), 0, Math.cos(0.75)] }), 1.3, 1, { move: [0, 0.18, 0] }));
  scene.spot("Let the poodle twirl", { who: poodle.who, at: [1.0, 0.55, 0.22] }, 0.36, act.spin(all(poodle.who), 1.4, 2, { move: [0, 0.16, 0] }));
  scene.spot("Ask the husky to sing", { who: husky.who, at: [2.0, 0.55, 1.08] }, 0.36, act.go(husky.head, 2.4, { turn: -0.75 }), act.burst(song, 0.5));
  scene.spot("Shake the squirrel's oak", [ox + 0.05, 1.2, oz], 0.62, act.swing(oak, 1.6, { turn: 0.06 }), act.burst(leaves), act.go(peeks, 3, { move: [0, 0.56, 0], after: 0.3 }), act.swing(peeks, 1.6, { turn: 0.5, after: 1.4 }));
  scene.spot("Call the puppy out", [kx, 0.32, kz + 0.2], 0.32, act.go(out, 3.2, { move: [0, 0, 0.62] }), act.hop(out, 0.35, 0.12, { after: 1.35 }));
  scene.spot("Tip the seesaw", [0.35, 0.28, -1.72], 0.5, act.flip(tips, 0.7, { turn: -0.48 }));
  scene.spot("Order a hot dog", [sx + 0.05, 0.8, sz], 0.5, act.hop(cook, 0.5, 0.14), act.swing(sign, 1.8, { turn: 0.24 }), act.burst(puff, 0.2));
  scene.spot("Open the hydrant", [hx, 0.25, hz], 0.24, act.burst(water));
  scene.spot("Throw the frisbee", [-2.5, 0.08, 1.85], 0.26, act.go(disc, 3, { move: [3.4, 0.9, -2.4], turn: 26 }), act.bow(disc, 3, [0.6, 0.35, 0.8]));
  scene.spot("Switch the park lamps", [-2.86, 0.95, -0.86], 0.24, act.lamps(1));
  return scene;
}

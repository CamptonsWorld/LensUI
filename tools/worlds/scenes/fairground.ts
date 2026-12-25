import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, comes, leaning, person, upright } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, type Vec3, without } from "../shapes";

export function fairground(): Scene {
  const scene = new Scene("fairground", "Fairground", { rock: "#6A6886", grass: "#4E7F5C", wall: "#F3E6CF", roof: "#F2A03D", wood: "#7D5342", water: "#46B8E0", light: "#FFD676", pine: "#3E6E5E", cloth: "#E23E57", bloom: "#F58AC0", metal: "#8C93B4", snow: "#FFF8EE" });
  scene.about = "A big wheel, a carousel, striped tents and fireworks you can set off.";
  scene.words = "funfair carnival amusement park ferris merry-go-round festival";
  scene.view = { yaw: 0.36, pitch: 0.3, distance: 17, target: [0, 0.95, 0] };
  scene.sky = skyLike("light-festival", { stops: ["#0A0A26", "#1D1650", "#4B2A7E", "#C45C9A", "#FFD59A"], brightness: 0.82 });
  const kit = new Kit(scene, 127);
  const [red, white, gold, blue, metal, wood, bulb] = [kit.mat("cloth"), kit.mat("white"), kit.mat("brass", { gain: 0.95 }), kit.mat("blue", { surface: "water", gain: 1.05, grain: 0.05 }), kit.mat("metal"), kit.mat("wood"), kit.mat("bulb", { surface: "light", gain: 1, glow: 1, group: 0, soft: true })];

  // ── grass with a trodden path ──
  const path = (x: number, z: number) => Math.min(Math.abs(z - 0.75 - 0.18 * Math.sin(x * 1.4)) - 0.3, Math.max(Math.abs(x + 0.35 + 0.1 * Math.sin(z * 3)) - 0.24, -z - 0.6));
  const hill = kit.slab({
    w: 2.95,
    d: 2.0,
    deep: 0.62,
    hill: (x, z) => 0.03 * noise(x * 1.3, 1, z * 1.3),
    paint: (x, z) => (path(x, z) < 0.06 * noise(x * 6, 2, z * 6) ? { mat: kit.mat("sand"), tone: 0.86 + 0.12 * noise(x * 7, 1, z * 7) } : { mat: kit.mat("grass"), tone: 0.95 + 0.25 * noise(x * 2, 0, z * 2) }),
  });

  // ── the big wheel, facing the front ──
  const hub: Vec3 = [-1.35, 1.62, -0.95];
  const R = 1.28;
  const spin = scene.part({ pivot: hub, axis: [0, 0, 1], turns: -1 });
  for (const z of [-0.13, 0.13]) {
    scene.add(shape((x, y, Z) => flat(flat(x - hub[0], y - hub[1]) - R, Z - hub[2] - z) - 0.024, [hub[0], hub[1], hub[2] + z], R + 0.05), red, { part: spin });
    scene.add(shape((x, y, Z) => flat(flat(x - hub[0], y - hub[1]) - R * 0.52, Z - hub[2] - z) - 0.016, [hub[0], hub[1], hub[2] + z], R * 0.55), white, { part: spin });
    for (let i = 0; i < 12; i++) scene.add(pole([hub[0], hub[1], hub[2] + z], [hub[0] + Math.cos(i * 0.5236) * R, hub[1] + Math.sin(i * 0.5236) * R, hub[2] + z], 0.013), white, { part: spin });
  }
  const pods = [red, gold, blue, kit.mat("bloom"), kit.mat("leaf"), kit.mat("roof")];
  for (let i = 0; i < 12; i++) {
    const at: Vec3 = [hub[0] + Math.cos(i * 0.5236) * (R + 0.02), hub[1] + Math.sin(i * 0.5236) * (R + 0.02), hub[2]];
    scene.add(ellipsoid(...at, 0.125, 0.125, 0.12), (x, y, z) => (Math.abs(flat(x - at[0], y - at[1]) - 0.075) < 0.02 && z > hub[2] ? white : { mat: pods[i % 6], tone: 1 }), { part: spin });
    // A row of bulbs along each spoke and the rim.
    for (let k = 1; k <= 5; k++) scene.disc({ at: [hub[0] + Math.cos(i * 0.5236) * R * (k / 5.4), hub[1] + Math.sin(i * 0.5236) * R * (k / 5.4), hub[2] + 0.16], faces: [0, 0, 1], r: 0.02, mat: bulb, part: spin, light: [1, 1, 1, 0] });
    for (let k = 1; k <= 3; k++) scene.disc({ at: [hub[0] + Math.cos((i + k / 4) * 0.5236) * R, hub[1] + Math.sin((i + k / 4) * 0.5236) * R, hub[2] + 0.165], faces: [0, 0, 1], r: 0.02, mat: bulb, part: spin, light: [1, 1, 1, 0] });
  }
  scene.add(shape((x, y, z) => Math.max(flat(x - hub[0], y - hub[1]) - 0.13, Math.abs(z - hub[2]) - 0.21), hub, 0.26), (x, y) => (flat(x - hub[0], y - hub[1]) < 0.07 ? gold : red));
  for (const z of [-0.24, 0.24]) for (const x of [-0.72, 0.72]) scene.add(pole([hub[0] + x, 0, hub[2] + z * 1.5], [hub[0], hub[1], hub[2] + z * 0.8], 0.045, 0.034), metal);
  scene.add(box(hub[0], 0.08, hub[2], 0.85, 0.08, 0.42, 0.02), (x, _y, z, _nx, ny) => (ny > 0.5 ? { mat: wood, tone: fract(x / 0.1) < 0.14 ? 0.68 : 1.1 } : { mat: fract((x + z) / 0.16) < 0.5 ? red : white, tone: 0.9 }));
  scene.lamp([hub[0], hub[1], hub[2] + 0.55], { reach: 1.8, power: 1, halo: 0.5 });
  scene.lamp([hub[0], 0.55, hub[2] + 0.65], { reach: 1, power: 0.9 });

  // ── the carousel ──
  const mid: Vec3 = [1.25, 0, 0.05];
  scene.add(cylinder(mid[0], 0.07, mid[2], 0.86, 0.07, 0.02), (x, _y, z, _nx, ny) => (ny > 0.5 ? { mat: wood, tone: 1.15 } : fract((Math.atan2(z - mid[2], x - mid[0]) / 6.2832) * 14) < 0.5 ? red : white));
  const ride = scene.part({ pivot: mid, turns: 2 });
  const top = new Thing();
  top.add(cylinder(0, 0.62, 0, 0.13, 0.5), (x, y, z) => (fract((Math.atan2(z, x) / 6.2832) * 8 + y * 1.6) < 0.5 ? gold : white));
  top.add(cone(0, 1.36, 0, 0.98, 0.03, 0.24), (x, _y, z) => (fract((Math.atan2(z, x) / 6.2832) * 9) < 0.5 ? red : white));
  top.add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - 0.94) - 0.025, Math.abs(y - 1.07) - 0.07 - 0.03 * Math.cos(Math.atan2(z, x) * 18)), [0, 1.07, 0], 1), (x, _y, z) => (fract((Math.atan2(z, x) / 6.2832) * 9) < 0.5 ? gold : blue));
  top.add(sphere(0, 1.64, 0, 0.055), gold);
  for (let i = 0; i < 18; i++) top.disc({ at: [Math.sin(i * 0.349) * 0.975, 1.13, Math.cos(i * 0.349) * 0.975], faces: [Math.sin(i * 0.349), 0.1, Math.cos(i * 0.349)], r: 0.026, mat: bulb, light: [1, 1, 1, 0] });
  for (let i = 0; i < 6; i++) {
    const a = i * 1.0472;
    const at: Vec3 = [Math.sin(a) * 0.62, 0.2 + 0.09 * (i % 2), Math.cos(a) * 0.62];
    top.add(pole([at[0], 0.12, at[2]], [at[0], 1.15, at[2]], 0.014), gold);
    top.with(beast(kit, { coat: (["white", "bloom", "white"] as const)[i % 3], long: 0.15, wide: 0.055, deep: 0.06, legs: 0.09, neck: [0.02, 0.12], head: 0.055, thick: 0.017, tail: "long", ears: "up" }), at, a + Math.PI / 2, 1.25);
  }
  scene.put(top, mid, { part: ride });
  scene.lamp([mid[0], 0.95, mid[2] + 0.5], { reach: 1.1, power: 1.25, halo: 0.5 });
  scene.lamp([mid[0] - 0.5, 0.85, mid[2] - 0.1], { reach: 0.9, power: 0.7 });

  // ── the show tent ──
  const show: Vec3 = [0.25, 0, -1.35];
  const big = new Thing();
  const stripes = (x: number, z: number) => (fract((Math.atan2(z, x) / 6.2832) * 12 + 0.25) < 0.5 ? red : white);
  big.add(without(cylinder(0, 0.36, 0, 0.6, 0.36), box(0, 0.2, 0.6, 0.15, 0.24, 0.2)), (x, _y, z) => stripes(x, z));
  big.add(shape((x, y, z) => { const u = clamp((y - 0.7) / 0.75, 0, 1); return Math.max(flat(x, z) - 0.72 * (1 - u) ** 1.35 - 0.02, y - 1.46, 0.68 - y) * 0.7; }, [0, 1.05, 0], 0.9), (x, _y, z) => stripes(x, z));
  big.add(cylinder(0, 0.2, 0, 0.45, 0.2), kit.mat("lit"), { shadow: false });
  big.add(pole([0, 1.4, 0], [0, 1.72, 0], 0.014), wood).lamp([0, 0.4, 0.85], { reach: 0.9, power: 1.1 });
  for (let k = 0; k < 4; k++) for (let j = 0; j <= 3 - k; j++) for (const f of [-1, 1]) big.disc({ at: [0.02 + k * 0.05, 1.7 - j * 0.03 - k * 0.012, 0], faces: [0, 0.1, f], r: 0.026, mat: blue, moves: DISC.sway, start: 0.3 + k * 0.2 });
  scene.put(big, show);

  // ── stalls, a balloon seller, people ──
  const stall = (cloth: number, goods: number[]) => {
    const t = new Thing()
      .add(box(0, 0.16, 0, 0.32, 0.16, 0.15, 0.01), (x) => (fract(x / 0.16) < 0.5 ? cloth : white))
      .add(together(...[-0.3, 0.3].map((x) => pole([x, 0.3, 0.1], [x, 0.74, 0.1], 0.016)), ...[-0.3, 0.3].map((x) => pole([x, 0, -0.14], [x, 0.84, -0.14], 0.016))), wood)
      .add(shape((x, y, z) => Math.max(Math.abs(y - 0.8 + z * 0.34) - 0.018, Math.abs(x) - 0.38, Math.abs(z) - 0.24), [0, 0.8, 0], 0.46), (x) => (fract(x / 0.152) < 0.5 ? cloth : white))
      .lamp([0, 0.62, 0.02], { reach: 0.8, power: 1.1 })
      .add(sphere(0, 0.68, 0.02, 0.035), kit.mat("lit"), { shadow: false });
    for (let i = 0; i < 9; i++) t.add(sphere(-0.25 + (i % 5) * 0.125, 0.36 + 0.05 * Math.floor(i / 5), 0.02 + 0.06 * (i % 2), 0.045), goods[i % goods.length]);
    return t;
  };
  scene.put(stall(red, [gold, kit.mat("roof")]), [2.3, 0, 1.35], { yaw: -0.5 });
  scene.put(stall(blue, [kit.mat("bloom"), white]), [-2.35, 0, 0.35], { yaw: 0.35 });
  const seller: Vec3 = [-0.85, hill(-0.85, 1.35), 1.35];
  scene.put(person(kit, { coat: "roof", legs: "dark", hat: "cap", hatMat: "cloth", wave: true }), seller, { yaw: 0.35, looks: 0.8 });
  const hand: Vec3 = [seller[0] + 0.13, 0.42, seller[2] - 0.02];
  const float = scene.part({ pivot: hand, axis: [0, 0, 1], swing: 0.07, beats: 3 });
  const away = [0.6, 1.4].map((start) => scene.part({ pivot: hand, axis: [0, 0, 1], swing: 0.07, beats: 3, start }));
  for (let i = 0; i < 6; i++) {
    const at: Vec3 = [hand[0] + 0.19 * Math.cos(i * 1.2), hand[1] + 0.52 + 0.14 * (i % 3), hand[2] + 0.15 * Math.sin(i * 1.2)];
    const part = i % 3 ? float : away[i / 3];
    scene.add(ellipsoid(at[0], at[1], at[2], 0.105, 0.13, 0.105), pods[i], { part });
    for (let k = 0; k < 14; k++) scene.disc({ at: [0, 1, 2].map((n) => hand[n] + (at[n] - hand[n]) * (k / 14) * 0.86) as Vec3, faces: [0, 0.3, 1], r: 0.008, mat: white, part });
  }
  for (const [x, z, yaw, coat, hat] of [[0.35, 0.85, 2.6, "water", "none"], [0.55, 0.92, 3.2, "bloom", "hood"], [-1.6, 0.6, 3.0, "cloth", "none"], [1.75, 1.35, 1.2, "leaf", "cap"]] as const) scene.put(person(kit, { coat, legs: "iron", hat, hatMat: "wood" }), [x, hill(x, z), z], { yaw, looks: 0.9 });

  // ── strings of light between poles ──
  const poles: Vec3[] = [[-2.75, 1.35, 1.6], [-1.3, 1.45, 1.82], [0.3, 1.5, 1.85], [1.75, 1.45, 1.82], [2.8, 1.35, 0.6], [2.75, 1.4, -1.3]];
  for (const p of poles) scene.add(pole([p[0], -0.05, p[2]], p, 0.022, 0.016), wood);
  for (let i = 0; i < poles.length - 1; i++) scene.put(kit.string(poles[i], poles[i + 1], 8, { sag: 0.3 }));
  for (let i = 0; i < poles.length - 1; i++) for (let k = 1; k < 9; k++) {
    const u = k / 9;
    const at = [0, 1, 2].map((n) => poles[i][n] + (poles[i + 1][n] - poles[i][n]) * u) as Vec3;
    scene.disc({ at: [at[0], at[1] - 1.2 * u * (1 - u) - 0.035, at[2]], faces: [0, 0.2, 1], r: 0.032, mat: k % 3 ? bulb : kit.mat("pink bulb", { surface: "bloom", gain: 1.1, glow: 1, group: 0, soft: true }), light: [1, 1, 1, 0] });
  }
  scene.lamp([0.3, 1.15, 1.85], { reach: 1.4, power: 0.8 });
  scene.lamp([-1.9, 1.05, 1.7], { reach: 1.2, power: 0.7 });
  kit.tufts(260, [2.9, 1.95], hill, (x, z) => path(x, z) > 0.08 && !(z < -0.3 && x < -0.4) && flat(x - 1.25, z - 0.05) > 0.95 && flat(x - 0.25, z + 1.35) > 0.75, { flowers: ["white"], often: 0.06 });

  // ── somebody in a cannon, a bell to ring with a hammer ──
  const gun: Vec3 = [-2.3, hill(-2.3, 1.36), 1.36];
  scene.put(
    leaning(new Thing().add(cylinder(0, 0.32, 0, 0.17, 0.37, 0.02), (_x, y) => (y > 0.67 ? kit.mat("dark") : Math.abs(fract(y / 0.24) - 0.5) < 0.12 ? gold : red)), [0, 0, 1], -0.8)
      .add(box(0.02, 0.09, 0, 0.17, 0.1, 0.09, 0.01), wood)
      .add(together(upright(0.02, 0.13, 0.19, 0.13, 0.03), upright(0.02, 0.13, -0.19, 0.13, 0.03)), (x, y) => (flat(x - 0.02, y - 0.13) < 0.04 || flat(x - 0.02, y - 0.13) > 0.1 ? gold : { mat: wood, tone: 0.9 })),
    [gun[0], gun[1] + 0.06, gun[2]]
  );
  const seat: Vec3 = [gun[0] + 0.1, gun[1] + 0.17, gun[2]];
  const flyer = scene.part({ pivot: seat, axis: [0, 0, 1], shown: [1.4, 1.4, 0], near: { reach: 0.4, at: [gun[0] + 0.1, gun[1] + 0.28, gun[2]], move: [0.1, 0.1, 0], stays: 1 } });
  scene.put(leaning(person(kit, { coat: blue, legs: "white", hat: "cap", hatMat: gold, wave: true }), [0, 0, 1], -0.8), seat, { size: 1.05, part: flyer });
  const cushion: Vec3 = [1.14, hill(1.14, 1.55), 1.55];
  scene.add(ellipsoid(cushion[0], cushion[1] + 0.12, cushion[2], 0.42, 0.28, 0.38), (x, _y, z) => (fract((Math.atan2(z - cushion[2], x - cushion[0]) / 6.2832) * 7) < 0.5 ? blue : white));
  const bang = scene.burst({ at: [gun[0] + 0.42, gun[1] + 0.5, gun[2]], count: 110, mat: [kit.mat("smoke"), kit.mat("smoke"), gold], r: 0.06, speed: 1.5, gravity: 0.3, seconds: 1.5, spread: 0.5, wide: 0.05, way: [1, 1, 0] });
  const cheer = scene.burst({ at: [cushion[0], cushion[1] + 0.3, cushion[2]], count: 120, mat: [red, gold, blue, white], r: 0.024, speed: 1.6, gravity: 1.8, seconds: 2, spread: 0.7, wide: 0.12 });
  const tower: Vec3 = [2.42, hill(2.42, -0.8), -0.8];
  scene.add(box(tower[0], tower[1] + 0.75, tower[2], 0.12, 0.75, 0.035, 0.01), (x, y) => (Math.abs(x - tower[0]) < 0.022 ? kit.mat("dark") : { mat: Math.floor((y - tower[1]) / 0.3) % 2 ? red : white, tone: Math.abs(fract((y - tower[1]) / 0.1) - 0.5) > 0.42 ? 0.75 : 1 }));
  scene.add(together(sphere(tower[0], tower[1] + 1.6, tower[2], 0.1), cylinder(tower[0], tower[1] + 0.06, tower[2] + 0.14, 0.1, 0.05, 0.01)), gold);
  const puck = scene.part({ pivot: [tower[0], tower[1] + 0.2, tower[2] + 0.06], near: { reach: 0.7, at: [tower[0], tower[1] + 0.7, tower[2]], move: [0, 0.42, 0], stays: 0.5 } });
  scene.add(box(tower[0], tower[1] + 0.2, tower[2] + 0.065, 0.055, 0.04, 0.03, 0.01), { mat: kit.mat("leaf"), tone: 1.4 }, { part: puck });
  const strong: Vec3 = [tower[0] - 0.36, tower[1], tower[2] + 0.2];
  scene.put(person(kit, { coat: "roof", legs: "iron", hat: "none" }), strong, { yaw: 1.4, size: 1.1 });
  const grip: Vec3 = [strong[0] + 0.06, strong[1] + 0.3, strong[2] + 0.04];
  const hammer = scene.part({ pivot: grip, axis: [0, 0, 1] });
  scene.add(pole(grip, [grip[0] - 0.02, grip[1] + 0.32, grip[2]], 0.016), wood, { part: hammer });
  scene.add(box(grip[0] - 0.02, grip[1] + 0.35, grip[2], 0.075, 0.045, 0.045, 0.01), kit.mat("dark"), { part: hammer });
  const ding = scene.burst({ at: [tower[0], tower[1] + 1.6, tower[2]], count: 70, mat: [kit.mat("glow"), gold], r: 0.026, speed: 1.2, gravity: 0.9, seconds: 1.4, ball: true, wide: 0.03, light: [1, 1, 0, 0] });
  const popcorn = scene.burst({ at: [2.3, 0.5, 1.35], count: 110, mat: [white, white, gold], r: 0.03, speed: 1.6, gravity: 2.6, seconds: 1.8, spread: 0.65, wide: 0.2 });

  // ── fireworks ──
  const rockets = [[0.55, 2.75, -1.5, red, gold], [2.1, 2.45, -1.2, blue, white], [-2.75, 2.5, -0.6, kit.mat("leaf"), gold], [1.35, 3.1, -1.8, kit.mat("bloom"), gold]] as const;
  const shows = rockets.map(([x, y, z, a, b], i) => scene.burst({ at: [x, y, z], count: 150, mat: [spark(a, i), spark(b, i + 4)], r: 0.036, speed: 1.15, gravity: 0.5, seconds: 2.4, ball: true, wide: 0.01, light: [1, 1, 0, 0] }));
  function spark(of: number, n: number): number {
    const m = scene.materials[of];
    return kit.mat(`spark ${n} ${m.name}`, { surface: m.surface, gain: 1.3, glow: 0.9, soft: true, grain: 0.05 });
  }
  // ── a balloon that somebody has let go ──
  const [shiny, cord] = [kit.mat("heart", { surface: "cloth", gain: 1.2, glow: 0.55, grain: 0.03 }), kit.mat("cord", { surface: "snow", gain: 0.9, glow: 0.4 })];
  const heart = new Thing()
    .add(tipped(melted(0.035, sphere(-0.075, 0.07, 0, 0.09), sphere(0.075, 0.07, 0, 0.09), cone(0, -0.055, 0, 0.012, 0.13, 0.1)), [0, 0, 0], [0, 0, 1], 0.12), shiny, { shadow: false })
    .add(sphere(-0.095, 0.115, 0.07, 0.024), white, { shadow: false });
  for (let i = 0; i < 34; i++) heart.disc({ at: [0.02 * Math.sin(i * 0.36) + 0.02, -0.17 - i * 0.0145, 0], faces: [0, 0, 1], r: 0.0115, mat: cord });
  comes(scene, heart, [0.85, 2.0, 1.5], { size: 1.5, rocks: 0.1, bobs: 0.05, beats: 6, turns: false, from: [-2.4, 0.95, 1.95], to: [2.4, 3.0, 2.0], speed: 0.85, strolls: 15 });

  scene.spot("Set off the fireworks", [show[0], 0.95, show[2]], 0.62, ...shows.map((s, i) => act.burst(s, i * 0.7)));
  scene.spot("Fire the human cannonball", [gun[0] + 0.1, gun[1] + 0.28, gun[2]], 0.38, act.burst(bang, 0.05), act.go(flyer, 5, { move: [3.14, -0.13, 0.19] }), act.bow(flyer, 1.9, [0, 1.9, 0]), act.bow(flyer, 1.9, [0, -0.9, 0], 3.1), act.burst(cheer, 1.75));
  scene.spot("Hit the strength tester", [tower[0], tower[1] + 0.7, tower[2]], 0.42, act.hop(hammer, 0.8, 0, { turn: -1.5 }), act.hop(puck, 1.3, 1.2, { after: 0.4 }), act.burst(ding, 1.05));
  scene.spot("Pop the popcorn", [2.3, 0.5, 1.4], 0.4, act.burst(popcorn), act.burst(popcorn, 1.5));
  scene.spot("Spin the big wheel", hub, 1.1, act.spin(spin, 7, -2));
  scene.spot("Race the carousel", [mid[0], 0.8, mid[2]], 0.85, act.spin(ride, 6, 3));
  scene.spot("Let a balloon go", [hand[0], hand[1] + 0.55, hand[2]], 0.3, act.go(away[0], 9, { move: [-1.5, 2.4, 0.7] }), act.go(away[1], 9, { move: [-1.0, 2.8, 0.9], after: 0.9 }));
  scene.spot("Switch the lights", [0.3, 1.25, 1.85], 0.6, act.lamps(0));
  return scene;
}

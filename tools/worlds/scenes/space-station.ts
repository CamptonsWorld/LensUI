import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { comes } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, length, melted, noise, pole, ring, shape, sphere, tipped, together, type Shape, type Vec3 } from "../shapes";

export function spaceStation(): Scene {
  const scene = new Scene("space-station", "Space station", { rock: "#5E6A86", grass: "#6FC47C", wall: "#E9E4DA", roof: "#F08A3C", wood: "#7A6656", water: "#3E7BE0", light: "#FFD67E", pine: "#2A3F7A", cloth: "#E2574C", bloom: "#F2A5C8", metal: "#A3AEC4", snow: "#FAFCFF" });
  scene.about = "Solar wings, a turning ring, a garden under glass, and a shuttle that flies to your pointer.";
  scene.words = "orbit satellite spaceship spacecraft planet";
  scene.view = { yaw: 0.42, pitch: 0.3, distance: 17, target: [0, 0.6, 0] };
  scene.sky = skyLike("nature-orbit-dawn", { handles: [{ x: 0.22, y: 0.86 }], params: { a: 1.25, b: 0.85 }, stops: ["#02040E", "#0A1638", "#1D4C8C", "#5FB6E0", "#EAF8FF"] });
  const kit = new Kit(scene, 419);
  const [white, metal, iron, gold, red, orange] = [kit.mat("white"), kit.mat("metal"), kit.mat("iron"), kit.mat("brass"), kit.mat("cloth"), kit.mat("roof")];
  const cell = kit.mat("solar cell", { surface: "pine", gain: 1.1, grain: 0.08 });
  const lit = kit.mat("lit");
  const along = (s: Shape): Shape => tipped(s, [0, 0, 0], [0, 0, 1], Math.PI / 2);

  // ── the spine: modules in a row along x ──
  const spine = new Thing();
  const module = (x: number, half: number, r: number, look: (u: number, a: number) => { mat: number; tone: number }) =>
    spine.add(along(cylinder(0, -x, 0, r, half, 0.05)), (X, y, z, nx) => (Math.abs(nx) > 0.75 ? { mat: metal, tone: 0.8 } : look((X - x) / half, Math.atan2(y, z))));
  const windows = (u: number, a: number, n: number) => Math.abs(a - 0.35) < 0.14 && fract((u + 1) * n) > 0.36 && fract((u + 1) * n) < 0.72 && Math.abs(u) < 0.86;
  module(-1.05, 0.56, 0.3, (u, a) => (windows(u, a, 2.5) ? { mat: lit, tone: 1 } : Math.abs(Math.abs(u) - 0.88) < 0.07 ? { mat: orange, tone: 1 } : { mat: white, tone: fract((u + 1) * 3) < 0.06 || fract(a / 0.52) < 0.07 ? 0.74 : 0.98 }));
  module(0.0, 0.34, 0.36, (u, a) => (Math.abs(u) < 0.25 ? { mat: gold, tone: fract(a * 4) < 0.5 ? 1.1 : 0.86 } : { mat: white, tone: fract(a / 0.4) < 0.08 ? 0.74 : 0.98 }));
  module(1.02, 0.52, 0.27, (u, a) => (windows(u, a, 2.5) ? { mat: lit, tone: 1 } : Math.abs(u + 0.1) < 0.1 && a > -0.3 ? { mat: red, tone: 1 } : { mat: metal, tone: fract((u + 1) * 4) < 0.08 ? 0.72 : 1.08 }));
  for (const x of [-0.42, 0.42]) spine.add(along(cylinder(0, -x, 0, 0.17, 0.09)), { mat: iron, tone: 1.2 });
  spine.add(along(cone(0, 1.72, 0, 0.27, 0.13, 0.1)), metal).add(along(cylinder(0, 1.86, 0, 0.14, 0.05)), iron);
  spine.lamp([-1.05, 0.2, 0.75], { reach: 0.7, power: 0.8 }).lamp([1.02, 0.2, 0.7], { reach: 0.7, power: 0.8 });
  scene.put(spine, [0, 0.6, 0]);

  // ── the garden under glass, on top ──
  const G: Vec3 = [0, 1.02, 0];
  scene.add(cylinder(G[0], G[1], G[2], 0.47, 0.09, 0.02), (_x, y) => (Math.abs(y - G[1]) < 0.025 ? orange : metal));
  scene.add(shape((x, y, z) => Math.max((y - G[1] - 0.12 - 0.05 * noise(x * 5, 1, z * 5)) * 0.8, flat(x, z) - 0.43, G[1] + 0.05 - y), [0, G[1] + 0.1, 0], 0.46), (x, _y, z) => ({ mat: kit.mat("grass"), tone: 0.95 + 0.25 * noise(x * 7, 0, z * 7) }));
  scene.put(kit.tree(0.52, 0.2, { mat: "leaf", with: "bloom", lean: 0.02 }), [-0.08, G[1] + 0.12, -0.05]);
  scene.put(kit.bush(0.09, "leaf", { dots: "bloom", dotCount: 6 }), [0.24, G[1] + 0.12, 0.1]);
  scene.put(kit.bush(0.07, "leaf", { dots: "white", dotCount: 6 }), [-0.26, G[1] + 0.12, 0.18]);
  const glass = kit.mat("glass", { surface: "water", gain: 1.2, glow: 0.25, soft: true });
  // Thin ribs, and light caught high on one side.
  for (let i = 0; i < 8; i++) {
    const a = i * 0.7854;
    for (let k = 0; k <= 26; k++) {
      const up = (k / 26) * 1.5708;
      const out: Vec3 = [Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)];
      scene.disc({ at: [out[0] * 0.46, G[1] + 0.08 + out[1] * 0.62, out[2] * 0.46], faces: out, r: 0.013, mat: metal });
    }
  }
  for (let i = 0; i < 46; i++) {
    const [a, up] = [-0.45 + 0.5 * fract(i * 0.618), 0.45 + 0.65 * (i / 46)];
    const out: Vec3 = [Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)];
    if (Math.abs(a + 0.2) > 0.03) scene.disc({ at: [out[0] * 0.47, G[1] + 0.08 + out[1] * 0.63, out[2] * 0.47], faces: out, r: 0.024, mat: glass, light: [1, 1, 0, 0] });
  }
  scene.lamp([0.1, G[1] + 0.5, 0.25], { reach: 0.7, power: 1.1 });

  // ── solar wings on a mast that follows the Sun ──
  const wings = scene.part({ pivot: [0, 0.6, 0], axis: [1, 0, 0], swing: 0.1, beats: 1 });
  for (const side of [-1, 1]) {
    scene.add(pole([side * 1.6, 0.6, 0], [side * 2.05, 0.6, 0], 0.045), metal, { part: wings });
    for (const up of [-1, 1]) {
      scene.add(pole([side * 2.05, 0.6, 0], [side * 2.05, 0.6 + up * 0.18, 0], 0.03), iron, { part: wings });
      scene.add(box(side * 2.05, 0.6 + up * 0.98, 0, 0.36, 0.8, 0.024), (x, y) => {
        const [u, v] = [(x - side * 2.05) / 0.36, (y - 0.6 - up * 0.98) / 0.8];
        if (Math.abs(u) > 0.93 || Math.abs(v) > 0.965 || Math.abs(u) < 0.04) return { mat: gold, tone: 1.05 };
        return { mat: cell, tone: fract((u + 1) * 3) < 0.09 || fract((v + 1) * 6) < 0.08 ? 1.9 : 0.86 + 0.24 * shadeOf(Math.floor((u + 1) * 3), Math.floor((v + 1) * 6) + side * 9) };
      }, { part: wings });
    }
  }

  // ── the ring where people live: it turns, so they stay on the floor ──
  const hub: Vec3 = [0, 0.6, 0];
  const wheel = scene.part({ pivot: hub, axis: [1, 0, 0], turns: 1 });
  const RR = 1.32;
  const round = shape((x, y, z) => { const d = flat(y - hub[1], z) - RR; return Math.max(Math.abs(x) - 0.13, Math.abs(d) - 0.12) - 0.025; }, hub, RR + 0.2);
  scene.add(round, (x, y, z) => {
    const a = Math.atan2(y - hub[1], z);
    const outside = flat(y - hub[1], z) > RR + 0.1;
    if (Math.abs(x) > 0.12 && fract(a / 0.1745) > 0.42 && Math.abs(flat(y - hub[1], z) - RR) < 0.045) return shadeOf(Math.floor(a / 0.1745)) < 0.72 ? lit : { mat: iron, tone: 1.2 };
    return outside && fract(a / 0.5236) < 0.12 ? orange : { mat: white, tone: fract(a / 0.2618) < 0.06 ? 0.72 : 0.98 };
  }, { part: wheel });
  for (let i = 0; i < 4; i++) scene.add(pole([0, hub[1] + Math.cos(i * 1.5708 + 0.4) * 0.34, Math.sin(i * 1.5708 + 0.4) * 0.34], [0, hub[1] + Math.cos(i * 1.5708 + 0.4) * (RR - 0.1), Math.sin(i * 1.5708 + 0.4) * (RR - 0.1)], 0.052), (_x, y, z) => ({ mat: metal, tone: fract(flat(y - hub[1], z) / 0.11) < 0.2 ? 0.7 : 1.05 }), { part: wheel });

  // ── a dish, masts, blinking lights ──
  const dish = scene.part({ pivot: [-1.05, 0.95, -0.1], swing: 0.35, beats: 1, watch: { front: [0, 0, 1], most: 1.3, upright: true } });
  scene.put(new Thing().add(pole([0, 0, 0], [0, 0.16, 0], 0.024), iron).add(tipped(shape((x, y, z) => Math.max(Math.abs(length(x, y - 0.42, z) - 0.24) - 0.016, y - 0.32), [0, 0.24, 0], 0.27), [0, 0.18, 0], [1, 0, 0], 0.75), white).add(tipped(pole([0, 0.18, 0], [0, 0.4, 0], 0.009), [0, 0.18, 0], [1, 0, 0], 0.75), red), [-1.05, 0.88, -0.1], { yaw: -0.4, part: dish });
  for (const [x, y, z, h] of [[1.35, 0.85, 0, 0.5], [-1.5, 0.88, 0, 0.36], [1.2, 0.35, 0.05, -0.45]]) {
    scene.add(pole([x, y, z], [x, y + h, z], 0.012, 0.006), metal);
    scene.disc({ at: [x, y + h + 0.02 * Math.sign(h), z], faces: [0, 0, 1], r: 0.03, mat: red, moves: DISC.twinkle, start: x, light: [1, 1, 1, 0] });
  }

  // ── a shuttle on its way in ──
  const BAY: Vec3 = [2.0, -0.55, 1.15];
  const hull = melted(0.03, capsule([0, 0, -0.32], [0, 0, 0.3], 0.115), ellipsoid(0, -0.02, 0.4, 0.09, 0.075, 0.14));
  const shell = kit.mat("shuttle", { surface: "snow", gain: 0.95, glow: 0.36 });
  const trim = kit.mat("shuttle trim", { surface: "roof", gain: 1, glow: 0.4 });
  const { who: shuttle } = comes(
    scene,
    new Thing()
      .add(hull, (_x, y, z) => (z > 0.36 && y > 0.02 && z < 0.47 ? iron : y < -0.045 ? { mat: iron, tone: 1.1 } : { mat: shell, tone: 1 }))
      .add(shape((x, y, z) => Math.max(Math.abs(y + 0.045) - 0.026, Math.abs(x) - 0.1 - 0.62 * clamp((0.12 - z) / 0.5, 0, 1), -0.42 - z, z - 0.14), [0, -0.045, -0.15], 0.82), (x) => (Math.abs(x) > 0.36 ? trim : { mat: shell, tone: 0.95 }))
      .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.026, y - 0.1 - (-0.14 - z) * 1.1, -0.42 - z, -y, y - 0.36), [0, 0.18, -0.3], 0.26), trim)
      .add(together(sphere(-0.055, 0.02, -0.44, 0.05), sphere(0.055, 0.02, -0.44, 0.05)), iron),
    BAY,
    { yaw: -2.35, size: 1.15, rocks: 0.06, bobs: 0.05, beats: 2, from: [-2.8, -1.5, 1.95], to: [2.9, 2.5, 2.05], speed: 2, strolls: 14 }
  );
  const nozzle: Vec3 = [2.0 - Math.sin(-2.35) * 0.55, -0.53, 1.15 - Math.cos(-2.35) * 0.55];

  // ── somebody outside, on a line ──
  const walker = scene.part({ pivot: [-1.1, -0.35, 1.15], axis: [0.3, 0.2, 1], swing: 0.22, move: [0.09, 0.1, 0], beats: 1 });
  const suit = new Thing()
    .add(melted(0.03, ellipsoid(0, 0.2, 0, 0.085, 0.11, 0.07), capsule([-0.045, 0.1, 0], [-0.075, -0.04, 0.03], 0.036), capsule([0.045, 0.1, 0], [0.09, -0.02, -0.01], 0.036), capsule([-0.08, 0.26, 0], [-0.2, 0.32, 0.05], 0.03), capsule([0.08, 0.26, 0], [0.17, 0.17, 0.08], 0.03)), white)
    .add(sphere(0, 0.37, 0.01, 0.083), (_x, y, z) => (z > 0.035 && Math.abs(y - 0.37) < 0.05 ? { mat: gold, tone: 1.25 } : white))
    .add(box(0, 0.22, -0.085, 0.07, 0.09, 0.035, 0.015), metal)
    .add(together(ring(0, 0.3, 0, 0.055, 0.014), box(0, 0.22, 0.068, 0.03, 0.02, 0.01)), orange);
  scene.put(suit, [-1.1, -0.35, 1.15], { yaw: 0.45, size: 1.3, part: walker, looks: 0.8 });
  for (let i = 0; i <= 60; i++) {
    const u = i / 60;
    scene.disc({ at: [-1.1 + 0.35 * u + 0.12 * Math.sin(u * 7), -0.1 + 0.55 * u, 1.05 - 0.78 * u + 0.1 * Math.sin(u * 5)], faces: [0, 0.2, 1], r: 0.012, mat: orange });
  }
  // A flower pot has got away.
  const pot = scene.part({ pivot: [1.0, 1.75, 0.75], axis: [0.4, 1, 0.3], turns: 1, move: [0.05, 0.08, 0], beats: 1, near: { reach: 0.36, move: [0.05, 0.14, 0], turn: 1.4 } });
  scene.put(new Thing().add(cone(0, 0.05, 0, 0.045, 0.062, 0.05), kit.mat("clay", { surface: "roof", gain: 0.8 })).add(together(ellipsoid(-0.035, 0.15, 0, 0.045, 0.016, 0.024), ellipsoid(0.04, 0.17, 0, 0.045, 0.016, 0.024), pole([0, 0.08, 0], [0, 0.22, 0], 0.009)), kit.mat("leaf")).add(sphere(0, 0.25, 0, 0.034), kit.mat("bloom")), [1.0, 1.7, 0.75], { size: 1.2, part: pot });
  // Stones that drift by, far smaller than they look.
  for (let i = 0; i < 9; i++) scene.put(kit.boulder(0.05 + 0.07 * shadeOf(i, 2), i + 3), [kit.between(-2.7, 2.7), kit.between(-1.05, -0.7), kit.between(-1.6, 1.2)]);

  // ── an arm that holds a satellite, a robot that looks for loose screws, and a way out ──
  const J: Vec3 = [1.28, 0.86, 0.08];
  const reach = 0.55;
  const arm = scene.part({ pivot: J, near: { reach: 0.5, turn: -0.3, at: [J[0] + 0.2, J[1] + 0.36, J[2] + 0.34] } });
  scene.put(
    new Thing()
      .add(cylinder(0, 0.04, 0, 0.08, 0.055, 0.015), iron)
      .add(together(sphere(0, 0.13, 0, 0.058), sphere(0, 0.44, 0.28, 0.054), sphere(0, 0.3, 0.68, 0.045)), orange)
      .add(together(pole([0, 0.13, 0], [0, 0.44, 0.28], 0.036), pole([0, 0.44, 0.28], [0, 0.3, 0.68], 0.03)), white)
      .add(together(capsule([-0.02, 0.3, 0.7], [-0.065, 0.26, 0.82], 0.016), capsule([0.02, 0.3, 0.7], [0.065, 0.26, 0.82], 0.016)), metal),
    J,
    { yaw: reach, part: arm }
  );
  const satellite = scene.part({ pivot: J, near: { reach: 0.5, turn: -0.3, at: [J[0] + 0.2, J[1] + 0.36, J[2] + 0.34] } });
  const panels = (x: number, y: number) => ({ mat: cell, tone: fract((x + 1) / 0.066) < 0.18 || Math.abs(y - 0.26) < 0.009 ? 1.9 : 1.05 });
  scene.put(new Thing().add(box(0, 0.26, 0.88, 0.06, 0.07, 0.06, 0.012), gold).add(together(box(-0.17, 0.26, 0.88, 0.1, 0.055, 0.014), box(0.17, 0.26, 0.88, 0.1, 0.055, 0.014)), panels).add(together(pole([0, 0.33, 0.88], [0, 0.42, 0.88], 0.012), sphere(0, 0.43, 0.88, 0.022)), red), J, { yaw: reach, part: satellite });

  const R: Vec3 = [0.62, -0.35, 1.45];
  const robot = scene.part({ pivot: hub, axis: [1, 0, 0], move: [0.03, 0.05, 0], beats: 2, near: { reach: 0.36, move: [0, 0.1, 0.05], at: R } });
  const eye = kit.mat("robot eye", { surface: "water", gain: 1.25, glow: 0.8 });
  scene.put(
    new Thing()
      .add(ellipsoid(0, 0, 0, 0.135, 0.125, 0.12), (_x, y) => (Math.abs(y + 0.045) < 0.02 ? orange : white))
      .add(sphere(0, 0.02, 0.075, 0.07), iron)
      .add(sphere(0, 0.024, 0.115, 0.042), eye, { shadow: false })
      .add(together(capsule([-0.12, -0.02, 0.02], [-0.21, -0.09, 0.09], 0.02), capsule([0.12, -0.02, 0.02], [0.21, 0.07, 0.09], 0.02), capsule([0.21, 0.07, 0.09], [0.21, 0.17, 0.09], 0.016), capsule([0.18, 0.2, 0.09], [0.24, 0.2, 0.09], 0.016)), metal)
      .add(pole([0, 0.11, 0], [0, 0.21, 0], 0.014), metal)
      .add(sphere(0, 0.225, 0, 0.026), red),
    R,
    { yaw: 0.35, size: 1.15, part: robot }
  );

  const H: Vec3 = [1.28, 0.6, 0.27];
  const flatOn = (r: number, z: number, half: number) => tipped(cylinder(H[0], H[1], z, r, half, 0.008), [H[0], H[1], z], [1, 0, 0], Math.PI / 2);
  scene.add(flatOn(0.175, H[2] - 0.03, 0.05), orange);
  scene.add(flatOn(0.14, H[2] + 0.024, 0.006), { mat: iron, tone: 0.4 }, { shadow: false });
  const hatch = scene.part({ pivot: [H[0] - 0.15, H[1], H[2] + 0.045], axis: [0, 1, 0], near: { reach: 0.3, turn: -0.6, at: H, stays: 1 } });
  scene.add(flatOn(0.145, H[2] + 0.045, 0.014), (x, y) => (Math.abs(flat(x - H[0], y - H[1]) - 0.06) < 0.02 ? red : { mat: white, tone: 1 }), { part: hatch });
  const guest = scene.part({ pivot: [H[0], H[1], 0], axis: [0, 0, 1], shown: [-0.04, 0.24, 1.0] });
  scene.put(suit, [H[0], H[1] - 0.2, 0], { yaw: 0.35, size: 0.98, part: guest });

  const jet = kit.mat("jet", { surface: "water", gain: 1.2, glow: 1, soft: true });
  const thrust = scene.burst({ who: shuttle, at: nozzle, count: 150, mat: [jet, kit.mat("glow"), white], r: 0.04, speed: 1.7, gravity: 0, seconds: 1.3, spread: 0.24, way: [-Math.sin(-2.35), 0.02, -Math.cos(-2.35)], wide: 0.04, light: [1, 1, 0, 0] });
  const puffs = scene.burst({ at: [-1.1, -0.15, 1.0], count: 40, mat: white, r: 0.024, speed: 0.6, gravity: 0, seconds: 1.4, spread: 0.6, way: [0.3, -0.6, -0.6], wide: 0.03, light: [1, 1, 0, 0] });
  const glints = scene.burst({ at: [0, G[1] + 0.35, 0], count: 60, mat: [kit.mat("bloom"), kit.mat("leaf"), kit.mat("glow")], r: 0.022, speed: 0.5, gravity: 0, seconds: 2.4, ball: true, wide: 0.12, light: [1, 1, 0.5, 0] });
  const air = scene.burst({ at: [H[0], H[1], H[2] + 0.08], count: 40, mat: white, r: 0.026, speed: 0.9, gravity: 0, seconds: 1.5, spread: 0.5, way: [0, 0.1, 1], wide: 0.08, light: [1, 1, 0, 0] });
  scene.spot("Open the airlock", H, 0.2, act.go(hatch, 7.5, { turn: -2 }), act.burst(air, 0.5), act.go(guest, 6.4, { move: [-0.04, 0.24, 1.0], after: 0.6 }), act.swing(guest, 1.8, { turn: 0.3, after: 3 }));
  scene.spot("Swing the robot arm", [J[0] + 0.2, J[1] + 0.36, J[2] + 0.34], 0.34, act.go(arm, 8, { turn: -1.15 }), act.go(satellite, 8, { turn: -1.15 }), act.bow(satellite, 1.9, [-0.1, 0.32, 0.8], 8 * 0.38));
  scene.spot("Send the repair robot round", R, 0.3, act.spin(robot, 6.5, -1));
  scene.spot("Dock the shuttle", { who: shuttle, at: [BAY[0], BAY[1] + 0.05, BAY[2]] }, 0.5, act.burst(thrust), act.burst(thrust, 0.6), act.send(shuttle, [1.72, 0.52, 0.62], 6, 0.2));
  scene.spot("Wave to the astronaut", [-1.1, -0.1, 1.15], 0.4, act.spin(walker, 3.5, 1, { move: [0.1, 0.3, 0] }), act.burst(puffs, 0.1));
  scene.spot("Turn the wings to the Sun", [-2.05, 1.5, 0], 0.55, act.flip(wings, 2.6, { turn: 0.7 }));
  scene.spot("Turn the ring faster", [0, 1.9, 0.1], 0.35, act.spin(wheel, 6, 3));
  scene.spot("Switch the lights", [-1.05, 0.65, 0.3], 0.36, act.lamps(0), act.burst(glints, 0.2));
  return scene;
}

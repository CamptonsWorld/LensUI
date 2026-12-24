/** Dragon keep: a castle on a crag with a dragon wound around its tower. It breathes fire; the drawbridge goes up and down. */
import { flag } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, step, together, unit, without, type Shape, type Vec3 } from "../shapes";

export function dragonKeep(): Scene {
  const scene = new Scene("dragon-keep", "Dragon keep", { rock: "#5B5468", grass: "#5E7F55", wall: "#B9A99C", roof: "#4A5478", wood: "#70493A", water: "#5C8FB0", light: "#FFC65C", pine: "#2FA184", cloth: "#E0503A", bloom: "#F2A0A8", metal: "#7E8296", snow: "#F6EDE4" });
  scene.view = { yaw: 0.42, pitch: 0.28, distance: 17, target: [0, 1.0, 0] };
  scene.light = "dusk";
  scene.key = [-0.55, 0.5, 0.67];
  scene.sky = skyLike("nature-red-giant", { handles: [{ x: 0.24, y: 0.42 }], params: { a: 0.5, b: 0.5 }, stops: ["#12060F", "#3B1230", "#8E2C3E", "#F08A4B", "#FFE0A8"] });
  const kit = new Kit(scene, 71);
  const [rock, wall, iron, wood, lit] = [kit.mat("rock"), kit.mat("wall"), kit.mat("iron"), kit.mat("wood"), kit.mat("lit")];
  const stones = kit.masonry("stone", wall);

  // ── two crags with a gap between them ──
  const crag = (cx: number, cz: number, r: number, deep: number, seed: number) =>
    shape((x, y, z) => {
      const down = Math.max(0, -y) / deep;
      const wide = r * (1 - 0.72 * down ** 0.8) + 0.2 * noise(x * 1.3 + seed, y * 1.6, z * 1.3) + 0.09 * noise(x * 3.4, y * 3, z * 3.4 + seed);
      return Math.max(flat(x - cx, z - cz) - wide, y - 0.05 * noise(x * 2, 1, z * 2), -y - deep - 0.3 * noise(x * 2.2, seed, z * 2.2)) * 0.55;
    }, [cx, -deep / 2, cz], Math.hypot(r + 0.4, deep / 2 + 0.4));
  const paint = (x: number, y: number, z: number, _nx: number, ny: number) =>
    ny > 0.6 && y > -0.25 ? { mat: kit.mat("grass"), tone: 0.95 + 0.25 * noise(x * 3, 0, z * 3) } : { mat: rock, tone: 0.86 + 0.16 * Math.sin(y * 9 + 2 * noise(x * 1.2, y, z * 1.2)) + 0.14 * noise(x * 3, y * 3, z * 3) };
  scene.add(crag(-0.25, -0.3, 2.15, 2.6, 2), paint);
  scene.add(crag(2.2, 1.65, 0.75, 1.5, 9), paint);

  // ── the keep, its towers, the wall in front ──
  const teeth = (along: number, y: number, top: number) => y > top - 0.13 && fract(along / 0.19) > 0.55;
  const tower = (r: number, h: number, roof: number | null): Thing => {
    const t = new Thing();
    t.add(shape((x, y, z) => Math.max(flat(x, z) - r - 0.05 * step(0.35, -0.05, y) - (y > h - 0.28 ? 0.06 : 0), y - h, -0.1 - y, roof === null && teeth(Math.atan2(z, x) * r, y, h) ? 0.06 : -9) * 0.8, [0, h / 2, 0], Math.hypot(r + 0.12, h / 2 + 0.1)), (x, y, z) => stones(Math.atan2(z, x) * r, y, x, y, z));
    if (roof !== null) {
      t.add(cone(0, h + roof / 2, 0, r + 0.17, 0.012, roof / 2), (x, y, z) => kit.tiles(kit.mat("roof"), h + roof - y, Math.atan2(z, x) * r, 0.12));
      t.add(sphere(0, h + roof + 0.02, 0, 0.035), kit.mat("brass"));
    }
    return t;
  };
  const slit = (t: Thing, a: number, r: number, y: number, light = true): Thing => {
    const at: Vec3 = [Math.sin(a) * r, y, Math.cos(a) * r];
    t.add(ellipsoid(at[0], y, at[2], 0.06, 0.12, 0.06), lit, { shadow: false });
    return light ? t.lamp([at[0] * 1.5, y, at[2] * 1.5], { reach: 0.7, power: 0.9 }) : t;
  };
  scene.add(shape((x, y, z) => Math.max(Math.abs(x + 0.35) - 0.95, Math.abs(z + 0.85) - 0.68, y - 1.35, -0.1 - y, teeth(Math.abs(x + 0.35) > 0.93 ? z + 9 : x + 9, y, 1.35) ? 0.05 : -9) * 0.85, [-0.35, 0.62, -0.85], 1.4), (x, y, z, nx) => stones(Math.abs(nx) > 0.6 ? z : x, y, x, y, z));
  for (const [x, y] of [[-0.85, 0.85], [-0.35, 0.85], [0.15, 0.85]]) {
    scene.add(together(box(x, y, -0.16, 0.08, 0.12, 0.02), sphere(x, y + 0.12, -0.17, 0.08)), (X, Y) => (Math.abs(X - x) < 0.012 || Math.abs(Y - y) < 0.012 ? iron : lit), { shadow: false });
    scene.lamp([x, y, 0.1], { reach: 0.75, power: 0.8 });
  }
  const high: Vec3 = [0.85, 0, -1.05];
  scene.put(slit(slit(slit(tower(0.46, 2.35, 0.95), 0.1, 0.46, 1.85), 0.9, 0.46, 1.1), -0.6, 0.46, 1.5, false), high);
  scene.put(slit(tower(0.34, 1.6, 0.7), 0.2, 0.34, 1.2), [-1.45, 0, -0.35]);
  scene.put(slit(tower(0.3, 1.95, 0.75), 0.3, 0.3, 1.55), [-1.15, 0, -1.55]);
  // The gatehouse: two short towers, an arch, a wall on each side.
  const gate: Vec3 = [0.85, 0, 0.85];
  const facing = 0.6;
  const front = new Thing();
  for (const x of [-0.42, 0.42]) front.with(tower(0.2, 0.95, null), [x, 0, 0]);
  front.add(without(shape((x, y, z) => Math.max(Math.abs(x) - 0.3, Math.abs(z) - 0.13, y - 0.88, -0.1 - y, teeth(x + 9, y, 0.88) ? 0.05 : -9), [0, 0.4, 0], 0.62), box(0, 0.2, 0, 0.17, 0.24, 0.3), sphere(0, 0.42, 0, 0.17)), (x, y, z) => stones(x, y, x, y, z));
  for (const x of [-0.12, -0.04, 0.04, 0.12]) front.add(pole([x, 0, -0.04], [x, 0.58, -0.04], 0.012), iron);
  for (const y of [0.18, 0.36, 0.52]) front.add(pole([-0.17, y, -0.04], [0.17, y, -0.04], 0.012), iron);
  scene.put(front, gate, { yaw: facing });
  const run = (from: Vec3, to: Vec3, h: number): void => {
    const long = Math.hypot(to[0] - from[0], to[2] - from[2]) / 2;
    const yaw = Math.atan2(-(to[2] - from[2]), to[0] - from[0]);
    scene.put(new Thing().add(shape((x, y, z) => Math.max(Math.abs(x) - long, Math.abs(z) - 0.1, y - h, -0.1 - y, teeth(x + 9, y, h) ? 0.05 : -9) * 0.9, [0, h / 2, 0], Math.hypot(long, h / 2) + 0.1), (x, y, z) => stones(x, y, x, y, z)), [mix(from[0], to[0], 0.5), 0, mix(from[2], to[2], 0.5)], { yaw });
  };
  run([-1.45, 0, -0.25], [-0.75, 0, 1.1], 0.62);
  run([-0.75, 0, 1.1], [0.5, 0, 1.08], 0.62);
  scene.put(tower(0.24, 0.85, null), [-0.75, 0, 1.1]);
  run([1.2, 0, 0.62], [1.3, 0, -0.75], 0.62);

  // ── the drawbridge ──
  const ahead: Vec3 = [Math.sin(facing), 0, Math.cos(facing)];
  const hinge: Vec3 = [gate[0] + ahead[0] * 0.18, 0.03, gate[2] + ahead[2] * 0.18];
  const bridge = scene.part({ pivot: hinge, axis: [Math.cos(facing), 0, -Math.sin(facing)] });
  scene.put(new Thing().add(box(0, 0, 0.62, 0.2, 0.03, 0.62, 0.01), (x, _y, z) => ({ mat: Math.abs(Math.abs(x) - 0.15) < 0.02 ? iron : wood, tone: fract(z / 0.11) < 0.14 ? 0.62 : 1.05 })), hinge, { yaw: facing, part: bridge });
  for (const side of [-1, 1]) for (let i = 0; i < 26; i++) {
    const u = i / 25;
    scene.disc({ at: [hinge[0] + Math.cos(facing) * side * 0.19 + ahead[0] * 0.75 * u, 0.62 * (1 - u) + 0.06, hinge[2] - Math.sin(facing) * side * 0.19 + ahead[2] * 0.75 * u], faces: [0.4, 0.3, 0.9], r: 0.016, mat: iron });
  }

  // ── torches, flags, a tree or two ──
  const torch = () => new Thing().add(pole([0, 0, 0], [0, 0.3, 0], 0.02, 0.028), wood).with(kit.flames(0.14, 0.045, { count: 26, sparks: 4 }), [0, 0.32, 0]).lamp([0, 0.42, 0], { reach: 0.85, power: 1.4, group: 1, halo: 0.4 });
  for (const x of [-0.44, 0.44]) scene.put(torch(), [gate[0] + Math.cos(facing) * x + ahead[0] * 0.27, 0.25, gate[2] - Math.sin(facing) * x + ahead[2] * 0.27]);
  scene.put(torch(), [2.35, 0, 1.4]);
  scene.put(flag(kit, 0.62, ["cloth", "brass"], { w: 0.42, tall: 0.22 }), [-0.95, 1.3, -1.1]);
  scene.put(flag(kit, 0.42, ["cloth"], { w: 0.3, tall: 0.16 }), [-0.75, 0.8, 1.1]);
  scene.put(kit.tree(0.75, 0.3, { mat: "grass", bark: "dark" }), [2.45, 0, 1.95]);
  scene.put(kit.bush(0.16, "grass"), [1.75, 0, 1.75]);
  kit.tufts(300, [2.4, 2.4], () => 0, (x, z) => (flat(x + 0.25, z + 0.3) < 2.0 && !(Math.abs(x + 0.35) < 1.1 && z < 0)) || flat(x - 2.2, z - 1.65) < 0.65, { flowers: ["cloth", "white"], often: 0.08 });

  // ── the dragon, wound around the high tower ──
  const scales = kit.mat("scales", { surface: "pine", gain: 1.35, grain: 0.12 });
  const belly = kit.mat("belly", { surface: "light", gain: 0.62, grain: 0.08 });
  const horn = kit.mat("trim");
  const along = (u: number): Vec3 => {
    const a = 3.6 + u * 8.2;
    const out = 0.62 + 0.05 * Math.sin(u * 9);
    return [high[0] + Math.sin(a) * out, 0.32 + u * 1.75, high[2] + Math.cos(a) * out];
  };
  const thick = (u: number) => 0.045 + 0.15 * Math.sin(Math.PI * Math.min(1, 0.06 + u * 0.8)) ** 1.1;
  const body: Shape[] = [];
  const N = 30;
  for (let i = 0; i < N; i++) body.push(capsule(along(i / N), along((i + 1) / N), thick(i / N)));
  const middle = (y: number) => (y - 0.32) / 1.75;
  scene.add(melted(0.03, ...body), (x, y, z) => {
    const u = middle(y);
    const a = Math.atan2(x - high[0], z - high[2]);
    return { mat: scales, tone: 0.86 + 0.22 * Number(fract(a * 3.4 + y * 2) > 0.5 !== fract(u * 30) > 0.5) };
  });
  for (let i = 2; i < 58; i++) {
    const u = i / 58;
    const p = along(u);
    const out = unit([p[0] - high[0], 0.9, p[2] - high[2]]);
    const r = thick(u);
    scene.add(cone(p[0] + out[0] * r, p[1] + out[1] * r + 0.02, p[2] + out[2] * r, 0.03, 0.003, 0.045), kit.mat("cloth"), { shadow: false });
  }
  const neck = along(1);
  const head: Vec3 = [neck[0] + 0.32, neck[1] + 0.42, neck[2] + 0.5];
  const look = 0.55;
  const skull = scene.part({ pivot: neck, axis: [0, 1, 0], swing: 0.16, beats: 2 });
  scene.add(melted(0.06, capsule(neck, [neck[0] + 0.12, neck[1] + 0.3, neck[2] + 0.1], 0.13), capsule([neck[0] + 0.12, neck[1] + 0.3, neck[2] + 0.1], [head[0], head[1], head[2]], 0.105)), scales, { part: skull });
  const face = new Thing()
    .add(melted(0.05, ellipsoid(0, 0.02, 0, 0.14, 0.115, 0.17), ellipsoid(0, 0.01, 0.2, 0.085, 0.06, 0.16)), scales)
    .add(ellipsoid(0, -0.085, 0.14, 0.07, 0.03, 0.17), belly)
    .add(together(...[-1, 1].flatMap((s) => [cone(s * 0.08, 0.16, -0.1, 0.03, 0.003, 0.09), sphere(s * 0.045, 0.07, 0.32, 0.022)])), horn)
    .add(together(sphere(-0.1, 0.065, 0.09, 0.03), sphere(0.1, 0.065, 0.09, 0.03)), kit.mat("eye", { surface: "light", gain: 1, glow: 0.9 }), { shadow: false });
  scene.put(face, head, { yaw: look, part: skull, size: 1.25 });
  // Wings, half open, and they beat.
  for (const side of [-1, 1]) {
    const root = along(0.72);
    const flap = scene.part({ pivot: root, axis: [Math.cos(look), 0, -Math.sin(look)].map((v) => v * side) as Vec3, swing: 0.1, beats: 4 });
    const t = new Thing();
    const tip: Vec3 = [side * 1.35, 0.95, -0.25];
    const joints: Vec3[] = [[side * 1.5, 0.35, -0.4], [side * 1.1, -0.1, -0.35], [side * 0.6, -0.22, -0.2], [0, -0.1, 0]];
    t.add(together(capsule([0, 0, 0], [side * 0.55, 0.75, -0.1], 0.045), capsule([side * 0.55, 0.75, -0.1], tip, 0.032), ...joints.map((j) => capsule([side * 0.55, 0.75, -0.1], j, 0.02))), scales);
    const skin = kit.mat("wing", { surface: "cloth", gain: 0.8, grain: 0.1 });
    const fan = [tip, ...joints];
    for (let i = 0; i < fan.length - 1; i++) for (let u = 0.04; u < 1; u += 0.026) for (let v = 0; v <= 1; v += 0.034 / Math.max(0.08, u)) {
      if (u > 0.93 - 0.16 * Math.sin(Math.PI * v)) continue;
      const end = [0, 1, 2].map((k) => mix(fan[i][k], fan[i + 1][k], v));
      const from: Vec3 = [side * 0.55, 0.75, -0.1];
      const p = [0, 1, 2].map((k) => mix(from[k], end[k], u)) as Vec3;
      for (const f of [-1, 1]) t.disc({ at: [p[0], p[1], p[2] + f * 0.008], faces: [0.1 * side, 0.25, f], r: 0.028, mat: skin, tone: (0.75 + 0.35 * u) * (f > 0 ? 1 : 0.8) });
    }
    scene.put(t, root, { yaw: look, part: flap });
  }

  const mouth: Vec3 = [head[0] + Math.sin(look) * 0.52, head[1] - 0.02, head[2] + Math.cos(look) * 0.52];
  const fire = scene.burst({ at: mouth, count: 210, mat: [kit.mat("breath", { surface: "light", gain: 0.8, glow: 1, soft: true }), kit.mat("breath edge", { surface: "light", gain: 0.55, glow: 0.62, soft: true })], r: 0.058, speed: 3.1, gravity: -0.5, seconds: 2.3, spread: 0.2, wide: 0.03, way: [Math.sin(look), -0.05, Math.cos(look)], light: [0.8, 0.6, 0, 0] });
  const smoke = scene.burst({ at: mouth, count: 40, mat: kit.mat("smoke"), r: 0.055, speed: 0.8, gravity: -1.1, seconds: 2.2, spread: 0.5, way: [Math.sin(look), 0.3, Math.cos(look)] });
  scene.spot("Make the dragon breathe fire", head, 0.5, act.swing(skull, 1.8, { turn: 0.12 }), act.burst(fire, 0.15), act.burst(smoke, 1.6));
  scene.spot("Raise or lower the drawbridge", [hinge[0] + ahead[0] * 0.6, 0.15, hinge[2] + ahead[2] * 0.6], 0.55, act.flip(bridge, 2.2, { turn: -1.42 }));
  scene.spot("Switch the castle's lights", [-0.35, 0.85, -0.2], 0.6, act.lamps(0));
  scene.spot("Light or put out the torches", [gate[0], 0.45, gate[2]], 0.5, act.lamps(1));
  return scene;
}

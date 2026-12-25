import { person, upright } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, clamp, cone, ellipsoid, flat, fract, melted, noise, placed, pole, shape, step, tipped, together, uneven, without, type Vec3 } from "../shapes";

export function balloonRise(): Scene {
  const scene = new Scene("balloon-rise", "Hot-air balloons", { rock: "#C08A6A", grass: "#8FA05A", wall: "#F8DDB8", roof: "#F2873A", wood: "#7E4F3E", water: "#3FA7B8", light: "#FFD98C", pine: "#3F5E8A", cloth: "#D93A4A", bloom: "#F48FB0", metal: "#8D8AA6", snow: "#FFF3E0" });
  scene.about = "Early in the morning a whole field of balloons goes up over a valley of stone chimneys.";
  scene.words = "sunrise dawn sky flying hills desert birds";
  scene.view = { yaw: 0.4, pitch: 0.2, distance: 18.5, target: [0, 1.95, 0] };
  scene.light = "dusk";
  scene.key = [-0.62, 0.42, 0.6];
  scene.sky = skyLike("look-dune-dusk", { handles: [{ x: 0.16, y: 0.4 }, { x: 0.5, y: 0.62 }] });
  const kit = new Kit(scene, 809);
  // The low Sun shines through thin cloth.
  kit.mat("white", { glow: 0.16 });
  const [red, cream, orange, blue, teal, pink, gold, wood, rock] = [kit.mat("cloth"), kit.mat("white"), kit.mat("roof"), kit.mat("pine", { gain: 1.1 }), kit.mat("water"), kit.mat("bloom"), kit.mat("brass", { gain: 0.95 }), kit.mat("wood"), kit.mat("rock")];

  // ── the ground: dry hills, a path, stone chimneys with doors in them ──
  const rise = (x: number, z: number) => 0.16 * noise(x * 0.8, 3, z * 0.8) + 0.34 * step(0.6, -1.9, z) * step(1.6, 0.2, Math.abs(x + 1.2));
  const path = (x: number, z: number) => Math.abs(z - 0.75 - 0.32 * Math.sin(x * 1.1)) - 0.11;
  const land = kit.island({
    r: 2.55,
    long: 1.18,
    seed: 6,
    deep: 1.2,
    hill: rise,
    top: "sand",
    skin: "sand",
    hang: false,
    paint: (x, z) => {
      if (path(x, z) < 0.04 * noise(x * 6, 2, z * 6)) return { mat: kit.mat("sand"), tone: 1.12 };
      const green = noise(x * 1.4, 7, z * 1.4);
      return green > 0.05 ? { mat: kit.mat("grass"), tone: 0.86 + 0.3 * noise(x * 4, 0, z * 4) } : { mat: rock, tone: 1 + 0.18 * noise(x * 3, 1, z * 3) };
    },
  });
  const on = (x: number, z: number): Vec3 => [x, land.ground(x, z), z];
  const chimney = (h: number, r: number, seed: number, home = false): Thing => {
    const body = uneven(melted(0.12, cone(0, h * 0.42, 0, r, r * 0.42, h * 0.46), ellipsoid(0, h * 0.93, 0, r * 0.6, h * 0.12, r * 0.6)), 0.05, 4, seed);
    const t = new Thing().add(home ? without(body, box(0, 0.12, r, 0.055, 0.13, r * 0.55), box(0.02, h * 0.55, r, 0.04, 0.05, r * 0.9)) : body, (x, y, z) => ({ mat: y > h * 0.84 ? kit.mat("dark") : rock, tone: (y > h * 0.84 ? 1.35 : 1) + 0.1 * Math.sin(y * 17 + seed) + 0.12 * noise(x * 4, y * 4, z * 4) }));
    if (home) t.add(together(box(0, 0.12, r * 0.42, 0.05, 0.12, 0.012), box(0.02, h * 0.55, r * 0.2, 0.04, 0.05, 0.012)), kit.mat("lit"), { shadow: false }).lamp([0, 0.16, r * 1.15], { reach: 0.6, power: 1.1 });
    return t;
  };
  for (const [x, z, h, r, home] of [[-1.75, -0.95, 1.35, 0.4, 1], [-1.15, -1.45, 1.75, 0.42, 0], [-2.35, -0.3, 0.8, 0.3, 0], [-0.55, -1.25, 1.0, 0.32, 1], [1.95, -1.15, 1.2, 0.36, 1], [2.45, -0.55, 0.72, 0.27, 0], [1.4, -1.65, 0.85, 0.3, 0]]) scene.put(chimney(h, r, x * 7, !!home), on(x, z), { yaw: 0.25 });
  for (const [x, z, r] of [[-2.2, 0.55, 0.17], [2.55, 0.35, 0.15], [0.2, -1.7, 0.2]]) scene.put(kit.boulder(r, 4 + x), on(x, z));
  for (const [x, z, h] of [[-2.55, 0.15, 0.62], [2.2, -0.05, 0.7], [0.55, -1.35, 0.6], [-0.15, -0.75, 0.5]]) scene.put(kit.tree(h, h * 0.4, { mat: "leaf", with: "grass" }), on(x, z));
  kit.tufts(300, [2.9, 2.4], land.ground, (x, z) => flat(x, z) / land.edge(x, z) < 0.93 && path(x, z) > 0.05 && z > -0.9, { flowers: ["cloth", "bloom", "brass"], often: 0.16, tall: 0.5 });

  // ── the balloons ──
  const stripes = (n: number, ...mats: number[]) => (a: number): Paint => mats[Math.floor(fract(a / 6.2832 + 1) * n) % mats.length];
  /** A balloon with its basket hanging from (0, 0, 0): `r` is half its width, `look` its cloth by the angle and by the height, -1.3 to 1. */
  const balloon = (r: number, look: (a: number, v: number) => Paint, crew: ("cloth" | "leaf" | "water" | "bloom")[]): Thing => {
    const mid = r * 1.95;
    const wide = (v: number) => (v > 0 ? Math.sqrt(Math.max(0, 1 - v * v)) : 0.2 + 0.8 * Math.sqrt(Math.max(0, 1 - (v / 1.3) ** 2)));
    const t = new Thing().add(
      shape((x, y, z) => { const v = (y - mid) / r; return Math.max((flat(x, z) / r - wide(clamp(v, -1.3, 1)) - 0.018 * Math.cos(Math.atan2(z, x) * 16)) * r * 0.62, y - mid - r * 1.005, mid - r * 1.28 - y); }, [0, mid - r * 0.12, 0], r * 1.25),
      (x, y, z) => {
        const [a, v] = [Math.atan2(z, x), (y - mid) / r];
        const p = look(a, v);
        const soft = 0.93 + 0.13 * Math.cos(a * 16);
        return typeof p === "number" ? { mat: p, tone: soft } : { mat: p.mat, tone: (p.tone ?? 1) * soft };
      }
    );
    const b = 0.09 + r * 0.05;
    const top = 0.06 + b;
    t.add(without(box(0, 0, 0, b, b * 0.8, b, 0.015), box(0, b * 0.6, 0, b - 0.022, b, b - 0.022)), (x, y, z) => ({ mat: wood, tone: y > b * 0.66 ? 1.25 : fract((x + z) / 0.05) < 0.5 === fract(y / 0.05) < 0.5 ? 0.9 : 1.1 }));
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) t.add(pole([x * b * 0.92, b * 0.7, z * b * 0.92], [x * r * 0.17, mid - r * 1.27, z * r * 0.17], 0.009), kit.mat("dark"));
    t.add(box(0, top + r * 0.16, 0, b * 0.45, 0.014, b * 0.45, 0.004), kit.mat("metal"));
    crew.forEach((coat, i) => t.with(person(kit, { coat, legs: "dark", hat: i % 2 ? "none" : "cap", hatMat: "cloth", wave: !i, sits: true }), [(i - (crew.length - 1) / 2) * b, b * 0.05, (i % 2 ? -0.3 : 0.25) * b], 0.5 - i * 0.8, 0.72));
    // The flame under the opening, and the glow it gives the cloth.
    for (let i = 0; i < 16; i++) t.disc({ at: [kit.between(-0.02, 0.02), top + r * 0.2 + (i / 16) * r * 0.24, kit.between(-0.02, 0.02)], faces: [i & 1 ? 1 : -1, 0.2, 0.6], r: 0.03 * (1.2 - i / 16), mat: i < 11 ? kit.mat("ember", { group: 0 }) : kit.mat("fire", { group: 0 }), light: [1, 1, 1, 0] });
    return t.lamp([0, mid - r * 1.15, 0], { reach: r * 1.7, power: 1.5, halo: 0.35 });
  };
  const heart = (u: number, v: number) => (u * u + v * v - 0.12) ** 3 - 1.6 * u * u * v * v * v < 0;
  const ahead = (a: number) => Math.atan2(Math.sin(a - 1.77), Math.cos(a - 1.77));
  const looks: ((a: number, v: number) => Paint)[] = [
    (a, v) => (v > 0.86 ? gold : stripes(16, red, cream)(a)),
    (a, v) => { const zig = v * 3.2 + 0.42 * Math.abs(fract((a / 6.2832) * 8) * 2 - 1); return [teal, cream, blue, gold][((Math.floor(zig) % 4) + 4) % 4]; },
    (a, v) => (heart(ahead(a) * 0.62, v - 0.02) ? red : v > 0.72 || v < -0.72 ? pink : cream),
    stripes(12, red, orange, gold, kit.mat("leaf"), teal, blue),
    (a, v) => (fract((a / 6.2832) * 8 + 0.5 * (Math.floor((v + 2) * 2.6) % 2)) < 0.5 === fract((v + 2) * 1.3) < 0.5 ? orange : cream),
    (_a, v) => (Math.abs(v + 0.1) < 0.2 ? cream : Math.abs(v + 0.1) < 0.28 ? gold : { mat: pink, tone: 1.05 }),
  ];
  const fleet: { at: Vec3; r: number; look: number; crew: ("cloth" | "leaf" | "water" | "bloom")[]; name: string; up: Vec3 }[] = [
    { at: [-1.45, 1.4, 0.75], r: 0.72, look: 0, crew: ["leaf", "bloom"], name: "Send the striped balloon up", up: [-0.25, 0.75, 0] },
    { at: [1.62, 1.85, 0.1], r: 0.6, look: 1, crew: ["cloth"], name: "Send the zigzag balloon up", up: [0.2, 0.7, 0] },
    { at: [0.1, 2.8, -0.7], r: 0.5, look: 2, crew: ["water", "leaf"], name: "Send the heart balloon up", up: [-0.1, 0.6, 0] },
    { at: [0.62, 0.33, 1.15], r: 0.46, look: 3, crew: ["bloom"], name: "Send the rainbow balloon up", up: [0.15, 1.3, 0.1] },
  ];
  const far: { at: Vec3; r: number; look: number }[] = [
    { at: [-2.55, 3.3, -1.5], r: 0.33, look: 4 },
    { at: [2.45, 3.6, -1.5], r: 0.28, look: 5 },
    { at: [1.15, 4.2, -1.9], r: 0.22, look: 0 },
  ];
  const flown = fleet.map(({ at, r, look, crew }, i) => {
    const part = scene.part({ pivot: at, axis: [0.3, 0, 1], swing: 0.02, move: [0.05, 0.07, 0], beats: 1, start: i * 1.7 });
    scene.put(balloon(r, looks[look], crew), at, { yaw: 0.3 * i, part });
    return part;
  });
  far.forEach(({ at, r, look }, i) => {
    const part = scene.part({ pivot: at, move: [0.09, 0.05, 0], beats: 1, start: 1 + i * 2 });
    scene.put(balloon(r, looks[look], []), at, { yaw: i, part });
  });

  // ── the last one still lies on the grass and is being filled ──
  const basket: Vec3 = [-0.52, land.ground(-0.52, 1.72) + 0.13, 1.72];
  const last = scene.part({ pivot: basket, axis: [0, 0, 1], swing: 0.012, beats: 3 });
  const lying = balloon(0.36, looks[4], []);
  const down = new Thing();
  for (const { shape: s, paint } of lying.solids) down.add(tipped(s, [0, 0, 0], [0, 0, 1], -1.36), typeof paint === "function" ? (x, y, z, nx, ny, nz) => { const [c, n] = [Math.cos(1.36), Math.sin(1.36)]; return paint(x * c - y * n, x * n + y * c, z, nx * c - ny * n, nx * n + ny * c, nz); } : paint);
  scene.put(down, basket, { part: last });

  // ── the crew: a truck, people who wave, a windsock ──
  const truck: Vec3 = on(-1.62, 1.55);
  const van = scene.part({ pivot: truck, axis: [0, 0, 1] });
  const wheels = together(...[-0.17, 0.17].flatMap((x) => [-0.115, 0.115].map((z) => placed(tipped(upright(0, 0, 0, 0.062, 0.025), [0, 0, 0], [0, 1, 0], Math.PI / 2), [x, 0.062, z]))));
  scene.put(
    new Thing()
      .add(together(box(0.02, 0.14, 0, 0.27, 0.05, 0.115, 0.02), box(0.1, 0.24, 0, 0.09, 0.075, 0.105, 0.025)), (x, y, z) => (y > 0.2 && y < 0.285 && (Math.abs(z) > 0.095 || x > 0.17) ? { mat: kit.mat("iron"), tone: 1.1 } : x > 0.27 && y > 0.12 && Math.abs(z) > 0.05 ? kit.mat("lit") : { mat: teal, tone: 1 }))
      .add(wheels, kit.mat("black"))
      .add(together(box(-0.13, 0.21, 0.1, 0.11, 0.03, 0.012), box(-0.13, 0.21, -0.1, 0.11, 0.03, 0.012)), wood),
    truck,
    { yaw: 0.35, size: 1.15, part: van }
  );
  const folk = [on(-0.05, 1.98), on(1.35, 1.35), on(-2.1, 1.05)].map((at, i) => {
    const part = scene.part({ pivot: at });
    scene.put(person(kit, { coat: (["cloth", "bloom", "water"] as const)[i], legs: "iron", hat: (["straw", "none", "cap"] as const)[i], hatMat: "sand", wave: true }), at, { yaw: 0.6 - i * 0.5, size: 0.72, part, looks: 1 });
    return part;
  });
  const V: Vec3 = [-2.6, 2.7, 1.0];
  const skein = scene.follower({ home: V, front: [1, 0, 0], from: [-2.7, 1.3, 1.0], to: [2.7, 4.3, 1.02], speed: 1.35, strolls: 16 });
  const geese = scene.part({ pivot: V, move: [0, 0.05, 0], beats: 4, with: { who: skein } });
  for (const [i, k] of [[0, 0], [1, 1], [1, -1], [2, 2], [2, -2]]) scene.put(kit.bird("white", "white", "brass", { flying: true }), [-2.35 - i * 0.26, 2.85 + 0.09 * i, 1.0 + k * 0.2], { yaw: Math.PI / 2, size: 0.95, part: geese });

  const toot = scene.burst({ at: [truck[0] + 0.05, truck[1] + 0.42, truck[2] + 0.05], count: 18, mat: [kit.mat("note", { surface: "light", gain: 1.2, glow: 0.9, soft: true }), kit.mat("white")], r: 0.034, speed: 0.8, gravity: -0.1, seconds: 1.5, spread: 0.7, light: [1, 1, 0, 0] });
  const jets = fleet.map(({ at, r }) => scene.burst({ at: [at[0], at[1] + 0.2 + r * 0.25, at[2]], count: 60, mat: [kit.mat("ember", { group: 0 }), kit.mat("fire", { group: 0 })], r: 0.042, speed: 0.9, gravity: -0.4, seconds: 0.8, spread: 0.18, wide: 0.03, light: [1, 1, 1, 0] }));
  fleet.forEach(({ at, r, name, up }, i) => scene.spot(name, [at[0], at[1] + r * 1.9, at[2]], r * 1.02, ...[0, 0.5, 1].map((after) => act.burst(jets[i], after)), act.go(flown[i], 8, { move: up, after: 0.2 })));
  scene.spot("Stand the last balloon up", [basket[0] + 0.45, basket[1] + 0.1, basket[2]], 0.42, act.go(last, 9, { turn: 1.36 }));
  scene.spot("Honk the truck", [truck[0], truck[1] + 0.2, truck[2]], 0.3, act.burst(toot), act.burst(toot, 0.45), act.hop(van, 0.35, 0.09), act.hop(van, 0.35, 0.09, { after: 0.45 }), ...folk.map((p, i) => act.hop(p, 0.5, 0.16, { after: 0.5 + i * 0.25 })));
  scene.spot("Send the geese on", { who: skein, at: [-2.6, 2.95, 1.0] }, 0.42, act.send(skein, [2.7, 4.1, 1.01], 2.5), act.send(skein, [-2.7, 3.2, 1.01], 2.5, 4));
  return scene;
}

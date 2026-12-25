import { flag, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function puppetTheatre(): Scene {
  const scene = new Scene("puppet-theatre", "Puppet theatre", { rock: "#7A7A92", grass: "#3E9E62", wall: "#F0D8B4", roof: "#D2384A", wood: "#A86A3C", water: "#3A9AE0", light: "#FFCB62", pine: "#2C7A52", cloth: "#E03A52", bloom: "#FF9AC8", metal: "#9AA6C0", snow: "#FFF6E8" });
  scene.about = "Curtains, a knight, a crocodile, a princess and a drum.";
  scene.words = "theater puppets show play punch children castle king";
  scene.view = { yaw: 0.3, pitch: 0.2, distance: 17, target: [0, 0.8, 0] };
  scene.light = "night";
  scene.sky = skyLike("pattern-midnight-tiles", { brightness: 0.8 });
  const kit = new Kit(scene, 733);
  const [wood, dark, red, white, black, brass] = [kit.mat("wood"), kit.mat("dark"), kit.mat("cloth"), kit.mat("white"), kit.mat("black"), kit.mat("brass")];
  const skin = kit.mat("skin", { surface: "wall", gain: 1.05, glow: 0.3 });
  const steel = kit.mat("steel", { surface: "metal", gain: 1.1, glow: 0.3 });
  const green = kit.mat("crocodile", { surface: "grass", gain: 1.1, glow: 0.38 });
  const pink = kit.mat("dress", { surface: "bloom", gain: 1.05, glow: 0.3 });
  const velvet = kit.mat("velvet", { surface: "cloth", gain: 1.1, glow: 0.24 });
  const [day, hill, night] = [kit.mat("day", { surface: "water", gain: 1.1, glow: 0.42 }), kit.mat("hill", { surface: "pine", gain: 1.2, glow: 0.42 }), kit.mat("night", { surface: "bloom", gain: 0.42, glow: 0.42 })];
  const island = kit.island({ r: 1.66, long: 1.48, seed: 5, uneven: 0.12, hill: (x, z) => 0.03 * noise(x * 1.6, 1, z * 1.6), deep: 0.75, top: "grass" });
  const at = (x: number, z: number): Vec3 => [x, island.ground(x, z), z];

  // ── the booth: striped walls, a stage with a hole behind it, a roof with scallops ──
  const [BX, BZ, W, D] = [-0.42, -0.36, 0.92, 0.5];
  const G = island.ground(BX, BZ);
  const STAGE = G + 0.78;
  scene.add(
    without(box(BX, G + 1.02, BZ, W, 1.06, D, 0.02), box(BX, STAGE + 0.52, BZ + 0.12, W - 0.13, 0.53, D, 0.01)),
    (x, y, z, nx, _ny, nz) => {
      const inside = Math.abs(x - BX) < W - 0.06 && y > STAGE - 0.03 && z < BZ + D - 0.02;
      if (inside) return { mat: dark, tone: 1.1 };
      if (Math.abs(nx) > 0.6 || nz < -0.6 || y < STAGE - 0.05) return fract((Math.abs(nx) > 0.6 ? z : x - BX) / 0.23 + 0.25) < 0.5 ? { mat: red, tone: 1.02 } : { mat: white, tone: 0.98 };
      return { mat: red, tone: 0.9 };
    }
  );
  // The backcloth: hills and a sky that change sides when somebody turns them.
  const BACK: Vec3 = [BX, STAGE + 0.5, BZ - 0.26];
  const cloth = scene.part({ pivot: BACK, axis: [0, 1, 0] });
  const sun = kit.mat("sun", { surface: "light", gain: 1.1, glow: 0.7 });
  scene.add(box(...BACK, W - 0.2, 0.46, 0.022), (x, y, _z, _nx, _ny, nz) => {
    const [u, v] = [(x - BX) * (nz > 0 ? 1 : -1), y - BACK[1]];
    if (nz > 0) {
      if (flat(u - 0.42, v - 0.2) < 0.13) return { mat: sun, tone: 1.1 };
      if (Math.min(flat(u + 0.42, (v - 0.24) * 1.6), flat(u + 0.3, (v - 0.2) * 1.6)) < 0.12) return { mat: white, tone: 1.5 };
      if (v < -0.14 + 0.13 * Math.sin(u * 5 + 0.6)) return { mat: hill, tone: 1.25 };
      if (v < 0.02 + 0.1 * Math.sin(u * 4 + 3.4)) return { mat: hill, tone: 0.95 };
      return { mat: day, tone: 1.15 };
    }
    if (flat(u - 0.4, v - 0.2) < 0.13 && flat(u - 0.34, v - 0.24) > 0.11) return { mat: sun, tone: 1.1 };
    if (noise(u * 17, v * 17, 3) > 0.62 && v > 0.05) return { mat: sun, tone: 1.0 };
    // A castle against the night.
    const tower = Math.abs(u + 0.36) < 0.09 ? 0.16 : Math.abs(u + 0.08) < 0.2 ? -0.02 : Math.abs(u - 0.18) < 0.08 ? 0.08 : -0.24;
    if (v < tower + (fract(u / 0.075) < 0.5 ? 0.035 : 0)) return { mat: Math.abs(fract(u / 0.12) - 0.5) < 0.12 && v < tower - 0.1 && v > tower - 0.18 ? sun : hill, tone: 0.5 };
    return { mat: night, tone: 1.2 };
  }, { part: cloth });

  // Its curtains gather at the sides, its top hangs in scallops.
  // Two on each side: one stays, and one with a part hidden in the wall is drawn across.
  const curtain = [-1, 1].map((s) => {
    const part = scene.part({ pivot: [BX + s * (W - 0.16), STAGE + 0.5, BZ + D - 0.09], axis: [0, 1, 0], shown: [0, 0, 0.5], near: { reach: 0.36, at: [BX + s * (W - 0.26), STAGE + 0.6, BZ + D], move: [-s * 0.12, 0, 0] } });
    for (const [back, wide, own] of [[0.07, 0.2, undefined], [0, 0.3, part]] as const) scene.add(shape((x, y, z) => {
      const u = (x - (BX + s * (W - 0.32))) * s;
      const wave = 0.028 * Math.sin(x * 44);
      // Tied back halfway: narrow at the tie, wide below.
      const v = clamp((y - STAGE) / 1.0, 0, 1);
      const inner = -0.2 + 0.15 * Math.exp(-(((v - 0.42) / 0.2) ** 2));
      return Math.max(Math.max(inner - u, u - wide), Math.abs(z - BZ - D + 0.09 + back - wave) - 0.03, STAGE + 0.01 - y, y - STAGE - 1.0) * 0.7;
    }, [BX + s * (W - 0.32), STAGE + 0.5, BZ + D - 0.09 - back], 0.66), (x, y) => ({ mat: Math.abs(y - STAGE - 0.42) < 0.03 ? brass : velvet, tone: 0.82 + 0.34 * (0.5 + 0.5 * Math.sin(x * 44 + 0.8)) }), { part: own });
    return part;
  });
  const TOP = STAGE + 1.08;
  scene.add(shape((x, y, z) => {
    const drop = 0.13 + 0.08 * Math.abs(Math.sin(((x - BX) * Math.PI) / 0.31));
    return Math.max(Math.abs(x - BX) - W - 0.05, Math.abs(z - BZ - D - 0.05) - 0.03, y - TOP - 0.02, TOP - drop - y) * 0.7;
  }, [BX, TOP - 0.06, BZ + D + 0.05], W + 0.1), (x, y) => ({ mat: y < TOP - 0.1 - 0.08 * Math.abs(Math.sin(((x - BX) * Math.PI) / 0.31)) ? brass : fract((x - BX) / 0.62 + 0.25) < 0.5 ? white : red, tone: 1.05 }));
  scene.add(shape((x, y, z) => { const v = clamp((y - TOP) / 0.62, 0, 1); return Math.max(Math.abs(x - BX) - (W + 0.07) * (1 - v * 0.92), Math.abs(z - BZ) - (D + 0.08) * (1 - v * 0.9), TOP - y, y - TOP - 0.62) * 0.62; }, [BX, TOP + 0.3, BZ], 1.15), (x, y, z, nx) => ({ mat: fract((Math.abs(nx) > 0.55 ? (z - BZ) / (D + 0.08) : (x - BX) / (W + 0.07)) / Math.max(0.12, 1 - clamp((y - TOP) / 0.62, 0, 1) * 0.92) * 2 + 0.25) < 0.5 ? red : white, tone: 1.02 }));
  scene.add(sphere(BX, TOP + 0.66, BZ, 0.05), brass);
  scene.put(flag(kit, 0.34, [pink]), [BX, TOP + 0.66, BZ]);
  scene.add(box(BX, STAGE - 0.02, BZ + D + 0.07, W + 0.06, 0.035, 0.12, 0.012), { mat: wood, tone: 1.15 });
  // Masks that laugh and cry, on the front.
  for (const [i, s] of ([-1, 1] as const).entries()) {
    const c: Vec3 = [BX + s * 0.42, G + 0.4, BZ + D + 0.02];
    const mask = i ? white : brass;
    scene.add(melted(0.03, ellipsoid(c[0], c[1], c[2], 0.16, 0.2, 0.05), sphere(c[0], c[1] - 0.05, c[2] + 0.04, 0.03)), (x, y) => {
      const [u, v] = [x - c[0], y - c[1]];
      const eye = Math.hypot((Math.abs(u) - 0.065) * 1.0, (v - 0.055) * 1.7) < 0.036;
      const mouth = Math.abs(v + 0.085 - (i ? -1 : 1) * (u * u * 7 - 0.02)) < 0.021 && Math.abs(u) < 0.088;
      return eye || mouth ? { mat: black, tone: 1 } : { mat: mask, tone: 1.15 };
    });
  }
  // Footlights along the stage.
  for (let i = 0; i < 9; i++) {
    const x = BX - W + 0.14 + (i * (2 * W - 0.28)) / 8;
    scene.add(tipped(shape((X, y, Z) => Math.max(flat(X - x, Z - BZ - D - 0.15) - 0.05, STAGE - y, y - STAGE - 0.055), [x, STAGE + 0.03, BZ + D + 0.15], 0.08), [x, STAGE, BZ + D + 0.15], [1, 0, 0], 0), brass);
    scene.add(sphere(x, STAGE + 0.05, BZ + D + 0.14, 0.032), kit.mat("lit"), { shadow: false });
  }
  scene.lamp([BX - 0.42, STAGE + 0.24, BZ + D + 0.02], { reach: 1.0, power: 0.75, halo: 0.25 });
  scene.lamp([BX + 0.42, STAGE + 0.24, BZ + D + 0.02], { reach: 1.0, power: 0.75, halo: 0.25 });

  // ── the puppets: heads and hands on sticks ──
  const PZ = BZ + 0.26;
  const face = (t: Thing, y: number, hair?: (t: Thing) => void) => {
    t.add(sphere(0, y, 0, 0.115), skin).add(together(sphere(-0.045, y + 0.02, 0.1, 0.019), sphere(0.045, y + 0.02, 0.1, 0.019)), black).add(sphere(0, y - 0.02, 0.118, 0.022), velvet).add(tipped(ring(0, y - 0.045, 0.09, 0.035, 0.011), [0, y - 0.045, 0.09], [1, 0, 0], 1.9), velvet);
    hair?.(t);
    return t;
  };
  const KNIGHT: Vec3 = [BX - 0.36, STAGE + 0.02, PZ];
  const knight = scene.part({ pivot: KNIGHT, axis: [0, 0, 1], swing: 0.05, beats: 3 });
  scene.put(
    face(new Thing().add(shape((x, y, z) => Math.max(flat(x, z) - 0.075 - 0.05 * clamp((0.24 - y) / 0.3, 0, 1), -0.1 - y, y - 0.24), [0, 0.07, 0], 0.24), (x, y) => ({ mat: Math.abs(x) < 0.03 || Math.abs(y - 0.14) < 0.025 ? red : steel, tone: 1.1 })), 0.34, (t) =>
      t.add(without(sphere(0, 0.36, -0.01, 0.135), box(0, 0.335, 0.12, 0.085, 0.055, 0.1)), { mat: steel, tone: 1.15 }).add(melted(0.02, capsule([0, 0.49, 0], [-0.04, 0.58, -0.04], 0.024), capsule([-0.04, 0.58, -0.04], [-0.12, 0.56, -0.08], 0.03)), red)
    ).add(capsule([-0.08, 0.2, 0.02], [-0.16, 0.14, 0.08], 0.03), steel).add(shape((x, y, z) => Math.max(Math.hypot(x + 0.17, (y - 0.15) * (y > 0.15 ? 1.05 : 0.8)) - 0.105, Math.abs(z - 0.11) - 0.018), [-0.17, 0.15, 0.11], 0.15), (x, y) => ({ mat: Math.abs(x + 0.17) < 0.022 || Math.abs(y - 0.165) < 0.022 ? brass : red, tone: 1.1 })),
    KNIGHT, { yaw: 0.3, size: 1.12, part: knight });
  const HAND: Vec3 = [KNIGHT[0] + 0.15, KNIGHT[1] + 0.22, KNIGHT[2] + 0.06];
  const sword = scene.part({ pivot: HAND, axis: [0, 0, 1], near: { reach: 0.26, at: [KNIGHT[0], KNIGHT[1] + 0.3, KNIGHT[2]], turn: -0.75 } });
  scene.add(together(capsule([HAND[0] - 0.06, HAND[1], HAND[2] - 0.02], HAND, 0.032), box(HAND[0] + 0.03, HAND[1] + 0.05, HAND[2], 0.07, 0.014, 0.018), sphere(HAND[0], HAND[1] - 0.05, HAND[2], 0.02)), brass, { part: sword });
  scene.add(tipped(box(HAND[0] + 0.03, HAND[1] + 0.23, HAND[2], 0.024, 0.18, 0.01, 0.006), [HAND[0] + 0.03, HAND[1] + 0.05, HAND[2]], [0, 0, 1], 0), { mat: steel, tone: 1.5 }, { part: sword });

  const CROC: Vec3 = [BX + 0.36, STAGE + 0.02, PZ];
  const croc = [0, 1].map((k) => scene.part({ pivot: [CROC[0] + 0.12, CROC[1] + 0.2, CROC[2]], axis: [0, 0, 1], swing: k ? 0.05 : -0.03, beats: 2, near: { reach: 0.28, at: [CROC[0], CROC[1] + 0.25, CROC[2]], turn: k ? -0.42 : 0.06 } }));
  scene.add(melted(0.04, capsule([CROC[0] + 0.12, CROC[1] - 0.12, CROC[2]], [CROC[0] + 0.12, CROC[1] + 0.18, CROC[2]], 0.105), ellipsoid(CROC[0] - 0.08, CROC[1] + 0.15, CROC[2], 0.23, 0.05, 0.095)), (_x, y, _z, _nx, ny) => ({ mat: green, tone: ny > 0.6 && y < CROC[1] + 0.22 ? 0.75 : 1 }), { part: croc[0] });
  scene.add(melted(0.03, ellipsoid(CROC[0] - 0.08, CROC[1] + 0.27, CROC[2], 0.24, 0.055, 0.1), sphere(CROC[0] + 0.1, CROC[1] + 0.3, CROC[2], 0.105), sphere(CROC[0] - 0.27, CROC[1] + 0.31, CROC[2] + 0.04, 0.03), sphere(CROC[0] - 0.27, CROC[1] + 0.31, CROC[2] - 0.04, 0.03)), (x) => ({ mat: green, tone: 1.05 + 0.12 * Math.sin(x * 40) }), { part: croc[1] });
  for (const z of [-0.06, 0.06]) scene.add(sphere(CROC[0] + 0.05, CROC[1] + 0.4, CROC[2] + z, 0.045), (x, y) => ({ mat: x < CROC[0] + 0.03 && y > CROC[1] + 0.38 ? black : white, tone: 1.3 }), { part: croc[1] });
  for (let i = 0; i < 5; i++) for (const k of [0, 1]) scene.add(tipped(cone(CROC[0] - 0.27 + i * 0.075, CROC[1] + (k ? 0.215 : 0.205), CROC[2] + 0.075, 0.018, 0.003, 0.028), [CROC[0] - 0.27 + i * 0.075, CROC[1] + (k ? 0.215 : 0.205), CROC[2] + 0.075], [1, 0, 0], k ? Math.PI : 0), { mat: white, tone: 1.4 }, { part: croc[k] });

  const MAID: Vec3 = [BX + 0.02, STAGE + 0.04, PZ - 0.16];
  const maid = scene.part({ pivot: MAID, axis: [0, 1, 0], shown: [0, 0.62, 0.06], near: { reach: 0.36, at: [MAID[0], STAGE + 0.7, MAID[2]], move: [0, 0.17, 0], stays: 1 } });
  scene.put(
    face(new Thing().add(shape((x, y, z) => Math.max(flat(x, z) - 0.06 - 0.08 * clamp((0.24 - y) / 0.3, 0, 1), -0.08 - y, y - 0.24), [0, 0.07, 0], 0.26), (x, y, z) => ({ mat: y < -0.03 ? white : pink, tone: 0.95 + 0.2 * Math.abs(Math.sin(Math.atan2(z, x) * 6)) })), 0.34, (t) => {
      for (const s of [-1, 1]) t.add(melted(0.02, ...[0, 1, 2].map((k) => sphere(s * (0.1 + 0.018 * k), 0.36 - k * 0.075, 0.0, 0.045))), sun);
      return t.add(melted(0.02, ellipsoid(0, 0.4, -0.025, 0.12, 0.08, 0.115)), sun).add(cone(0, 0.44, -0.02, 0.07, 0.005, 0.24), { mat: pink, tone: 1.2 }).add(sphere(0, 0.68, -0.02, 0.022), brass);
    }).add(together(capsule([-0.07, 0.2, 0.02], [-0.15, 0.27, 0.06], 0.024), capsule([0.07, 0.2, 0.02], [0.15, 0.27, 0.06], 0.024)), pink),
    [MAID[0], MAID[1] - 0.62, MAID[2]], { size: 1.05, part: maid });

  // ── who came to watch, and the drum ──
  const watcher = (x: number, z: number, coat: number, o: { hat?: "cap" | "straw" | "none"; wave?: boolean; yaw?: number }) => {
    const p = at(x, z);
    scene.put(person(kit, { coat, legs: "dark", skin, hat: o.hat ?? "none", hatMat: "wood", sits: true, wave: o.wave }), [p[0], p[1] + 0.17, p[2]], { yaw: o.yaw ?? Math.PI + 0.1, size: 0.92, looks: 0.9 });
  };
  for (const [x0, x1, z] of [[-1.12, -0.02, 0.82], [0.12, 1.02, 0.94]] as const) {
    const [a, b] = [at(x0, z), at(x1, z)];
    scene.add(together(pole([a[0], a[1] + 0.12, a[2]], [b[0], b[1] + 0.12, b[2]], 0.055), pole([a[0] + 0.1, a[1] - 0.02, a[2] - 0.05], [a[0] + 0.1, a[1] + 0.1, a[2]], 0.03), pole([b[0] - 0.1, b[1] - 0.02, b[2] - 0.05], [b[0] - 0.1, b[1] + 0.1, b[2]], 0.03)), { mat: wood, tone: 0.95 });
  }
  watcher(-0.92, 0.84, day, { hat: "cap" });
  watcher(-0.56, 0.84, brass, {});
  watcher(-0.2, 0.84, hill, { hat: "straw" });
  watcher(0.34, 0.96, pink, { wave: true });
  const DOG = at(0.78, 0.9);
  scene.put(kit.cat("ginger", { curled: false }), [DOG[0], DOG[1] + 0.17, DOG[2]], { yaw: Math.PI, size: 0.9, looks: 0.7 });
  const DRUM = at(1.28, 0.16);
  const drum = scene.part({ pivot: [DRUM[0], DRUM[1] + 0.2, DRUM[2]], axis: [1, 0, 0] });
  scene.add(tipped(cylinder(DRUM[0], DRUM[1] + 0.27, DRUM[2], 0.26, 0.13, 0.01), [DRUM[0], DRUM[1] + 0.27, DRUM[2]], [1, 0, 0], Math.PI / 2 - 0.12), (x, y, z) => {
    const deep = z - DRUM[2];
    if (Math.abs(deep) > 0.105) return { mat: flat(x - DRUM[0], y - DRUM[1] - 0.27) > 0.22 ? brass : white, tone: 1.1 };
    return { mat: fract(Math.atan2(y - DRUM[1] - 0.27, x - DRUM[0]) * 1.6 + deep * 3.2) < 0.18 ? brass : red, tone: 1.02 };
  }, { part: drum });
  const DRUMMER = at(1.52, -0.14);
  scene.put(person(kit, { coat: day, legs: "dark", skin, hat: "cap", hatMat: "cloth" }), DRUMMER, { yaw: 0.1, size: 1.35, looks: 0.45 });
  const sticks = [-1, 1].map((s) => {
    const p: Vec3 = [DRUM[0] + 0.06 + s * 0.1, DRUM[1] + 0.56, DRUM[2] - 0.12];
    const part = scene.part({ pivot: p, axis: [1, 0, 0] });
    scene.add(together(capsule(p, [p[0] - s * 0.02, p[1] - 0.02, p[2] + 0.28], 0.015), sphere(p[0] - s * 0.02, p[1] - 0.02, p[2] + 0.29, 0.034)), { mat: wood, tone: 1.4 }, { part });
    return part;
  });
  // A cart with hot chestnuts? A trunk of puppets that nobody has unpacked, and a sign.
  const TRUNK = at(-1.72, 0.42);
  scene.add(box(TRUNK[0], TRUNK[1] + 0.13, TRUNK[2], 0.26, 0.14, 0.17, 0.02), (x, y, z) => ({ mat: Math.abs(fract((x - TRUNK[0]) / 0.26) - 0.5) < 0.09 || y > TRUNK[1] + 0.24 ? brass : wood, tone: 0.95 + 0.1 * noise(x * 9, y * 9, z * 9) }));
  const lid = scene.part({ pivot: [TRUNK[0], TRUNK[1] + 0.27, TRUNK[2] - 0.17], axis: [1, 0, 0], near: { reach: 0.36, at: [TRUNK[0], TRUNK[1] + 0.3, TRUNK[2]], turn: -0.6, stays: 1 } });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - TRUNK[0]) - 0.27, Math.hypot((y - TRUNK[1] - 0.26) * 1.5, z - TRUNK[2]) - 0.18, TRUNK[1] + 0.265 - y) * 0.7, [TRUNK[0], TRUNK[1] + 0.33, TRUNK[2]], 0.34), (x) => ({ mat: Math.abs(fract((x - TRUNK[0]) / 0.26) - 0.5) < 0.09 ? brass : wood, tone: 1.1 }), { part: lid });
  const jack = scene.part({ pivot: [TRUNK[0], TRUNK[1] + 0.3, TRUNK[2]], axis: [0, 0, 1], shown: [0, 0.4, 0], near: { reach: 0.36, at: [TRUNK[0], TRUNK[1] + 0.3, TRUNK[2]], move: [0, 0.15, 0], stays: 0.9 } });
  for (let i = 0; i < 44; i++) { const a = i * 0.72; scene.disc({ at: [TRUNK[0] + Math.cos(a) * 0.05, TRUNK[1] - 0.16 + i * 0.008, TRUNK[2] + Math.sin(a) * 0.05], faces: [Math.cos(a), 0.2, Math.sin(a)], r: 0.018, mat: steel, part: jack, tone: 1.2, light: [1, 0.9, 0, 0] }); }
  scene.put(face(new Thing(), 0.34, (t) => t.add(melted(0.02, sphere(0, 0.4, -0.02, 0.11), capsule([-0.06, 0.45, 0], [-0.17, 0.52, 0], 0.045), capsule([0.06, 0.45, 0], [0.17, 0.52, 0], 0.045)), (x) => ({ mat: x < 0 ? day : pink, tone: 1.1 })).add(together(sphere(-0.2, 0.53, 0, 0.03), sphere(0.2, 0.53, 0, 0.03)), brass)), [TRUNK[0], TRUNK[1] - 0.13, TRUNK[2]], { size: 0.95, part: jack });

  // ── a puppet on strings that dances to whoever points ──
  const P: Vec3 = [-1.2, at(-1.2, 1.14)[1] + 0.02, 1.14];
  const pulled = scene.follower({ home: P, from: [-1.95, P[1], 1.16], to: [1.75, P[1] + 0.85, 1.22], speed: 1.35, strolls: 8 });
  const bounces = { move: [0, 0.022, 0] as Vec3, beats: 9, with: { who: pulled } };
  const BIG = 1.15;
  const cross = 0.88;
  const cream = kit.mat("wooden face", { surface: "wood", gain: 1.6, glow: 0.34 });
  const marionette = new Thing()
    .add(melted(0.02, cone(0, 0.225, 0, 0.082, 0.05, 0.085), sphere(0, 0.31, 0, 0.04)), (_x, y) => ({ mat: Math.abs(y - 0.215) < 0.016 ? sun : day, tone: 1.1 }))
    .add(sphere(0, 0.385, 0, 0.074), cream)
    .add(together(sphere(-0.03, 0.4, 0.062, 0.0145), sphere(0.03, 0.4, 0.062, 0.0145)), black)
    .add(sphere(0, 0.378, 0.08, 0.021), red)
    .add(cone(0, 0.485, -0.006, 0.07, 0.006, 0.062), { mat: red, tone: 1.1 })
    .add(together(capsule([-0.055, 0.29, 0], [-0.15, 0.35, 0.03], 0.021), capsule([0.055, 0.29, 0], [0.15, 0.25, 0.03], 0.021)), day)
    .add(together(sphere(-0.155, 0.355, 0.03, 0.026), sphere(0.155, 0.248, 0.03, 0.026)), cream)
    .add(together(box(0, cross, 0, 0.17, 0.013, 0.017, 0.005), box(0, cross + 0.004, 0, 0.017, 0.013, 0.1, 0.005)), { mat: wood, tone: 1.4 });
  for (const [a, b] of [[[0, 0.54, 0], [0, cross, 0]], [[-0.155, 0.37, 0.03], [-0.15, cross, 0]], [[0.155, 0.27, 0.03], [0.15, cross, 0]]] as [Vec3, Vec3][]) {
    const n = Math.round((b[1] - a[1]) / 0.0125);
    for (let i = 0; i <= n; i++) marionette.disc({ at: [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, a[2] + ((b[2] - a[2]) * i) / n], faces: [0, 0.2, 1], r: 0.0105, mat: white, tone: 1.2, light: [0.92, 0.85, 0, 0] });
  }
  const hung = scene.part({ pivot: P, ...bounces });
  scene.put(marionette, P, { size: BIG, part: hung });
  for (const s of [-1, 1]) {
    const hip: Vec3 = [P[0] + s * 0.04 * BIG, P[1] + 0.155 * BIG, P[2]];
    scene.put(new Thing().add(capsule([0, 0, 0], [0, -0.11, 0.01], 0.024), sun).add(ellipsoid(0, -0.135, 0.022, 0.028, 0.02, 0.042), black), hip, { size: BIG, part: scene.part({ pivot: hip, axis: [1, 0, 0.35 * s], swing: 0.55 * s, ...bounces }) });
  }
  scene.spot("Make the puppet somersault", { who: pulled, at: [P[0], P[1] + 0.4, P[2]] }, 0.28, act.spin({ who: pulled, through: [P[0], P[1] + 0.36, P[2]], along: [0, 0, 1] }, 1.5, 2, { move: [0, 0.22, 0] }), act.spin({ who: pulled, through: P, along: [0, 1, 0] }, 1.1, 1, { after: 1.6 }));

  // ── lanterns on strings, trees ──
  scene.put(kit.tree(1.55, 0.5, { mat: "leaf", lean: 0.05 }), at(1.66, -0.86));
  scene.put(kit.tree(1.25, 0.42, { mat: "leaf", lean: -0.06 }), at(-1.92, -0.52));
  scene.put(kit.string([-1.78, 1.32, -0.3], [BX - W + 0.02, TOP - 0.05, BZ + D], 7, { sag: 0.16, lights: "lit2" }), [0, 0, 0]);
  scene.put(kit.string([BX + W - 0.02, TOP - 0.05, BZ + D], [1.5, 1.5, -0.6], 8, { sag: 0.2, lights: "lit2" }), [0, 0, 0]);
  scene.lamp([1.28, 1.0, 0.2], { reach: 1.1, power: 1.0, group: 1 });
  scene.lamp([-1.6, 0.9, 0.5], { reach: 1.0, power: 0.9, group: 1 });
  scene.lamp([-0.2, 0.75, 1.15], { reach: 1.1, power: 0.7, group: 1 });
  kit.tufts(260, [2.3, 1.5], island.ground, (x, z) => island.edge(x, z) > 0.1 && (Math.abs(x - BX) > W + 0.12 || Math.abs(z - BZ) > D + 0.16), { mat: "leaf", flowers: ["white"], often: 0.1 });

  const confetti = scene.burst({ at: [BX, TOP - 0.1, BZ + D + 0.2], count: 240, mat: [red, brass, day, pink, green], r: 0.032, speed: 1.7, gravity: 1.4, seconds: 3.2, spread: 1.2, wide: 0.6, way: [0, 1, 0.35], light: [1, 0.9, 0.5, 0] });
  const snap = scene.burst({ at: [CROC[0] - 0.3, CROC[1] + 0.24, CROC[2] + 0.12], count: 40, mat: [sun, white], r: 0.022, speed: 0.8, gravity: 0.7, seconds: 0.7, spread: 1.4, wide: 0.05, light: [1, 0.9, 0.5, 0] });
  const boing = scene.burst({ at: [TRUNK[0], TRUNK[1] + 0.32, TRUNK[2]], count: 70, mat: [brass, pink, day], r: 0.022, speed: 1.2, gravity: 1.9, seconds: 1.3, spread: 0.9, wide: 0.08, light: [1, 0.9, 0.4, 0.4] });

  const HALF = W - 0.32 - 0.16;
  scene.spot("Close the curtains", [BX - W + 0.26, STAGE + 0.72, BZ + D - 0.05], 0.3, act.go(curtain[0], 4.6, { move: [HALF - 0.06, 0, 0] }), act.go(curtain[1], 4.6, { move: [-HALF + 0.06, 0, 0] }), act.spin(cloth, 1.0, 0.5, { after: 1.8 }));
  scene.spot("Swing the knight's sword", [KNIGHT[0], KNIGHT[1] + 0.26, KNIGHT[2] + 0.12], 0.24, ...[0, 0.75, 1.5].flatMap((t) => [act.hop(sword, 0.65, 0.05, { turn: -1.35, after: t }), act.hop(knight, 0.6, 0.06, { after: t })]));
  scene.spot("Snap the crocodile's jaws", [CROC[0] - 0.04, CROC[1] + 0.24, CROC[2] + 0.12], 0.26, ...[0, 0.6, 1.2, 1.8].flatMap((t) => [act.hop(croc[1], 0.5, 0, { turn: -0.62, after: t }), act.burst(snap, t + 0.45)]));
  scene.spot("Call the princess", [MAID[0] + 0.02, STAGE + 0.86, BZ - 0.1], 0.26, act.go(maid, 5, { move: [0, 0.62, 0.02] }), act.swing(maid, 2.0, { turn: 0.6, after: 1.7 }));
  scene.spot("Beat the drum", [DRUM[0], DRUM[1] + 0.32, DRUM[2] + 0.14], 0.28, ...[0, 0.25, 0.5, 0.75, 1.0, 1.25].map((t, i) => act.hop(sticks[i & 1], 0.24, 0.02, { turn: 0.75, after: t })), act.swing(drum, 1.8, { turn: 0.05 }));
  scene.spot("Throw the confetti", [BX, TOP + 0.3, BZ + D], 0.32, act.burst(confetti), act.burst(confetti, 0.6));
  scene.spot("Open the puppet trunk", [TRUNK[0], TRUNK[1] + 0.26, TRUNK[2] + 0.14], 0.28, act.go(lid, 5, { turn: -1.75 }), act.go(jack, 4.2, { move: [0, 0.34, 0], after: 0.5 }), act.swing(jack, 2.4, { turn: 0.4, after: 1.3 }), act.burst(boing, 0.7));
  scene.spot("Switch the footlights", [BX, STAGE + 0.02, BZ + D + 0.18], 0.24, act.lamps(0));
  return scene;
}

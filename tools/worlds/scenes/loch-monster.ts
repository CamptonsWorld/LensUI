import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, burstOf, person, roundTrip } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, step, together, turned, uneven, type Vec3 } from "../shapes";
import { birdOf, flies } from "../wings";

const [WIDE, DEEP] = [2.86, 1.96];
/** Below 0 on land. There are two shores: the castle's on the left, the farm's on the right. */
const shore = (x: number, z: number) => {
  const left = (flat((x + 2.62) / 1.28, (z + 0.2) / 1.62) - 1) * 1.2;
  const right = (flat((x - 2.68) / 1.3, (z + 0.15) / 1.6) - 1) * 1.2;
  return Math.min(left, right) + 0.07 * noise(x * 2.2, 3, z * 2.2);
};
const mound = (x: number, z: number, cx: number, cz: number, r: number) => {
  const u = clamp(1 - flat(x - cx, z - cz) / r, 0, 1);
  return u * u * (3 - 2 * u);
};
const CASTLE: Vec3 = [-1.98, 0.5, -0.72];
const FARM: Vec3 = [2.16, 0.56, -0.86];
const RING: Vec3 = [-2.1, 0, 0.72];
const hill = (x: number, z: number) => {
  const s = shore(x, z);
  if (s > 0) return -0.5 * step(0, 0.2, s);
  const rise = 0.05 + 0.13 * step(0, 0.5, -s) + 0.03 * noise(x * 2.4, 5, z * 2.4);
  return rise + 0.4 * step(0.1, 0.62, mound(x, z, CASTLE[0], CASTLE[2], 1.05)) + 0.62 * mound(x, z, 2.7, -1.15, 1.25);
};

export function lochMonster(): Scene {
  const scene = new Scene("loch-monster", "Loch monster", { rock: "#A5A2B4", grass: "#6FA94E", wall: "#FFE3C4", roof: "#DB3B32", wood: "#8A5B39", water: "#2C6C98", light: "#FFD368", pine: "#2E6B52", cloth: "#EC8A34", bloom: "#B870DC", metal: "#48C9A4", snow: "#F4F8FA" });
  scene.about = "A lake in the hills with a castle ruin, a piper, a steam train and a friendly monster in a red hat.";
  scene.words = "scotland scottish highlands loch ness nessie lake dinosaur bagpipes kilt tartan caber ghost cow stone circle runes viaduct steam train boat photograph terrier heather";
  scene.view = { yaw: 0.27, pitch: 0.33, distance: 17, target: [0, 0.3, 0] };
  scene.light = "dusk";
  scene.lampColour = "#FFD99A";
  scene.sky = skyLike("pattern-carrara", { stops: ["#1B2434", "#38475E", "#66788F", "#A9B3BF", "#F3DFC4"], loop: 40 });
  const kit = new Kit(scene, 1933);
  const [stone, moss, green, heather, jade, belly, red, white, orange, wood, dark, black, gold, lit, rune] = [kit.mat("stone", { glow: 0.3 }), kit.mat("grass", { glow: 0.2 }), kit.mat("leaf", { glow: 0.24 }), kit.mat("bloom", { glow: 0.4 }), kit.mat("jade", { surface: "metal", gain: 1.06, glow: 0.52, grain: 0.05 }), kit.mat("belly", { surface: "wall", gain: 0.98, glow: 0.52 }), kit.mat("roof", { glow: 0.46 }), kit.mat("white", { glow: 0.5 }), kit.mat("cloth", { glow: 0.45 }), kit.mat("wood", { glow: 0.26 }), kit.mat("dark"), kit.mat("coal", { surface: "wood", gain: 0.3 }), kit.mat("gold", { surface: "light", gain: 0.82, glow: 0.4 }), kit.mat("lit"), kit.mat("rune", { surface: "metal", gain: 1.3, glow: 1, group: 1 })];
  const skin = kit.mat("skin", { surface: "wall", gain: 0.92, glow: 0.6 });

  // ── the loch and its shores ──
  kit.sea({ w: WIDE, d: DEEP, y: 0, deep: 0.82, edge: 0.28, shore });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - WIDE - 0.012, Math.abs(z) - DEEP - 0.012, y - hill(x, z), -0.8 - y, shore(x, z) - 0.1) * 0.7, [0, -0.1, 0], 3.6), (x, y, z, _nx, ny) => {
    const s = shore(x, z);
    if (y < -0.06) return Math.abs(x) > WIDE - 0.02 || Math.abs(z) > DEEP - 0.02 ? { mat: stone, tone: 0.62 + 0.12 * noise(x * 4, y * 7, z * 4) } : null;
    if (ny < 0.55) return { mat: stone, tone: 0.84 + 0.14 * noise(x * 6, y * 8, z * 6) };
    if (s > -0.09) return { mat: stone, tone: 0.92 + 0.16 * noise(x * 12, 1, z * 12) };
    if (flat(x - 1.9, z - 0.62) < 0.42) return { mat: green, tone: 0.95 };
    return noise(x * 3.1, 2, z * 3.1) > 0.22 ? { mat: heather, tone: 0.72 + 0.2 * noise(x * 13, 1, z * 13) } : { mat: moss, tone: 1.02 + 0.14 * noise(x * 5, 1, z * 5) };
  });
  const open = (x: number, z: number) => shore(x, z) < -0.14 && Math.abs(x) < WIDE - 0.1 && Math.abs(z) < DEEP - 0.1 && flat(x - CASTLE[0], z - CASTLE[2]) > 0.68 && flat(x - 1.9, z - 0.62) > 0.44 && flat(x - FARM[0], z - FARM[2] - 0.1) > 0.56 && flat(x - RING[0], z - RING[2]) > 0.34;
  kit.tufts(640, [WIDE, DEEP], hill, open, { mat: "leaf", flowers: ["bloom", "bloom", "white"], often: 0.42 });

  // ── the castle ruin ──
  const bricks = (u: number, v: number) => (fract(v / 0.12) < 0.16 || fract((u + 9 + (Math.floor(v / 0.12) % 2) * 0.12) / 0.24) < 0.1 ? 0.72 : 0.94 + 0.12 * noise(Math.floor(u / 0.24) * 3, Math.floor(v / 0.12) * 5, 2));
  const [cx, cy, cz] = CASTLE;
  const broken = (a: number) => 1.22 + 0.13 * Math.sin(a * 2 + 0.6) + 0.07 * Math.sin(a * 5);
  scene.add(shape((x, y, z) => {
    const [dx, dz] = [x - cx + 0.22, z - cz + 0.12];
    const [r, a] = [flat(dx, dz), Math.atan2(dz, dx)];
    const wall = Math.max(Math.abs(r - 0.28) - 0.055, y - cy - broken(a) + 0.05 * Math.sign(Math.cos(a * 9)), cy - 0.25 - y);
    const windows = Math.min(...[[0.55, 0.9], [1.35, 0.62], [0.9, 0.28]].map(([w, up]) => {
      const u = Math.abs(((a - w + 9.4248) % 6.2832) - 3.1416) * 0.28;
      return Math.max(Math.min(flat(u, y - cy - up - 0.06) - 0.055, Math.max(u - 0.055, Math.abs(y - cy - up) - 0.07)), 0.1 - r);
    }));
    return Math.max(wall, -windows) * 0.75;
  }, [cx - 0.22, cy + 0.6, cz - 0.12], 1.0), (x, y, z, _nx, ny) => {
    const [dx, dz] = [x - cx + 0.22, z - cz + 0.12];
    const inside = flat(dx, dz) < 0.26;
    if (ny > 0.6) return { mat: moss, tone: 0.95 };
    return { mat: stone, tone: inside ? 0.55 : bricks(Math.atan2(dz, dx) * 0.28, y) * (noise(x * 5, y * 5, z * 5) > 0.35 ? 0.86 : 1) };
  });
  // What is left of the hall: a wall with a pointed window, and a stump.
  const arch = (u: number, v: number, w: number, h: number) => (v < 0 ? 1 : v < h ? Math.abs(u) - w : flat(Math.abs(u) + w * 0.8, v - h) - w * 1.8);
  scene.add(shape((x, y, z) => {
    const [u, v] = [x - cx - 0.4, y - cy];
    const top = 0.86 - 0.5 * step(0.1, 0.42, u) + 0.06 * Math.sign(Math.cos(u * 24));
    return Math.max(Math.abs(z - cz + 0.1) - 0.06, Math.abs(u) - 0.42, v - top, -0.3 - v, -arch(u + 0.02, v - 0.26, 0.1, 0.16), -arch(u - 0.27, v + 0.05, 0.08, 0.16)) * 0.8;
  }, [cx + 0.4, cy + 0.3, cz - 0.1], 0.85), (x, y, _z, _nx, ny) => (ny > 0.6 ? { mat: moss, tone: 1 } : { mat: stone, tone: bricks(x, y) }));
  for (const [x, z, r] of [[cx + 0.62, cz + 0.42, 0.1], [cx + 0.28, cz + 0.5, 0.075], [cx - 0.5, cz + 0.36, 0.09]]) scene.put(kit.boulder(r, Math.round(r * 100), { mat: "stone", moss: "grass" }), [x, hill(x, z) + r * 0.3, z]);
  const TOWER: Vec3 = [cx - 0.22, cy, cz - 0.12];
  scene.disc({ at: [TOWER[0], cy + 0.3, TOWER[2]], faces: [0, 0, 1], r: 0.02, mat: lit });
  const soft = kit.mat("ghost", { surface: "snow", gain: 1.12, glow: 0.92 });
  const ghost = scene.part({ pivot: [TOWER[0], cy + 0.7, TOWER[2]], axis: [0, 1, 0], shown: [0.3, 0.85, 0.5], near: { reach: 0.5, at: [TOWER[0], cy + 0.95, TOWER[2]], move: [0.1, 0.3, 0.17], stays: 1.2 } });
  scene.put(new Thing()
    .add(shape((x, y, z) => {
      const a = Math.atan2(z, x);
      const skirt = 0.115 + 0.05 * clamp((0.12 - y) / 0.3, 0, 1);
      return Math.max(y > 0.12 ? flat(flat(x, z), y - 0.12) - 0.115 : flat(x, z) - skirt, -0.17 + 0.035 * Math.sin(a * 5) - y) * 0.85;
    }, [0, 0.03, 0], 0.28), soft)
    .add(together(capsule([-0.1, 0.06, 0.03], [-0.19, 0.12, 0.08], 0.028), capsule([0.1, 0.06, 0.03], [0.19, 0.12, 0.08], 0.028)), soft)
    .disc({ at: [-0.042, 0.135, 0.118], faces: [-0.1, 0.1, 1], r: 0.021, mat: black })
    .disc({ at: [0.042, 0.135, 0.118], faces: [0.1, 0.1, 1], r: 0.021, mat: black })
    .disc({ at: [0, 0.07, 0.125], faces: [0, 0, 1], r: 0.026, mat: black }), [TOWER[0], cy + 0.62, TOWER[2]], { yaw: 0.35, part: ghost, looks: 0.8 });
  const shiver = scene.burst({ at: [TOWER[0], cy + 1.25, TOWER[2]], count: 50, mat: [soft, jade], r: 0.024, speed: 0.6, gravity: -0.15, seconds: 2.2, spread: 1.2, wide: 0.12 });

  // ── a ring of old stones ──
  for (let k = 0; k < 6; k += 1) {
    const a = k * 1.047 + 0.35;
    const [x, z] = [RING[0] + Math.cos(a) * 0.46, RING[2] + Math.sin(a) * 0.4];
    const [y, h, w] = [hill(x, z), 0.42 + 0.08 * ((k * 5) % 3), 0.085 + 0.014 * (k % 2)];
    scene.add(uneven(turned(box(x, y + h / 2 - 0.05, z, w, h / 2 + 0.05, 0.055, 0.03), x, z, 0.3 * Math.sin(k * 2)), 0.02, 9, k), (_x, py, _z, _nx, ny) => (ny > 0.6 ? { mat: moss, tone: 1 } : { mat: stone, tone: 0.86 + 0.16 * clamp((py - y) / h, 0, 1) }));
    [[-0.02, 0.62], [0.02, 0.55], [-0.02, 0.48], [0.02, 0.41], [0, 0.72], [0, 0.32]].forEach(([dx, v], j) => {
      if ((j + k) % 6 !== 5) scene.disc({ at: [x + dx + 0.035 * Math.sin(k), y + h * v + 0.04, z + 0.072], faces: [0.15, 0.1, 1], r: 0.0175, mat: rune, light: [1, 1, 0, 1] });
    });
  }
  scene.lamp([RING[0], 0.42, RING[2] + 0.12], { reach: 0.8, power: 0.5, group: 1, halo: 0.5 });

  // ── the viaduct and its train ──
  const [DECK, TRACK, SPAN] = [1.02, -1.5, 0.47];
  scene.add(shape((x, y, z) => {
    const u = (fract((x + 9) / SPAN) - 0.5) * SPAN;
    const hole = Math.min(flat(u, y - 0.68) - 0.175, Math.max(Math.abs(u) - 0.175, y - 0.68));
    return Math.max(Math.abs(z - TRACK) - 0.12, y - DECK, -0.6 - y, -hole, Math.abs(x - 0.55) - 2.2) * 0.8;
  }, [0.55, 0.2, TRACK], 2.4), (x, y, _z, _nx, ny) => (ny > 0.6 && y > DECK - 0.04 ? { mat: wood, tone: fract((x + 9) / 0.09) < 0.45 ? 0.75 : 1 } : Math.abs(y - DECK + 0.09) < 0.02 ? { mat: stone, tone: 1.2 } : { mat: stone, tone: bricks(x, y) }));
  scene.add(shape((x, y, z) => Math.max(Math.abs(Math.abs(z - TRACK) - 0.105) - 0.02, Math.abs(y - DECK - 0.03) - 0.045, Math.abs(x - 0.55) - 2.2), [0.55, DECK, TRACK], 2.25), { mat: stone, tone: 1.08 });
  const HALT: Vec3 = [1.0, DECK + 0.02, TRACK];
  const train = scene.part({ pivot: HALT });
  const wheels = (at: number[], r: number) => together(...at.map((x) => shape((px, y, z) => Math.max(flat(px - x, y - r) - r, Math.abs(z) - 0.085), [x, r, 0], r + 0.09)));
  const lying = (x0: number, x1: number, y0: number, r: number) => shape((x, y, z) => Math.max(flat(y - y0, z) - r, x0 - x, x - x1), [(x0 + x1) / 2, y0, 0], (x1 - x0) / 2 + r);
  // It runs to the left, so its front is at the low end of x.
  scene.put(new Thing()
    .add(lying(-0.42, -0.06, 0.18, 0.085), (x) => ({ mat: Math.abs(fract((x + 9) / 0.12) - 0.5) < 0.09 ? gold : jade, tone: 0.8 }))
    .add(lying(-0.47, -0.4, 0.18, 0.092), { mat: black, tone: 1.2 })
    .add(together(cylinder(-0.38, 0.31, 0, 0.034, 0.06), cone(-0.38, 0.385, 0, 0.03, 0.052, 0.022)), { mat: black, tone: 1.3 })
    .add(sphere(-0.2, 0.265, 0, 0.042), gold)
    .add(box(0.03, 0.2, 0, 0.095, 0.13, 0.095, 0.01), (x, y, _z, _nx, ny, nz) => (ny > 0.5 ? { mat: black, tone: 1.3 } : Math.abs(nz) > 0.5 && Math.abs(x - 0.02) < 0.05 && Math.abs(y - 0.25) < 0.036 ? { mat: lit, tone: 1 } : { mat: jade, tone: 0.8 }))
    .add(box(0.22, 0.14, 0, 0.075, 0.07, 0.08, 0.008), (_x, _y, _z, _nx, ny) => (ny > 0.5 ? { mat: black, tone: 1.2 } : { mat: jade, tone: 0.8 }))
    .add(wheels([-0.34, -0.19, -0.04, 0.17, 0.27], 0.058), { mat: red, tone: 0.8 })
    .add(sphere(-0.485, 0.2, 0, 0.024), lit), HALT, { part: train });
  for (const k of [0, 1]) scene.put(new Thing()
    .add(box(0, 0.19, 0, 0.25, 0.11, 0.09, 0.014), (x, y, _z, _nx, ny, nz) => {
      if (ny > 0.5 || y > 0.275) return { mat: black, tone: 1.3 };
      if (Math.abs(nz) > 0.5 && Math.abs(y - 0.215) < 0.036 && Math.abs(x) < 0.225) return Math.abs(fract((x + 9) / 0.15) - 0.5) > 0.4 ? { mat: red, tone: 1 } : { mat: lit, tone: 1 };
      return { mat: Math.abs(y - 0.15) < 0.014 ? gold : red, tone: 0.95 };
    })
    .add(wheels([-0.17, 0.17], 0.052), { mat: black, tone: 1.2 }), [HALT[0] + 0.6 + k * 0.54, HALT[1], TRACK], { part: train });
  const vapour = kit.mat("vapour", { surface: "snow", gain: 1, glow: 0.62, soft: true });
  const steam = scene.burst({ at: [HALT[0] - 0.42, HALT[1] + 0.44, TRACK], count: 80, mat: vapour, r: 0.075, speed: 0.75, gravity: -0.3, seconds: 2.6, spread: 0.42, wide: 0.04, way: [-0.45, 1, 0] });

  // ── the monster ──
  const NECK: Vec3 = [0.3, 0, 0.2];
  const LOOK = 0.62;
  const neck = scene.part({ pivot: NECK, axis: [Math.cos(LOOK), 0, -Math.sin(LOOK)], swing: 0.04, beats: 4, watch: { front: [Math.sin(LOOK), 0, Math.cos(LOOK)], most: 0.7 } });
  const spots = (x: number, y: number, z: number, front: boolean): Paint => (front ? { mat: belly, tone: fract((y + 9) / 0.12) < 0.2 ? 0.84 : 1 } : { mat: jade, tone: noise(x * 6, y * 6, z * 6) > 0.32 ? 1.3 : 0.94 });
  const smile = new Thing();
  for (let i = -5; i <= 5; i += 1) {
    const x = i * 0.0165;
    const y = 0.962 + 2.6 * x * x;
    smile.disc({ at: [x, y, 0.278 + 0.15 * Math.sqrt(Math.max(0.05, 1 - (x / 0.115) ** 2 - ((y - 1) / 0.09) ** 2))], faces: [x * 6, -0.2, 1], r: 0.0125, mat: dark });
  }
  scene.put(smile
    .add(melted(0.06, pole([0, -0.2, -0.06], [0, 0.22, 0.04], 0.21, 0.165), pole([0, 0.22, 0.04], [0, 0.62, -0.02], 0.165, 0.125), pole([0, 0.62, -0.02], [0, 0.98, 0.05], 0.125, 0.115), sphere(0, 1.06, 0.08, 0.16), ellipsoid(0, 1.0, 0.27, 0.115, 0.09, 0.15)), (x, y, z, nx, _ny, nz) => {
      if (y > 0.88) return { mat: z > 0.18 && y < 0.965 ? belly : jade, tone: 1.02 };
      return spots(x, y, z, nz > 0.45 && Math.abs(nx) < 0.62);
    })
    // A smile, and a flat red hat with a bobble.
    .add(melted(0.02, ellipsoid(0.02, 1.235, 0.03, 0.18, 0.055, 0.17), cylinder(0, 1.19, 0.04, 0.12, 0.03, 0.01)), (x, y, z) => (y < 1.205 ? { mat: white, tone: fract((Math.atan2(z - 0.04, x) / Math.PI) * 7) < 0.5 ? 1 : 0.55 } : { mat: red, tone: fract((x + 9) / 0.09) < 0.22 || fract((z + 9) / 0.09) < 0.22 ? 0.72 : 1.08 }))
    .add(sphere(0.02, 1.31, 0.03, 0.045), { mat: red, tone: 1.2 })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.1, 1.09, 0.185, 0.05))), { mat: white, tone: 1.12 }, { shadow: false })
    .disc({ at: [-0.108, 1.09, 0.238], faces: [-0.25, 0.05, 1], r: 0.027, mat: black })
    .disc({ at: [0.108, 1.09, 0.238], faces: [0.25, 0.05, 1], r: 0.027, mat: black })
    .disc({ at: [-0.042, 1.035, 0.41], faces: [-0.3, 0.6, 1], r: 0.015, mat: dark })
    .disc({ at: [0.042, 1.035, 0.41], faces: [0.3, 0.6, 1], r: 0.015, mat: dark }), NECK, { yaw: LOOK, part: neck });
  const humps = ([[-0.22, 0.05, 0.27, 0.15], [-0.72, -0.06, 0.23, 0.125], [-1.12, -0.1, 0.17, 0.1]] as const).map(([x, z, r, t], i) => {
    const part = scene.part({ pivot: [x, 0, z], axis: [0, 0, 1], move: [0, 0.03, 0], beats: 5, start: 1 - i * 0.22 });
    scene.add(shape((px, y, pz) => Math.max(flat(flat(px - x, y + 0.06) - r, pz - z) - t, -0.22 - y) * 0.95, [x, 0.05, z], r + t + 0.05), (px, y, pz) => {
      const ridge = Math.abs(pz - z) < 0.026 && flat(px - x, y + 0.06) > r;
      return ridge ? { mat: belly, tone: 0.9 } : spots(px, y, pz, false);
    }, { part });
    return part;
  });
  scene.add(melted(0.03, pole([-1.42, -0.12, -0.12], [-1.46, 0.12, -0.12], 0.07, 0.045), cone(-1.47, 0.2, -0.12, 0.075, 0.004, 0.08)), (x, y, z) => spots(x, y, z, false), { part: humps[2] });
  for (const [x, z, r] of [[NECK[0], NECK[2], 0.24], [-0.47, 0.05, 0.13], [0.04, 0.05, 0.13], [-0.94, -0.06, 0.12]]) for (let k = 0; k < 16; k += 1) {
    const a = (k / 16) * Math.PI * 2;
    scene.disc({ at: [x + Math.cos(a) * r, 0.055, z + Math.sin(a) * r], faces: [0, 1, 0], r: 0.034, mat: kit.mat("foam"), moves: DISC.wave });
  }
  const splash = scene.burst({ at: [NECK[0] - 0.05, 0.06, NECK[2]], count: 150, mat: [kit.mat("foam"), kit.mat("splash")], r: 0.045, speed: 1.35, gravity: 2.1, seconds: 1.6, spread: 0.9, wide: 0.22 });

  // ── somebody who has waited for this for years ──
  const BOAT: Vec3 = [-0.42, 0.05, 1.32];
  const bob = scene.part({ pivot: BOAT, axis: [0, 0, 1], swing: 0.05, beats: 5 });
  const ROW = 1.15;
  scene.put(kit.boat(1.0, { hull: "roof", stripe: "white" })
    .with(new Thing()
      .with(person(kit, { coat: gold, legs: dark, skin, hat: "none", sits: true }), [0, 0, 0])
      .add(ellipsoid(0, 0.272, -0.008, 0.066, 0.046, 0.062), { mat: orange, tone: 0.9 })
      .add(together(capsule([-0.06, 0.15, 0.01], [-0.06, 0.2, 0.13], 0.02), capsule([0.06, 0.15, 0.01], [0.06, 0.2, 0.13], 0.02)), gold)
      .add(box(0, 0.215, 0.15, 0.062, 0.042, 0.03, 0.008), { mat: black, tone: 1.3 })
      .add(sphere(0, 0.215, 0.185, 0.028), { mat: white, tone: 1 }), [0, 0.13, -0.08], 0, 1.15), BOAT, { yaw: ROW, part: bob });
  const lens: Vec3 = [BOAT[0] + Math.sin(ROW) * 0.16, BOAT[1] + 0.42, BOAT[2] + Math.cos(ROW) * 0.16];
  const flash = burstOf(scene, { speed: 0.5, gravity: 0, seconds: 0.7 }, Array.from({ length: 60 }, (_, i) => {
    const [a, r] = [i * 2.39996, 0.03 + 0.012 * (i % 9)];
    return { at: [lens[0] + Math.cos(a) * r, lens[1] + Math.sin(a) * r, lens[2] + 0.05] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.4] as Vec3, r: 0.05, mat: i % 3 ? soft : gold, start: 0 };
  }));

  // ── kilts ──
  const tartan = (x: number, y: number, z: number): Paint => {
    const u = Math.atan2(z, x) * 0.1;
    if (fract((u + 9) / 0.055) < 0.24 || Math.abs(y - 0.13) < 0.012) return { mat: moss, tone: 0.72 };
    return { mat: red, tone: 1.02 };
  };
  const highlander = (coat: number, hair: number, beard = true): Thing => new Thing()
    .add(together(...[-1, 1].map((s) => capsule([s * 0.034, 0.02, 0], [s * 0.032, 0.1, 0], 0.026))), (_x, y) => (y > 0.075 ? { mat: skin, tone: 1 } : { mat: white, tone: 0.95 }))
    .add(cone(0, 0.145, 0, 0.095, 0.062, 0.06), tartan)
    .add(melted(0.03, cone(0, 0.24, 0, 0.068, 0.05, 0.05), sphere(0, 0.29, 0, 0.046)), coat)
    .add(sphere(0, 0.375, 0.005, 0.058), skin)
    .add(beard ? melted(0.02, ellipsoid(0, 0.345, 0.035, 0.05, 0.042, 0.035), ellipsoid(0, 0.4, -0.02, 0.062, 0.042, 0.055)) : ellipsoid(0, 0.395, -0.022, 0.062, 0.05, 0.055), { mat: hair, tone: 1 });
  const PIPER: Vec3 = [-1.5, hill(-1.5, 0.08), 0.08];
  const march = scene.part({ pivot: PIPER, axis: [0, 0, 1], swing: 0.05, beats: 6 });
  scene.put(highlander(white, orange, false)
    .add(melted(0.02, ellipsoid(0, 0.455, -0.005, 0.066, 0.045, 0.06), cylinder(0, 0.425, 0, 0.064, 0.016, 0.006)), (_x, y) => (y < 0.436 ? { mat: red, tone: 1 } : { mat: black, tone: 1.6 }))
    .add(ellipsoid(-0.1, 0.235, 0.045, 0.05, 0.066, 0.055), (x, y, z) => tartan(x + 0.1, y, z - 0.045))
    .add(together(pole([-0.09, 0.32, 0.03], [-0.13, 0.62, -0.03], 0.014), pole([-0.07, 0.32, 0.01], [-0.06, 0.6, -0.06], 0.014), pole([-0.11, 0.31, 0.05], [-0.2, 0.55, 0.0], 0.013), pole([-0.05, 0.3, 0.07], [0.0, 0.35, 0.07], 0.01), pole([-0.03, 0.24, 0.1], [0.04, 0.12, 0.13], 0.013)), { mat: dark, tone: 1 })
    .add(together(sphere(-0.13, 0.63, -0.03, 0.022), sphere(-0.06, 0.61, -0.06, 0.022), sphere(-0.2, 0.56, 0, 0.02)), gold)
    .add(together(capsule([-0.06, 0.28, 0.01], [-0.02, 0.2, 0.11], 0.02), capsule([0.06, 0.28, 0.01], [0.02, 0.16, 0.12], 0.02)), white), PIPER, { yaw: 0.55, size: 1.16, part: march, looks: 0.5 });
  const NOTE = ["0011", "0010", "0010", "1110", "1110"];
  const tune = burstOf(scene, { speed: 0.02, gravity: -0.26, seconds: 3.4 }, [0, 1].flatMap((k) => NOTE.flatMap((row, j) => [...row].flatMap((v, i) => (v === "1" ? [{ at: [PIPER[0] - 0.2 + k * 0.3 + i * 0.045, PIPER[1] + 0.92 + k * 0.08 - j * 0.045, PIPER[2] + 0.08] as Vec3, faces: [k ? 0.7 : -0.7, 0.2, 0.3] as Vec3, r: 0.031, mat: k ? gold : soft, start: k }] : [])))));

  const TOSS: Vec3 = [1.82, hill(1.82, 0.66), 0.66];
  scene.put(highlander(white, orange).add(together(capsule([-0.06, 0.28, 0.01], [-0.06, 0.24, 0.14], 0.024), capsule([0.06, 0.28, 0.01], [0.06, 0.24, 0.14], 0.024)), white), TOSS, { yaw: 0.25, size: 1.3 });
  const LOG: Vec3 = [TOSS[0] + Math.sin(0.25) * 0.2, TOSS[1] + 0.72, TOSS[2] + Math.cos(0.25) * 0.2];
  const caber = scene.part({ pivot: LOG, axis: [0, 0, 1] });
  scene.add(pole([LOG[0], LOG[1] - 0.44, LOG[2]], [LOG[0], LOG[1] + 0.5, LOG[2]], 0.042, 0.055), (x, y, z, _nx, ny) => ({ mat: Math.abs(ny) > 0.6 ? belly : wood, tone: Math.abs(ny) > 0.6 ? 0.9 : 1.1 + 0.2 * noise(x * 20, y * 4, z * 20) }), { part: caber });

  // ── a shaggy cow ──
  const COW: Vec3 = [2.42, hill(2.42, 0.36), 0.36];
  const FACES = -0.05;
  const coat = (x: number, y: number, z: number): Paint => ({ mat: orange, tone: 0.92 + 0.28 * noise(x * 16, y * 5, z * 16) });
  scene.put(new Thing()
    .add(uneven(melted(0.04, ellipsoid(0, 0.27, -0.06, 0.135, 0.13, 0.23), ellipsoid(0, 0.22, -0.06, 0.13, 0.12, 0.21)), 0.028, 14, 2), coat)
    .add(together(...[-1, 1].flatMap((s) => [-0.2, 0.09].map((z) => capsule([s * 0.075, 0.15, z], [s * 0.078, 0.035, z], 0.038)))), coat)
    .add(capsule([0, 0.3, -0.28], [0.02, 0.1, -0.31], 0.022), coat), COW, { yaw: FACES, size: 1.25 });
  const nod = scene.part({ pivot: [COW[0] + Math.sin(FACES) * 0.2, COW[1] + 0.38, COW[2] + Math.cos(FACES) * 0.2], axis: [0, 0, 1], swing: 0.04, beats: 3 });
  scene.put(new Thing()
    .add(uneven(melted(0.03, sphere(0, 0.36, 0.2, 0.095), ellipsoid(0, 0.31, 0.27, 0.064, 0.07, 0.07)), 0.014, 14, 5), coat)
    .add(ellipsoid(0, 0.275, 0.325, 0.05, 0.036, 0.03), { mat: belly, tone: 0.95 })
    .add(uneven(ellipsoid(0, 0.4, 0.255, 0.075, 0.075, 0.045), 0.02, 18, 3), (x, y, z) => ({ mat: orange, tone: 1.15 + 0.25 * noise(x * 40, y * 3, z * 20) }))
    .add(together(...[-1, 1].flatMap((s) => [pole([s * 0.07, 0.42, 0.19], [s * 0.19, 0.43, 0.2], 0.022, 0.019), pole([s * 0.19, 0.43, 0.2], [s * 0.25, 0.53, 0.21], 0.019, 0.007)])), { mat: white, tone: 1.05 })
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.12, 0.37, 0.18, 0.05, 0.024, 0.03))), coat)
    .disc({ at: [-0.02, 0.28, 0.358], faces: [-0.2, 0, 1], r: 0.01, mat: dark })
    .disc({ at: [0.02, 0.28, 0.358], faces: [0.2, 0, 1], r: 0.01, mat: dark }), COW, { yaw: FACES, size: 1.25, part: nod });
  const HEART = ["01010", "11111", "11111", "01110", "00100"];
  const love = burstOf(scene, { speed: 0.02, gravity: -0.2, seconds: 2.8 }, HEART.flatMap((row, j) => [...row].flatMap((v, i) => (v === "1" ? [{ at: [COW[0] - 0.09 + i * 0.046, COW[1] + 1.0 - j * 0.046, COW[2] + 0.2] as Vec3, faces: [0.4, 0.2, 0.3] as Vec3, r: 0.032, mat: red, start: 0 }] : []))));

  // ── the farm, a jetty and a small white dog ──
  const thatch = kit.mat("thatch", { surface: "light", gain: 0.62, glow: 0.2, grain: 0.14 });
  scene.put(new Thing()
    .add(box(0, 0.05, 0, 0.42, 0.32, 0.24, 0.012), (x, y, _z, _nx, _ny, nz) => {
      const [door, pane] = [Math.max(Math.abs(x) - 0.07, y - 0.25), Math.max(Math.abs(Math.abs(x) - 0.25) - 0.06, Math.abs(y - 0.17) - 0.06)];
      if (nz > 0.5 && door < 0) return { mat: red, tone: fract((x + 9) / 0.05) < 0.25 ? 0.75 : 1 };
      if (nz > 0.5 && pane < 0.028) return pane < 0 ? { mat: lit, tone: 1 } : { mat: wood, tone: 1 };
      return { mat: white, tone: 0.94 + 0.08 * noise(x * 9, y * 9, 2) };
    })
    .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.48, y - 0.4 - 0.28 * (1 - Math.abs(z) / 0.32), 0.35 - y - 0.04 * noise(x * 14, 1, z)) * 0.8, [0, 0.52, 0], 0.62), (x, y, z) => ({ mat: thatch, tone: 0.92 + 0.3 * noise(x * 26, y * 5, z * 5) }))
    .add(together(box(-0.37, 0.7, 0, 0.055, 0.12, 0.06, 0.008), box(0.37, 0.7, 0, 0.055, 0.12, 0.06, 0.008)), stone), FARM, { yaw: 0.05 });
  scene.lamp([FARM[0], FARM[1] + 0.22, FARM[2] + 0.36], { reach: 0.8, power: 0.9, group: 0, halo: 0.3 });
  const PIER = { z: 1.12, from: 0.72, to: 1.74, y: 0.13 };
  scene.add(box((PIER.from + PIER.to) / 2, PIER.y, PIER.z, (PIER.to - PIER.from) / 2, 0.022, 0.15, 0.006), (x) => ({ mat: wood, tone: fract((x + 9) / 0.085) < 0.2 ? 0.65 : 1.1 }));
  scene.add(together(...[0.78, 1.16, 1.5].flatMap((x) => [-0.12, 0.12].map((dz) => pole([x, -0.3, PIER.z + dz], [x, PIER.y + (x < 1 ? 0.12 : 0), PIER.z + dz], 0.026)))), { mat: wood, tone: 0.9 });
  scene.put(kit.lampPost(0.42, { post: "wood", reach: 1.1, power: 1.3 }), [0.82, PIER.y, PIER.z - 0.1]);
  const DOG: Vec3 = [1.12, PIER.y + 0.02, PIER.z];
  const fetch = scene.part({ pivot: DOG, axis: [0, 1, 0] });
  scene.put(beast(kit, { coat: white, long: 0.085, legs: 0.035, thick: 0.024, wide: 0.055, deep: 0.058, neck: [-0.01, 0.045], head: 0.062, ears: "up", tail: "bushy" }), DOG, { yaw: -Math.PI / 2, size: 1.35, part: fetch, looks: 0.9 });
  const paddle = scene.burst({ at: [0.18, 0.05, 1.22], count: 60, mat: [kit.mat("foam"), kit.mat("splash")], r: 0.034, speed: 0.9, gravity: 2, seconds: 1.1, spread: 0.7, wide: 0.06 });

  // ── pines, and an eagle ──
  for (const [x, z, h, r] of [[-2.66, -1.55, 0.8, 0.26], [-2.7, -0.05, 0.62, 0.2], [2.7, -1.3, 0.8, 0.26], [2.3, -1.66, 0.7, 0.22], [1.52, -1.05, 0.5, 0.17], [-2.72, 1.05, 0.55, 0.18], [2.74, 0.9, 0.5, 0.17]]) scene.put(kit.pine(h, r), [x, hill(x, z) - 0.03, z]);
  const soar = scene.part({ pivot: [0.2, 0, -0.4], turns: 1 });
  scene.put(kit.bird("wood", "dark", "brass", { flying: true }), [0.2 + 1.45, 1.86, -0.4 + 0.3], { yaw: Math.atan2(0.3, -1.45), size: 1.5, part: soar });

  // ── what a person can touch ──
  // ── a puffin ──
  flies(scene, birdOf(kit, { coat: black, belly: white, head: white, beak: orange, bill: "broad", span: 0.86, broad: 0.85 }), [-1.7, 1.35, 1.0], { yaw: 1.2, size: 0.95, flaps: 0.7, beats: 39, from: [-2.4, 0.5, 1.95], to: [2.2, 2.2, 2.0], speed: 1.9, strolls: 9 });

  scene.spot("Take a picture from the boat", lens, 0.2, act.burst(flash), act.burst(flash, 0.9), act.swing(bob, 2.4, { turn: 0.14 }));
  scene.spot("Throw a stick for the dog", [DOG[0], DOG[1] + 0.12, DOG[2]], 0.18, ...roundTrip(fetch, 4.6, [-0.95, -0.12, 0.1]), act.hop(fetch, 0.5, 0.12), act.burst(paddle, 1.2), act.burst(paddle, 2.2));
  scene.spot("Play the bagpipes", [PIPER[0], PIPER[1] + 0.3, PIPER[2]], 0.28, act.swing(march, 3, { turn: 0.13 }), act.burst(tune, 0.1), act.burst(tune, 1.8));
  scene.spot("Toss the caber", [LOG[0], LOG[1], LOG[2]], 0.34, act.spin(caber, 2.2, -1, { move: [0.18, 0.75, 0.1] }));
  scene.spot("Stroke the shaggy cow", [COW[0] + 0.02, COW[1] + 0.42, COW[2] + 0.22], 0.3, act.swing(nod, 2.4, { turn: 0.24 }), act.burst(love, 0.2));
  scene.spot("Call the ghost from the tower", [TOWER[0], cy + 1.0, TOWER[2]], 0.36, act.go(ghost, 6, { move: [0.3, 0.85, 0.5] }), act.swing(ghost, 4.4, { turn: 0.5, after: 0.8 }), act.burst(shiver, 0.7));
  scene.spot("Light or put out the runes", [RING[0], 0.34, RING[2]], 0.46, act.lamps(1));
  scene.spot("Roll the humps like waves", [-0.72, 0.16, -0.06], 0.4, ...humps.flatMap((part, i) => [act.hop(part, 0.8, 0.16, { after: i * 0.22 }), act.hop(part, 0.8, 0.14, { after: 1.1 + i * 0.22 })]));
  scene.spot("Let the monster dive", [NECK[0] + 0.06, 0.8, NECK[2]], 0.5, act.go(neck, 5.4, { move: [0.06, -0.62, 0.08], turn: 1.35, after: 0.2 }), ...humps.map((part, i) => act.go(part, 5, { move: [0, -0.55, 0], after: 0.5 + i * 0.2 })), act.burst(splash, 0.9), act.burst(splash, 3.8));
  scene.spot("Send the train over the viaduct", [HALT[0] + 0.2, DECK + 0.2, TRACK], 0.6, act.go(train, 8, { move: [-1.75, 0, 0] }), act.burst(steam), act.burst(steam, 0.9));
  scene.spot("Switch the farm and jetty lights", [FARM[0], FARM[1] + 0.26, FARM[2] + 0.2], 0.4, act.lamps(0));
  return scene;
}

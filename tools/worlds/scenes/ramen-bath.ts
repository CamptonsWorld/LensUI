import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { leaper } from "../animals";
import { comes, cross, lathe, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, tipped, together, unit, without, type Vec3 } from "../shapes";

const TAU = Math.PI * 2;
/** How high the soup stands, and the rim of the bowl. */
const [SOUP, RIM] = [0.95, 1.06];

export function ramenBath(): Scene {
  const scene = new Scene("ramen-bath", "Ramen baths", { rock: "#8E8782", grass: "#86C94A", wall: "#FFE2A0", roof: "#F28A34", wood: "#B8773F", water: "#4E9AD8", light: "#F0AE3C", pine: "#2C4A3E", cloth: "#DB3A2C", bloom: "#F88FB4", metal: "#C6CCDA", snow: "#FFFDF6" });
  scene.about = "The best baths in town are hot, salty and full of noodles. A rice ball running late comes to your pointer.";
  scene.words = "soup noodles bowl japan japanese food egg pork swim swimming bathing people tiny spa hot spring spoon slide chopsticks funny";
  scene.view = { yaw: 0.3, pitch: 0.42, distance: 17, target: [0, 1.1, 0] };
  scene.headroom = 0.24;
  scene.light = "day";
  scene.key = [-0.42, 0.74, 0.52];
  scene.lampColour = "#FFD9A0";
  scene.sky = skyLike("pack-paper-minimal", { stops: ["#FFF3DC", "#FFE3B8", "#F7B48A", "#E8604A"], loop: 40 });
  const kit = new Kit(scene, 8080);
  const [red, white, cream, noodle, broth, yolk, onion, nori, blue, pink, gold, wood, dark, pork, steel, black] = [
    kit.mat("cloth", { glow: 0.42 }), kit.mat("white", { glow: 0.5 }), kit.mat("wall", { glow: 0.42 }), kit.mat("noodle", { surface: "wall", gain: 1.14, glow: 0.58 }), kit.mat("broth", { surface: "light", gain: 0.8, glow: 0.46, grain: 0.03 }),
    kit.mat("yolk", { surface: "roof", gain: 1.12, glow: 0.52 }), kit.mat("onion", { surface: "grass", gain: 0.94, glow: 0.5 }), kit.mat("nori", { surface: "pine", gain: 1, glow: 0.35 }), kit.mat("water", { glow: 0.45 }), kit.mat("bloom", { glow: 0.5 }),
    kit.mat("mustard", { surface: "light", gain: 0.9, glow: 0.45 }), kit.mat("wood", { glow: 0.36 }), kit.mat("dark"), kit.mat("pork", { surface: "wood", gain: 1.12, glow: 0.5 }), kit.mat("metal", { glow: 0.4 }), kit.mat("black"),
  ];
  const [fair, brown] = [kit.mat("skin", { surface: "wall", gain: 0.98, glow: 0.6 }), kit.mat("brown skin", { surface: "wood", gain: 1.2, glow: 0.62 })];
  const lit = kit.mat("lit");
  const glowing = kit.mat("lit red", { surface: "cloth", gain: 1.2, glow: 0.92, group: 0 });
  const steam = kit.mat("vapour", { surface: "snow", gain: 1, glow: 0.9 });

  // ── the counter ──
  scene.add(shape((x, y, z) => Math.max(flat(Math.max(0, Math.abs(x) - 1.98), Math.max(0, Math.abs(z - 0.17) - 1.45)) - 0.36, Math.abs(y + 0.09) - 0.09), [0, -0.09, 0.17], 3.2), (x, y, z, _nx, ny): Paint => {
    if (ny < 0.5) return { mat: wood, tone: 0.7 + 0.06 * noise(x * 3, y * 20, z * 3) };
    const row = Math.floor((z + 9) / 0.52);
    return { mat: wood, tone: fract((z + 9) / 0.52) < 0.04 ? 0.66 : 0.92 + 0.1 * shadeOf(row, 3) + 0.09 * noise(x * 1.6 + row * 7, 1, z * 13) };
  });

  // ── the bowl: red outside with white waves, and a red key pattern inside ──
  const outer: [number, number][] = [[0, 0.62], [0.11, 0.64], [0.13, 0.8], [0.34, 1.16], [0.62, 1.42], [0.86, 1.54], [RIM, 1.6]];
  const inner: [number, number][] = [[0.2, 0.6], [0.4, 1.1], [0.66, 1.35], [0.88, 1.47], [RIM + 0.05, 1.54]];
  const KEY = ["1111110", "1000010", "1011010", "1001010", "1111010"];
  scene.add(without(lathe([0, 0, 0], outer), lathe([0, 0, 0], inner)), (x, y, z, nx, _ny, nz): Paint => {
    const a = Math.atan2(z, x);
    if (y > RIM - 0.025) return { mat: red, tone: 1.1 };
    if (nx * x + nz * z < 0) {
      const [i, j] = [Math.floor(((a + Math.PI) * 1.5) / 0.0395), Math.floor((RIM - 0.035 - y) / 0.036)];
      return j >= 0 && j < 5 && KEY[j][((i % 7) + 7) % 7] === "1" ? { mat: red, tone: 1.02 } : { mat: white, tone: 0.95 };
    }
    if (y < 0.12) return { mat: gold, tone: 1 };
    // Rows of waves, each a few rings one inside the other.
    if (y > 0.46 && y < 0.9) {
      const row = Math.floor((y - 0.46) / 0.22);
      const u = fract((a / TAU) * 20 + (row & 1) * 0.5) - 0.5;
      const ring = flat(u * 2, (y - 0.46) / 0.22 - row);
      return (ring > 0.76 && ring < 1) || (ring > 0.28 && ring < 0.5) ? { mat: white, tone: 1.04 } : { mat: red, tone: 0.98 };
    }
    return Math.abs(y - 0.95) < 0.018 ? { mat: gold, tone: 1.05 } : { mat: red, tone: 0.96 };
  });

  // ── the soup, with drops of oil on it ──
  const oil = Array.from({ length: 34 }, () => {
    const [a, r] = [kit.rnd() * TAU, 1.42 * Math.sqrt(kit.rnd())];
    return [Math.cos(a) * r, Math.sin(a) * r, kit.between(0.035, 0.1)];
  });
  scene.add(cylinder(0, SOUP - 0.03, 0, 1.49, 0.03, 0.004), (x, _y, z): Paint => {
    const drop = Math.min(...oil.map(([a, b, r]) => Math.abs(flat(x - a, z - b) - r)));
    if (drop < 0.014) return { mat: broth, tone: 1.32 };
    if (oil.some(([a, b, r]) => flat(x - a, z - b) < r)) return { mat: broth, tone: 1.12 };
    return { mat: broth, tone: 0.92 + 0.12 * noise(x * 1.7, 1, z * 2.6) - 0.16 * clamp((flat(x, z) - 1.28) / 0.2, 0, 1) };
  }, { shadow: false });
  for (let k = 0; k < 46; k += 1) {
    const [a, r] = [kit.rnd() * TAU, 1.36 * Math.sqrt(kit.rnd())];
    scene.disc({ at: [Math.cos(a) * r, SOUP + 0.012, Math.sin(a) * r], faces: [0, 1, 0], r: 0.018, mat: white, moves: DISC.glint, start: kit.rnd(), light: [1, 0.9, 0, 0.4] });
  }
  for (let k = 0; k < 54; k += 1) scene.disc({ at: [kit.between(-1.1, 1.1), SOUP + 0.03, kit.between(-0.95, 0.75)], faces: [0, 1, 0], r: kit.between(0.014, 0.025), mat: steam, moves: DISC.steam, start: kit.rnd(), light: [0.95, 0.6, 0.2, 0] });

  // ── the noodles: a heap, and a curtain of them pulled up by two chopsticks ──
  const loops = [[0.0, -0.5], [0.52, -0.42], [-0.42, -0.62], [0.3, -0.86], [0.24, -0.12]];
  scene.add(shape((x, y, z) => {
    const near = loops.map(([a, b]) => flat(x - a, (z - b) * 1.2)).sort((p, q) => p - q)[0];
    const ridge = Math.abs(Math.sin((near * Math.PI) / 0.088));
    const high = SOUP + 0.27 * Math.sqrt(Math.max(0, 1 - ((x - 0.08) / 0.86) ** 2 - ((z + 0.5) / 0.52) ** 2)) + 0.045 * ridge;
    return Math.max((y - high) * 0.62, SOUP - 0.08 - y, (flat((x - 0.08) / 0.86, (z + 0.5) / 0.52) - 1) * 0.45);
  }, [0.08, SOUP + 0.1, -0.5], 0.98), (x, _y, z): Paint => {
    const near = loops.map(([a, b]) => flat(x - a, (z - b) * 1.2)).sort((p, q) => p - q)[0];
    return { mat: noodle, tone: 0.72 + 0.36 * Math.abs(Math.sin((near * Math.PI) / 0.088)) };
  });
  const [NX, NZ, NY] = [0.12, -0.42, 2.47];
  const strand = (x: number, y: number, z: number): [number, number] => {
    const u = x - NX - 0.03 * Math.sin(y * 2.6);
    const i = clamp(Math.round(u / 0.082), -3, 3);
    return [u - i * 0.082 + 0.014 * Math.sin(y * 5.2 + i * 2.4), i + z * 0];
  };
  scene.add(shape((x, y, z) => {
    const [local, i] = strand(x, y, z);
    const thick = 0.034 + 0.005 * Math.sin(y * 8 + i * 1.7);
    if (y > NY) return (flat(local, flat(y - NY, z - NZ) - 0.085) - thick) * 0.8;
    return Math.max((flat(local, Math.abs(z - NZ) - 0.085) - thick) * 0.75, 1.05 - y);
  }, [NX, 1.82, NZ], 0.92), (x, y, z): Paint => {
    const [local, i] = strand(x, y, z);
    return { mat: noodle, tone: 1.08 - 0.42 * clamp((Math.abs(local) - 0.014) / 0.02, 0, 1) + 0.05 * Math.sin(y * 6 + i * 2) };
  }, { sway: (_x, y) => 0.1 * Math.sin(clamp((y - 1.05) / 1.4, 0, 1) * Math.PI) });
  const [TIP, END]: [Vec3, Vec3] = [[-0.62, 2.4, NZ + 0.045], [2.0, 2.86, -0.2]];
  for (const back of [0, 1]) {
    const [a, b]: [Vec3, Vec3] = [[TIP[0] + 0.02 * back, TIP[1] + 0.03 * back, TIP[2] - 0.1 * back], [END[0], END[1] + 0.05 * back, END[2] - 0.22 * back]];
    scene.add(pole(a, b, 0.032, 0.056), (x) => ({ mat: x > 1.86 || Math.abs(x - 1.5) < 0.03 || Math.abs(x - 1.4) < 0.03 ? gold : x > 1.2 ? red : dark, tone: 1.05 }));
  }

  // ── a spoon for a slide ──
  const [A, B]: [Vec3, Vec3] = [[-0.86, SOUP - 0.02, 0.52], [-2.02, 1.68, 1.02]];
  const long = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
  const e = unit([B[0] - A[0], B[1] - A[1], B[2] - A[2]]);
  const s = unit(cross(e, [0, 1, 0]));
  const n = cross(s, e);
  scene.add(shape((x, y, z) => {
    const p: Vec3 = [x - A[0], y - A[1], z - A[2]];
    const [a, b, c] = [e, s, n].map((v) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2]);
    const wide = mix(0.15, 0.115, clamp(a / long, 0, 1));
    const handle = Math.max(Math.abs(c - 4.6 * b * b) - 0.024, Math.abs(b) - wide, 0.1 - a, a - long + 0.9 * b * b);
    const bowl = Math.max(Math.abs(flat(flat(x - A[0], (z - A[2]) * 1.15), (y - A[1] - 0.15) * 1.2) - 0.31) - 0.026, y - A[1] - 0.1);
    return Math.min(handle, bowl) * 0.75;
  }, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], long / 2 + 0.4), (x, y, z): Paint => {
    const p: Vec3 = [x - A[0], y - A[1], z - A[2]];
    const [a, b] = [e, s].map((v) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2]);
    return a > 0.24 && Math.abs(Math.abs(b) - 0.05) < 0.014 ? { mat: blue, tone: 1 } : { mat: white, tone: 1.02 };
  });

  // ── who has come for a bath ──
  const hairs = [dark, black, kit.mat("hair", { surface: "wood", gain: 0.72, glow: 0.4 })];
  const swimmer = (o: { skin: number; suit: number; hair: number; wave?: boolean; sits?: boolean; towel?: boolean }): Thing => {
    const up = o.sits ? -0.13 : 0;
    const t = person(kit, { coat: o.skin, legs: o.suit, skin: o.skin, hat: "none", wave: o.wave, sits: o.sits })
      .add(ellipsoid(0, 0.178 + up, 0, 0.074, 0.05, 0.062), o.suit)
      .add(ellipsoid(0, 0.402 + up, -0.014, 0.062, 0.044, 0.058), o.hair);
    if (o.towel) t.add(box(0, 0.452 + up, 0, 0.056, 0.02, 0.044, 0.01), (x) => ({ mat: Math.abs(x) > 0.03 && Math.abs(x) < 0.043 ? red : white, tone: 1.05 }));
    return t;
  };
  /** Someone up to the chest in soup. */
  const bather = (skin: number, hair: number, towel: boolean): Thing => {
    const t = new Thing()
      .add(melted(0.03, ellipsoid(0, -0.01, 0, 0.09, 0.07, 0.06), sphere(0, 0.05, 0, 0.04), capsule([-0.08, 0.0, 0], [-0.13, -0.05, 0.07], 0.026), capsule([0.08, 0.0, 0], [0.13, -0.05, 0.07], 0.026)), skin)
      .add(sphere(0, 0.135, 0.005, 0.066), skin)
      .add(ellipsoid(0, 0.165, -0.014, 0.07, 0.05, 0.066), hair);
    if (towel) t.add(box(0, 0.222, 0, 0.066, 0.022, 0.05, 0.01), (x) => ({ mat: Math.abs(x) > 0.036 && Math.abs(x) < 0.052 ? red : white, tone: 1.05 }));
    return t;
  };
  const crowd = ([[-1.24, -0.32, fair, 0, true], [-1.0, -0.76, brown, 1, true], [1.28, 0.34, fair, 2, true]] as const).map(([x, z, skin, hair, towel], i) => {
    const part = scene.part({ pivot: [x, SOUP, z], move: [0, 0.02, 0], beats: 4 + i, start: i * 0.3 });
    scene.put(bather(skin, hairs[hair], towel), [x, SOUP + 0.01, z], { yaw: i === 2 ? -0.5 : 0.75 - i * 0.3, size: 1.12, part, looks: 0.9 });
    return part;
  });

  const D: Vec3 = [TIP[0] + 0.1, TIP[1] + 0.06, TIP[2] - 0.03];
  const diver = scene.part({ pivot: [D[0], D[1] + 0.2, D[2]], axis: [0, 0, 1] });
  scene.put(swimmer({ skin: brown, suit: blue, hair: black, wave: true }), D, { yaw: 0.1, size: 0.95, part: diver, looks: 0.7 });
  const LAND: Vec3 = [-0.92, SOUP - 0.62, 0.06];

  const K: Vec3 = [NX, 1.12, NZ + 0.2];
  const climber = scene.part({ pivot: [K[0], K[1] + 0.2, K[2]], axis: [0, 0, 1], near: { reach: 0.28, move: [0, 0.12, 0] } });
  scene.put(new Thing()
    .add(together(capsule([-0.035, 0.16, 0], [-0.075, 0.07, -0.05], 0.028), capsule([0.035, 0.16, 0], [0.08, 0.12, -0.05], 0.028)), fair)
    .add(melted(0.03, ellipsoid(0, 0.19, 0, 0.07, 0.055, 0.055), capsule([0, 0.2, 0], [0, 0.28, 0], 0.058)), (_x, y) => (y < 0.215 ? red : fair))
    .add(together(capsule([-0.05, 0.28, 0], [-0.09, 0.39, -0.06], 0.021), capsule([0.05, 0.28, 0], [0.085, 0.34, -0.06], 0.021)), fair)
    .add(sphere(0, 0.365, 0, 0.058), fair).add(ellipsoid(0, 0.385, 0.012, 0.063, 0.053, 0.061), hairs[2]), K, { yaw: 0.1, size: 1.02, part: climber });

  const TOP: Vec3 = [B[0] - e[0] * 0.16 + n[0] * 0.05, B[1] - e[1] * 0.16 + n[1] * 0.05, B[2] - e[2] * 0.16 + n[2] * 0.05];
  const slider = scene.part({ pivot: TOP, axis: [0, 1, 0] });
  scene.put(swimmer({ skin: fair, suit: pink, hair: hairs[2], sits: true, wave: true }), TOP, { yaw: Math.atan2(-e[0], -e[2]), size: 0.98, part: slider, looks: 0.5 });

  // ── a slice of fish cake for a raft ──
  const F: Vec3 = [-0.3, SOUP + 0.015, 0.98];
  const raft = scene.part({ pivot: F, move: [0, 0.012, 0], beats: 5, near: { reach: 0.36, turn: 0.8 } });
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(flat(x, z) - 0.25 - 0.02 * Math.cos(Math.atan2(z, x) * 14), Math.abs(y - 0.02) - 0.045) * 0.8, [0, 0.02, 0], 0.3), (x, _y, z, _nx, ny): Paint => {
      const [r, a] = [flat(x, z), Math.atan2(z, x)];
      return ny > 0.5 && r < 0.2 && fract(r / 0.092 - a / TAU) < 0.42 ? { mat: pink, tone: 1.05 } : { mat: white, tone: 1.02 };
    })
    .with(swimmer({ skin: fair, suit: blue, hair: black, sits: true }), [-0.1, 0.06, 0], 0.3, 0.92)
    .with(swimmer({ skin: brown, suit: gold, hair: hairs[2], sits: true, wave: true }), [0.1, 0.06, -0.02], -0.2, 0.92), F, { part: raft });

  // ── half an egg for a boat, with bean sprouts for oars ──
  const G: Vec3 = [0.86, SOUP + 0.02, 0.6];
  const egg = scene.part({ pivot: G, axis: [Math.sin(0.3), 0, Math.cos(0.3)], move: [0, 0.012, 0], beats: 4, near: { reach: 0.38, turn: 0.12, move: [0, 0.02, 0] } });
  const sprout = (side: number) => together(pole([side * 0.14, 0.17, 0.02], [side * 0.36, -0.01, 0.1], 0.014), ellipsoid(side * 0.385, -0.02, 0.11, 0.045, 0.02, 0.03));
  scene.put(new Thing()
    .add(without(ellipsoid(0, 0.09, 0, 0.255, 0.2, 0.34), box(0, 0.39, 0, 0.4, 0.3, 0.4)), (_x, y) => ({ mat: white, tone: y > 0.07 ? 1.08 : 0.96 }))
    .add(ellipsoid(0, 0.085, 0.01, 0.17, 0.075, 0.215), (x, y, z) => ({ mat: yolk, tone: 1 + 0.1 * noise(x * 12, y * 12, z * 12) }))
    .add(together(sprout(-1), sprout(1)), (x) => (Math.abs(x) > 0.34 ? gold : white))
    .with(swimmer({ skin: fair, suit: red, hair: black, sits: true, towel: true }), [0, 0.13, -0.03], 0, 0.95), G, { yaw: -1.0, part: egg });

  // ── a spring onion ring, and someone in it ──
  const O: Vec3 = [0.34, SOUP + 0.02, 0.98];
  const swim = scene.part({ pivot: O, move: [0, 0.018, 0], beats: 6 });
  const hoop = (r: number, thick: number) => shape((x, y, z) => flat(flat(x, z) - r, y) - thick, [0, 0, 0], r + thick + 0.02);
  scene.put(new Thing().add(hoop(0.15, 0.05), (_x, y, _z) => ({ mat: onion, tone: y > 0.02 ? 1.12 : 0.92 })).with(bather(brown, hairs[1], false), [0, 0.03, 0], 0, 1.05), O, { yaw: 0.2, part: swim, looks: 0.8 });
  for (let k = 0; k < 15; k += 1) {
    const [a, r] = [kit.rnd() * TAU, kit.between(0.5, 1.38)];
    const at: Vec3 = [Math.cos(a) * r, SOUP + 0.01, Math.sin(a) * r];
    if (flat(at[0] - F[0], at[2] - F[2]) < 0.34 || flat(at[0] - G[0], at[2] - G[2]) < 0.4 || flat(at[0] - A[0], at[2] - A[2]) < 0.4 || (at[2] < -0.05 && Math.abs(at[0] - 0.1) < 0.8)) continue;
    scene.put(new Thing().add(hoop(kit.between(0.045, 0.065), 0.018), { mat: onion, tone: k % 2 ? 1.12 : 0.88 }), at, {});
  }
  for (const [x, z] of [[0.62, 1.1], [0.72, 1.02], [0.6, 0.94], [1.1, 0.16], [1.02, 0.08], [-0.62, 1.12], [-1.2, 0.12], [-1.1, 0.2]]) scene.put(new Thing().add(box(0, 0.02, 0, 0.034, 0.028, 0.03, 0.014), gold), [x, SOUP, z], { yaw: x * 9 });

  // ── a slice of pork to lie on, and a parasol from somebody's drink ──
  const P: Vec3 = [1.0, SOUP + 0.12, -0.3];
  const lie = 0.62;
  const slice = tipped(shape((x, y, z) => Math.max(flat(x - P[0], (z - P[2]) * 1.06) - 0.37 - 0.02 * noise(x * 4, 1, z * 4), Math.abs(y - P[1]) - 0.045) * 0.85, P, 0.45), P, [1, 0, 0], lie);
  scene.add(slice, (x, y, z): Paint => {
    const v = (z - P[2]) * Math.cos(lie) - (y - P[1]) * Math.sin(lie);
    const [r, a] = [flat(x - P[0], v), Math.atan2(v, x - P[0])];
    return r > 0.31 ? { mat: pork, tone: 0.62 } : Math.abs(fract(r / 0.17 - a / TAU + 0.05 * noise(x * 9, y * 9, z * 9)) - 0.5) < 0.12 ? { mat: cream, tone: 1.02 } : { mat: pork, tone: 1.08 };
  });
  const sun = scene.part({ pivot: [P[0], P[1] + 0.09, P[2] + 0.05], axis: [1, 0, 0] });
  scene.put(new Thing()
    .add(together(capsule([-0.035, 0.05, 0.02], [-0.04, 0.05, 0.19], 0.027), capsule([0.035, 0.05, 0.02], [0.045, 0.05, 0.19], 0.027)), brown)
    .add(ellipsoid(0, 0.055, -0.01, 0.074, 0.046, 0.055), gold).add(melted(0.03, capsule([0, 0.055, -0.03], [0, 0.055, -0.14], 0.058), capsule([-0.06, 0.055, -0.14], [-0.12, 0.05, -0.22], 0.021), capsule([0.06, 0.055, -0.14], [0.12, 0.05, -0.05], 0.021)), brown)
    .add(sphere(0, 0.075, -0.225, 0.06), brown).add(ellipsoid(0, 0.065, -0.25, 0.066, 0.055, 0.055), black).add(box(0, 0.133, -0.215, 0.048, 0.012, 0.014, 0.004), black, { shadow: false }), [P[0], P[1] + 0.04, P[2]], { yaw: 0, size: 1.02, part: sun });
  const shade: Vec3 = [P[0] + 0.36, SOUP + 0.62, P[2] - 0.22];
  scene.add(pole([shade[0] - 0.04, SOUP - 0.02, shade[2] + 0.03], [shade[0], shade[1] + 0.08, shade[2]], 0.012), wood);
  scene.add(tipped(shape((x, y, z) => {
    const r = flat(x - shade[0], z - shade[2]);
    return Math.max(Math.abs(y - shade[1] + r * 0.42) - 0.016, r - 0.33 + 0.018 * Math.cos(Math.atan2(z - shade[2], x - shade[0]) * 8)) * 0.8;
  }, [shade[0], shade[1] - 0.05, shade[2]], 0.38), shade, [1, 0, 0.3], 0.2), (x, _y, z) => {
    const [r, a] = [flat(x - shade[0], z - shade[2]), Math.atan2(z - shade[2], x - shade[0])];
    return { mat: r > 0.27 ? white : Math.floor((a / TAU + 1) * 8) & 1 ? pink : blue, tone: 1.02 };
  });

  // ── two sheets of seaweed to change behind ──
  for (const [x, z, yaw, h] of [[0.72, -1.08, 0.1, 0.36], [1.12, -0.86, -0.35, 0.3]]) scene.put(new Thing().add(tipped(shape((X, y, Z) => Math.max(Math.abs(X) - 0.23, Math.abs(y - h * 0.8) - h, Math.abs(Z - 0.02 * Math.sin(X * 14)) - 0.016) * 0.8, [0, h * 0.8, 0], h + 0.24), [0, 0, 0], [1, 0, 0], -0.16), (X, y, Z) => ({ mat: nori, tone: 0.95 + 0.22 * noise(X * 24, y * 24, Z * 9) })), [x, SOUP - 0.05, z], { yaw });

  // ── lanterns on the chopsticks ──
  [0.98, 1.34, 1.72].forEach((x, i) => {
    const y = mix(TIP[1], END[1], (x - TIP[0]) / (END[0] - TIP[0]));
    const z = mix(TIP[2], END[2], (x - TIP[0]) / (END[0] - TIP[0]));
    scene.add(pole([x, y, z], [x, y - 0.16, z], 0.007), dark);
    scene.add(ellipsoid(x, y - 0.29, z, 0.105, 0.125, 0.105), (_x, Y) => (Math.abs(Y - y + 0.29) > 0.1 ? dark : i === 1 ? lit : { mat: glowing, tone: fract((Y + 9) / 0.05) < 0.3 ? 0.9 : 1.08 }));
    scene.lamp([x, y - 0.42, z], { reach: 0.95, power: 1.0, group: 0, halo: 0.4 });
  });

  // ── the way in: a ladder, a curtain, and a queue with towels ──
  const E: Vec3 = [0.92, 0, 1.5];
  scene.add(together(...[-1, 1].map((k) => pole([E[0] + 0.1 * k, 0, E[2] + 0.16], [E[0] - 0.12 + 0.1 * k, RIM + 0.14, E[2] - 0.3], 0.017)), ...Array.from({ length: 7 }, (_, i) => {
    const t = (i + 0.7) / 7.6;
    return pole([E[0] - 0.12 * t - 0.1, (RIM + 0.14) * t, E[2] + 0.16 - 0.46 * t], [E[0] - 0.12 * t + 0.1, (RIM + 0.14) * t, E[2] + 0.16 - 0.46 * t], 0.014);
  })), { mat: wood, tone: 1.32 });
  [[1.38, 1.46, fair, blue, 0], [1.68, 1.38, brown, red, 1], [1.96, 1.2, fair, pink, 2]].forEach(([x, z, skin, suit, hair], i) => scene.put(swimmer({ skin, suit, hair: hairs[hair], towel: i !== 1, wave: i === 1 }), [x, 0, z], { yaw: -0.9 + i * 0.35, size: 1.02, looks: 1 }));

  const GATE: Vec3 = [0.36, 0, 1.52];
  scene.add(together(...[-0.29, 0.29].map((x) => pole([GATE[0] + x, 0, GATE[2]], [GATE[0] + x, 0.72, GATE[2]], 0.018)), pole([GATE[0] - 0.36, 0.7, GATE[2]], [GATE[0] + 0.36, 0.7, GATE[2]], 0.02)), { mat: wood, tone: 1.2 });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - GATE[0]) - 0.27, Math.abs(y - 0.49) - 0.21, Math.abs(z - GATE[2] - 0.012 * Math.sin((x - GATE[0]) * 23)) - 0.014) * 0.85, [GATE[0], 0.49, GATE[2]], 0.36), (x, y): Paint => {
    // Three lines of steam over a bowl: hot water here.
    const [u, v] = [x - GATE[0], y - 0.47];
    const line = Math.abs(Math.abs(u - 0.018 * Math.sin(v * 34)) - (Math.abs(u) < 0.05 ? 0 : 0.1)) < 0.019 && v > -0.06 && v < 0.14;
    const bowl = Math.abs(flat(u, v * 1.15) - 0.175) < 0.02 && v < 0.02;
    return line || bowl ? { mat: white, tone: 1.1 } : { mat: blue, tone: 0.92 };
  }, { sway: (_x, y) => 0.2 * Math.max(0, 0.6 - y) });

  // ── on the counter: chilli, soy sauce, tea, and a dish of dumplings ──
  const DISH: Vec3 = [-1.5, 0, 1.16];
  scene.put(new Thing().add(lathe([0, 0, 0], [[0, 0.24], [0.03, 0.27], [0.075, 0.42]]), (x, y, z) => ({ mat: flat(x, z) > 0.385 || Math.abs(flat(x, z) - 0.3) < 0.016 ? blue : white, tone: y > 0.06 ? 1.05 : 0.98 })), DISH);
  for (const [x, z, yaw] of [[-0.21, -0.02, 1.45], [-0.07, 0, 1.4], [0.07, 0.01, 1.45], [0.21, 0.02, 1.4]]) scene.put(new Thing().add(shape((X, y, Z) => {
    const u = X / 0.17;
    const high = 0.13 * Math.sqrt(Math.max(0, 1 - u * u));
    const pleat = 0.012 * Math.abs(Math.sin(X * 46)) * clamp((y - 0.05) / 0.06, 0, 1);
    return Math.max(y - 0.02 - high, -y, Math.abs(Z) - 0.062 * Math.sqrt(Math.max(0, 1 - u * u)) * (1.12 - clamp(y / 0.16, 0, 1)) - pleat) * 0.7;
  }, [0, 0.07, 0], 0.2), (_x, y) => (y < 0.035 ? { mat: pork, tone: 1.15 } : { mat: cream, tone: 1.06 })), [DISH[0] + x, 0.06, DISH[2] + z], { yaw });
  const J: Vec3 = [-1.98, 0, -0.42];
  const jar = scene.part({ pivot: [J[0], 0.28, J[2]], axis: [0, 0, 1], near: { reach: 0.34, turn: -0.22, move: [0, 0.05, 0] } });
  scene.put(new Thing()
    .add(cylinder(0, 0.22, 0, 0.19, 0.22, 0.03), (x, y, z) => ({ mat: Math.abs(y - 0.22) < 0.09 && z > 0.05 ? cream : red, tone: Math.abs(y - 0.22) < 0.09 && z > 0.05 ? 1 : 0.9 + 0.3 * noise(x * 26, y * 26, z * 26) }))
    .add(cylinder(0, 0.485, 0, 0.165, 0.05, 0.014), (_x, y, _z, _nx, ny) => ({ mat: steel, tone: ny > 0.5 ? 1.1 : fract(y / 0.03) < 0.4 ? 0.85 : 1 }))
    .add(together(capsule([-0.04, 0.25, 0.19], [0.03, 0.2, 0.19], 0.02), pole([-0.04, 0.25, 0.19], [-0.07, 0.29, 0.19], 0.01)), red, { shadow: false }), J, { yaw: 0.2, part: jar });
  const SAUCE: Vec3 = [2.02, 0, 0.42];
  const bottle = scene.part({ pivot: [SAUCE[0], 0.4, SAUCE[2]], axis: [0, 0, 1], near: { reach: 0.34, turn: 0.2, move: [0, 0.05, 0] } });
  scene.put(new Thing()
    .add(lathe([0, 0, 0], [[0, 0.18], [0.04, 0.2], [0.24, 0.17], [0.38, 0.075], [0.48, 0.07]]), (_x, y, z) => (Math.abs(y - 0.17) < 0.06 && z > 0.06 ? { mat: white, tone: 1 } : { mat: wood, tone: 0.42 }))
    .add(together(cylinder(0, 0.52, 0, 0.085, 0.045, 0.014), pole([-0.05, 0.53, 0], [-0.15, 0.57, 0], 0.026, 0.018)), red), SAUCE, { yaw: 0.15, size: 1.1, part: bottle });
  scene.put(new Thing().add(without(lathe([0, 0, 0], [[0, 0.11], [0.04, 0.13], [0.3, 0.165]]), cylinder(0, 0.26, 0, 0.135, 0.1)), (_x, y) => ({ mat: Math.abs(y - 0.2) < 0.02 ? white : blue, tone: 0.98 })).add(cylinder(0, 0.225, 0, 0.138, 0.012), { mat: onion, tone: 1.02 }).with(kit.steam(6, 0.05), [0, 0.26, 0]), [1.95, 0, -0.62], {});

  // ── a fried prawn that thinks it is a dolphin ──
  const prawn = new Thing()
    .add(melted(0.04, capsule([0, 0.02, 0.26], [0, 0.06, 0.08], 0.075), capsule([0, 0.06, 0.08], [0, 0.03, -0.12], 0.068), capsule([0, 0.03, -0.12], [0, -0.05, -0.27], 0.05)), (_x, _y, z) => ({ mat: fract((z + 9) / 0.095) < 0.42 ? white : yolk, tone: 1 }))
    .add(together(...[-1, 1].map((k) => tipped(ellipsoid(k * 0.05, -0.07, -0.36, 0.045, 0.014, 0.09), [0, -0.06, -0.3], [0, 1, 0], k * 0.4))), red)
    .add(together(sphere(-0.05, 0.06, 0.31, 0.02), sphere(0.05, 0.06, 0.31, 0.02)), black, { shadow: false })
    .add(together(capsule([-0.03, 0.05, 0.33], [-0.12, 0.17, 0.42], 0.009), capsule([0.03, 0.05, 0.33], [0.12, 0.17, 0.42], 0.009)), red);
  const LEAP: Vec3 = [-0.1, SOUP - 0.12, 0.42];
  const leap = leaper(scene, prawn, LEAP, 0.46, { yaw: 1.45, size: 1.1 });

  // ── a rice ball with a towel on its head runs along the counter: it is late ──
  const LATE: Vec3 = [-0.62, 0, 1.8];
  const riceBall = new Thing()
    .add(shape((x, y, z) => {
      const [a, b] = [0.2 - y, Math.hypot(x, 0.035) * 0.866 + (y - 0.2) * 0.5];
      const side = Math.max(a, b) + 0.02 * Math.exp(-(((a - b) / 0.05) ** 2)) - 0.115;
      return (flat(Math.max(side + 0.035, 0), Math.max(Math.abs(z) - 0.045, 0)) + Math.min(0, Math.max(side + 0.035, Math.abs(z) - 0.045)) - 0.035) * 0.85;
    }, [0, 0.24, 0], 0.26), (x, y, z): Paint => (Math.abs(x) < 0.062 && y < 0.185 ? { mat: nori, tone: 0.9 } : { mat: white, tone: 0.98 + 0.14 * noise(x * 42, y * 42, z * 42) }))
    .add(together(...[-1, 1].map((k) => sphere(k * 0.045, 0.235, 0.078, 0.0135))), black, { shadow: false })
    .add(together(...[-1, 1].map((k) => ellipsoid(k * 0.082, 0.205, 0.072, 0.017, 0.012, 0.012))), pink, { shadow: false })
    .add(together(...[-1, 1].flatMap((k) => [capsule([k * 0.05, 0.09, 0], [k * 0.052, 0.025, 0.005], 0.017), ellipsoid(k * 0.052, 0.014, 0.022, 0.026, 0.016, 0.042)])), dark)
    .add(together(...[-1, 1].map((k) => capsule([k * 0.115, 0.19, 0.01], [k * 0.16, 0.13, 0.06], 0.014))), dark)
    .add(box(0, 0.425, 0, 0.066, 0.022, 0.05, 0.012), (x) => ({ mat: Math.abs(x) > 0.034 && Math.abs(x) < 0.05 ? white : red, tone: 1 }))
    // Its bucket, with the soap in it.
    .add(without(cylinder(0.185, 0.1, 0.075, 0.055, 0.042, 0.008), cylinder(0.185, 0.14, 0.075, 0.042, 0.045)), (_x, y) => ({ mat: wood, tone: Math.abs(y - 0.1) < 0.01 ? 0.7 : 1.3 }))
    .add(sphere(0.185, 0.115, 0.075, 0.026), blue);
  const { who: late, part: runs } = comes(scene, riceBall, LATE, { yaw: 0.35, size: 1.55, turns: false, hops: [0.045, 0.26], from: [-2.05, 0, 1.76], to: [2.1, 0, 1.83], speed: 1.9 });
  const grains = scene.burst({ who: late, at: [LATE[0], 0.4, LATE[2]], count: 46, mat: white, r: 0.024, speed: 0.95, gravity: 1.9, seconds: 1.2, spread: 1.1, wide: 0.08 });
  // ── what a touch does ──
  const drops = (at: Vec3, count: number, speed: number) => scene.burst({ at, count, mat: [broth, noodle, white], r: 0.036, speed, gravity: 2.3, seconds: 1.3, spread: 0.75, wide: 0.1 });
  const [plop, plunge, jump] = [drops([LAND[0], SOUP + 0.02, LAND[2]], 70, 1.7), drops([A[0] + 0.1, SOUP + 0.02, A[2]], 60, 1.5), drops([LEAP[0], SOUP + 0.02, LEAP[2]], 70, 1.35)];
  const boil = scene.burst({ at: [0.1, SOUP + 0.02, 0.6], count: 110, mat: [white, noodle, broth], r: 0.05, speed: 0.5, gravity: -0.1, seconds: 2.4, spread: 0.7, wide: 0.75 });
  const flakes = scene.burst({ at: [-0.72, 2.0, 0.2], count: 90, mat: [red, red, yolk], r: 0.026, speed: 0.75, gravity: 1.1, seconds: 1.7, spread: 0.8, wide: 0.14, way: [0.8, -0.5, 0.2] });
  const pour = scene.burst({ at: [1.13, 1.42, 0.43], count: 90, mat: dark, r: 0.034, speed: 0.3, gravity: 2.4, seconds: 0.95, spread: 0.2, wide: 0.02, way: [-0.4, -1, 0] });
  scene.spot("Dive off the chopsticks", [D[0], D[1] + 0.22, D[2]], 0.24, act.go(diver, 5, { move: [LAND[0] - D[0], LAND[1] - D[1], LAND[2] - D[2]], turn: 3.6 }), act.bow(diver, 1.9, [-0.1, 0.32, 0]), act.burst(plop, 1.45));
  scene.spot("Climb up the noodles", [K[0], K[1] + 0.24, K[2]], 0.22, act.go(climber, 8, { move: [0, 0.98, -0.02] }), ...[0, 0.5, 1, 1.5, 2, 2.5].flatMap((t, i) => [act.hop(climber, 0.5, 0, { after: t, turn: i % 2 ? 0.26 : -0.26 }), act.hop(climber, 0.5, 0, { after: t + 4.95, turn: i % 2 ? 0.26 : -0.26 })]));
  scene.spot("Slide down the spoon", [TOP[0], TOP[1] + 0.14, TOP[2]], 0.24, act.go(slider, 4.6, { move: [-e[0] * (long - 0.24), -e[1] * (long - 0.24) - 0.1, -e[2] * (long - 0.24)] }), act.burst(plunge, 1.1));
  scene.spot("Turn the sunbather over", [P[0], P[1] + 0.12, P[2] + 0.02], 0.24, act.flip(sun, 0.7, { turn: Math.PI }), act.bow(sun, 0.7, [0, 0.22, 0.05]));
  scene.spot("Spin the fish cake raft", [F[0], F[1] + 0.1, F[2]], 0.27, act.spin(raft, 3.4, 2, { move: [0, 0.03, 0] }));
  scene.spot("Row the egg over the soup", [G[0], G[1] + 0.14, G[2]], 0.28, act.go(egg, 7, { move: [-0.62, 0, -0.1] }), act.swing(egg, 2.6, { turn: 0.12 }), act.swing(egg, 2.6, { turn: 0.12, after: 4.4 }));
  scene.spot("Bounce in the onion ring", [O[0], O[1] + 0.1, O[2]], 0.2, act.spin(swim, 1.6, 1, { move: [0, 0.2, 0] }), act.hop(swim, 0.5, 0.08, { after: 1.65 }));
  scene.spot("Shake chilli into the soup", [J[0], 0.3, J[2]], 0.29, act.go(jar, 4.6, { move: [1.12, 1.78, 0.6], turn: -2.25 }), ...[1.8, 2.1, 2.4].map((t, i) => act.hop(jar, 0.3, 0.08, { after: t, turn: i % 2 ? 0.15 : -0.15 })), act.burst(flakes, 1.85));
  scene.spot("Pour in some soy sauce", [SAUCE[0], 0.36, SAUCE[2]], 0.29, act.go(bottle, 4.6, { move: [-0.72, 1.28, 0], turn: 1.95 }), act.burst(pour, 1.7), act.burst(pour, 2.4));
  scene.spot("Make the rice ball somersault", { who: late, at: [LATE[0], 0.34, LATE[2]] }, 0.3, act.spin({ who: late, through: [LATE[0], 0.34, LATE[2]], along: [0, 0, 1] }, 0.95, 1, { move: [0, 0.42, 0] }), act.hop(runs, 0.4, 0.07, { after: 1 }), act.burst(grains, 0.3));
  scene.spot("Switch the paper lanterns", [1.34, 2.44, -0.28], 0.3, act.lamps(0));
  scene.spot("Call the prawn out", [LEAP[0], SOUP + 0.03, LEAP[2]], 0.26, act.spin(leap, 1.8, 1), act.burst(jump, 0.25), act.burst(jump, 1.35));
  scene.spot("Turn up the heat", [0.1, 0.42, 1.42], 0.42, act.burst(boil), ...[...crowd, raft, egg, swim].map((p, i) => act.hop(p, 0.5, 0.12, { after: 0.2 + i * 0.12 })), act.burst(boil, 1.5));
  return scene;
}

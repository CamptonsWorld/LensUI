import { burstOf, leaning } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, ring, shape, sphere, tipped, together, type Vec3 } from "../shapes";

/** Something cut out of paper: below 0 where the paper is. */
type Outline = (x: number, y: number) => number;
const rect = (cx: number, cy: number, w: number, h: number): Outline => (x, y) => Math.max(Math.abs(x - cx) - w, Math.abs(y - cy) - h);
const round = (cx: number, cy: number, r: number): Outline => (x, y) => flat(x - cx, y - cy) - r;
const peak = (cx: number, y0: number, w: number, h: number): Outline => (x, y) => Math.max(y0 - y, (Math.abs(x - cx) * h + (y - y0) * w - w * h) / flat(w, h));
const line = (ax: number, ay: number, bx: number, by: number, r: number, r2 = r): Outline => (x, y) => {
  const u = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1);
  return flat(x - mix(ax, bx, u), y - mix(ay, by, u)) - mix(r, r2, u);
};
const any = (...of: Outline[]): Outline => (x, y) => Math.min(...of.map((f) => f(x, y)));

const [HALF, DEEP] = [1.62, 1.08];
const PAGE = 0.2;

export function popUpBook(): Scene {
  const scene = new Scene("pop-up-book", "Pop-up book", { rock: "#B59AF0", grass: "#58C466", wall: "#FFF2D8", roof: "#F2503E", wood: "#D08C58", water: "#4AB6F2", light: "#FFD45C", pine: "#3558C9", cloth: "#FF7FA8", bloom: "#FF9E3D", metal: "#8D95B8", snow: "#FFFFFF" });
  scene.about = "An open book on a desk. Its paper knight gallops to your pointer, and the scissors walk over on two blades.";
  scene.words = "paper craft origami cranes scissors confetti fairy tale story knight whale rainbow sun moon cat pencils mug desk lamp children dolls";
  scene.view = { yaw: 0.26, pitch: 0.4, distance: 17, target: [0, 0.4, 0] };
  scene.light = "dusk";
  scene.lampColour = "#FFE9C4";
  scene.sky = skyLike("glass-amethyst", { stops: ["#5B4A8F", "#8E78C4", "#C9A7DD", "#F3C6CF", "#FFE9CF"], loop: 40 });
  const kit = new Kit(scene, 2024);
  const [edge, cream, lilac, green, red, blue, sea, yellow, pink, orange, wood, steel, black, lit, brown] = [kit.mat("paper", { surface: "snow", gain: 1.06, glow: 0.72 }), kit.mat("page", { surface: "wall", gain: 1.04, glow: 0.66 }), kit.mat("lilac", { surface: "rock", gain: 1.1, glow: 0.45 }), kit.mat("leaf", { glow: 0.4, grain: 0.04 }), kit.mat("roof", { glow: 0.45, grain: 0.03 }), kit.mat("pine", { glow: 0.5, grain: 0.03 }), kit.mat("water", { glow: 0.45 }), kit.mat("yellow", { surface: "light", gain: 0.92, glow: 0.5 }), kit.mat("cloth", { glow: 0.45 }), kit.mat("bloom", { glow: 0.45, grain: 0.03 }), kit.mat("wood", { glow: 0.3 }), kit.mat("metal", { glow: 0.35 }), kit.mat("black"), kit.mat("lit"), kit.mat("dark", { glow: 0.3 })];

  // ── the desk ──
  const [W, D] = [2.78, 1.82];
  scene.add(box(0, -0.2, 0, W, 0.2, D, 0.05), (x, y, z, _nx, ny, nz) => {
    if (ny > 0.5) return { mat: wood, tone: fract((z + 9) / 0.42) < 0.05 ? 0.72 : 0.98 + 0.1 * noise(x * 1.4, 1, z * 9) };
    if (nz > 0.5) {
      const u = Math.abs(fract((x + W) / ((2 * W) / 3)) - 0.5) * ((2 * W) / 3);
      if (flat(u, y + 0.2) < 0.045) return { mat: yellow, tone: 0.95 };
      return { mat: wood, tone: Math.max(u - 0.84, Math.abs(y + 0.2) - 0.13) > -0.02 && Math.max(u - 0.84, Math.abs(y + 0.2) - 0.13) < 0.015 ? 0.6 : 0.9 + 0.08 * noise(x * 1.2, y * 9, 1) };
    }
    return { mat: wood, tone: 0.82 };
  });

  // ── the book ──
  const top = (x: number) => PAGE + 0.035 * Math.sin(Math.PI * Math.min(1, Math.abs(x) / HALF)) - 0.1 * Math.exp(-Math.abs(x) / 0.07);
  const inFlap = (x: number, z: number) => Math.max(Math.abs(x - 0.76) - 0.24, Math.abs(z - 0.74) - 0.19);
  const path = (z: number) => -0.82 + 0.16 * Math.sin(z * 3.4);
  const print = (x: number, z: number): Paint => {
    if (Math.max(Math.abs(x) - HALF + 0.09, Math.abs(z) - DEEP + 0.09) > 0) return { mat: cream, tone: 1.02 };
    if (Math.max(Math.abs(x) - HALF + 0.125, Math.abs(z) - DEEP + 0.125) > 0) return { mat: yellow, tone: 0.95 };
    if (Math.abs(x) < 0.09) return { mat: cream, tone: 0.86 };
    if (x < 0) return Math.abs(x - path(z)) < 0.12 && z > -0.2 ? { mat: cream, tone: 0.94 } : { mat: green, tone: 0.92 + 0.12 * Math.sign(Math.sin(x * 7 + 1.5 * Math.sin(z * 5))) * 0.5 };
    if (inFlap(x, z) < 0.03) {
      // What the flap hides: a frog with a crown.
      const [u, v] = [x - 0.76, -(z - 0.76)];
      if (Math.min(flat(u - 0.055, v - 0.075), flat(u + 0.055, v - 0.075)) < 0.02) return { mat: black, tone: 1 };
      if (Math.min(flat(u, v) - 0.11, flat(u - 0.055, v - 0.075) - 0.045, flat(u + 0.055, v - 0.075) - 0.045) < 0) return { mat: Math.abs(v + 0.03) < 0.014 && Math.abs(u) < 0.07 ? red : green, tone: 1.15 };
      return { mat: yellow, tone: 1.02 };
    }
    return Math.sin(z * 26 + 1.6 * Math.sin(x * 9)) > 0.72 ? { mat: edge, tone: 0.98 } : { mat: sea, tone: 1 };
  };
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - HALF - 0.06, Math.abs(z) - DEEP - 0.06, Math.abs(y - 0.02) - 0.022), [0, 0.02, 0], 2.1), { mat: red, tone: 0.95 });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - HALF, Math.abs(z) - DEEP, y - top(x), 0.03 - y) * 0.8, [0, 0.12, 0], 2.05), (x, y, z, _nx, ny) => (ny > 0.5 ? print(x, z) : { mat: edge, tone: fract(y / 0.036) < 0.5 ? 0.78 : 1 }));
  // A ribbon to keep the page.
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - 0.02 - 0.05 * Math.sin(z * 9)) - 0.035, Math.abs(y - (z < DEEP + 0.03 ? PAGE - 0.03 : PAGE - 0.03 - (z - DEEP - 0.03) * 1.6)) - 0.022, z - DEEP - 0.14, 0.2 - z) * 0.5, [0, 0.12, 0.7], 0.75), { mat: pink, tone: 0.95 });

  const cut = (outline: Outline, mid: [number, number], reach: number, paint: (x: number, y: number) => Paint): Thing =>
    new Thing().add(shape((x, y, z) => Math.max(outline(x, y), Math.abs(z) - 0.028) * 0.85, [mid[0], mid[1], 0], reach), (x, y, _z, _nx, _ny, nz) => (Math.abs(nz) < 0.5 ? { mat: edge, tone: 1.05 } : paint(x, y)));
  const BASE = PAGE - 0.03;

  // ── a rainbow over both pages ──
  const bands = [red, orange, yellow, green, sea, lilac];
  const bow = scene.part({ pivot: [0, BASE, -0.94], axis: [1, 0, 0] });
  scene.put(cut((x, y) => Math.max(Math.abs(flat(x, y) - 1.17) - 0.24, -y), [0, 0.6], 1.6, (x, y) => ({ mat: bands[Math.min(5, Math.max(0, Math.floor((1.41 - flat(x, y)) / 0.08)))], tone: 1.05 })), [0, BASE, -0.94], { part: bow });
  const puff = (w: number): Outline => any(round(0, w * 0.5, w * 0.5), round(-w * 0.55, w * 0.32, w * 0.36), round(w * 0.55, w * 0.34, w * 0.38), rect(0, w * 0.16, w * 0.6, w * 0.16));
  scene.put(cut(puff(0.42), [0, 0.2], 0.48, () => ({ mat: edge, tone: 1.02 })), [-1.2, BASE, -0.88], { part: bow });

  // ── the castle ──
  const CASTLE: Vec3 = [-0.82, BASE, -0.52];
  const towers = any(rect(-0.4, 0.5, 0.15, 0.5), rect(0.4, 0.42, 0.14, 0.42), rect(0, 0.6, 0.2, 0.6));
  const roofs = any(peak(-0.4, 1.0, 0.21, 0.36), peak(0.4, 0.84, 0.2, 0.34), peak(0, 1.2, 0.27, 0.46));
  const flags = any(rect(0, 1.72, 0.013, 0.09), peak(0.07, 1.73, 0.08, 0.075));
  const behind = scene.part({ pivot: CASTLE, axis: [1, 0, 0] });
  scene.put(cut(any(towers, roofs, flags), [0, 0.86], 1.08, (x, y) => {
    if (flags(x, y) < 0.004) return { mat: yellow, tone: 1 };
    if (roofs(x, y) < 0.004) return { mat: Math.abs(x) < 0.29 ? red : blue, tone: fract(y / 0.12) < 0.2 ? 0.8 : 1 };
    for (const [cx, cy] of [[-0.4, 0.74], [0.4, 0.6], [0, 0.94]]) {
      const hole = Math.min(flat(x - cx, y - cy - 0.04) - 0.055, Math.max(Math.abs(x - cx) - 0.055, Math.abs(y - cy) - 0.05));
      if (hole < 0) return { mat: lit, tone: 1 };
      if (hole < 0.03) return { mat: edge, tone: 1 };
    }
    return { mat: Math.abs(x) < 0.2 ? cream : lilac, tone: fract(y / 0.11) < 0.12 || fract((x + 9 + (Math.floor(y / 0.11) % 2) * 0.09) / 0.18) < 0.1 ? 0.86 : 1.02 };
  }), CASTLE, { part: behind });
  const front = scene.part({ pivot: [CASTLE[0], BASE, -0.2], axis: [1, 0, 0] });
  const gate = any(round(0, 0.22, 0.13), rect(0, 0.11, 0.13, 0.11));
  scene.put(cut((x, y) => Math.max(Math.abs(x) - 0.6, -y, y - 0.43 - 0.045 * Math.sign(Math.cos((x / 0.15) * Math.PI))) * 0.9, [0, 0.24], 0.68, (x, y) => {
    const g = gate(x, y);
    if (g < 0) return { mat: brown, tone: fract((x + 9) / 0.06) < 0.25 ? 0.75 : 1.15 };
    if (g < 0.035) return { mat: edge, tone: 1 };
    return { mat: pink, tone: fract(y / 0.1) < 0.14 || fract((x + 9 + (Math.floor(y / 0.1) % 2) * 0.1) / 0.2) < 0.1 ? 0.84 : 1.04 };
  }), [CASTLE[0], BASE, -0.2], { part: front });

  // ── the dragon ──
  const crest = (x: number, y: number, r: number, from: number, to: number) => {
    const a = Math.atan2(y, x);
    return a < from || a > to ? 1 : flat(x, y) - r - 0.05 * Math.abs(Math.sin(a * 5));
  };
  const hump = (size: number): Thing => {
    const arc: Outline = (x, y) => Math.max(Math.abs(flat(x, y) - 0.15 * size) - 0.07 * size, -y);
    return cut((x, y) => Math.min(arc(x, y), Math.max(crest(x, y, 0.21 * size, 0.3, 2.84), 0.15 * size - flat(x, y))), [0, 0.12], 0.34, (x, y) => (arc(x, y) < 0 ? { mat: green, tone: flat(x, y) < 0.13 * size ? 1.25 : 0.86 } : { mat: orange, tone: 1 }));
  };
  scene.put(hump(1), [-1.2, BASE, 0.1]);
  scene.put(hump(1.1), [-0.5, BASE, 0.1]);
  scene.put(cut(any(line(0, 0, -0.03, 0.14, 0.05, 0.04), line(-0.03, 0.14, -0.1, 0.2, 0.04, 0.02), peak(-0.13, 0.2, 0.07, 0.1)), [-0.06, 0.14], 0.24, (_x, y) => ({ mat: y > 0.2 ? orange : green, tone: 0.95 })), [-1.42, BASE, 0.12]);
  const HEAD: Vec3 = [-0.2, BASE, 0.12];
  const rear = scene.part({ pivot: HEAD, axis: [0, 0, 1], swing: 0.05, beats: 4, near: { reach: 0.34, turn: -0.2 } });
  const neck = any(line(0, 0, -0.05, 0.3, 0.1, 0.075), line(-0.05, 0.3, 0.03, 0.56, 0.075, 0.065));
  const skull = any(round(0.07, 0.64, 0.105), line(0.09, 0.64, 0.27, 0.6, 0.075, 0.055));
  const horns = any(line(0.02, 0.72, -0.08, 0.84, 0.026, 0.012), line(0.09, 0.73, 0.03, 0.87, 0.026, 0.012));
  const spines: Outline = (x, y) => Math.max(neck(x, y) - 0.05 * Math.abs(Math.sin(y * 21)), x + 0.03, 0.08 - y);
  scene.put(cut(any(neck, skull, horns, spines), [0.05, 0.42], 0.56, (x, y) => {
    if (flat(x - 0.1, y - 0.68) < 0.021) return { mat: black, tone: 1 };
    if (flat(x - 0.1, y - 0.68) < 0.042) return { mat: edge, tone: 1.1 };
    if (flat(x - 0.28, y - 0.625) < 0.017) return { mat: black, tone: 1 };
    if (skull(x, y) < 0.004) return Math.abs(y - 0.59 + 0.1 * (x - 0.2)) < 0.013 && x > 0.12 ? { mat: red, tone: 0.9 } : { mat: green, tone: 1.05 };
    if (horns(x, y) < 0.004) return { mat: yellow, tone: 1 };
    if (neck(x, y) < 0.004) return neck(x + 0.045, y) > 0 ? { mat: yellow, tone: fract(y / 0.075) < 0.25 ? 0.75 : 1 } : { mat: green, tone: 0.9 };
    return { mat: orange, tone: 1 };
  }), HEAD, { part: rear });
  const fire = scene.burst({ at: [HEAD[0] + 0.32, HEAD[1] + 0.62, HEAD[2]], count: 110, mat: [orange, yellow, red], r: 0.06, speed: 1.25, gravity: -0.3, seconds: 1.7, spread: 0.24, wide: 0.02, way: [1, 0.12, 0.08] });

  // ── a knight of card, who gallops along the front of the pages ──
  const KNIGHT: Vec3 = [-1.3, BASE, 0.56];
  const knight = scene.follower({ home: KNIGHT, front: [1, 0, 0], from: [-1.38, BASE, 0.99], to: [1.38, BASE, 1.01], speed: 2, beside: [0.62, 0, 0] });
  const ride = scene.part({ pivot: KNIGHT, axis: [0, 0, -1], swing: -0.2, move: [0, 0.13, 0], with: { who: knight, pace: Math.PI / 0.4, leaps: true } });
  const horse = any(rect(0, 0.21, 0.13, 0.065), line(0.1, 0.23, 0.19, 0.37, 0.05, 0.04), line(0.19, 0.37, 0.27, 0.32, 0.04, 0.028), line(-0.12, 0.25, -0.2, 0.13, 0.024, 0.014), ...[-0.11, -0.05, 0.06, 0.115].map((x) => rect(x, 0.08, 0.018, 0.08)));
  const rider = any(rect(-0.01, 0.35, 0.045, 0.075), round(-0.005, 0.465, 0.048));
  const lance = line(-0.08, 0.33, 0.36, 0.43, 0.015);
  scene.put(cut(any(horse, rider, lance, line(-0.02, 0.5, -0.09, 0.56, 0.026, 0.014)), [0.05, 0.3], 0.48, (x, y) => {
    if (lance(x, y) < 0) return { mat: yellow, tone: 1 };
    if (rider(x, y) < 0.004) return { mat: Math.abs(y - 0.47) < 0.014 && x > 0 ? black : steel, tone: 1.15 };
    if (y > 0.48) return { mat: red, tone: 1.05 };
    if (flat(x - 0.215, y - 0.365) < 0.013) return { mat: black, tone: 1 };
    return Math.abs(x) < 0.075 && y > 0.14 ? { mat: blue, tone: 1.1 } : { mat: brown, tone: 1.3 };
  }), KNIGHT, { size: 1.24, part: ride });

  // Trees at the front of the page.
  for (const [x, z, s] of [[-1.5, -0.7, 1.3], [-0.42, 0.78, 0.9], [-0.22, 0.88, 0.72]]) {
    const crown = any(round(0, 0.3 * s, 0.13 * s), round(-0.09 * s, 0.22 * s, 0.1 * s), round(0.09 * s, 0.22 * s, 0.1 * s));
    scene.put(cut(any(crown, rect(0, 0.08 * s, 0.026, 0.09 * s)), [0, 0.22 * s], 0.28 * s, (px, y) => (crown(px, y) < 0 ? { mat: noise(px * 13, y * 13, 1) > 0.4 ? edge : pink, tone: 1.05 } : { mat: brown, tone: 1.1 })), [x, BASE, z], { yaw: 0.2 });
  }

  // ── the sea ──
  const waves = scene.part({ pivot: [0.8, BASE, 0], axis: [0, 0, 1], move: [0.05, 0, 0], beats: 5 });
  const wave = (h: number, step: number, shift: number, mat: number): Thing => cut((x, y) => Math.max(Math.abs(x) - 0.66, -y, y - h + 0.07 * Math.abs(Math.sin((Math.PI * (x + shift)) / step))) * 0.8, [0, h / 2], 0.72, (x, y) => (y > h - 0.045 - 0.07 * Math.abs(Math.sin((Math.PI * (x + shift)) / step)) ? { mat: edge, tone: 1.05 } : { mat, tone: fract((y + 0.03 * Math.sin(x * 12)) / 0.13) < 0.2 ? 1.15 : 0.96 }));
  scene.put(wave(0.52, 0.27, 0, blue), [0.84, BASE, -0.6]);
  scene.put(wave(0.38, 0.24, 0.1, sea), [0.84, BASE, -0.2], { part: waves });
  scene.put(wave(0.27, 0.27, 0.05, blue), [0.84, BASE, 0.26]);
  const SHIP: Vec3 = [0.72, BASE + 0.16, -0.4];
  const rock = scene.part({ pivot: SHIP, axis: [0, 0, 1], swing: 0.09, beats: 5 });
  const hull: Outline = (x, y) => Math.max(y - 0.3 - 0.9 * x * x, 0.02 - y, Math.abs(x) - 0.24 - 0.42 * y) * 0.8;
  const sail = (cx: number, cy: number, w: number, h: number): Outline => (x, y) => Math.max(Math.abs(y - cy) - h, Math.abs(x - cx - 0.05 * (1 - ((y - cy) / h) ** 2)) - w - 0.25 * (cy - y)) * 0.9;
  const sails = any(sail(0.04, 0.66, 0.15, 0.17), sail(-0.24, 0.56, 0.085, 0.12), sail(0.03, 0.98, 0.09, 0.1));
  const masts = any(rect(0, 0.7, 0.014, 0.44), rect(-0.27, 0.52, 0.013, 0.26));
  const flagTop = peak(0.07, 1.13, 0.09, 0.08);
  scene.put(cut(any(hull, sails, masts, flagTop), [0, 0.62], 0.78, (x, y) => {
    if (sails(x, y) < 0.004) return flat(x - 0.07, y - 0.66) < 0.07 ? { mat: red, tone: 1 } : { mat: edge, tone: 1.02 };
    if (flagTop(x, y) < 0.004) return { mat: red, tone: 1 };
    if (hull(x, y) < 0.004) {
      if (y > 0.25 + 0.9 * x * x) return { mat: yellow, tone: 0.95 };
      return flat(Math.abs(fract((x + 9) / 0.13) - 0.5) * 0.13, y - 0.19) < 0.028 ? { mat: lit, tone: 1 } : { mat: wood, tone: fract(y / 0.07) < 0.2 ? 0.75 : 1.1 };
    }
    return { mat: brown, tone: 1 };
  }), SHIP, { part: rock });
  const WHALE: Vec3 = [1.14, BASE - 0.14, 0.03];
  const rise = scene.part({ pivot: WHALE, axis: [0, 0, 1], shown: [0, 0.34, 0], near: { reach: 0.34, move: [0, 0.17, 0], at: [WHALE[0], BASE + 0.2, WHALE[2]], stays: 1 } });
  const body = any((x, y) => (flat(x / 0.29, (y - 0.17) / 0.17) - 1) * 0.17, line(0.2, 0.2, 0.33, 0.36, 0.06, 0.03));
  const flukes = any(line(0.33, 0.37, 0.24, 0.45, 0.035, 0.018), line(0.33, 0.37, 0.43, 0.43, 0.035, 0.018));
  scene.put(cut(any(body, flukes), [0.05, 0.22], 0.44, (x, y) => {
    if (flat(x + 0.17, y - 0.19) < 0.022) return { mat: black, tone: 1 };
    if (flat(x + 0.12, y - 0.14) < 0.03) return { mat: pink, tone: 1.1 };
    return y < 0.1 + 0.05 * Math.sin(x * 9) ? { mat: edge, tone: 1 } : { mat: steel, tone: 1.1 };
  }), WHALE, { part: rise });
  const spout = scene.burst({ at: [WHALE[0] - 0.06, WHALE[1] + 0.68, WHALE[2]], count: 90, mat: [edge, sea], r: 0.034, speed: 1.35, gravity: 1.8, seconds: 1.9, spread: 0.3, wide: 0.02 });

  // The sun on one side of the wheel and the moon on the other.
  const WHEEL: Vec3 = [1.2, BASE + 0.47, -0.72];
  const wheel = scene.part({ pivot: WHEEL, axis: [0, 0, 1], near: { reach: 0.36, turn: -0.6, at: [WHEEL[0], WHEEL[1] + 0.2, WHEEL[2]] } });
  scene.put(cut(round(0, 0, 0.44), [0, 0], 0.46, (x, y) => {
    const v = Math.abs(y) - 0.2;
    const [r, a] = [flat(x, v), Math.atan2(v, x)];
    if (y > 0) return r < 0.105 ? { mat: yellow, tone: 1.12 } : r < 0.17 && Math.cos(a * 8) > 0 ? { mat: orange, tone: 1.05 } : { mat: sea, tone: 1.15 };
    if (r < 0.13 && flat(x - 0.06, v + 0.03) > 0.11) return { mat: yellow, tone: 1.1 };
    return Math.min(flat(x - 0.2, v - 0.03), flat(x + 0.2, v + 0.06), flat(x - 0.09, v + 0.02)) < 0.022 ? { mat: edge, tone: 1.1 } : { mat: blue, tone: 0.72 };
  }), WHEEL, { part: wheel });

  // ── a flap, and tabs to pull ──
  const flap = scene.part({ pivot: [0.76, top(0.76) + 0.02, 0.56], axis: [1, 0, 0], near: { reach: 0.34, turn: -0.6, at: [0.76, 0.24, 0.74], stays: 0.8 } });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - 0.76) - 0.23, Math.abs(z - 0.74) - 0.18, Math.abs(y - top(0.76) - 0.02) - 0.022) * 0.9, [0.76, top(0.76) + 0.02, 0.74], 0.33), (x, _y, z, _nx, ny) => {
    if (Math.abs(ny) < 0.5) return { mat: edge, tone: 1.05 };
    const [r, a] = [flat(x - 0.76, z - 0.75), Math.atan2(x - 0.76, 0.75 - z)];
    return { mat: r < 0.075 + 0.045 * Math.cos(a * 5) ? yellow : pink, tone: r < 0.12 ? 1.1 : 1 };
  }, { part: flap });
  const tab = (x: number, mat: number) => {
    const part = scene.part({ pivot: [x, 0.11, DEEP] });
    scene.add(box(x, 0.11, DEEP + 0.03, 0.075, 0.024, 0.16, 0.012), (px, _y, z, _nx, ny) => ({ mat: ny > 0.5 && flat(px - x, z - DEEP - 0.11) < 0.034 ? edge : mat, tone: 1.02 }), { part });
    return part;
  };
  const [tabs, tabsRight] = [tab(-0.42, green), tab(1.28, sea)];

  // ── paper dolls hand in hand ──
  const DOLLS: Vec3 = [-0.1, 0, 1.46];
  const dance = scene.part({ pivot: DOLLS, axis: [0, 0, 1], swing: 0.06, beats: 13, near: { reach: 0.5, wakes: true, at: [DOLLS[0], 0.25, DOLLS[2]] } });
  const [STEP, COUNT] = [0.31, 5];
  scene.add(shape((x, y, z) => {
    const i = clamp(Math.floor((x - DOLLS[0]) / STEP + COUNT / 2), 0, COUNT - 1);
    const u = x - DOLLS[0] - (i + 0.5 - COUNT / 2) * STEP;
    const side = Math.abs(u);
    const doll = Math.min(round(0, 0.45, 0.08)(u, y), Math.max((side - 0.035 - 0.36 * (0.38 - y)) * 0.94, y - 0.39, 0.14 - y), line(0.045, 0.14, 0.05, 0.035, 0.032)(side, y), line(0.02, 0.35, STEP / 2 + 0.02, 0.26, 0.03)(side, y));
    return Math.max(doll, Math.abs(z - DOLLS[2]) - 0.034, Math.abs(x - DOLLS[0]) - (STEP * COUNT) / 2) * 0.85;
  }, [DOLLS[0], 0.27, DOLLS[2]], 0.92), (x, y) => ({ mat: [red, yellow, sea, orange, green][clamp(Math.floor((x - DOLLS[0]) / STEP + COUNT / 2), 0, COUNT - 1)], tone: y > 0.385 ? 1.3 : y < 0.17 && y > 0.135 ? 0.75 : 1.05 }), { part: dance });
  for (let i = 0; i < COUNT; i += 1) for (const s of [-1, 1]) scene.disc({ at: [DOLLS[0] + (i + 0.5 - COUNT / 2) * STEP + s * 0.028, 0.462, DOLLS[2] + 0.05], faces: [0, 0, 1], r: 0.0145, mat: black, part: dance });

  // ── cranes folded from paper ──
  const crane = (mat: number): Thing => new Thing()
    .add(ellipsoid(0, 0.1, 0, 0.05, 0.07, 0.1), { mat, tone: 0.92 })
    .add(shape((x, y, z) => {
      // Two wings, each a triangle that leans outward.
      const [up, out] = [Math.abs(x) * 0.6 + (y - 0.1) * 0.8, Math.abs(Math.abs(x) * 0.8 - (y - 0.1) * 0.6)];
      return Math.max(out - 0.028, Math.abs(z + 0.02) - 0.17 * (1 - up / 0.46), -up) * 0.85;
    }, [0, 0.28, 0], 0.4), (x, y) => ({ mat, tone: fract((Math.abs(x) * 0.6 + (y - 0.1) * 0.8) / 0.23) < 0.12 ? 0.8 : 1.08 }))
    .add(together(pole([0, 0.1, 0.06], [0, 0.42, 0.22], 0.036, 0.02), pole([0, 0.42, 0.22], [0, 0.33, 0.33], 0.024, 0.012), pole([0, 0.1, -0.06], [0, 0.36, -0.28], 0.036, 0.012)), { mat, tone: 1.1 });
  const flock = scene.part({ pivot: [-2.05, 0.2, 1.2], near: { reach: 0.5, turn: 0.25, move: [0.05, 0.16, 0] } });
  ([[-2.3, 1.0, red], [-1.72, 1.36, yellow], [-2.32, 1.5, sea]] as const).forEach(([x, z, mat], i) => scene.put(crane(mat), [x, 0, z], { yaw: 1.25 + i * 0.25, part: flock }));

  // ── scissors that walk about on their two blades, and what they cut ──
  const PIN: Vec3 = [1.92, 0.52, 1.6];
  const walker = scene.follower({ home: [PIN[0], 0, PIN[2]], from: [-1.4, 0, 1.64], to: [2.35, 0, 1.68], speed: 1.5 });
  const legs = [-1, 1].map((side) => {
    const part = scene.part({ pivot: PIN, axis: [0, 0, 1], swing: side * 0.3, with: { who: walker, pace: 9 } });
    const blade = new Thing()
      .add(shape((x, y, z) => Math.max(Math.abs(z) - 0.024, Math.abs(x) - 0.05 * clamp((0.47 + y) / 0.36, 0, 1), -0.46 - y, y - 0.07) * 0.8, [0, -0.2, 0], 0.32), { mat: steel, tone: 1.15 })
      .add(together(pole([0, 0, 0], [side * 0.03, 0.15, 0], 0.03), tipped(ring(side * 0.085, 0.27, 0, 0.09, 0.03), [side * 0.085, 0.27, 0], [1, 0, 0], Math.PI / 2)), { mat: red, tone: 1 })
      .add(ellipsoid(side * 0.085, 0.27, 0, 0.064, 0.064, 0.02), { mat: edge, tone: 1 })
      .add(sphere(side * 0.085 + 0.012, 0.265, 0.026, 0.022), black, { shadow: false });
    scene.put(leaning(blade, [0, 0, 1], side * -0.2), [PIN[0], PIN[1], PIN[2] + side * 0.026], { size: 1.13, part });
    return part;
  });
  scene.add(sphere(PIN[0], PIN[1], PIN[2] + 0.055, 0.03), { mat: yellow, tone: 1 }, { part: legs[1], shadow: false });
  for (let i = 0; i < 46; i += 1) {
    const [a, r] = [i * 2.39996, 0.1 + 0.055 * Math.sqrt(i)];
    scene.disc({ at: [1.72 + Math.cos(a) * r * 1.1, 0.014, 1.38 + Math.sin(a) * r * 0.62], faces: [0, 1, 0], r: 0.028, mat: [red, yellow, sea, green, pink, lilac][i % 6] });
  }
  const confetti = scene.burst({ who: walker, at: [PIN[0], 0.1, PIN[2] + 0.05], count: 130, mat: [red, yellow, sea, green, pink, lilac], r: 0.032, speed: 1.7, gravity: 1.5, seconds: 2.6, spread: 0.6, wide: 0.05 });

  // ── what else is on the desk ──
  const MUG: Vec3 = [2.18, 0, -0.32];
  scene.add(cylinder(MUG[0], 0.21, MUG[2], 0.19, 0.21, 0.02), (_x, y, _z, _nx, ny) => (ny > 0.5 ? { mat: black, tone: 1 } : { mat: Math.abs(y - 0.22) < 0.055 ? yellow : sea, tone: 1 }));
  scene.add(together(pole([MUG[0] + 0.19, 0.31, MUG[2]], [MUG[0] + 0.3, 0.26, MUG[2]], 0.026), pole([MUG[0] + 0.3, 0.26, MUG[2]], [MUG[0] + 0.28, 0.13, MUG[2]], 0.026), pole([MUG[0] + 0.28, 0.13, MUG[2]], [MUG[0] + 0.18, 0.1, MUG[2]], 0.026)), { mat: sea, tone: 1 });
  const pencils = new Thing();
  [red, yellow, green, blue, pink, orange].forEach((mat, i) => {
    const a = i * 1.047 + 0.3;
    const [foot, tip]: [Vec3, Vec3] = [[Math.cos(a) * 0.05, 0.1, Math.sin(a) * 0.05], [Math.cos(a) * 0.16, 0.66 + 0.07 * (i % 3), Math.sin(a) * 0.16]];
    const at = (u: number): Vec3 => [mix(foot[0], tip[0], u), mix(foot[1], tip[1], u), mix(foot[2], tip[2], u)];
    pencils.add(pole(foot, at(0.86), 0.031), { mat, tone: 1.05 }).add(pole(at(0.86), at(0.96), 0.03, 0.014), { mat: cream, tone: 1 }).add(pole(at(0.955), tip, 0.014, 0.006), { mat, tone: 0.9 });
  });
  scene.put(pencils, MUG);
  for (const [x, z, yaw, mat] of [[2.3, 0.42, 0.5, green], [2.14, 0.5, 0.3, orange]] as const) {
    scene.put(new Thing().add(pole([-0.28, 0.034, 0], [0.2, 0.034, 0], 0.033), { mat, tone: 1 }).add(pole([0.2, 0.034, 0], [0.27, 0.034, 0], 0.031, 0.014), { mat: cream, tone: 1 }).add(sphere(0.28, 0.034, 0, 0.014), { mat, tone: 0.9 }), [x, 0, z], { yaw });
  }
  // A pile of books with an apple on it.
  [[0.36, 0.1, 0.27, red, 0.1], [0.33, 0.08, 0.25, blue, -0.16], [0.29, 0.07, 0.22, yellow, 0.24]].reduce((y, [w, h, d, mat, yaw]) => {
    scene.put(new Thing().add(box(0, h, 0, w, h, d, 0.012), (_x, py, pz, _nx, ny) => (Math.abs(ny) > 0.5 || pz > d - 0.03 || Math.abs(py - h) > h - 0.028 ? { mat, tone: Math.abs(py - h) < h * 0.3 && pz > d - 0.03 ? 1.25 : 1 } : { mat: edge, tone: fract(py / 0.034) < 0.5 ? 0.82 : 1 })), [-2.2, y, -0.86], { yaw });
    return y + 2 * h;
  }, 0);
  scene.add(melted(0.03, sphere(-2.23, 0.6, -0.84, 0.115), sphere(-2.17, 0.61, -0.84, 0.11)), { mat: red, tone: 1.1 });
  scene.add(pole([-2.2, 0.69, -0.84], [-2.18, 0.79, -0.84], 0.014), { mat: brown, tone: 1 });
  scene.add(ellipsoid(-2.12, 0.77, -0.84, 0.06, 0.02, 0.035), { mat: green, tone: 1.2 }, { shadow: false });

  const CAT: Vec3 = [-2.12, 0, 0.2];
  const purrs = scene.part({ pivot: CAT, axis: [0, 0, 1], swing: 0.02, beats: 6 });
  scene.put(kit.cat(orange)
    .add(together(ellipsoid(0, 0.234, 0.088, 0.034, 0.021, 0.024), ellipsoid(0, 0.11, 0.058, 0.042, 0.075, 0.03)), edge)
    .disc({ at: [-0.03, 0.266, 0.108], faces: [-0.2, 0.2, 1], r: 0.0125, mat: black })
    .disc({ at: [0.03, 0.266, 0.108], faces: [0.2, 0.2, 1], r: 0.0125, mat: black })
    .add(sphere(0, 0.243, 0.108, 0.0095), pink, { shadow: false }), CAT, { yaw: 0.45, size: 2.2, part: purrs, looks: 0.5 });
  const HEART = ["01010", "11111", "11111", "01110", "00100"];
  const love = burstOf(scene, { speed: 0.02, gravity: -0.2, seconds: 2.8 }, HEART.flatMap((row, j) => [...row].flatMap((v, i) => (v === "1" ? [{ at: [CAT[0] - 0.09 + i * 0.046, 1.12 - j * 0.046, CAT[2] + 0.1] as Vec3, faces: [0.4, 0.2, 0.3] as Vec3, r: 0.032, mat: pink, start: 0 }] : []))));

  // ── the lamp ──
  const FOOT: Vec3 = [2.3, 0, -1.3];
  const [elbow, shade]: [Vec3, Vec3] = [[2.45, 0.95, -1.3], [1.9, 1.72, -1.02]];
  scene.add(cylinder(FOOT[0], 0.04, FOOT[2], 0.27, 0.04, 0.015), { mat: red, tone: 0.95 });
  scene.add(together(pole([FOOT[0], 0.06, FOOT[2]], elbow, 0.03), pole(elbow, shade, 0.03), sphere(elbow[0], elbow[1], elbow[2], 0.055)), { mat: yellow, tone: 0.95 });
  scene.put(leaning(new Thing()
    .add(cone(0, 0, 0, 0.27, 0.08, 0.17), (_x, y, _z, _nx, ny) => (ny < -0.6 && y < -0.1 ? { mat: lit, tone: 1 } : { mat: red, tone: 1.05 }))
    .add(sphere(0, -0.14, 0, 0.1), lit), [0, 0, 1], -0.5), shade);
  scene.put(leaning(leaning(kit.beam(1.45, 0.2, 0.62, { count: 420, r: 0.014 }), [1, 0, 0], 1.25), [0, 0, 1], -0.45), [shade[0] - 0.08, shade[1] - 0.16, shade[2]]);
  scene.lamp([shade[0] - 0.14, shade[1] - 0.28, shade[2] + 0.1], { reach: 3.2, power: 2.6, group: 0, halo: 0.8 });
  scene.lamp([-0.1, 1.5, 0.9], { reach: 2.8, power: 1.3, group: 0, halo: 0 });

  // ── what a person can touch ──
  const fold = (part: number, turn: number) => act.go(part, 4.2, { turn, move: [0, 0.03, 0] });
  scene.spot("Make the knight's horse rear up", { who: knight, at: [KNIGHT[0] + 0.05, BASE + 0.3, KNIGHT[2]] }, 0.28, act.hop(ride, 1.2, 0.1, { turn: -0.75 }), act.hop(ride, 0.7, 0.3, { after: 1.25 }));
  scene.spot("Let the dragon breathe fire", [HEAD[0] + 0.04, BASE + 0.58, HEAD[2]], 0.24, act.go(tabs, 2.4, { move: [0, 0, 0.2] }), act.swing(rear, 2.2, { turn: 0.3 }), act.burst(fire, 0.35), act.burst(fire, 0.9));
  scene.spot("Raise the whale with its tab", [WHALE[0], BASE + 0.22, WHALE[2]], 0.24, act.go(tabsRight, 3.2, { move: [0, 0, 0.2] }), act.go(rise, 3.4, { move: [0, 0.34, 0] }), act.burst(spout, 1.1), act.burst(spout, 1.6));
  scene.spot("Swap the sun and the moon", [WHEEL[0] + 0.08, WHEEL[1] + 0.22, WHEEL[2]], 0.24, act.flip(wheel, 1.6, { turn: -Math.PI }));
  scene.spot("Rock the ship on the waves", [SHIP[0], SHIP[1] + 0.6, SHIP[2]], 0.34, act.swing(rock, 3, { turn: 0.32 }), act.swing(waves, 3, { move: [0.1, 0, 0] }));
  scene.spot("Fold the castle and the rainbow", [CASTLE[0], BASE + 0.95, CASTLE[2]], 0.42, fold(bow, -1.5), fold(behind, -1.5), fold(front, 1.42));
  scene.spot("Open or shut the star flap", [0.76, 0.24, 0.76], 0.26, act.flip(flap, 0.9, { turn: -2.1 }));
  scene.spot("Let the paper dolls dance", [DOLLS[0], 0.2, DOLLS[2]], 0.36, act.swing(dance, 3, { turn: 0.16 }), act.hop(dance, 0.5, 0.12), act.hop(dance, 0.5, 0.12, { after: 0.7 }), act.hop(dance, 0.5, 0.1, { after: 1.4 }));
  scene.spot("Fly the paper cranes", [-2.1, 0.18, 1.26], 0.42, act.go(flock, 5.4, { move: [1.9, 1.75, -0.9] }), act.bow(flock, 2.4, [0, 0.35, 0.3]), act.bow(flock, 2.4, [0, 0.35, 0.3], 3));
  scene.spot("Snip confetti with the scissors", { who: walker, at: PIN }, 0.36, ...legs.map((leg, i) => act.swing(leg, 1.8, { turn: i ? -0.4 : 0.4 })), act.burst(confetti, 0.25), act.burst(confetti, 0.9));
  scene.spot("Stroke the cat on the desk", [CAT[0], 0.45, CAT[2]], 0.4, act.swing(purrs, 2, { turn: 0.09 }), act.burst(love, 0.2));
  scene.spot("Switch the desk lamp", shade, 0.34, act.lamps(0));
  return scene;
}

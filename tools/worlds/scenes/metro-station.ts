import { comes, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";
import { birdOf, flies } from "../wings";

export function metroStation(): Scene {
  const scene = new Scene("metro-station", "Metro station", { rock: "#5C6484", grass: "#58B878", wall: "#EAF0EA", roof: "#E0503C", wood: "#A8743E", water: "#2C9CC8", light: "#FFE2A0", pine: "#1E7A6C", cloth: "#E83E62", bloom: "#FFB43C", metal: "#A4B0CA", snow: "#F6FAFF" });
  scene.about = "The ground under a street, cut away, with a train, an escalator, a saxophone and a rat.";
  scene.words = "subway underground tube city jazz music clock";
  scene.view = { yaw: 0.3, pitch: 0.24, distance: 17, target: [0, 0.5, 0] };
  scene.light = "night";
  scene.lampColour = "#FFF0D2";
  scene.sky = skyLike("light-hyperspace", { stops: ["#04060F", "#0B1530", "#17305A", "#2F6090", "#8CC4D8"], brightness: 0.7, loop: 40 });
  const kit = new Kit(scene, 2024);
  const [dark, black, white, steel, red, yellow, wood, soil, glow] = [kit.mat("dark"), kit.mat("black"), kit.mat("white"), kit.mat("metal"), kit.mat("cloth"), kit.mat("bloom"), kit.mat("wood"), kit.mat("soil"), kit.mat("glow")];
  // What stands in the hall shines a little: a room under the ground has no light of its own.
  const tile = kit.mat("tile", { surface: "wall", gain: 1.0, glow: 0.26, grain: 0.05 });
  const band = kit.mat("band", { surface: "pine", gain: 1.2, glow: 0.26, grain: 0.05 });
  const floor = kit.mat("floor", { surface: "rock", gain: 1.35, glow: 0.16, grain: 0.06 });
  const skin = kit.mat("skin", { surface: "bloom", gain: 0.75, glow: 0.26 });
  const [blue, pink] = [kit.mat("blue coat", { surface: "water", gain: 1.1, glow: 0.28 }), kit.mat("pink coat", { surface: "cloth", gain: 1.05, glow: 0.28 })];

  // ── the ground, cut open: a street on top, a hall below, and a tunnel for the train on the right ──
  const [W, D] = [2.45, 1.2];
  const [LOW, TRACK, HIGH, STREET, DEEP] = [-0.6, -0.98, 1.0, 1.24, 1.2];
  const MOUTH = 0.12;
  const hall = (x: number, y: number, z: number) => Math.max(Math.abs(x) - W + 0.14, LOW - y, y - HIGH, -0.3 - z);
  const line = (x: number, y: number, z: number) => Math.max(-W + 0.14 - x, x - MOUTH, -0.98 - z, z + 0.28, y - HIGH, TRACK - y);
  const tunnel = (x: number, y: number, z: number) => Math.max(Math.abs(x - 1.2) - 1.1, -0.98 - z, z + 0.36, y - 0.14, TRACK - y);
  const well = (x: number, y: number, z: number) => Math.max(Math.abs(x - 1.6) - 0.36, Math.abs(z - 0.62) - 0.29, 0.5 - y);
  const hollow = shape((x, y, z) => Math.min(hall(x, y, z), line(x, y, z), tunnel(x, y, z), well(x, y, z)), [0, 0, 0], 3.4);
  scene.add(without(box(0, (STREET - DEEP) / 2, 0, W, (STREET + DEEP) / 2, D, 0.02), hollow), (x, y, z, _nx, ny, nz) => {
    if (y > STREET - 0.05 && ny > 0.5) {
      // The street: a pavement in slabs, and a road with a zebra crossing.
      if (z > -0.14) return { mat: floor, tone: fract(x / 0.24) < 0.07 || fract(z / 0.24) < 0.08 ? 0.62 : 0.86 };
      if (z > -0.2) return { mat: white, tone: 0.8 };
      return Math.abs(x - 0.5) < 0.36 && fract(x / 0.18) < 0.5 ? { mat: white, tone: 0.95 } : { mat: dark, tone: 0.95 + 0.1 * noise(x * 6, 1, z * 6) };
    }
    const cut = Math.abs(x) > W - 0.03 || z > D - 0.03 || z < -D + 0.03 || y < -DEEP + 0.03;
    if (cut) {
      // What lies in the ground: a pipe, stones, and a shell from when all this was sea.
      if (z > D - 0.03 && Math.abs(y + 0.76 + 0.05 * Math.sin(x * 1.4)) < 0.035 && x < 0.9) return { mat: Math.abs(fract(x / 0.5) - 0.5) < 0.05 ? dark : steel, tone: 1.15 };
      const [su, sv] = [x - 1.55, y + 0.88];
      const r = Math.hypot(su, sv);
      if (z > D - 0.03 && r < 0.17) return { mat: yellow, tone: fract(r / 0.055 - Math.atan2(sv, su) / 6.283) < 0.3 ? 0.55 : 0.95 };
      const stone = noise(x * 4.4 + 9, y * 4.4, z * 4.4) > 0.48;
      return stone ? { mat: kit.mat("stone"), tone: 0.95 } : { mat: soil, tone: 0.95 + 0.25 * noise(x * 5, y * 5, z * 5) };
    }
    if (y < TRACK + 0.04) return { mat: dark, tone: 1.0 + 0.4 * noise(x * 12, 1, z * 12) };
    if (ny > 0.7 && y < LOW + 0.05) {
      if (z < -0.16) return { mat: yellow, tone: fract(x / 0.1) < 0.5 || fract(z / 0.05) < 0.5 ? 1.05 : 0.85 };
      return { mat: floor, tone: (Math.floor(x / 0.24) + Math.floor(z / 0.24)) & 1 ? 1.0 : 0.82 };
    }
    // White tiles laid like bricks, with a green band and a yellow line.
    if (y > 0.24 && y < 0.36) return { mat: band, tone: 1.1 };
    if (y > 0.39 && y < 0.43) return { mat: yellow, tone: 1.0 };
    const along = Math.abs(nz) > 0.4 ? x : z;
    const up = Math.abs(ny) > 0.55 ? x : y;
    const joint = fract(up / 0.08) < 0.14 || fract(along / 0.16 + (Math.floor(up / 0.08) & 1) * 0.5) < 0.09;
    return { mat: tile, tone: joint ? 0.68 : 0.98 + 0.08 * noise(x * 9, y * 9, z * 9) };
  });
  const TZ = -0.65;
  for (const z of [TZ - 0.16, TZ + 0.16]) scene.add(box(-1.1, TRACK + 0.03, z, 1.2, 0.022, 0.018), steel);
  // Two posters on the wall beside the escalator.
  for (const [x, a, b] of [[0.42, red, yellow], [2.08, blue, white]] as const) scene.add(box(x, 0.0, -0.285, 0.17, 0.24, 0.012), (px, y) => ({ mat: Math.abs(px - x) > 0.15 || Math.abs(y) > 0.22 ? dark : flat(px - x, y - 0.05) < 0.09 ? b : y < -0.12 && fract(y / 0.045) < 0.5 ? b : a, tone: 1.05 }));

  // ── the train: two carriages, short enough to hide in the tunnel ──
  const LEN = 1.12;
  const NOSE = 0.02;
  const train = scene.part({ pivot: [-1.1, TRACK + 0.4, TZ], axis: [1, 0, 0], swing: 0.006, beats: 5 });
  const paint = kit.mat("train", { surface: "roof", gain: 1.1, glow: 0.26, grain: 0.05 });
  const cream = kit.mat("cream", { surface: "snow", gain: 1.0, glow: 0.3 });
  const inside = kit.mat("inside", { surface: "light", gain: 1.0, glow: 0.74, grain: 0.05 });
  const [y0, y1] = [TRACK + 0.1, TRACK + 1.0];
  for (const k of [0, 1]) {
    const X = NOSE - LEN / 2 - k * LEN;
    const front = k === 0;
    scene.add(
      shape((x, y, z) => {
        const nose = front ? 0.9 * Math.max(0, x - X - LEN / 2 + 0.16) : 0;
        return Math.max(Math.abs(x - X) - LEN / 2 + 0.015, Math.hypot(Math.max(0, Math.abs(z - TZ) - 0.1), Math.max(0, y - y1 + 0.2)) - 0.2 + nose, y0 - y);
      }, [X, (y0 + y1) / 2, TZ], 0.8),
      (x, y, z, nx, _ny, nz) => {
        const [u, v] = [x - X, y - y0];
        if (v < 0.07) return { mat: dark, tone: 1.1 };
        const ahead = front && nx > 0.5;
        if ((nz > 0.5 || ahead) && v > 0.4 && v < 0.68) {
          // Windows with light behind them, and heads against the light.
          if (ahead) return Math.abs(z - TZ) < 0.18 ? { mat: inside, tone: 0.8 } : { mat: paint, tone: 1 };
          const at = Math.abs(u) < 0.13 ? u : Math.abs(u) - 0.45;
          if (Math.abs(at) < (Math.abs(u) < 0.13 ? 0.115 : 0.07)) {
            const someone = shadeOf(Math.round(u * 2.2) + 8, 7 + k) > 0.45;
            return someone && (Math.hypot(at, v - 0.52) < 0.05 || (Math.abs(at) < 0.07 && v < 0.47)) ? { mat: dark, tone: 1.1 } : { mat: inside, tone: 1.05 };
          }
        }
        if (nz > 0.5 && v > 0.24 && v < 0.33) return { mat: cream, tone: 1.1 };
        return { mat: paint, tone: v > 0.84 ? 0.8 : 1.02 };
      },
      { part: train }
    );
    for (const s of [-1, 1]) {
      const dx = X + s * 0.25;
      scene.add(box(dx, y0 + 0.38, TZ + 0.31, 0.1, 0.31, 0.016), (x, y) => (Math.abs(x - dx) < 0.016 ? { mat: dark, tone: 1 } : y > y0 + 0.4 && y < y0 + 0.64 && Math.abs(Math.abs(x - dx) - 0.054) < 0.034 ? { mat: inside, tone: 1.05 } : { mat: cream, tone: 1.05 }), { part: train });
    }
    if (front) for (const z of [-0.13, 0.13]) scene.add(sphere(X + LEN / 2 - 0.02, y0 + 0.17, TZ + z, 0.045), glow, { part: train, shadow: false });
  }

  // ── lamps under the roof, and a clock that shows the real time ──
  for (const x of [-1.72, -0.5, 0.72]) {
    scene.add(together(box(x, 0.82, 0.5, 0.26, 0.024, 0.05, 0.01), pole([x - 0.16, 0.84, 0.5], [x - 0.16, HIGH, 0.5], 0.01), pole([x + 0.16, 0.84, 0.5], [x + 0.16, HIGH, 0.5], 0.01)), steel);
    scene.add(box(x, 0.788, 0.5, 0.23, 0.016, 0.04), kit.mat("lit"), { shadow: false });
    scene.lamp([x, 0.66, 0.42], { reach: 1.4, power: 1.1, halo: 0.14 });
  }
  const CLOCK: Vec3 = [-1.12, 0.52, 0.56];
  scene.add(together(tipped(cylinder(...CLOCK, 0.2, 0.045, 0.01), CLOCK, [1, 0, 0], Math.PI / 2), pole([CLOCK[0], CLOCK[1] + 0.18, CLOCK[2]], [CLOCK[0], HIGH, CLOCK[2]], 0.016)), (x, y, z) => {
    const [u, v] = [x - CLOCK[0], y - CLOCK[1]];
    const r = Math.hypot(u, v);
    if (z < CLOCK[2] + 0.03 || r > 0.17) return { mat: dark, tone: 1.3 };
    const mark = Math.abs(fract((Math.atan2(v, u) / Math.PI) * 6 + 0.5) - 0.5) < 0.12 && r > 0.125;
    return mark ? { mat: black, tone: 1 } : { mat: kit.mat("dial", { surface: "snow", gain: 1.1, glow: 0.5 }), tone: 1.1 };
  });
  for (const [hand, long, thick] of [["hour", 0.09, 0.018], ["minute", 0.14, 0.013]] as const) {
    const part = scene.part({ pivot: [CLOCK[0], CLOCK[1], CLOCK[2] + 0.055], axis: [0, 0, 1], hand });
    scene.add(capsule([CLOCK[0], CLOCK[1], CLOCK[2] + 0.056], [CLOCK[0], CLOCK[1] + long, CLOCK[2] + 0.056], thick), black, { part });
  }

  // ── the escalator up to the street, with two people on it ──
  const [EX, EZ, RUN] = [0.5, 0.62, 1.24];
  const climb = (x: number) => LOW + clamp((x - EX) / RUN, 0, 1) * (STREET - LOW);
  const middle: Vec3 = [EX + RUN / 2, 0.3, EZ];
  scene.add(shape((x, y, z) => Math.max((Math.abs(y - climb(x) + 0.12) - 0.12) * 0.56, Math.abs(z - EZ) - 0.25, EX - 0.1 - x, x - EX - RUN - 0.08), middle, 1.4), (x, _y, z) => (Math.abs(z - EZ) > 0.2 ? { mat: dark, tone: 1.2 } : { mat: steel, tone: fract(x / 0.08) < 0.4 ? 0.7 : 1.05 }));
  // The side towards the eye is glass: only its handrail shows.
  for (const [side, tall] of [[-0.25, 0.12], [0.25, 0.03]]) scene.add(shape((x, y, z) => Math.max((Math.abs(y - climb(x) - 0.01 - tall) - tall) * 0.56, Math.abs(z - EZ - side) - 0.018, EX - 0.12 - x, x - EX - RUN - 0.08), middle, 1.4), (x, y) => ({ mat: y > climb(x) + 0.19 ? black : band, tone: 1.1 }));
  for (let x = EX - 0.1; x < EX + RUN + 0.06; x += 0.011) scene.disc({ at: [x, climb(x) + 0.23, EZ + 0.25], faces: [0, 0.4, 1], r: 0.02, mat: black, tone: 1.5 });
  const riders = scene.part({ pivot: [0.8, 0.2, EZ], axis: [0, 1, 0], shown: [0, 0, 0.2], near: { reach: 0.34, at: [0.85, climb(0.85) + 0.3, EZ], move: [0.16, climb(0.16) - climb(0), 0] } });
  for (const [i, x] of [0.64, 0.98].entries()) scene.put(person(kit, { coat: i ? pink : blue, legs: "dark", skin, hat: i ? "none" : "cap", hatMat: "dark" }), [x, climb(x) + 0.01, EZ], { yaw: Math.PI / 2, size: 1.0, part: riders });

  // ── a saxophone player with a hat for coins ──
  const S: Vec3 = [-1.92, LOW + 0.01, 0.56];
  scene.put(person(kit, { coat: blue, legs: "dark", skin, hat: "cap", hatMat: "dark" }), S, { yaw: 0.5, size: 1.4 });
  const SAX: Vec3 = [S[0] + 0.1, S[1] + 0.36, S[2] + 0.13];
  const sax = scene.part({ pivot: [SAX[0], SAX[1] + 0.1, SAX[2]], axis: [0, 0, 1], swing: 0.06, beats: 4 });
  scene.add(melted(0.015, capsule([SAX[0] - 0.05, SAX[1] + 0.14, SAX[2] - 0.05], [SAX[0], SAX[1] + 0.12, SAX[2]], 0.012), capsule([SAX[0], SAX[1] + 0.12, SAX[2]], [SAX[0] + 0.01, SAX[1] - 0.1, SAX[2] + 0.02], 0.022), capsule([SAX[0] + 0.01, SAX[1] - 0.1, SAX[2] + 0.02], [SAX[0] + 0.09, SAX[1] - 0.12, SAX[2] + 0.06], 0.032), cone(SAX[0] + 0.12, SAX[1] - 0.03, SAX[2] + 0.07, 0.03, 0.07, 0.09)), kit.mat("horn", { surface: "bloom", gain: 1.2, glow: 0.45 }), { part: sax });
  const HAT: Vec3 = [S[0] + 0.44, LOW + 0.02, S[2] + 0.32];
  scene.add(together(cylinder(HAT[0], HAT[1] + 0.008, HAT[2], 0.13, 0.012), without(cylinder(HAT[0], HAT[1] + 0.06, HAT[2], 0.085, 0.055, 0.01), cylinder(HAT[0], HAT[1] + 0.09, HAT[2], 0.07, 0.06))), { mat: dark, tone: 1.5 });
  scene.add(ellipsoid(HAT[0], HAT[1] + 0.05, HAT[2], 0.065, 0.022, 0.065), yellow);

  // ── a reader on a bench, a ticket gate, and a rat with a slice of pizza ──
  const B: Vec3 = [-0.52, LOW, 0.42];
  scene.put(kit.bench(0.62), B);
  scene.put(person(kit, { coat: pink, legs: "dark", skin, hat: "none", sits: true }), [B[0] - 0.12, B[1] + 0.19, B[2] + 0.02], { yaw: 0.2, size: 1.3 });
  const PAPER: Vec3 = [B[0] - 0.09, B[1] + 0.4, B[2] + 0.24];
  scene.add(tipped(box(...PAPER, 0.13, 0.085, 0.008), PAPER, [1, 0, 0], -0.4), (_x, y) => ({ mat: fract(y / 0.036) < 0.3 ? dark : white, tone: 1.1 }));
  const R: Vec3 = [0.3, LOW + 0.012, 1.0];
  // The rat runs along the platform to whoever points, slice and all.
  const { who: rat } = comes(
    scene,
    new Thing()
      .add(melted(0.02, ellipsoid(0, 0.07, 0, 0.062, 0.06, 0.12), ellipsoid(0, 0.075, 0.13, 0.036, 0.036, 0.065)), kit.mat("fur", { surface: "wood", gain: 1.05, glow: 0.4 }))
      .add(together(sphere(-0.035, 0.12, 0.09, 0.026), sphere(0.035, 0.12, 0.09, 0.026), sphere(0, 0.076, 0.196, 0.011), capsule([0, 0.05, -0.1], [0.05, 0.02, -0.22], 0.011), capsule([0.05, 0.02, -0.22], [-0.01, 0.02, -0.32], 0.009)), pink)
      .add(together(sphere(-0.03, 0.092, 0.15, 0.01), sphere(0.03, 0.092, 0.15, 0.01)), black)
      .add(shape((x, y, z) => Math.max(Math.abs(y - 0.035) - 0.014, Math.abs(x) - (z - 0.2) * 0.5, z - 0.42) * 0.7, [0, 0.035, 0.32], 0.17), (x, _y, z) => ({ mat: z > 0.385 ? wood : flat(x - 0.02, z - 0.31) < 0.03 || flat(x + 0.035, z - 0.355) < 0.026 ? red : yellow, tone: 1.15 })),
    R, { yaw: -Math.PI / 2, size: 1.25, hops: [0.022, 0.2], from: [-0.62, R[1], 1.0], to: [2.05, R[1], 1.06], speed: 1.7, strolls: 7 }
  );
  const GX = -1.02;
  const go = kit.mat("go", { surface: "grass", gain: 1.2, glow: 0.8 });
  for (const s of [-1, 1]) scene.add(box(GX + s * 0.2, LOW + 0.19, 0.96, 0.055, 0.19, 0.13, 0.015), (_x, y, z) => (y > LOW + 0.28 && y < LOW + 0.35 && z > 1.06 ? { mat: s > 0 ? go : red, tone: 1.1 } : { mat: steel, tone: 1.05 }));
  const AXLE: Vec3 = [GX - 0.14, LOW + 0.24, 0.96];
  const gate = scene.part({ pivot: AXLE, axis: [1, 0, 0], near: { reach: 0.26, at: [GX, LOW + 0.26, 0.98], turn: 1.05, stays: 0.6 } });
  scene.add(together(sphere(...AXLE, 0.04), ...[0.5, 2.6, 4.7].map((a) => pole(AXLE, [GX + 0.1, AXLE[1] + Math.cos(a) * 0.12, AXLE[2] + Math.sin(a) * 0.12], 0.016))), { mat: steel, tone: 1.4 }, { part: gate });

  // ── the street: houses, a taxi, trees, a lamp, the way down ──
  const window = kit.mat("window", { surface: "light", gain: 1.0, glow: 0.74, group: 1 });
  for (const [i, [x, w, h, mat]] of ([[-2.05, 0.38, 0.86, paint], [-1.2, 0.44, 1.1, tile], [-0.3, 0.42, 0.78, band], [0.56, 0.4, 1.02, yellow], [1.4, 0.4, 0.84, blue], [2.12, 0.3, 1.0, paint]] as const).entries()) {
    const shop = i % 2 === 0;
    scene.add(together(box(x, STREET + h / 2, -1.02, w - 0.01, h / 2, 0.16, 0.012), box(x, STREET + h + 0.01, -1.02, w + 0.02, 0.03, 0.19, 0.01)), (px, y, _z, _nx, _ny, nz) => {
      const [u, v] = [px - x + w, y - STREET];
      if (v > h - 0.03) return { mat: white, tone: 0.8 };
      if (nz > 0.5 && v < 0.3) return shop && Math.abs(px - x) < w - 0.08 && v > 0.05 && v < 0.25 ? { mat: window, tone: 1 } : { mat: dark, tone: Math.abs(px - x) < 0.07 ? 1.6 : 1.1 };
      const [cu, cv] = [fract(u / 0.21) - 0.5, fract((v - 0.3) / 0.24) - 0.5];
      if (nz > 0.5 && Math.abs(cu) < 0.27 && Math.abs(cv) < 0.3) return shadeOf(Math.floor(u / 0.21) + i * 9, Math.floor((v - 0.3) / 0.24)) > 0.45 ? { mat: window, tone: 1 } : { mat: dark, tone: 1.2 };
      return { mat, tone: 0.86 };
    });
  }
  for (const [a, b] of [[[1.2, 0.3], [1.2, 0.95]], [[1.2, 0.95], [1.98, 0.95]], [[1.2, 0.3], [1.98, 0.3]]]) scene.put(kit.fence([[a[0], STREET, a[1]], [b[0], STREET, b[1]]], { h: 0.24, rails: [0.12, 0.22], mat: "iron" }), [0, 0, 0]);
  const M: Vec3 = [1.08, STREET, 1.04];
  const SIGN: Vec3 = [M[0], M[1] + 0.8, M[2]];
  const sign = kit.mat("sign", { surface: "water", gain: 1.0, glow: 0.72, group: 1 });
  scene.add(together(pole(M, [M[0], M[1] + 0.68, M[2]], 0.022), sphere(M[0], M[1] + 0.02, M[2], 0.045)), dark);
  scene.add(tipped(cylinder(...SIGN, 0.19, 0.035, 0.01), SIGN, [1, 0, 0], Math.PI / 2), (x, y) => {
    const [u, v] = [Math.abs(x - SIGN[0]), y - SIGN[1]];
    // A round sign with a little train on it.
    const cab = u < 0.08 && v > -0.07 && v < 0.09;
    const pane = u < 0.055 && v > 0.01 && v < 0.055;
    return { mat: Math.hypot(u, v) > 0.158 || (cab && !pane) ? white : sign, tone: 1.15 };
  });
  // A pigeon keeps the sign warm, and flies over the street to whoever points.
  const perch: Vec3 = [SIGN[0], SIGN[1] + 0.2, SIGN[2]];
  flies(scene, birdOf(kit, { coat: "white", wing: "white", tips: "metal", beak: "brass" }), [perch[0], perch[1] + 0.08, perch[2]], { yaw: -1.2, size: 0.95, flaps: 0.7, beats: 30, rest: new Thing().with(kit.bird("white", "metal", "brass"), [0, -0.08, 0], 0, 1.35), from: [-2.2, STREET + 0.4, 1.3], to: [2.2, STREET + 1.05, 1.35], speed: 2.0, strolls: 13 });
  scene.lamp([SIGN[0], SIGN[1], SIGN[2] + 0.25], { reach: 0.8, power: 0.5, group: 1, halo: 0.25 });
  scene.put(kit.lampPost(0.7, { lit: "lit2" }), [-2.12, STREET, 0.72]);
  scene.put(kit.tree(0.85, 0.3, { mat: "leaf" }), [-0.42, STREET, 0.74]);
  scene.put(kit.tree(0.74, 0.26, { mat: "leaf" }), [0.46, STREET, 0.8]);
  const TAXI: Vec3 = [-1.5, STREET + 0.02, -0.5];
  const taxi = scene.part({ pivot: TAXI, axis: [0, 0, 1], shown: [0.6, 0, 0], near: { reach: 0.36, at: [TAXI[0], TAXI[1] + 0.2, TAXI[2]], wakes: true }, swing: 0.013, beats: 38 });
  scene.put(
    new Thing()
      .add(melted(0.03, box(0, 0.16, 0, 0.42, 0.09, 0.19, 0.04), box(-0.03, 0.29, 0, 0.22, 0.08, 0.16, 0.05)), (x, y, _z, nx, _ny, nz) => {
        if (y > 0.245 && y < 0.34 && (Math.abs(nz) > 0.5 || Math.abs(nx) > 0.4) && Math.abs(x + 0.03) > 0.012) return { mat: inside, tone: 0.8 };
        if (Math.abs(nz) > 0.6 && y > 0.15 && y < 0.2) return { mat: (Math.floor(x / 0.05) + Math.floor(y / 0.025)) & 1 ? black : white, tone: 1 };
        return { mat: yellow, tone: 1.1 };
      })
      .add(together(...[-0.26, 0.26].flatMap((x) => [-0.18, 0.18].map((z) => tipped(cylinder(x, 0.085, z, 0.085, 0.03, 0.01), [x, 0.085, z], [1, 0, 0], Math.PI / 2)))), { mat: dark, tone: 0.9 })
      .add(together(box(-0.03, 0.39, 0, 0.07, 0.025, 0.035, 0.008), sphere(0.42, 0.17, 0.12, 0.03), sphere(0.42, 0.17, -0.12, 0.03)), glow),
    TAXI, { part: taxi }
  );

  const notes = scene.burst({ at: [SAX[0] + 0.14, SAX[1] + 0.06, SAX[2] + 0.08], count: 34, mat: [yellow, red, glow], r: 0.026, speed: 0.62, gravity: -0.12, seconds: 2.0, spread: 0.9, wide: 0.05, way: [0.5, 1, 0.5], light: [1, 1, 0.6, 0] });
  const coins = scene.burst({ at: [HAT[0], HAT[1] + 0.12, HAT[2]], count: 26, mat: glow, r: 0.022, speed: 0.75, gravity: 2.2, seconds: 0.8, spread: 0.6, wide: 0.04, light: [1, 1, 0.6, 0] });
  const honk = scene.burst({ at: [TAXI[0] + 0.5, TAXI[1] + 0.3, TAXI[2]], count: 24, mat: glow, r: 0.024, speed: 0.6, gravity: 0.1, seconds: 0.7, spread: 1.2, wide: 0.05, way: [1, 0.6, 0.3], light: [1, 1, 0.6, 0] });
  const wind = scene.burst({ at: [-0.3, LOW + 0.24, -0.16], count: 90, mat: [white, dark], r: 0.022, speed: 1.5, gravity: 0.1, seconds: 1.4, spread: 0.5, wide: 0.6, way: [1, 0.2, 0.5], light: [1, 0.7, 0.6, 0] });

  scene.spot("Send the train off", [-0.6, TRACK + 0.6, TZ + 0.34], 0.5, act.go(train, 7, { move: [2.32, 0, 0] }), act.burst(wind, 0.5), act.burst(wind, 1.1));
  scene.spot("Ride the escalator", [1.02, climb(1.02) + 0.26, EZ + 0.1], 0.34, act.go(riders, 6.5, { move: [0.62, (0.62 * (STREET - LOW)) / RUN, 0] }));
  scene.spot("Play the saxophone", [SAX[0], SAX[1] + 0.06, SAX[2]], 0.26, act.swing(sax, 2.6, { turn: 0.3 }), ...[0, 0.6, 1.2, 1.8].map((t) => act.burst(notes, t)));
  scene.spot("Drop a coin in the hat", [HAT[0], HAT[1] + 0.08, HAT[2]], 0.17, act.burst(coins, 0.1), act.burst(coins, 0.5));
  scene.spot("Startle the pizza rat", { who: rat, at: [R[0] - 0.1, R[1] + 0.1, R[2]] }, 0.22, act.hop({ who: rat }, 0.5, 0.24), act.spin({ who: rat, through: R, along: [0, 1, 0] }, 0.5, 1), ...[0.6, 0.85, 1.1].map((t) => act.hop({ who: rat }, 0.24, 0.05, { after: t })));
  scene.spot("Turn the ticket gate", [GX, LOW + 0.26, 0.98], 0.2, act.spin(gate, 1.6, 1));
  scene.spot("Call the taxi", [TAXI[0], TAXI[1] + 0.24, TAXI[2] + 0.1], 0.34, act.go(taxi, 5, { move: [2.3, 0, 0] }), act.burst(honk, 0.05), act.burst(honk, 0.35));
  scene.spot("Switch the station lamps", [-0.5, 0.74, 0.54], 0.26, act.lamps(0));
  scene.spot("Switch the street lights", SIGN, 0.22, act.lamps(1));
  return scene;
}

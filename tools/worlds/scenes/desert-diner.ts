import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, comes, person, spelt, written } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, step, tipped, together, uneven, type Vec3 } from "../shapes";

export function desertDiner(): Scene {
  const scene = new Scene("desert-diner", "Desert diner", { rock: "#C06A4C", grass: "#8FA865", wall: "#F4E6CE", roof: "#E8603C", wood: "#8E5C44", water: "#46C4CE", light: "#FFD27C", pine: "#35466A", cloth: "#E43A50", bloom: "#FF7FB4", metal: "#A9B2CA", snow: "#FFF6EE" });
  scene.about = "A chrome diner by a long road, with a neon sign, an old car and a coyote on a rock.";
  scene.words = "america american route retro fifties restaurant cafe petrol gas cactus motorbike wolf cat";
  scene.view = { yaw: 0.34, pitch: 0.36, distance: 17, target: [0, 0.6, 0] };
  scene.light = "dusk";
  scene.key = [-0.72, 0.4, 0.57];
  scene.sky = skyLike("soft-ember-bands", { stops: ["#2A1240", "#7A2A56", "#D9573F", "#F7A04A", "#FFE0A0"] });
  const kit = new Kit(scene, 1901);
  const [sand, chrome, red, white, blue, iron, black, wood, rock, glassy] = [kit.mat("dune", { surface: "light", gain: 0.98, grain: 0.12 }), kit.mat("metal", { gain: 1.25 }), kit.mat("cloth"), kit.mat("white"), kit.mat("water"), kit.mat("iron"), kit.mat("black"), kit.mat("wood"), kit.mat("rock"), kit.mat("lit")];
  const neon = (name: string, surface: "bloom" | "water" | "light" | "cloth") => kit.mat(`neon ${name}`, { surface, gain: 1.2, glow: 0.98, group: 1, grain: 0 });
  const [pink, cyan, gold] = [neon("pink", "bloom"), neon("cyan", "water"), neon("gold", "light")];

  // ── the desert: bands of sandstone, a road across the front ──
  const [W, D] = [2.75, 2.0];
  const road = (z: number) => Math.abs(z - 1.28) - 0.44;
  const lot = (x: number, z: number) => Math.max(Math.abs(x + 0.1) - 1.75, Math.abs(z - 0.35) - 0.62);
  const hill = (x: number, z: number) => step(0, 0.14, road(z)) * (0.02 + 0.06 * step(0, 0.5, lot(x, z)) * (0.6 + noise(x * 1.4, 2, z * 1.4)));
  kit.slab({
    w: W,
    d: D,
    deep: 0.9,
    hill,
    paint: (x, z) => {
      if (road(z) < 0) {
        const v = z - 1.28;
        if (Math.abs(v) < 0.026) return fract((x + 9) / 0.46) < 0.6 ? kit.mat("brass", { gain: 1 }) : { mat: iron, tone: 1.05 };
        if (Math.abs(Math.abs(v) - 0.39) < 0.018) return { mat: white, tone: 0.85 };
        return { mat: iron, tone: 1.0 + 0.16 * noise(x * 7, 1, z * 7) };
      }
      if (lot(x, z) < 0) return z > 0.42 && z < 0.8 && x > 0.35 && fract((x + 9) / 0.55) < 0.06 ? { mat: white, tone: 0.95 } : { mat: rock, tone: 0.62 + 0.08 * noise(x * 8, 1, z * 8) };
      return { mat: sand, tone: 0.92 + 0.1 * Math.sin(x * 5 + z * 13 + 3 * noise(x * 1.2, 1, z * 1.2)) + (shadeOf(Math.floor(x / 0.05), Math.floor(z / 0.05)) > 0.985 ? -0.3 : 0) };
    },
    side: (x, y, z, below) => { const band = Math.sin((y + 0.05 * noise(x * 1.5, y, z * 1.5)) * 22); return { mat: below < 0.1 ? sand : band > 0.55 ? sand : rock, tone: band > 0 ? 0.95 : 0.8 }; },
  });

  // ── the diner: a long chrome car with round ends, a red stripe and a wide lit window ──
  const P: Vec3 = [-0.42, 0, -0.62];
  const [L, B] = [1.42, 0.44];
  const hull = (x: number, z: number, grow = 0) => { const u = Math.max(Math.abs(x) - L + B, 0); return Math.hypot(u, z) - B - grow; };
  const shell = shape((x, y, z) => Math.max(hull(x, z), y - 0.98 + 0.7 * Math.max(0, hull(x, z) + 0.24) ** 1.6, 0.1 - y) * 0.85, [0, 0.55, 0], 1.55);
  const band = (y: number) => y > 0.48 && y < 0.78;
  const pane = (x: number, z: number): boolean => { const along = Math.abs(x) < L - B ? x : x + Math.sign(x) * 0.6 * Math.abs(Math.atan2(Math.abs(x) - L + B, z)); return fract((along + 9.12) / 0.27) > 0.13; };
  scene.put(
    new Thing()
      .add(shell, (x, y, z, _nx, ny) => {
        if (ny > 0.75) return { mat: chrome, tone: fract((x + 9) / 0.2) < 0.1 ? 0.7 : 1 };
        const door = Math.abs(x + 0.34) < 0.16 && z > 0;
        if (door && y < 0.8) return Math.abs(Math.abs(x + 0.34) - 0.135) < 0.022 || y < 0.14 || Math.abs(y - 0.42) < 0.02 || y > 0.77 ? red : y > 0.42 ? glassy : { mat: chrome, tone: 1.1 };
        if (band(y) && z > -0.2) {
          if (!pane(x, z)) return { mat: chrome, tone: 0.8 };
          // Who sits inside: heads and shoulders against the light, and lamps above the tables.
          const u = fract((x + 9) / 0.54) - 0.5;
          const seat = Math.floor((x + 9) / 0.54);
          if (flat(u * 0.54, y - 0.6) < 0.045 && shadeOf(seat, 2) > 0.3) return { mat: wood, tone: 0.75 };
          if (y < 0.56 && Math.abs(u * 0.54) < 0.085 - 0.3 * Math.max(0, y - 0.52) && shadeOf(seat, 2) > 0.3) return shadeOf(seat, 5) > 0.5 ? red : { mat: blue, tone: 0.8 };
          return { mat: glassy, tone: y < 0.53 ? 0.8 : 1 };
        }
        if (Math.abs(y - 0.4) < 0.035 || Math.abs(y - 0.86) < 0.024) return red;
        return { mat: chrome, tone: fract(y / 0.052) < 0.3 ? 0.78 : 1.02 };
      })
      .add(shape((x, y, z) => Math.max(hull(x, z, 0.05), Math.abs(y - 0.05) - 0.06), [0, 0.05, 0], 1.55), { mat: rock, tone: 0.7 })
      .add(together(box(-0.34, 0.05, B + 0.16, 0.24, 0.05, 0.14, 0.01), box(-0.34, 0.02, B + 0.36, 0.3, 0.03, 0.12, 0.01)), { mat: sand, tone: 0.8 })
      .add(shape((x, y, z) => Math.max(flat(x + 0.34, y - 0.78) - 0.25, z - B - 0.26, B - 0.04 - z, 0.78 - y), [-0.34, 0.9, B + 0.12], 0.4), (_x, _y, z) => (fract((z + 9) / 0.12) < 0.5 ? red : white))
      .add(together(cylinder(0.72, 1.02, -0.05, 0.09, 0.08, 0.01), cylinder(0.72, 1.12, -0.05, 0.12, 0.02, 0.005), box(-0.95, 1.0, -0.12, 0.16, 0.07, 0.12, 0.01)), { mat: chrome, tone: 0.85 })
      .with(kit.steam(50, 0.03), [0.72, 1.14, -0.05]),
    P
  );
  // Its name on the roof, in lamps.
  const size = 0.083;
  const wide = spelt("DINER").across * size;
  const S: Vec3 = [P[0] + 0.02, 1.08, P[2] + 0.12];
  scene.add(box(S[0], S[1] + 0.265, S[2] - 0.035, wide / 2 + 0.09, 0.29, 0.022, 0.02), { mat: kit.mat("pine"), tone: 0.8 });
  scene.add(together(pole([S[0] - 0.5, 0.94, S[2] - 0.05], [S[0] - 0.5, 1.1, S[2] - 0.05], 0.02), pole([S[0] + 0.5, 0.94, S[2] - 0.05], [S[0] + 0.5, 1.1, S[2] - 0.05], 0.02)), iron);
  written(scene, "DINER", { at: [S[0], S[1] + 0.045, S[2] + 0.004], size, mat: pink });
  for (let i = 0; i <= 30; i++) for (const y of [-0.012, 0.542]) scene.disc({ at: [S[0] - wide / 2 - 0.06 + (i / 30) * (wide + 0.12), S[1] + y, S[2] - 0.005], faces: [0, 0.1, 1], r: 0.022, mat: cyan, moves: DISC.twinkle, start: (i % 3) / 3, light: [1, 1, 1, 0] });
  scene.lamp([S[0], S[1] + 0.15, S[2] + 0.4], { reach: 1.5, power: 1.0, group: 1, halo: 0.4 });
  for (const x of [-1.0, 0.4]) scene.lamp([P[0] + x, 0.6, P[2] + 0.85], { reach: 1.15, power: 1.0 });

  // ── the tall sign by the road: an arrow of bulbs that points at the diner ──
  const T: Vec3 = [1.72, 0, 0.28];
  scene.add(together(pole([T[0] - 0.12, 0, T[2]], [T[0] - 0.12, 1.5, T[2]], 0.03), pole([T[0] + 0.12, 0, T[2]], [T[0] + 0.12, 1.86, T[2]], 0.03)), iron);
  const arrow = (x: number, y: number) => { const u = x - T[0]; const v = y - 1.52; return Math.min(Math.max(Math.abs(u - 0.1) - 0.3, Math.abs(v) - 0.17), Math.max(Math.abs(v) - (u + 0.6) * 0.95, u + 0.14)); };
  scene.add(shape((x, y, z) => Math.max(arrow(x, y), Math.abs(z - T[2]) - 0.05) * 0.7, [T[0] - 0.05, 1.52, T[2]], 0.66), (x, y, z) => (z > T[2] + 0.03 ? (arrow(x, y) > -0.05 ? kit.mat("brass") : red) : red));
  written(scene, "EAT", { at: [T[0] + 0.1, 1.41, T[2] + 0.056], size: 0.046, mat: cyan });
  for (let i = 0; i < 26; i++) { const u = i / 26; const path: [number, number][] = [[-0.58, 0], [-0.16, 0.36], [-0.16, 0.15], [0.38, 0.15], [0.38, -0.15], [-0.16, -0.15], [-0.16, -0.36], [-0.58, 0]]; const k = Math.min(6, Math.floor(u * 7)); const v = u * 7 - k; const x = path[k][0] + (path[k + 1][0] - path[k][0]) * v; const y = path[k][1] + (path[k + 1][1] - path[k][1]) * v; scene.disc({ at: [T[0] + x, 1.52 + y, T[2] + 0.065], faces: [0, 0, 1], r: 0.028, mat: gold, moves: DISC.twinkle, start: (i % 3) / 3, light: [1, 1, 1, 0] }); }
  // A star on its top.
  for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + (i / 5) * 6.2832; scene.add(tipped(shape((x, y, z) => Math.max(Math.abs(z - T[2]) - 0.02, Math.abs(x - T[0] - 0.12) - 0.05 * (1 - (y - 1.98) / 0.2), 1.98 - y, y - 2.18), [T[0] + 0.12, 2.08, T[2]], 0.14), [T[0] + 0.12, 1.98, T[2]], [0, 0, 1], a - Math.PI / 2), pink, { shadow: false }); }
  scene.lamp([T[0], 1.4, T[2] + 0.4], { reach: 1.3, power: 0.9, group: 1, halo: 0.35 });

  // ── an old car on the road, long and low, with fins ──
  const C: Vec3 = [0.35, 0, 1.1];
  const car = scene.part({ pivot: [C[0], 0.1, C[2]], axis: [0, 0, 1], swing: 0.011, beats: 38, near: { reach: 0.7, at: [C[0], 0.28, C[2]], wakes: true, stays: 1 } });
  const wheels = [-0.36, 0.38];
  const motor = new Thing()
    .add(shape((x, y, z) => { const nose = Math.max(0, Math.abs(x) - 0.5); const top = 0.3 + (x > 0.34 ? 0.1 * step(0.34, 0.66, x) * step(0.1, 0.2, Math.abs(z)) : 0) - 0.1 * nose; const arch = Math.min(...wheels.map((w) => 0.115 - flat(x - w, y - 0.1))); return Math.max(Math.abs(x) - 0.68, Math.abs(z) - 0.225 + 0.12 * nose, y - top, 0.1 - y, Math.abs(z) > 0.1 ? arch : -1) * 0.8; }, [0, 0.2, 0], 0.76), (x, y, z) => {
      if (Math.abs(y - 0.2) < 0.017 && Math.abs(z) > 0.17) return { mat: chrome, tone: 1.2 };
      if (y < 0.13) return { mat: chrome, tone: 1 };
      if (x < -0.64) return Math.abs(Math.abs(z) - 0.13) < 0.04 && Math.abs(y - 0.22) < 0.035 ? glassy : { mat: chrome, tone: fract(y / 0.045) < 0.4 ? 0.7 : 1.1 };
      if (x > 0.62 && Math.abs(z) > 0.12) return { mat: red, tone: 1.25 };
      return y < 0.2 && Math.abs(x) < 0.5 ? white : { mat: blue, tone: 1.02 };
    })
    .add(shape((x, y, z) => Math.max(Math.abs(x - 0.03) - 0.3 + 0.5 * Math.max(0, y - 0.3), Math.abs(z) - 0.185 + 0.18 * Math.max(0, y - 0.3), y - 0.47, 0.28 - y) * 0.8, [0.03, 0.38, 0], 0.4), (x, y, z) => (y > 0.435 ? white : Math.abs(Math.abs(x - 0.03) - 0.27 + 0.5 * (y - 0.3)) < 0.02 || Math.abs(x - 0.02) < 0.016 ? (Math.abs(z) > 0.12 ? white : { mat: kit.mat("pine"), tone: 1.1 }) : { mat: kit.mat("pine"), tone: 1.15 }));
  for (const w of wheels) for (const s of [-1, 1]) motor.add(tipped(cylinder(w, 0.1, s * 0.185, 0.098, 0.036, 0.01), [w, 0.1, s * 0.185], [1, 0, 0], Math.PI / 2), (x, y) => { const r = flat(x - w, y - 0.1); return r < 0.035 ? { mat: chrome, tone: 1.2 } : r < 0.062 ? white : black; });
  scene.put(motor, C, { size: 1.12, part: car });
  scene.lamp([C[0] - 1.0, 0.3, C[2]], { reach: 0.8, power: 0.8, part: car });
  // A motorbike leans by the door.
  const M: Vec3 = [0.62, 0.02, 0.12];
  scene.put(new Thing().add(together(...[-0.2, 0.2].map((x) => tipped(cylinder(x, 0.1, 0, 0.1, 0.02, 0.008), [x, 0.1, 0], [1, 0, 0], Math.PI / 2))), (x, y) => (flat(Math.abs(x) - 0.2, y - 0.1) < 0.05 ? chrome : black)).add(together(capsule([-0.18, 0.12, 0], [0.12, 0.17, 0], 0.035), capsule([0.2, 0.1, 0], [0.14, 0.32, 0], 0.014), capsule([0.12, 0.32, -0.08], [0.12, 0.32, 0.08], 0.013)), chrome).add(together(ellipsoid(0.05, 0.24, 0, 0.09, 0.05, 0.045), ellipsoid(-0.12, 0.23, 0, 0.1, 0.028, 0.04)), (x) => (x > -0.03 ? red : black)), M, { yaw: 0.5, size: 1.05 });

  // ── a petrol pump with a lamp for a head ──
  const G: Vec3 = [1.28, 0, 0.62];
  const pump = scene.part({ pivot: G, axis: [0, 0, 1], near: { reach: 0.3, at: [G[0], 0.45, G[2]], turn: 0.06 } });
  scene.put(new Thing().add(box(0, 0.03, 0, 0.2, 0.03, 0.15, 0.01), { mat: sand, tone: 0.75 }).add(box(0, 0.32, 0, 0.14, 0.27, 0.09, 0.02), (x, y, z) => (z > 0.06 && Math.max(Math.abs(x), Math.abs(y - 0.47)) < 0.068 ? (Math.abs(x + 0.02) < 0.012 && y > 0.45 ? red : white) : y < 0.3 ? white : red)).add(tipped(cylinder(0, 0.69, 0, 0.1, 0.04, 0.01), [0, 0.69, 0], [1, 0, 0], Math.PI / 2), (x, y, z) => (z > 0.03 && Math.abs(x + y - 0.69) < 0.03 ? red : glassy), { shadow: false }).add(together(capsule([0.12, 0.42, 0], [0.19, 0.24, 0.03], 0.014), capsule([0.19, 0.24, 0.03], [0.14, 0.32, 0.06], 0.014)), black), G, { yaw: -0.1, part: pump });
  scene.lamp([G[0], 0.72, G[2]], { reach: 0.85, power: 0.9, halo: 0.45 });

  // ── red rocks, cacti, a water tower, poles with a wire ──
  const mesa = (x: number, z: number, r: number, h: number, seed: number) =>
    scene.add(shape((X, y, Z) => { const w = r * (1.18 - 0.3 * clamp(y / h, 0, 1)) + 0.08 * noise(X * 2 + seed, y * 1.2, Z * 2) + 0.045 * Math.sign(Math.sin(y * 19 + seed)); return Math.max(flat(X - x, Z - z) - w, y - h - 0.04 * noise(X * 5, seed, Z * 5), -y) * 0.6; }, [x, h / 2, z], Math.hypot(r * 1.35, h / 2) + 0.1), (X, y, Z, _nx, ny): Paint => ({ mat: ny > 0.6 ? sand : Math.sin(y * 19 + seed) > 0.5 ? sand : rock, tone: 0.92 + 0.12 * noise(X * 4, y * 8, Z * 4) }));
  mesa(1.55, -1.42, 0.42, 1.0, 1);
  mesa(2.2, -1.1, 0.3, 0.52, 4);
  scene.put(kit.cactus(0.72, 3), [-2.05, 0.03, -0.42], { yaw: 0.3 });
  scene.put(kit.cactus(0.52, 2), [2.3, 0.03, 0.42], { yaw: -0.5 });
  scene.put(kit.cactus(0.36, 1), [-1.5, 0.03, -1.68], { yaw: 0.8 });
  scene.put(kit.cactus(0.3, 2), [0.92, 0.03, -1.7]);
  const K: Vec3 = [-2.18, 0, -1.4];
  scene.put(new Thing().add(together(...[-1, 1].flatMap((x) => [-1, 1].map((z) => pole([x * 0.26, 0, z * 0.26], [x * 0.17, 1.15, z * 0.17], 0.022))), ...[0.4, 0.8].flatMap((y) => [-1, 1].map((z) => pole([-0.24 + y * 0.07, y, z * (0.24 - y * 0.07)], [0.24 - y * 0.07, y, z * (0.24 - y * 0.07)], 0.014)))), wood).add(cylinder(0, 1.38, 0, 0.3, 0.23, 0.02), (x, y, z) => (Math.abs(y - 1.38) < 0.075 ? (fract((Math.atan2(z, x) / 6.2832) * 5) < 0.5 ? white : red) : { mat: wood, tone: fract((Math.atan2(z, x) / 6.2832) * 20) < 0.14 ? 0.7 : 1.1 })).add(shape((x, y, z) => Math.max((flat(x, z) - 0.36 * (1 - (y - 1.6) / 0.24)) * 0.55, 1.6 - y), [0, 1.7, 0], 0.4), { mat: kit.mat("roof"), tone: 0.95 }), K);
  const posts: Vec3[] = [[-2.6, 0, -0.72], [0.05, 0, -1.86], [2.6, 0, -0.35]];
  scene.add(together(...posts.flatMap(([x, , z]) => [pole([x, 0, z], [x, 1.52, z], 0.03, 0.022), pole([x - 0.17, 1.4, z], [x + 0.17, 1.4, z], 0.018)])), { mat: wood, tone: 0.85 });
  scene.put(kit.sign(0.5, 0.2, { board: "brass", lines: 2 }), [-1.62, 0.02, 0.68], { yaw: 0.2 });

  // ── who is about: a coyote on a rock, a waitress, a cat, a ball of dry grass ──
  const R: Vec3 = [-2.24, 0, 0.36];
  scene.add(uneven(melted(0.08, ellipsoid(R[0], 0.12, R[2], 0.36, 0.24, 0.28), ellipsoid(R[0] + 0.08, 0.3, R[2] - 0.03, 0.22, 0.12, 0.18)), 0.07, 3, 9), (x, y, z) => ({ mat: Math.sin(y * 26) > 0.5 ? sand : rock, tone: 0.9 + 0.12 * noise(x * 5, y * 5, z * 5) }));
  const J: Vec3 = [R[0] + 0.08, 0.41, R[2] - 0.03];
  const coyote = scene.part({ pivot: [J[0], J[1] + 0.1, J[2]], axis: [-0.7, 0, 0.7] });
  scene.put(beast(kit, { coat: kit.mat("fur", { surface: "wall", gain: 0.86, grain: 0.12 }), snout: "sand", long: 0.17, legs: 0.13, neck: [0.02, 0.12], head: 0.075, tail: "bushy", ears: "up", thick: 0.02 }), J, { yaw: 0.75, size: 1.15, part: coyote, looks: 0.5 });
  const V: Vec3 = [P[0] - 0.34, 0.1, P[2] + B + 0.12];
  const waitress = scene.part({ pivot: V });
  const waiter = person(kit, { coat: "bloom", legs: "white", hat: "cap", hatMat: "white", wave: true });
  waiter.add(cylinder(0.14, 0.44, 0.02, 0.085, 0.01), { mat: chrome, tone: 1.2 }).add(ellipsoid(0.14, 0.475, 0.02, 0.055, 0.03, 0.055), (_x, y) => (y > 0.485 ? red : { mat: kit.mat("roof"), tone: 1.2 }));
  scene.put(waiter, V, { size: 1.05, part: waitress, looks: 0.8 });
  const Q: Vec3 = [2.3, 0.16, 1.7];
  const weed = scene.part({ pivot: Q, axis: [0, 0, 1], swing: 0.12, beats: 1, near: { reach: 0.34, move: [-0.2, 0.02, 0], turn: 1.2 } });
  for (let i = 0; i < 430; i++) { const y = 1 - (2 * (i + 0.5)) / 430; const a = i * 2.399963; const r = 0.155 * (0.72 + 0.3 * shadeOf(i, 6)); const out = Math.sqrt(1 - y * y); scene.disc({ at: [Q[0] + Math.cos(a) * out * r, Q[1] + y * r, Q[2] + Math.sin(a) * out * r], faces: [Math.cos(a) * out, y, Math.sin(a) * out], r: 0.02, mat: kit.mat("straw", { surface: "light", gain: 0.6, grain: 0.3 }), part: weed }); }
  scene.put(kit.cat("black", { curled: true }), [P[0] + 0.95, 1.0, P[2] + 0.1], { yaw: 0.4, size: 0.9 });
  scene.put(kit.barrel(0.3), [1.0, 0.02, -0.98]);

  // ── a roadrunner, always in a hurry ──
  const [plume, dark] = [kit.mat("plume", { surface: "wall", gain: 0.92, glow: 0.3, grain: 0.3 }), kit.mat("dark")];
  const runner = new Thing()
    .add(melted(0.03, ellipsoid(0, 0.2, 0, 0.062, 0.062, 0.12), capsule([0, 0.23, 0.08], [0, 0.34, 0.17], 0.03)), (_x, y, z) => ({ mat: y < 0.17 ? sand : plume, tone: fract((z + y) / 0.05) < 0.35 ? 0.7 : 1.15 }))
    .add(capsule([0, 0.21, -0.1], [0, 0.31, -0.42], 0.022), { mat: plume, tone: 0.8 })
    .add(sphere(0, 0.365, 0.19, 0.044), { mat: plume, tone: 1.1 })
    .add(together(...[0, 1, 2].map((i) => capsule([0, 0.4, 0.18 - i * 0.02], [0, 0.46 - i * 0.012, 0.13 - i * 0.034], 0.012))), dark)
    .add(pole([0, 0.36, 0.22], [0, 0.345, 0.34], 0.014, 0.006), dark)
    .add(together(...[-1, 1].map((s) => sphere(s * 0.036, 0.375, 0.21, 0.013))), black, { shadow: false })
    .add(together(...[-1, 1].map((s) => capsule([s * 0.028, 0.15, 0.03], [s * 0.03, 0.01, s * 0.05], 0.011))), dark);
  comes(scene, runner, [-1.1, 0.02, 1.68], { yaw: 1.3, size: 1.15, hops: [0.025, 0.3], from: [-2.3, 0.02, 1.6], to: [2.0, 0.02, 1.7], speed: 2.6, strolls: 8 });

  const dust = scene.burst({ at: [C[0] + 0.7, 0.08, C[2]], count: 90, mat: kit.mat("dust", { surface: "wall", gain: 0.9, grain: 0.1, soft: true }), r: 0.06, speed: 0.9, gravity: -0.06, seconds: 1.5, spread: 0.8, way: [1, 0.35, 0], wide: 0.12, light: [0.95, 0.7, 0.1, 0] });
  const howl = scene.burst({ at: [J[0] + 0.16, J[1] + 0.48, J[2] + 0.16], count: 14, mat: [kit.mat("note", { surface: "light", gain: 1.2, glow: 0.9, soft: true }), kit.mat("note pink", { surface: "bloom", gain: 1.2, glow: 0.9, soft: true })], r: 0.036, speed: 0.6, gravity: -0.12, seconds: 1.8, spread: 0.5, way: [0.5, 1, 0.5], light: [1, 1, 0, 0] });
  const yum = scene.burst({ at: [V[0] + 0.05, 0.62, V[2] + 0.8], count: 16, mat: [kit.mat("heart", { surface: "cloth", gain: 1.3, glow: 0.6, soft: true }), kit.mat("bloom")], r: 0.036, speed: 0.6, gravity: -0.1, seconds: 1.5, spread: 0.9, light: [1, 1, 0, 0] });
  const fumes = scene.burst({ at: [G[0] + 0.14, 0.3, G[2] + 0.08], count: 26, mat: [kit.mat("splash"), blue], r: 0.028, speed: 0.9, gravity: 2.2, seconds: 0.8, spread: 0.7 });
  scene.spot("Switch the neon signs", [T[0] - 0.05, 1.55, T[2]], 0.5, act.lamps(1));
  scene.spot("Drive the car away", [C[0], 0.3, C[2]], 0.55, act.go(car, 6, { move: [-2.35, 0, 0] }), act.burst(dust), act.burst(dust, 0.3), act.burst(dust, 0.6));
  scene.spot("Order a slice of pie", [V[0], 0.45, V[2] + 0.1], 0.32, act.go(waitress, 5, { move: [-0.12, -0.08, 0.7] }), act.hop(waitress, 0.4, 0.1, { after: 2.1 }), act.burst(yum, 2.2), act.burst(yum, 2.6));
  scene.spot("Howl with the coyote", [J[0], J[1] + 0.2, J[2]], 0.36, act.swing(coyote, 3.2, { turn: 0.42 }), act.burst(howl, 0.3), act.burst(howl, 1.1), act.burst(howl, 1.9));
  scene.spot("Roll the tumbleweed", Q, 0.24, act.go(weed, 8, { move: [-4.5, 0, -0.04], turn: 25 }), act.hop(weed, 0.8, 0.26, { after: 0.4 }), act.hop(weed, 0.8, 0.22, { after: 1.3 }), act.hop(weed, 0.7, 0.14, { after: 2.2 }));
  scene.spot("Fill up at the pump", [G[0], 0.45, G[2]], 0.28, act.swing(pump, 1.1, { turn: 0.07 }), act.burst(fumes, 0.1), act.burst(fumes, 0.5));
  scene.spot("Switch the diner lights", [P[0] + 0.62, 0.62, P[2] + 0.42], 0.42, act.lamps(0));
  return scene;
}

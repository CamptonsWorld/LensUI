import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, person } from "../extras";
import { Kit } from "../kit";
import { COLOURS, coral, octopus, seabed, seaway } from "../sea-floor";
import { act, Scene, Thing } from "../sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, tipped, together, uneven, unit, type Vec3 } from "../shapes";

export function kelpForest(): Scene {
  const scene = new Scene("kelp-forest", "Kelp forest", { ...COLOURS, grass: "#C2BE3E", roof: "#FF8A2E", wood: "#8A6350", bloom: "#D878E0" });
  scene.about = "Tall kelp sways over a stone arch where sea lions chase each other. A diver waits for a seahorse to hold still.";
  scene.words = "ocean sea underwater seaweed algae sea lion seal octopus seahorse turtle clam pearl hermit crab jellyfish garibaldi fish starfish urchin diver camera photo whale submarine bottle message";
  const kit = new Kit(scene, 1907);
  const { rnd } = kit;
  const sea = seaway(scene, kit);
  const [kelp, bulb, stone, algae, orange, white, black, teal, brown] = [
    kit.mat("kelp", { surface: "grass", gain: 0.9, glow: 0.3, grain: 0.2 }),
    kit.mat("bulb", { surface: "light", gain: 0.8, glow: 0.36, grain: 0.1 }),
    kit.mat("stone"),
    kit.mat("algae", { surface: "bloom", gain: 0.78, glow: 0.24, grain: 0.24 }),
    kit.mat("orange", { surface: "roof", gain: 1.06, glow: 0.42, grain: 0.06 }),
    sea.pale,
    kit.mat("black"),
    kit.mat("teal", { surface: "pine", gain: 1.3, glow: 0.46, grain: 0.1 }),
    kit.mat("brown", { surface: "wood", gain: 1.26, glow: 0.42, grain: 0.08 }),
  ];

  // ── the ground: a little higher at the back ──
  const ground = seabed(scene, kit, { hill: (x, z) => 0.16 * clamp((-0.7 - z) * 1.2, 0, 1) * clamp((5.2 - Math.abs(x)) * 1.2, 0, 1) * (1 + 0.6 * noise(x * 1.4, 1, z * 1.4)) });

  // ── kelp: a stem that sways, with a leaf and its bulb every hand's breadth ──
  const far = kit.mat("far", { surface: "pine", gain: 0.8, glow: 0.3, grain: 0.16 });
  const stalk = (h: number, leaf = kelp) => {
    const t = new Thing();
    const [turn, lean] = [rnd() * 6, kit.between(-0.12, 0.12)];
    const stem = (y: number): Vec3 => [lean * (y / h) ** 2 * h + 0.045 * Math.sin(y * 3 + turn), y, 0.035 * Math.cos(y * 2.6 + turn)];
    const sway = (y: number) => clamp((y / 2.4) ** 1.3, 0, 1);
    for (let y = 0; y < h; y += 0.017) t.disc({ at: stem(y), faces: [0, 0, 1], r: 0.0175, mat: leaf, tone: 0.62, moves: DISC.sway, start: sway(y) });
    for (let k = 0; 0.16 + k * 0.095 < h; k++) {
      const y = 0.16 + k * 0.095 + kit.between(-0.02, 0.02);
      if (rnd() < 0.12) continue;
      const side = k % 2 ? 1 : -1;
      const long = mix(0.31, 0.16, y / h) * kit.between(0.7, 1.25);
      const [ahead, droop] = [kit.between(-0.5, 0.7), kit.between(0.45, 1.05)];
      const [x0, y0, z0] = stem(y);
      const tone = mix(0.72, 1.16, y / 2.3) * kit.between(0.9, 1.1);
      t.disc({ at: [x0 + side * 0.028, y0, z0 + 0.02], faces: [0, 0.2, 1], r: 0.024, mat: leaf === kelp ? bulb : leaf, tone, moves: DISC.sway, start: sway(y) });
      for (let i = 1; i <= 13; i++) {
        const u = i / 13;
        const wide = 0.034 * Math.sin(Math.PI * Math.min(1, 0.14 + u * 0.86)) + 0.004;
        const at: Vec3 = [x0 + side * long * u, y0 + long * (0.62 * u - droop * u * u), z0 + 0.02 + ahead * long * u * 0.4];
        for (const across of wide > 0.02 ? [-1, 1] : [0]) t.disc({ at: [at[0], at[1] + across * wide * 0.52, at[2] + across * 0.006], faces: unit([side * 0.12, 0.5, 0.9]), r: wide * (across ? 0.66 : 1), mat: leaf, tone: tone * (across > 0 ? 1.08 : 0.88), moves: DISC.sway, start: sway(at[1]) });
      }
    }
    return t;
  };
  const FOREST: [number, number, number][] = [
    [-5.5, -1.0, 2.2], [-5.0, -0.2, 1.9], [-4.5, -1.3, 2.4], [-3.95, -0.7, 2.1], [-3.5, -1.55, 2.5], [-3.28, 0.2, 2.2], [-2.75, -1.6, 2.2], [-2.05, -1.65, 2.45], [-1.3, -1.6, 2.1], [-0.86, -1.7, 2.5],
    [0.16, -0.55, 2.35], [2.0, -1.7, 2.45], [2.5, -1.62, 2.1], [3.02, -1.5, 2.5], [3.42, 0.1, 2.25], [3.1, -0.75, 1.8], [3.9, -1.2, 2.3], [4.4, -0.4, 2.0], [4.9, -1.3, 2.4], [5.45, -0.5, 2.1],
  ];
  // Behind them the forest goes on, darker and bluer, with a clearing in the middle that lets the light in.
  for (let x = -5.6; x < 5.7; x += 0.4) scene.put(stalk(x > -0.8 && x < 1.7 ? kit.between(0.5, 1.0) : kit.between(1.7, 2.6), far), [x + kit.between(-0.12, 0.12), ground(x, -1.84), -1.84]);
  for (const [x, z, h] of FOREST) {
    scene.put(stalk(h), [x, ground(x, z), z]);
    scene.put(kit.boulder(kit.between(0.07, 0.12), Math.round(x * 10) + 90, { flat: 0.6, mat: "stone", moss: algae }), [x + 0.03, ground(x, z) - 0.02, z + 0.02]);
  }

  // ── the stone arch, grown over ──
  const A: Vec3 = [-2.0, 0, -0.3];
  const arch = uneven(melted(0.16, ellipsoid(A[0] - 0.66, 0.3, A[2], 0.4, 0.62, 0.38), ellipsoid(A[0] + 0.62, 0.26, A[2] + 0.02, 0.34, 0.56, 0.36), ellipsoid(A[0] - 0.04, 0.98, A[2], 0.84, 0.2, 0.32)), 0.07, 3.4, 5);
  scene.add(shape((x, y, z) => Math.max(arch.dist(x, y, z), -0.1 - y), arch.centre, arch.reach), (x, y, z, _nx, ny) => {
    if (ny > 0.35 && noise(x * 3.4, y * 3, z * 3.4) > -0.12) return { mat: noise(x * 5, 4, z * 5) > 0.16 ? orange : algae, tone: 0.92 + 0.16 * noise(x * 11, y * 11, z * 11) };
    return { mat: stone, tone: (fract((y + 0.12 * noise(x * 2, y, z * 2)) / 0.2) < 0.46 ? 1.4 : 1.1) + 0.16 * noise(x * 7, y * 7, z * 7) };
  });
  const pink = kit.mat("pink", { surface: "bloom", gain: 1.04, glow: 0.4, grain: 0.1 });
  for (const [x, y, z, kind, h, mat] of [
    [-2.62, 0.95, -0.12, "fan", 0.4, pink], [-1.72, 1.12, -0.2, "branches", 0.32, orange], [-2.2, 1.14, -0.14, "brain", 0.13, teal], [-1.16, 0.64, 0.06, "fan", 0.28, kelp],
    [-3.05, 0.0, 0.3, "branches", 0.34, orange], [-2.5, 0.0, 0.36, "brain", 0.16, pink], [-1.72, 0.0, 0.36, "fan", 0.24, teal], [2.95, 0.0, 0.36, "branches", 0.3, pink], [1.62, 0.0, -0.5, "brain", 0.2, orange], [2.2, 0.04, -0.7, "fan", 0.46, pink], [0.72, 0, 0.52, "brain", 0.08, teal], [-4.3, 0, 0.3, "fan", 0.4, pink], [4.2, 0, 0.35, "branches", 0.36, orange],
  ] as const) scene.put(coral(kit, kind, h, mat), [x, y, z], { yaw: rnd() * 0.6 });

  // ── five orange fish that swim through the arch and round it ──
  const shoal = scene.part({ pivot: [A[0] - 0.62, 0.86, A[2]], axis: unit([0.1, 1, 0.12]), turns: 1 });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3 * rnd();
    const r = 0.72 + 0.1 * rnd();
    scene.put(kit.fish(0.24, orange, orange, { deep: 0.62 }), [A[0] - 0.62 + r * Math.sin(a), 0.72 + 0.3 * rnd(), A[2] + r * Math.cos(a)], { yaw: a + Math.PI / 2, part: shoal });
  }

  // ── two sea lions, round and round the middle stalk ──
  const lion = (tone: number) =>
    new Thing()
      .add(melted(0.06, ellipsoid(0, 0, 0, 0.105, 0.105, 0.26), ellipsoid(0, 0.03, 0.2, 0.082, 0.088, 0.13), sphere(0, 0.075, 0.345, 0.075), ellipsoid(0, 0.055, 0.42, 0.036, 0.03, 0.04), ellipsoid(0, -0.01, -0.26, 0.045, 0.05, 0.14)), (_x, y, z) => ({ mat: brown, tone: (y < -0.03 && z > -0.2 ? 1.3 : 1) * tone }))
      .add(together(...[-1, 1].flatMap((s) => [tipped(ellipsoid(s * 0.17, -0.05, 0.08, 0.13, 0.017, 0.055), [s * 0.07, -0.05, 0.08], [0, 0, 1], -s * 0.5), tipped(ellipsoid(s * 0.05, 0, -0.42, 0.04, 0.014, 0.09), [0, 0, -0.36], [0, 1, 0], -s * 0.4)])), { mat: brown, tone: 0.76 * tone })
      .add(together(sphere(-0.045, 0.1, 0.39, 0.0175), sphere(0.045, 0.1, 0.39, 0.0175), sphere(0, 0.068, 0.462, 0.0155)), black, { shadow: false });
  const S: Vec3 = [0.16, 1.18, -0.5];
  const lions = scene.part({ pivot: S, axis: unit([0.16, 1, 0.1]), turns: 1, start: 0 });
  scene.put(lion(1), [S[0] + 0.56, S[1] + 0.05, S[2]], { yaw: 0, part: lions });
  scene.put(lion(1.24), [S[0] - 0.56, S[1] - 0.14, S[2]], { yaw: Math.PI, size: 0.82, part: lions });

  // ── an octopus on a rock, and the one he turns into ──
  const O: Vec3 = [-1.22, 0, 0.42];
  scene.put(kit.boulder(0.26, 31, { flat: 0.5, mat: "stone", moss: algae }), [O[0], -0.05, O[2]]);
  const cream = kit.mat("cream", { surface: "wall", gain: 0.94, glow: 0.46, grain: 0.05 });
  const violet = kit.mat("violet", { surface: "water", gain: 1.06, glow: 0.42, grain: 0.05 });
  const [before, after] = [scene.part({ pivot: O, move: [0, 0.008, 0], beats: 5 }), scene.part({ pivot: O, shown: [0, 0.56, 0] })];
  scene.put(octopus(kit, orange, white), [O[0], 0.1, O[2]], { part: before });
  scene.put(octopus(kit, violet, pink), [O[0], -0.46, O[2]], { part: after });
  const ink = burstOf(scene, { speed: 0.34, gravity: -0.05, seconds: 1.6 }, Array.from({ length: 90 }, () => {
    const [a, up] = [rnd() * Math.PI * 2, rnd() * 1.6 - 0.6];
    const way = unit([Math.cos(a), up, Math.sin(a) * 0.7 + 0.3]);
    return { at: [O[0] + way[0] * 0.14, 0.26 + way[1] * 0.12, O[2] + 0.12 + way[2] * 0.1] as Vec3, faces: way, r: kit.between(0.04, 0.075), mat: black, start: rnd() * 0.3, tone: kit.between(0.8, 1.8) };
  }));

  // ── a hermit crab whose shell is a teapot ──
  const H: Vec3 = [-0.12, 0, 0.44];
  scene.put(
    new Thing()
      .add(ellipsoid(0, 0.13, 0, 0.135, 0.125, 0.135), (_x, y, _z) => (Math.abs(y - 0.135) < 0.026 ? { mat: violet, tone: 1.0 } : { mat: cream, tone: 1.04 }))
      .add(together(cylinder(0, 0.245, 0, 0.07, 0.013, 0.008), sphere(0, 0.275, 0, 0.022)), { mat: violet, tone: 1 })
      .add(melted(0.01, pole([0.11, 0.1, 0], [0.18, 0.15, 0], 0.03, 0.022), pole([0.18, 0.15, 0], [0.205, 0.215, 0], 0.022, 0.017)), cream)
      .add(shape((x, y, z) => flat(flat(x + 0.145, y - 0.14) - 0.058, z) - 0.015, [-0.145, 0.14, 0], 0.08), cream),
    [H[0], 0.02, H[2] - 0.04],
    { yaw: 0.25 }
  );
  const hermit = scene.part({ pivot: H, move: [0.006, 0, 0.012], beats: 7 });
  scene.put(
    new Thing()
      .add(ellipsoid(0, 0.05, 0.02, 0.06, 0.04, 0.06), orange)
      .add(together(...[-1, 1].flatMap((s) => [-0.02, 0.03].map((z) => melted(0.008, pole([s * 0.04, 0.05, z + 0.03], [s * 0.11, 0.075, z + 0.06], 0.013), pole([s * 0.11, 0.075, z + 0.06], [s * 0.15, 0.0, z + 0.08], 0.013, 0.008))))), { mat: orange, tone: 0.86 })
      .add(together(...[-1, 1].map((s) => melted(0.01, pole([s * 0.04, 0.05, 0.06], [s * 0.075, 0.06, 0.13], 0.015), ellipsoid(s * 0.08, 0.075, 0.15, 0.03, 0.034, 0.028)))), { mat: orange, tone: 1.12 })
      .add(together(...[-1, 1].map((s) => pole([s * 0.022, 0.08, 0.06], [s * 0.03, 0.135, 0.07], 0.0085))), orange)
      .add(together(...[-1, 1].map((s) => sphere(s * 0.03, 0.142, 0.072, 0.0175))), black, { shadow: false }),
    [H[0] + 0.02, 0.0, H[2] + 0.1],
    { yaw: 0.1, part: hermit }
  );

  // ── a giant clam with a pearl ──
  const C: Vec3 = [1.16, 0.02, 0.2];
  const shell = (up: number) => shape((x, y, z) => {
    const a = Math.atan2(x, z + 0.2);
    const r = flat(x, z + 0.2);
    const rim = 0.4 * (1 - 0.32 * Math.abs(a) ** 1.7) + 0.02 * Math.cos(a * 11);
    const lift = 0.03 + 0.028 * Math.cos(a * 11) * clamp(r / 0.3, 0, 1);
    const dome = 0.17 * Math.sqrt(Math.max(0, 1 - (r / 0.42) ** 2)) + (up > 0 ? 0 : 0.02);
    const v = up * y - lift * up;
    return Math.max(r - rim, v - dome, -v - (up > 0 ? 0 : 0.0), Math.abs(a) - 1.9) * 0.62;
  }, [0, up * 0.06, 0], 0.44);
  const shellPaint = (x: number, z: number) => { const rib = Math.cos(Math.atan2(x, z + 0.2) * 11); return rib < -0.35 ? { mat: pink, tone: 0.86 } : { mat: cream, tone: 1 + 0.16 * rib }; };
  scene.put(new Thing().add(shape((x, y, z) => { const [a, r] = [Math.atan2(x, z + 0.2), flat(x, z + 0.2)]; const rim = 0.4 * (1 - 0.32 * Math.abs(a) ** 1.7) + 0.02 * Math.cos(a * 11); return Math.max(r - rim, Math.abs(y - 0.08 - 0.028 * Math.cos(a * 11) * clamp(r / 0.3, 0, 1) + 0.05 * (1 - r / 0.4)) - 0.05, Math.abs(a) - 1.9) * 0.62; }, [0, 0.08, 0], 0.44), (x, _y, z, _nx, ny) => (ny > 0.35 ? { mat: violet, tone: flat(x, z + 0.2) > 0.32 ? 1.15 : 0.8 } : shellPaint(x, z))), C, { yaw: -0.12 });
  const lid = scene.part({ pivot: [C[0], C[1] + 0.1, C[2] - 0.17], axis: [1, 0, 0] });
  scene.put(new Thing().add(shell(1), (x, _y, z, _nx, ny) => (ny < -0.2 ? { mat: violet, tone: 0.86 } : shellPaint(x, z))), [C[0], C[1] + 0.09, C[2]], { yaw: -0.12, part: lid });
  scene.add(sphere(C[0] + 0.01, C[1] + 0.165, C[2] + 0.02, 0.066), { mat: bulb, tone: 1.3 });
  const pops = scene.burst({ at: [C[0], 0.24, C[2] + 0.1], count: 46, mat: kit.mat("splash"), r: 0.026, speed: 0.75, gravity: -0.5, seconds: 2, spread: 0.7, wide: 0.12 });

  // ── a seahorse who holds on to the sea grass, and a diver with a camera ──
  const Q: Vec3 = [1.86, 0, 0.36];
  for (let i = 0; i < 26; i++) {
    const [x, z, h] = [Q[0] + kit.between(-0.26, 0.24), Q[2] + kit.between(-0.16, 0.14), kit.between(0.12, 0.26)];
    for (let y = 0; y < h; y += 0.02) scene.disc({ at: [x + 0.03 * Math.sin(y * 9 + i), y, z], faces: [0, 0.2, 1], r: 0.0145 * (1 - 0.5 * (y / h)), mat: teal, tone: 0.8 + 0.9 * y, moves: DISC.sway, start: clamp(y * 1.2, 0, 1) });
  }
  const TAIL = [[-0.045, 0.19], [-0.05, 0.12], [-0.02, 0.065], [0.04, 0.045], [0.095, 0.07], [0.11, 0.125], [0.075, 0.165], [0.035, 0.15], [0.035, 0.115]];
  const horse = scene.part({ pivot: [Q[0], 0.2, Q[2]], axis: [0, 0, 1], swing: 0.08, beats: 4 });
  scene.put(
    new Thing()
      .add(melted(0.03, ellipsoid(0.02, 0.36, 0, 0.1, 0.115, 0.075), pole([-0.02, 0.44, 0], [0.0, 0.52, 0], 0.058, 0.046), sphere(0.035, 0.55, 0, 0.066), pole([0.08, 0.53, 0], [0.19, 0.485, 0], 0.026, 0.023), sphere(0.195, 0.482, 0, 0.029), pole([-0.01, 0.28, 0], [-0.045, 0.19, 0], 0.056, 0.036)), (x, y) => ({ mat: bulb, tone: x > 0.05 && y < 0.45 ? 1.24 : fract(y / 0.052) < 0.32 && x < 0.08 ? 0.8 : 1.04 }))
      .add(together(...TAIL.slice(1).map(([x, y], i) => pole([TAIL[i][0], TAIL[i][1], 0], [x, y, 0], 0.036 - 0.003 * i, 0.033 - 0.003 * i))), { mat: bulb, tone: 0.92 })
      .add(together(...[[-0.01, 0.612], [0.03, 0.628], [0.07, 0.61]].map(([x, y]) => cone(x, y, 0, 0.022, 0.002, 0.032))), orange)
      .add(tipped(ellipsoid(-0.115, 0.38, 0, 0.055, 0.07, 0.013), [-0.09, 0.38, 0], [0, 0, 1], 0.2), { mat: orange, tone: 1.05 })
      .add(sphere(0.055, 0.562, 0.054, 0.019), black, { shadow: false }),
    [Q[0], 0.09, Q[2]],
    { part: horse, size: 1.16 }
  );
  const D: Vec3 = [2.74, 0.02, 0.34];
  const diver = scene.part({ pivot: [D[0], 0.3, D[2]], axis: [0, 0, 1], swing: 0.05, move: [0, 0.02, 0], beats: 3 });
  scene.put(
    new Thing()
      .with(person(kit, { coat: sea.red, legs: sea.red, skin: "sand", hat: "none" }), [0, 0, 0], 0, 1.3)
      .add(shape((x, y, z) => Math.max(sphere(0, 0.49, 0, 0.088).dist(x, y, z), z - 0.045), [0, 0.49, 0], 0.09), sea.red)
      .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.05, 0.02, 0.07, 0.042, 0.015, 0.12))), orange)
      .add(capsule([0, 0.2, -0.12], [0, 0.4, -0.12], 0.062), { mat: bulb, tone: 1.1 })
      .add(box(0, 0.49, 0.07, 0.066, 0.036, 0.025, 0.014), (x, y) => (Math.abs(x) > 0.053 || Math.abs(y - 0.49) > 0.026 ? orange : { mat: violet, tone: 1.3 }))
      .add(box(0, 0.34, 0.2, 0.075, 0.052, 0.04, 0.012), { mat: black, tone: 2.2 })
      .add(tipped(cylinder(0, 0.34, 0.255, 0.034, 0.024, 0.006), [0, 0.34, 0.255], [1, 0, 0], Math.PI / 2), { mat: violet, tone: 1.2 })
      .add(together(...[-1, 1].map((s) => capsule([s * 0.08, 0.35, 0.02], [s * 0.07, 0.32, 0.18], 0.028))), sea.red),
    D,
    { yaw: -0.95, part: diver }
  );
  scene.put(kit.bubbles(12, 0.03), [D[0] - 0.05, 0.56, D[2] + 0.06]);
  const flash = burstOf(scene, { speed: 0.5, gravity: 0, seconds: 0.55 }, Array.from({ length: 54 }, (_, i) => {
    const a = (Math.floor(i / 6) / 9) * Math.PI * 2;
    return { at: [D[0] - 0.24 + Math.cos(a) * 0.022 * (i % 6), 0.4 + Math.sin(a) * 0.022 * (i % 6), D[2] + 0.2] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.2] as Vec3, r: 0.034 - 0.003 * (i % 6), mat: i % 3 ? white : bulb, start: 0, light: [1, 1, 0.5, 0] as [number, number, number, number] };
  }));
  // The picture he takes, held up for everyone to see.
  const photo = scene.part({ away: true, pivot: [2.3, 1.08, 0.42], axis: [0, 0, 1] });
  const P: Vec3 = [2.3, 1.08, 0.42];
  scene.add(box(P[0], P[1], P[2], 0.2, 0.235, 0.012, 0.004), (x, y) => (Math.abs(x - P[0]) < 0.165 && y > P[1] - 0.145 && y < P[1] + 0.2 ? { mat: violet, tone: 0.86 } : { mat: white, tone: 1.08 }), { part: photo, shadow: false });
  const ICON = ["..##...", ".####..", ".##.###", ".##....", ".###...", "..###..", ".####..", ".###...", "..#....", "..#.#..", "..##..."];
  ICON.forEach((row, j) => [...row].forEach((c, i) => { if (c === "#") for (const [dx, dy] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) scene.disc({ at: [P[0] + (i - 3 + dx) * 0.0275, P[1] + 0.17 - (j + dy) * 0.0275, P[2] + 0.018], faces: [0, 0, 1], r: 0.0125, mat: bulb, moves: DISC.part + photo, light: [1, 1, 0, 0] }); }));

  // ── a turtle, two jellyfish and a bottle with a letter ──
  const T: Vec3 = [1.5, 1.24, -0.72];
  const turtle = scene.part({ pivot: [T[0], T[1], T[2]], axis: unit([0.12, 1, 0.16]), turns: 1 });
  scene.put(
    new Thing()
      .add(ellipsoid(0, 0.03, 0, 0.19, 0.095, 0.235), (x, y, z) => (y < 0.012 ? { mat: bulb, tone: 0.85 } : { mat: teal, tone: Math.abs(fract(x / 0.13 + 0.5) - 0.5) > 0.42 || Math.abs(fract(z / 0.14 + 0.5) - 0.5) > 0.42 ? 0.66 : 1.12 }))
      .add(melted(0.02, ellipsoid(0, 0.03, 0.3, 0.058, 0.052, 0.075), capsule([0, 0.02, 0.2], [0, 0.03, 0.28], 0.04)), { mat: kelp, tone: 1.2 })
      .add(together(...[-1, 1].flatMap((s) => [tipped(ellipsoid(s * 0.29, 0.01, 0.1, 0.165, 0.016, 0.06), [s * 0.14, 0.01, 0.1], [0, 1, 0], s * 0.5), tipped(ellipsoid(s * 0.18, 0, -0.2, 0.085, 0.014, 0.042), [s * 0.11, 0, -0.18], [0, 1, 0], s * 0.8)])), { mat: kelp, tone: 1.02 })
      .add(together(sphere(-0.044, 0.05, 0.33, 0.0145), sphere(0.044, 0.05, 0.33, 0.0145)), black, { shadow: false }),
    [T[0] + 0.62, T[1], T[2]],
    { yaw: 0, part: turtle, size: 1.15 }
  );
  const jelly = kit.mat("jelly", { surface: "bloom", gain: 1.12, glow: 0.92, group: 1, grain: 0.04, soft: true });
  const jellies = scene.part({ move: [0.03, 0.12, 0], beats: 2 });
  for (const [x, y, z, r] of [[-3.2, 1.72, -0.5, 0.17], [-2.86, 1.42, -0.8, 0.115], [3.12, 1.5, -0.2, 0.15]] as const) {
    scene.add(shape((X, Y, Z) => Math.max(sphere(x, y, z, r).dist(X, Y, Z), y - r * 0.12 - Y - 0.012 * Math.cos(Math.atan2(Z - z, X - x) * 8)), [x, y, z], r), (X, Y, Z) => ({ mat: jelly, tone: Y < y + r * 0.1 ? 0.78 : 0.94 + 0.2 * noise(X * 12, Y * 12, Z * 12) }), { part: jellies, shadow: false });
    for (let k = 0; k < 9; k++) for (let i = 0; i < 26; i++) {
      const [a, u] = [(k / 9) * Math.PI * 2, i / 26];
      scene.disc({ at: [x + Math.cos(a) * r * 0.62 + 0.03 * Math.sin(u * 8 + k), y - r * 0.1 - u * r * 2.6, z + Math.sin(a) * r * 0.62], faces: [0, 0, 1], r: 0.0165 * (1 - 0.5 * u), mat: jelly, moves: DISC.part + jellies, tone: 0.9 - 0.3 * u, light: [0.9, 0.5, 0, 1] });
    }
    scene.lamp([x, y - r * 0.3, z + 0.1], { reach: 0.75, power: 0.6, halo: r > 0.13 ? 0.3 : 0, group: 1, part: jellies });
  }
  const B: Vec3 = [0.42, 0.08, 0.5];
  const bottle = scene.part({ pivot: B, axis: [0, 0, 1] });
  scene.put(
    new Thing()
      .add(melted(0.02, capsule([0, 0, 0], [0, 0.13, 0], 0.052), pole([0, 0.15, 0], [0, 0.235, 0], 0.022)), (_x, y) => ({ mat: violet, tone: y > 0.2 ? 1.0 : 1.34 }))
      .add(box(0, 0.065, 0.045, 0.026, 0.055, 0.014, 0.004), white, { shadow: false })
      .add(cylinder(0, 0.25, 0, 0.022, 0.02, 0.004), brown),
    B,
    { part: bottle, size: 0.95 }
  );
  scene.put(kit.bubbles(8, 0.03), [-2.02, 0.02, -0.2]);
  scene.put(kit.bubbles(8, 0.04), [0.5, 0.02, -0.9]);

  // ── what can be touched ──
  scene.spot("Take the seahorse's picture", [2.4, 0.38, 0.38], 0.42, act.burst(flash, 0.2), act.hop(photo, 3.6, 0.12, { after: 0.5 }), act.swing(horse, 0.8, { turn: 0.2, after: 0.25 }));
  scene.spot("Open or shut the giant clam", [C[0], 0.16, C[2]], 0.34, act.flip(lid, 0.9, { turn: -0.85 }), act.burst(pops, 0.35));
  scene.spot("Let the octopus change colour", [O[0], 0.28, O[2]], 0.28, act.burst(ink), act.flip(before, 0.7, { move: [0, -0.56, 0], after: 0.45 }), act.flip(after, 0.7, { move: [0, 0.56, 0], after: 0.45 }));
  scene.spot("Knock on the hermit crab's teapot", [H[0], 0.14, H[2]], 0.24, act.go(hermit, 3.2, { move: [-0.02, 0.05, -0.2] }));
  scene.spot("Send the letter in the bottle", [B[0], 0.18, B[2]], 0.2, act.go(bottle, 7, { turn: 0.3, move: [0.1, 2.6, 0] }));
  scene.spot("Race the sea lions round", S, 0.62, act.spin(lions, 4.6, 2));
  scene.spot("Spin the turtle round", [T[0] + 0.5, T[1], T[2]], 0.42, act.spin(turtle, 3.6, 1));
  scene.spot("Whirl the fish through the arch", [A[0] - 0.1, 0.62, A[2] + 0.1], 0.62, act.spin(shoal, 4, 2));
  scene.spot("Switch the glowing jellyfish", [-3.1, 1.6, -0.6], 0.4, act.lamps(1));
  sea.calls([act.spin(lions, 5, 1, { after: sea.whaleAt(0.6) })], [act.go(hermit, 3.4, { move: [-0.02, 0.05, -0.2], after: sea.subAt(-0.9) }), act.swing(horse, 1.2, { turn: 0.25, after: sea.subAt(1.7) })]);
  return scene;
}

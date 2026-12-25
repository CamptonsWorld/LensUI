import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { leaper } from "../animals";
import { cloud, comes, lightning, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, type Vec3 } from "../shapes";

export function stormShip(): Scene {
  const scene = new Scene("storm-ship", "Ship in a storm", { rock: "#4A5468", grass: "#4F8C7A", wall: "#E9D9B6", roof: "#B5483A", wood: "#8A5634", water: "#1F6E86", light: "#FFC56A", pine: "#23465A", cloth: "#C43B3B", bloom: "#E89AA0", metal: "#6F7F92", snow: "#EAF6F6" });
  scene.about = "High waves, full sails, lightning in the sky and a cannon that still works.";
  scene.words = "ocean pirate pirates sailing galleon captain weather rain thunder kraken tentacles monster";
  scene.view = { yaw: 0.4, pitch: 0.26, distance: 17, target: [0, 1.05, 0] };
  scene.light = "dusk";
  scene.sky = skyLike("light-edge-of-night", { stops: ["#0A1626", "#1A3A4E", "#3A7078", "#A8C098", "#F2EBC0"] });
  scene.air.rain = 4.2;
  const kit = new Kit(scene, 337);
  const spray = kit.mat("rain drop", { surface: "snow", gain: 0.8, soft: true });
  const [wood, dark, sail, brass, iron, water, foam, red] = [kit.mat("wood"), kit.mat("dark"), kit.mat("wall", { gain: 1.3 }), kit.mat("brass"), kit.mat("iron"), kit.mat("water"), kit.mat("white"), kit.mat("cloth")];

  // ── the ship. Her bow is at +z; she lies side on, a little towards the eye ──
  const COURSE = -0.86;
  // What can leave her rocks with her until then: her flag and a life ring.
  const [ship, colours, lifeRing] = [0, 1, 2].map(() => scene.part({ pivot: [0, 0.1, 0], axis: [0.5, 0, 1], swing: 0.09, move: [0, 0.07, 0], beats: 4 }));
  const rocks = (seconds: number, turn: number) => [ship, colours, lifeRing].map((part) => act.swing(part, seconds, { turn }));
  const aboard = (x: number, y: number, z: number): Vec3 => [x * Math.cos(COURSE) + z * Math.sin(COURSE), y, z * Math.cos(COURSE) - x * Math.sin(COURSE)];
  const L = 1.5;
  const beam = (z: number) => (z > L ? 0.05 - 0.5 * (z - L) : 0.05 + 0.39 * (z > 0 ? 1 - (z / L) ** 2.6 : 1 - 0.22 * (z / L) ** 2));
  /** Where the hull stands in the water: nobody sees the sea there. */
  const under = (x: number, z: number) => {
    const [across, along] = [x * Math.cos(COURSE) - z * Math.sin(COURSE), x * Math.sin(COURSE) + z * Math.cos(COURSE)];
    return Math.abs(along) < L - 0.25 && Math.abs(across) < beam(along) - 0.16;
  };

  // ── the sea: great slow waves in a round piece of water ──
  const wave = (x: number, z: number) => 0.3 * Math.sin(z * 1.5 + 0.5 * x + 0.4) + 0.14 * Math.sin(x * 2.4 - z * 1.1 + 1) + 0.07 * noise(x * 2.2, 3, z * 2.2);
  const depth = (x: number, y: number, z: number, _nx = 0, ny = 0) => ny > 0.5 ? null : ({ mat: water, tone: 0.92 - 0.6 * clamp((wave(x, z) - y) / 1, 0, 1) + 0.06 * noise(x * 3, y * 8, z * 3) });
  scene.add(
    shape((x, y, z) => Math.max((y - wave(x, z)) * 0.75, flat(x, z) - 2.95, (wave(x, z) - 0.32 - y) * 0.75), [0, 0, 0], 3.05),
    (x, y, z, _nx, ny) => {
      if (ny < -0.2) return null;
      if (ny < 0.35 && flat(x, z) > 2.85) return depth(x, y, z);
      if (under(x, z)) return null;
      const h = wave(x, z);
      const crest = h + 0.12 * noise(x * 5, 7, z * 5);
      if (crest > 0.36) return { mat: foam, tone: 0.86 };
      return { mat: water, tone: 0.86 + 0.95 * clamp(h + 0.25, 0, 0.6) + 0.12 * noise(x * 2, 1, z * 5) + (Math.abs(noise(x * 2.6, 4, z * 2.6)) < 0.045 ? 0.5 : 0) };
    },
    { moves: DISC.wave, shadow: false }
  );
  // Further down it is still.
  scene.add(shape((x, y, z) => Math.max((y - wave(x, z) + 0.22) * 0.75, flat(x, z) - 2.93, -1.02 - 0.08 * noise(x * 2, 1, z * 2) - y), [0, -0.5, 0], 3.05), depth, { shadow: false });
  scene.air.wave = 0.06;

  // ── hull, deck, cannons, captain ──
  const rail = (z: number) => 0.5 + 0.2 * Math.max(0, z / L) ** 2 + (z < -0.72 ? 0.34 : z < -0.62 ? 3.4 * (-0.62 - z) : 0) + (z > 0.86 ? 0.13 : 0);
  const deck = (z: number) => rail(z) - 0.1;
  const hull = shape(
    (x, y, z) => {
      const low = clamp((0.35 - y) / 0.8, 0, 1);
      const wide = beam(z / (1 - 0.12 * low)) * (1 - 0.62 * low ** 1.8);
      const outer = Math.max((Math.abs(x) - wide) * 0.8, -0.42 - y, y - rail(z), -L - z);
      // Solid at the very bow, where she is too narrow to stand in.
      const inner = Math.max((Math.abs(x) - beam(z) + 0.06) * 0.8, deck(z) - y, z - 1.12);
      return Math.max(outer, -inner) * 0.85;
    },
    [0, 0.2, 0],
    1.75
  );
  const vessel = new Thing();
  vessel.add(hull, (x, y, z, nx, ny) => {
    if (ny > 0.6 && y < rail(z) - 0.05) return { mat: wood, tone: fract(x / 0.085) < 0.14 ? 0.62 : 1.05 + 0.1 * noise(x * 4, 1, z * 2) };
    const strake = rail(z) - y;
    if (strake < 0.045) return brass;
    if (strake > 0.15 && strake < 0.22) return red;
    const port = strake > 0.24 && strake < 0.36 && z > -0.95 && z < 0.75 && fract((z + 2) / 0.34) > 0.62 && Math.abs(nx) > 0.5;
    if (port) return { mat: kit.mat("black"), tone: 1 };
    return { mat: strake > 0.42 ? dark : wood, tone: fract(y / 0.075) < 0.16 ? 0.62 : 0.88 + 0.08 * noise(x * 4, y * 14, z * 2) };
  });
  // Cannons in their ports, on both sides.
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) vessel.add(pole([side * 0.36, 0.2, -0.62 + i * 0.34], [side * (beam(-0.62 + i * 0.34) + 0.11), 0.21, -0.62 + i * 0.34], 0.03, 0.036), iron);
  // Lit windows and lanterns at the stern.
  vessel.add(box(0, 0.52, -1.51, 0.27, 0.085, 0.02, 0.005), (x) => (fract((x + 1) / 0.108) < 0.16 ? brass : kit.mat("lit")), { shadow: false });
  vessel.add(box(0, 0.3, -1.51, 0.22, 0.06, 0.02, 0.005), (x) => (fract((x + 1) / 0.108) < 0.16 ? brass : kit.mat("lit")), { shadow: false });
  vessel.add(together(pole([0, 0.84, -1.45], [0, 1.06, -1.52], 0.014), cylinder(0, 1.05, -1.52, 0.05, 0.01)), brass).add(sphere(0, 1.13, -1.52, 0.062), kit.mat("lit"), { shadow: false });
  vessel.lamp([0, 1.13, -1.52], { reach: 1.15, power: 1.3, halo: 0.55 }).lamp([0, 0.45, -1.85], { reach: 0.7, power: 0.9 });
  // The bowsprit and her figurehead.
  vessel.add(pole([0, 0.68, 1.2], [0, 1.0, 2.0], 0.034, 0.018), wood).add(melted(0.04, ellipsoid(0, 0.52, 1.5, 0.05, 0.1, 0.06), sphere(0, 0.66, 1.54, 0.042)), brass);
  // The wheel and the captain.
  vessel.add(tipped(ring(0, 1.02, -0.82, 0.095, 0.014), [0, 1.02, -0.82], [1, 0, 0], Math.PI / 2), wood);
  vessel.add(together(pole([0, 0.74, -0.8], [0, 1.02, -0.8], 0.02), ...[0, 1, 2, 3].map((i) => pole([Math.cos(i * 0.785) * 0.12, 1.02 + Math.sin(i * 0.785) * 0.12, -0.82], [-Math.cos(i * 0.785) * 0.12, 1.02 - Math.sin(i * 0.785) * 0.12, -0.82], 0.008))), wood);
  vessel.with(person(kit, { coat: "cloth", legs: "dark", hat: "cap", hatMat: "dark", wave: true }), [0.03, 0.75, -1.02], 0.1, 0.95);
  vessel.with(person(kit, { coat: "white", legs: "dark", hat: "none" }), [0.16, 0.42, 0.5], 1.2, 0.85);
  vessel.with(kit.barrel(0.2), [-0.2, 0.42, 0.15]).with(kit.barrel(0.17), [-0.24, 0.42, 0.36]).with(kit.crate(0.18), [0.18, 0.41, -0.42], 0.3);
  scene.put(vessel, [0, 0.06, 0], { yaw: COURSE, part: ship });

  // ── masts, sails full of wind, ropes, a black flag ──
  const rig = new Thing();
  const BRACE = 0.72;
  const masts: [number, number, number][] = [[-0.95, 2.35, 0.75], [-0.05, 3.0, 1], [0.85, 2.6, 0.85]];
  for (const [z, top, size] of masts) {
    rig.add(pole([0, 0.2, z], [0, top, z], 0.042, 0.02), wood);
    const yards = new Thing();
    const sails: [number, number, number][] = [[0.95, 0.62, 0.58], [1.68, 0.5, 0.46], [2.28, 0.34, 0.32]];
    for (const [i, [y, w, h]] of sails.entries()) {
      const at = 0.35 + (y - 0.35) * (top / 3.0);
      const [W, H] = [w * size, h * size];
      if (at + H > top + 0.12) continue;
      yards.add(pole([-W * 1.1, at + H * 0.98, 0.03], [W * 1.1, at + H * 0.98, 0.03], 0.018), wood);
      // Bellied forward, narrower at the top.
      const belly = (x: number, Y: number) => 0.2 * size * (1 - (x / W) ** 2) * Math.sin(Math.PI * clamp((Y - at + H) / (2 * H), 0, 1)) ** 0.8;
      yards.add(
        shape((x, Y, Z) => Math.max(Math.abs(Z - 0.05 - belly(x, Y)) - 0.026, Math.abs(x) - W * (1.02 - 0.12 * ((Y - at + H) / (2 * H))), Math.abs(Y - at) - H + 0.05 * (1 - (x / W) ** 2) * (Y < at ? 1 : 0)) * 0.75, [0, at, 0.12], Math.hypot(W, H) + 0.2),
        (x, Y) => {
          if (i === 1 && z > -0.5 && z < 0.5) {
            const [u, v] = [x / W, (Y - at) / H];
            const skull = flat(u, (v - 0.12) * 0.9) < 0.3 || (Math.abs(u) < 0.17 && v < -0.08 && v > -0.36);
            const eyes = flat(Math.abs(u) - 0.12, v - 0.12) < 0.085 || (Math.abs(u) < 0.03 && v < -0.05 && v > -0.12);
            if (skull && !eyes) return { mat: kit.mat("black"), tone: 1.2 };
          }
          return { mat: sail, tone: (fract((x + 5) / 0.15) < 0.1 ? 0.8 : 0.96) + 0.05 * noise(x * 4, Y * 4, 1) };
        },
        { shadow: i === 1 }
      );
    }
    rig.with(yards, [0, 0, z], BRACE);
    for (const side of [-1, 1]) for (const back of [0.12, 0.26]) rig.add(pole([side * 0.4, 0.5, z - back], [0, top * 0.92, z], 0.008), dark);
  }
  rig.add(shape((x, y, z) => Math.max(Math.abs(x) - 0.026, (y - 0.98) * 0.45 - (2.0 - z) * 0.9, 0.72 * (z - 0.9) - (y - 0.78) * 0.9, y - 2.3, 0.9 - z) * 0.6, [0, 1.5, 1.4], 0.95), { mat: sail, tone: 0.92 });
  rig.add(pole([0, 1.0, 1.98], [0, 2.52, 0.86], 0.008), dark).add(cylinder(0, 2.42, -0.05, 0.11, 0.07, 0.01), (_x, y) => ({ mat: wood, tone: fract(y / 0.05) < 0.3 ? 0.7 : 1 }));
  scene.put(rig, [0, 0.06, 0], { yaw: COURSE, part: ship });
  for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) for (const f of [-1, 1]) scene.disc({ at: [0.06 + i * 0.036, 3.04 - j * 0.034 - 0.02 * Math.sin(i * 0.8), 0.03 * Math.sin(i * 0.9)], faces: [-0.3 * Math.cos(i * 0.9), 0.1, f], r: 0.026, mat: kit.mat("black"), part: colours, tone: 1.2 });

  // ── what else is out here: rocks, a broken mast, tentacles ──
  for (const [x, z, r] of [[-2.3, 1.05, 0.3], [-1.95, 1.62, 0.19], [2.15, -1.3, 0.34]]) {
    scene.put(kit.boulder(r, x * 5, { flat: 1.35 }), [x, wave(x, z) - 0.02, z]);
    kit.surf([x, z], r * 1.05, wave(x, z), 46);
  }
  const arm = (x: number, z: number, h: number, bend: number, start: number, waits: boolean) => {
    const base: Vec3 = [x, wave(x, z), z];
    const part = scene.part({ pivot: base, axis: [bend, 0, 1], swing: waits ? 0 : 0.14, beats: waits ? 0 : 5, start, ...(waits ? { shown: [0, h * 0.8, 0] as Vec3, near: { reach: 0.7, at: [x, wave(x, z) + 0.1, z] as Vec3, move: [0, h * 0.34, 0] as Vec3, stays: 1 } } : { near: { reach: 0.6, at: [x, wave(x, z) + h * 0.5, z] as Vec3, turn: -0.34 * bend } }) });
    const skin = kit.mat("kraken", { surface: "bloom", gain: 0.72, grain: 0.12 });
    const t = new Thing();
    let from: Vec3 = [0, -0.25, 0];
    for (let i = 1; i <= 11; i++) {
      const u = i / 11;
      const to: Vec3 = [bend * 0.62 * Math.sin(u * 3.2) * h * u, -0.25 + h * (u - 0.22 * u ** 4), 0.18 * Math.sin(u * 5) * u];
      t.add(capsule(from, to, 0.115 * (1 - u) + 0.02), { mat: skin, tone: i & 1 ? 0.95 : 1.1 });
      if (i < 10) t.add(sphere(to[0] - bend * 0.02, to[1], to[2] + 0.1 * (1 - u) + 0.015, 0.03 * (1 - u) + 0.012), foam, { shadow: false });
      from = to;
    }
    scene.put(t, [base[0], base[1] - (waits ? h * 0.8 : 0), base[2]], { part });
    kit.surf([x, z], 0.16, wave(x, z), 24);
    return part;
  };
  arm(2.05, 0.95, 1.15, 1, 0, false);
  arm(2.25, 0.2, 0.75, -1, 0.4, false);
  const lurks = [arm(0.15, 1.75, 1.12, 1, 0, true), arm(1.05, 1.95, 0.9, -1, 0, true)];

  // ── a sailor overboard, flying fish, a black cloud over the rock ──
  const OVER: Vec3 = [-0.42, wave(-0.42, 1.62) - 0.2, 1.62];
  const sailor = scene.part({ pivot: [OVER[0], OVER[1] + 0.2, OVER[2]], axis: [0, 0, 1], swing: 0.12, move: [0, 0.045, 0], beats: 6 });
  scene.put(person(kit, { coat: "white", legs: "dark", hat: "none", wave: true }), OVER, { yaw: 0.3, size: 1.05, part: sailor, looks: 0.8 });
  kit.surf([OVER[0], OVER[2]], 0.12, wave(OVER[0], OVER[2]) - 0.02, 26);
  const HUNG = aboard(beam(0.42) + 0.05, 0.5, 0.42);
  const hoop = tipped(ring(0, 0, 0, 0.088, 0.034), [0, 0, 0], [0, 0, 1], Math.PI / 2);
  scene.put(new Thing().add(hoop, (_x, y, z) => (Math.abs(y) > Math.abs(z) ? red : foam)), HUNG, { yaw: COURSE, size: 1.15, part: lifeRing });
  const silver = kit.mat("flying fish", { surface: "light", gain: 1.05, grain: 0.05, glow: 0.25 });
  const flyers = [0, 1, 2].map((i) => {
    const [x, z] = [-0.85 + i * 0.5, 2.26 - 0.12 * i];
    const fish = kit.fish(0.44, silver, silver).add(together(...[-1, 1].map((s) => tipped(ellipsoid(s * 0.12, 0.03, 0.02, 0.12, 0.012, 0.05), [0, 0.03, 0], [0, 0, 1], s * 0.35))), foam);
    return leaper(scene, fish, [x, wave(x, z) - 0.06, z], 0.48);
  });
  const CLOUD: Vec3 = [2.0, 2.62, -1.2];
  kit.mat("cloud", { surface: "metal", gain: 0.85, grain: 0.08, soft: true });
  // It comes over whatever somebody points at, and its lightning with it.
  const thunder = comes(scene, cloud(kit, 1.25, 3), CLOUD, { turns: false, rocks: 0, bobs: 0.03, beats: 2, from: [-2.3, 2.3, CLOUD[2]], to: [2.3, 3.2, CLOUD[2]], speed: 1.3, strolls: 34 });

  // ── rain, spray ──
  for (let i = 0; i < 420; i++) {
    const [x, z] = [kit.between(-2.8, 2.8), kit.between(-2.8, 2.8)];
    if (flat(x, z) > 2.85) continue;
    const start = kit.rnd();
    scene.disc({ at: [x, wave(x, z), z], faces: [0, 1, 0], r: 0.008, mat: spray, moves: DISC.rain, start, light: [0.7, 0.4, 0, 0] });
    if (i % 3 === 0) scene.disc({ at: [x, wave(x, z) + 0.05, z], faces: [0, 1, 0], r: 0.045, mat: spray, moves: DISC.ripple, start, light: [0.8, 0.5, 0, 0] });
  }
  for (let i = 0; i < 60; i++) {
    const u = kit.between(0, 1);
    scene.disc({ at: aboard((kit.rnd() < 0.5 ? -1 : 1) * (beam(1.4 - u * 1.2) + 0.05), wave(0, 0) + 0.12, 1.45 - u * 1.2), faces: [0, 1, 0], r: kit.between(0.025, 0.05), mat: kit.mat("foam"), moves: DISC.wave });
  }

  const muzzle = aboard(beam(0.06) + 0.14, 0.28, 0.06);
  const away = aboard(1, 0.12, 0);
  const target = aboard(2.05, 0, 0.1);
  const flash = kit.mat("flash", { surface: "light", gain: 1.15, glow: 1, soft: true });
  const bang = scene.burst({ at: muzzle, count: 70, mat: [flash, kit.mat("roof")], r: 0.045, speed: 2.2, gravity: 0.4, seconds: 0.7, spread: 0.45, way: away, wide: 0.03, light: [1, 1, 0, 0] });
  const smoke = scene.burst({ at: muzzle, count: 80, mat: kit.mat("smoke"), r: 0.085, speed: 1.05, gravity: -0.18, seconds: 2.6, spread: 0.6, way: away, wide: 0.05 });
  const hit = scene.burst({ at: [target[0], wave(target[0], target[2]), target[2]], count: 110, mat: [foam, kit.mat("splash")], r: 0.045, speed: 2.4, gravity: 3.6, seconds: 1.5, spread: 0.35, wide: 0.08 });
  const rise = scene.burst({ at: [0.6, wave(0.6, 1.85), 1.85], count: 110, mat: [foam, kit.mat("splash")], r: 0.045, speed: 1.8, gravity: 3.4, seconds: 1.4, spread: 0.8, wide: 0.3 });
  scene.spot("Fire the cannon", muzzle, 0.5, act.burst(bang), act.burst(smoke, 0.05), ...rocks(1.8, 0.09), act.burst(hit, 0.75));
  scene.spot("Wake what is below", [0.6, 0.1, 1.85], 0.6, act.burst(rise), ...lurks.map((part, i) => act.go(part, 6, { move: [0, 0.98 - i * 0.2, 0], turn: 0.18, after: i * 0.3 })));
  scene.spot("Rock the ship", [0, 1.7, 0], 0.75, ...rocks(3.2, 0.24));
  scene.spot("Switch the lanterns", aboard(0, 0.95, -1.5), 0.32, act.lamps(0));

  const bolts = [[2.15, 0.35, -1.25], [1.5, 0.1, -1.7]].map((to, i) => lightning(kit, [CLOUD[0] - 0.25 * i, CLOUD[1] + 0.02, CLOUD[2] + 0.1], to as Vec3, { seed: 3 + i * 5 }));
  const drops = scene.burst({ at: [-0.42, wave(-0.42, 2.2) + 0.02, 2.2], count: 130, mat: [foam, kit.mat("splash")], r: 0.034, speed: 1.3, gravity: 3, seconds: 1.1, spread: 0.6, wide: 0.5 });
  const thrown = 5.2;
  for (const b of bolts) scene.bursts[b].with = { who: thunder.who, at: CLOUD };
  scene.spot("Call down the lightning", { who: thunder.who, at: CLOUD }, 0.55, act.swing(thunder.part, 1.6, { move: [0.1, 0, 0] }), act.burst(bolts[0], 0.3), act.burst(bolts[1], 1.1), act.burst(bolts[0], 2));
  scene.spot("Throw the sailor a ring", [OVER[0], OVER[1] + 0.3, OVER[2]], 0.32, act.go(lifeRing, thrown, { move: [OVER[0] - HUNG[0], OVER[1] + 0.26 - HUNG[1], OVER[2] + 0.06 - HUNG[2]] }), act.bow(lifeRing, thrown * 0.38, [0, 0.55, 0]), act.bow(lifeRing, thrown * 0.38, [0, 0.55, 0], thrown * 0.62), act.hop(sailor, 0.7, 0.16, { after: 1.7 }), act.hop(sailor, 0.7, 0.16, { after: 2.4 }));
  scene.spot("Make the flying fish leap", [-0.42, 0.1, 2.25], 0.42, ...flyers.flatMap((part, i) => [act.spin(part, 1.7, 1, { after: i * 0.28 }), act.spin(part, 1.7, 1, { after: 2 + i * 0.28 })]), act.burst(drops, 0.5), act.burst(drops, 1.4), act.burst(drops, 2.5), act.burst(drops, 3.4));
  scene.spot("Raise or lower the black flag", [0.22, 2.98, 0], 0.3, act.flip(colours, 1.4, { move: [0, -0.95, 0] }));
  return scene;
}

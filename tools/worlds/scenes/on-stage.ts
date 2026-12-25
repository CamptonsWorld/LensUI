import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, unit, type Vec3 } from "../shapes";

export function onStage(): Scene {
  const scene = new Scene("on-stage", "On stage", { rock: "#4A3A58", grass: "#5AD08A", wall: "#F2D8D8", roof: "#F2903A", wood: "#7A4636", water: "#3FC0F0", light: "#FFD98A", pine: "#2A2A56", cloth: "#E22E5A", bloom: "#FF7FC4", metal: "#8A84A8", snow: "#FFF4FA" });
  scene.about = "A band in the lights, a crowd in front of it, and buttons for confetti and fire.";
  scene.words = "concert rock music festival gig singer show";
  scene.view = { yaw: 0.36, pitch: 0.34, distance: 17, target: [0, 0.75, 0] };
  scene.lampColour = "#FF9EC0";
  scene.sky = skyLike("nature-stage-curtain", { stops: ["#0E0212", "#3A0A30", "#8E1A56", "#E85A92", "#FFD6E4"], brightness: 0.8 });
  const kit = new Kit(scene, 1601);
  const [black, iron, metal, white, red, wood, gold, blue, pink, skin] = [kit.mat("black"), kit.mat("iron"), kit.mat("metal"), kit.mat("white"), kit.mat("cloth"), kit.mat("wood"), kit.mat("brass"), kit.mat("water"), kit.mat("bloom"), kit.mat("skin", { surface: "wall", gain: 0.92, grain: 0.04 })];
  const glow = (name: string, surface: "water" | "bloom" | "light" | "grass") => kit.mat(`lit ${name}`, { surface, gain: 1.15, glow: 0.95, group: 0, grain: 0 });
  const [litBlue, litPink, litGold] = [glow("blue", "water"), glow("pink", "bloom"), glow("gold", "light")];

  // ── the hall: a floor, a stage of black boards with a row of lamps along its edge ──
  const [W, D] = [2.6, 2.05];
  const S = 0.42;
  const front = (x: number) => 0.42 + 0.22 * Math.cos((x / W) * 1.6);
  scene.add(box(0, -0.17, 0, W, 0.17, D, 0.01), (x, y, z, _nx, ny) => (ny > 0.5 ? { mat: kit.mat("rock"), tone: 0.8 + 0.12 * noise(x * 3, 1, z * 3) } : { mat: kit.mat("rock"), tone: fract(y / 0.09) < 0.16 ? 0.5 : 0.75 }));
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - W + 0.1, y - S, -y, z - front(x), -D + 0.08 - z) * 0.9, [0, S / 2, -0.7], 2.95), (x, y, z, _nx, ny) => {
    if (ny > 0.5) return z > front(x) - 0.055 ? { mat: metal, tone: 1.1 } : { mat: wood, tone: fract((x + 9) / 0.13) < 0.12 ? 0.42 : 0.62 + 0.12 * shadeOf(Math.floor((x + 9) / 0.13)) };
    if (y > S - 0.06) return metal;
    const bulb = Math.abs(fract((x + 9) / 0.2) - 0.5) < 0.2 && Math.abs(y - 0.25) < 0.045;
    return bulb ? (Math.floor((x + 9) / 0.2) % 2 ? litPink : litBlue) : { mat: black, tone: 0.9 };
  });
  // The screen behind the band: a sun of rays in two colours.
  const back = -D + 0.14;
  const art = (x: number, y: number): Paint => {
    const [u, v] = [x, y - 1.15];
    const r = flat(u, v);
    if (Math.abs(x) > 1.44 || y < 0.62 || y > 2.02) return { mat: black, tone: 0.9 };
    if (r < 0.3) return Math.abs(r - 0.24) < 0.03 ? litPink : litGold;
    return fract((Math.atan2(v, u) / 6.2832) * 14 + r * 0.25) < 0.5 ? { mat: litPink, tone: 0.62 } : { mat: kit.mat("pine"), tone: 0.8 };
  };
  scene.add(box(0, 1.25, back, 1.52, 0.84, 0.045, 0.01), (x, y, _z, _nx, _ny, nz) => (nz > 0.5 ? art(x, y) : black));

  // ── the frame that carries the lamps ──
  const T = 2.35;
  const lattice = (from: Vec3, to: Vec3, n: number, flatTop: boolean) => {
    const t = new Thing();
    const off = 0.075;
    const lift = (p: Vec3, a: number, b: number): Vec3 => (flatTop ? [p[0], p[1] + a * off, p[2] + b * off] : [p[0] + a * off, p[1], p[2] + b * off]);
    for (const a of [-1, 1]) for (const b of [-1, 1]) t.add(pole(lift(from, a, b), lift(to, a, b), 0.018), metal);
    for (let i = 0; i < n; i++) {
      const p = (u: number) => [0, 1, 2].map((k) => from[k] + (to[k] - from[k]) * u) as Vec3;
      t.add(pole(lift(p(i / n), i & 1 ? 1 : -1, 1), lift(p((i + 1) / n), i & 1 ? -1 : 1, 1), 0.012), { mat: metal, tone: 0.85 });
    }
    return t;
  };
  const Z = 0.1;
  for (const x of [-W + 0.28, W - 0.28]) scene.put(lattice([x, 0, Z], [x, T, Z], 12, false));
  scene.put(lattice([-W + 0.2, T, Z], [W - 0.2, T, Z], 22, true));
  const beams = [[-1.55, 0.3, -0.5], [-0.55, 0.14, 0.4], [0.55, -0.14, -0.4], [1.55, -0.3, 0.5]].map(([x, tilt, swing], i) => {
    const at: Vec3 = [x, T - 0.14, Z];
    // Its light looks for the pointer.
    const front = unit([Math.sin(tilt), -Math.cos(tilt), -0.19]);
    const part = scene.part({ pivot: at, axis: [0, 0, 1], swing: 0.24, beats: 2, start: swing * 3, watch: { front, most: 0.75 } });
    // Pointing down and back onto the stage.
    const turn = (s: Vec3): Vec3 => { const [c, n] = [Math.cos(tilt), Math.sin(tilt)]; return [s[0] * c - s[1] * n, s[0] * n + s[1] * c, s[2]]; };
    const lamp = new Thing().add(tipped(cylinder(0, -0.05, 0, 0.07, 0.09, 0.015), [0, 0, 0], [0, 0, 1], tilt), iron).add(tipped(cylinder(0, -0.15, 0, 0.056, 0.014), [0, 0, 0], [0, 0, 1], tilt), [litPink, litGold, litGold, litBlue][i], { shadow: false });
    const mat = kit.mat(`beam ${i % 2}`, { surface: i % 2 ? "light" : i ? "water" : "bloom", gain: 1, glow: 1, group: 0, soft: true });
    for (let k = 0; k < 330; k++) {
      const far = Math.pow(fract(0.5 + k * 0.7548777), 0.72);
      const out = (0.05 + 0.24 * far) * Math.sqrt((k + 0.5) / 330);
      const p = turn([Math.cos(k * 2.399963) * out, -0.16 - far * 1.65, Math.sin(k * 2.399963) * out - 0.32 * far]);
      for (const side of [-1, 1]) lamp.disc({ at: p, faces: [side * 0.6, 0.35, 1], r: 0.015 * (1.15 - 0.45 * far), mat, light: [1, 1, 1, 0] });
    }
    scene.put(lamp, at, { part });
    return part;
  });
  scene.lamp([-0.9, 1.35, 0.35], { reach: 1.8, power: 1.15, halo: 0.4 });
  scene.lamp([0.9, 1.35, 0.35], { reach: 1.8, power: 1.15, halo: 0.4 });
  scene.lamp([0, 1.0, 0.75], { reach: 1.7, power: 0.9 });
  scene.lamp([0, 0.6, 1.25], { reach: 1.5, power: 0.6 });

  // ── speakers in towers ──
  const speaker = (h: number): Thing => new Thing().add(box(0, h / 2, 0, 0.24, h / 2, 0.17, 0.012), (x, y, _z, _nx, _ny, nz) => { if (nz < 0.5) return { mat: black, tone: 0.95 }; const v = fract(y / 0.34) - 0.5; const r = flat(x, v * 0.34); return r < 0.045 ? metal : Math.abs(r - 0.135) < 0.014 ? { mat: metal, tone: 0.8 } : r < 0.135 ? { mat: iron, tone: 0.8 } : { mat: black, tone: 1.1 }; });
  for (const s of [-1, 1]) scene.put(speaker(1.02), [s * 1.98, S, -0.72], { yaw: -s * 0.25 });
  for (const s of [-1, 1]) scene.put(speaker(0.34), [s * 1.2, S, -1.35], { yaw: -s * 0.1, size: 1.1 });

  // ── the band. Everybody is a part that moves to the beat ──
  const rocker = (o: { top: Paint; legs: Paint; hair: Paint; long?: boolean; arms: [Vec3, Vec3, Vec3][] }): Thing => {
    const t = new Thing()
      .add(together(capsule([-0.055, 0.03, 0], [-0.045, 0.26, 0], 0.036), capsule([0.055, 0.03, 0.03], [0.045, 0.26, 0], 0.036)), o.legs)
      .add(melted(0.03, box(0, 0.35, 0, 0.075, 0.1, 0.045, 0.03), sphere(0, 0.45, 0, 0.05)), o.top)
      .add(sphere(0, 0.555, 0.01, 0.068), skin)
      .add(o.long ? melted(0.03, ellipsoid(0, 0.585, -0.015, 0.08, 0.06, 0.075), ellipsoid(0, 0.5, -0.05, 0.075, 0.1, 0.04)) : melted(0.02, ellipsoid(0, 0.595, -0.008, 0.074, 0.05, 0.072), cone(0, 0.66, 0.01, 0.03, 0.005, 0.03)), o.hair);
    for (const [a, b, c] of o.arms) t.add(capsule(a, b, 0.024), o.top).add(capsule(b, c, 0.021), skin);
    return t;
  };
  const guitar = (body: number, long = 0.42): Thing => new Thing().add(melted(0.03, tipped(cylinder(0, 0, 0, 0.09, 0.022, 0.01), [0, 0, 0], [1, 0, 0], Math.PI / 2), tipped(cylinder(0.09, 0.01, 0, 0.068, 0.022, 0.01), [0.09, 0.01, 0], [1, 0, 0], Math.PI / 2)), (x, y, z) => (z > 0.015 && flat(x - 0.03, y) < 0.035 ? black : { mat: body, tone: 1.1 })).add(together(box(0.09 + long / 2, 0.012, 0.005, long / 2, 0.016, 0.012), box(0.1 + long, 0.014, 0.004, 0.045, 0.028, 0.012, 0.008)), { mat: wood, tone: 1.2 });
  const place = (at: Vec3, t: Thing, yaw: number, move: Vec3, beats: number, start = 0, size = 1.15) => {
    const part = scene.part({ pivot: at, axis: [0, 0, 1], move, swing: 0.05, beats, start });
    scene.put(t, at, { yaw, size, part, looks: 0.45 });
    return part;
  };
  const singer = place([0.02, S, 0.22], rocker({ top: red, legs: black, hair: gold, long: true, arms: [[[-0.09, 0.44, 0], [-0.13, 0.36, 0.09], [-0.03, 0.44, 0.13]], [[0.09, 0.44, 0], [0.2, 0.52, 0.03], [0.24, 0.68, 0.05]]] }), 0.1, [0, 0.02, 0], 10);
  scene.add(together(cylinder(0.0, S + 0.012, 0.4, 0.09, 0.012, 0.005), pole([0, S, 0.4], [0, S + 0.5, 0.38], 0.012), ellipsoid(0, S + 0.54, 0.35, 0.026, 0.026, 0.036)), iron);
  const lead = place([-0.98, S, 0.02], rocker({ top: black, legs: blue, hair: { mat: wood, tone: 0.7 }, long: true, arms: [[[-0.09, 0.44, 0], [-0.14, 0.34, 0.07], [-0.04, 0.3, 0.12]], [[0.09, 0.44, 0], [0.19, 0.37, 0.09], [0.26, 0.42, 0.12]]] }).with(leanGuitar(guitar(red)), [-0.03, 0.3, 0.11]), 0.25, [0.02, 0.03, 0], 10, 1);
  const bass = place([1.0, S, 0.0], rocker({ top: kit.mat("leaf"), legs: black, hair: pink, arms: [[[-0.09, 0.44, 0], [-0.14, 0.34, 0.07], [-0.04, 0.3, 0.12]], [[0.09, 0.44, 0], [0.19, 0.37, 0.09], [0.28, 0.42, 0.12]]] }).with(leanGuitar(guitar(gold, 0.5)), [-0.03, 0.3, 0.11]), -0.2, [-0.02, 0.025, 0], 10, 2.4);
  function leanGuitar(t: Thing): Thing {
    const out = new Thing();
    for (const { shape: s, paint } of t.solids) out.add(tipped(s, [0, 0, 0], [0, 0, 1], 0.3), typeof paint === "function" ? (x, y, z, ...n) => paint(x * Math.cos(0.3) + y * Math.sin(0.3), -x * Math.sin(0.3) + y * Math.cos(0.3), z, ...n) : paint);
    return out;
  }
  // Drums on a round platform.
  const R: Vec3 = [0.05, S, -1.12];
  scene.add(cylinder(R[0], S + 0.1, R[2], 0.68, 0.1, 0.01), (x, y, z, _nx, ny) => (ny > 0.5 ? { mat: wood, tone: 0.7 } : fract((Math.atan2(z - R[2], x) / 6.2832) * 30) < 0.4 && Math.abs(y - S - 0.1) < 0.045 ? litGold : black));
  const up = S + 0.2;
  const drummer = place([R[0], up + 0.16, R[2] - 0.32], new Thing().add(melted(0.03, box(0, 0.12, 0, 0.075, 0.1, 0.045, 0.03), sphere(0, 0.21, 0, 0.05)), white).add(sphere(0, 0.32, 0.01, 0.068), skin).add(melted(0.02, ellipsoid(0, 0.36, -0.008, 0.076, 0.05, 0.074)), black).add(together(capsule([-0.09, 0.2, 0], [-0.17, 0.2, 0.12], 0.024), capsule([0.09, 0.2, 0], [0.17, 0.2, 0.12], 0.024)), white), 0, [0, 0.015, 0], 10, 0.5);
  const sticks = [-1, 1].map((s) => {
    const at: Vec3 = [R[0] + s * 0.2, up + 0.39, R[2] - 0.18];
    const part = scene.part({ pivot: at, axis: [1, 0, 0], swing: 0.32, beats: 16, start: s > 0 ? Math.PI : 0 });
    scene.add(pole(at, [at[0] - s * 0.02, at[1] + 0.03, at[2] + 0.26], 0.013), { mat: wood, tone: 1.5 }, { part });
    return part;
  });
  const drum = (x: number, y: number, z: number, r: number, h: number) => scene.add(cylinder(x, y, z, r, h, 0.01), (_x, Y, _z, _nx, ny) => (ny > 0.5 ? { mat: white, tone: 1 } : Math.abs(Y - y) > h * 0.7 ? metal : { mat: red, tone: 1 }));
  scene.add(tipped(cylinder(R[0], up + 0.21, R[2] + 0.2, 0.21, 0.11, 0.01), [R[0], up + 0.21, R[2] + 0.2], [1, 0, 0], Math.PI / 2), (x, y, _z, _nx, _ny, nz) => { const r = flat(x - R[0], y - up - 0.21); return nz > 0.5 ? (r > 0.18 ? metal : fract((Math.atan2(y - up - 0.21, x - R[0]) / 6.2832) * 5 + r * 1.5) < 0.42 ? red : white) : { mat: red, tone: 0.95 }; });
  drum(R[0] - 0.16, up + 0.45, R[2] + 0.12, 0.095, 0.06);
  drum(R[0] + 0.12, up + 0.45, R[2] + 0.12, 0.095, 0.06);
  drum(R[0] + 0.4, up + 0.26, R[2] - 0.02, 0.13, 0.12);
  drum(R[0] - 0.36, up + 0.3, R[2] - 0.08, 0.11, 0.05);
  const cymbals = [[-0.5, 0.62, 0.16, 0.24], [0.48, 0.66, 0.14, -0.24]].map(([x, y, z, tilt]) => {
    const at: Vec3 = [R[0] + x, up + y, R[2] + z];
    const part = scene.part({ pivot: at, axis: [0, 0, 1], swing: 0.05, beats: 10 });
    scene.add(tipped(cone(at[0], at[1], at[2], 0.17, 0.02, 0.015), at, [0.4, 0, 1], tilt), { mat: gold, tone: 1.5 }, { part });
    scene.add(pole([at[0], up, at[2]], at, 0.011), metal);
    return part;
  });

  // ── the crowd: four rows of heads with their hands up, dark against the stage ──
  const rows = [0.92, 1.2, 1.5, 1.8];
  const crowd = rows.slice(0, 3).map((z, i) => scene.part({ pivot: [0, 0, z], move: [0, 0.03, 0], beats: 10, start: i * 2, near: { reach: 1.5, at: [0, 0.35, z], move: [0, 0.09, 0] } }));
  rows.forEach((z, row) => {
    for (let i = 0; i < 12; i++) {
      const x = -2.32 + i * 0.42 + 0.12 * (shadeOf(i, row) - 0.5) + (row & 1) * 0.2;
      if (Math.abs(x) > W - 0.12) continue;
      const tone = 0.7 + 0.5 * shadeOf(i, row + 5);
      const coat = [kit.mat("pine"), iron, red, blue, kit.mat("leaf"), wood][Math.floor(shadeOf(i, row + 9) * 6)];
      const arms = shadeOf(i, row + 2);
      const t = new Thing()
        .add(melted(0.04, capsule([0, 0.02, 0], [0, 0.24, 0], 0.075), ellipsoid(0, 0.27, 0, 0.095, 0.05, 0.05)), { mat: coat, tone })
        .add(sphere(0, 0.38, 0, 0.064), (_x, y, zz) => (y > 0.375 || zz > -0.02 ? { mat: shadeOf(i, row) > 0.6 ? gold : wood, tone: 0.7 } : skin));
      if (arms > 0.3) t.add(together(capsule([-0.085, 0.29, 0], [-0.13, 0.52, -0.03], 0.021), ...(arms > 0.6 ? [capsule([0.085, 0.29, 0], [0.12, 0.53, -0.03], 0.021)] : [])), (_x, y) => (y > 0.38 ? skin : { mat: coat, tone }));
      if (shadeOf(i, row + 20) > 0.8) t.disc({ at: [-0.13, 0.57, -0.04], faces: [0, 0.3, 1], r: 0.026, mat: litBlue, light: [1, 1, 1, 0] }).disc({ at: [-0.13, 0.57, -0.04], faces: [0, 0.3, -1], r: 0.026, mat: litBlue, light: [1, 1, 1, 0] });
      scene.put(t, [x, 0, z], { yaw: 0.2 * (shadeOf(i, row + 3) - 0.5), size: 0.92 + 0.14 * shadeOf(i, row + 4), part: crowd[Math.min(row, 2)] });
    }
  });

  // ── a ball that the crowd throws on, hand to hand, to where somebody points ──
  const BALL: Vec3 = [0.5, 0.86, 1.35];
  const thrown = scene.follower({ home: BALL, from: [-1.95, 0.86, 1.35], to: [1.95, 0.86, 1.42], speed: 1.15, strolls: 6 });
  const ball = scene.part({ pivot: BALL, axis: [0.12, 0.2, -1], move: [0, 0.14, 0], beats: 13, with: { who: thrown, rolls: 2.4 } });
  const bright = [kit.mat("ball pink", { surface: "bloom", gain: 0.95, glow: 0.62, grain: 0 }), kit.mat("ball white", { surface: "snow", gain: 0.95, glow: 0.62, grain: 0 }), kit.mat("ball gold", { surface: "light", gain: 0.9, glow: 0.62, grain: 0 })];
  scene.add(sphere(...BALL, 0.17), (x, y, z) => { const [u, v, w] = [x - BALL[0], y - BALL[1], z - BALL[2]]; return flat(u, v) < 0.045 && w > 0 ? bright[1] : bright[Math.floor(((Math.atan2(v, u) + Math.PI) / 6.2832) * 6) % 3]; }, { part: ball, shadow: false });

  const paper = scene.burst({ at: [0, 2.2, 0.75], count: 330, mat: [pink, gold, blue, white, kit.mat("leaf"), red], r: 0.036, speed: 0.85, gravity: 0.62, seconds: 3, spread: 2.6, up: 0.15, wide: 1.5 });
  const fire = [-1.5, 1.5].map((x) => scene.burst({ at: [x, S + 0.05, front(x) - 0.1], count: 130, mat: [kit.mat("ember", { group: undefined }), kit.mat("fire", { group: undefined })], r: 0.062, speed: 2.1, gravity: 1.1, seconds: 1.0, spread: 0.12, wide: 0.05, light: [1, 1, 0, 0] }));
  const solo = scene.burst({ at: [-0.85, S + 0.45, 0.2], count: 54, mat: [kit.mat("note", { surface: "light", gain: 1.2, glow: 0.95, soft: true }), kit.mat("note pink", { surface: "bloom", gain: 1.2, glow: 0.95, soft: true })], r: 0.036, speed: 1.25, gravity: 0, seconds: 1.6, spread: 0.9, way: [0.2, 1, 0.5], wide: 0.09, light: [1, 1, 0, 0] });
  const crash = scene.burst({ at: [R[0], up + 0.55, R[2] + 0.1], count: 80, mat: [kit.mat("note", { surface: "light" }), white], r: 0.026, speed: 1.3, gravity: 1.2, seconds: 0.9, ball: true, wide: 0.24, light: [1, 1, 0, 0] });
  scene.spot("Hit the drums", [R[0], up + 0.35, R[2] + 0.1], 0.52, act.burst(crash, 0.08), act.burst(crash, 0.7), ...cymbals.map((c, i) => act.swing(c, 1.7, { turn: i ? -0.4 : 0.4, after: 0.08 })), act.hop(drummer, 0.6, 0.12), ...sticks.map((s, i) => act.swing(s, 1.2, { turn: -0.7, after: i * 0.12 })));
  scene.spot("Play a guitar solo", [-0.95, S + 0.38, 0.1], 0.36, act.hop(lead, 0.9, 0.42), act.swing(lead, 3, { turn: 0.24, after: 0.9 }), act.burst(solo), act.burst(solo, 0.7), act.burst(solo, 1.4));
  scene.spot("Make the crowd jump", [0.4, 0.4, 1.5], 0.62, ...crowd.map((c, i) => act.hop(c, 0.55, 0.24, { after: i * 0.12 })), ...crowd.map((c, i) => act.hop(c, 0.55, 0.24, { after: 0.7 + i * 0.12 })), act.hop(singer, 0.6, 0.3), act.hop(bass, 0.6, 0.25, { after: 0.2 }));
  scene.spot("Fire the confetti", [0, T, Z], 0.5, act.burst(paper), act.burst(paper, 0.5));
  scene.spot("Shoot the flames up", [-1.5, S + 0.1, front(-1.5) - 0.1], 0.3, ...fire.map((f) => act.burst(f)), ...fire.map((f) => act.burst(f, 0.6)));
  scene.spot("Switch the spotlights", [1.55, T - 0.12, Z], 0.42, act.lamps(0), ...beams.map((b, i) => act.swing(b, 3, { turn: i % 2 ? 0.4 : -0.4 })));
  scene.add(ring(0, S + 0.012, 0.26, 0.42, 0.012), { mat: litPink, tone: 0.7 }, { shadow: false });
  return scene;
}

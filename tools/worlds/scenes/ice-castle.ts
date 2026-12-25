import { beast, burstOf, crystal, leaning, onRails, person, ringOf } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, step, tipped, together, without, type Shape, type Vec3 } from "../shapes";

/** How far from the middle of a six-sided tower, with a flat side to the front. */
const six = (x: number, z: number) => Math.max(Math.abs(z), Math.abs(z) * 0.5 + Math.abs(x) * 0.866);

export function iceCastle(): Scene {
  const scene = new Scene("ice-castle", "Ice castle", { rock: "#6C80B4", grass: "#7CF5C0", wall: "#BFE6FF", roof: "#4FB4F2", wood: "#D97B3C", water: "#2F6FE0", light: "#FFD98A", pine: "#1F5E86", cloth: "#F0466E", bloom: "#B89CFF", metal: "#8D9CBC", snow: "#F4FAFF" });
  scene.about = "Huskies pull a sleigh round a castle of ice to your pointer, and a yeti peeks out of the snow.";
  scene.words = "castle palace ice snow winter frozen crystal yeti husky dogs sleigh fox knight aurora northern lights waterfall swan fantasy";
  scene.view = { yaw: 0.3, pitch: 0.3, distance: 17, target: [0, 0.86, 0] };
  scene.light = "night";
  scene.lampColour = "#FFDCA4";
  scene.headroom = 0.2;
  scene.sky = skyLike("glass-ice-flutes", { stops: ["#060A24", "#12205A", "#1F5A94", "#4FC8B4", "#C8FFE4"] });
  const kit = new Kit(scene, 907);
  const [snow, white, ice, blue, violet, rock, dark, gold, red, steel, wood, black] = [kit.mat("snow", { gain: 1.24, glow: 0.64 }), kit.mat("white", { gain: 1.2, glow: 0.8 }), kit.mat("ice", { surface: "wall", gain: 1.1, glow: 0.62 }), kit.mat("blue ice", { surface: "roof", gain: 1.1, glow: 0.56 }), kit.mat("violet ice", { surface: "bloom", gain: 1.05, glow: 0.56 }), kit.mat("rock", { glow: 0.24 }), kit.mat("dark"), kit.mat("brass", { glow: 0.4 }), kit.mat("cloth", { glow: 0.4 }), kit.mat("metal", { glow: 0.4 }), kit.mat("wood", { glow: 0.24 }), kit.mat("black")];
  const deep = kit.mat("deep ice", { surface: "water", gain: 1.0, glow: 0.4 });
  const lit = kit.mat("lit");
  kit.mat("pine", { gain: 1.3, glow: 0.42 });
  const skin = kit.mat("skin", { surface: "light", gain: 0.95, glow: 0.5 });

  // ── a floe with a track for the sleigh round the castle ──
  const [CZ, RING] = [-0.15, 1.52];
  const outline = (x: number, z: number) => {
    const a = Math.atan2(z, x);
    return flat(x / 1.32, z) - (1.98 + 0.08 * Math.sin(a * 3 + 0.6) + 0.05 * Math.sin(a * 8 + 2) + 0.03 * Math.sin(a * 15));
  };
  const onTrack = (x: number, z: number) => Math.abs(flat(x, z - CZ) - RING);
  const ground = (x: number, z: number) => 0.05 * noise(x * 1.4, 1, z * 1.4) * step(0.16, 0.5, onTrack(x, z));
  scene.add(
    shape((x, y, z) => {
      const rim = outline(x, z);
      return Math.max((y - ground(x, z)) * 0.8, (rim + 0.05 * noise(x * 4, y * 5, z * 4)) * 0.75, (-0.6 - 0.42 * clamp(-rim / 1.8, 0, 1) - 0.18 * noise(x * 3.4, 2, z * 3.4) - y) * 0.6);
    }, [0, -0.4, 0], 3),
    (x, y, z, _nx, ny) => {
      if (ny > 0.45 && y > -0.12) return onTrack(x, z) < 0.15 ? { mat: ice, tone: 0.92 + 0.08 * noise(x * 9, 0, z * 9) - (onTrack(x, z) > 0.115 ? 0.16 : 0) } : { mat: snow, tone: 1 + 0.1 * noise(x * 3, 0, z * 3) };
      if (y > -0.1 - 0.05 * noise(x * 6, 1, z * 6)) return { mat: snow, tone: 0.88 };
      const vein = noise(x * 5, y * 1.6, z * 5);
      return { mat: vein > 0.3 ? ice : vein > -0.25 ? blue : deep, tone: 1.02 + 0.22 * noise(x * 9, y * 3, z * 9) + 0.25 * y };
    }
  );

  // ── the castle: six-sided towers with tall roofs ──
  const pane = (x: number, y: number, z: number, cx: number, cz: number, r: number, rows: number[]) => {
    // Every other side has a tall window with a point.
    const side = Math.round(Math.atan2(x - cx, z - cz) / 1.0472);
    const a = side * 1.0472;
    const across = (x - cx) * Math.cos(a) - (z - cz) * Math.sin(a);
    return rows.some((y0) => y > y0 && y < y0 + 0.17 - Math.abs(across) * 1.6 && Math.abs(across) < Math.min(0.04, r * 0.28)) && side % 3 !== 2;
  };
  const tower = (cx: number, cz: number, r: number, top: number, spire: number, roof: number, rows: number[], from = -0.05) => {
    const wide = (y: number) => r * (1.06 - 0.1 * clamp(y / top, 0, 1)) + (y > top - 0.12 ? 0.045 : 0) + (y < from + 0.12 ? 0.02 : 0);
    const notch = (x: number, z: number) => { const a = Math.atan2(x - cx, z - cz) / 1.0472; return Math.abs(fract(a * 2) - 0.5) < 0.22; };
    scene.add(shape((x, y, z) => Math.max(six(x - cx, z - cz) - wide(y), y - top + (y > top - 0.07 && notch(x, z) ? 0.06 : 0), from - y) * 0.85, [cx, (top + from) / 2, cz], flat((top - from) / 2, r * 1.4)), (x, y, z, _nx, ny) => {
      if (ny > 0.6) return { mat: snow, tone: 1 };
      if (pane(x, y, z, cx, cz, r, rows)) return { mat: lit, tone: 1.1 };
      if (y > top - 0.14 && y < top - 0.105) return { mat: blue, tone: 0.9 };
      return { mat: ice, tone: 0.9 + 0.2 * clamp(y / top, 0, 1) + 0.1 * noise(x * 7, y * 3, z * 7) - (fract(y / 0.15) < 0.12 ? 0.1 : 0) };
    });
    scene.add(shape((x, y, z) => { const t = clamp((y - top + 0.05) / spire, 0, 1); return Math.max(six(x - cx, z - cz) - (r * 0.98) * (1 - t) ** 1.22 - 0.012, top - 0.05 - y, y - top - spire) * 0.8; }, [cx, top + spire / 2, cz], flat(spire / 2 + 0.05, r)), (x, y, z) => ({ mat: noise(x * 6, y * 4, z * 6) > 0.42 || y > top + spire * 0.86 ? snow : roof, tone: 0.95 + 0.25 * clamp((y - top) / spire, 0, 1) }));
    scene.add(sphere(cx, top + spire + 0.02, cz, 0.032), gold, { shadow: false });
  };
  scene.add(shape((x, y, z) => Math.max(flat(x, z - CZ) - 1.14 + (y > 0.09 ? 0.09 : 0) - 0.04 * noise(x * 3, 1, z * 3), y - 0.17, -0.1 - y) * 0.8, [0, 0, CZ], 1.3), (x, _y, z, _nx, ny) => (ny > 0.6 ? { mat: snow, tone: 0.92 + 0.08 * noise(x * 5, 1, z * 5) } : { mat: blue, tone: 0.95 }));
  tower(0, -0.3, 0.37, 1.52, 0.86, blue, [0.86, 1.16]);
  tower(-0.36, -0.1, 0.12, 1.7, 0.48, violet, [1.38], 1.02);
  tower(0.37, -0.36, 0.12, 1.84, 0.5, violet, [1.5], 1.08);
  tower(-0.72, -0.62, 0.19, 1.36, 0.66, violet, [0.9]);
  tower(0.74, -0.66, 0.19, 1.24, 0.62, blue, [0.8]);
  tower(-0.74, 0.28, 0.21, 0.98, 0.6, blue, [0.34, 0.6]);
  tower(0.74, 0.28, 0.21, 1.08, 0.64, violet, [0.36, 0.68]);
  const battlement = (x: number, y: number, z: number) => (fract((Math.abs(x) + Math.abs(z)) / 0.13) < 0.42 ? y - 0.56 : y - 0.63);
  scene.add(together(
    shape((x, y, z) => Math.max(Math.abs(x) - 0.74, Math.abs(z - 0.3) - 0.07, battlement(x, y, 0), -y) * 0.8, [0, 0.3, 0.3], 0.85),
    ...[-1, 1].map((s) => shape((x, y, z) => Math.max(Math.abs(x - s * 0.74) - 0.07, Math.abs(z + 0.18) - 0.46, battlement(0, y, z), -y) * 0.8, [s * 0.74, 0.3, -0.18], 0.62))
  ), (x, y, z, _nx, ny) => (ny > 0.6 ? { mat: snow, tone: 1 } : { mat: ice, tone: 0.86 + 0.2 * y + 0.09 * noise(x * 6, y * 4, z * 6) - (fract(y / 0.15) < 0.12 ? 0.1 : 0) }));

  // ── the gatehouse: doors with a hall behind them, and a snowflake over them that turns ──
  const GZ = 0.5;
  const arch = (x: number, y: number) => Math.max(Math.abs(x) - 0.19, y - 0.66 + Math.abs(x) * 1.0);
  const roofLine = (x: number) => 1.4 - Math.abs(x) * 1.05;
  scene.add(shape((x, y, z) => Math.max(Math.max(Math.abs(x) - 0.31, Math.abs(z - GZ + 0.16) - 0.18, y - roofLine(x), -y), -Math.max(arch(x, y), 0.17 - y, GZ - 0.24 - z)) * 0.7, [0, 0.66, GZ - 0.16], 0.82), (x, y, z, _nx, ny, nz) => {
    if (z < GZ - 0.05 && arch(x, y) < 0.02) return { mat: nz > 0.6 ? kit.mat("hall", { surface: "light", gain: 1, glow: 0.7, group: 0 }) : gold, tone: 0.95 };
    if (ny > 0.35) return { mat: snow, tone: 1 };
    const rim = arch(x, y);
    if (nz > 0.6 && rim < 0.045) return { mat: gold, tone: 1.05 };
    if (nz > 0.6 && flat(x, y - 0.93) < 0.25) return { mat: flat(x, y - 0.93) > 0.222 ? gold : deep, tone: 0.8 };
    if (nz > 0.6 && y > roofLine(x) - 0.09) return { mat: blue, tone: 1.1 };
    return { mat: ice, tone: 0.98 + 0.1 * noise(x * 6, y * 4, z * 6) - (fract(y / 0.15) < 0.12 ? 0.08 : 0) };
  });
  // A throne in the hall.
  scene.add(together(box(0, 0.24, GZ - 0.17, 0.075, 0.07, 0.035, 0.01), box(0, 0.36, GZ - 0.2, 0.07, 0.13, 0.02, 0.01), cone(-0.055, 0.52, GZ - 0.2, 0.018, 0.004, 0.05), cone(0.055, 0.52, GZ - 0.2, 0.018, 0.004, 0.05), cone(0, 0.54, GZ - 0.2, 0.02, 0.004, 0.06)), { mat: deep, tone: 0.95 }, { shadow: false });
  scene.lamp([0, 0.4, GZ - 0.02], { reach: 0.9, power: 1.5, halo: 0.35 });
  const doors = [-1, 1].map((s) => {
    const door = scene.part({ pivot: [s * 0.185, 0.3, GZ - 0.02], axis: [0, 1, 0], near: { reach: 0.3, turn: s * 0.5, stays: 0.8, at: [0, 0.38, GZ] } });
    scene.add(shape((x, y, z) => Math.max(arch(x, y) + 0.008, 0.006 - s * x, 0.175 - y, Math.abs(z - GZ + 0.02) - 0.02), [s * 0.09, 0.4, GZ], 0.32), (x, y) => (flat(Math.abs(x) - 0.035, y - 0.36) < 0.022 ? { mat: gold, tone: 1.2 } : { mat: deep, tone: 0.92 + (fract(Math.abs(x) / 0.055) < 0.25 ? 0.25 : 0) + (Math.abs(y - 0.25) < 0.014 || Math.abs(y - 0.48) < 0.014 ? 0.3 : 0) }), { part: door });
    return door;
  });
  const flakeAt: Vec3 = [0, 0.93, GZ + 0.045];
  const flake = scene.part({ pivot: flakeAt, axis: [0, 0, 1], turns: 4, near: { reach: 0.3, wakes: true } });
  scene.add(together(...[0, 1, 2, 3, 4, 5].flatMap((i) => {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    const to = (r: number, off = 0): Vec3 => [flakeAt[0] + Math.cos(a) * r - Math.sin(a) * off, flakeAt[1] + Math.sin(a) * r + Math.cos(a) * off, flakeAt[2]];
    return [pole(to(0), to(0.2), 0.018), pole(to(0.115), to(0.17, 0.055), 0.016), pole(to(0.115), to(0.17, -0.055), 0.016)];
  }), sphere(...flakeAt, 0.03)), { mat: white, tone: 1.25 }, { part: flake, shadow: false });
  const glitter = scene.burst({ at: flakeAt, count: 34, mat: [white, blue, violet], r: 0.022, speed: 0.75, gravity: 0.3, seconds: 2.2, ball: true, wide: 0.18, light: [1, 1, 0, 0] });
  // Steps down to the snow, and a lamp of ice on each side.
  const lantern = kit.mat("lantern", { surface: "light", gain: 1.05, glow: 0.8, group: 0 });
  scene.add(together(box(0, 0.09, GZ + 0.12, 0.26, 0.08, 0.1, 0.01), box(0, 0.05, GZ + 0.28, 0.32, 0.05, 0.1, 0.01), box(0, 0.02, GZ + 0.42, 0.38, 0.03, 0.09, 0.01)), (_x, _y, _z, _nx, ny) => (ny > 0.6 ? { mat: white, tone: 0.98 } : { mat: blue, tone: 1.05 }));
  for (const s of [-1, 1]) {
    scene.add(together(cylinder(s * 0.48, 0.12, GZ + 0.36, 0.05, 0.14), box(s * 0.48, 0.27, GZ + 0.36, 0.07, 0.022, 0.07, 0.005), cone(s * 0.48, 0.5, GZ + 0.36, 0.075, 0.008, 0.05)), { mat: blue, tone: 1.1 });
    scene.add(sphere(s * 0.48, 0.365, GZ + 0.36, 0.058), lantern, { shadow: false });
    scene.lamp([s * 0.48, 0.38, GZ + 0.42], { reach: 0.8, power: 1.1, halo: 0.3 });
  }

  // ── a crown of crystals behind the castle ──
  for (const [x, z, h, r, lean, mat] of [[-1.0, -0.86, 1.3, 0.12, 0.5, blue], [-0.62, -1.0, 1.9, 0.14, 0.3, deep], [-0.2, -1.06, 2.25, 0.15, 0.1, violet], [0.25, -1.06, 2.35, 0.15, -0.1, deep], [0.66, -1.0, 2.0, 0.14, -0.3, blue], [1.02, -0.86, 1.4, 0.12, -0.5, violet]] as const) scene.put(leaning(crystal(kit, h, r, mat), [0, 0, 1], lean), [x, 0, z]);

  // ── huskies and a sleigh, built along the track they run on ──
  const START = -0.62;
  const slate = kit.mat("slate", { surface: "metal", gain: 0.62, glow: 0.12 });
  const husky = (coat: number) => beast(kit, { coat: "metal", snout: "white", long: 0.088, legs: 0.095, thick: 0.02, wide: 0.048, deep: 0.045, ears: "up", tail: "bushy", neck: [0.02, 0.06], paint: (_x, y, z) => ({ mat: z < -0.13 || (z > 0.055 && y > 0.08 && y < 0.15) ? white : coat, tone: 1 }) });
  const AHEAD = [0, 0.4, 0.8, 1.36];
  const TEAM = 1.18;
  const team = onRails(scene, ringOf([0, 0, CZ], RING), { speed: 3, starts: (START + 0.9) * RING, ring: true, onward: true, hidden: [2.9, 8.7] }, AHEAD.slice(1).map((gap) => gap * TEAM));
  const sleigh = new Thing()
    .add(together(...[-1, 1].flatMap((s) => [pole([s * 0.075, 0.018, -0.24], [s * 0.075, 0.018, 0.2], 0.016), pole([s * 0.075, 0.018, 0.2], [s * 0.075, 0.09, 0.27], 0.016), pole([s * 0.075, 0.018, -0.16], [s * 0.075, 0.1, -0.16], 0.014), pole([s * 0.075, 0.018, 0.1], [s * 0.075, 0.1, 0.1], 0.014)])), { mat: gold, tone: 1 })
    .add(without(box(0, 0.17, -0.03, 0.1, 0.085, 0.2, 0.03), box(0, 0.22, 0.0, 0.075, 0.09, 0.15, 0.02)), (_x, y) => ({ mat: y > 0.225 ? gold : red, tone: 1 }))
    .add(box(0, 0.27, -0.2, 0.1, 0.09, 0.022, 0.015), red)
    .add(ellipsoid(0, 0.2, 0.05, 0.075, 0.05, 0.12), { mat: white, tone: 0.95 });
  sleigh.with(person(kit, { coat: violet, legs: "dark", hat: "hood", hatMat: white, sits: true }), [0, 0.12, -0.03], 0, 0.92);
  team.forEach(({ who, at, yaw }, k) => {
    const thing = k === 3 ? sleigh : husky(k === 1 ? wood : slate);
    // The red line to whoever is behind, which bends with the track.
    const slack = (AHEAD[k + 1] ?? 0) - AHEAD[k] - (k === 2 ? 0.26 : 0);
    for (const side of [-0.05, 0.05]) for (let z = 0; z < slack; z += 0.015) thing.disc({ at: [side + (z * z * TEAM) / (2 * RING), 0.13, -z], faces: [Math.sign(side), 0.8, 0], r: 0.0135, mat: red });
    const across: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const gait = k === 3 ? { axis: [-across[2], 0, across[0]] as Vec3, swing: 0.03, beats: 9 } : { axis: across, swing: -0.16, move: [0, 0.045, 0] as Vec3, start: k * 0.8 };
    scene.put(thing, at, { yaw, size: TEAM, part: scene.part({ pivot: at, ...gait, with: { who, ...(k < 3 && { pace: Math.PI / 0.3, leaps: true as const }) } }) });
  });

  // ── something large asleep in the snow ──
  const Y: Vec3 = [2.02, 0, 0.62];
  const FACE = 0.42;
  const fur = kit.mat("fur", { surface: "snow", gain: 1.2, glow: 0.62, grain: 0.3 });
  const yeti = scene.part({ pivot: [Y[0], 0.4, Y[2]], axis: [0, 0, 1], shown: [0, 0.54, 0], near: { reach: 0.46, move: [0, 0.24, 0], stays: 1.2, at: [Y[0], 0.3, Y[2]] } });
  const arms = scene.part({ pivot: [Y[0], 0.24, Y[2]], axis: [Math.cos(FACE), 0, -Math.sin(FACE)], shown: [0, 0.54, 0] });
  const down = -0.54;
  const shaggy = (s: Shape, fine = 13) => shape((x, y, z) => (s.dist(x, y, z) + 0.022 * noise(x * fine, y * 5, z * fine)) * 0.75, s.centre, s.reach + 0.03);
  scene.put(new Thing()
    .add(shaggy(melted(0.09, ellipsoid(0, 0.42, 0, 0.23, 0.27, 0.18), ellipsoid(0, 0.72, 0.03, 0.17, 0.16, 0.15), capsule([-0.11, 0.24, 0], [-0.13, 0.06, 0.03], 0.08), capsule([0.11, 0.24, 0], [0.13, 0.06, 0.03], 0.08))), (_x, y) => ({ mat: fur, tone: 0.92 + 0.12 * y }))
    .add(ellipsoid(0, 0.715, 0.125, 0.105, 0.095, 0.07), { mat: blue, tone: 1.0 }, { shadow: false })
    .add(together(sphere(-0.042, 0.75, 0.186, 0.026), sphere(0.042, 0.75, 0.186, 0.026)), { mat: white, tone: 1.3 }, { shadow: false })
    .add(together(sphere(-0.04, 0.75, 0.208, 0.014), sphere(0.04, 0.75, 0.208, 0.014)), black, { shadow: false })
    .add(ellipsoid(0, 0.67, 0.19, 0.05, 0.024, 0.016), dark, { shadow: false })
    .add(together(cone(-0.022, 0.668, 0.204, 0.004, 0.013, 0.018), cone(0.022, 0.668, 0.204, 0.004, 0.013, 0.018)), { mat: white, tone: 1.4 }, { shadow: false })
    .add(together(capsule([-0.12, 0.83, 0.02], [-0.2, 0.92, 0.02], 0.026), capsule([0.12, 0.83, 0.02], [0.2, 0.92, 0.02], 0.026)), { mat: deep, tone: 1.1 }), [Y[0], down, Y[2]], { yaw: FACE, part: yeti });
  scene.put(new Thing()
    .add(shaggy(together(capsule([-0.23, 0.56, 0.01], [-0.31, 0.24, 0.05], 0.072), capsule([0.23, 0.56, 0.01], [0.31, 0.24, 0.05], 0.072))), { mat: fur, tone: 0.98 })
    .add(together(sphere(-0.315, 0.18, 0.055, 0.055), sphere(0.315, 0.18, 0.055, 0.055)), { mat: blue, tone: 1 }), [Y[0], down, Y[2]], { yaw: FACE, part: arms });
  scene.add(shape((x, y, z) => (ellipsoid(Y[0], 0, Y[2], 0.42, 0.44, 0.34).dist(x, y, z) + 0.03 * noise(x * 6, y * 6, z * 6)) * 0.8, [Y[0], 0, Y[2]], 0.5), (x, y, z) => ({ mat: snow, tone: 1.02 + 0.1 * noise(x * 5, y * 5, z * 5) }));
  const puff = scene.burst({ at: [Y[0], 0.42, Y[2]], count: 60, mat: [white, snow], r: 0.05, speed: 1.5, gravity: 2.4, seconds: 1.8, spread: 1.0, wide: 0.24, way: [0, 1, 0.2] });

  // ── a knight in a block of ice ──
  const K: Vec3 = [-2.02, 0, 0.42];
  const KY = 0.36;
  const [ks, kc] = [Math.sin(KY), Math.cos(KY)];
  const armour = kit.mat("armour", { surface: "metal", gain: 1.3, glow: 0.62 });
  const knight = scene.part({ pivot: [K[0], 0.3, K[2]], axis: [ks, 0, kc] });
  scene.put(new Thing()
    .add(together(capsule([-0.05, 0.03, 0], [-0.045, 0.2, 0], 0.036), capsule([0.05, 0.03, 0], [0.045, 0.2, 0], 0.036)), { mat: armour, tone: 0.88 })
    .add(melted(0.03, cone(0, 0.27, 0, 0.085, 0.09, 0.08), ellipsoid(0, 0.35, 0, 0.105, 0.05, 0.07)), (x, y) => (Math.abs(x) < 0.018 || Math.abs(y - 0.29) < 0.016 ? { mat: red, tone: 1.1 } : { mat: armour, tone: 1.05 }))
    .add(melted(0.015, sphere(0, 0.45, 0, 0.068), cylinder(0, 0.42, 0, 0.066, 0.035)), (x, y, z) => (z > 0.02 && Math.abs(y - 0.455) < 0.013 && Math.abs(x) < 0.045 ? { mat: black, tone: 1 } : { mat: armour, tone: 1.2 }))
    .add(melted(0.02, capsule([0, 0.515, 0.0], [0, 0.56, -0.05], 0.026), capsule([0, 0.56, -0.05], [0, 0.5, -0.11], 0.022)), { mat: red, tone: 1.2 })
    .add(together(capsule([-0.1, 0.35, 0], [-0.15, 0.24, 0.05], 0.03), capsule([0.1, 0.35, 0], [0.15, 0.27, 0.06], 0.03)), { mat: armour, tone: 0.95 })
    .add(together(pole([0.15, 0.27, 0.075], [0.19, 0.58, 0.09], 0.015), pole([0.115, 0.31, 0.08], [0.195, 0.3, 0.08], 0.013)), (_x, y) => ({ mat: y < 0.32 ? gold : white, tone: 1.2 }))
    .add(ellipsoid(-0.17, 0.24, 0.08, 0.075, 0.095, 0.022), (x, y) => ({ mat: Math.abs(x + 0.17) < 0.016 || Math.abs(y - 0.25) < 0.016 ? white : red, tone: 1.05 })), K, { yaw: KY, part: knight });
  const block = scene.part({ pivot: K, axis: [0, 1, 0] });
  const glass = kit.mat("clear ice", { surface: "roof", gain: 1.1, glow: 0.85, soft: true });
  {
    const [w, h, d] = [0.27, 0.66, 0.2];
    const at = (x: number, y: number, z: number): Vec3 => [K[0] + x * kc + z * ks, y, K[2] - x * ks + z * kc];
    const way = (x: number, y: number, z: number): Vec3 => [x * kc + z * ks, y, -x * ks + z * kc];
    const edge = (a: Vec3, b: Vec3) => { const n = Math.ceil(flat(flat(b[0] - a[0], b[1] - a[1]), b[2] - a[2]) / 0.019); for (let i = 0; i <= n; i++) { const p = a.map((v, k) => v + ((b[k] - v) * i) / n) as Vec3; scene.disc({ at: at(...p), faces: way(Math.sign(p[0]) * 0.6, p[1] > h - 0.02 ? 1 : 0.2, Math.sign(p[2])), r: 0.02, mat: white, tone: 1.1, part: block }); } };
    for (const x of [-w, w]) for (const z of [-d, d]) edge([x, 0, z], [x, h, z]);
    for (const s of [-1, 1]) { edge([-w, h, s * d], [w, h, s * d]); edge([s * w, h, -d], [s * w, h, d]); }
    // Long glints on the front and the side say that there is ice between the edges.
    for (const [x, y, long] of [[-0.24, 0.4, 0.5], [-0.2, 0.08, 0.4], [0.13, 0.06, 0.3]] as const) for (let t = 0; t < long; t += 0.02) scene.disc({ at: at(x + t * 0.28, y + t * 0.5, d), faces: way(0, 0, 1), r: 0.016, mat: glass, part: block });
    for (let i = 0; i < 3; i++) for (let t = 0; t < 1; t += 0.08) scene.disc({ at: at(w, 0.1 + i * 0.16 + t * 0.26, -d + 0.05 + i * 0.1 + t * 0.07), faces: way(1, 0, 0), r: 0.016, mat: glass, part: block });
    for (let i = 0; i < 70; i++) scene.disc({ at: at((kit.rnd() * 2 - 1) * w * 0.94, h, (kit.rnd() * 2 - 1) * d * 0.94), faces: [0, 1, 0], r: 0.03, mat: snow, tone: 1, part: block });
  }
  const shards = scene.burst({ at: [K[0], 0.4, K[2]], count: 54, mat: [white, blue, kit.mat("ice")], r: 0.042, speed: 1.35, gravity: 2.8, seconds: 1.5, ball: true, wide: 0.3 });

  // ── a frozen waterfall that can run again ──
  const F: Vec3 = [-1.98, 0, -0.72];
  const lip = 1.22;
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - F[0]) - 0.44 + 0.12 * y + 0.06 * noise(x * 3, y * 4, z * 3), Math.abs(z - F[2]) - 0.36 + 0.1 * y * (z < F[2] ? 1 : 0) + 0.05 * noise(x * 4, y * 3, 5), y - lip - 0.09 - 0.05 * noise(x * 5, 1, z * 5) + (Math.abs(x - F[0]) < 0.2 ? 0.1 : 0), -0.1 - y) * 0.6, [F[0], 0.6, F[2]], 0.95), (x, y, z, _nx, ny, nz) => {
    if (ny > 0.55) return Math.abs(x - F[0]) < 0.19 ? { mat: deep, tone: 1.15 } : { mat: snow, tone: 1 };
    if (nz > 0.3 && Math.abs(x - F[0]) < 0.2) return { mat: deep, tone: 0.95 + 0.3 * noise(x * 16, y * 3, 2) };
    return { mat: rock, tone: 0.92 + 0.25 * noise(x * 4, y * 8, z * 4) };
  });
  const frozen = scene.part({ pivot: F, axis: [0, 1, 0] });
  scene.add(melted(0.03, ...[-0.17, -0.1, -0.03, 0.05, 0.12, 0.18].map((dx, i) => capsule([F[0] + dx, lip - 0.03, F[2] + 0.35], [F[0] + dx * 1.15, [0.42, 0.05, 0.16, 0.02, 0.3, 0.5][i], F[2] + 0.4], 0.05)), ellipsoid(F[0], 0.03, F[2] + 0.46, 0.27, 0.07, 0.17)), (x, y) => ({ mat: noise(x * 14, y * 2, 3) > 0.15 ? white : blue, tone: 1.05 + 0.15 * noise(x * 20, y * 4, 1) }), { part: frozen });
  const water = burstOf(scene, { speed: 0.12, gravity: 1.5, seconds: 2.9 }, Array.from({ length: 150 }, (_, i) => ({ at: [F[0] + (kit.rnd() - 0.5) * 0.36, i < 118 ? 0.35 + kit.rnd() * (lip - 0.35) : 0.05 + kit.rnd() * 0.12, F[2] + 0.42 + kit.rnd() * 0.05] as Vec3, faces: [0.2, 0.2, 1] as Vec3, r: 0.034, mat: [blue, white, deep][i % 3], start: kit.rnd() })));

  // ── icicles in a row under an arch, each with its own note ──
  const A: Vec3 = [2.12, 0, -0.42];
  const AY = 0.34;
  const beam = (t: number): Vec3 => [A[0] + (t - 0.5) * 0.98 * Math.cos(AY), 0.94 + 0.12 * Math.sin(t * Math.PI), A[2] - (t - 0.5) * 0.98 * Math.sin(AY)];
  scene.add(melted(0.07, pole([beam(0)[0] - 0.04, -0.05, beam(0)[2]], beam(0), 0.12, 0.075), pole(beam(0), beam(0.5), 0.075), pole(beam(0.5), beam(1), 0.075), pole([beam(1)[0] + 0.04, -0.05, beam(1)[2]], beam(1), 0.12, 0.075)), (x, y, z, _nx, ny) => (ny > 0.5 ? { mat: snow, tone: 1 } : { mat: blue, tone: 0.95 + 0.2 * noise(x * 6, y * 5, z * 6) }));
  const bells = [0, 1, 2].map((k) => {
    const part = scene.part({ pivot: beam(0.24 + k * 0.26), axis: [Math.sin(AY), 0, Math.cos(AY)], swing: 0.12, beats: 9, start: k * 2, near: { reach: 0.55, wakes: true, at: [A[0], 0.7, A[2]] } });
    for (let i = 0; i < 3; i++) {
      const t = 0.15 + (k * 3 + i) * 0.0875;
      const [x, y, z] = beam(t);
      const long = 0.1 + (k * 3 + i) * 0.025;
      scene.add(cone(x, y - 0.05 - long, z, 0.006, 0.036, long), { mat: [white, violet, kit.mat("ice")][i], tone: 1.15 }, { part });
    }
    return part;
  });
  const NOTE = ["00110", "00101", "00100", "01100", "11100", "01000"];
  const notes = burstOf(scene, { speed: 0.02, gravity: -0.34, seconds: 2.4 }, [[-0.42, 1.12, 0], [-0.08, 1.24, 0.4], [0.24, 1.12, 0.8]].flatMap(([dx, y, start], k) => NOTE.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [A[0] + dx + i * 0.034, A[1] + y - j * 0.034, A[2] + 0.12] as Vec3, faces: [0.3, 0.15, 1] as Vec3, r: 0.025, mat: [white, violet, blue][k], start }] : [])))));

  // ── a sculptor and a swan that is nearly done ──
  const S: Vec3 = [1.36, 0, 1.36];
  scene.add(uneven2(box(S[0], 0.09, S[2], 0.24, 0.1, 0.16, 0.03)), (_x, _y, _z, _nx, ny) => (ny > 0.6 ? { mat: snow, tone: 0.98 } : { mat: blue, tone: 0.95 }));
  scene.put(new Thing()
    .add(melted(0.035, ellipsoid(0, 0.08, -0.02, 0.085, 0.075, 0.15), capsule([0, 0.1, 0.1], [0, 0.24, 0.19], 0.032), capsule([0, 0.24, 0.19], [0, 0.35, 0.16], 0.028), capsule([0, 0.35, 0.16], [0, 0.345, 0.22], 0.034), cone(0, 0.13, -0.18, 0.05, 0.01, 0.07)), { mat: white, tone: 1.15 })
    .add(together(...[-1, 1].map((s) => tipped(ellipsoid(s * 0.09, 0.14, -0.05, 0.022, 0.075, 0.12), [s * 0.09, 0.08, 0], [0, 0, 1], -s * 0.3))), { mat: blue, tone: 1.2 })
    .add(cone(0, 0.335, 0.265, 0.016, 0.006, 0.02), gold), [S[0] + 0.04, 0.18, S[2]], { yaw: -1.5, size: 1.2 });
  const M: Vec3 = [S[0] - 0.5, 0, S[2] + 0.08];
  scene.put(person(kit, { coat: "cloth", legs: "dark", hat: "cap", hatMat: "pine" }), M, { yaw: 1.35 });
  const hammer = scene.part({ pivot: [M[0] + 0.02, 0.3, M[2] + 0.08], axis: [0, 0, 1], near: { reach: 0.36, turn: 0.5 } });
  scene.add(capsule([M[0] + 0.02, 0.3, M[2] + 0.08], [M[0] + 0.13, 0.33, M[2] + 0.07], 0.026), { mat: red, tone: 1 }, { part: hammer });
  scene.add(sphere(M[0] + 0.145, 0.335, M[2] + 0.07, 0.024), skin, { part: hammer });
  scene.add(together(pole([M[0] + 0.145, 0.3, M[2] + 0.07], [M[0] + 0.135, 0.46, M[2] + 0.07], 0.015), box(M[0] + 0.14, 0.46, M[2] + 0.07, 0.045, 0.026, 0.026, 0.005)), (_x, y) => ({ mat: y > 0.43 ? steel : wood, tone: 1.15 }), { part: hammer });
  const chips = scene.burst({ at: [S[0] - 0.12, 0.38, S[2] + 0.05], count: 26, mat: [white, blue], r: 0.024, speed: 0.95, gravity: 2.4, seconds: 0.9, spread: 0.9, wide: 0.05, way: [-0.3, 1, 0.5] });

  // ── a fox that hears a mouse under the snow ──
  const X: Vec3 = [-1.12, 0, 1.52];
  const XY = 1.15;
  const [xs, xc] = [Math.sin(XY), Math.cos(XY)];
  const orange = kit.mat("fox", { surface: "wood", gain: 1.55, glow: 0.5 });
  const fox = scene.part({ pivot: [X[0], 0.12, X[2]], axis: [xc, 0, -xs], near: { reach: 0.34, turn: -0.2, move: [0, 0.03, 0] } });
  scene.put(beast(kit, { coat: "wood", snout: "white", long: 0.12, legs: 0.08, thick: 0.019, wide: 0.05, deep: 0.052, ears: "up", tail: "bushy", neck: [0.02, 0.05], paint: (_x, y, z) => (z < -0.18 || (y < 0.1 && y > 0.06) ? { mat: white, tone: 1.05 } : y < 0.06 ? { mat: dark, tone: 1.1 } : { mat: orange, tone: 1 }) }), X, { yaw: XY, part: fox });
  const dive = 0.34;
  scene.add(shape((x, y, z) => ellipsoid(X[0] + xs * dive, -0.02, X[2] + xc * dive, 0.17, 0.09, 0.14).dist(x, y, z), [X[0] + xs * dive, 0, X[2] + xc * dive], 0.2), { mat: snow, tone: 1.03 });
  const spray = scene.burst({ at: [X[0] + xs * dive, 0.08, X[2] + xc * dive], count: 40, mat: [white, snow], r: 0.032, speed: 1.05, gravity: 2.6, seconds: 1.1, spread: 0.8, wide: 0.1 });

  // ── trees with snow on them, and lights in the sky ──
  for (const [x, z, h] of [[-1.52, -1.2, 0.72], [-1.18, -1.5, 0.56], [1.5, -1.18, 0.78], [1.16, -1.52, 0.6], [2.42, 0.12, 0.42], [-2.42, -0.16, 0.5]] as const) scene.put(kit.pine(h, h * 0.34, { snow: 0.6 }), [x, 0, z]);
  const aurora = [kit.mat("aurora green", { surface: "grass", gain: 1, glow: 1, soft: true }), kit.mat("aurora blue", { surface: "roof", gain: 1, glow: 1, soft: true }), kit.mat("aurora violet", { surface: "bloom", gain: 1, glow: 1, soft: true })];
  // A curtain of light: thin rays side by side, some taller than others, that come up from left to right.
  const lights = burstOf(scene, { speed: 0.03, gravity: -0.012, seconds: 7 }, Array.from({ length: 116 }, (_, i) => {
    const x = -2.75 + i * 0.048;
    const base = 1.5 + 0.3 * Math.sin(x * 1.5) + 0.1 * Math.sin(x * 4.1 + 1);
    const tall = 6 + Math.round(3 * Math.sin(x * 2.3 + 2) + 2 * (kit.rnd() - 0.3));
    return Array.from({ length: tall }, (_, j) => ({ at: [x, base + j * 0.085, -1.5 + 0.2 * Math.sin(x * 2)] as Vec3, faces: [0.3, 0.3, 1] as Vec3, r: 0.054, mat: aurora[Math.min(2, Math.floor((j / tall) * 3.2))], start: clamp((x + 2.75) / 5.5 + (kit.rnd() - 0.5) * 0.12, 0, 1) }));
  }).flat());

  scene.spot("Open or close the ice doors", [0, 0.38, GZ], 0.2, act.flip(doors[0], 0.9, { turn: -1.9 }), act.flip(doors[1], 0.9, { turn: 1.9 }));
  scene.spot("Spin the snowflake over the doors", flakeAt, 0.2, act.spin(flake, 2.6, 2), act.burst(glitter, 0.5));
  scene.spot("Play the icicles", [A[0], 0.72, A[2]], 0.36, ...bells.flatMap((b, i) => [act.swing(b, 1.5, { turn: 0.3, after: i * 0.36 })]), act.burst(notes));
  scene.spot("Let the sculptor chip the swan", [S[0] - 0.12, 0.34, S[2]], 0.3, ...[0, 0.42, 0.84].flatMap((after) => [act.hop(hammer, 0.36, 0, { turn: -0.7, after }), act.burst(chips, after + 0.24)]));
  scene.spot("Make the fox dive into snow", [X[0] + 0.08, 0.14, X[2]], 0.24, act.go(fox, 3, { turn: 2.35, move: [xs * dive, -0.02, xc * dive] }), act.hop(fox, 1.0, 0.34), act.burst(spray, 0.95), act.hop(fox, 0.9, 0.12, { after: 2.0 }));
  scene.spot("Free the knight from the ice", [K[0], 0.34, K[2]], 0.34, act.go(block, 4.2, { move: [0, -0.72, 0] }), act.burst(shards), act.hop(knight, 0.5, 0.08, { after: 1.1 }), act.swing(knight, 1.0, { turn: 0.24, after: 1.5 }));
  scene.spot("Poke the heap of snow", [Y[0], 0.24, Y[2]], 0.36, act.burst(puff), act.go(yeti, 3.6, { move: [0, 0.54, 0] }), act.go(arms, 3.6, { move: [0, 0.54, 0] }), act.hop(arms, 1.9, 0, { turn: -2.5, after: 0.85 }), act.swing(yeti, 1.2, { turn: 0.12, after: 1.1 }));
  scene.spot("Thaw the frozen waterfall", [F[0], 0.62, F[2] + 0.36], 0.4, act.go(frozen, 4.4, { move: [0, 0, -0.44] }), act.burst(water, 0.5));
  scene.spot("Race the huskies round the castle", { who: team[1].who, at: [team[1].at[0], 0.16, team[1].at[2]] }, 0.42, ...team.map(({ who }) => act.spin({ who, through: [0, 0, CZ], along: [0, 1, 0] }, 7.5, 1)));
  scene.spot("Call up the northern lights", [0.02, 1.98, -0.4], 0.5, act.burst(lights));
  scene.spot("Switch the lights in the castle", [0, 1.2, -0.1], 0.6, act.lamps(0));
  return scene;
}

/** Rough on every side, like something cut with a saw. */
const uneven2 = (s: Shape): Shape => shape((x, y, z) => (s.dist(x, y, z) + 0.02 * noise(x * 9, y * 9, z * 9)) * 0.8, s.centre, s.reach + 0.02);

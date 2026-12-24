import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, written } from "../extras";
import { Kit, shadeOf } from "../kit";
import { LINE } from "../line";
import { act, Scene, Thing } from "../sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, pole, shape, sphere, tipped, together, type Vec3 } from "../shapes";
import { COLOURS, DEEP, ROAD, block, folk, neon, neonStreet, openRoom, oval, picture, reel, skyline, type Passers } from "../street";

const BOLT = [" ## ", "####", " ## ", " ## ", " ## "];
const GEAR = ["    ###    ", " ## ### ## ", " ######### ", "  ##   ##  ", "###     ###", "###     ###", "###     ###", "  ##   ##  ", " ######### ", " ## ### ## ", "    ###    "];
const HEART = [" ## ## ", "#######", "#######", " ##### ", "  ###  ", "   #   "];

export function robotGarage(): Scene {
  const scene = new Scene("robot-garage", "Robot garage", { ...COLOURS, grass: "#6FD6A6", roof: "#FFA13E", wood: "#8C6A8A", pine: "#4F46B0" });
  scene.about = "A giant robot has a bad knee, and this workshop is mending it while a belt turns out small new robots.";
  scene.words = "neon city night giant robot mech repair workshop garage hover flying car welding sparks mechanic pilot robot dog factory conveyor belt spare parts gears drone cyberpunk";
  const kit = new Kit(scene, 1229);

  // ── the street, with a workshop under it ──
  const violet = kit.mat("violet wall", { surface: "pine", gain: 0.9, glow: 0.28, grain: 0.07 });
  const WORKS = { x: 0.2, w: 1.85, low: -1.04, high: -0.13, back: 0.8 };
  const works = (x: number, y: number, z: number) => Math.max(Math.abs(x - WORKS.x) - WORKS.w, WORKS.low - y, y - WORKS.high, WORKS.back - z);
  const street: Passers = neonStreet(scene, kit, {
    mirrors: [[-2.2, 0.8, "amber"], [-0.25, 0.4, "cyan"], [1.95, 0.85, "amber"], [-3.6, 0.3, "pink"], [3.3, 0.4, "pink"], [-4.9, 0.5, "cyan"], [4.8, 0.5, "amber"]],
    cut: works,
    deep: (x) => DEEP + 0.42 * clamp((WORKS.w + 0.42 - Math.abs(x - WORKS.x)) * 3, 0, 1),
    lining: (x, y, _z, up) => (up > 0.5 ? { mat: street.iron, tone: fract(x / 0.2) < 0.5 ? 1 : 1.3 } : { mat: violet, tone: fract(x / 0.42) < 0.05 || fract(y / 0.3) < 0.07 ? 0.44 : 0.7 }),
    covers: [[-1.5, 0.62], [2.6, 0.88]],
  });
  const { asphalt, paving, red, pale, black, iron, paper, amber, scarlet, pink, cyan, room, tan } = street;
  const [orange, plum, mint, china] = [
    kit.mat("orange", { surface: "roof", gain: 1.06, glow: 0.48, grain: 0.05 }),
    kit.mat("plum", { surface: "wood", gain: 1.04, glow: 0.36, grain: 0.06 }),
    kit.mat("mint", { surface: "grass", gain: 1.02, glow: 0.52, grain: 0.04 }),
    kit.mat("china blue", { surface: "water", gain: 0.9, glow: 0.44, grain: 0.05 }),
  ];
  const FLOOR = ROAD.kerb;
  const dots = { r: scarlet, o: orange, g: mint, w: paper, c: cyan, p: pink, y: amber, h: room, b: black, i: iron, l: pale };

  // ── the houses behind ──
  block(scene, street, { x: -2.2, z: -0.68, w: 0.92, from: 1.18, high: 2.14, mat: violet, rows: [], across: 1 });
  block(scene, street, { x: -0.25, z: -1.0, w: 1.0, high: 1.72, mat: asphalt, rows: [1.46], across: 5, lit: 0.6 });
  block(scene, street, { x: 1.95, z: -0.68, w: 0.95, from: 1.18, high: 2.32, mat: asphalt, rows: [2.0], across: 5, lit: 0.55 });
  block(scene, street, { x: -3.75, z: -0.5, w: 0.62, high: 1.86, mat: asphalt, rows: [0.96, 1.42], across: 3, lit: 0.6 });
  block(scene, street, { x: -5.15, z: -0.42, w: 0.66, high: 2.42, mat: violet, rows: [0.4, 0.9, 1.42, 1.94], across: 3, lit: 0.5 });
  block(scene, street, { x: 3.62, z: -0.52, w: 0.68, high: 2.2, mat: violet, rows: [1.02, 1.5, 1.92], across: 3, lit: 0.5 });
  block(scene, street, { x: 5.1, z: -0.4, w: 0.7, high: 1.9, mat: asphalt, rows: [0.42, 0.94, 1.48], across: 3, lit: 0.6 });
  skyline(scene, street, [[-4.4, 0.36, 1.5, 2.8], [-3.0, 0.28, 1.6, 2.55], [-0.9, 0.34, 1.5, 2.8], [0.5, 0.34, 1.5, 2.5], [2.95, 0.3, 1.5, 2.85], [4.4, 0.34, 1.6, 2.65]]);

  // ── a giant that sits between the houses ──
  const G: Vec3 = [-0.25, FLOOR, -0.5];
  const plated = (x: number, y: number) => (fract(x / 0.19) < 0.07 || fract(y / 0.21) < 0.06 ? 0.72 : 1);
  scene.add(
    shape((x, y, z) => {
      const trunk = melted(0.05, box(G[0], 0.86, G[2], 0.4, 0.4, 0.25, 0.09), box(G[0], 0.38, G[2] + 0.02, 0.3, 0.14, 0.22, 0.07)).dist(x, y, z);
      return Math.max(trunk, -box(G[0], 0.92, G[2] + 0.2, 0.25, 0.22, 0.24, 0.05).dist(x, y, z));
    }, [G[0], 0.78, G[2]], 0.75),
    (x, y, z) => (Math.abs(x - G[0]) < 0.262 && Math.abs(y - 0.92) < 0.232 && z < G[2] + 0.235 ? { mat: iron, tone: 1.3 } : y < 0.5 ? { mat: iron, tone: 1.7 } : { mat: orange, tone: plated(x - G[0] + 0.095, y) })
  );
  scene.add(together(cylinder(G[0], 1.3, G[2], 0.12, 0.06, 0.01)), (_x, y) => ({ mat: black, tone: fract(y / 0.04) < 0.5 ? 2.6 : 1.4 }));
  scene.add(together(sphere(G[0] - 0.51, 1.1, G[2] + 0.02, 0.155), sphere(G[0] + 0.51, 1.1, G[2] + 0.02, 0.155)), { mat: pale, tone: 0.95 });
  // Its legs, bent, and the arm it rests on.
  for (const s of [-1, 1]) {
    scene.add(capsule([G[0] + s * 0.26, 0.33, G[2] + 0.1], [G[0] + s * 0.66, 0.46, -0.16], 0.115), (x, y) => ({ mat: orange, tone: plated(x, y) }));
    scene.add(sphere(G[0] + s * 0.68, 0.47, -0.15, 0.13), { mat: pale, tone: 0.95 });
    scene.add(capsule([G[0] + s * 0.67, 0.42, -0.14], [G[0] + s * 0.43, 0.17, 0.0], 0.098), { mat: iron, tone: 1.8 });
    scene.add(melted(0.03, box(G[0] + s * 0.38, 0.13, 0.06, 0.15, 0.08, 0.15, 0.05), box(G[0] + s * 0.38, 0.19, 0.0, 0.1, 0.06, 0.1, 0.04)), (_x, y) => ({ mat: orange, tone: y < 0.1 ? 0.64 : 1.05 }));
  }
  scene.add(melted(0.02, capsule([G[0] - 0.55, 1.02, G[2] + 0.02], [G[0] - 0.86, 0.66, -0.4], 0.088)), { mat: iron, tone: 1.8 });
  scene.add(capsule([G[0] - 0.87, 0.64, -0.39], [G[0] - 0.92, 0.26, -0.2], 0.108), (x, y) => ({ mat: orange, tone: plated(x, y) }));
  scene.add(melted(0.025, box(G[0] - 0.93, 0.12, -0.12, 0.13, 0.06, 0.12, 0.035), ...[-0.09, 0, 0.09].map((dx) => capsule([G[0] - 0.93 + dx, 0.12, -0.02], [G[0] - 0.93 + dx * 1.2, 0.095, 0.12], 0.034))), { mat: pale, tone: 0.92 });

  // Its head turns to you. Its eyes are lamps.
  const NECK: Vec3 = [G[0], 1.34, G[2]];
  const head = scene.part({ pivot: NECK, axis: [0, 0, 1], swing: 0.03, beats: 3, watch: { front: [0, 0.1, 1], most: 0.62 } });
  const skull = new Thing()
    .add(melted(0.04, box(0, 0.24, 0, 0.31, 0.215, 0.23, 0.1), box(0, 0.1, 0.05, 0.22, 0.09, 0.2, 0.06)), (x, y) => (y > 0.385 ? { mat: pale, tone: 0.95 } : { mat: orange, tone: Math.abs(x) < 0.012 && y > 0.3 ? 0.7 : 1.02 }))
    .add(together(...[-1, 1].map((s) => shape((x, y, z) => Math.max(flat(y - 0.24, z) - 0.115, Math.abs(x - s * 0.33) - 0.04), [s * 0.33, 0.24, 0], 0.13))), (_x, y, z) => ({ mat: iron, tone: flat(y - 0.24, z) < 0.06 ? 2.6 : 1.6 }))
    .add(together(pole([0.34, 0.3, 0], [0.38, 0.52, -0.02], 0.016), sphere(0.384, 0.535, -0.02, 0.034)), (_x, y) => (y > 0.5 ? scarlet : iron))
    .add(together(...[-1, 1].map((s) => reel(s * 0.135, 0.27, 0.225, 0.105, 0.03))), { mat: iron, tone: 1.4 });
  for (const s of [-1, 1]) for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const r = flat(i, j); if (r < 6.1) skull.disc({ at: [s * 0.135 + i * 0.0142, 0.27 + j * 0.0142, 0.278], faces: [0, 0.1, 1], r: 0.0122, mat: flat(i + 2, j - 2) < 1.2 ? paper : r < 3.1 ? black : cyan, light: [1, 0.4, 0, 0] }); }
  picture(skull, ["#         #", "##o#o#o#o##", " ######### "], [0, 0.1, 0.258], { "#": black, o: pale }, { size: 0.0305, n: 2 });
  scene.put(skull, NECK, { part: head });
  scene.lamp([G[0], 1.55, 0.12], { reach: 0.9, power: 0.7, group: 0, halo: 0.3 });

  // One arm is up, and waves.
  const ELBOW: Vec3 = [G[0] + 0.88, 0.94, -0.42];
  scene.add(capsule([G[0] + 0.55, 1.06, G[2] + 0.02], ELBOW, 0.088), { mat: iron, tone: 1.8 });
  const arm = scene.part({ pivot: ELBOW, axis: [0, 0, 1], swing: 0.07, beats: 5 });
  scene.put(new Thing()
    .add(sphere(0, 0, 0, 0.115), { mat: pale, tone: 0.95 })
    .add(capsule([0, 0.06, 0], [0.02, 0.42, 0.02], 0.105), (x, y) => ({ mat: orange, tone: plated(x + 0.07, y + 0.05) }))
    .add(melted(0.02, box(0.025, 0.6, 0.02, 0.115, 0.09, 0.055, 0.035), ...[-0.085, 0.0, 0.085].map((dx, k) => capsule([0.025 + dx, 0.66, 0.02], [0.025 + dx * 1.45, 0.82 + (k === 1 ? 0.02 : 0), 0.03], 0.035)), capsule([-0.07, 0.58, 0.03], [-0.17, 0.66, 0.05], 0.034)), (_x, y) => ({ mat: pale, tone: fract(y / 0.07) < 0.16 ? 0.74 : 0.95 })), ELBOW, { part: arm });

  // Behind the door in its chest somebody has tea.
  scene.lamp([G[0], 1.02, G[2] + 0.16], { reach: 0.45, power: 1, group: 1 });
  scene.put(folk(kit, street, { coat: mint, legs: plum, hair: tan, sits: true, left: "front", right: "side" }), [G[0] - 0.02, 0.79, G[2] + 0.07], { size: 0.74, yaw: 0.15 });
  scene.add(together(cylinder(G[0] + 0.08, 0.87, G[2] + 0.2, 0.024, 0.02, 0.005), box(G[0] + 0.16, 0.78, G[2] + 0.12, 0.05, 0.075, 0.05, 0.006)), (_x, y) => (y > 0.84 ? paper : plum));
  picture(scene, HEART, [G[0] + 0.15, 1.06, G[2] - 0.02], { "#": pink }, { size: 0.0152 });
  const LID: Vec3 = [G[0] - 0.25, 0.92, G[2] + 0.262];
  const lid = scene.part({ pivot: LID, shown: [0, 0, 0.34] });
  scene.put(new Thing().add(box(0.25, 0, 0, 0.25, 0.225, 0.03, 0.03), (x, y) => (Math.abs(x - 0.45) < 0.014 && Math.abs(y) < 0.05 ? { mat: black, tone: 2 } : { mat: pale, tone: Math.abs(Math.abs(x - 0.25) - 0.215) < 0.01 || Math.abs(Math.abs(y) - 0.19) < 0.01 ? 0.66 : 0.95 })), LID, { part: lid });
  picture(scene, ["   ##   ", "   ##   ", "########", " ###### ", "  ####  ", " ##  ## ", " #    # "], [LID[0] + 0.23, LID[1], LID[2] + 0.036], { "#": scarlet }, { size: 0.0305, n: 2, part: lid });

  // Somebody mends its knee.
  const KNEE: Vec3 = [G[0] - 0.68, 0.5, 0.0];
  scene.add(together(pole([KNEE[0] - 0.36, 0.05, 0.06], [KNEE[0] - 0.24, 0.34, 0.02], 0.014), pole([KNEE[0] - 0.12, 0.05, 0.06], [KNEE[0] - 0.24, 0.34, 0.02], 0.014), box(KNEE[0] - 0.24, 0.2, 0.05, 0.075, 0.01, 0.05, 0.003)), { mat: amber, tone: 0.9 });
  scene.put(folk(kit, street, { coat: china, legs: china, left: "front", right: "front", hat: scarlet, skin: tan }), [KNEE[0] - 0.24, 0.21, 0.07], { yaw: 1.15, size: 0.86 });
  const torch: Vec3 = [KNEE[0] - 0.07, 0.46, 0.09];
  scene.add(pole([KNEE[0] - 0.14, 0.44, 0.1], torch, 0.012), { mat: iron, tone: 2.2 }, { shadow: false });
  for (let k = 0; k < 12; k++) scene.disc({ at: torch, faces: [Math.cos(k * 2.1), 0.7, 0.4 + 0.4 * Math.sin(k * 2.1)], r: 0.0135, mat: k % 3 ? amber : paper, moves: DISC.spark, start: k / 12, light: [1, 0.4, 0, 0] });
  scene.lamp([torch[0], torch[1], torch[2] + 0.12], { reach: 0.4, power: 1.2, group: 1, halo: 0.16 });
  const sparks = scene.burst({ at: torch, count: 70, mat: [amber, paper, orange], r: 0.016, speed: 1.5, gravity: 2.4, seconds: 1.6, spread: 1.1, wide: 0.02, light: [1, 0.4, 0, 0] });

  // ── the garage: a car that flies, on a lift ──
  const SHED = { x: -2.2, w: 0.8, high: 1.12, back: -1.06, front: -0.36 };
  openRoom(scene, SHED, plum, iron);
  scene.lamp([SHED.x - 0.35, 0.96, -0.6], { reach: 0.95, power: 1.1, group: 1 });
  scene.lamp([SHED.x + 0.35, 0.96, -0.6], { reach: 0.95, power: 1.1, group: 1 });
  picture(scene, ["i   i     ll     yyy", "ii ii     ll     yyy", " iii     llll    yyy", "  i       ll      p ", "  i       ll      p ", "  i       ll      p ", " iii      ll      p ", " i i      ll      p "], [SHED.x + 0.32, 0.78, SHED.back + 0.03], dots, { size: 0.024, n: 2 });
  const CAR: Vec3 = [SHED.x - 0.04, 0.4, -0.62];
  const hoist = scene.part({ pivot: CAR, shown: [0, 0.27, 0] });
  scene.put(new Thing()
    .add(cylinder(0, -0.32, 0, 0.05, 0.3, 0.004), { mat: iron, tone: 2.2 })
    .add(box(0, -0.045, 0, 0.32, 0.014, 0.12, 0.004), { mat: amber, tone: 0.9 })
    .add(melted(0.04, box(0, 0.055, 0, 0.46, 0.062, 0.17, 0.055), ellipsoid(0.36, 0.05, 0, 0.2, 0.055, 0.15), box(-0.43, 0.12, 0, 0.05, 0.05, 0.14, 0.03)), (_x, y, z) => (y < 0.02 ? { mat: iron, tone: 1.2 } : z > 0.13 && Math.abs(y - 0.07) < 0.016 ? pale : { mat: scarlet, tone: 0.98 }))
    .add(shape((x, y, z) => Math.max(flat(flat((x + 0.06) / 1.75, z / 1.05), y - 0.1) - 0.135, 0.1 - y), [-0.06, 0.16, 0], 0.27), (x, y) => (y > 0.215 ? { mat: scarlet, tone: 1.1 } : Math.abs(x + 0.06) < 0.014 ? red : { mat: china, tone: 1.5 }))
    .add(together(sphere(0.53, 0.06, 0.08, 0.034), reel(-0.3, 0.02, 0.15, 0.06, 0.03), reel(0.28, 0.02, 0.15, 0.06, 0.03)), (x, y, z) => (x > 0.45 ? amber : { mat: flat(Math.abs(x + 0.01) - 0.29, y - 0.02) < 0.03 && z > 0.17 ? cyan : black, tone: 1.4 })), CAR, { part: hoist });
  const jets = burstOf(scene, { speed: 0.55, gravity: 0.9, seconds: 1.5 }, Array.from({ length: 90 }, (_, i) => ({ at: [CAR[0] + (i % 2 ? -0.3 : 0.28) + 0.07 * (shadeOf(i, 1) - 0.5), CAR[1] - 0.03, CAR[2] + 0.17] as Vec3, faces: [0.5 * (shadeOf(i, 2) - 0.5), -0.7, 0.25] as Vec3, r: 0.022 + 0.024 * shadeOf(i, 3), mat: i % 3 ? cyan : paper, start: shadeOf(i, 4) })));
  scene.put(folk(kit, street, { coat: orange, legs: iron, hair: pink, left: "side", right: "down" }), [SHED.x + 0.62, FLOOR, -0.42], { yaw: -0.5 });
  for (const [x, z, n] of [[-3.12, -0.24, 4], [-2.9, -0.1, 2]] as const) for (let k = 0; k < n; k++) scene.add(shape((X, y, Z) => flat(flat(X - x - 0.01 * Math.sin(k * 3), Z - z) - 0.085, y - FLOOR - 0.045 - k * 0.082) - 0.04, [x, FLOOR + 0.05 + k * 0.082, z], 0.15), { mat: black, tone: 1.7 + 0.3 * (k % 2) });
  scene.add(box(-2.62, 0.115, -0.06, 0.13, 0.055, 0.07, 0.01), (_x, y) => ({ mat: scarlet, tone: y > 0.13 ? 1.2 : 0.8 }));
  scene.add(pole([-2.7, 0.2, -0.06], [-2.54, 0.2, -0.06], 0.012), { mat: iron, tone: 2 }, { shadow: false });
  scene.add(box(SHED.x, 1.24, -0.33, 0.45, 0.115, 0.014, 0.005), { mat: black, tone: 1.2 });
  written(scene, "REPAIR", { at: [SHED.x, 1.158, -0.302], size: 0.034, mat: cyan });
  // Over it a gear and a spanner of neon.
  const cog = Array.from({ length: 49 }, (_, i): Vec3 => { const a = (i / 48) * Math.PI * 2; const r = 0.17 + (i % 6 < 3 ? 0.05 : 0); return [SHED.x - 0.32 + Math.cos(a) * r, 1.72 + Math.sin(a) * r, -0.65]; });
  neon(scene, pink, cog);
  neon(scene, pink, oval(SHED.x - 0.32, 1.72, -0.65, 0.07));
  neon(scene, amber, [[0.1, 1.5], [0.46, 1.86], [0.46, 1.95], [0.55, 1.96], [0.5, 1.89], [0.56, 1.83], [0.63, 1.88], [0.62, 1.79], [0.53, 1.79], [0.17, 1.43], [0.1, 1.5]].map(([x, y]) => [SHED.x + x, y, -0.65] as Vec3));

  // ── a shop for spare parts, where three heads on the shelf follow you with their eyes ──
  const SHOP = { x: 1.95, w: 0.85, high: 1.12, back: -1.0, front: -0.36 };
  openRoom(scene, SHOP, asphalt, orange);
  scene.lamp([SHOP.x - 0.4, 0.98, -0.6], { reach: 0.95, power: 1.1, group: 1 });
  scene.lamp([SHOP.x + 0.4, 0.98, -0.6], { reach: 0.95, power: 1.1, group: 1 });
  for (const y of [0.35, 0.66]) scene.add(box(SHOP.x - 0.1, y, -0.78, 0.74, 0.016, 0.16, 0.004), { mat: plum, tone: 1.3 });
  const heads = ([[-0.6, china, "square"], [-0.12, amber, "round"], [0.36, mint, "tall"]] as const).map(([dx, mat, form], k) => {
    const at: Vec3 = [SHOP.x + dx, 0.68, -0.74];
    const part = scene.part({ pivot: at, axis: [0, 0, 1], swing: 0.05, beats: 3 + k, start: k * 2, watch: { front: [0, 0.05, 1], most: 0.9 } });
    const t = new Thing().add(form === "round" ? melted(0.02, sphere(0, 0.14, 0, 0.13), cylinder(0, 0.015, 0, 0.07, 0.02, 0.006)) : form === "tall" ? melted(0.02, cylinder(0, 0.145, 0, 0.1, 0.135, 0.05), cylinder(0, 0.015, 0, 0.07, 0.02, 0.006)) : melted(0.02, box(0, 0.135, 0, 0.13, 0.11, 0.1, 0.03), cylinder(0, 0.015, 0, 0.07, 0.02, 0.006)), (x, y) => (y < 0.035 ? { mat: iron, tone: 1.8 } : { mat, tone: Math.abs(y - 0.075) < 0.008 && Math.abs(x) < 0.05 ? 0.3 : 1 }));
    const front = form === "square" ? 0.102 : form === "round" ? 0.126 : 0.1;
    if (form === "round") t.add(sphere(0, 0.155, 0.088, 0.06), paper, { shadow: false }).add(together(pole([0, 0.26, 0], [0, 0.33, 0], 0.01), sphere(0, 0.34, 0, 0.022)), scarlet);
    else t.add(together(...[-1, 1].map((s) => sphere(s * 0.05, 0.16, front - 0.02, 0.042))), paper, { shadow: false }).add(together(...[-1, 1].map((s) => shape((x, y, z) => Math.max(flat(y - 0.14, z) - 0.04, Math.abs(x - s * (form === "square" ? 0.145 : 0.11)) - 0.016), [s * 0.13, 0.14, 0], 0.06))), { mat: iron, tone: 1.7 });
    for (const s of form === "round" ? [0] : [-1, 1]) for (const [ex, ey] of [[0, 0], [0.01, 0.01], [-0.01, 0.01], [0.01, -0.01], [-0.01, -0.01]]) t.disc({ at: [s * 0.05 + ex, (form === "round" ? 0.16 : 0.164) + ey, front + 0.03], faces: [0, 0.1, 1], r: form === "round" ? 0.02 : 0.0135, mat: black, light: [1, 1, 0, 0] });
    scene.put(t, at, { part });
    return part;
  });
  // Below them hands, springs, gears and a jar of eyes.
  for (const [dx, mat] of [[-0.68, pale], [-0.5, orange]] as const) scene.add(melted(0.015, box(SHOP.x + dx, 0.41, -0.72, 0.04, 0.045, 0.03, 0.012), ...[-0.028, 0, 0.028].map((d) => capsule([SHOP.x + dx + d, 0.45, -0.72], [SHOP.x + dx + d * 1.4, 0.52, -0.71], 0.0145)), capsule([SHOP.x + dx - 0.035, 0.41, -0.71], [SHOP.x + dx - 0.07, 0.45, -0.7], 0.0145)), mat);
  for (let k = 0; k < 3; k++) for (let j = 0; j < 5 - k; j++) scene.add(shape((x, y, z) => flat(flat(x - SHOP.x + 0.3 - k * 0.13, z + 0.72) - 0.036, y - 0.385 - j * 0.03) - 0.0105, [SHOP.x - 0.3 + k * 0.13, 0.385 + j * 0.03, -0.72], 0.06), { mat: iron, tone: 2.2 }, { shadow: false });
  scene.add(shape((x, y, z) => Math.max(flat(x - SHOP.x - 0.17, z + 0.74) - 0.075, Math.abs(y - 0.45) - 0.085), [SHOP.x + 0.17, 0.45, -0.74], 0.12), (x, y) => { const [i, j] = [Math.round((x - SHOP.x - 0.17) / 0.045), Math.round((y - 0.45) / 0.045)]; const r = flat(x - SHOP.x - 0.17 - i * 0.045, y - 0.45 - j * 0.045); return y > 0.52 ? { mat: red, tone: 1 } : { mat: r < 0.009 ? black : r < 0.021 ? paper : china, tone: 1 }; });
  for (const [dx, mat] of [[0.345, amber], [0.52, pink]] as const) picture(scene, GEAR, [SHOP.x + dx, 0.452, -0.69], { "#": mat }, {});
  scene.add(box(SHOP.x - 0.1, 0.17, -0.6, 0.74, 0.12, 0.05, 0.008), (x) => ({ mat: orange, tone: fract(x / 0.24) < 0.06 ? 0.6 : 0.86 }));
  scene.put(folk(kit, street, { coat: pink, legs: plum, hair: pale, skin: tan, left: "side", right: "front" }), [SHOP.x + 0.68, FLOOR, -0.5], { yaw: -0.35 });
  // A head of neon over the shop.
  const over = (x: number, y: number): Vec3 => [SHOP.x + x, 1.56 + y, -0.65];
  neon(scene, cyan, [over(-0.2, -0.15), over(0.2, -0.15), over(0.24, -0.11), over(0.24, 0.11), over(0.2, 0.15), over(-0.2, 0.15), over(-0.24, 0.11), over(-0.24, -0.11), over(-0.2, -0.15)]);
  neon(scene, cyan, [over(0, 0.15), over(0, 0.24)]);
  neon(scene, pink, oval(SHOP.x, 1.835, -0.65, 0.032));
  for (const side of [-1, 1]) {
    neon(scene, pink, oval(SHOP.x + side * 0.1, 1.595, -0.65, 0.045));
    neon(scene, amber, [over(side * 0.29, 0.06), over(side * 0.29, -0.06)]);
  }
  neon(scene, amber, [over(-0.1, -0.08), over(0.1, -0.08)]);

  // ── a dog of tin, and somebody small with a balloon ──
  const PUP: Vec3 = [1.02, FLOOR, 0.06];
  const dog = scene.part({ pivot: [PUP[0], PUP[1], PUP[2]], axis: [0, 0, 1], swing: 0.03, move: [0, 0.006, 0], beats: 12 });
  const hound = new Thing()
    .add(box(0, 0.17, 0, 0.13, 0.065, 0.07, 0.025), (x) => ({ mat: pale, tone: Math.abs(x) < 0.01 ? 0.6 : 0.96 }))
    .add(together(...[[-0.09, 0.05], [-0.09, -0.05], [0.09, 0.05], [0.09, -0.05]].map(([x, z]) => pole([x, 0.13, z], [x + 0.01, 0.03, z], 0.018, 0.022))), { mat: iron, tone: 1.8 })
    .add(melted(0.015, box(-0.16, 0.29, 0.02, 0.078, 0.066, 0.066, 0.025), box(-0.235, 0.27, 0.025, 0.04, 0.034, 0.042, 0.014), pole([-0.1, 0.21, 0], [-0.14, 0.26, 0.01], 0.034)), (x) => (x < -0.262 ? { mat: black, tone: 1.4 } : pale))
    .add(together(tipped(box(-0.12, 0.375, 0.05, 0.026, 0.04, 0.01, 0.006), [-0.12, 0.35, 0.05], [0, 0, 1], -0.3), tipped(box(-0.12, 0.375, -0.03, 0.026, 0.04, 0.01, 0.006), [-0.12, 0.35, -0.03], [0, 0, 1], -0.3)), scarlet)
    .add(melted(0.006, pole([0.12, 0.2, 0], [0.18, 0.29, 0], 0.013), sphere(0.185, 0.305, 0, 0.022)), (_x, y) => (y > 0.285 ? scarlet : iron));
  for (const [dx, dy] of [[0, 0], [0.012, 0], [0, 0.012], [0.012, 0.012]]) hound.disc({ at: [-0.185 + dx, 0.295 + dy, 0.09], faces: [0, 0, 1], r: 0.0115, mat: cyan, light: [1, 0.5, 0, 0] });
  scene.put(hound, PUP, { part: dog, yaw: 0.25 });
  const bolt = burstOf(scene, { speed: 0.95, gravity: 1.9, seconds: 1.5 }, BOLT.flatMap((row, j) => [...row].flatMap((c, i) => (c === "#" ? [{ at: [PUP[0] - 0.75 + i * 0.026, 0.22 - j * 0.026, 0.2] as Vec3, faces: [0.62, 0.78, 0] as Vec3, r: 0.02, mat: j < 2 ? amber : pale, start: 0 }] : []))));
  scene.put(folk(kit, street, { coat: amber, legs: red, hair: orange, left: "up", right: "down" }), [1.36, FLOOR, 0.04], { size: 0.7, yaw: -0.35 });
  scene.add(ellipsoid(1.47, 0.76, 0.05, 0.085, 0.1, 0.085), scarlet, { sway: () => 0.12 });
  for (let k = 0; k < 24; k++) scene.disc({ at: [1.47, 0.66 - k * 0.0125, 0.06], faces: [0, 0, 1], r: 0.0085, mat: pale, moves: DISC.sway, start: 0.12 * (1 - k / 24), light: [1, 1, 0, 0] });

  // ── a drone whose light looks for you ──
  const DRONE: Vec3 = [3.2, 1.86, -0.1];
  const drone = scene.part({ pivot: DRONE, axis: [0, 0, 1], swing: 0.06, move: [0.05, 0.035, 0], beats: 4, watch: { front: [-0.62, -0.62, 0.48], most: 0.9 } });
  scene.put(new Thing()
    .add(melted(0.02, ellipsoid(0, 0, 0, 0.1, 0.06, 0.08), sphere(-0.045, -0.045, 0.035, 0.045)), (x, y) => (x + y < -0.1 ? room : { mat: pale, tone: 0.95 }))
    .add(together(pole([-0.05, 0.03, 0], [-0.17, 0.07, 0], 0.012), pole([0.05, 0.03, 0], [0.17, 0.07, 0], 0.012), cylinder(-0.17, 0.085, 0, 0.085, 0.005, 0.002), cylinder(0.17, 0.085, 0, 0.085, 0.005, 0.002)), { mat: iron, tone: 2 }), DRONE, { part: drone });
  const ray = kit.beam(1.05, 0.05, 0.22, { count: 900, group: 1, r: 0.0125 });
  for (const d of ray.discs) { const [x, y, l] = d.at; const [fx, fy, fz] = [-0.62, -0.62, 0.48]; const n = Math.hypot(fx, fy, fz); scene.disc({ ...d, at: [DRONE[0] + (fx / n) * (l + 0.1) + x * 0.7 + y * 0.35, DRONE[1] + (fy / n) * (l + 0.1) - x * 0.7 + y * 0.35, DRONE[2] + (fz / n) * (l + 0.1) + y * 0.8], moves: DISC.part + drone }); }

  // ── a post where robots sleep standing up, on a cable ──
  for (const [x, mat, z] of [[3.18, mint, -0.2], [3.5, china, -0.22]] as const) {
    scene.add(together(box(x, 0.3, z, 0.07, 0.1, 0.055, 0.02), box(x, 0.47, z + 0.005, 0.082, 0.058, 0.06, 0.025), pole([x - 0.035, 0.05, z], [x - 0.035, 0.21, z], 0.022), pole([x + 0.035, 0.05, z], [x + 0.035, 0.21, z], 0.022)), (X, y, Z) => (Z > z + 0.05 && y > 0.44 && Math.abs(X - x) < 0.06 && y < 0.5 ? { mat: black, tone: 1 } : y < 0.2 ? { mat: iron, tone: 1.7 } : { mat, tone: 0.98 }));
    for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) scene.disc({ at: [x + s * 0.028 + i * 0.009, 0.468, z + 0.072], faces: [0, 0, 1], r: 0.0085, mat: cyan, light: [1, 0.5, 0, 0] });
    scene.add(melted(0.01, pole([x + 0.07, 0.3, z - 0.02], [x + 0.12, 0.16, z - 0.03], 0.0125), pole([x + 0.12, 0.16, z - 0.03], [x + 0.14, 0.62, z - 0.14], 0.0125)), scarlet, { shadow: false });
  }
  scene.add(box(3.38, 0.72, -0.38, 0.32, 0.09, 0.05, 0.01), { mat: iron, tone: 1.3 });
  picture(scene, ["  yyy ", " yyy  ", "yyyyyy", "  yyy ", " yyy  ", "yy    "], [3.38, 0.72, -0.32], dots, { size: 0.0245, n: 2 });

  // ── under the road: scrap goes into a machine, and a robot comes out ──
  const BELT = -0.72;
  scene.add(box(WORKS.x, BELT - 0.05, 1.2, WORKS.w, 0.045, 0.15, 0.02), (x, _y, _z, _nx, up) => ({ mat: black, tone: up > 0.5 ? (fract(x / 0.12) < 0.12 ? 1 : 2.2) : 1.5 }));
  for (let x = WORKS.x - WORKS.w + 0.1; x < WORKS.x + WORKS.w; x += 0.17) scene.add(reel(x, BELT - 0.05, 1.355, 0.034, 0.01), (X, Y) => ({ mat: flat(X - x, Y - BELT + 0.05) < 0.014 ? amber : iron, tone: 1.8 }));
  for (const x of [-1.2, 1.6]) scene.add(box(x, -0.92, 1.2, 0.03, 0.12, 0.1, 0.005), { mat: iron, tone: 1.6 });
  const M: Vec3 = [WORKS.x, BELT, 1.16];
  const maker = scene.part({ pivot: [M[0], M[1], M[2]], axis: [0, 0, 1], swing: 0.012, beats: 20 });
  const machine = new Thing()
    .add(melted(0.02, box(0, 0.2, 0, 0.36, 0.2, 0.2, 0.04), box(0, 0.4, -0.04, 0.2, 0.05, 0.13, 0.03)), (_x, y) => ({ mat: mint, tone: Math.abs(y - 0.06) < 0.012 ? 0.6 : 0.96 }))
    .add(together(box(-0.365, 0.15, 0.02, 0.012, 0.14, 0.13, 0.004), box(0.365, 0.15, 0.02, 0.012, 0.14, 0.13, 0.004)), (_x, y) => ({ mat: black, tone: fract(y / 0.05) < 0.3 ? 2.6 : 1.4 }))
    .add(together(cylinder(-0.26, 0.42, 0, 0.04, 0.07, 0.008), cylinder(-0.26, 0.49, 0, 0.055, 0.012, 0.004)), { mat: iron, tone: 1.8 });
  picture(machine, Array.from({ length: 11 }, () => "########### ###########"), [0, 0.23, 0.203], { "#": black }, { size: 0.0185 });
  picture(machine, GEAR, [-0.111, 0.23, 0.21], { "#": amber }, {});
  picture(machine, HEART, [0.111, 0.23, 0.21], { "#": pink }, { size: 0.0215 });
  scene.put(machine, M, { part: maker });
  for (let i = 0; i < 5; i++) for (const [dx, dy] of [[0, 0], [0.014, 0], [0, 0.014], [0.014, 0.014]]) scene.disc({ at: [M[0] - 0.2 + i * 0.095 + dx, M[1] + 0.355 + dy, M[2] + 0.212], faces: [0, 0, 1], r: 0.0125, mat: [scarlet, amber, mint, amber, scarlet][i], moves: DISC.twinkle, start: i * 0.2, light: [1, 0.5, 0, 0] });
  scene.lamp([M[0] - 0.9, -0.26, 1.35], { reach: 0.95, power: 1, group: 1 });
  scene.lamp([M[0] + 0.9, -0.26, 1.35], { reach: 0.95, power: 1, group: 1 });
  const RIDE = { out: 0.98, seconds: 4.2 };
  const scrap = scene.part({ away: true, pivot: [M[0] - RIDE.out, BELT, 1.2] });
  scene.put(new Thing()
    .add(cylinder(-0.11, 0.075, 0.02, 0.05, 0.07, 0.006), (_x, y) => ({ mat: fract(y / 0.05) < 0.3 ? scarlet : pale, tone: 1 }))
    .add(melted(0.02, ellipsoid(0.02, 0.07, -0.02, 0.085, 0.07, 0.07), pole([0.09, 0.08, -0.02], [0.16, 0.13, -0.02], 0.02, 0.013)), orange)
    .add(shape((x, y, z) => flat(flat(x - 0.02, y - 0.145) - 0.05, z + 0.02) - 0.011, [0.02, 0.15, -0.02], 0.07), iron)
    .add(sphere(0.02, 0.05, 0.07, 0.03), iron), [M[0] - RIDE.out, BELT, 1.2], { part: scrap });
  picture(scene, GEAR, [M[0] - RIDE.out - 0.02, BELT + 0.085, 1.3], { "#": amber }, { part: scrap });
  const fresh = scene.part({ away: true, pivot: [M[0] + RIDE.out, BELT, 1.2], axis: [0, 0, 1], swing: 0.08, beats: 20 });
  const small = (coat: number, shine: number) => {
    const t = new Thing()
      .add(together(box(0, 0.105, 0, 0.066, 0.06, 0.05, 0.018), pole([-0.035, 0.01, 0], [-0.035, 0.06, 0], 0.022), pole([0.035, 0.01, 0], [0.035, 0.06, 0], 0.022), capsule([-0.075, 0.13, 0.01], [-0.12, 0.08, 0.03], 0.019), capsule([0.075, 0.13, 0.01], [0.125, 0.2, 0.03], 0.019)), (_x, y) => (y < 0.05 ? { mat: iron, tone: 1.7 } : { mat: coat, tone: 1 }))
      .add(together(box(0, 0.235, 0, 0.09, 0.066, 0.066, 0.028), sphere(0, 0.325, 0, 0.022), pole([0, 0.29, 0], [0, 0.31, 0], 0.01)), (_x, y) => (y > 0.303 ? scarlet : { mat: coat, tone: 1.05 }));
    picture(t, ["#######", "#o###o#", "#o###o#", "##ooo##", "#######"], [0, 0.237, 0.075], { "#": black, o: shine }, { size: 0.0215 });
    return t;
  };
  scene.put(small(pale, cyan), [M[0] + RIDE.out, BELT, 1.2], { part: fresh, size: 1.12 });
  // Those that were made before stand on a shelf, and what waits to go in lies in a crate.
  scene.add(box(1.32, -0.705, 0.88, 0.62, 0.014, 0.075, 0.004), { mat: plum, tone: 1.3 });
  for (const [k, mat] of [scarlet, amber, china, mint].entries()) scene.put(small(mat, paper), [0.84 + k * 0.32, -0.69, 0.9]);
  scene.add(shape((x, y, z) => Math.max(Math.abs(x + 1.12) - 0.3, Math.abs(y + 0.66) - 0.14, Math.abs(z - 0.92) - 0.1), [-1.12, -0.66, 0.92], 0.36), (x, y) => ({ mat: plum, tone: fract((y + 0.52) / 0.095) < 0.14 || Math.abs(Math.abs(x + 1.12) - 0.26) < 0.02 ? 0.7 : 1.2 }));
  for (let k = 0; k < 9; k++) scene.add(k % 3 === 0 ? sphere(-1.36 + k * 0.06, -0.5, 0.94, 0.055) : k % 3 === 1 ? cylinder(-1.36 + k * 0.06, -0.5, 0.92, 0.04, 0.05, 0.006) : cone(-1.36 + k * 0.06, -0.49, 0.95, 0.05, 0.012, 0.06), { mat: [amber, iron, china, orange, pale, pink][k % 6], tone: 1.1 });
  const puff = scene.burst({ at: [M[0] - 0.26, M[1] + 0.52, M[2]], count: 26, mat: kit.mat("mist"), r: 0.045, speed: 0.4, gravity: -0.3, seconds: 2, spread: 0.6, wide: 0.05, light: [1, 0.7, 0.2, 0] });
  const zap = scene.burst({ at: [M[0], M[1] + 0.24, M[2] + 0.26], count: 50, mat: [amber, cyan, pink], r: 0.018, speed: 1.0, gravity: 0.6, seconds: 1.4, ball: true, wide: 0.2, light: [1, 0.4, 0, 0] });

  // What somebody lost long ago.
  const OLD = LINE.front + 0.012;
  picture(scene, ["  ####  ", " # ## # ", " ###### ", "  #  #  ", "########", "# #### #", "  ####  ", "  #  #  ", " ##  ## "], [-2.75, -0.55, OLD], { "#": paving }, { size: 0.028, n: 2, tone: 1.6 });
  picture(scene, ["##   ##", " ## ## ", "  ###  ", "  ###  ", " ## ## ", "##   ##"], [3.0, -0.55, OLD], { "#": paving }, { size: 0.0305, n: 2, tone: 1.6 });

  // ── what answers ──
  scene.spot("Throw the tin dog a bolt", [PUP[0], 0.24, PUP[2] + 0.08], 0.24, act.burst(bolt), act.hop(dog, 0.9, 0.26, { turn: 0.35, after: 0.45 }), act.swing(dog, 1.2, { turn: 0.1, after: 1.4 }));
  scene.spot("Weld the giant's knee", KNEE, 0.24, act.burst(sparks), act.dim(1, 0.2, 0.1), act.swing(head, 1.6, { turn: 0.1, after: 0.4 }));
  scene.spot("Open or shut the giant's chest", [G[0], 0.92, G[2] + 0.28], 0.26, act.flip(lid, 1.3, { turn: -2.25 }));
  scene.spot("Wave to the giant robot", [G[0] + 0.1, 1.58, G[2] + 0.2], 0.42, act.swing(arm, 3, { turn: 0.5 }), act.hop(head, 1, 0.05, { after: 0.2 }), act.dim(0, 0.12, 0.3));
  scene.spot("Start the flying car's engine", [CAR[0] - 0.3, 0.42, -0.4], 0.24, act.burst(jets), act.hop(hoist, 0.8, 0.05, { after: 0.15 }));
  scene.spot("Raise or lower the flying car", [CAR[0] + 0.15, 0.56, -0.44], 0.4, act.flip(hoist, 2, { move: [0, 0.27, 0] }));
  scene.spot("Make the robot heads hop", [SHOP.x - 0.12, 0.84, -0.6], 0.56, ...heads.map((part, k) => act.hop(part, 0.8, 0.09, { turn: k % 2 ? 0.5 : -0.5, after: k * 0.18 })));
  scene.spot("Send scrap into the robot maker", [M[0], M[1] + 0.2, M[2] + 0.2], 0.6, act.pass(scrap, RIDE.seconds, [RIDE.out, 0, 0]), act.swing(maker, 2.6, { turn: 0.09, after: RIDE.seconds * 0.9 }), act.burst(puff, RIDE.seconds * 0.95), act.burst(zap, RIDE.seconds * 0.98), act.pass(fresh, RIDE.seconds, [RIDE.out, 0, 0], RIDE.seconds * 1.2));
  scene.spot("Switch the neon signs", [SHED.x - 0.1, 1.6, -0.6], 0.42, act.lamps(0));
  street.calls([act.swing(arm, 2.4, { turn: 0.3, after: street.trainAt(0.4) })], [act.swing(arm, 2.6, { turn: 0.4, after: street.paradeAt(0.2) }), act.hop(dog, 0.8, 0.12, { after: street.paradeAt(1) }), act.hop(dog, 0.8, 0.14, { after: street.paradeAt(1) + 1 })]);
  return scene;
}

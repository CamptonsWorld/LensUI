/** Snowed-in cabin: logs, deep snow and a fire outside, under northern lights. A tree drops its snow when it is shaken. */
import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, noise, placed, pole, ring, sphere, step, tipped, together, type Vec3 } from "../shapes";

export function snowCabin(): Scene {
  const scene = new Scene("snow-cabin", "Snowed-in cabin", { rock: "#5D6A86", snow: "#EEF4FF", wood: "#8A5B3E", roof: "#7A4A3C", pine: "#2D6A5C", water: "#6FB7DE", light: "#FFC978", cloth: "#D94B4B", wall: "#C9D3E6", metal: "#6B7790", grass: "#4F7D62" });
  scene.view = { yaw: 0.44, pitch: 0.34, distance: 17, target: [0, 0.35, 0] };
  scene.sky = skyLike("nature-polar-curtain", { stops: ["#050A20", "#0D2350", "#14697A", "#4FD0A6", "#A9F0D2"], params: { a: 1.2, b: 0.55, c: 0.5 }, brightness: 0.9 });
  const kit = new Kit(scene, 17);
  const [snow, wood, dark, red] = [kit.mat("snow"), kit.mat("wood"), kit.mat("dark"), kit.mat("cloth")];

  const pond = (x: number, z: number) => flat((x + 1.45) / 1.15, z - 1.25) - 0.72 + 0.1 * noise(x * 2, 3, z * 2);
  const hill = (x: number, z: number) => 0.3 * step(0.4, 2.6, -z - 0.25 * x) + 0.1 * noise(x * 1.1, 4, z * 1.1) - 0.1 * step(0.16, -0.06, pond(x, z));
  const { ground, edge } = kit.island({
    r: 2.95,
    seed: 8,
    deep: 1.9,
    top: "snow",
    skin: "snow",
    hill,
    paint: (x, z) => {
      const path = Math.abs(x - 0.62 - 0.25 * Math.sin(z * 2.2)) < 0.16 + 0.05 * noise(x * 6, 1, z * 6) && z > 0.25;
      if (path) return { mat: snow, tone: 0.74 + 0.1 * noise(x * 9, 2, z * 9) };
      return { mat: snow, tone: 0.94 + 0.08 * noise(x * 2, 1, z * 2) };
    },
  });
  const on = (x: number, z: number, up = 0): Vec3 => [x, ground(x, z) + up, z];
  kit.pool(pond, -0.05, [-1.45, 1.25], 1.05, "ice");
  // A hole in the ice, with a rod over it and a stool beside it.
  scene.add(cylinder(-1.2, -0.02, 1.35, 0.13, 0.012), { mat: kit.mat("deep", { surface: "water", gain: 0.35 }) });
  scene.add(pole([-0.88, 0, 1.5], [-1.12, 0.34, 1.4], 0.012), wood);
  scene.add(together(cylinder(-0.78, 0.13, 1.58, 0.09, 0.018), pole([-0.78, -0.05, 1.58], [-0.78, 0.13, 1.58], 0.03)), wood);

  // ── the cabin ──
  const home = on(0.75, -0.55, -0.03);
  scene.put(kit.house({ w: 0.82, d: 0.62, h: 0.72, roof: 0.56, eave: 0.18, walls: "logs", door: -0.3, windows: [["front", 0.34, 0.4, 0.17, 0.13], ["right", 0, 0.4, 0.16, 0.13]], chimney: { x: 0.46, z: -0.12 }, snow: 1 }), home, { yaw: -0.12 });
  scene.put(new Thing().add(ring(0, 0, 0, 0.095, 0.03), kit.mat("pine")).add(sphere(0, -0.09, 0.02, 0.028), red), [home[0] - 0.35, home[1] + 0.52, home[2] + 0.72]);
  for (let i = 0; i < 9; i++) scene.add(placed(tipped(cylinder(0, 0, 0, 0.055, 0.17), [0, 0, 0], [1, 0, 0], Math.PI / 2), [1.77 + 0.02 * (i % 2), home[1] + 0.06 + Math.floor(i / 3) * 0.105, home[2] - 0.2 + (i % 3) * 0.12 + 0.05 * (Math.floor(i / 3) % 2)], Math.PI / 2), { mat: i % 2 ? wood : dark, tone: 1.1 });

  // ── the snowman ──
  const man = on(-0.35, 0.75, -0.03);
  scene.add(ellipsoid(man[0], man[1] + 0.17, man[2], 0.2, 0.19, 0.2), snow);
  scene.add(together(pole([man[0] - 0.12, man[1] + 0.42, man[2]], [man[0] - 0.36, man[1] + 0.58, man[2] + 0.05], 0.013), pole([man[0] + 0.12, man[1] + 0.42, man[2]], [man[0] + 0.34, man[1] + 0.52, man[2] + 0.08], 0.013)), dark);
  const top = scene.part({ pivot: [man[0], man[1] + 0.32, man[2]] });
  scene.put(
    new Thing()
      .add(sphere(0, 0.08, 0, 0.145), snow)
      .add(together(...[0.03, 0.1].map((y) => sphere(0, y, 0.142 - Math.abs(y - 0.08) * 0.3, 0.018))), dark, { shadow: false })
      .add(ring(0, 0.2, 0, 0.095, 0.036), red)
      .add(capsule([0.08, 0.19, 0.06], [0.11, 0.05, 0.13], 0.032), red)
      .add(sphere(0, 0.3, 0, 0.105), snow)
      .add(together(sphere(-0.038, 0.33, 0.092, 0.015), sphere(0.038, 0.33, 0.092, 0.015)), dark, { shadow: false })
      .add(tipped(cone(0, 0.3, 0.14, 0.022, 0.004, 0.055), [0, 0.3, 0.12], [1, 0, 0], Math.PI / 2), kit.mat("carrot", { surface: "light", gain: 0.72 }), { shadow: false })
      .add(together(cylinder(0, 0.385, 0, 0.13, 0.014), cylinder(0, 0.46, 0, 0.082, 0.075, 0.01)), (_x, y) => (y > 0.395 && y < 0.425 ? red : dark)),
    [man[0], man[1] + 0.32, man[2]],
    { yaw: 0.3, part: top }
  );

  // ── fire, a log to sit on, a sledge ──
  const fire = on(1.35, 1.25);
  scene.put(kit.campfire(), fire);
  for (const [x, z, yaw] of [[1.95, 1.2, 1.4], [1.15, 1.85, 0.2]]) scene.put(new Thing().add(capsule([-0.24, 0.07, 0], [0.24, 0.07, 0], 0.08), wood).add(ellipsoid(0, 0.15, 0, 0.2, 0.03, 0.06), snow), on(x, z), { yaw });
  scene.put(
    new Thing()
      .add(box(0, 0.12, 0, 0.12, 0.014, 0.3, 0.01), (x) => ({ mat: wood, tone: Math.abs(x) < 0.02 ? 0.6 : 1.1 }))
      .add(together(...[-0.11, 0.11].flatMap((x) => [capsule([x, 0.02, -0.3], [x, 0.02, 0.28], 0.016), capsule([x, 0.02, 0.28], [x, 0.17, 0.42], 0.016), pole([x, 0.02, -0.18], [x, 0.12, -0.18], 0.013), pole([x, 0.02, 0.15], [x, 0.12, 0.15], 0.013)])), red),
    on(0.05, 1.75, 0.01),
    { yaw: 0.9 }
  );
  scene.put(kit.lampPost(0.72), on(-0.1, 0.05));

  // ── trees ──
  const shaken = scene.part({ pivot: on(-1.35, -0.55), axis: [1, 0, -0.4] });
  scene.put(kit.pine(1.75, 0.6, { snow: 0.45 }), on(-1.35, -0.55), { part: shaken });
  for (const [x, z, h, r] of [[-0.35, -1.55, 2.05, 0.66], [-2.15, -0.15, 1.3, 0.46], [2.15, -1.15, 1.7, 0.56], [1.35, -2.0, 1.45, 0.5], [-1.45, -1.75, 1.35, 0.48], [2.45, 0.2, 1.05, 0.38], [-2.4, 0.75, 0.75, 0.3]]) scene.put(kit.pine(h, r, { snow: 0.45 }), on(x, z));
  kit.falling(620, [3, 3], (x, z) => ground(x, z) - 0.02, ["snow"], { height: 4.4, wind: 0.6, sway: 0.09, times: 2, inside: (x, z) => flat(x, z) < edge(x, z) });
  for (let i = 0; i < 16; i++) scene.disc({ at: [kit.between(-2.2, 2.2), 0.05 + ground(0, 0), kit.between(-1.6, 2.2)], faces: [0, 1, 0], r: 0.018, mat: kit.mat("glow"), moves: DISC.twinkle, start: kit.rnd(), light: [1, 1, 0, 0] });

  const drop = scene.burst({ at: [-1.35, 1.25, -0.4], count: 120, mat: snow, r: 0.045, speed: 0.75, gravity: 1.7, seconds: 2.2, spread: 1, wide: 0.3, up: 0.35 });
  const sparks = scene.burst({ at: [fire[0], fire[1] + 0.25, fire[2]], count: 46, mat: kit.mat("glow"), r: 0.024, speed: 1.3, gravity: -0.5, seconds: 1.5, spread: 0.5 });
  scene.spot("Shake the tree", [-1.35, 0.95, -0.55], 0.6, act.swing(shaken, 1.8, { turn: 0.13 }), act.burst(drop, 0.1));
  scene.spot("Say hello to the snowman", [man[0], man[1] + 0.45, man[2]], 0.38, act.spin(top, 1.6, 1, { move: [0, 0.16, 0] }));
  scene.spot("Light or put out the fire", [fire[0], fire[1] + 0.2, fire[2]], 0.4, act.lamps(1), act.burst(sparks));
  scene.spot("Switch the cabin's lights", [home[0], home[1] + 0.5, home[2] + 0.4], 0.62, act.lamps(0));
  return scene;
}

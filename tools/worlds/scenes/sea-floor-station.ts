import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, lathe, leaning } from "../extras";
import { Kit } from "../kit";
import { COLOURS, coral, seabed, seaway } from "../sea-floor";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, type Vec3 } from "../shapes";

export function seaFloorStation(): Scene {
  const scene = new Scene("sea-floor-station", "Sea floor station", { ...COLOURS, grass: "#86CC52", pine: "#1F7F96", roof: "#FF8A3C", wood: "#8C6350", bloom: "#D47BE6" });
  scene.about = "A house of domes under the waves, with pancakes, a garden and a jukebox. Something large likes to look in.";
  scene.words = "underwater base research station dome submarine house scientist crew cook kitchen pancake garden greenhouse jukebox penguin bunk sleep giant squid kraken robot crab swordfish post letter diver air lock mill whale ocean sea";
  const kit = new Kit(scene, 2211);
  const { rnd } = kit;
  const sea = seaway(scene, kit);
  const [orange, cream, teal, violet, blue, earth, leaf, lantern, screen, squid, yellow, brown, grey, black, iron, skin] = [
    kit.mat("orange", { surface: "roof", gain: 1.04, glow: 0.46, grain: 0.05 }),
    kit.mat("cream", { surface: "wall", gain: 0.9, glow: 0.62, grain: 0.05 }),
    kit.mat("teal", { surface: "pine", gain: 0.92, glow: 0.56, grain: 0.06 }),
    kit.mat("violet", { surface: "bloom", gain: 0.62, glow: 0.62, grain: 0.05 }),
    kit.mat("blue", { surface: "water", gain: 0.84, glow: 0.58, grain: 0.05 }),
    kit.mat("earth", { surface: "wood", gain: 0.72, glow: 0.4, grain: 0.2 }),
    kit.mat("leaf", { surface: "grass", gain: 1, glow: 0.42, grain: 0.16 }),
    kit.mat("lit2"),
    kit.mat("screen", { surface: "water", gain: 1.5, glow: 0.8, grain: 0.02 }),
    kit.mat("squid", { surface: "bloom", gain: 1, glow: 0.4, grain: 0.1 }),
    kit.mat("yellow", { surface: "light", gain: 0.84, glow: 0.44, grain: 0.05 }),
    kit.mat("brown", { surface: "wood", gain: 1.34, glow: 0.7, grain: 0.03 }),
    kit.mat("grey", { surface: "metal", gain: 1.04, glow: 0.44, grain: 0.05 }),
    kit.mat("black"),
    kit.mat("iron"),
    kit.mat("skin", { surface: "wall", gain: 0.95, glow: 0.74, grain: 0.02 }),
  ];
  const ground = seabed(scene, kit, { hill: (x, z) => 0.18 * clamp((-1.1 - z) * 1.2, 0, 1) * clamp((5.2 - Math.abs(x)) * 1.2, 0, 1) * (1 + 0.6 * noise(x * 1.3, 2, z * 1.4)) });

  // ── the station: a dome with two floors, a garden and a bunk room on legs, an air lock ──
  const CUT = -0.04;
  const [DX, RX, RY] = [0.1, 1.25, 1.62];
  const [GARDEN, BUNKS] = [{ a: -2.5, b: -1.86, y: 0.58 }, { a: 1.96, b: 2.34, y: 0.58 }];
  const POD = 0.47;
  const LOCK = { x: 3.2, r: 0.31, y: 0.74 };
  /** Everything the station is, `t` thinner all round. */
  const domeOf = (t: number) => { const [front, back] = [ellipsoid(DX, 0, CUT, RX - t, RY - t, 0.44 - t), ellipsoid(DX, 0, CUT, RX - t, RY - t, 0.96 - t)]; return (x: number, y: number, z: number) => (z > CUT ? front : back).dist(x, y, z); };
  const podOf = ({ a, b, y: up }: typeof GARDEN, t: number) => (x: number, y: number, z: number) => (Math.hypot(Math.max(a - x, 0, x - b), y - up, (z - CUT) * (z > CUT ? 1.5 : 0.9)) - POD + t) * 0.68;
  const tubeOf = (from: number, to: number, t: number) => (x: number, y: number, z: number) => Math.max(flat(y - 0.46, z + 0.2) - 0.19 + t, from - x, x - to);
  const lockOf = (t: number) => (x: number, y: number, z: number) => Math.hypot(x - LOCK.x, Math.max(0, y - LOCK.y) * 1.1, z + 0.12) - LOCK.r + t;
  const all = (t: number) => { const parts = [domeOf(t), podOf(GARDEN, t), podOf(BUNKS, t), tubeOf(-1.62 - t, -0.9 + t, t), tubeOf(1.0 - t, 1.76 + t, t), lockOf(t)]; return (x: number, y: number, z: number) => Math.min(...parts.map((p) => p(x, y, z))); };
  const [outer, inner] = [all(0), all(0.065)];
  /** The windows cut into the front: below 0 is open. */
  const opened = (x: number, y: number) => Math.min(
    Math.max((Math.hypot((x - DX) / (RX * 0.88), y / (RY * 0.88)) - 1) * 0.95, 0.09 - y),
    ...[GARDEN, BUNKS].map(({ a, b, y: up }) => Math.max(Math.hypot(Math.max(a - x, 0, x - b), y - up) - POD + 0.075, up - 0.31 - y))
  );
  const hatchway = (x: number, y: number) => flat(x - LOCK.x, y - 0.42) - 0.2;
  const [PORT, PORT_R] = [[DX, 0.99], 0.2];
  const seam = (v: number) => fract(v) < 0.05;
  const shell = new Thing().add(
    shape((x, y, z) => {
      const wall = Math.max(outer(x, y, z), -inner(x, y, z), -0.02 - y);
      return Math.max(wall, -Math.max(opened(x, y), CUT - z), -Math.max(hatchway(x, y), 0.02 - z), -Math.max(flat(x - PORT[0], y - PORT[1]) - PORT_R, z + 0.4));
    }, [0.2, 0.8, -0.2], 3.5),
    (x, y, z, _nx, ny): Paint => {
      if (inner(x, y, z) < 0.012) {
        if (x < -1.25) return { mat: violet, tone: seam(x / 0.24) ? 0.8 : 1 };
        if (x > 2.86) return { mat: iron, tone: 1.1 };
        if (x > 1.35) return { mat: blue, tone: seam(x / 0.24) ? 0.8 : 1 };
        if (y > 0.74) return { mat: teal, tone: seam(Math.atan2(x - DX, z - 0.4) / 0.42) ? 0.7 : 1 };
        return y > 0.3 && y < 0.35 ? orange : { mat: cream, tone: fract(x / 0.12) < 0.5 ? 0.96 : 1.04 };
      }
      if (z > CUT - 0.02 && (opened(x, y) < 0.04 || (x > 2.8 && hatchway(x, y) < 0.045))) return orange;
      if (x > 2.88) return { mat: Math.abs(y - 0.8) < 0.035 ? orange : sea.pale, tone: 0.94 };
      if (x < -1.3 || x > 1.5) return seam((x + 0.1) / 0.32) ? { mat: grey, tone: 0.8 } : { mat: sea.pale, tone: ny < -0.3 ? 0.8 : 0.96 };
      if (Math.abs(y - 0.74) < 0.03) return { mat: orange, tone: 1 };
      return seam(Math.atan2(x - DX, z + 0.3) / 0.5) || Math.abs(y - 1.3) < 0.012 ? { mat: grey, tone: 0.86 } : { mat: sea.pale, tone: 0.97 };
    }
  );
  // Floors, and what the garden grows in.
  const floor = (y: number, thick: number, x0: number, x1: number) => shape((x, Y, z) => Math.max(inner(x, Y, z) - 0.02, Math.abs(Y - y + thick / 2) - thick / 2, z - CUT - 0.05, x0 - x, x - x1), [(x0 + x1) / 2, y, -0.3], (x1 - x0) / 2 + 0.6);
  shell.add(floor(0.1, 0.12, -1.15, 1.35), (x, _y, z, _nx, up): Paint => (up > 0.5 ? { mat: (Math.floor(x / 0.12) + Math.floor(z / 0.12)) % 2 ? sea.pale : teal, tone: 0.92 } : orange));
  shell.add(floor(0.77, 0.06, -1.1, 1.3), (x, _y, _z, _nx, up): Paint => (up > 0.5 ? { mat: grey, tone: seam(x / 0.2) ? 0.7 : 0.9 } : orange));
  shell.add(floor(BUNKS.y - 0.29, 0.2, 1.5, 2.85), (x, _y, _z, _nx, up): Paint => (up > 0.5 ? { mat: grey, tone: seam(x / 0.18) ? 0.7 : 0.95 } : orange));
  shell.add(floor(GARDEN.y - 0.24, 0.24, -3, -1.36), (x, y, z): Paint => ({ mat: earth, tone: 1 + 0.4 * noise(x * 14, y * 14, z * 14) }));
  for (const { a, b } of [GARDEN, BUNKS]) for (const x of [a - 0.1, b + 0.1]) for (const z of [-0.36, 0.14]) shell.add(together(pole([x, 0.24, z], [x, 0.02, z], 0.03), cylinder(x, 0.02, z, 0.07, 0.018, 0.006)), { mat: orange, tone: 0.9 });
  scene.put(shell, [0, 0, 0]);
  // The round window at the back of the control room.
  scene.add(tipped(ring(PORT[0], PORT[1], -0.63, PORT_R, 0.026), [PORT[0], PORT[1], -0.63], [1, 0, 0], Math.PI / 2 - 0.35), orange);
  // Mast, dish and a light for ships.
  scene.add(together(pole([DX, 1.56, -0.1], [DX, 2.06, -0.1], 0.02, 0.012), pole([DX - 0.14, 1.78, -0.1], [DX + 0.14, 1.78, -0.1], 0.01), pole([DX - 0.09, 1.9, -0.1], [DX + 0.09, 1.9, -0.1], 0.009)), grey);
  scene.add(sphere(DX, 2.09, -0.1, 0.034), { mat: sea.red, tone: 1.2 }, { shadow: false });
  scene.put(leaning(new Thing().add(lathe([0, 0, 0], [[0, 0.02], [0.03, 0.09], [0.075, 0.13]]), { mat: sea.pale, tone: 0.95 }).add(pole([0, 0, 0], [0, 0.12, 0], 0.008), orange), [0, 0, 1], 0.7), [DX + 0.56, 1.5, -0.06]);

  // ── the crew ──
  const crew = (coat: number, o: { skin?: number; hair?: number; sits?: boolean; hands?: [Vec3, Vec3] } = {}): Thing => {
    const low = o.sits ? -0.09 : 0;
    const t = new Thing();
    t.add(together(...[-1, 1].map((s) => (o.sits ? capsule([s * 0.035, 0.08, 0.01], [s * 0.04, 0.08, 0.12], 0.028) : capsule([s * 0.036, 0.02, 0], [s * 0.032, 0.15, 0], 0.029)))), { mat: coat, tone: 0.72 });
    t.add(melted(0.03, cone(0, 0.215 + low, 0, 0.08, 0.046, 0.08), sphere(0, 0.275 + low, 0, 0.046)), (_x, y) => ({ mat: coat, tone: Math.abs(y - low - 0.19) < 0.014 ? 0.7 : 1 }));
    (o.hands ?? [[-0.1, 0.16 + low, 0.04], [0.1, 0.16 + low, 0.04]]).forEach((hand, i) => t.add(capsule([(i ? 1 : -1) * 0.06, 0.27 + low, 0.005], hand, 0.021), coat).add(sphere(...hand, 0.022), o.skin ?? skin));
    const y = 0.37 + low;
    t.add(sphere(0, y, 0, 0.078), o.skin ?? skin).add(shape((X, Y, z) => Math.max(ellipsoid(0, y + 0.012, -0.012, 0.086, 0.084, 0.084).dist(X, Y, z), y + 0.03 - Y + 0.6 * Math.min(0, z - 0.02)), [0, y, 0], 0.1), { mat: o.hair ?? black, tone: 1.3 });
    for (const s of [-1, 1]) t.disc({ at: [s * 0.029, y + 0.002, 0.08], faces: [s * 0.2, 0.1, 1], r: 0.0125, mat: black, light: [1, 1, 0, 0] });
    return t;
  };

  // ── the canteen: a cook, two at the table, and a penguin at the jukebox ──
  const F = 0.1;
  scene.put(new Thing()
    .add(box(0, 0.105, 0, 0.3, 0.105, 0.11, 0.012), (x, y, _z, _nx, up, front): Paint => (up > 0.5 ? grey : front > 0.5 && Math.abs(x + 0.13) < 0.09 && y > 0.04 && y < 0.15 ? { mat: iron, tone: 1.4 } : { mat: orange, tone: seam((x + 0.02) / 0.2) ? 0.7 : 0.96 }))
    .add(cylinder(-0.13, 0.222, 0.01, 0.075, 0.012, 0.006), { mat: black, tone: 2.2 })
    .add(pole([-0.06, 0.23, 0.03], [0.02, 0.25, 0.1], 0.0115), { mat: black, tone: 2.2 })
    .add(together(cylinder(0.12, 0.225, 0, 0.055, 0.008), ...[0.24, 0.252, 0.264, 0.276].map((y) => cylinder(0.12, y, 0, 0.046, 0.005))), (_x, y): Paint => (y < 0.236 ? sea.pale : { mat: yellow, tone: fract(y / 0.012) < 0.5 ? 0.9 : 1.1 }))
    .add(cylinder(0.24, 0.26, -0.02, 0.028, 0.045, 0.008), sea.red), [-0.62, F, -0.24]);
  scene.put(crew(sea.pale, { skin: brown, hands: [[-0.06, 0.25, 0.16], [0.13, 0.2, 0.06]] }).add(melted(0.02, cylinder(0, 0.452, 0, 0.062, 0.026, 0.01), sphere(-0.03, 0.5, 0, 0.046), sphere(0.035, 0.5, 0.01, 0.046), sphere(0, 0.51, -0.02, 0.046)), sea.pale), [-0.6, F - 0.08, -0.42], { yaw: 0.1 });
  const pancake = scene.part({ pivot: [-0.75, F + 0.25, -0.23], axis: [1, 0, 0] });
  scene.add(cylinder(-0.75, F + 0.246, -0.23, 0.056, 0.01, 0.006), (_x, y) => ({ mat: yellow, tone: y > F + 0.246 ? 1.1 : 0.8 }), { part: pancake });
  scene.put(new Thing()
    .add(cylinder(0, 0.19, 0, 0.17, 0.013, 0.006), { mat: sea.pale, tone: 1 }).add(together(pole([0, 0.18, 0], [0, 0.01, 0], 0.022), cylinder(0, 0.01, 0, 0.08, 0.01, 0.004)), grey)
    .add(together(...[-1, 1].map((s) => cylinder(s * 0.09, 0.207, 0.02, 0.045, 0.006))), blue).add(together(...[-1, 1].map((s) => cylinder(s * 0.09, 0.218, 0.02, 0.031, 0.006))), yellow)
    .add(cylinder(0, 0.235, -0.05, 0.02, 0.034, 0.004), sea.red), [0.14, F, -0.2]);
  for (const [x, coat, hair, tan, yaw] of [[-0.14, teal, yellow, skin, 1.0], [0.42, orange, black, brown, -1.0]] as const) scene.put(crew(coat, { skin: tan, hair, sits: true, hands: [[-0.06, 0.17, 0.12], [0.07, 0.17, 0.12]] }).add(cylinder(0, 0.045, -0.01, 0.062, 0.045, 0.006), grey), [x, F, -0.22], { yaw });
  const JUKE: Vec3 = [0.88, F, -0.34];
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(y > 0.24 ? flat(x, y - 0.24) - 0.135 : Math.abs(x) - 0.135, Math.abs(z) - 0.07, -y) * 0.95, [0, 0.19, 0], 0.26), (x, y, _z, _nx, _up, front): Paint => {
      if (front < 0.5) return { mat: sea.red, tone: 0.9 };
      const r = y > 0.24 ? flat(x, y - 0.24) : Math.abs(x);
      return r > 0.1 ? { mat: fract(y / 0.07) < 0.5 ? lantern : squid, tone: 1.1 } : y > 0.2 ? { mat: screen, tone: 1 } : { mat: fract(x / 0.05) < 0.4 ? yellow : sea.red, tone: 0.9 };
    }), JUKE, { yaw: -0.2 });
  const dance = scene.part({ pivot: [0.66, F, -0.06], axis: [0, 0, 1], swing: 0.09, beats: 10 });
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.115, 0, 0.078, 0.105, 0.07), sphere(0, 0.235, 0.005, 0.06)), (x, y, z): Paint => (z > 0.02 && Math.abs(x) < 0.052 && y < 0.25 && !(y > 0.225 && Math.abs(x) < 0.012) ? sea.pale : { mat: black, tone: 1.8 }))
    .add(together(cone(0, 0.222, 0.075, 0.02, 0.012, 0.012), ...[-1, 1].map((s) => ellipsoid(s * 0.038, 0.012, 0.035, 0.032, 0.012, 0.045))), orange)
    .add(together(...[-1, 1].map((s) => tipped(ellipsoid(s * 0.1, 0.13, 0, 0.016, 0.07, 0.034), [s * 0.08, 0.18, 0], [0, 0, 1], s * 0.7))), { mat: black, tone: 1.8 })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.026, 0.25, 0.056, 0.01))), black, { shadow: false }), [0.66, F, -0.06], { yaw: 0.15, size: 1.1, part: dance });
  const NOTE = ["0011", "0010", "0010", "1110", "1110"];
  const notes = burstOf(scene, { speed: 0.09, gravity: -0.3, seconds: 3.4 }, [[0.5, 0.42, 0], [0.92, 0.55, 0.12], [0.66, 0.66, 0.3], [1.08, 0.4, 0.42]].flatMap(([x, y, start], k) => NOTE.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [x + i * 0.036, y - j * 0.036, 0.24] as Vec3, faces: [k % 2 ? 0.4 : -0.3, 0.3, 0.2] as Vec3, r: 0.0255, mat: [squid, yellow, sea.pale, orange][k], start, light: [1, 1, 0, 0] as [number, number, number, number] }] : [])))));
  scene.lamp([0.3, 0.6, 0.02], { reach: 0.95, power: 0.85, group: 1 });
  scene.put(new Thing().add(pole([0, 0.05, 0], [0, 0, 0], 0.008), black).add(cone(0, -0.02, 0, 0.066, 0.02, 0.026), orange).add(sphere(0, -0.05, 0, 0.028), lantern, { shadow: false }), [0.14, 0.66, -0.16]);

  // ── the control room, and what looks in ──
  const UP = 0.77;
  scene.put(new Thing()
    .add(box(0, 0.085, 0, 0.2, 0.085, 0.085, 0.01), (x, _y, _z, _nx, up): Paint => (up > 0.5 ? { mat: grey, tone: 0.9 } : { mat: orange, tone: seam(x / 0.13) ? 0.7 : 0.95 }))
    .add(together(box(-0.09, 0.235, -0.05, 0.085, 0.062, 0.018, 0.008), box(0.1, 0.225, -0.05, 0.075, 0.05, 0.018, 0.008)), (x, y, _z, _nx, _ny, nz): Paint => {
      const [u, v] = x < 0.01 ? [(x + 0.09) / 0.085, (y - 0.235) / 0.062] : [(x - 0.1) / 0.075, (y - 0.225) / 0.05];
      if (nz < 0.5 || Math.abs(u) > 0.84 || Math.abs(v) > 0.78) return { mat: iron, tone: 1.5 };
      return Math.abs(v - 0.4 * Math.sin(u * 6)) < 0.22 ? { mat: yellow, tone: 1.2 } : { mat: screen, tone: 0.62 };
    }), [-0.47, UP, -0.36], { yaw: 0.3 });
  const watch = scene.part({ pivot: [DX, UP, -0.2], axis: [0, 1, 0] });
  scene.put(crew(orange, { hair: brown, sits: true, hands: [[-0.09, 0.15, 0.12], [0.08, 0.15, 0.12]] }).add(cylinder(0, 0.05, 0, 0.06, 0.05, 0.006), black), [-0.17, UP, -0.06], { yaw: -0.5, part: watch });
  scene.put(crew(yellow, { hair: sea.red, hands: [[-0.09, 0.2, 0.07], [0.11, 0.22, 0.06]] }), [0.5, UP, -0.3], { yaw: -0.25, part: watch });
  // A goldfish of their own.
  scene.put(new Thing()
    .add(together(cylinder(0, 0.08, 0, 0.05, 0.08, 0.008), cylinder(0, 0.165, 0, 0.075, 0.008)), { mat: orange, tone: 0.9 })
    .add(sphere(0, 0.245, 0, 0.074), { mat: screen, tone: 0.78 })
    .add(ellipsoid(0.006, 0.24, 0.074, 0.032, 0.021, 0.012), { mat: orange, tone: 1.25 }, { shadow: false }).add(ellipsoid(-0.036, 0.243, 0.07, 0.014, 0.022, 0.008), { mat: orange, tone: 1.15 }, { shadow: false }), [0.78, UP, -0.18]);
  scene.lamp([0.1, 1.24, 0.0], { reach: 0.75, power: 0.7, group: 1 });

  const eye = scene.part({ pivot: [DX, 0.9, -1.12], axis: [0, 0, 1], shown: [0, 0.76, 0] });
  const RISE = 0.76;
  const E: Vec3 = [DX, 0.9 - RISE, -1.18];
  const beastly = new Thing()
    .add(ellipsoid(0, -0.05, -0.16, 0.5, 0.5, 0.3), (x, y, z): Paint => ({ mat: squid, tone: noise(x * 9, y * 9, z * 9) > 0.4 ? 0.7 : 0.94 }))
    .add(sphere(0, 0, 0.0, 0.225), (x, y, z): Paint => { const r = flat(x + 0.01, y - 0.02); return z < 0.06 ? { mat: squid, tone: 0.7 } : r < 0.085 ? { mat: black, tone: 0.8 } : { mat: r < 0.13 ? orange : yellow, tone: 1.15 }; })
    .disc({ at: [-0.05, 0.075, 0.22], faces: [-0.1, 0.2, 1], r: 0.028, mat: sea.pale, light: [1, 1, 0, 0] });
  // Its arms: they come up behind the dome and curl.
  for (const [x, top, curl, r] of [[-0.92, 0.12, -1, 0.09], [-0.5, 0.76, 1, 0.1], [0.66, 0.8, -1, 0.1], [1.02, 0.16, 1, 0.09]] as const) {
    const at = (s: number): Vec3 => {
      // `s` runs from the root to the tip, which rolls up in a spiral.
      if (s < 0.6) return [x + 0.05 * Math.sin(s * 7), -1.1 + (top + 1.1) * (s / 0.6), 0.02];
      const a = ((s - 0.6) / 0.4) * 5.2;
      const w = 0.15 * (1 - a / 7.4);
      return [x + 0.05 * Math.sin(4.2) + curl * (0.15 - w * Math.cos(a)), top + w * Math.sin(a), 0.02 + 0.03 * a];
    };
    const thick = (s: number) => r * (1 - 0.72 * s);
    beastly.add(together(...Array.from({ length: 26 }, (_, i) => pole(at(i / 26), at((i + 1) / 26), thick(i / 26), thick((i + 1) / 26)))), (_x, y): Paint => ({ mat: squid, tone: 1.02 + 0.12 * Math.sin(y * 40) }));
    for (let s = 0.3; s < 0.98; s += 0.028) { const [ax, ay, az] = at(s); beastly.disc({ at: [ax - curl * thick(s) * 0.1, ay, az + thick(s) + 0.012], faces: [0, 0.1, 1], r: thick(s) * 0.42, mat: sea.pale, tone: 0.95 }); }
  }
  scene.put(beastly, E, { part: eye });

  // ── the garden under its lamps ──
  const G = GARDEN.y - 0.24;
  const grown = scene.part({ pivot: [-2.2, G, -0.2], axis: [0, 0, 1], swing: 0.02, beats: 4 });
  for (const [i, x] of [-2.72, -2.52, -2.32].entries()) {
    const plant = new Thing().add(pole([0, 0, 0], [0, 0.36, 0], 0.0085), { mat: earth, tone: 1.6 });
    for (let k = 0; k < 9; k++) { const y = 0.05 + k * 0.036; const s = k % 2 ? 1 : -1; plant.disc({ at: [s * 0.045, y, 0.02], faces: unitOf(s), r: 0.033, mat: leaf, tone: 0.86 + 0.04 * k }); }
    plant.add(together(...[[-0.03, 0.12], [0.045, 0.19], [-0.045, 0.25], [0.02, 0.31]].map(([X, Y]) => sphere(X, Y, 0.045, 0.027))), { mat: i === 1 ? yellow : sea.red, tone: 1.1 });
    scene.put(plant, [x, G, -0.22 - 0.05 * (i % 2)], { part: grown });
  }
  for (let k = 0; k < 5; k++) {
    const x = -2.76 + k * 0.17;
    scene.put(k % 2 ? new Thing().add(cone(0, 0.01, 0, 0.02, 0.028, 0.03), orange).add(together(...[-1, 0, 1].map((s) => pole([0, 0.03, 0], [s * 0.03, 0.1, 0], 0.0085))), leaf) : new Thing().add(ellipsoid(0, 0.03, 0, 0.055, 0.045, 0.05), (X, _y, Z) => ({ mat: leaf, tone: fract(Math.atan2(X, Z) * 1.6) < 0.4 ? 0.8 : 1.16 })), [x, G + 0.005, -0.03], { part: grown });
  }
  scene.put(crew(teal, { hair: brown, hands: [[-0.17, 0.22, 0.06], [0.08, 0.19, 0.07]] })
    .add(together(cylinder(0, 0.44, 0, 0.115, 0.01, 0.006), cone(0, 0.46, 0, 0.06, 0.036, 0.03)), { mat: yellow, tone: 0.95 })
    .add(melted(0.008, cylinder(-0.2, 0.2, 0.07, 0.042, 0.04, 0.006), pole([-0.23, 0.2, 0.07], [-0.31, 0.25, 0.07], 0.0125)), sea.red), [-1.83, G, -0.16], { yaw: 0.1 });
  scene.add(together(...[-2.6, -2.28, -1.96].map((x) => capsule([x - 0.11, GARDEN.y + 0.335, -0.1], [x + 0.11, GARDEN.y + 0.335, -0.1], 0.021))), { mat: lantern, tone: 1 }, { shadow: false });
  scene.lamp([-2.4, GARDEN.y + 0.24, 0.0], { reach: 0.7, power: 0.6, group: 1 });
  const water = scene.burst({ at: [-2.16, G + 0.27, -0.06], count: 70, mat: kit.mat("splash"), r: 0.0155, speed: 0.5, gravity: 1.3, seconds: 1.5, spread: 0.5, wide: 0.05, way: [-0.9, 0.55, 0.1] });

  // ── the bunk room: a cat above, a sleeper below ──
  const B = BUNKS.y - 0.29;
  scene.put(new Thing()
    .add(together(...[0.075, 0.345].map((y) => box(0, y, 0, 0.29, 0.016, 0.12, 0.005)), ...[-0.28, 0.28].map((x) => box(x, 0.24, 0.1, 0.014, 0.24, 0.014, 0.004))), { mat: orange, tone: 0.9 })
    .add(together(...[0.105, 0.375].map((y) => box(0, y, 0, 0.265, 0.018, 0.105, 0.014))), sea.pale), [1.96, B, -0.26]);
  scene.put(kit.cat(kit.mat("ginger"), { curled: true }), [1.98, B + 0.39, -0.22], { size: 0.62 });
  const sleeper = scene.part({ pivot: [2.12, B + 0.12, -0.22], axis: [0, 0, 1], move: [0, 0.006, 0], beats: 4 });
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0.06, 0.03, 0, 0.17, 0.05, 0.085), sphere(-0.02, 0.05, 0, 0.06)), (x): Paint => ({ mat: fract(x / 0.07) < 0.5 ? sea.red : cream, tone: 1 }))
    .add(sphere(-0.16, 0.055, 0.0, 0.07), skin).add(shape((x, y, z) => Math.max(sphere(-0.165, 0.06, -0.008, 0.076).dist(x, y, z), x + 0.155), [-0.17, 0.06, 0], 0.09), { mat: brown, tone: 0.7 })
    .disc({ at: [-0.15, 0.06, 0.071], faces: [0, 0.1, 1], r: 0.0085, mat: black }).disc({ at: [-0.137, 0.06, 0.071], faces: [0, 0.1, 1], r: 0.0085, mat: black }), [2.0, B + 0.12, -0.22], { part: sleeper });
  const CLOCK: Vec3 = [2.5, B + 0.4, -0.36];
  const clock = scene.part({ pivot: CLOCK, axis: [0, 0, 1] });
  scene.put(new Thing().add(tipped(cylinder(0, 0, 0, 0.075, 0.025, 0.008), [0, 0, 0], [1, 0, 0], Math.PI / 2), (x, y, _z, _nx, _ny, nz): Paint => (nz > 0.5 && flat(x, y) < 0.056 ? ((Math.abs(x) < 0.0085 && y > -0.004) || (Math.abs(y) < 0.0085 && x > -0.004 && x < 0.036) ? black : sea.pale) : sea.red)).add(together(sphere(-0.05, 0.075, 0, 0.026), sphere(0.05, 0.075, 0, 0.026)), yellow), CLOCK, { part: clock });
  scene.put(new Thing().add(box(0, 0.12, 0, 0.1, 0.12, 0.08, 0.01), (_x, y, _z, _nx, _ny, nz): Paint => (nz > 0.5 && fract(y / 0.08) < 0.14 ? iron : { mat: cream, tone: 0.95 })).add(together(sphere(-0.03, 0.27, 0.0, 0.034), sphere(0.03, 0.26, 0.02, 0.028)), leaf), [2.52, B, -0.24]);
  const ring1 = burstOf(scene, { speed: 0.3, gravity: 0, seconds: 1.4 }, [0, 0.25, 0.5].flatMap((start) => Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return { at: [CLOCK[0] + Math.cos(a) * 0.1, CLOCK[1] + Math.sin(a) * 0.1, 0.2] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.1] as Vec3, r: 0.019, mat: i % 2 ? yellow : sea.pale, start, light: [1, 1, 0, 0] as [number, number, number, number] }; })));
  scene.lamp([2.2, B + 0.62, 0.0], { reach: 0.65, power: 0.6, group: 1 });
  scene.add(capsule([2.24, BUNKS.y + 0.335, -0.1], [2.5, BUNKS.y + 0.335, -0.1], 0.021), { mat: lantern, tone: 1 }, { shadow: false });

  // ── the air lock and its diver ──
  const HINGE: Vec3 = [LOCK.x - 0.2, 0.42, 0.21];
  const hatch = scene.part({ pivot: HINGE, axis: [0, 1, 0] });
  scene.put(new Thing()
    .add(tipped(cylinder(0, 0, 0, 0.205, 0.026, 0.01), [0, 0, 0], [1, 0, 0], Math.PI / 2), (x, y, _z, _nx, _ny, nz): Paint => { const r = flat(x, y); return Math.abs(nz) > 0.5 && r > 0.165 ? orange : { mat: grey, tone: 1 }; })
    .with(handwheel()), [LOCK.x, 0.42, 0.215], { part: hatch });
  const diver = scene.part({ pivot: [LOCK.x, 0.42, -0.12], axis: [0, 0, 1], shown: [-0.42, 0.72, 0.55] });
  scene.put(leaning(new Thing()
    .add(melted(0.025, capsule([0, 0, -0.05], [0, 0, 0.06], 0.052), sphere(0, 0.012, 0.13, 0.06)), yellow)
    .add(together(capsule([-0.03, -0.01, -0.06], [-0.035, -0.02, -0.15], 0.022), capsule([0.03, -0.01, -0.06], [0.035, 0, -0.15], 0.022)), { mat: yellow, tone: 0.8 })
    .add(together(...[-1, 1].map((s) => capsule([s * 0.05, 0, 0.05], [s * 0.05, -0.03, 0.14], 0.018))), yellow)
    .add(ellipsoid(0, 0.014, 0.165, 0.046, 0.04, 0.036), { mat: screen, tone: 0.9 })
    .add(capsule([0, 0.066, -0.05], [0, 0.066, 0.05], 0.03), sea.red), [1, 0, 0], -1.35), [LOCK.x, 0.42, -0.14], { yaw: -0.5, part: diver, size: 1.15 });
  const breath = scene.burst({ at: [LOCK.x, 0.44, 0.3], count: 54, mat: kit.mat("splash"), r: 0.026, speed: 0.5, gravity: -0.55, seconds: 2.6, spread: 0.8, wide: 0.14 });
  scene.add(sphere(LOCK.x, 1.08, -0.1, 0.036), { mat: lantern, tone: 1 }, { shadow: false });
  scene.lamp([LOCK.x, 1.08, -0.06], { reach: 0.55, power: 0.6, halo: 0.13, group: 1 });

  // ── outside: a swordfish with the post, a robot crab, a field of weed and its scarecrow, a mill ──
  const BOX: Vec3 = [1.5, 0, 0.5];
  scene.put(new Thing().add(pole([0, 0, 0], [0, 0.42, 0], 0.02), iron).add(melted(0.004, box(0, 0.48, 0, 0.085, 0.07, 0.065, 0.008), tipped(cylinder(0, 0.55, 0, 0.064, 0.085, 0.004), [0, 0.55, 0], [0, 0, 1], Math.PI / 2)), (x, y, _z, _nx, _ny, nz): Paint => (nz > 0.6 && Math.abs(y - 0.53) < 0.011 && Math.abs(x) < 0.055 ? black : { mat: sea.red, tone: 1 })).with(envelope()), BOX);
  const P: Vec3 = [2.72, 1.52, -0.32];
  const post = scene.part({ pivot: P, axis: [0, 0, 1], swing: 0.05, move: [0.03, 0.03, 0], beats: 3 });
  scene.put(swordfish(), P, { part: post, size: 1.06 });
  const letters = burstOf(scene, { speed: 0.36, gravity: 0.3, seconds: 2 }, [[-0.5, 1], [0.1, 1.2], [0.6, 0.8]].flatMap(([wx, wy], k) => Array.from({ length: 28 }, (_, i) => { const [u, v] = [(i % 7) - 3, Math.floor(i / 7) - 1.5]; return { at: [BOX[0] + (k - 1) * 0.12 + u * 0.021, 0.66 + v * 0.021 + 0.04 * k, 0.6] as Vec3, faces: [wx, wy, 0.35] as Vec3, r: 0.0155, mat: Math.abs(Math.abs(u) - (v + 1.5)) < 0.6 ? sea.red : sea.pale, start: 0.08 * k, light: [1, 1, 0, 0] as [number, number, number, number] }; })));
  function swordfish(): Thing {
    const t = new Thing()
      .add(melted(0.03, ellipsoid(0.02, 0, 0, 0.36, 0.105, 0.075), ellipsoid(0.36, 0.01, 0, 0.12, 0.034, 0.026)), (x, y): Paint => (y < -0.028 - 0.03 * clamp(x * 3, -1, 1) ? sea.pale : { mat: blue, tone: 0.86 }))
      .add(pole([-0.32, -0.005, 0], [-0.72, 0.01, 0], 0.024, 0.0095), { mat: grey, tone: 1 })
      .add(together(
        shape((x, y, z) => Math.max(Math.abs(z) - 0.012, 0.06 - y, y - 0.27 + 1.7 * Math.abs(x + 0.13 - 0.35 * (y - 0.1)) ** 1.15, -0.2 - x) * 0.6, [-0.08, 0.16, 0], 0.17),
        ...[1, -1].map((s) => tipped(ellipsoid(0.56, s * 0.07, 0, 0.036, 0.13, 0.012), [0.5, 0, 0], [0, 0, 1], -s * 0.45)),
        tipped(ellipsoid(-0.12, -0.12, 0.06, 0.03, 0.1, 0.01), [-0.12, -0.06, 0.06], [0, 0, 1], 0.7)
      ), { mat: blue, tone: 0.7 })
      .add(sphere(-0.245, 0.022, 0.056, 0.0235), sea.pale, { shadow: false }).disc({ at: [-0.25, 0.022, 0.082], faces: [-0.1, 0, 1], r: 0.013, mat: black, light: [1, 1, 0, 0] })
      // His cap, his bag, and today's letters on his sword.
      .add(melted(0.01, ellipsoid(-0.2, 0.1, 0, 0.066, 0.034, 0.056), box(-0.27, 0.09, 0, 0.034, 0.006, 0.04, 0.004)), sea.red)
      .add(box(0.1, -0.05, 0.085, 0.075, 0.056, 0.022, 0.012), { mat: brown, tone: 0.9 }).add(box(0.1, -0.026, 0.108, 0.07, 0.024, 0.006, 0.004), { mat: earth, tone: 1.4 });
    for (const [i, x] of [-0.44, -0.52, -0.6].entries()) t.add(tipped(box(x, 0.0, 0.004, 0.048, 0.034, 0.005, 0.002), [x, 0, 0], [0, 0, 1], 0.5 - 0.3 * i), (X, y, _z, _nx, _ny, nz): Paint => (nz > 0.5 && flat(X - x, y) < 0.014 ? sea.red : { mat: i === 1 ? yellow : sea.pale, tone: 1.05 }));
    return t;
  }

  const R: Vec3 = [-1.35, 0, 0.5];
  const robot = scene.part({ pivot: R, axis: [0, 1, 0], move: [0.02, 0, 0], beats: 6 });
  scene.put(new Thing()
    .add(melted(0.02, ellipsoid(0, 0.12, 0, 0.15, 0.07, 0.1), box(0, 0.1, 0, 0.12, 0.035, 0.09, 0.02)), (x, y): Paint => (Math.abs(y - 0.105) < 0.014 ? iron : { mat: orange, tone: seam((x + 0.02) / 0.1) ? 0.76 : 1 }))
    .add(together(...[-1, 1].flatMap((s) => [-0.05, 0.02, 0.08].map((z) => melted(0.006, pole([s * 0.11, 0.1, z * 0.6], [s * 0.19, 0.14, z], 0.013), pole([s * 0.19, 0.14, z], [s * 0.225, 0, z * 1.2], 0.013, 0.009))))), { mat: grey, tone: 0.8 })
    .add(together(...[-1, 1].map((s) => melted(0.008, pole([s * 0.11, 0.12, 0.07], [s * 0.19, 0.2, 0.12], 0.016), tipped(ellipsoid(s * 0.2, 0.265, 0.13, 0.026, 0.055, 0.02), [s * 0.2, 0.22, 0.13], [0, 0, 1], -s * 0.35), tipped(ellipsoid(s * 0.215, 0.255, 0.13, 0.016, 0.042, 0.016), [s * 0.2, 0.22, 0.13], [0, 0, 1], s * 0.5)))), { mat: orange, tone: 1.1 })
    .add(together(...[-1, 1].map((s) => pole([s * 0.045, 0.17, 0.04], [s * 0.05, 0.235, 0.05], 0.0095))), iron)
    .add(together(...[-1, 1].map((s) => sphere(s * 0.05, 0.255, 0.055, 0.031))), { mat: yellow, tone: 1.2 }, { shadow: false })
    .add(pole([0, 0.18, -0.04], [0.03, 0.36, -0.05], 0.006), iron).add(sphere(0.03, 0.37, -0.05, 0.017), { mat: sea.red, tone: 1.2 }), R, { part: robot, size: 1.12, yaw: 0.12 });
  const DIG = 2.05;
  const puff = scene.burst({ at: [R[0] + DIG + 0.1, 0.08, R[2] + 0.14], count: 60, mat: kit.mat("sand"), r: 0.034, speed: 0.55, gravity: 0.35, seconds: 1.7, spread: 0.7, wide: 0.12 });
  for (const [x, z, mat] of [[0.95, 0.72, squid], [1.05, 0.62, yellow], [0.86, 0.6, orange]] as const) scene.put(new Thing().add(ellipsoid(0, 0.02, 0, 0.05, 0.032, 0.045), (X, _y, Z): Paint => ({ mat, tone: fract(Math.atan2(X, Z + 0.05) * 3) < 0.4 ? 0.8 : 1.1 })), [x, 0, z]);

  // Weed in rows, and an old diving suit on a stick that keeps the fish away.
  for (let row = 0; row < 3; row++) for (let k = 0; k < 9; k++) {
    const [x, z] = [-3.66 + k * 0.17, 0.3 + row * 0.22];
    if (row === 0 && Math.abs(x + 3.15) < 0.14) continue;
    for (let b = 0; b < 4; b++) for (let y = 0; y < 0.19; y += 0.017) scene.disc({ at: [x + (b - 1.5) * (0.012 + y * 0.32), y, z + 0.02 * Math.sin(b * 3)], faces: [0, 0.3, 1], r: 0.019 * (1 - 1.8 * y), mat: leaf, tone: 0.7 + 2.2 * y, moves: DISC.sway, start: clamp(y * 2, 0, 1) });
  }
  for (let row = 0; row < 3; row++) scene.add(box(-2.98, 0.0, 0.3 + row * 0.22, 0.78, 0.022, 0.045, 0.02), { mat: earth, tone: 1.3 });
  scene.put(new Thing()
    .add(together(pole([0, 0, 0], [0, 0.36, 0], 0.016), pole([-0.24, 0.33, 0], [0.24, 0.35, 0], 0.013)), { mat: earth, tone: 1.8 })
    .add(melted(0.03, cone(0, 0.26, 0, 0.09, 0.06, 0.08), capsule([-0.19, 0.33, 0], [0.19, 0.35, 0], 0.034)), { mat: brown, tone: 0.86 })
    .add(sphere(0, 0.46, 0, 0.095), (_x, y): Paint => ({ mat: yellow, tone: y < 0.4 ? 0.7 : 0.92 }))
    .add(together(sphere(0, 0.465, 0.07, 0.046), sphere(-0.075, 0.465, 0.035, 0.034), sphere(0.075, 0.465, 0.035, 0.034)), black)
    .with(kit.fish(0.17, sea.red, orange, { deep: 0.6 }), [0.2, 0.44, 0.02], 1.3), [-3.15, 0, 0.3], { size: 1.12 });

  const MILL: Vec3 = [-3.08, 1.5, -0.8];
  scene.add(pole([MILL[0], 0, MILL[2] - 0.1], [MILL[0], MILL[1], MILL[2] - 0.1], 0.07, 0.042), (_x, y): Paint => ({ mat: fract(y / 0.36) < 0.24 ? orange : sea.pale, tone: 0.95 }));
  scene.add(tipped(ellipsoid(MILL[0], MILL[1], MILL[2] - 0.06, 0.075, 0.16, 0.075), [MILL[0], MILL[1], MILL[2] - 0.06], [1, 0, 0], Math.PI / 2), sea.pale);
  const mill = scene.part({ pivot: MILL, axis: [0, 0, 1], turns: 3 });
  scene.put(new Thing().add(ellipsoid(0, 0, 0.06, 0.06, 0.06, 0.07), orange).add(together(...[0, 1, 2].map((k) => tipped(ellipsoid(0, 0.33, 0.06, 0.062, 0.31, 0.02), [0, 0, 0.06], [0, 0, 1], (k * Math.PI * 2) / 3))), (x, y): Paint => ({ mat: flat(x, y) > 0.5 ? orange : sea.pale, tone: 1 })), MILL, { part: mill });

  for (const [x, z, kind, h, mat] of [[-4.5, 0.2, "fan", 0.5, squid], [-1.2, -1.3, "branches", 0.4, orange], [1.62, -1.2, "fan", 0.5, squid], [3.86, 0.2, "branches", 0.36, sea.red], [4.6, -0.3, "brain", 0.28, orange], [2.4, 0.62, "brain", 0.09, squid], [0.35, 0.66, "branches", 0.16, sea.red], [-5.1, -0.9, "branches", 0.5, orange], [5.2, 0.3, "fan", 0.4, squid]] as const) scene.put(coral(kit, kind, h, mat), [x, ground(x, z), z], { yaw: rnd() * 0.6 });
  scene.put(kit.bubbles(12, 0.03), [DX - 0.5, 1.5, -0.1]);
  scene.put(kit.bubbles(8, 0.03), [LOCK.x + 0.1, 1.05, -0.1]);

  // ── what can be touched ──
  scene.spot("Flip the cook's pancake", [-0.72, F + 0.28, -0.2], 0.24, act.spin(pancake, 1.3, 2, { move: [0.03, 0.2, 0.14] }));
  scene.spot("Wake the sleeper in the bunk", [2.02, B + 0.16, -0.1], 0.3, act.swing(clock, 1.5, { turn: 0.5 }), act.burst(ring1), act.hop(sleeper, 1, 0.03, { turn: -0.36, after: 0.5 }), act.hop(sleeper, 0.8, 0.03, { turn: -0.3, after: 1.7 }));
  scene.spot("Send the diver out swimming", [LOCK.x, 0.42, 0.2], 0.26, act.go(hatch, 7, { turn: -2.1 }), act.burst(breath, 0.6), act.go(diver, 5, { move: [-0.42, 0.72, 0.55], turn: 0.5, after: 1.2 }));
  scene.spot("Send the robot crab digging", [R[0], 0.16, R[2]], 0.26, act.go(robot, 6.4, { move: [DIG, 0, 0.06] }), act.burst(puff, 2.5));
  scene.spot("Play the jukebox in the canteen", [0.84, F + 0.2, -0.2], 0.3, act.burst(notes), act.swing(dance, 3.4, { turn: 0.34 }), act.hop(dance, 0.6, 0.06, { after: 0.3 }), act.hop(dance, 0.6, 0.06, { after: 1.2 }), act.hop(dance, 0.6, 0.06, { after: 2.1 }));
  scene.spot("Water the garden", [-2.2, G + 0.2, -0.1], 0.46, act.burst(water), act.hop(grown, 0.9, 0.035, { after: 0.7 }), act.swing(grown, 1.6, { turn: 0.06, after: 0.6 }));
  scene.spot("Let the giant squid look in", [DX, PORT[1], -0.3], 0.3, act.go(eye, 6.4, { move: [0, RISE, 0] }), act.swing(eye, 3, { turn: 0.05, after: 2.2 }), act.hop(watch, 0.7, 0.09, { after: 1.7 }), act.hop(watch, 0.6, 0.05, { after: 2.5 }));
  scene.spot("Let the swordfish bring the post", P, 0.4, act.go(post, 4.4, { move: [-0.44, -0.86, 0.78] }), act.burst(letters, 1.5));
  scene.spot("Speed up the tide mill", MILL, 0.5, act.spin(mill, 3.4, -4));
  scene.spot("Switch the lights in the station", [DX, 1.72, -0.1], 0.34, act.lamps(1));
  sea.calls([act.hop(watch, 0.7, 0.08, { after: sea.whaleAt(0.4) }), act.spin(mill, 3, -3, { after: sea.whaleAt(-2.3) })], [act.swing(dance, 1.8, { turn: 0.3, after: sea.subAt(0.4) })]);
  return scene;

  function handwheel(): Thing {
    const t = new Thing();
    for (let k = 0; k < 24; k++) t.disc({ at: [Math.cos((k / 12) * Math.PI) * 0.1, Math.sin((k / 12) * Math.PI) * 0.1, 0.05], faces: [0, 0, 1], r: 0.0165, mat: sea.red, tone: 0.95 });
    for (let k = 0; k < 3; k++) for (let r = -0.09; r < 0.1; r += 0.015) t.disc({ at: [Math.cos((k / 3) * Math.PI) * r, Math.sin((k / 3) * Math.PI) * r, 0.052], faces: [0, 0, 1], r: 0.0115, mat: sea.red, tone: 0.8 });
    return t;
  }

  function envelope(): Thing {
    const t = new Thing();
    for (let i = -3; i <= 3; i++) for (let j = 0; j < 5; j++) t.disc({ at: [i * 0.0155, 0.446 + j * 0.0155, 0.068], faces: [0, 0, 1], r: 0.0115, mat: 4 - j === 3 - Math.abs(i) ? sea.red : sea.pale, light: [1, 0.8, 0, 0] });
    return t;
  }

  function unitOf(s: number): Vec3 {
    return [s * 0.5, 0.45, 0.74];
  }
}

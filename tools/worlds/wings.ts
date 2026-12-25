/** Things that fly by beating a pair of wings, and that come to the pointer in the air. Each looks along +z. */
import type { Comes } from "./extras";
import type { Colour, Kit } from "./kit";
import { Thing, type Scene } from "./sculpt";
import { capsule, cone, ellipsoid, flat, melted, pole, sphere, tipped, together, turning, type Vec3 } from "./shapes";

export interface Flyer {
  body: Thing;
  /** The wing on side 1 (+x) or -1, spread out flat, with its hinge at (0, 0, 0). */
  wing: (side: number) => Thing;
  /** Where the wing on side 1 is hinged. */
  shoulder: Vec3;
}

export interface FliesOptions {
  yaw?: number;
  size?: number;
  start?: number;
  /** How far a wing goes up and down, and how often in 20 seconds. */
  flaps?: number;
  beats?: number;
  /** With false it always looks the same way. */
  turns?: false;
  /** What it looks like while it sits at home. Without one it hovers there. */
  rest?: Thing;
}

/** Sets a flyer down that comes to the pointer. Gives its number, for its touches, and the parts of its body and its wings. */
export function flies(scene: Scene, { body, wing, shoulder }: Flyer, at: Vec3, o: Comes & FliesOptions): { who: number; body: number; wings: number[]; rest?: number } {
  const { yaw = 0, size = 1, start = 0, flaps = 0.55, beats = 26, turns, rest, ...goes } = o;
  const there = turning([0, 1, 0], yaw);
  const ahead = there(0, 0, 1);
  const who = scene.follower({ home: at, ...(turns !== false && { front: ahead }), ...goes });
  // The body goes down a little as the wings go up. All three keep time, or a wing would come off.
  const flight = { axis: ahead, beats, move: [0, -0.014 * size, 0] as Vec3, start, with: { who, ...(rest && { when: "away" as const }) } };
  const whole = scene.part({ pivot: at, ...flight });
  scene.put(body, at, { yaw, size, part: whole });
  const wings = [-1, 1].map((side) => {
    const [x, y, z] = there(side * shoulder[0] * size, shoulder[1] * size, shoulder[2] * size);
    const hinge: Vec3 = [at[0] + x, at[1] + y, at[2] + z];
    const part = scene.part({ pivot: hinge, swing: side * flaps, ...flight });
    scene.put(wing(side), hinge, { yaw, size, part });
    return part;
  });
  if (!rest) return { who, body: whole, wings };
  const sits = scene.part({ pivot: at, with: { who, when: "home" } });
  scene.put(rest, at, { yaw, size, part: sits });
  return { who, body: whole, wings, rest: sits };
}

export interface BirdOptions {
  coat: Colour;
  belly?: Colour;
  beak?: Colour;
  /** What its wings are made of, and their tips. */
  wing?: Colour;
  tips?: Colour;
  head?: Colour;
  bill?: "short" | "long" | "hook" | "broad";
  /** How far it holds its head out in front of it: 0 as a finch, 1 as a crane. */
  neck?: number;
  tail?: "fan" | "long" | "fork";
  /** Feathers on its head. */
  crest?: Colour;
  /** Long legs that trail behind it. */
  legs?: Colour;
  /** How long and how broad its wings are: 1 and 1 for most. */
  span?: number;
  broad?: number;
}

/** A bird in flight, about 0.5 long and 0.9 across. */
export function birdOf(kit: Kit, o: BirdOptions): Flyer {
  const { neck = 0, span = 1, broad = 1, bill = "short", tail = "fan" } = o;
  const [coat, belly, beak, black] = [kit.mat(o.coat), kit.mat(o.belly ?? o.coat), kit.mat(o.beak ?? "brass"), kit.mat("black")];
  const [feather, tips, crown] = [kit.mat(o.wing ?? o.coat), kit.mat(o.tips ?? o.wing ?? o.coat), kit.mat(o.head ?? o.coat)];
  const head: Vec3 = [0, 0.045 + 0.05 * neck, 0.17 + 0.24 * neck];
  const r = 0.062 - 0.016 * neck;
  const body = new Thing()
    .add(melted(0.04, ellipsoid(0, 0, 0, 0.078, 0.074, 0.165), capsule([0, 0.012, 0.1], [0, head[1] - 0.01, head[2] - 0.03], 0.05 - 0.018 * neck)), (_x, y) => ({ mat: y < -0.012 ? belly : coat, tone: 1 }))
    .add(sphere(...head, r), { mat: crown, tone: 1.05 })
    .add(together(...[-1, 1].map((s) => sphere(s * r * 0.82, head[1] + 0.014, head[2] + r * 0.45, 0.0155))), black, { shadow: false });
  if (tail === "fan") body.add(ellipsoid(0, 0.012, -0.21, 0.075, 0.016, 0.085), { mat: tips, tone: 1 });
  if (tail === "long") body.add(melted(0.02, ellipsoid(0, 0.012, -0.3, 0.04, 0.016, 0.19), ellipsoid(0, 0.012, -0.18, 0.05, 0.018, 0.07)), { mat: tips, tone: 1 });
  if (tail === "fork") body.add(together(...[-1, 1].map((s) => capsule([s * 0.02, 0.01, -0.14], [s * 0.075, 0.012, -0.33], 0.018))), { mat: tips, tone: 1 });
  const point = head[2] + r * 0.8;
  if (bill === "short") body.add(tipped(cone(0, head[1] - 0.008, point + 0.026, 0.024, 0.004, 0.032), [0, head[1] - 0.008, point + 0.026], [1, 0, 0], Math.PI / 2), beak);
  if (bill === "long") body.add(pole([0, head[1] - 0.008, point - 0.01], [0, head[1] - 0.022, point + 0.17], 0.017, 0.009), beak);
  if (bill === "hook") body.add(melted(0.012, sphere(0, head[1], point + 0.012, 0.026), capsule([0, head[1] + 0.004, point + 0.028], [0, head[1] - 0.034, point + 0.042], 0.013)), beak);
  if (bill === "broad") body.add(melted(0.02, capsule([0, head[1], point], [0, head[1] + 0.012, point + 0.1], 0.036), capsule([0, head[1] + 0.012, point + 0.1], [0, head[1] - 0.026, point + 0.16], 0.024)), (_x, _y, z) => ({ mat: z > point + 0.12 ? black : beak, tone: 1 }));
  if (o.crest) body.add(together(...[0, 1, 2].map((i) => capsule([0, head[1] + r * 0.7, head[2] - 0.01 - i * 0.016], [0, head[1] + r + 0.055 - i * 0.012, head[2] - 0.05 - i * 0.035], 0.0135))), kit.mat(o.crest));
  if (o.legs) body.add(together(...[-1, 1].map((s) => capsule([s * 0.022, -0.03, -0.14], [s * 0.024, -0.012, -0.42], 0.0125))), kit.mat(o.legs));
  // A wing: broad at the shoulder, then a long hand that sweeps back.
  const wing = (s: number) =>
    new Thing().add(
      melted(0.03, tipped(ellipsoid(s * 0.15 * span, 0, 0, 0.17 * span, 0.022, 0.095 * broad), [0, 0, 0], [0, 1, 0], s * 0.08), tipped(ellipsoid(s * 0.36 * span, 0, -0.012, 0.16 * span, 0.018, 0.066 * broad), [s * 0.26 * span, 0, 0], [0, 1, 0], s * 0.32)),
      (x, _y, z) => (Math.abs(x) > 0.37 * span || z < -0.07 * broad ? { mat: tips, tone: 1 } : { mat: feather, tone: 1.04 })
    );
  return { body, wing, shoulder: [0.045, 0.036, 0.03] };
}

/** A butterfly, about 0.4 across: `spots` near the edge of its wings. */
export function butterflyOf(kit: Kit, o: { wings: Colour; edge: Colour; spots?: Colour }): Flyer {
  const [colour, edge, spots, black] = [kit.mat(o.wings), kit.mat(o.edge), kit.mat(o.spots ?? o.wings), kit.mat("black")];
  const body = new Thing()
    .add(capsule([0, 0, -0.09], [0, 0.008, 0.07], 0.018), black)
    .add(sphere(0, 0.014, 0.092, 0.025), black)
    .add(together(...[-1, 1].map((s) => capsule([s * 0.01, 0.03, 0.105], [s * 0.05, 0.085, 0.165], 0.0085))), black, { shadow: false });
  // Four wings in two halves, drawn as rows of discs, so that they stay thin.
  const wing = (s: number) => {
    const half = new Thing();
    const lobe = (x: number, z: number) => Math.min(flat((x - 0.125) / 0.115, (z - 0.085) / 0.095), flat((x - 0.1) / 0.088, (z + 0.075) / 0.08)) - 1;
    for (let x = 0.012; x < 0.25; x += 0.0165)
      for (let z = -0.17; z < 0.19; z += 0.0165) {
        const d = lobe(x, z);
        if (d > 0) continue;
        const spot = flat(x - 0.175, z - 0.11) < 0.024 || flat(x - 0.135, z + 0.09) < 0.02;
        for (const up of [1, -1]) half.disc({ at: [s * x, 0.004 * up, z], faces: [0, up, 0], r: 0.0135, mat: spot ? spots : d > -0.24 ? edge : colour, tone: 1 });
      }
    return half;
  };
  return { body, wing, shoulder: [0.006, 0.012, 0] };
}

/** A dragonfly, about 0.45 long, with wings like glass. */
export function dragonflyOf(kit: Kit, o: { body: Colour; bands?: Colour; wings?: Colour }): Flyer {
  const [colour, bands, glass, black] = [kit.mat(o.body), kit.mat(o.bands ?? "black"), kit.mat(o.wings ?? kit.mat("glass wing", { surface: "water", gain: 1.35, glow: 0.4, soft: true })), kit.mat("black")];
  const body = new Thing()
    .add(melted(0.02, ellipsoid(0, 0, 0.06, 0.034, 0.036, 0.06), capsule([0, 0, 0.02], [0, 0.008, -0.27], 0.0165)), (_x, _y, z) => ({ mat: z < -0.02 && Math.abs(((z + 1) / 0.062) % 1) < 0.32 ? bands : colour, tone: 1 }))
    .add(together(...[-1, 1].map((s) => sphere(s * 0.026, 0.01, 0.128, 0.027))), black);
  const wing = (s: number) => {
    const pair = new Thing();
    for (const [z, sweep, long] of [[0.075, 0.16, 0.27], [0.02, -0.2, 0.24]] as const)
      for (let u = 0.02; u < long; u += 0.016) {
        const wide = 0.034 * Math.sin(Math.PI * Math.min(1, 0.2 + (0.86 * u) / long));
        for (let v = -wide; v <= wide; v += 0.0155) for (const up of [1, -1]) pair.disc({ at: [s * u, 0.004 * up, z + u * sweep + v], faces: [0, up, 0], r: 0.0125, mat: glass, tone: u > long * 0.8 ? 0.8 : 1.05 });
      }
    return pair;
  };
  return { body, wing, shoulder: [0.012, 0.022, 0] };
}

/** Wings of skin between long fingers, with a scalloped edge behind: a bat's or a dragon's. */
export function sailOf(bone: number, skin: number, span = 0.36): Flyer["wing"] {
  const k = span / 0.36;
  return (side) => {
    const sail = new Thing();
    for (let u = 0; u < 0.36; u += 0.0165 / k) {
      const front = 0.075 - 0.36 * Math.max(0, u - 0.2);
      const hem = -0.115 + 0.06 * Math.abs(Math.sin((u / 0.36) * Math.PI * 3)) + 0.22 * Math.max(0, u - 0.2);
      for (let v = hem; v <= front; v += 0.0165 / k) for (const up of [1, -1]) sail.disc({ at: [side * u * k, 0.004 * up, v * k], faces: [0, up, 0], r: 0.0135, mat: front - v < 0.02 || Math.abs(((u / 0.12) % 1) - 0.5) > 0.44 ? bone : skin, tone: up > 0 ? 1 : 0.85 });
    }
    return sail;
  };
}

/** A bat, about 0.7 across. */
export function batOf(kit: Kit, o: { fur: Colour; skin?: Colour; eyes?: Colour }): Flyer {
  const [fur, skin, eyes] = [kit.mat(o.fur), kit.mat(o.skin ?? o.fur), kit.mat(o.eyes ?? "glow")];
  const body = new Thing()
    .add(melted(0.03, ellipsoid(0, 0, 0, 0.055, 0.058, 0.09), sphere(0, 0.03, 0.095, 0.055)), fur)
    .add(together(...[-1, 1].map((s) => tipped(cone(s * 0.034, 0.105, 0.09, 0.026, 0.004, 0.038), [s * 0.034, 0.08, 0.09], [0, 0, 1], -s * 0.2))), { mat: skin, tone: 1 })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.022, 0.044, 0.143, 0.0135))), eyes, { shadow: false });
  return { body, wing: sailOf(fur, skin), shoulder: [0.035, 0.012, 0] };
}

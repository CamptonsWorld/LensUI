/**
 * Animals that go about like people: on two legs, with clothes, hands and a hat. About 0.43 tall without their
 * ears; an owl is 0.4. Each comes in two pieces, as in animals.ts, so that its head can turn; `whole` puts it together.
 */
import type { Animal } from "./animals";
import type { Colour, Kit } from "./kit";
import { Thing, type Painter } from "./sculpt";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, uneven, type Shape, type Vec3 } from "./shapes";

export type Species = "bear" | "fox" | "rabbit" | "mouse" | "badger" | "raccoon" | "beaver" | "otter" | "hedgehog" | "frog" | "duck" | "pig" | "mole";
type Arm = "down" | "up" | "front" | "side";
type Hat = "cap" | "straw" | "top" | "chef" | "crown";

export interface CritterOptions {
  fur: Colour;
  /** The second colour of its fur: its cheeks, its muzzle, its belly. */
  pale?: Colour;
  /** What it wears. Left out, it wears nothing. */
  coat?: Colour;
  legs?: Colour;
  scarf?: Colour;
  hat?: [Hat, Colour];
  /** Where each arm is, as it has them. */
  left?: Arm;
  right?: Arm;
  /** Sits down: the seat is at (0, 0, 0). */
  sits?: boolean;
  asleep?: boolean;
}

/** The middle of the head above the neck. */
const H = 0.085;
type Tint = "fur" | "pale" | "dark";

interface Look {
  ears?: (side: number) => Shape;
  /** Half the width and height of the snout, and how far it stands out. */
  snout: [number, number, number];
  /** Which colour a place on its face has. */
  face: (x: number, y: number, z: number) => Tint;
  nose?: "pink" | "none";
  tail?: "bushy" | "rings" | "flat" | "thin" | "stub" | "thick";
}

const round = (r: number, out: number, up: number) => (s: number): Shape => ellipsoid(s * out, H + up, -0.004, r, r, r * 0.55);
/** A pointed ear, `w` wide to each side and `h` high. */
const pointed = (w: number, h: number, out: number, up: number) => (s: number): Shape => {
  const steep = h / w;
  return tipped(shape((x, y, z) => Math.max((Math.abs(x - s * out) * steep + y - H - up - h) / Math.hypot(steep, 1), H + up - 0.03 - y, Math.abs(z) - 0.02) * 0.9, [s * out, H + up + h / 2, 0], h), [s * out, H + up, 0], [0, 0, 1], -s * 0.22);
};
const muzzle = (x: number, y: number, z: number): Tint => (z > 0.074 && y < H + 0.002 && Math.abs(x) < 0.052 ? "pale" : "fur");

const LOOKS: Record<Species, Look> = {
  bear: { ears: round(0.036, 0.074, 0.074), snout: [0.046, 0.034, 0.036], face: muzzle, tail: "stub" },
  fox: { ears: pointed(0.042, 0.085, 0.062, 0.055), snout: [0.032, 0.027, 0.064], face: (x, y, z) => (z > 0.01 && y < H - 0.004 - 0.25 * Math.max(0, 0.05 - Math.abs(x)) ? "pale" : "fur"), tail: "bushy" },
  rabbit: { ears: (s) => tipped(ellipsoid(s * 0.04, H + 0.165, -0.01, 0.027, 0.105, 0.018), [s * 0.03, H + 0.07, 0], [0, 0, 1], -s * 0.14), snout: [0.036, 0.027, 0.024], face: muzzle, nose: "pink", tail: "stub" },
  mouse: { ears: round(0.056, 0.082, 0.078), snout: [0.03, 0.024, 0.042], face: muzzle, nose: "pink", tail: "thin" },
  badger: { ears: round(0.025, 0.074, 0.066), snout: [0.036, 0.028, 0.05], face: (x, _y, z) => (z < -0.01 ? "fur" : Math.abs(Math.abs(x) - 0.042) < 0.02 ? "dark" : "pale"), tail: "stub" },
  raccoon: { ears: pointed(0.036, 0.06, 0.066, 0.055), snout: [0.036, 0.028, 0.044], face: (x, y, z) => (z > 0.02 && Math.abs(y - H - 0.012) < 0.022 && Math.abs(x) > 0.012 ? "dark" : z > 0.03 && y < H + 0.055 ? "pale" : "fur"), tail: "rings" },
  beaver: { ears: round(0.022, 0.084, 0.055), snout: [0.052, 0.036, 0.034], face: (x, y, z) => (z > 0.074 && y < H + 0.006 && Math.abs(x) < 0.05 ? "pale" : "fur"), tail: "flat" },
  otter: { ears: round(0.018, 0.092, 0.03), snout: [0.052, 0.034, 0.03], face: (_x, y, z) => (z > 0.02 && y < H - 0.012 ? "pale" : "fur"), tail: "thick" },
  hedgehog: { ears: round(0.022, 0.066, 0.05), snout: [0.026, 0.022, 0.056], face: (_x, _y, z) => (z > 0.012 ? "pale" : "fur") },
  frog: { ears: (s) => sphere(s * 0.05, H + 0.074, 0.022, 0.036), snout: [0.08, 0.03, 0.012], face: (_x, y, z) => (z > 0.02 && y < H - 0.03 ? "pale" : "fur"), nose: "none" },
  duck: { snout: [0.036, 0.012, 0.062], face: () => "fur", nose: "none", tail: "stub" },
  pig: { ears: pointed(0.036, 0.046, 0.062, 0.062), snout: [0.036, 0.029, 0.034], face: () => "fur", nose: "none", tail: "stub" },
  mole: { snout: [0.03, 0.026, 0.056], face: () => "fur", nose: "pink" },
};

/** An animal on two legs, as `species` looks. */
export function critterOf(kit: Kit, species: Species, o: CritterOptions): Animal {
  const look = LOOKS[species];
  const { fur, pale = "white", left = "down", right = "down", sits = false, asleep = false } = o;
  const [skin, light, black] = [kit.mat(fur), kit.mat(pale), kit.mat("black")];
  const pink = look.nose === "pink" || species === "rabbit" || species === "mouse" || species === "pig";
  const rose = pink ? kit.mat("nose", { surface: "bloom", gain: 0.9, glow: 0.46, grain: 0.03 }) : light;
  const beak = species === "duck" ? kit.mat("brass") : null;
  const tints: Record<Tint, { mat: number; tone: number }> = { fur: { mat: skin, tone: 1 }, pale: { mat: light, tone: 1 }, dark: { mat: black, tone: 1.6 } };
  const [wide, high, far] = look.snout;
  const spines: Painter = (x, y, z) => ({ mat: skin, tone: noise(x * 38, y * 38, z * 38) > 0.05 ? 1.5 : 0.66 });

  // ── the head ──
  const head = new Thing().add(melted(0.018, ellipsoid(0, H, 0.004, 0.1, 0.09, 0.088), ...(beak ? [] : [ellipsoid(0, H - 0.026, 0.072, wide, high, far)])), (x, y, z) => tints[look.face(x, y, z)]);
  if (beak) head.add(together(ellipsoid(0, H - 0.012, 0.1, wide, high, far), ellipsoid(0, H - 0.03, 0.094, wide * 0.8, high * 0.8, far * 0.8)), beak);
  if (look.ears) {
    const inner = species === "frog" ? null : rose;
    head.add(together(look.ears(-1), look.ears(1)), (x, y, z) => {
      const at = look.ears!(Math.sign(x) || 1).centre;
      return inner !== null && z > 0.002 && Math.abs(x - at[0]) < 0.017 && y < at[1] + 0.05 && y > at[1] - 0.06 ? { mat: inner, tone: 0.9 } : { mat: skin, tone: 1.06 };
    });
  }
  const dot = (x: number, y: number, z: number, r: number, mat: number) => head.disc({ at: [x, y, z], faces: [x * 2, 0.1, 1], r, mat, light: [1, 1, 0, 0] });
  const tip = 0.072 + far;
  if (look.nose !== "none") head.add(ellipsoid(0, H - 0.02, tip - 0.004, 0.0165, 0.0125, 0.013), pink ? rose : black, { shadow: false });
  const up = species === "frog" ? 0.076 : 0.027;
  const out = species === "frog" ? 0.05 : 0.04;
  const front = species === "frog" ? 0.06 : 0.094;
  for (const s of [-1, 1]) {
    // The badger and the raccoon have dark round their eyes, so those are light.
    const eye = species === "badger" || species === "raccoon" ? kit.mat("white") : black;
    if (species === "frog") dot(s * out, H + up, front, 0.023, light);
    if (asleep) for (const k of [-1, 0, 1]) dot(s * out + k * 0.011, H + up - 0.004 + 0.004 * k * k, front, 0.0088, eye);
    else for (const dy of [-0.006, 0.007]) dot(s * out, H + up + dy, front + (species === "frog" ? 0.006 : 0), 0.0118, eye);
  }
  if (species === "frog") for (let k = -5; k <= 5; k++) dot(k * 0.0125, H - 0.022 + 0.0011 * k * k, 0.094 - 0.0011 * k * k, 0.008, black);
  if (species === "beaver") for (const x of [-0.0085, 0.0085]) for (const y of [0, -0.013]) dot(x, H - 0.062 + y, 0.1, 0.0095, kit.mat("white"));
  if (species === "pig") {
    head.add(tipped(cylinder(0, H - 0.024, tip, 0.032, 0.008, 0.004), [0, H - 0.024, tip], [1, 0, 0], Math.PI / 2), rose, { shadow: false });
    for (const s of [-1, 1]) dot(s * 0.012, H - 0.024, tip + 0.013, 0.007, black);
  }
  if (species === "hedgehog") head.add(uneven(ellipsoid(0, H + 0.03, -0.04, 0.136, 0.118, 0.082), 0.04, 26, 3), spines);
  if (o.hat) head.with(hatOf(kit, ...o.hat), [0, H + 0.07, -0.006]);

  // ── the rest of it ──
  const low = sits ? -0.09 : 0;
  const coat = o.coat === undefined ? null : kit.mat(o.coat);
  const legs = o.legs === undefined ? skin : kit.mat(o.legs);
  const belly: Painter = (x, y, z) => (coat !== null ? coat : z > 0.035 && Math.abs(x) < 0.05 && y < 0.235 + low ? { mat: light, tone: 1 } : { mat: skin, tone: 1 });
  const body = new Thing();
  if (sits) body.add(together(...[-1, 1].map((s) => melted(0.01, capsule([s * 0.045, 0.036, 0.01], [s * 0.055, 0.036, 0.1], 0.032), ellipsoid(s * 0.056, 0.05, 0.128, 0.03, 0.04, 0.022)))), (_x, _y, z) => (z > 0.11 ? { mat: skin, tone: 0.92 } : legs));
  else body.add(together(...[-1, 1].map((s) => melted(0.012, capsule([s * 0.044, 0.03, 0], [s * 0.04, 0.1, 0], 0.034), ellipsoid(s * 0.047, 0.022, 0.026, 0.035, 0.024, 0.048)))), (_x, y) => (y < 0.042 ? { mat: skin, tone: 0.92 } : legs));
  body.add(melted(0.03, ellipsoid(0, 0.145 + low, 0, 0.092, 0.085, 0.082), sphere(0, 0.215 + low, 0, 0.066)), belly);
  if (species === "hedgehog") body.add(uneven(ellipsoid(0, 0.17 + low, -0.055, 0.134, 0.135, 0.075), 0.04, 26, 5), spines);
  const arm = (s: number, how: Arm) => {
    const from: Vec3 = [s * 0.07, 0.222 + low, 0.004];
    const to: Vec3 = how === "up" ? [s * 0.142, 0.345 + low, 0.03] : how === "front" ? [s * 0.062, 0.176 + low, 0.122] : how === "side" ? [s * 0.176, 0.212 + low, 0.03] : [s * 0.112, 0.125 + low, 0.034];
    body.add(capsule(from, to, 0.026), coat ?? { mat: skin, tone: 0.94 }).add(sphere(...to, 0.028), { mat: skin, tone: 1.04 });
  };
  arm(1, left);
  arm(-1, right);
  if (o.scarf !== undefined) body.add(together(ellipsoid(0, 0.264 + low, 0.004, 0.073, 0.024, 0.07), box(0.03, 0.22 + low, 0.08, 0.02, 0.045, 0.012, 0.008)), (_x, y) => ({ mat: kit.mat(o.scarf!), tone: fract(y / 0.03) < 0.3 ? 0.78 : 1.05 }));
  const y = low;
  if (look.tail === "bushy" || look.tail === "rings") body.add(melted(0.03, capsule([0, 0.09 + y, -0.06], [0.09, 0.09 + y, -0.13], 0.04), capsule([0.09, 0.09 + y, -0.13], [0.165, 0.2 + y, -0.13], 0.052)), (x, Y) => (look.tail === "rings" ? { mat: fract((x + Y) / 0.07) < 0.42 ? black : skin, tone: 1.4 } : Y > 0.2 + y ? light : { mat: skin, tone: 1.02 }));
  if (look.tail === "flat") body.add(tipped(ellipsoid(0.02, 0.05, -0.17, 0.062, 0.018, 0.12), [0, 0.05, -0.08], [0, 1, 0], -0.5), (x, _y, z) => ({ mat: kit.mat("dark"), tone: fract((x + z) / 0.032) < 0.3 || fract((x - z) / 0.032) < 0.3 ? 0.7 : 1.15 }));
  if (look.tail === "thin") body.add(melted(0.01, capsule([0, 0.07 + y, -0.07], [0.1, 0.05 + y, -0.13], 0.0135), capsule([0.1, 0.05 + y, -0.13], [0.17, 0.12 + y, -0.12], 0.0125)), rose);
  if (look.tail === "stub") body.add(sphere(0, 0.12 + y, -0.09, 0.034), species === "rabbit" ? light : skin);
  if (look.tail === "thick") body.add(pole([0, 0.09 + y, -0.05], [0.09, 0.035 + Math.min(0, y * 0.3), -0.2], 0.042, 0.018), { mat: skin, tone: 0.95 });
  return { body, head, neck: [0, 0.262 + low, 0] };
}

/** A hat on top of a head, its brim at (0, 0, 0). */
export function hatOf(kit: Kit, kind: Hat, colour: Colour): Thing {
  const mat = kit.mat(colour);
  const t = new Thing();
  if (kind === "straw") return t.add(together(cylinder(0, 0.006, 0, 0.112, 0.01, 0.008), cone(0, 0.04, 0, 0.06, 0.038, 0.034)), (x, y, z) => (y > 0.018 && y < 0.032 ? kit.mat("cloth") : { mat, tone: fract(flat(x, z) / 0.026) < 0.35 ? 0.82 : 1.04 }));
  if (kind === "top") return t.add(together(cylinder(0, 0.004, 0, 0.078, 0.01, 0.006), cylinder(0, 0.062, 0, 0.05, 0.056, 0.008)), (_x, y) => (y > 0.014 && y < 0.036 ? kit.mat("cloth") : { mat, tone: 1.3 }));
  if (kind === "chef") return t.add(cylinder(0, 0.016, 0, 0.052, 0.026, 0.006), mat).add(melted(0.02, sphere(-0.03, 0.068, 0, 0.04), sphere(0.032, 0.066, 0.01, 0.04), sphere(0, 0.082, -0.012, 0.042)), { mat, tone: 1.08 });
  if (kind === "crown") return t.add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - 0.052) - 0.012, -y, y - 0.034 - 0.026 * Math.cos(Math.atan2(z, x) * 5)) * 0.7, [0, 0.03, 0], 0.085), mat);
  return t.add(melted(0.01, ellipsoid(0, 0.012, -0.004, 0.07, 0.042, 0.068), box(0, 0.012, 0.066, 0.042, 0.007, 0.026, 0.006)), (_x, y, z) => ({ mat, tone: z > 0.058 || y < 0.008 ? 0.66 : 1 }));
}

/** An animal in one piece, for a crowd whose heads needn't turn. */
export const whole = ({ body, head, neck }: Animal): Thing => new Thing().with(body).with(head, neck);

export interface OwlOptions {
  feathers: Colour;
  pale?: Colour;
  eyes?: Colour;
  hat?: [Hat, Colour];
  /** What it wears around its neck. */
  scarf?: Colour;
  /** Wings held out to both sides. */
  spreads?: boolean;
  asleep?: boolean;
}

/** An owl with large round eyes, 0.4 tall. Its head turns a long way (`watching` with `most` up to 2.6). */
export function owlOf(kit: Kit, o: OwlOptions): Animal {
  const { feathers, pale = "wall", eyes = "brass" } = o;
  const [mat, light, eye, black, beak] = [kit.mat(feathers), kit.mat(pale), kit.mat(eyes), kit.mat("black"), kit.mat("brass")];
  const head = new Thing()
    .add(melted(0.02, ellipsoid(0, 0.07, 0.004, 0.105, 0.083, 0.085), ...[-1, 1].map((s) => tipped(cone(s * 0.075, 0.155, 0.01, 0.03, 0.004, 0.036), [s * 0.075, 0.12, 0], [0, 0, 1], -s * 0.4))), (x, y, z) => (z > 0.03 && Math.min(flat(x - 0.044, y - 0.07), flat(x + 0.044, y - 0.07)) < 0.05 ? light : { mat, tone: 1 + 0.12 * noise(x * 30, y * 30, z * 30) }))
    .add(tipped(cone(0, 0.05, 0.102, 0.017, 0.002, 0.022), [0, 0.05, 0.1], [1, 0, 0], 2.5), beak, { shadow: false });
  const dot = (x: number, y: number, z: number, r: number, m: number) => head.disc({ at: [x, y, z], faces: [x * 2, 0.05, 1], r, mat: m, light: [1, 1, 0, 0] });
  for (const s of [-1, 1]) {
    if (o.asleep) for (const k of [-2, -1, 0, 1, 2]) dot(s * 0.044 + k * 0.011, 0.066 + 0.0024 * k * k, 0.094, 0.0088, black);
    else {
      for (const [dx, dy] of [[0, 0], [0.012, 0], [-0.012, 0], [0, 0.012], [0, -0.012]]) dot(s * 0.044 + dx, 0.072 + dy, 0.0925, 0.0155, eye);
      for (const dy of [-0.006, 0.007]) dot(s * 0.042, 0.072 + dy, 0.099, 0.0125, black);
    }
  }
  if (o.hat) head.with(hatOf(kit, ...o.hat), [0, 0.142, 0]);
  const body = new Thing()
    .add(ellipsoid(0, 0.135, 0, 0.098, 0.135, 0.088), (x, y, z) => (z > 0.03 && Math.abs(x) < 0.066 ? { mat: light, tone: fract(y / 0.034 + (Math.round(x / 0.03) % 2) * 0.5) < 0.34 ? 0.72 : 1.02 } : { mat, tone: 0.95 }))
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.038, 0.012, 0.05, 0.026, 0.014, 0.036))), beak);
  for (const s of [-1, 1])
    body.add(o.spreads ? tipped(ellipsoid(s * 0.19, 0.2, -0.01, 0.135, 0.02, 0.066), [s * 0.08, 0.2, 0], [0, 0, 1], s * 0.32) : tipped(ellipsoid(s * 0.098, 0.135, -0.004, 0.026, 0.105, 0.064), [s * 0.09, 0.22, 0], [0, 0, 1], s * 0.1), (x, y, z) => ({ mat, tone: fract((o.spreads ? Math.abs(x) : y) / 0.036) < 0.3 ? 0.66 : 1.06 + 0.1 * noise(x * 20, y * 20, z * 20) }));
  if (o.scarf !== undefined) body.add(ellipsoid(0, 0.248, 0.004, 0.08, 0.026, 0.074), kit.mat(o.scarf));
  return { body, head, neck: [0, 0.255, 0] };
}

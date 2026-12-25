/**
 * The pieces worlds are put together from: ground, plants, houses, lamps, boats, animals, weather
 * (docs/plans/splat-worlds.md, "Making a world"). Every thing stands on the ground at (0, 0, 0) and
 * faces +z, so a scene only says where it goes. A cat is about a quarter of a unit tall, a door 0.6.
 */
import { DISC, type Surface } from "../../src/studio/backdrop/engine/world-file";
import { Scene, Thing, type Material, type Paint, type Painter } from "./sculpt";
import {
  box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, gable, melted, mix, noise, onSkin, placed, pole, random, rough3, shape, sphere, step, tipped, together, uneven, unit, without,
  type Shape, type Vec3,
} from "./shapes";

const TAU = Math.PI * 2;

/** What things are made of. A scene can give any of these other settings before it is first used. */
const STOCK = {
  rock: { surface: "rock", gain: 1, grain: 0.2 },
  stone: { surface: "rock", gain: 1.05, grain: 0.1 },
  soil: { surface: "wood", gain: 0.72, grain: 0.22 },
  grass: { surface: "grass", gain: 0.85, grain: 0.34 },
  leaf: { surface: "grass", gain: 1.05, grain: 0.3 },
  pine: { surface: "pine", gain: 0.98, grain: 0.24 },
  wall: { surface: "wall", gain: 1.02, grain: 0.07 },
  trim: { surface: "wall", gain: 1.12, grain: 0.04 },
  sand: { surface: "wall", gain: 1.08, grain: 0.14 },
  roof: { surface: "roof", gain: 0.98, grain: 0.1 },
  wood: { surface: "wood", gain: 1.05, grain: 0.15 },
  dark: { surface: "wood", gain: 0.62, grain: 0.12 },
  cloth: { surface: "cloth", gain: 1.05, grain: 0.06 },
  bloom: { surface: "bloom", gain: 1.05, grain: 0.2 },
  metal: { surface: "metal", gain: 1.05, grain: 0.05 },
  iron: { surface: "metal", gain: 0.5, grain: 0.06 },
  brass: { surface: "light", gain: 0.62, grain: 0.05 },
  snow: { surface: "snow", gain: 1.3, grain: 0.06 },
  ice: { surface: "water", gain: 1.45, grain: 0.05 },
  water: { surface: "water", gain: 1.05, grain: 0.05 },
  foam: { surface: "snow", gain: 1.2, grain: 0.08, soft: true },
  splash: { surface: "water", gain: 1.6, grain: 0.1, soft: true },
  lit: { surface: "light", gain: 1, glow: 0.92, group: 0, grain: 0.02 },
  lit2: { surface: "light", gain: 1, glow: 0.92, group: 1, grain: 0.02 },
  ember: { surface: "light", gain: 1, glow: 1, group: 1, grain: 0.05, soft: true },
  fire: { surface: "cloth", gain: 1.1, glow: 0.8, group: 1, grain: 0.1, soft: true },
  glow: { surface: "light", gain: 1, glow: 1, grain: 0, soft: true },
  smoke: { surface: "wall", gain: 0.95, grain: 0.1, soft: true },
  mist: { surface: "snow", gain: 0.85, grain: 0.1, soft: true },
  white: { surface: "snow", gain: 1.05, grain: 0.05 },
  black: { surface: "metal", gain: 0.22, grain: 0.06 },
  ginger: { surface: "light", gain: 0.5, grain: 0.08 },
} as const satisfies Record<string, Omit<Material, "name">>;
export type Stock = keyof typeof STOCK;
/** A stock material by name, or one of the scene's own by number. */
export type Colour = Stock | number;

/** The same "random" number for the same tile, so a paving stone is one shade all over. */
export const shadeOf = (a: number, b = 0) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);

export interface HouseOptions {
  /** Half its width and depth, the height of its walls and of its roof above them. */
  w: number;
  d: number;
  h: number;
  roof: number;
  /** How far the roof stands out. */
  eave?: number;
  walls?: "plaster" | "planks" | "logs" | "stone" | "brick";
  wallMat?: number;
  roofMat?: number;
  beamMat?: number;
  /** Where along the front the door is. */
  door?: number | null;
  /** Windows as [side, along, up, half width, half height]. */
  windows?: ["front" | "back" | "left" | "right", number, number, number, number][];
  /** Which lamps light its windows, or null for a house in the dark. */
  lit?: number | null;
  chimney?: { x: number; z: number; smoke?: boolean } | null;
  snow?: number;
}

export class Kit {
  readonly rnd: () => number;
  private readonly made = new Map<string, number>();

  constructor(
    readonly scene: Scene,
    seed = 5
  ) {
    this.rnd = random(seed);
  }

  /** A material by its name, made on first use. */
  mat(name: Colour, change?: Partial<Omit<Material, "name">>): number;
  mat(name: string, change: Partial<Omit<Material, "name">> & { surface: Surface }): number;
  mat(name: string | number, change?: Partial<Omit<Material, "name">>): number {
    if (typeof name === "number") return name;
    const had = this.made.get(name);
    if (had !== undefined) return had;
    const plain: Omit<Material, "name"> = STOCK[name as Stock] ?? { surface: "rock", gain: 1 };
    const n = this.scene.material(name, { ...plain, ...change });
    this.made.set(name, n);
    return n;
  }

  /** A number between two others, the same on every build. */
  between(a: number, b: number): number {
    return a + (b - a) * this.rnd();
  }

  // ── ground ────────────────────────────────────────────────────────────────────────────────

  /**
   * An island in the air: a top to stand on, rock hanging below. `hill` is how high its top lies at a
   * place, `paint` what lies there (nothing said: grass).
   */
  island(o: { r?: number; seed?: number; uneven?: number; hill?: (x: number, z: number) => number; deep?: number; long?: number; paint?: (x: number, z: number, y: number) => Paint | null; top?: Stock; under?: Stock; skin?: Stock; hang?: boolean } = {}): { edge: (x: number, z: number) => number; ground: (x: number, z: number) => number } {
    const { r = 3.15, seed = 3, deep = 2.35, long = 1 } = o;
    const wild = o.uneven ?? 1;
    const top = this.mat(o.top ?? "grass");
    const rock = this.mat(o.under ?? "rock");
    const soil = this.mat(o.skin ?? "soil");
    const edge = (x: number, z: number) => {
      const X = x / long;
      const l = flat(X, z) || 1;
      const out = r + wild * (0.42 * noise((X / l) * 1.4 + seed, (z / l) * 1.4, 1.5) + 0.16 * noise((X / l) * 4 + seed + 4, (z / l) * 4, 9.5));
      return (out * flat(x, z)) / l;
    };
    const ground = (x: number, z: number) => 0.05 * rough3(x * 0.9 + seed, 2.2, z * 0.9) + (o.hill?.(x, z) ?? 0);
    const share = (x: number, z: number) => flat(x, z) / edge(x, z);
    const underside = (x: number, z: number) => {
      const u = Math.min(1, share(x, z));
      return -0.42 - deep * Math.pow(1 - Math.pow(u, 1.7), 0.8) * (0.72 + 0.38 * noise(x * 0.9 + seed + 2, 3.3, z * 0.9)) - 0.35 * Math.abs(noise(x * 2.4, 1.7 + seed, z * 2.4));
    };
    const wide = (r + 0.6) * Math.max(1, long);
    this.scene.add(
      shape(
        (x, y, z) => {
          const ledges = 0.12 * noise(x * 1.7, y * 3.1, z * 1.7) + 0.06 * noise(x * 4.1, y * 6, z * 4.1);
          return Math.max(y - ground(x, z), underside(x, z) - y, flat(x, z) - edge(x, z) + ledges * step(-0.1, -0.4, y)) * 0.55;
        },
        [0, -deep / 2, 0],
        flat(wide, deep / 2 + 1.4)
      ),
      (x, y, z, _nx, ny) => {
        if (ny > 0.35 && y > ground(x, z) - 0.09) return o.paint?.(x, z, y) ?? { mat: top, tone: 0.88 + 0.3 * noise(x * 1.7, 0, z * 1.7) + 0.14 * noise(x * 7, 3, z * 7) };
        if (y > ground(x, z) - 0.32 - 0.08 * noise(x * 3, 0, z * 3)) return { mat: soil, tone: 0.95 + 0.2 * noise(x * 6, y * 6, z * 6) };
        return { mat: rock, tone: 0.86 + 0.16 * Math.sin(y * 11 + 2.2 * noise(x * 1.1, y, z * 1.1)) + 0.14 * noise(x * 3, y * 3, z * 3) };
      }
    );
    if (o.hang !== false) {
      // Grass (or snow, or moss) hanging over the edge.
      for (let i = 0; i < 260 * r * long; i++) {
        const a = this.rnd() * TAU;
        const [cx, cz] = [Math.cos(a), Math.sin(a)];
        const out = edge(cx, cz) - 0.03;
        const y = ground(cx * out * 0.97, cz * out * 0.97);
        const n = 1 + Math.floor(this.rnd() * 4);
        for (let k = 0; k < n; k++) this.scene.disc({ at: [cx * (out + 0.03), y - 0.03 - k * 0.055, cz * (out + 0.03)], faces: [cx * 0.9, 0.42, cz * 0.9], r: 0.04, mat: top, tone: 0.95 - k * 0.12 });
      }
    }
    return { edge, ground };
  }

  /** A square cut out of the ground, with its layers showing at the sides. */
  slab(o: { w: number; d: number; deep?: number; hill?: (x: number, z: number) => number; paint: (x: number, z: number, y: number) => Paint; side?: (x: number, y: number, z: number, below: number) => Paint; fine?: number }): (x: number, z: number) => number {
    const { w, d, deep = 0.75 } = o;
    const hill = o.hill ?? (() => 0);
    const soil = this.mat("soil");
    this.scene.add(
      shape((x, y, z) => Math.max(Math.abs(x) - w, Math.abs(z) - d, y - hill(x, z), -deep - 0.1 * noise(x * 1.6, 0, z * 1.6) - y) * (o.fine ?? 0.8), [0, -deep / 2 + 0.2, 0], length3(w, deep / 2 + 0.6, d)),
      (x, y, z, _nx, ny) => {
        if (ny > 0.5 && y > hill(x, z) - 0.08) return o.paint(x, z, y);
        return o.side?.(x, y, z, hill(x, z) - y) ?? { mat: soil, tone: 0.95 + 0.3 * noise(x * 5, y * 7, z * 5) };
      }
    );
    return hill;
  }

  /** Still water that glints, `inside` telling where it lies (below 0). */
  pool(inside: (x: number, z: number) => number, y: number, at: [number, number], reach: number, mat: Stock = "water"): void {
    const water = this.mat(mat);
    this.scene.add(
      shape((x, Y, z) => Math.max(inside(x, z), Math.abs(Y - y) - 0.025), [at[0], y, at[1]], reach),
      (x, _y, z) => ({ mat: water, tone: 0.92 + 0.1 * noise(x * 2, 1, z * 2) + (inside(x, z) > -0.07 ? 0.35 : 0) }),
      { moves: DISC.glint, shadow: false }
    );
  }

  /**
   * A square of sea: its waves on top, its depth at the sides. `shore` is how far the land is, and
   * `edge` how far down the sides rise and fall with the waves, so that no wave leaves a gap below it.
   */
  sea(o: { w: number; d: number; y?: number; deep?: number; edge?: number; shore?: (x: number, z: number) => number; round?: boolean; mat?: Stock }): void {
    const { w, d, y = 0, deep = 0.9, edge = 0.24 } = o;
    const water = this.mat(o.mat ?? "water");
    const foam = this.mat("white");
    const outline = (x: number, z: number) => (o.round ? flat(x, z) - w : Math.max(Math.abs(x) - w, Math.abs(z) - d));
    const shore = o.shore ?? (() => 9);
    this.scene.add(
      shape((x, Y, z) => Math.max(outline(x, z), Y - y - 0.05, y - edge - Y), [0, y, 0], flat(w, d) + 0.3),
      (x, Y, z, _nx, ny) => {
        // Its lower edge would be a dark line: what lies below shows there instead.
        if (ny < -0.2) return null;
        if (ny < 0.5) return { mat: water, tone: 1.15 };
        const near = shore(x, z) + 0.05 * noise(x * 6, 2, z * 6);
        if (near < 0.07 || (near > 0.16 && near < 0.2)) return { mat: foam, tone: 1 };
        return { mat: water, tone: 0.86 + 0.3 * step(0.7, 0.1, near) + 0.12 * noise(x * 1.3, Y, z * 2.6) };
      },
      { moves: DISC.wave, shadow: false }
    );
    this.scene.add(
      shape((x, Y, z) => Math.max(outline(x, z) + 0.02, Y - (y - 0.07), y - deep - 0.06 * noise(x * 2, 1, z * 2) - Y), [0, y - deep / 2, 0], flat(flat(w, d), deep / 2 + 0.1)),
      (x, Y, z, _nx, ny) => (ny > 0.5 ? null : { mat: water, tone: 0.8 - 0.55 * clamp((y - Y) / deep, 0, 1) + 0.07 * noise(x * 3, Y * 9, z * 3) }),
      { shadow: false }
    );
  }

  /** Foam that breaks around something in the sea. */
  surf(at: [number, number], r: number, y: number, count = 90): void {
    for (let i = 0; i < count; i++) {
      const a = this.rnd() * TAU;
      const out = r * this.between(0.94, 1.12);
      this.scene.disc({ at: [at[0] + Math.cos(a) * out, y + 0.05, at[1] + Math.sin(a) * out], faces: [0, 1, 0], r: this.between(0.025, 0.05), mat: this.mat("foam"), moves: DISC.wave });
    }
  }

  // ── stones ────────────────────────────────────────────────────────────────────────────────

  boulder(r: number, seed = 1, o: { flat?: number; mat?: Colour; moss?: Colour | null } = {}): Thing {
    const mat = this.mat(o.mat ?? "rock");
    const moss = o.moss ? this.mat(o.moss) : null;
    return new Thing().add(uneven(ellipsoid(0, r * 0.3, 0, r, r * (o.flat ?? 0.75), r * 0.9), r * 0.3, 0.9 / r, seed * 5), (x, y, z, _nx, ny) =>
      moss !== null && ny > 0.62 + 0.2 * noise(x * 6, seed, z * 6) ? { mat: moss, tone: 0.95 } : { mat, tone: 0.92 + 0.12 * Math.sin(y * 16) + 0.12 * noise(x * 5, y * 5, z * 5) }
    );
  }

  // ── plants ────────────────────────────────────────────────────────────────────────────────

  pine(h: number, r: number, o: { snow?: number; tiers?: number } = {}): Thing {
    const t = new Thing();
    const pine = this.mat("pine");
    const snow = o.snow ? this.mat("snow") : 0;
    const tiers = o.tiers ?? 4;
    const seed = this.rnd() * 9;
    const sway = (_x: number, y: number) => Math.min(1, clamp(y / h, 0, 1) ** 1.5);
    t.add(pole([0, -0.08, 0], [0, h * 0.35, 0], 0.055, 0.045), this.mat("wood"));
    for (let i = 0; i < tiers; i++) {
      const half = (h * 0.576) / tiers;
      const mid = h * (0.32 + (i / tiers) * 0.56);
      const wide = r * (1 - (i / tiers) * 0.72);
      const plain = cone(0, mid, 0, wide, wide * 0.18, half);
      t.add(
        shape((x, y, z) => (plain.dist(x, y, z) + 0.036 * Math.sin(Math.atan2(z, x) * 9 + i * 1.7 + seed) + 0.04 * noise(x * 9 + seed, y * 9, z * 9)) * 0.72, plain.centre, plain.reach + 0.1),
        (x, y, z, _nx, ny) => {
          if (o.snow && ny > 0.28 && noise(x * 5 + seed, y * 3, z * 5) > 0.55 - o.snow) return { mat: snow, tone: 0.86 + 0.2 * ny };
          return { mat: pine, tone: 0.72 + (0.5 * (y - mid + half)) / (half * 2) + (ny > 0.45 ? 0.1 : 0) };
        },
        { sway }
      );
    }
    return t;
  }

  /** A tree with a round crown. `mat` is its leaves, `with` what is mixed into them. */
  tree(h: number, r: number, o: { mat?: Colour; with?: Colour; lean?: number; bark?: Colour; airy?: number } = {}): Thing {
    const t = new Thing();
    const { rnd } = this;
    const leaf = this.mat(o.mat ?? "leaf");
    const other = o.with ? this.mat(o.with) : leaf;
    const bark = this.mat(o.bark ?? "wood");
    const lean = o.lean ?? this.between(-0.12, 0.12);
    const fork: Vec3 = [lean, h * 0.42, lean * 0.5];
    t.add(melted(0.06, pole([0, -0.08, 0], fork, 0.03 + h * 0.045, 0.02 + h * 0.03), cone(0, 0.02, 0, 0.06 + h * 0.07, h * 0.03, 0.08)), (x, y, z) => ({ mat: bark, tone: 0.9 + 0.22 * noise(x * 14, y * 4, z * 14) }));
    const blobs: Shape[] = [];
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd() * 0.7;
      const out = i ? r * this.between(0.42, 0.62) : 0;
      const at: Vec3 = [lean + Math.cos(a) * out, h * (i ? this.between(0.58, 0.78) : 0.84), Math.sin(a) * out];
      const size = r * (i ? this.between(0.44, 0.58) : 0.62);
      blobs.push(ellipsoid(...at, size, size * 0.82, size));
      if (i) t.add(capsule(fork, [at[0] * 0.8, at[1] - size * 0.3, at[2] * 0.8], 0.014 + h * 0.012), bark);
    }
    const crown = uneven(melted(0.1, ...blobs), 0.085, 7, rnd() * 20);
    const top = h * 0.84 + r * 0.5;
    const paint: Painter = (x, y, z, _nx, ny) => {
      const patch = noise(x * 3.2, y * 3.2, z * 3.2);
      return { mat: patch > 0.28 ? other : leaf, tone: 0.74 + 0.3 * clamp((y - h * 0.45) / (top - h * 0.45), 0, 1) + 0.14 * ny + 0.1 * patch };
    };
    const sway = (_x: number, y: number) => 0.12 + 0.28 * clamp(y / top, 0, 1);
    t.add(crown, paint, { sway });
    // Leaves that stand out from the crown, so its edge isn't smooth.
    for (const { at, out } of onSkin(crown, Math.round(420 * r * (o.airy ?? 1)), rnd)) {
      const far = this.between(0, 0.06);
      const p: Vec3 = [at[0] + out[0] * far, at[1] + out[1] * far, at[2] + out[2] * far];
      const painted = paint(...p, ...out) as { mat: number; tone: number };
      t.disc({ at: p, faces: unit([out[0], out[1] + 0.35, out[2]]), r: this.between(0.028, 0.045), mat: painted.mat, tone: painted.tone * 1.1, moves: DISC.sway, start: sway(0, p[1]) });
    }
    return t;
  }

  /** Palms and cacti keep their green in blossom and in autumn: only leaves lighter than this change colour. */
  private evergreen(): number {
    return this.mat("evergreen", { surface: "grass", gain: 0.95, grain: 0.3 });
  }

  palm(h: number, o: { lean?: number; fronds?: number; nuts?: boolean } = {}): Thing {
    const t = new Thing();
    const lean = o.lean ?? 0.5;
    const along = (u: number): Vec3 => [lean * u * u, h * u, 0];
    const bark = this.mat("wood");
    for (let i = 0; i < 9; i++) {
      const thick = 0.07 - 0.028 * (i / 9);
      t.add(pole(along(i / 9), along((i + 1.05) / 9), thick * 0.88, thick * 1.12), { mat: bark, tone: i & 1 ? 0.9 : 1.08 });
    }
    const top = along(1);
    const leaf = this.evergreen();
    const n = o.fronds ?? 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + this.rnd() * 0.3;
      const [cx, cz] = [Math.cos(a), Math.sin(a)];
      const long = this.between(0.8, 1.05) * (0.4 + h * 0.24);
      const lift = this.between(0.3, 0.75);
      for (let k = 1; k <= 26; k++) {
        const u = k / 26;
        const y = top[1] + long * (lift * u - 1.05 * u * u);
        const spread = 0.17 * Math.sin(Math.PI * Math.min(1, u * 1.02)) + 0.02;
        for (const side of [-1, -0.5, 0, 0.5, 1]) {
          const w = side * spread;
          t.disc({
            at: [top[0] + cx * u * long - cz * w, y - Math.abs(side) * 0.055, cz * u * long + cx * w],
            faces: unit([cx * 0.35 - cz * side * 0.5, 0.9, cz * 0.35 + cx * side * 0.5]),
            r: 0.036,
            mat: leaf,
            moves: DISC.sway,
            start: 0.15 + 0.75 * u,
            tone: 0.78 + 0.35 * (1 - Math.abs(side)) + 0.12 * lift,
          });
        }
      }
    }
    if (o.nuts !== false) for (let i = 0; i < 3; i++) t.add(sphere(top[0] + 0.08 * Math.cos(i * 2.1), top[1] - 0.07, 0.08 * Math.sin(i * 2.1), 0.05), this.mat("dark"));
    return t;
  }

  bush(r: number, mat: Colour = "leaf", o: { dots?: Colour; dotCount?: number } = {}): Thing {
    const m = this.mat(mat);
    const s = uneven(ellipsoid(0, r * 0.62, 0, r, r * 0.8, r), r * 0.28, 1.25 / r, this.rnd() * 20);
    const t = new Thing().add(s, (_x, _y, _z, _nx, ny) => ({ mat: m, tone: 0.9 + 0.3 * ny }), { sway: () => 0.12 });
    if (o.dots) for (const { at, out } of onSkin(s, o.dotCount ?? 14, this.rnd)) if (out[1] > -0.2) t.disc({ at: [at[0] + out[0] * 0.01, at[1] + out[1] * 0.01, at[2] + out[2] * 0.01], faces: unit([out[0], out[1] + 0.4, out[2]]), r: 0.03, mat: this.mat(o.dots), moves: DISC.sway, start: 0.12 });
    return t;
  }

  /** Blades of grass wherever `bare` allows them, with a flower here and there. */
  tufts(count: number, spread: [number, number], ground: (x: number, z: number) => number, bare: (x: number, z: number) => boolean, o: { mat?: Colour; flowers?: Colour[]; often?: number; tall?: number } = {}): void {
    const mat = this.mat(o.mat ?? "grass");
    const flowers = (o.flowers ?? ["bloom"]).map((f) => this.mat(f));
    const { rnd } = this;
    for (let i = 0; i < count; i++) {
      const x = (rnd() - 0.5) * 2 * spread[0];
      const z = (rnd() - 0.5) * 2 * spread[1];
      if (!bare(x, z)) continue;
      const tall = 2 + Math.floor(rnd() * 3 * (o.tall ?? 1));
      const lean = (rnd() - 0.5) * 0.03;
      const y = ground(x, z);
      for (let k = 0; k < tall; k++) this.scene.disc({ at: [x + lean * k, y + 0.035 + k * 0.045, z], faces: [0.25, 0.75, 0.6], r: 0.026, mat, moves: DISC.sway, start: Math.min(1, (k + 1) / 6), tone: 0.86 + k * 0.16 });
      if (rnd() < (o.often ?? 0.1)) this.scene.disc({ at: [x + lean * tall, y + 0.05 + tall * 0.045, z], faces: [0.2, 0.8, 0.55], r: 0.036, mat: flowers[Math.floor(rnd() * flowers.length)], moves: DISC.sway, start: Math.min(1, tall / 6) });
    }
  }

  cactus(h: number, arms = 2): Thing {
    const t = new Thing();
    const mat = this.evergreen();
    const ribs = (s: Shape): Shape => shape((x, y, z) => s.dist(x, y, z) + 0.012 * Math.sin(Math.atan2(z, x) * 9), s.centre, s.reach + 0.02);
    const parts = [capsule([0, 0, 0], [0, h, 0], h * 0.13)];
    for (let i = 0; i < arms; i++) {
      const side = i % 2 ? -1 : 1;
      const y = h * (0.36 + 0.16 * i);
      parts.push(capsule([0, y, 0], [side * h * 0.3, y, 0], h * 0.075), capsule([side * h * 0.3, y, 0], [side * h * 0.3, y + h * 0.3, 0], h * 0.08));
    }
    t.add(ribs(melted(0.05, ...parts)), (x, y, z) => ({ mat, tone: 0.85 + 0.2 * Math.sin(Math.atan2(z, x) * 9) + 0.12 * noise(x * 9, y * 9, z * 9) }));
    t.add(sphere(0, h * 1.13, 0, 0.045), this.mat("bloom"));
    return t;
  }

  mushroom(h: number, r: number, o: { cap?: Stock; dots?: Stock | null; lean?: number; glow?: number } = {}): Thing {
    const t = new Thing();
    const lean = o.lean ?? this.between(-0.1, 0.1) * h;
    const cap = this.mat(o.cap ?? "cloth");
    const stem = this.mat("trim");
    t.add(melted(0.05, pole([0, -0.05, 0], [lean, h * 0.86, 0], r * 0.24, r * 0.17), ellipsoid(0, 0.02, 0, r * 0.3, 0.07, r * 0.3)), (x, y, z) => ({ mat: stem, tone: 0.86 + 0.14 * Math.sin(Math.atan2(z, x) * 12) + 0.1 * (y / h) }));
    const at: Vec3 = [lean, h * 0.82, 0];
    const dome = shape((x, y, z) => Math.max(ellipsoid(...at, r, r * 0.78, r).dist(x, y, z), at[1] - y - 0.02 + 0.05 * step(r, 0, flat(x - lean, z))), [at[0], at[1] + r * 0.3, at[2]], r * 1.05);
    t.add(dome, (x, _y, z, _nx, ny) => (ny < -0.2 ? { mat: stem, tone: 0.72 + 0.2 * (Math.sin(Math.atan2(z, x - lean) * 26) > 0 ? 1 : 0) } : { mat: cap, tone: 0.86 + 0.26 * ny }));
    if (o.dots !== null)
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const u = 0.25 + 0.62 * Math.sqrt((i + 0.5) / 9);
        const [x, z] = [Math.cos(a) * u * r, Math.sin(a) * u * r];
        const y = at[1] + r * 0.78 * Math.sqrt(Math.max(0, 1 - u * u));
        t.add(ellipsoid(lean + x, y, z, r * 0.12, r * 0.05, r * 0.12), this.mat(o.dots ?? "white"), { shadow: false });
      }
    if (o.glow) t.lamp([lean, h * 0.6, 0], { reach: r * 2.2, power: o.glow });
    return t;
  }

  /** Something tall that grows in water: ribbons of weed, or reeds. */
  weed(h: number, o: { mat?: Stock; blades?: number; wide?: number } = {}): Thing {
    const t = new Thing();
    const mat = this.mat(o.mat ?? "leaf");
    const n = o.blades ?? 5;
    for (let b = 0; b < n; b++) {
      const a = (b / n) * TAU + this.rnd();
      const out = b ? 0.13 * (o.wide ?? 1) : 0;
      const tall = h * (b ? this.between(0.45, 0.95) : 1);
      const steps = Math.round(tall / 0.036);
      const start = this.rnd() * 6;
      for (let k = 0; k < steps; k++) {
        const u = k / steps;
        const wide = (o.wide ?? 1) * 0.05 * Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * u)) * (1 + 0.35 * Math.sin(k * 0.9 + start));
        const bend = 0.11 * u * Math.sin(u * 7 + start);
        for (const side of [-1, 1]) t.disc({ at: [Math.cos(a) * out + bend + side * wide * 0.55, u * tall, Math.sin(a) * out + bend * 0.4], faces: unit([side * 0.45, 0.25, 0.9]), r: Math.max(0.018, wide * 0.62), mat, moves: DISC.sway, start: Math.min(1, u * 1.1), tone: (0.62 + 0.5 * u) * (side < 0 ? 1.08 : 0.9) });
      }
    }
    return t;
  }

  // ── houses and what stands beside them ────────────────────────────────────────────────────

  /** The skin of a wall: planks, logs, stones or bricks, by how far along and how far up. */
  masonry(kind: NonNullable<HouseOptions["walls"]>, mat: number): (along: number, up: number, x: number, y: number, z: number) => Paint {
    if (kind === "planks") return (u) => ({ mat, tone: fract(u / 0.12) < 0.13 ? 0.68 : 0.92 + 0.16 * shadeOf(Math.floor(u / 0.12)) });
    if (kind === "logs") return (_u, v) => ({ mat, tone: 0.72 + 0.4 * Math.sin(Math.PI * fract(v / 0.12)) });
    if (kind === "plaster") return (_u, _v, x, y, z) => ({ mat, tone: 0.92 + 0.08 * noise(x * 7, y * 7, z * 7) });
    const [w, h] = kind === "brick" ? [0.2, 0.095] : [0.26, 0.15];
    return (u, v) => {
      const row = Math.floor(v / h);
      const along = u / w + (row & 1) * 0.5;
      return { mat, tone: fract(along) < 0.09 || fract(v / h) < 0.15 ? 0.68 : 0.9 + 0.2 * shadeOf(Math.floor(along), row) };
    };
  }

  /** Rows of tiles down a slope, given how far down and how far along. */
  tiles(mat: number, down: number, along: number, size = 0.115): Paint {
    const row = Math.floor(down / size);
    const u = along / (size * 1.2) + (row & 1) * 0.5;
    if (down / size - row > 0.8) return { mat, tone: 0.64 };
    if (fract(u) < 0.12) return { mat, tone: 0.8 };
    return { mat, tone: 0.94 + 0.16 * shadeOf(Math.floor(u), row) };
  }

  house(o: HouseOptions): Thing {
    const t = new Thing();
    const { w, d, h, roof, eave = 0.14, walls = "plaster", snow = 0 } = o;
    const wall = o.wallMat ?? this.mat(walls === "plaster" ? "wall" : walls === "stone" || walls === "brick" ? "stone" : "wood");
    const beam = o.beamMat ?? this.mat("wood");
    const cover = o.roofMat ?? this.mat("roof");
    const lit = o.lit === undefined ? this.mat("lit") : o.lit;
    const skin = this.masonry(walls, wall);
    const holes: Shape[] = [];
    const door = o.door === undefined ? 0 : o.door;
    const tall = Math.min(0.62, h * 0.82);
    if (door !== null) holes.push(box(door, tall / 2, d, 0.15, tall / 2, 0.08));
    const turn = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 };
    for (const [side, along, up, a, b] of o.windows ?? []) {
      const deep = side === "front" || side === "back" ? d : w;
      const out = (z: number): Vec3 => [along, up, z];
      const face = (s: Shape) => placed(s, [0, 0, 0], turn[side]);
      holes.push(face(box(...out(deep), a, b, 0.07)));
      t.add(face(box(...out(deep - 0.045), a, b, 0.012)), lit ?? this.mat("iron"), { shadow: false });
      t.add(face(together(box(...out(deep - 0.012), 0.013, b, 0.012), box(...out(deep - 0.012), a, 0.013, 0.012))), beam);
      t.add(face(box(along, up - b - 0.025, deep + 0.03, a + 0.04, 0.025, 0.045, 0.008)), beam);
      if (lit !== null) {
        const at = placed(sphere(along, up - 0.05, deep + 0.32, 0.1), [0, 0, 0], turn[side]).centre;
        t.lamp(at, { reach: 0.75, power: 0.75, group: this.scene.materials[lit].group ?? 0 });
      }
    }
    const framed = walls === "plaster";
    t.add(without(box(0, h / 2, 0, w, h / 2, d, 0.012), ...holes), (x, y, z, nx) => {
      const post = Math.abs(Math.abs(x) - w + 0.04) < 0.045 && Math.abs(Math.abs(z) - d + 0.04) < 0.06;
      if (framed && (post || Math.abs(y - 0.05) < 0.045 || Math.abs(y - h + 0.04) < 0.045)) return { mat: beam, tone: 0.92 };
      return skin(Math.abs(nx) > 0.6 ? z : x, y, x, y, z);
    });
    t.add(gable(0, h, 0, w - 0.01, d, roof), (x, y, z, nx) => (framed && Math.abs(z) < 0.035 ? { mat: beam, tone: 0.9 } : skin(Math.abs(nx) > 0.6 ? z : x, y, x, y, z)));
    // The roof lies on the gable, a little proud of it, and stands out on every side.
    const slope = roof / d;
    const over = gable(0, h - eave * slope + 0.05, 0, w + eave, d + eave, roof + eave * slope, 0.02);
    const under = gable(0, h - eave * slope - 0.04, 0, w + eave + 0.1, d + eave, roof + eave * slope, 0.3);
    const ridge = h + roof + 0.05;
    const white = snow ? this.mat("snow") : 0;
    t.add(without(over, under), (x, y, z, nx, ny) => {
      if (Math.abs(nx) > 0.7) return { mat: beam, tone: 0.95 };
      const down = flat(Math.abs(z), y - ridge);
      if (snow && ny > 0.2 && down < flat(d + eave, roof) * (0.7 + 0.5 * snow) + 0.12 * noise(x * 4, 1, z * 4)) return { mat: white, tone: 0.95 };
      return this.tiles(cover, down, x);
    });
    if (snow)
      t.add(
        uneven(gable(0, h - eave * slope + 0.1, 0, w + eave * 0.94, (d + eave) * 0.94, (roof + eave * slope) * 0.96, 0), 0.05, 3, 4),
        (_x, _y, _z, _nx, ny) => ({ mat: white, tone: 0.86 + 0.16 * ny })
      );
    if (door !== null) {
      t.add(box(door, tall / 2, d - 0.04, 0.14, tall / 2, 0.018), (x) => ({ mat: beam, tone: fract(x / 0.075) < 0.16 ? 0.55 : 0.8 }));
      t.add(together(box(door - 0.165, tall / 2, d, 0.022, tall / 2, 0.035), box(door + 0.165, tall / 2, d, 0.022, tall / 2, 0.035), box(door, tall + 0.02, d, 0.19, 0.025, 0.04)), { mat: beam, tone: 1.1 });
      t.add(sphere(door + 0.09, tall * 0.48, d - 0.005, 0.018), this.mat("brass"), { shadow: false });
      t.add(cylinder(door, 0.02, d + 0.15, 0.22, 0.03, 0.015), this.mat("stone"));
    }
    if (o.chimney) {
      const { x, z } = o.chimney;
      const top = ridge + 0.2;
      t.add(box(x, (h + top) / 2, z, 0.09, (top - h) / 2, 0.09, 0.01), (X, y, Z) => this.masonry("brick", this.mat("stone"))(X + Z, y, X, y, Z));
      t.add(box(x, top + 0.02, z, 0.12, 0.035, 0.12, 0.01), this.mat("stone"));
      if (snow) t.add(ellipsoid(x, top + 0.07, z, 0.11, 0.045, 0.11), white);
      if (o.chimney.smoke !== false) t.with(this.smoke(110), [x, top + 0.06, z]);
    }
    return t;
  }

  fence(points: Vec3[], o: { h?: number; rails?: number[]; mat?: Colour } = {}): Thing {
    const t = new Thing();
    const mat = this.mat(o.mat ?? "wood");
    const h = o.h ?? 0.3;
    points.forEach((p, i) => {
      t.add(pole([p[0], p[1] - 0.05, p[2]], [p[0], p[1] + h, p[2]], 0.028), mat);
      const q = points[i + 1];
      if (q) for (const r of o.rails ?? [0.13, 0.24]) t.add(pole([p[0], p[1] + r, p[2]], [q[0], q[1] + r, q[2]], 0.017), mat);
    });
    return t;
  }

  /** Steps going up and away: `n` of them, each `rise` high and `run` deep. */
  steps(n: number, w: number, rise = 0.1, run = 0.16, mat: Stock = "stone"): Thing {
    const t = new Thing();
    const m = this.mat(mat);
    for (let i = 0; i < n; i++) t.add(box(0, (rise * (i + 1)) / 2, -run * (i + 0.5), w, (rise * (i + 1)) / 2, run / 2, 0.012), (x, _y, _z, _nx, ny) => ({ mat: m, tone: (ny > 0.5 ? 1.12 : 0.85) + 0.08 * (shadeOf(Math.floor(x / 0.25), i) - 0.5) }));
    return t;
  }

  /** An arched bridge along x. */
  bridge(long: number, w: number, rise: number, o: { mat?: Stock; rail?: Stock } = {}): Thing {
    const t = new Thing();
    const mat = this.mat(o.mat ?? "wood");
    const rail = this.mat(o.rail ?? "cloth");
    const top = (x: number) => rise * (1 - (x / long) ** 2);
    t.add(
      shape((x, y, z) => Math.max(Math.abs(x) - long, Math.abs(z) - w, Math.abs(y - top(x)) * 0.8 - 0.035), [0, rise / 2, 0], length3(long, rise, w)),
      (x) => ({ mat, tone: fract(x / 0.1) < 0.14 ? 0.62 : 0.9 + 0.16 * shadeOf(Math.floor(x / 0.1)) })
    );
    for (const side of [-1, 1]) {
      const z = side * (w - 0.03);
      t.add(shape((x, y, Z) => Math.max(Math.abs(x) - long, flat(y - top(x) - 0.26, Z - z) - 0.024), [0, rise * 0.6 + 0.26, z], flat(long, rise)), rail);
      for (let i = -3; i <= 3; i++) {
        const x = (i / 3) * (long - 0.05);
        const high = Math.abs(i) === 3 ? 0.36 : 0.27;
        t.add(pole([x, top(x) - 0.04, z], [x, top(x) + high, z], 0.026), rail);
        if (Math.abs(i) === 3) t.add(sphere(x, top(x) + high + 0.02, z, 0.04), this.mat("brass"));
      }
    }
    return t;
  }

  // ── lamps and fire ────────────────────────────────────────────────────────────────────────

  lampPost(h = 0.72, o: { lit?: Stock; post?: Stock; reach?: number; power?: number } = {}): Thing {
    const post = this.mat(o.post ?? "wood");
    const lit = this.mat(o.lit ?? "lit");
    return new Thing()
      .add(pole([0, -0.05, 0], [0, h, 0], 0.032, 0.024), post)
      .add(cylinder(0, 0.05, 0, 0.07, 0.05, 0.01), post)
      .add(box(0, h + 0.1, 0, 0.066, 0.085, 0.066, 0.01), lit, { shadow: false })
      .add(cone(0, h + 0.225, 0, 0.115, 0.015, 0.045), post, { shadow: false })
      .lamp([0, h + 0.1, 0], { reach: o.reach ?? 1.25, power: o.power ?? 1.5, halo: 0.55, group: this.scene.materials[lit].group ?? 0 });
  }

  /** A round paper lantern hanging from (0, 0, 0). */
  paperLantern(r = 0.11, o: { lit?: Stock; halo?: number; cord?: number } = {}): Thing {
    const lit = this.mat(o.lit ?? "lit");
    const cord = o.cord ?? 0.08;
    const y = -cord - r;
    return new Thing()
      .add(capsule([0, 0, 0], [0, -cord, 0], 0.012), this.mat("dark"))
      .add(ellipsoid(0, y, 0, r, r * 1.08, r), (_x, Y) => ({ mat: lit, tone: fract((Y - y) / 0.055) < 0.24 ? 0.72 : 1 }), { shadow: false })
      .add(together(cylinder(0, y + r * 1.02, 0, r * 0.45, 0.02), cylinder(0, y - r * 1.02, 0, r * 0.45, 0.02)), this.mat("dark"))
      .lamp([0, y, 0], { reach: r * 8, power: 1.1, halo: o.halo ?? 0.45, group: this.scene.materials[lit].group ?? 0 });
  }

  /** Flames, `h` high and `r` wide, with sparks going up. */
  flames(h: number, r: number, o: { count?: number; sparks?: number } = {}): Thing {
    const t = new Thing();
    const [hot, red] = [this.mat("ember"), this.mat("fire")];
    const n = o.count ?? 70;
    for (let i = 0; i < n; i++) {
      const u = this.rnd();
      const a = this.rnd() * TAU;
      const out = r * (1 - u) * Math.sqrt(this.rnd());
      t.disc({ at: [Math.cos(a) * out, u * h, Math.sin(a) * out], faces: [0, 1, 0], r: this.between(0.035, 0.06) * (1.25 - u * 0.7), mat: u < 0.62 && out < r * 0.6 ? hot : red, moves: DISC.flame, start: this.rnd(), light: [1, 1, 0, 1] });
    }
    for (let i = 0; i < (o.sparks ?? 26); i++) t.disc({ at: [this.between(-r, r) * 0.6, h * 0.5, this.between(-r, r) * 0.6], faces: [0, 1, 0], r: this.between(0.018, 0.028), mat: hot, moves: DISC.spark, start: this.rnd(), light: [1, 1, 0, 1] });
    return t;
  }

  campfire(): Thing {
    const t = this.flames(0.36, 0.13);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      t.add(pole([Math.cos(a) * 0.2, 0.02, Math.sin(a) * 0.2], [Math.cos(a) * 0.02, 0.2, Math.sin(a) * 0.02], 0.032, 0.026), this.mat("dark"));
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.2;
      t.with(this.boulder(0.07, i + 1), [Math.cos(a) * 0.29, 0, Math.sin(a) * 0.29]);
    }
    return t.lamp([0, 0.34, 0], { reach: 1.5, power: 1.9, halo: 0.6, group: 1 });
  }

  /** A beam of light along +z, `from` and `to` wide. It hangs in the air as evenly spread points, and is off with its lamp. */
  beam(long: number, from: number, to: number, o: { count?: number; group?: 0 | 1 | null; r?: number } = {}): Thing {
    const t = new Thing();
    const group = o.group === null ? undefined : (o.group ?? 0);
    const mat = this.mat(`beam ${group}`, { surface: "light", gain: 1, glow: 1, group, soft: true });
    const n = o.count ?? 700;
    for (let i = 0; i < n; i++) {
      // Spread like the seeds of a sunflower, and along the beam in an order that leaves no clumps.
      const far = Math.pow(fract(0.5 + i * 0.7548777), 0.72);
      const out = (from + (to - from) * far) * Math.sqrt((i + 0.5) / n);
      const at: Vec3 = [Math.cos(i * 2.399963) * out, Math.sin(i * 2.399963) * out, far * long];
      for (const side of [-1, 1]) t.disc({ at, faces: [side, 0.35, 0], r: (o.r ?? 0.016) * (1.15 - 0.5 * far), mat, light: [1, 1, 1, 0] });
    }
    return t;
  }

  // ── air ───────────────────────────────────────────────────────────────────────────────────

  smoke(count: number, mat: Colour = "smoke", r = 0.06): Thing {
    const t = new Thing();
    for (let i = 0; i < count; i++) t.disc({ at: [this.between(-0.03, 0.03), 0, this.between(-0.03, 0.03)], faces: [0, 1, 0], r: this.between(r, r * 1.55), mat: this.mat(mat), moves: DISC.smoke, start: i / count, tone: this.between(0.8, 1.1), light: [0.95, 0.6, 0, 0] });
    return t;
  }

  steam(count: number, wide = 0.04): Thing {
    const t = new Thing();
    for (let i = 0; i < count; i++) t.disc({ at: [this.between(-wide, wide), 0, this.between(-wide, wide)], faces: [0, 1, 0], r: this.between(0.03, 0.05), mat: this.mat("mist"), moves: DISC.steam, start: i / count, tone: this.between(0.9, 1.15), light: [0.95, 0.6, 0.2, 0] });
    return t;
  }

  bubbles(count: number, wide = 0.08): Thing {
    const t = new Thing();
    for (let i = 0; i < count; i++) t.disc({ at: [this.between(-wide, wide), 0, this.between(-wide, wide)], faces: [0, 1, 0], r: this.between(0.02, 0.045), mat: this.mat("splash"), moves: DISC.bubble, start: this.rnd(), light: [1, 0.9, 0, 0] });
    return t;
  }

  fireflies(count: number, spread: [number, number], y: [number, number], mat: Stock = "glow"): void {
    for (let i = 0; i < count; i++) this.scene.disc({ at: [this.between(-spread[0], spread[0]), this.between(...y), this.between(-spread[1], spread[1])], faces: [0, 1, 0], r: 0.03, mat: this.mat(mat), moves: DISC.firefly, start: i / count, light: [1, 1, 1, 0] });
  }

  /** Snow, petals or leaves coming down, `height` far, onto the ground. */
  falling(count: number, spread: [number, number], ground: (x: number, z: number) => number, mats: Colour[], o: { r?: number; height?: number; sway?: number; wind?: number; times?: number; inside?: (x: number, z: number) => boolean } = {}): void {
    this.scene.air.drift = [o.height ?? 4.6, o.sway ?? 0.06, o.wind ?? 0.5, o.times ?? 2];
    for (let i = 0; i < count; i++) {
      const x = this.between(-spread[0], spread[0]);
      const z = this.between(-spread[1], spread[1]);
      if (o.inside && !o.inside(x, z)) continue;
      const r = o.r ?? 0.026;
      this.scene.disc({ at: [x, ground(x, z), z], faces: [0, 1, 0], r: this.between(r * 0.75, r * 1.25), mat: this.mat(mats[i % mats.length]), moves: DISC.drift, start: this.rnd(), light: [1, 0.9, 0.12, 0] });
    }
  }

  butterflies(count: number, at: Vec3, spread: number, mats: Colour[]): void {
    for (let i = 0; i < count; i++) {
      const p: Vec3 = [at[0] + this.between(-spread, spread), at[1] + this.between(-0.2, 0.3), at[2] + this.between(-spread, spread)];
      const start = (i + 0.5) / count;
      const mat = this.mat(mats[i % mats.length]);
      for (const [dx, dy, r] of [[-0.028, 0.012, 0.03], [0.028, 0.012, 0.03], [0, -0.01, 0.017]]) this.scene.disc({ at: [p[0] + dx, p[1] + dy, p[2]], faces: [0, 1, 0], r, mat, moves: DISC.flutter, start, light: [1, 1, 0.2, 0] });
    }
  }

  // ── animals ───────────────────────────────────────────────────────────────────────────────

  /** Sitting, looking ahead. About 0.36 tall. */
  cat(mat: Stock | number = "ginger", o: { curled?: boolean } = {}): Thing {
    const fur = this.mat(mat);
    const t = new Thing();
    if (o.curled) {
      return t
        .add(melted(0.04, ellipsoid(0, 0.075, 0, 0.15, 0.08, 0.115), sphere(0.1, 0.09, 0.075, 0.062), capsule([-0.1, 0.045, 0.09], [0.05, 0.04, 0.125], 0.026)), fur)
        .add(together(cone(0.075, 0.16, 0.07, 0.024, 0.002, 0.026), cone(0.14, 0.155, 0.07, 0.024, 0.002, 0.026)), fur);
    }
    return t
      .add(melted(0.05, ellipsoid(0, 0.11, -0.02, 0.085, 0.12, 0.095), sphere(0, 0.25, 0.035, 0.068), capsule([-0.035, 0.1, 0.06], [-0.035, 0.012, 0.075], 0.022), capsule([0.035, 0.1, 0.06], [0.035, 0.012, 0.075], 0.022)), fur)
      .add(together(cone(-0.04, 0.325, 0.03, 0.027, 0.002, 0.03), cone(0.04, 0.325, 0.03, 0.027, 0.002, 0.03)), fur)
      .add(capsule([0, 0.03, -0.09], [0.12, 0.05, -0.17], 0.022), fur);
  }

  /** A standing bird: a gull, a robin, a crow, by its colours. */
  bird(body: Colour, wing: Colour, beak: Colour = "brass", o: { flying?: boolean } = {}): Thing {
    const t = new Thing().add(melted(0.03, ellipsoid(0, 0.09, 0, 0.045, 0.048, 0.08), sphere(0, 0.155, 0.055, 0.036)), this.mat(body)).add(cone(0, 0, 0, 0.012, 0.001, 0.02), this.mat(beak));
    t.solids[1].shape = tipped(placed(t.solids[1].shape, [0, 0.15, 0.105]), [0, 0.15, 0.1], [1, 0, 0], Math.PI / 2);
    if (o.flying) {
      // Up from the shoulder, then out: from the side one wing still shows above the body. The sky
      // lights a wing from below too, so it is brighter than its own shade.
      const lit = { mat: this.mat(wing), tone: 1.7 };
      for (const side of [-1, 1]) {
        t.add(tipped(ellipsoid(side * 0.1, 0.11, 0, 0.1, 0.02, 0.058), [0, 0.11, 0], [0, 0, 1], side * 0.72), lit);
        t.add(tipped(ellipsoid(side * 0.235, 0.245, -0.02, 0.105, 0.018, 0.04), [side * 0.15, 0.245, 0], [0, 0, 1], side * 0.08), lit);
      }
      t.add(ellipsoid(0, 0.095, -0.1, 0.03, 0.016, 0.045), this.mat(body));
    } else t.add(ellipsoid(0, 0.105, -0.03, 0.053, 0.036, 0.085), this.mat(wing)).add(together(capsule([-0.018, 0.05, 0.01], [-0.018, 0, 0.015], 0.008), capsule([0.018, 0.05, 0.01], [0.018, 0, 0.015], 0.008)), this.mat(beak));
    return t;
  }

  fish(long: number, body: Colour, fin: Colour, o: { stripes?: Colour; deep?: number } = {}): Thing {
    const [m, f] = [this.mat(body), this.mat(fin)];
    const stripe = this.mat(o.stripes ?? m);
    const deep = o.deep ?? 0.3;
    return new Thing()
      .add(ellipsoid(0, 0, 0, long * 0.13, long * deep * 0.5, long * 0.4), (_x, y, z) => (stripe !== m && Math.abs(fract(z / (long * 0.3) + 0.2) - 0.5) < 0.17 ? stripe : { mat: m, tone: 1 + 0.8 * clamp(y / long, -0.2, 0.2) }))
      .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.014, Math.abs(y) - (-z - long * 0.3) * 0.75, z + long * 0.34, -z - long * 0.58), [0, 0, -long * 0.46], long * 0.24), f)
      .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.012, y - long * deep * 0.72 + Math.abs(z + long * 0.03) * 0.8, 0.02 - y, Math.abs(z + long * 0.03) - long * 0.3), [0, long * deep * 0.4, 0], long * flat(0.33, deep * 0.4)), f)
      .add(together(sphere(long * 0.1, long * 0.03, long * 0.24, 0.016 + long * 0.012), sphere(-long * 0.1, long * 0.03, long * 0.24, 0.016 + long * 0.012)), this.mat("black"), { shadow: false });
  }

  // ── things ────────────────────────────────────────────────────────────────────────────────

  barrel(h = 0.3): Thing {
    const r = h * 0.4;
    return new Thing().add(shape((x, y, z) => Math.max(flat(x, z) - r * (1 - 0.16 * ((y / h) * 2 - 1) ** 2) * 1.05, Math.abs(y - h / 2) - h / 2), [0, h / 2, 0], h), (x, y, z, _nx, ny) => (Math.abs(ny) < 0.6 && (Math.abs(y / h - 0.22) < 0.05 || Math.abs(y / h - 0.78) < 0.05) ? this.mat("iron") : { mat: this.mat("wood"), tone: fract((Math.atan2(z, x) / TAU) * 11) < 0.14 ? 0.7 : 1 }));
  }

  crate(s = 0.26): Thing {
    return new Thing().add(box(0, s / 2, 0, s / 2, s / 2, s / 2, 0.01), (x, y, z) => {
      const [a, b, c] = [Math.abs(x) / s, Math.abs(y / s - 0.5), Math.abs(z) / s];
      const edges = [a, b, c].filter((v) => v > 0.38).length;
      return { mat: this.mat("wood"), tone: edges > 1 ? 1.12 : fract((x + y) / 0.08) < 0.16 ? 0.62 : 0.84 };
    });
  }

  /** A rowing boat, floating at y = 0 with its bow to +z. */
  boat(long = 1.1, o: { hull?: Colour; stripe?: Colour; oars?: boolean } = {}): Thing {
    const a = long / 2;
    const b = long * 0.23;
    const [side, stripe, wood] = [this.mat(o.hull ?? "wall"), this.mat(o.stripe ?? "cloth"), this.mat("wood")];
    // Seen from above: a square stern, a pointed bow. The rim climbs to the bow.
    const beam = (z: number) => b * (z > 0 ? 1 - (z / a) ** 2.4 : 1 - 0.25 * (z / a) ** 2);
    const rim = (z: number) => long * (0.15 + 0.1 * clamp(z / a, 0, 1) ** 2 + 0.03 * clamp(-z / a, 0, 1));
    // Its floor lies above the waves, so no water stands in it.
    const hull = (thick: number, down: number) => (x: number, y: number, z: number) => {
      const round = Math.max(0, 1 - (y - down) / (long * 0.2)) ** 2;
      return Math.max((Math.abs(x) - (beam(z) - thick) * (1 - 0.4 * round)) * 0.8, down - y, -a + thick - z);
    };
    const [outer, inner] = [hull(0, -long * 0.07), hull(0.035, long * 0.06)];
    return new Thing()
      .add(shape((x, y, z) => Math.max(outer(x, y, z), -inner(x, y, z), y - rim(z)) * 0.8, [0, 0.05, 0], a * 1.15), (x, y, z, nx) =>
        x * nx < -0.01 || inner(x, y, z) < 0.012 ? { mat: wood, tone: 0.85 } : rim(z) - y < long * 0.06 ? { mat: stripe, tone: 1.05 } : { mat: side, tone: 0.98 }
      )
      .add(together(box(0, long * 0.11, -a * 0.45, b * 0.86, 0.02, long * 0.055), box(0, long * 0.11, a * 0.2, b * 0.86, 0.02, long * 0.055)), { mat: wood, tone: 1.15 })
      .add(o.oars === false ? sphere(0, 0, 0, 0.01) : capsule([-b * 1.7, long * 0.13, -a * 0.35], [b * 0.55, long * 0.19, a * 0.35], 0.018), wood);
  }

  bench(w = 0.34): Thing {
    const wood = this.mat("wood");
    return new Thing()
      .add(together(box(0, 0.2, 0, w, 0.018, 0.09), tipped(box(0, 0.34, -0.09, w, 0.07, 0.014), [0, 0.2, -0.09], [1, 0, 0], -0.15)), (x) => ({ mat: wood, tone: fract(x / 0.09) < 0.12 ? 0.8 : 1.05 }))
      .add(together(box(-w * 0.8, 0.1, 0, 0.022, 0.1, 0.08), box(w * 0.8, 0.1, 0, 0.022, 0.1, 0.08)), this.mat("iron"));
  }

  /** A signpost with a board, `text` lines of marks on it. */
  sign(h = 0.55, w = 0.24, o: { board?: Stock; lines?: number } = {}): Thing {
    const [board, dark] = [this.mat(o.board ?? "wood"), this.mat("dark")];
    const y = h - 0.12;
    return new Thing().add(pole([0, -0.05, -0.02], [0, h, -0.02], 0.026), dark).add(box(0, y, 0.015, w, 0.11, 0.02, 0.01), (x, Y) => {
      const row = Math.floor((Y - y + 0.11) / 0.073);
      const mark = fract((Y - y + 0.11) / 0.073) > 0.45 && Math.abs(x) < w * 0.72 && shadeOf(Math.floor(x / 0.05), row + h * 31) > 0.35;
      return mark ? dark : { mat: board, tone: 1.1 };
    });
  }

  /** Flags or lights on a string between two points. */
  string(a: Vec3, b: Vec3, n: number, o: { sag?: number; flags?: Stock[]; lights?: Stock; cord?: Stock } = {}): Thing {
    const t = new Thing();
    const sag = o.sag ?? 0.25;
    const at = (u: number): Vec3 => [mix(a[0], b[0], u), mix(a[1], b[1], u) - sag * 4 * u * (1 - u), mix(a[2], b[2], u)];
    const cord = this.mat(o.cord ?? "dark");
    const long = length3(b[0] - a[0], b[1] - a[1], b[2] - a[2]) + sag;
    for (let i = 0; i <= long / 0.018; i++) t.disc({ at: at(Math.min(1, (i * 0.018) / long)), faces: [0, 0.4, 1], r: 0.014, mat: cord, light: [1, 0.7, 0, 0] });
    const along = unit([b[0] - a[0], 0, b[2] - a[2]]);
    for (let i = 1; i <= n; i++) {
      const p = at(i / (n + 1));
      if (o.flags) {
        const mat = this.mat(o.flags[i % o.flags.length]);
        for (let k = 0; k < 4; k++) for (let j = -(3 - k); j <= 3 - k; j += 2) t.disc({ at: [p[0] + along[0] * j * 0.017, p[1] - 0.02 - k * 0.032, p[2] + along[2] * j * 0.017], faces: unit([-along[2], 0.15, along[0]]), r: 0.026, mat, moves: DISC.sway, start: 0.12 + k * 0.12 }).disc({ at: [p[0] + along[0] * j * 0.017, p[1] - 0.02 - k * 0.032, p[2] + along[2] * j * 0.017], faces: unit([along[2], 0.15, -along[0]]), r: 0.026, mat, moves: DISC.sway, start: 0.12 + k * 0.12 });
      }
      if (o.lights) t.disc({ at: [p[0], p[1] - 0.03, p[2]], faces: [0, 0.2, 1], r: 0.034, mat: this.mat(o.lights), moves: DISC.twinkle, start: (i % 3) / 3, light: [1, 1, 1, 0] }).disc({ at: [p[0], p[1] - 0.03, p[2]], faces: [0, 0.6, -1], r: 0.034, mat: this.mat(o.lights), moves: DISC.twinkle, start: (i % 3) / 3, light: [1, 1, 1, 0] });
    }
    return t;
  }
}

const length3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);

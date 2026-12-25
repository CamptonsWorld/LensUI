import type { Paint, Scene, Thing } from "./sculpt";
import { flat, mix, type Vec3 } from "./shapes";

/** How wide one pixel of the finished picture is in a world seen from 17 away. */
export const PIXEL = 0.0145;

type Point = [number, number];
/** What a drawing has at a place: a paint, or null for nothing. */
type Brush = Paint | ((x: number, y: number) => Paint | null);

/**
 * A flat drawing on a grid, for what is painted on a plate, a wall or a sheet. Every pixel becomes one loose
 * disc, so lines stay sharp where paint on a solid would fray. x goes right and y goes up, in the scene's units.
 */
export class Drawing {
  private readonly dots = new Map<number, Paint>();

  constructor(readonly cell = PIXEL) {}

  private place(i: number, j: number, brush: Brush | null): void {
    const key = (i + 4096) * 8192 + j + 4096;
    const paint = typeof brush === "function" ? brush(i * this.cell, j * this.cell) : brush;
    if (brush === null) this.dots.delete(key);
    else if (paint !== null) this.dots.set(key, paint);
  }

  /** What is drawn at a place. */
  at(x: number, y: number): Paint | undefined {
    return this.dots.get((Math.round(x / this.cell) + 4096) * 8192 + Math.round(y / this.cell) + 4096);
  }

  /** One pixel. With null it is rubbed out, here and in everything below. */
  dot(x: number, y: number, brush: Brush | null): this {
    this.place(Math.round(x / this.cell), Math.round(y / this.cell), brush);
    return this;
  }

  /** All of a rectangle that `brush` has a paint for. */
  fill([x0, y0]: Point, [x1, y1]: Point, brush: Brush | null): this {
    for (let i = Math.round(x0 / this.cell); i <= Math.round(x1 / this.cell); i++) for (let j = Math.round(y0 / this.cell); j <= Math.round(y1 / this.cell); j++) this.place(i, j, brush);
    return this;
  }

  /** A round spot, `r` pixels wide to each side. */
  spot(x: number, y: number, r: number, brush: Brush | null): this {
    const [a, b] = [x / this.cell, y / this.cell];
    if (r <= 0.6) return this.dot(x, y, brush);
    for (let i = Math.ceil(a - r); i <= a + r; i++) for (let j = Math.ceil(b - r); j <= b + r; j++) if (flat(i - a, j - b) <= r) this.place(i, j, brush);
    return this;
  }

  /** A line through these points. `wide` is in pixels; with two numbers it goes from thick to thin, as ink does. */
  line(points: Point[], brush: Brush | null, wide: number | [number, number] = 1): this {
    const long = points.slice(1).map((p, i) => flat(p[0] - points[i][0], p[1] - points[i][1]));
    const all = long.reduce((a, b) => a + b, 0) || 1;
    let gone = 0;
    for (let i = 0; i < long.length; i++) {
      const steps = Math.max(1, Math.ceil(long[i] / (this.cell * 0.5)));
      for (let k = 0; k <= steps; k++) {
        const u = (gone + (long[i] * k) / steps) / all;
        const w = typeof wide === "number" ? wide : mix(wide[0], wide[1], u);
        this.spot(mix(points[i][0], points[i + 1][0], k / steps), mix(points[i][1], points[i + 1][1], k / steps), w / 2, brush);
      }
      gone += long[i];
    }
    return this;
  }

  /** The same through a smooth curve. */
  curve(points: Point[], brush: Brush | null, wide: number | [number, number] = 1): this {
    return this.line(smoothed(points), brush, wide);
  }

  /** All that lies inside a closed line through these points. */
  area(points: Point[], brush: Brush | null): this {
    const [xs, ys] = [0, 1].map((k) => points.map((p) => p[k]));
    const inside = (x: number, y: number) => points.reduce((odd, [ax, ay], i) => { const [bx, by] = points[(i + 1) % points.length]; return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd; }, false);
    for (let i = Math.floor(Math.min(...xs) / this.cell); i <= Math.max(...xs) / this.cell; i++) for (let j = Math.floor(Math.min(...ys) / this.cell); j <= Math.max(...ys) / this.cell; j++) if (inside(i * this.cell, j * this.cell)) this.place(i, j, brush);
    return this;
  }

  /** Rubs out every pixel for which `worn` says so, as time does with chalk. */
  rub(worn: (x: number, y: number) => boolean): this {
    this.each((x, y) => { if (worn(x, y)) this.dot(x, y, null); });
    return this;
  }

  /** A picture in rows of letters, with its middle at `at`. A space is nothing. `size` is how many pixels a letter takes. */
  rows(rows: string[], at: Point, key: Record<string, Paint>, o: { size?: number; flip?: boolean } = {}): this {
    const size = o.size ?? 1;
    const [wide, high] = [Math.max(...rows.map((r) => r.length)), rows.length];
    const [left, top] = [Math.round(at[0] / this.cell - (wide * size) / 2), Math.round(at[1] / this.cell + (high * size) / 2)];
    rows.forEach((row, j) =>
      [...row].forEach((c, i) => {
        if (c === " ") return;
        const paint = key[c];
        if (paint === undefined) throw new Error(`The drawing has no paint for "${c}".`);
        const x = o.flip ? wide - 1 - i : i;
        for (let a = 0; a < size; a++) for (let b = 0; b < size; b++) this.place(left + x * size + a, top - j * size - b, paint);
      })
    );
    return this;
  }

  /** What another drawing has, moved by `at`. */
  with(other: Drawing, at: Point = [0, 0]): this {
    other.each((x, y, paint) => this.dot(x + at[0], y + at[1], paint));
    return this;
  }

  each(use: (x: number, y: number, paint: Paint) => void): void {
    for (const [key, paint] of this.dots) use((Math.floor(key / 8192) - 4096) * this.cell, ((key % 8192) - 4096) * this.cell, paint);
  }

  /**
   * Puts the drawing on something. `at` is where its (0, 0) comes, upright and facing +z, or a way to bend it
   * round a pot: for every place in the drawing, where that is and which way it faces. With `both` it is seen
   * from behind too, as a paper bird that turns round.
   */
  put(to: Scene | Thing, at: Vec3 | ((x: number, y: number) => { at: Vec3; faces: Vec3 }), o: { part?: number; light?: [number, number, number, number]; size?: number; both?: boolean } = {}): void {
    const size = o.size ?? 1;
    this.each((x, y, paint) => {
      const there = typeof at === "function" ? at(x * size, y * size) : { at: [at[0] + x * size, at[1] + y * size, at[2]] as Vec3, faces: [0, 0, 1] as Vec3 };
      const { mat, tone } = typeof paint === "number" ? { mat: paint, tone: 1 } : { tone: 1, ...paint };
      const disc = { r: this.cell * size * 0.78, mat, tone, light: o.light ?? "skin", part: o.part } as const;
      to.disc({ ...there, ...disc });
      if (o.both) to.disc({ at: there.at.map((v, k) => v - there.faces[k] * 0.006) as Vec3, faces: there.faces.map((v) => -v) as Vec3, ...disc });
    });
  }
}

/** A drawing in pixels of the finished picture, with a line of ink around every shape. Put it down with `size: PIXEL`. */
export class Inked extends Drawing {
  constructor(private readonly ink: Paint, private readonly thin = 1.6) {
    super(1);
  }

  /** A shape through these points, round unless it is `sharp`. */
  form(points: Point[], fill: Brush, o: { sharp?: boolean; line?: number } = {}): this {
    const around = o.sharp ? [...points, points[0]] : looped(points);
    return this.area(around, fill).line(around, this.ink, o.line ?? this.thin);
  }

  ball(x: number, y: number, r: number, fill: Brush, line = this.thin): this {
    return this.spot(x, y, r + line, this.ink).spot(x, y, r, fill);
  }

  /** An arm, a leg or a rope: a thick line with ink along both sides. */
  limb(points: Point[], wide: number | [number, number], fill: Brush, line = this.thin): this {
    const more = (w: number) => w + line * 2;
    return this.line(points, this.ink, typeof wide === "number" ? more(wide) : [more(wide[0]), more(wide[1])]).line(points, fill, wide);
  }
}

/** Points on an ellipse, all of it or from one angle to another. */
export const ellipse = (x: number, y: number, a: number, b: number, from = 0, to = Math.PI * 2, n = 26): Point[] => Array.from({ length: n }, (_, i) => { const w = from + ((to - from) * i) / (n - 1); return [x + Math.cos(w) * a, y + Math.sin(w) * b]; });

/** Rows that are the same left and right: only the left half is given, up to and with the middle. */
export const mirrored = (rows: string[]): string[] => rows.map((r) => r + [...r].reverse().slice(1).join(""));

/** Places given in pixels, turned into the scene's units. */
export const inPixels = (points: Point[], size = 1, at: Point = [0, 0]): Point[] => points.map(([x, y]) => [at[0] + x * PIXEL * size, at[1] + y * PIXEL * size]);

/** A smooth closed curve through some points. */
export const looped = (points: Point[]): Point[] => {
  const n = points.length;
  const steps = 10;
  return smoothed([points[n - 1], ...points, points[0], points[1]], steps).slice(steps, steps * (n + 1));
};

/** A smooth curve through some points. */
export function smoothed(points: Point[], steps = 14): Point[] {
  const p = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))];
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++)
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      out.push([0, 1].map((n) => 0.5 * (2 * p(i)[n] + (p(i + 1)[n] - p(i - 1)[n]) * t + (2 * p(i - 1)[n] - 5 * p(i)[n] + 4 * p(i + 1)[n] - p(i + 2)[n]) * t * t + (3 * p(i)[n] - p(i - 1)[n] - 3 * p(i + 1)[n] + p(i + 2)[n]) * t * t * t)) as Point);
    }
  out.push(points[points.length - 1]);
  return out;
}

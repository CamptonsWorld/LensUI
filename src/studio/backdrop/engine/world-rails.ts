/**
 * Lines through a few places, for those in a world who go along one (world-follow.ts): the round of a fish,
 * which is closed, or the rails under a train, which may have two ends.
 */
import type { Vec3 } from "./color";
import { add, clamp, long, unit } from "./vec";

/** A place on a smooth line through some places, and the way it runs there. `u` goes from 0 to 1 once around, or from one end to the other when the line isn't a `ring`. */
export function onLine(through: Vec3[], u: number, ring = true): { at: Vec3; way: Vec3 } {
  const n = through.length;
  const s = ring ? (u - Math.floor(u)) * n : clamp(u, 0, 1) * (n - 1);
  const i = Math.min(Math.floor(s), ring ? n - 1 : n - 2);
  const t = s - i;
  const [a, b, c, d] = [n - 1, 0, 1, 2].map((k) => through[ring ? (i + k) % n : clamp(k === n - 1 ? i - 1 : i + k, 0, n - 1)]);
  const at = [0, 0, 0] as Vec3;
  const way = [0, 0, 0] as Vec3;
  for (let k = 0; k < 3; k++) {
    const [one, two, three] = [c[k] - a[k], 2 * a[k] - 5 * b[k] + 4 * c[k] - d[k], 3 * b[k] - a[k] - 3 * c[k] + d[k]];
    at[k] = 0.5 * (2 * b[k] + t * (one + t * (two + t * three)));
    way[k] = 0.5 * (one + t * (2 * two + 3 * t * three));
  }
  return { at, way: unit(way) };
}

/** Between two places of a line it is measured in so many steps. */
const FINE = 16;
/** Where two places on the rails look as near to the pointer, the one that is so much nearer along the rails wins. */
const NEARER = 0.04;

/** A line, measured along its way: "so far" is a length from its first place, and on a ring it goes on after the last. */
export class Rails {
  readonly long: number;
  private readonly marks: { at: Vec3; u: number; far: number }[] = [];

  constructor(private readonly through: Vec3[], readonly ring: boolean) {
    const steps = (through.length - (ring ? 0 : 1)) * FINE;
    let far = 0;
    for (let i = 0; i <= steps; i++) {
      const { at } = onLine(through, i / steps, ring);
      if (i) far += long(add(at, this.marks[i - 1].at, -1));
      this.marks.push({ at, u: i / steps, far });
    }
    this.long = far;
  }

  /** The place so far along, and the way the line runs there. */
  at(far: number): { at: Vec3; way: Vec3 } {
    const s = this.ring ? far - Math.floor(far / this.long) * this.long : clamp(far, 0, this.long);
    const next = Math.max(1, this.marks.findIndex((m) => m.far >= s));
    const [a, b] = [this.marks[next - 1], this.marks[next]];
    return onLine(this.through, a.u + ((b.u - a.u) * (s - a.far)) / (b.far - a.far || 1), this.ring);
  }

  /** How far it is from here to there: below 0 it is backwards. On a ring it is the shorter way. */
  between(here: number, there: number): number {
    const off = there - here;
    return this.ring ? off - Math.round(off / this.long) * this.long : off;
  }

  /** How far along the place is for which `measure` gives least, seen from somebody who is at `now`, and not between the two that are `hidden`. */
  best(measure: (at: Vec3) => number, now: number, hidden: [number, number] = [0, 0]): number {
    const costs = this.marks.map((m) => (m.far > hidden[0] && m.far < hidden[1] ? Infinity : measure(m.at) + NEARER * Math.abs(this.between(now, m.far))));
    const k = costs.indexOf(Math.min(...costs));
    const [from, to] = [this.marks[Math.max(0, k - 1)].far, this.marks[Math.min(this.marks.length - 1, k + 1)].far];
    const near = Array.from({ length: 9 }, (_, i) => from + ((to - from) * i) / 8);
    const off = near.map((far) => measure(this.at(far).at));
    return near[off.indexOf(Math.min(...off))];
  }
}

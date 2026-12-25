// Lens Buddy: which of its two bodies a picture shows. The round one is a solid: right from every side, and
// lit as one piece. The flat figure is the same body as it is seen from the front, and far less to draw.
// Where the Buddy can be turned by hand, it is the round one throughout. Anywhere else it stands there all
// day and turns only as it moves, so facing you it is the flat one, unless the look shows the difference.
import type { LookPaint } from "../looks";

/** Between these two turns (the sine of them) the round body takes over. */
const FROM = 0.1, ALL = 0.26;
/** Facing you again, it stays this long and then goes over this long: a twirl that passes the front on its way shows one body, not both in turn. */
export const STAYS_MS = 450, GOES_MS = 350;
/** Facing you all day, one picture of the round body may take the graphics card this long. */
export const ROUND_MOST_MS = 5;

const eased = (k: number): number => k * k * (3 - 2 * k);
const clamp1 = (x: number): number => Math.min(1, Math.max(0, x));

/** Clay and metal have light and shade across the whole body, and there the two bodies look different. In flat colour, glass and line they are one. */
export const litAcross = (paint: Pick<LookPaint, "cel" | "chrome" | "shade">, shading: number): boolean =>
  paint.cel === 0 && (paint.chrome > 0 || shading + paint.shade > 0.2);

export class HandOver {
  private peak = 0;
  private since = 0;

  /** How much of the round body to show, from 0 to 1, for a figure turned this far. `lit` is a look that shows the difference. */
  at(turn: number, lit: boolean, now: number): number {
    const wanted = lit || Math.cos(turn) <= 0 ? 1 : eased(clamp1((Math.abs(Math.sin(turn)) - FROM) / (ALL - FROM)));
    const left = this.peak * (1 - clamp1((now - this.since - STAYS_MS) / GOES_MS));
    if (wanted < left) return left;
    this.peak = wanted;
    this.since = now;
    return wanted;
  }
}

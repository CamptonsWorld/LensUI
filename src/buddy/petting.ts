// Lens Buddy: a hand on its head. A pointer that goes back and forth over the head is stroking it;
// one that only crosses it on the way somewhere is not. Pure: a view hands in where the pointer is,
// and tells the engine (`pet`) for as long as this says so.
import type { Vec2 } from "./types";

/** A hand that is still, or away, for longer than this has gone, in seconds. */
const LAPSE_S = 0.9;
/** One stroke is at least this far, where 1 is from the middle of the head to its edge… */
const STROKE = 0.7;
/** …and it is over once the hand has come back by this much. */
const BACK = 0.3;
/** This many strokes in this many seconds, and the head is being petted. */
const STROKES = 2;
const WITHIN_S = 1.6;
/** Once it is, the hand may go this far out without losing it. */
const SLIP = 1.3;

export class Petting {
  /** Where the stroke began, and the furthest from there it has been. */
  private from: Vec2 | null = null;
  private far: Vec2 = { x: 0, y: 0 };
  private ends: number[] = [];
  private last = -Infinity;
  private on = false;

  /** The pointer is at `p` on the head (render/layout.ts `headPoint`) at `now` seconds. True while it is stroking it. */
  move(p: Vec2, now: number): boolean {
    if (now - this.last > LAPSE_S) {
      this.from = null;
      this.ends = [];
      this.on = false;
    }
    if (Math.hypot(p.x, p.y) > (this.on ? SLIP : 1)) return false;
    this.last = now;
    const from = (this.from ??= this.far = p), { far } = this;
    const gone = { x: far.x - from.x, y: far.y - from.y }, back = { x: p.x - far.x, y: p.y - far.y };
    if (gone.x * back.x + gone.y * back.y < 0 && Math.hypot(back.x, back.y) >= BACK) {
      // It turned round at `far`. A long enough way to there was a stroke, and the next begins there.
      if (Math.hypot(gone.x, gone.y) >= STROKE) this.ends = [...this.ends.filter((t) => now - t < WITHIN_S), now];
      this.on ||= this.ends.length >= STROKES;
      this.from = far;
      this.far = p;
    } else if (Math.hypot(p.x - from.x, p.y - from.y) >= Math.hypot(gone.x, gone.y)) {
      this.far = p;
    }
    return this.on;
  }
}

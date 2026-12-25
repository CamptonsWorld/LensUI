// Lens Buddy: pointing at a place on the screen. While Lens works in an app, Desk Buddy looks and
// points at the control Lens is on, and at a thing that Lens shows somebody for as long as the ring is
// round it (docs/plans/buddy-shows-you.md), with the arm on that side. Pure: a direction and a clock in,
// what it adds to the pose out.
import { REST_ARM, REST_FORE } from "./render/body";
import { smooth, swell } from "./spring";
import { noDelta, type PoseDelta, type Vec2 } from "./types";
import type { PresenceEvent } from "../presence/types";

const RAISE_S = 0.28;
const LOWER_S = 0.45;
/** How long it holds the pose after the last step, in seconds. */
export const HOLD_S = 1.6;
/** The arm that is up turns to another place on its side at this rate, a second. */
const TURNS = 11;
/** Something straight over its head or under its feet is on either side of it: it keeps the arm it has up. */
const EITHER = 0.12;
/**
 * Held for longer than this, it looks up from the thing now and then to see whether you are with it, and gives the
 * air a tap towards it. One round of that takes `ROUND_S`.
 */
const LONG_S = 1.6, ROUND_S = 5.6;

/** The pose that points along `dir` (screen directions: +x right, +y down), `e` of the way there. `left`: with that arm. */
export function pointing(dir: Vec2, e: number, left = dir.x < 0): PoseDelta {
  const d = noDelta();
  const far = Math.hypot(dir.x, dir.y);
  if (far < 1e-6 || e <= 0) return d;
  const x = dir.x / far, y = dir.y / far;
  // Straight down is an arm at rest, so a place under its feet still gets an arm held off the body. A little
  // over to the other side, the arm that is up goes on past its head, or is held a little further in front of it.
  const out = Math.atan2(left ? -x : x, y);
  const arm = Math.max(0.5, out < -Math.PI / 2 ? out + 2 * Math.PI : out);
  const side = left ? "L" : "R";
  d[`arm${side}`] = (arm - REST_ARM) * e;
  d[`fore${side}`] = (0.02 - REST_FORE) * e;
  d[`curl${side}`] = d[`finger${side}`] = e;
  d.look = { x: x * 0.95, y: -y * 0.8 };
  d.lookWeight = e;
  d.roll = (left ? 1 : -1) * 0.05 * e;
  return d;
}

const unit = (v: Vec2): Vec2 => {
  const far = Math.hypot(v.x, v.y);
  return far < 1e-6 ? { x: 0, y: 1 } : { x: v.x / far, y: v.y / far };
};

/** Points while it is told to, and lets the arm down by itself. */
export class Pointer {
  /** Where the arm points now, and where it is to. */
  private dir: Vec2 | null = null;
  private to: Vec2 = { x: 0, y: 1 };
  /** The arm that is up. */
  private arm: "L" | "R" = "R";
  private up = 0;
  private left = 0;
  private held = 0;

  /** For `hold` seconds, or until `down` when that is Infinity. */
  at(dir: Vec2, hold = HOLD_S): void {
    this.to = unit(dir);
    this.left = hold;
    if (this.dir) return;
    this.dir = this.to;
    this.arm = this.to.x < 0 ? "L" : "R";
  }

  /** There is nothing there any more. */
  down(): void {
    this.left = 0;
  }

  /** What to add this frame, or null when it isn't pointing. `still`: nothing moves for its own sake. */
  sample(dt: number, still = false): PoseDelta | null {
    if (!this.dir) return null;
    this.left -= dt;
    const over = this.left <= 0;
    // To the other side of it the other arm goes up, and this one comes down first.
    const other = !over && Math.abs(this.to.x) > EITHER && this.to.x < 0 !== (this.arm === "L");
    this.up = Math.min(1, Math.max(0, this.up + (over ? -dt / LOWER_S : (other ? -dt : dt) / RAISE_S)));
    if (this.up === 0) {
      if (over) {
        this.dir = null;
        this.held = 0;
        return null;
      }
      if (other) this.arm = this.arm === "L" ? "R" : "L";
      this.dir = this.to;
    } else if (!other) {
      const k = still ? 1 : 1 - Math.exp(-TURNS * dt);
      this.dir = unit({ x: this.dir.x + (this.to.x - this.dir.x) * k, y: this.dir.y + (this.to.y - this.dir.y) * k });
    }
    this.held = this.up === 1 && !other ? this.held + dt : 0;
    const d = pointing(this.dir, smooth(0, 1, this.up), this.arm === "L");
    if (still || this.held <= LONG_S) return d;
    const t = (this.held - LONG_S) % ROUND_S;
    d.lookWeight *= 1 - swell(t - 0.6, 1.4, 0.3, 0.35);
    const tap = 0.34 * (swell(t - 3, 0.34, 0.14, 0.2) + 0.8 * swell(t - 3.36, 0.34, 0.14, 0.2));
    d[`fore${this.arm}`] += tap;
    d[`arm${this.arm}`] -= 0.4 * tap;
    return d;
  }
}

/** Something with a place on one of the screens: a step of Lens in an app, or the ring round a thing it shows. */
type Placed = Pick<PresenceEvent, "target" | "monitor"> & Partial<Pick<PresenceEvent, "dest" | "kind">>;

/** The way from `from` (physical px on the desktop) to what that is about, or null when it has no place. */
export function wayTo(step: Placed, from: Vec2): Vec2 | null {
  const at = step.dest ?? step.target;
  const screen = step.monitor;
  if (!at || !screen || step.kind === "done") return null;
  const s = screen.scale || 1;
  return { x: screen.rect.x + (at.x + at.w / 2) * s - from.x, y: screen.rect.y + (at.y + at.h / 2) * s - from.y };
}

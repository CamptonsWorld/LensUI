// Lens Buddy: pointing at a place on the screen. While Lens works in an app, Desk Buddy looks and
// points at the control Lens is on, with the arm on that side. Pure: a direction and a clock in,
// what it adds to the pose out.
import { REST_ARM, REST_FORE } from "./render/body";
import { smooth } from "./spring";
import { noDelta, type PoseDelta, type Vec2 } from "./types";
import type { PresenceEvent } from "../presence/types";

const RAISE_S = 0.28;
const LOWER_S = 0.45;
/** How long it holds the pose after the last step, in seconds. */
export const HOLD_S = 1.6;

/** The pose that points along `dir` (screen directions: +x right, +y down), `e` of the way there. */
export function pointing(dir: Vec2, e: number): PoseDelta {
  const d = noDelta();
  const far = Math.hypot(dir.x, dir.y);
  if (far < 1e-6 || e <= 0) return d;
  const x = dir.x / far, y = dir.y / far;
  // Straight down is an arm at rest, so a place under its feet still gets an arm held off the body.
  const arm = Math.max(0.5, Math.atan2(Math.abs(x), y));
  const side = x < 0 ? "L" : "R";
  d[`arm${side}`] = (arm - REST_ARM) * e;
  d[`fore${side}`] = (0.02 - REST_FORE) * e;
  d[`curl${side}`] = d[`finger${side}`] = e;
  d.look = { x: x * 0.95, y: -y * 0.8 };
  d.lookWeight = e;
  d.roll = (x < 0 ? 1 : -1) * 0.05 * e;
  return d;
}

/** Points while it is told to, and lets the arm down by itself. */
export class Pointer {
  private dir: Vec2 | null = null;
  private up = 0;
  private left = 0;

  at(dir: Vec2, hold = HOLD_S): void {
    this.dir = dir;
    this.left = hold;
  }

  /** What to add this frame, or null when it isn't pointing. */
  sample(dt: number): PoseDelta | null {
    if (!this.dir) return null;
    this.left -= dt;
    this.up = Math.min(1, Math.max(0, this.up + (this.left > 0 ? dt / RAISE_S : -dt / LOWER_S)));
    if (this.up === 0 && this.left <= 0) {
      this.dir = null;
      return null;
    }
    return pointing(this.dir, smooth(0, 1, this.up));
  }
}

/** The way from `from` (physical px on the desktop) to what a step is about, or null when it has no place. */
export function wayTo(step: PresenceEvent, from: Vec2): Vec2 | null {
  const at = step.dest ?? step.target;
  const screen = step.monitor;
  if (!at || !screen || step.kind === "done") return null;
  const s = screen.scale || 1;
  return { x: screen.rect.x + (at.x + at.w / 2) * s - from.x, y: screen.rect.y + (at.y + at.h / 2) * s - from.y };
}

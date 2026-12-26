// Top Bar hover-to-open (DESIGN.md §5.0.3): resting the pointer on the Volume or Quick settings
// button opens its flyout without a click. Passing over the buttons on the way somewhere else
// never opens anything: the pointer has to stay on the button for `HOVER_OPEN_MS` and be nearly
// still (it moved less than `HOVER_SENSITIVITY_PX` in the last `HOVER_POLL_MS`). The pointer has to
// come to the button: a button that comes to the pointer (Lens starting, a hidden bar sliding in
// while the pointer waits at the top edge) opens nothing until the pointer moves on it. Closing after
// the pointer leaves the button and the flyout is decided by Lens Core (`qs_hover_cmd` in
// commands/surfaces.rs), since the flyout is its own window and only Core sees the real cursor
// over both.
import { invoke } from "@tauri-apps/api/core";
import { logFail } from "../failsafe/calls";

/** How long the pointer rests on a button before its flyout opens. */
export const HOVER_OPEN_MS = 350;
/** How often the pointer's speed is checked while it rests. */
export const HOVER_POLL_MS = 100;
/** Moving less than this between two checks counts as resting. */
export const HOVER_SENSITIVITY_PX = 7;
/** Moving at least this far on the button shows a person brought the pointer there. */
export const HOVER_ARRIVE_PX = 2;

export type HoverPhase = "over" | "open" | "leave";

export type Timers = {
  set: (fn: () => void, ms: number) => unknown;
  clear: (id: unknown) => void;
  now: () => number;
};

const realTimers: Timers = {
  set: (fn, ms) => window.setTimeout(fn, ms),
  clear: (id) => window.clearTimeout(id as number),
  now: () => performance.now(),
};

/**
 * The intent check for one button. `enter`, `move` and `leave` take the pointer's client
 * position; `report` hears "over" on enter, "open" once the pointer has rested long enough, and
 * "leave" when it goes. A press cancels a pending open (the click does its own thing).
 */
export function createHoverIntent(report: (phase: HoverPhase) => void, timers: Timers = realTimers) {
  let timer: unknown = null;
  let started = 0;
  let x = 0;
  let y = 0;
  let lastX = 0;
  let lastY = 0;
  let inside = false;
  let enterX = 0;
  let enterY = 0;
  let arrived = false;

  const stop = () => {
    if (timer !== null) timers.clear(timer);
    timer = null;
  };

  const tick = () => {
    timer = null;
    if (!inside) return;
    const still = Math.hypot(x - lastX, y - lastY) < HOVER_SENSITIVITY_PX;
    lastX = x;
    lastY = y;
    if (arrived && still && timers.now() - started >= HOVER_OPEN_MS) {
      report("open");
      return;
    }
    timer = timers.set(tick, HOVER_POLL_MS);
  };

  return {
    enter(px: number, py: number) {
      stop();
      inside = true;
      arrived = false;
      enterX = px;
      enterY = py;
      started = timers.now();
      x = lastX = px;
      y = lastY = py;
      report("over");
      timer = timers.set(tick, HOVER_POLL_MS);
    },
    move(px: number, py: number) {
      x = px;
      y = py;
      if (Math.hypot(px - enterX, py - enterY) >= HOVER_ARRIVE_PX) arrived = true;
    },
    press() {
      stop();
    },
    leave() {
      if (!inside) return;
      inside = false;
      stop();
      report("leave");
    },
    dispose() {
      inside = false;
      stop();
    },
  };
}

/**
 * Pointer handlers for a Top Bar button whose flyout is a Quick settings tab. Mouse only: a pen
 * or touch has no hover, and taps still open by click.
 */
export function hoverOpenHandlers(tab: string, section: string, timers?: Timers) {
  const intent = createHoverIntent(
    (phase) => void invoke("qs_hover_cmd", { tab, section, phase }).catch(logFail("Top Bar", "open on hover")),
    timers,
  );
  type Ptr = { pointerType?: string; clientX: number; clientY: number };
  const mouse = (e: Ptr) => !e.pointerType || e.pointerType === "mouse";
  return {
    props: {
      onPointerEnter: (e: Ptr) => void (mouse(e) && intent.enter(e.clientX, e.clientY)),
      onPointerMove: (e: Ptr) => void (mouse(e) && intent.move(e.clientX, e.clientY)),
      onPointerLeave: (e: Ptr) => void (mouse(e) && intent.leave()),
      onPointerDown: () => intent.press(),
    },
    dispose: () => intent.dispose(),
  };
}

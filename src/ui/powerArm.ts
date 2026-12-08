// The second click that confirms Restart, Shut down or Sign out (every power row in Lens).
//
// A double-click is two clicks about 100-300 ms apart, so "click again to confirm" alone let a
// double-click end the session with no real confirm: the first click armed the row and the
// second ran it before the person could read "Shut down?". A confirming click now only counts
// once the armed label has been on screen for ARM_SETTLE_MS; a quicker click is ignored and
// the row stays armed.

/** How long the armed label must be visible before a second click runs the action, in ms. */
export const ARM_SETTLE_MS = 700;

/** What a click on a confirm-first row does: arm it, ignore it (too soon after arming), or run it. */
export function confirmStep<T>(id: T, armed: T | null, armedAt: number, now: number): "arm" | "wait" | "run" {
  if (armed !== id) return "arm";
  return now - armedAt < ARM_SETTLE_MS ? "wait" : "run";
}

/** True for a click that should not count because it is part of a double- or triple-click. */
export function isRepeatClick(e: { detail?: number } | undefined): boolean {
  return !!e && typeof e.detail === "number" && e.detail > 1;
}

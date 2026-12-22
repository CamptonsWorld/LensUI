// What the Lens menu holds (docs/plans/lens-menu.md §3). Pure, so tests and the screenshot rig
// share it. Picked from the macOS Apple menu and the Windows Start right-click menu (Win+X): the
// things you reach for from the corner of the screen, and nothing that lives one click away in
// Quick settings already (Wi-Fi, sound, notifications).

export type LensMenuId = "about" | "settings" | "store" | "ask" | "pause" | "forcequit" | "sleep" | "restart" | "shutdown" | "lock" | "signout";

export interface LensMenuItem {
  id: LensMenuId;
  label: string;
  /** Shown in place of the label after the first click; a second click runs it. */
  confirm?: string;
  /** Opens a window rather than acting at once (the label ends in "…"). */
  opens?: boolean;
  /** What failed, in the person's words, for "Couldn't …". */
  fail: string;
}

/** Groups, top to bottom; a thin line sits between groups. */
export const LENS_MENU: LensMenuItem[][] = [
  [{ id: "about", label: "About Lens", fail: "open About Lens" }],
  [
    { id: "settings", label: "Settings…", opens: true, fail: "open Settings" },
    { id: "store", label: "Lens Store…", opens: true, fail: "open the Lens Store" },
    { id: "ask", label: "Ask Lens…", opens: true, fail: "open Lens Magic" },
    { id: "pause", label: "Pause agents", fail: "pause agents" },
  ],
  [{ id: "forcequit", label: "Force quit…", opens: true, fail: "open Lens Monitor" }],
  [
    { id: "sleep", label: "Sleep", fail: "put this PC to sleep" },
    { id: "restart", label: "Restart…", confirm: "Click again to restart", fail: "restart this PC" },
    { id: "shutdown", label: "Shut down…", confirm: "Click again to shut down", fail: "shut down this PC" },
  ],
  [
    { id: "lock", label: "Lock", fail: "lock this PC" },
    { id: "signout", label: "Sign out…", confirm: "Click again to sign out", fail: "sign out" },
  ],
];

/** The Pause agents row while agents are paused. */
export const RESUME_LABEL = "Resume agents";

export const LENS_MENU_ITEMS: LensMenuItem[] = LENS_MENU.flat();

/** How long a first click on Restart, Shut down or Sign out stays armed, in ms. */
export const ARM_MS = 4000;

/** What a click does now: arm the row (first click on a row that needs a second) or run it. */
export function clickStep(item: LensMenuItem, armed: LensMenuId | null): "arm" | "run" {
  return item.confirm && armed !== item.id ? "arm" : "run";
}

/** The power action each power row sends to `power_action_cmd`, when it is one. */
export const POWER_OF: Partial<Record<LensMenuId, string>> = {
  sleep: "sleep",
  restart: "restart",
  shutdown: "shutdown",
  lock: "lock",
  signout: "signout",
};

/** Next row for the arrow keys, wrapping at the ends. */
export function nextIndex(i: number, key: "ArrowDown" | "ArrowUp" | "Home" | "End", n: number): number {
  if (n <= 0) return 0;
  if (key === "Home") return 0;
  if (key === "End") return n - 1;
  return (i + (key === "ArrowDown" ? 1 : n - 1)) % n;
}

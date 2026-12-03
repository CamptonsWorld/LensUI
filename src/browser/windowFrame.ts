// Lens Browser's window frame (Make it yours › Window).
//
//   unified — the default: no Windows title bar. Lens's traffic lights sit at the start of the top
//             row (the sidebar's top row, the tab strip or the toolbar, whichever is top-left), and
//             that row is the drag area. One header, like Safari or Arc.
//   windows — the standard Windows title bar above everything, as before.
//
// host.rs turns the native title bar on or off from the same setting (apply_frame). Pure, tested
// in src/__tests__/browserWindowFrame.test.ts.
import type { Appearance } from "./api";

export type Frame = "unified" | "windows";
export const FRAMES: Frame[] = ["unified", "windows"];
export const DEFAULT_FRAME: Frame = "unified";

export function frameOf(a: Pick<Appearance, "frame"> | null | undefined): Frame {
  return a?.frame === "windows" ? "windows" : DEFAULT_FRAME;
}

/** Where the traffic lights go: the element that owns the window's top-left corner. */
export type ButtonsHost = "side" | "strip" | "top" | "none";

export function buttonsHost(o: {
  frame: Frame;
  /** The vertical sidebar shows. */
  sideOpen: boolean;
  horizontal: boolean;
  sideMode: "full" | "stack";
  side: "left" | "right";
  /** The first row of the horizontal top chrome (tabModes.geometry rows[0]). */
  firstRow: "strip" | "toolbar";
}): ButtonsHost {
  if (o.frame === "windows") return "none";
  if (o.horizontal) return o.firstRow === "strip" ? "strip" : "top";
  // The full sidebar on the left owns the corner. The icon stack (56 px) is too narrow for three
  // buttons, and a right-hand sidebar leaves the corner to the toolbar.
  if (o.sideOpen && o.side === "left" && o.sideMode === "full") return "side";
  return "top";
}

/** The browser's buttons sit top-left, so they read in the Mac order there: close, minimise,
 * zoom. Their look follows Lens's Window Buttons style. */
export const BUTTON_ORDER = "red-yellow-green";

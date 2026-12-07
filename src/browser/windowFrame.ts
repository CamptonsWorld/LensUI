// Lens Browser's window frame (Make it yours › Window).
//
//   unified — the default: no Windows title bar. Lens's traffic lights sit at the end of the top
//             row (the toolbar, the tab strip or a right-hand sidebar, whichever is
//             top-right), and that row is the drag area. One header, like Safari or Arc.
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

/** Where the traffic lights go: the element that owns the window's top-right corner. */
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
  /** The address and keys sit at the top of the pane (layout.ts addressInSidebar): no top row. */
  paneTop?: boolean;
}): ButtonsHost {
  if (o.frame === "windows") return "none";
  if (o.paneTop && o.sideOpen && !o.horizontal) return "side";
  // A full sidebar on the right owns the corner; the icon stack (56 px) is too narrow for three
  // buttons, so then the top row beside it takes them.
  if (!o.horizontal && o.sideOpen && o.side === "right" && o.sideMode === "full") return "side";
  if (o.horizontal) return o.firstRow === "strip" ? "strip" : "top";
  return "top";
}

/** The buttons sit top-right (2026-12-03, Campton: "move the traffic icons to the right side"), in
 * Lens's own order from Settings › Window Buttons: minimise · zoom · close by default, so close
 * stays in the far corner as on every other Windows window. */
export type ButtonOrder = "yellow-green-red" | "green-yellow-red" | "red-yellow-green";
export function buttonOrder(order: string | undefined): ButtonOrder {
  return order === "green-yellow-red" || order === "red-yellow-green" ? order : "yellow-green-red";
}

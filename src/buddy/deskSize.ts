// Lens Buddy: how big it stands on the desktop, as many times the size it first comes out at. Its feet
// stay where they are and its window grows with it (src-tauri/src/buddy/edge.rs). Its words and its
// talk box keep their size. On a small screen it is as big as there is room for.
import { soleY, type Build } from "./render/body";
import { standsIn } from "./render/layout";
import { edgeY } from "./seat";

/** The figure's box at its first size, in px (src/surfaces/deskBuddy.css). */
export const DESK_BOX = { w: 150, h: 204 } as const;

export const DESK_SIZES = [
  { id: "small", label: "Small", big: 0.75 },
  { id: "usual", label: "Usual", big: 1 },
  { id: "large", label: "Large", big: 1.4 },
  { id: "huge", label: "Huge", big: 1.9 },
  { id: "giant", label: "Giant", big: 2.5 },
] as const;
export type DeskSize = (typeof DESK_SIZES)[number];

/**
 * How far over the foot of its box this body's soles are, and the line it sits on with its legs over an edge,
 * in px at its first size. Lens Core stands it on the floor and sits it on the Dock by these.
 */
export function deskLines(b: Build): { soles: number; seat: number } {
  const { w, h } = DESK_BOX, { y, unit } = standsIn(w, h, b);
  return { soles: h - y - soleY(b) * unit, seat: h - y - edgeY(b) * unit };
}

/** The one nearest to this. */
export const sizeOf = (big: number): DeskSize => DESK_SIZES.reduce((a, b) => (Math.abs(b.big - big) < Math.abs(a.big - big) ? b : a));

/** The next one up or down, or the same at the end of them. */
export const nextSize = (big: number, up: boolean): DeskSize => {
  const now = sizeOf(big);
  return DESK_SIZES[DESK_SIZES.indexOf(now) + (up ? 1 : -1)] ?? now;
};

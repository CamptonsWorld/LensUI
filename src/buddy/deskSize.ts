// Lens Buddy: how big it stands on the desktop, as many times the size it first comes out at. Its feet
// stay where they are and its window grows with it (src-tauri/src/buddy/edge.rs). Its words and its
// talk box keep their size. On a small screen it is as big as there is room for.
export const DESK_SIZES = [
  { id: "small", label: "Small", big: 0.75 },
  { id: "usual", label: "Usual", big: 1 },
  { id: "large", label: "Large", big: 1.4 },
  { id: "huge", label: "Huge", big: 1.9 },
  { id: "giant", label: "Giant", big: 2.5 },
] as const;
export type DeskSize = (typeof DESK_SIZES)[number];

/** The one nearest to this. */
export const sizeOf = (big: number): DeskSize => DESK_SIZES.reduce((a, b) => (Math.abs(b.big - big) < Math.abs(a.big - big) ? b : a));

/** The next one up or down, or the same at the end of them. */
export const nextSize = (big: number, up: boolean): DeskSize => {
  const now = sizeOf(big);
  return DESK_SIZES[DESK_SIZES.indexOf(now) + (up ? 1 : -1)] ?? now;
};

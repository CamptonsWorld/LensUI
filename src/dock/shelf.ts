// Pop-outs joined to the Dock open like a shelf (DESIGN.md §5.0.2): the Dock stays exactly as it is
// (same size, every icon where it was) and the panel rises straight out of its edge, centred on it.
// The panel itself never scales or slides sideways: a clip uncovers it from the Dock outwards while
// it settles the last few pixels, on the opening spring. Closing runs the same path back into the
// Dock, quicker and soft. Transform and clip only, so it stays on the compositor.
//
// Two users: the Dock's search panel (an element in the Dock window, animated here with glide) and
// Settings joined to the Dock (its own window; the CSS in src/styles/global.css › Shelf does the same
// thing with the surface glide's classes, keyed by `data-shelf` on its root).
import { glide, type GlideHandle, type Pose } from "../ui/motion";

export type ShelfEdge = "bottom" | "top" | "left" | "right";

/** How far the panel settles towards its place while it is uncovered (DESIGN.md §5.0 rule 4: 6–12 px). */
export const SHELF_SETTLE = 10;

type Insets = [number, number, number, number];

/** The four px insets of a computed `clip-path: inset(...)` (1–4 values; "none" is no clip). */
export function parseInset(clip: string | null | undefined): Insets {
  const m = /inset\(([^)]*)\)/.exec(clip ?? "");
  if (!m) return [0, 0, 0, 0];
  const v = m[1].split(/\s+round\s+/)[0].trim().split(/\s+/).map((s) => parseFloat(s) || 0);
  const [t, r = t, b = t, l = r] = v;
  return [t, r, b, l];
}

/**
 * The shelf's two poses for a panel of `size` attached to a Dock on `edge`, given the clip the panel
 * wears at rest (its shadow room). Closed: the side away from the Dock is clipped right down to the
 * Dock and the panel sits SHELF_SETTLE px towards it. Open: its own clip, in place.
 */
export function shelfPoses(edge: ShelfEdge, size: { width: number; height: number }, rest: Insets): { closed: Pose; open: Pose } {
  const [t, r, b, l] = rest;
  // Closed: the far side clipped down to the Dock, the two other sides at the panel's own edge (its
  // shadow room opens with it, so no hard-edged band of shadow shows beside the rising panel), and
  // the Dock's side as it rests (the joint never changes).
  const h = Math.round(size.height);
  const w = Math.round(size.width);
  const closed: Pose =
    edge === "bottom"
      ? { clip: [h, 0, b, 0], y: SHELF_SETTLE }
      : edge === "top"
        ? { clip: [t, 0, h, 0], y: -SHELF_SETTLE }
        : edge === "left"
          ? { clip: [0, w, 0, l], x: -SHELF_SETTLE }
          : { clip: [0, r, 0, w], x: SHELF_SETTLE };
  return { closed, open: { clip: [t, r, b, l] } };
}

function posesFor(el: HTMLElement, edge: ShelfEdge) {
  const r = el.getBoundingClientRect();
  return shelfPoses(edge, { width: r.width, height: r.height }, parseInset(getComputedStyle(el).clipPath));
}

/** Rise out of the Dock: from clipped at the Dock's edge to the panel's resting clip, on the spring. */
export function shelfOpen(el: Element | null | undefined, edge: ShelfEdge): GlideHandle {
  const html = el as HTMLElement | null | undefined;
  if (!html?.getBoundingClientRect) return glide(null, {}, {});
  const { closed, open } = posesFor(html, edge);
  return glide(html, closed, open, { duration: "open", ease: "open" });
}

/** Fold back into the Dock: quicker, soft at both ends, held closed until the panel is removed. */
export function shelfClose(el: Element | null | undefined, edge: ShelfEdge): GlideHandle {
  const html = el as HTMLElement | null | undefined;
  if (!html?.getBoundingClientRect) return glide(null, {}, {});
  const { closed, open } = posesFor(html, edge);
  return glide(html, open, closed, { duration: "close", ease: "close", hold: true });
}

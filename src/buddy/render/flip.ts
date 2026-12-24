// Lens Buddy: going over. A flip turns the whole picture round the middle of the figure (layout.ts
// `goneOver` says how far and round where), on a page by turning the canvas it is drawn on.
import type { goneOver } from "./layout";

type Over = ReturnType<typeof goneOver>;

/** Turns a canvas on its page as far over as the picture on it is. */
export function turnOver(canvas: HTMLCanvasElement, over: Over): void {
  const { style } = canvas;
  if (over) {
    style.transformOrigin = `${((100 * over.x) / canvas.width).toFixed(2)}% ${((100 * over.y) / canvas.height).toFixed(2)}%`;
    style.transform = `rotate(${over.angle.toFixed(4)}rad)`;
  } else if (style.transform) style.transform = "";
}

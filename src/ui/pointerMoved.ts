/**
 * Whether the pointer really moved. When a list redraws or scrolls under a resting mouse, the
 * browser sends the row that lands there the same events as if the person had pointed at it, and
 * a list that selects on those opens the wrong row on Enter. Every list that selects what is
 * pointed at asks here first.
 */
let at: { x: number; y: number } | null = null;

// A window that was away starts over: Windows tells it where the pointer rests, not that it moved.
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => (at = null));

export function pointerMoved(e: { screenX: number; screenY: number }): boolean {
  const moved = at !== null && (at.x !== e.screenX || at.y !== e.screenY);
  at = { x: e.screenX, y: e.screenY };
  return moved;
}

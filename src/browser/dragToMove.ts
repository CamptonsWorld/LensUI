// Press, hold and drag on the address bar moves the Lens Browser window; a plain click still opens
// the address for typing (2026-12-04, Campton: the top row leaves little room to grab).
// The movement test is pure and unit-tested (src/__tests__/browserDragToMove.test.ts).
import type React from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { quiet } from "./oops";

/** How far (px) the pointer travels with the button held before it counts as a drag, not a click. */
export const DRAG_SLOP = 5;

export function isDrag(dx: number, dy: number, slop = DRAG_SLOP): boolean {
  return dx * dx + dy * dy > slop * slop;
}

/**
 * Handlers for a button that is also a grab handle. The window moves once the pointer leaves the
 * slop with the left button down; the click that ends such a drag is swallowed.
 */
export function dragToMove(): Pick<React.DOMAttributes<HTMLElement>, "onPointerDown" | "onClickCapture"> {
  let dragged = false;
  return {
    onPointerDown(e) {
      if (e.button !== 0 || e.pointerType === "touch") return;
      dragged = false;
      const x0 = e.clientX;
      const y0 = e.clientY;
      const el = e.currentTarget;
      // Keep the moves coming even if the pointer leaves the button before the slop.
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // No capture (the pointer is already gone): the drag simply doesn't start.
      }
      const move = (m: PointerEvent) => {
        if (!isDrag(m.clientX - x0, m.clientY - y0)) return;
        dragged = true;
        stop();
        try {
          void getCurrentWindow().startDragging().catch(quiet);
        } catch {
          // The parity harness has no Tauri window.
        }
      };
      const stop = () => {
        el.removeEventListener("pointermove", move);
        el.removeEventListener("pointerup", stop);
        el.removeEventListener("pointercancel", stop);
      };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", stop);
      el.addEventListener("pointercancel", stop);
    },
    onClickCapture(e) {
      if (!dragged) return;
      dragged = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}


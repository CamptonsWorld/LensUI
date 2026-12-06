// The left pane's edge: drag it to size the pane (docs/plans/browser-workspace.md §4). The page
// follows live (the width goes straight onto the root's --lb-side, and the page's ResizeObserver
// moves the tab), and the width is saved once you let go. Arrow keys size it in 8 px steps;
// a double click puts it back to the default.
import React, { useRef, useState } from "react";
import { DEFAULT_SIDEBAR, SIDEBAR_WIDTH } from "./api";

export const clampSide = (w: number) => Math.round(Math.min(SIDEBAR_WIDTH.max, Math.max(SIDEBAR_WIDTH.min, w)));

export function SideGrip({ width, side, onWidth }: { width: number; side: "left" | "right"; onWidth(w: number): void }) {
  const [drag, setDrag] = useState(false);
  const start = useRef<{ x: number; w: number; root: HTMLElement | null; last: number } | null>(null);
  const dir = side === "right" ? -1 : 1;

  const live = (w: number) => start.current?.root?.style.setProperty("--lb-side", `${w}px`);

  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const root = e.currentTarget.closest<HTMLElement>(".lb-root");
    root?.classList.add("is-sizing");
    start.current = { x: e.clientX, w: width, root, last: width };
    setDrag(true);
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = start.current;
    if (!st) return;
    st.last = clampSide(st.w + (e.clientX - st.x) * dir);
    live(st.last);
  };
  const up = () => {
    const st = start.current;
    if (!st) return;
    st.root?.classList.remove("is-sizing");
    start.current = null;
    setDrag(false);
    if (st.last !== width) onWidth(st.last);
  };
  const key = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 32 : 8;
    const k = e.key;
    let w: number | null = null;
    if (k === "ArrowRight") w = width + step * dir;
    if (k === "ArrowLeft") w = width - step * dir;
    if (k === "Home") w = SIDEBAR_WIDTH.min;
    if (k === "End") w = SIDEBAR_WIDTH.max;
    if (w === null) return;
    e.preventDefault();
    onWidth(clampSide(w));
  };

  return (
    <div
      className={`lb-side-grip${drag ? " is-dragging" : ""}`}
      role="separator"
      aria-orientation="vertical"
      aria-label="Pane width"
      aria-valuemin={SIDEBAR_WIDTH.min}
      aria-valuemax={SIDEBAR_WIDTH.max}
      aria-valuenow={width}
      tabIndex={0}
      data-tip="Drag to size. Double-click for the default."
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onDoubleClick={() => onWidth(DEFAULT_SIDEBAR.width)}
      onKeyDown={key}
    />
  );
}

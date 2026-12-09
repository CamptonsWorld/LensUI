import React from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { oops } from "../ui/oops";

type Edge = "North" | "South" | "East" | "West" | "NorthEast" | "NorthWest" | "SouthEast" | "SouthWest";
const EDGES: Edge[] = ["North", "South", "East", "West", "NorthEast", "NorthWest", "SouthEast", "SouthWest"];

/**
 * Lens Music is frameless and see-through, so Windows gives it no edge to drag. These thin strips
 * along its edges and corners resize it, as any window's edges do (ORION, 12-09). Hidden while the
 * window fills the screen. Aero Snap still works: the drag is Windows' own (SC_SIZE).
 */
export const ResizeEdges: React.FC<{ off?: boolean }> = ({ off }) =>
  off ? null : (
    <div className="lm-resize" aria-hidden>
      {EDGES.map((e) => (
        <span key={e} className={`lm-resize-${e.toLowerCase()}`}
          onMouseDown={(ev) => {
            if (ev.button !== 0) return;
            ev.preventDefault();
            void getCurrentWindow().startResizeDragging(e).catch(oops("resize the window"));
          }} />
      ))}
    </div>
  );

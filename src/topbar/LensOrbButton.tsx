// The Lens orb at the far left of the Top Bar (docs/plans/lens-menu.md). A click opens the
// Dashboard (your apps, your widgets, Ask Lens) under it; a right-click opens the Lens menu (About
// Lens, Settings, Lens Store, Force quit, Sleep, Restart, Shut down, Lock). A second press of
// either closes it. It replaced the orb at the right and the separate Dashboard button.
import React, { useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { LensCloud } from "../presence/LensCloud";
import { logFail } from "../failsafe/calls";
import { screenPoint } from "../ui/screenPoint";
import "./lensOrbButton.css";

/** The orb's left edge on screen (physical pixels), so the menu lines up with it on any display. */
function leftEdge(el: HTMLElement | null): Promise<number | null> {
  const r = el?.getBoundingClientRect();
  return r ? screenPoint(r.left, r.top).then((p) => p.x) : Promise.resolve(null);
}

export const LensOrbButton: React.FC = () => {
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <button
      ref={ref}
      type="button"
      className="topbar-icon-btn lob-btn"
      data-guide-id="topbar.orb"
      aria-label="Open Dashboard. Right-click for the Lens menu"
      aria-haspopup="menu"
      onClick={() => void invoke("toggle_dashboard").catch(logFail("Top Bar", "open the Dashboard"))}
      onContextMenu={(e) => {
        e.preventDefault();
        void leftEdge(ref.current)
          .then((anchorX) => invoke("toggle_lens_menu", { anchorX }))
          .catch(logFail("Top Bar", "open the Lens menu"));
      }}
      onKeyDown={(e) => {
        // The Menu key and Shift+F10 open the Lens menu, like a right-click.
        if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
          e.preventDefault();
          void leftEdge(ref.current)
            .then((anchorX) => invoke("toggle_lens_menu", { anchorX }))
            .catch(logFail("Top Bar", "open the Lens menu"));
        }
      }}
    >
      <span className="lob-orb" aria-hidden="true">
        <LensCloud />
      </span>
    </button>
  );
};

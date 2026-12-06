// The Lens orb at the far left of the Top Bar (docs/plans/lens-menu.md). A click opens Lens
// Browser, Lens's core surface, whether or not it is Windows' default browser (Campton
// 2026-12-06); with topBar.orbOpensHome on it opens Home (the Dashboard) instead. A right-click
// opens the Lens menu (About Lens, Settings, Lens Store, Force quit, Sleep, Restart, Shut down,
// Lock); a second press closes it.
import React, { useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { LensMark } from "../presence/LensMark";
import { logFail } from "../failsafe/calls";
import { screenPoint } from "../ui/screenPoint";
import "./lensOrbButton.css";

/** The orb's left edge on screen (physical pixels), so the menu lines up with it on any display. */
function leftEdge(el: HTMLElement | null): Promise<number | null> {
  const r = el?.getBoundingClientRect();
  return r ? screenPoint(r.left, r.top).then((p) => p.x) : Promise.resolve(null);
}

/** What a click on the orb does: Lens Browser by default, Home when the person picked it. */
export function orbClick(opensHome: boolean): Promise<unknown> {
  return opensHome
    ? invoke("toggle_dashboard").catch(logFail("Top Bar", "open the Dashboard"))
    : invoke("browser_open", { url: null }).catch(logFail("Top Bar", "open Lens Browser"));
}

export const LensOrbButton: React.FC<{ opensHome?: boolean }> = ({ opensHome = false }) => {
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <button
      ref={ref}
      type="button"
      className="topbar-icon-btn lob-btn"
      data-guide-id="topbar.orb"
      aria-label={`${opensHome ? "Open Home" : "Open Lens Browser"}. Right-click for the Lens menu`}
      aria-haspopup="menu"
      onClick={() => void orbClick(opensHome)}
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
      {/* The hero art itself (DESIGN.md P11), never a cheaper redraw: Campton 2026-12-06. */}
      <LensMark size={18} className="lob-orb" />
    </button>
  );
};

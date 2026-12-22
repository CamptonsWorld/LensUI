// The Lens orb at the far left of the Top Bar (docs/plans/lens-menu.md). A click opens Lens
// Browser, Lens's core surface, whether or not it is Windows' default browser (Campton
// 2026-12-06), and a second click, with Lens Browser in front, sucks it back into the orb. The
// old Dashboard window is retired: Home lives in Lens Browser's new tab. A right-click
// opens the Lens menu (About Lens, Settings, Lens Store, Force quit, Sleep, Restart, Shut down,
// Lock); a second press closes it.
import React, { useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { LensMark } from "../presence/LensMark";
import { logFail } from "../failsafe/calls";
import { screenPoint } from "../ui/screenPoint";
import { useAgentsPaused } from "../presence/paused";
import "./lensOrbButton.css";

/** The orb's left edge on screen (physical pixels), so the menu lines up with it on any display. */
function leftEdge(el: HTMLElement | null): Promise<number | null> {
  const r = el?.getBoundingClientRect();
  return r ? screenPoint(r.left, r.top).then((p) => p.x) : Promise.resolve(null);
}

/** The orb's centre on screen (physical pixels): where Lens Browser goes into and comes out of. */
function centre(el: HTMLElement | null): Promise<{ x: number; y: number } | null> {
  const r = el?.getBoundingClientRect();
  return r ? screenPoint(r.left + r.width / 2, r.top + r.height / 2) : Promise.resolve(null);
}

/** What a click on the orb does: opens Lens Browser, or, when it's already in front, sucks it
 *  back into the orb (Campton 2026-12-06), and the next click brings it out again. */
export function orbClick(el: HTMLElement | null = null): Promise<unknown> {
  // screenPoint falls back to screenX × dpr by itself, so centre() doesn't reject.
  return centre(el)
    .then((p) => invoke("browser_orb_toggle", { orbX: p?.x ?? null, orbY: p?.y ?? null }))
    .catch(logFail("Top Bar", "open Lens Browser"));
}

export const LensOrbButton: React.FC = () => {
  const ref = useRef<HTMLButtonElement>(null);
  const paused = useAgentsPaused();
  return (
    <button
      ref={ref}
      type="button"
      className={`topbar-icon-btn lob-btn ${paused ? "is-paused" : ""}`}
      data-guide-id="topbar.orb"
      aria-label={paused ? "Agents are paused. Right-click to resume them. Click to open Lens Browser" : "Open Lens Browser. Right-click for the Lens menu"}
      aria-haspopup="menu"
      onClick={() => void orbClick(ref.current)}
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
      {paused ? <span className="lob-pause" aria-hidden="true" /> : null}
    </button>
  );
};

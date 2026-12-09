// The gesture card (docs/GESTURES.md): the `gesturehud` window above the Dock. While you use
// camera gestures on the desktop it shows what Lens sees, so a move is never met with silence:
// "Hold still…" with a ring filling while you wake Lens, "Lens is awake" with your moves, the move
// under way ("Keep holding: ask Lens"), what a move did ("Next desktop", with a tick), why it
// couldn't, and "almost" when a swipe fell short or Lens was asleep. The window is click-through
// and never focused (Rust: gesture_hud.rs); only words and a gesture's name reach it, never the
// camera picture.
import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Check, X } from "lucide-react";
import { useLensState } from "../hooks/useLensState";
import type { GestureSettings } from "./catalog";
import { GestureGlyph } from "./Glyphs";
import { hudView, type HudCard } from "./hudView";
import { quiet } from "../ui/oops";
import "./gestureHud.css";

export { hudView, type HudCard };

/** A ring that fills with `progress` (0..1) around the move's hand. */
const Ring: React.FC<{ progress: number | null }> = ({ progress }) => {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <svg className="ghud-ring" viewBox="0 0 60 60" aria-hidden>
      <circle cx="30" cy="30" r={r} className="ghud-ring-track" />
      {progress !== null && <circle cx="30" cy="30" r={r} className="ghud-ring-fill" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, progress)))} />}
    </svg>
  );
};

export const GestureHudSurface: React.FC = () => {
  const { config } = useLensState(); // theme tokens, and the person's own gesture map
  const [card, setCard] = useState<HudCard | null>(null);
  useEffect(() => {
    document.documentElement.classList.add("ghud-page");
    const un = listen<HudCard>("lens://gestures/hud", (e) => setCard(e.payload));
    // The card sent while this page was still loading.
    invoke<HudCard | null>("gestures_hud_last")
      .then((c) => c && setCard((was) => was ?? c))
      .catch(quiet);
    return () => void un.then((f) => f()).catch(quiet);
  }, []);
  const gs = config?.gestures as Partial<GestureSettings> | undefined;
  const view = hudView(card, { map: gs?.map ?? {}, flip: !!gs?.flip, off: gs?.off ?? [] });
  return (
    <div className="ghud" aria-hidden="true">
      {view && (
        <div key={`${view.tone}-${view.glyph}-${view.glyph === "grab" && view.tone === "doing" ? "slide" : view.title}`} className={`ghud-card is-${view.tone}`}>
          <span className="ghud-mark">
            <Ring progress={view.progress} />
            <span className="ghud-glyph">
              <GestureGlyph id={view.glyph} size={26} />
            </span>
            {view.tone === "done" && (
              <span className="ghud-badge">
                <Check size={12} strokeWidth={3} />
              </span>
            )}
            {view.tone === "missed" && (
              <span className="ghud-badge">
                <X size={12} strokeWidth={3} />
              </span>
            )}
          </span>
          <span className="ghud-text">
            <b>{view.title}</b>
            {view.line && <span>{view.line}</span>}
          </span>
        </div>
      )}
    </div>
  );
};

export default GestureHudSurface;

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
import { cueLine, hintLine, type GestureId, type GestureSettings } from "./catalog";
import { GestureGlyph } from "./Glyphs";
import type { Cue } from "./classify";
import { quiet } from "../ui/oops";
import "./gestureHud.css";

export interface HudCard {
  show: boolean;
  awake?: boolean;
  cue?: Cue | null;
  /** A pinch is held and sliding: the volume follows the hand. `level` is the real volume once set. */
  sliding?: boolean;
  level?: number | null;
  fired?: { gesture: string; ok: boolean; label: string; note: string | null } | null;
}

/** What the card says, from the gestures window's state and the person's own map. */
export function hudView(
  card: HudCard | null,
  g: Pick<GestureSettings, "map" | "flip" | "off"> | null | undefined,
): { tone: "done" | "missed" | "doing" | "awake"; glyph: GestureId; title: string; line: string; progress: number | null } | null {
  if (!card?.show) return null;
  const f = card.fired;
  if (f) {
    return {
      tone: f.ok ? "done" : "missed",
      glyph: (f.gesture as GestureId) || "wake",
      title: f.label,
      line: f.note ?? (f.ok ? "" : "Lens saw the move, but it didn't run."),
      progress: null,
    };
  }
  if (card.sliding) {
    const lv = typeof card.level === "number" ? card.level : null;
    return { tone: "doing", glyph: "grab", title: lv === null ? "Volume" : `Volume ${lv} %`, line: "Slide up or down. Let go to keep it.", progress: lv === null ? null : lv / 100 };
  }
  const cue = cueLine(card.cue, g);
  if (cue) {
    const line =
      card.cue?.kind === "waking"
        ? "Keep your open palm still to wake Lens."
        : card.cue?.kind === "missed" && card.cue.why === "asleep"
          ? "Moves count once Lens is awake. Hold an open palm still first."
          : card.cue?.kind === "missed"
            ? "Almost. Move about a hand's width, quick and straight."
            : "";
    return { tone: cue.tone === "missed" ? "missed" : "doing", glyph: cue.glyph, title: cue.text, line, progress: cue.progress };
  }
  if (card.awake) return { tone: "awake", glyph: "wake", title: "Lens is awake", line: hintLine({ map: g?.map, flip: g?.flip, off: g?.off ?? [] }), progress: null };
  return null;
}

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

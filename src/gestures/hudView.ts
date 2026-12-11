// What the gesture card says (src/gestures/GestureHudSurface.tsx), kept free of Tauri so it's
// tested on its own (src/__tests__/gestureHud.test.ts).
import { cueLine, hintLine, type GestureId, type GestureSettings } from "./catalog";
import type { Cue } from "./classify";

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
          : card.cue?.kind === "edge"
            ? "Your hand is at the edge of the camera's view, so moves leave the picture."
            : card.cue?.kind === "missed"
            ? "Almost. Move about a hand's width, quick and straight."
            : "";
    return { tone: cue.tone === "missed" ? "missed" : "doing", glyph: cue.glyph, title: cue.text, line, progress: cue.progress };
  }
  if (card.awake) return { tone: "awake", glyph: "wake", title: "Lens is awake", line: hintLine({ map: g?.map, flip: g?.flip, off: g?.off ?? [] }), progress: null };
  return null;
}

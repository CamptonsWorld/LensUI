// How the music mini player (Dock / Top Bar) looks: kept on this PC and shared by every Lens window
// (same origin), so a change from the pill's own settings face shows in the Dock, the Top Bar and
// Settings › Music at once. Where it lives (Dock, Top Bar, hidden) stays in MusicConfig.miniPlayer.
import { useEffect, useState } from "react";

export interface MiniPrefs {
  /** Small bars that move with the sound, beside the title. */
  visualizer: boolean;
  /** The app's name (Spotify, Edge…) at rest. */
  showSource: boolean;
  /** Which end of the Dock it sits at. */
  side: "start" | "end";
  /** Volume points per notch (wheel and the − / + keys). */
  step: number;
  /** Hidden from the pill's own Hide key: folded to a small note in the same spot until shown
   *  again. Kept on this PC, so it stays hidden across songs, restarts and every Lens window. */
  folded: boolean;
}

export const MINI_DEFAULTS: MiniPrefs = { visualizer: true, showSource: true, side: "end", step: 4, folded: false };
const KEY = "lens.music.mini";
const EVENT = "lens-music-mini";

export function readMiniPrefs(): MiniPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as Partial<MiniPrefs>) : {};
    const step = Number(v.step);
    return {
      visualizer: typeof v.visualizer === "boolean" ? v.visualizer : MINI_DEFAULTS.visualizer,
      showSource: typeof v.showSource === "boolean" ? v.showSource : MINI_DEFAULTS.showSource,
      side: v.side === "start" ? "start" : "end",
      step: [2, 4, 5, 10].includes(step) ? step : MINI_DEFAULTS.step,
      folded: v.folded === true,
    };
  } catch {
    return { ...MINI_DEFAULTS }; // storage blocked (private window, harness): the defaults
  }
}

export function saveMiniPrefs(patch: Partial<MiniPrefs>): MiniPrefs {
  const next = { ...readMiniPrefs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage blocked: the change lasts for this window only */
  }
  window.dispatchEvent(new Event(EVENT));
  return next;
}

/** The current prefs, kept in step across Lens windows. */
export function useMiniPrefs(): MiniPrefs {
  const [p, setP] = useState<MiniPrefs>(() => (typeof window === "undefined" ? { ...MINI_DEFAULTS } : readMiniPrefs()));
  useEffect(() => {
    const on = () => setP(readMiniPrefs());
    window.addEventListener("storage", on);
    window.addEventListener(EVENT, on);
    return () => {
      window.removeEventListener("storage", on);
      window.removeEventListener(EVENT, on);
    };
  }, []);
  return p;
}

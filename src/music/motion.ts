// How much the music mini player moves, by Performance tier (Settings › Windows & Keys,
// src-tauri/src/app/perf_tier.rs) and by which window it sits in. Pure, so it is unit-tested.
//
// A mini player that moves draws new frames all the time: its visualizer asks for the sound level
// about 8 times a second and glides between readings, and a long title scrolls forever. Every
// display's Dock (and Top Bar) runs its own copy, so on a PC with three screens the same player
// was drawn three times over, all day while music played (0.7.2 measure on CAMPTOP: about 8% of a
// processor core per Dock, and most of the graphics load).

export interface MusicMotion {
  /** The visualizer follows the sound level. Off: its bars hold still (still showing "playing"). */
  visualizer: boolean;
  /** A title too long for the pill scrolls round and round. Off: it scrolls through once when the
   *  song starts, then rests. */
  marqueeLoops: boolean;
}

/** The main display's Dock or Top Bar ("dock", "topbar"); other displays' copies carry a suffix
 *  ("dock-1920_0", "topbar-1"). */
export function isMainBar(windowLabel: string): boolean {
  return windowLabel === "" || !windowLabel.includes("-");
}

/**
 * Full: everything moves, on every display (as before 0.7.3).
 * Balanced (the usual tier): the visualizer moves on the main display's Dock or Top Bar only, and a
 * long title scrolls once per song.
 * Light: the visualizer holds still and a long title scrolls once per song.
 */
export function musicMotion(tier: string | null | undefined, windowLabel: string): MusicMotion {
  switch ((tier || "balanced").toLowerCase()) {
    case "full":
      return { visualizer: true, marqueeLoops: true };
    case "light":
      return { visualizer: false, marqueeLoops: false };
    default:
      return { visualizer: isMainBar(windowLabel), marqueeLoops: false };
  }
}

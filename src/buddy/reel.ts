// Lens Buddy: the reel. A short, scripted run through what the Buddy can do: it arrives and waves
// hello, comes in close for a wink, steps back to show what Lens thinking, working and finishing look
// like, then dances, goes over backwards and takes a bow. Pure data and one pure function, so the whole run is testable
// without a canvas.
//
// The reel never asks for anything the person could not do by hand: every cue is a shot, a move or a
// Lens state the studio already has a button for.
import type { MoveId } from "./moves";
import type { BuddyShot, MagicState } from "./types";

export interface ReelCue {
  /** Seconds from the start of the reel. */
  at: number;
  /** Sink out of the frame, or rise back into it. */
  presence?: "leave" | "enter";
  shot?: BuddyShot;
  move?: MoveId;
  /** What Lens is doing, as the Buddy should show it from here on. */
  magic?: MagicState;
}

export const REEL: readonly ReelCue[] = [
  { at: 0, presence: "leave", magic: "idle" },
  { at: 0.55, presence: "enter", shot: "full" },
  { at: 2.2, move: "hello" },
  { at: 5.0, shot: "close" },
  { at: 6.2, move: "winkLeft" },
  { at: 7.6, move: "smile" },
  { at: 9.9, shot: "bust" },
  { at: 10.5, move: "lookAround" },
  { at: 14.0, shot: "full" },
  { at: 14.8, magic: "thinking" },
  { at: 18.0, magic: "acting" },
  { at: 20.8, magic: "waiting" },
  { at: 23.4, magic: "done" },
  { at: 25.6, magic: "idle", move: "dance" },
  { at: 30.2, move: "backflip" },
  { at: 33.0, move: "bow" },
];

/** The reel is over this many seconds after it starts. */
export const REEL_SECONDS = 35.8;

/** The cues that fall in the stretch (from, to]: everything a frame that ends at `to` has to act on. */
export function cuesBetween(from: number, to: number, cues: readonly ReelCue[] = REEL): ReelCue[] {
  return cues.filter((c) => (from < 0 ? c.at <= to : c.at > from && c.at <= to));
}

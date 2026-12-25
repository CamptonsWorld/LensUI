// The ring round the one thing that Lens is showing somebody in an app (docs/plans/buddy-shows-you.md, "The ring"). Pure:
// where it and its words go on the screen, and when it comes in anew. Rust says where the thing is
// (src-tauri/src/presence/ring.rs); RingLayer.tsx draws this.

import type { LRect, Round } from "./types";

/** The ring stands this far from the thing, and stays this far on the screen. */
const PAD = 4;
const EDGE = 2;
/** Between the ring and its words, and between those and the side of the screen. */
const GAP = 10;
const SIDE = 8;

export interface Size {
  w: number;
  h: number;
}

/** The ring as it is on screen. */
export interface Up {
  round: Round;
  /** Off, it fades out where it was. */
  on: boolean;
  /** Another one each time that it comes in anew. */
  life: number;
}

/** What a round from Rust makes of the ring on screen. */
export function heard(up: Up | null, round: Round): Up | null {
  // One that is over can't take away the next.
  if (!round.target) return up?.on && up.round.show === round.show ? { ...up, on: false } : up;
  const same = up?.on && up.round.show === round.show && up.round.step === round.step;
  return { round, on: true, life: same ? up.life : (up?.life ?? 0) + 1 };
}

/** The box of the ring round a thing: all of it is on the screen, also for a button in its very corner. */
export function ringBox(target: LRect, screen: Size): LRect {
  const x = Math.max(EDGE, target.x - PAD);
  const y = Math.max(EDGE, target.y - PAD);
  const right = Math.min(screen.w - EDGE, target.x + target.w + PAD);
  const foot = Math.min(screen.h - EDGE, target.y + target.h + PAD);
  return { x, y, w: Math.max(2 * PAD, right - x), h: Math.max(2 * PAD, foot - y) };
}

/** Where the words go: under the ring, over it where there is no room, and in it at the foot when it fills the screen. */
export function wordsAt(ring: LRect, words: Size, screen: Size): { x: number; y: number } {
  const under = ring.y + ring.h + GAP;
  const over = ring.y - GAP - words.h;
  const y = under + words.h <= screen.h - SIDE ? under : over >= SIDE ? over : ring.y + ring.h - GAP - words.h;
  const middle = ring.x + ring.w / 2 - words.w / 2;
  return { x: Math.round(Math.max(SIDE, Math.min(screen.w - SIDE - words.w, middle))), y: Math.round(Math.max(SIDE, y)) };
}

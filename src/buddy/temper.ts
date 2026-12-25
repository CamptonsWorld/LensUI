// Lens Buddy: its temper, called its personality on screen. How lively it is (engine.ts LEVEL_FEEL)
// says how much it does. Its temper says how it does it: how far and how quickly its eyes roam, how
// low its lids hang, how fast its head follows, which small moves it makes when it is lively enough
// to make any, and the manner an AI answers in. Calm is how every Buddy comes.
//
// It belongs to the Buddy a person has, like its voice: it is kept with it (store.ts) and never
// goes out with one they share (share.ts).
import type { MoveId } from "./moves";
import type { BuddyTemper } from "./types";

export interface TemperFeel {
  /** How far its eyes roam by themselves, and how quickly, against a calm one's. */
  roam: number;
  pace: number;
  /** Seconds between small eye movements, and their size against a calm one's. */
  darts: readonly [number, number];
  dart: number;
  /** The time between blinks, against a calm one's. */
  blink: number;
  /** 0…1: how low its lids hang while nothing has its attention. */
  lids: number;
  /** Held in its face: a smile (0…1), and its eyes a touch wider (0.1 is a little). */
  smile: number;
  wide: number;
  /** How far its head rocks from side to side by itself, in degrees. */
  rock: number;
  /** How quickly its head and body follow its eyes, against a calm one's. */
  quick: number;
  /** How quickly a move plays, against a calm one's. */
  tempo: number;
  /** One breath, in seconds. */
  breath: number;
  /** The small moves it makes by itself when Lively, and when Showtime. */
  whims: readonly MoveId[];
  show: readonly MoveId[];
  /** What comes of having its head stroked for a long while. */
  petted?: MoveId;
}

export const TEMPER_FEEL: Record<BuddyTemper, TemperFeel> = {
  calm: {
    roam: 1, pace: 1, darts: [0.7, 2.6], dart: 1, blink: 1, lids: 0, smile: 0, wide: 0, rock: 1.1, quick: 1, tempo: 1, breath: 4.4,
    whims: ["tilt", "lookAround", "blinkTwice", "stretch"],
    show: ["tilt", "lookAround", "blinkTwice", "smile", "nod", "hello", "stretch", "dance", "balance"],
  },
  curious: {
    roam: 2.1, pace: 1.6, darts: [0.45, 1.5], dart: 1.35, blink: 1.15, lids: 0, smile: 0.06, wide: 0.1, rock: 4.2, quick: 1.2, tempo: 1.05, breath: 4,
    whims: ["peek", "tilt", "lookAround", "listen", "think"],
    show: ["peek", "tilt", "lookAround", "listen", "think", "point", "nod", "hello", "robot"],
    // One eye opens, to see who it is.
    petted: "winkLeft",
  },
  sleepy: {
    roam: 0.6, pace: 0.5, darts: [2.2, 5], dart: 0.5, blink: 0.8, lids: 0.4, smile: 0, wide: 0, rock: 2, quick: 0.6, tempo: 0.8, breath: 5.8,
    whims: ["yawn", "doze", "stretch", "blinkTwice"],
    show: ["yawn", "doze", "stretch", "smile", "hello"],
    petted: "sleep",
  },
  playful: {
    roam: 1.4, pace: 1.35, darts: [0.5, 1.8], dart: 1.2, blink: 0.9, lids: 0, smile: 0.32, wide: 0.03, rock: 2.6, quick: 1.35, tempo: 1.12, breath: 3.8,
    whims: ["winkLeft", "winkRight", "peek", "smile", "laugh", "thumbsUp"],
    show: ["dance", "jump", "clap", "laugh", "winkRight", "peek", "hello", "cheer", "twirl", "dab", "disco", "kick"],
    // It is ticklish.
    petted: "laugh",
  },
};

/** What it does the moment it is given this temper, so the change shows. */
export const TEMPER_HELLO: Record<BuddyTemper, MoveId> = { calm: "smile", curious: "peek", sleepy: "yawn", playful: "clap" };

/** How an AI is told to answer for it (talk/persona.ts). The rules after this line are the same for all. */
export const TEMPER_TALK: Record<BuddyTemper, string> = {
  calm: "Like a calm, kind friend.",
  curious: "Like a curious, kind friend. You like to know how things work, and now and then you ask one short question back.",
  sleepy: "Like a sleepy, kind friend. You speak softly and say even less than usual. You still get everything right.",
  playful: "Like a playful, kind friend. A small joke is welcome when it fits, never about the person. When something matters, you are plain.",
};

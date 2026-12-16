// Lens Buddy: the show. A scripted, full-screen run through everything the Buddy can do, made to be
// recorded for a video or cut into clips: it arrives and waves, tries on looks, dresses up, turns all
// the way round, is talked to, shows what Lens is doing, and dances out. Pure data and pure
// functions, so the whole run is testable without a canvas, and a clip can start anywhere in it.
//
// Like the reel (src/buddy/reel.ts), every cue is something a person can do by hand in the studio:
// a look, a thing to wear, a move, a shot, a turn, a Lens state or a talk. The talk's words are
// Lens's own sample lines (src/buddy/talk/samples.ts), the same ones the preview, the app and the
// website answer with, so a recording is the same every time and never passes a written answer off
// as a live AI's. A talk with a real brain is recorded in Lens itself.
import type { MoveId } from "../../../../src/buddy/moves";
import { stockReply } from "../../../../src/buddy/talk/samples";
import type { BuddyShot, BuddyWho, MagicState } from "../../../../src/buddy/types";

/** A talk shown on the stage: what the person said, then the Buddy's answer, a word at a time. */
export interface ShowTalk {
  heard: string;
  reply: string;
}

export interface ShowCue {
  /** Seconds from the start of the show. */
  at: number;
  presence?: "leave" | "enter";
  shot?: BuddyShot;
  move?: MoveId;
  magic?: MagicState;
  /** A ready-made look from src/buddy/looks.ts. */
  look?: string;
  who?: BuddyWho;
  hair?: string;
  /** Things to put on, by id (src/buddy/wear.ts); "-slot" takes that place off ("-hand"), "auto" is Follows Lens. */
  on?: readonly string[];
  /** Turn round at this many turns a second until a cue says 0; 0 also faces it front again. */
  spin?: number;
  /** The line along the bottom, or "" to clear it. */
  caption?: string;
  talk?: ShowTalk;
}

/** How long each stage of a talk lasts, in seconds. */
export const TALK_TIMES = { heard: 1.6, thinking: 1.3, perWord: 0.26, after: 1.4 } as const;

export const SHOW: readonly ShowCue[] = [
  { at: 0, presence: "leave", magic: "idle", shot: "full", look: "nebula", on: ["-head", "-face", "-neck", "-back", "-hand"], caption: "" },
  { at: 0.6, presence: "enter", caption: "Meet Lens Buddy." },
  { at: 2.6, move: "hello" },
  { at: 5.4, caption: "Pick a look." },
  { at: 6.0, look: "aurora", move: "smile" },
  { at: 7.5, look: "gilded" },
  { at: 9.0, look: "petal", move: "tilt" },
  { at: 10.5, look: "hologram" },
  { at: 12.0, look: "nebula", move: "smile" },
  { at: 13.6, caption: "Dress it up." },
  { at: 14.2, on: ["headphones"] },
  { at: 15.6, on: ["glasses"], move: "nod" },
  { at: 17.0, on: ["scarf"] },
  { at: 18.4, on: ["cape"] },
  { at: 19.8, on: ["balloon"], move: "cheer" },
  { at: 22.6, caption: "All the way round." },
  { at: 23.0, spin: 1 / 6 },
  { at: 29.0, spin: 0 },
  { at: 30.0, caption: "Talk to it.", shot: "bust" },
  { at: 30.6, talk: { heard: "What can you do?", reply: stockReply("What can you do?", "Buddy") } },
  { at: 41.4, shot: "full", caption: "It shows what Lens is doing.", on: ["auto"] },
  { at: 42.0, magic: "thinking" },
  { at: 44.6, magic: "acting" },
  { at: 47.2, magic: "waiting" },
  { at: 49.8, magic: "done" },
  { at: 52.0, magic: "idle", on: ["crown", "-face", "-hand"], caption: "Twenty-two moves." },
  { at: 52.6, move: "dance" },
  { at: 57.2, move: "jump" },
  { at: 59.0, move: "bow" },
  { at: 61.4, caption: "Lens Buddy. Yours to make." },
  { at: 64.6, presence: "leave", caption: "" },
];

/** The show is over this many seconds after it starts. */
export const SHOW_SECONDS = 66;

/** The cues that fall in the stretch (from, to]; a negative `from` takes every cue up to `to`. */
export function showCuesBetween(from: number, to: number, cues: readonly ShowCue[] = SHOW): ShowCue[] {
  return cues.filter((c) => (from < 0 ? c.at <= to : c.at > from && c.at <= to));
}

/** Where a talk that started `since` seconds ago is: who is talking, and how many words are said. */
export interface TalkNow {
  phase: "listening" | "thinking" | "speaking" | "idle";
  /** Words of the reply said so far. */
  said: number;
  words: number;
}

export function talkAt(talk: ShowTalk, since: number): TalkNow {
  const words = talk.reply.split(/\s+/).filter(Boolean).length;
  const t = TALK_TIMES;
  if (since < 0) return { phase: "idle", said: 0, words };
  if (since < t.heard) return { phase: "listening", said: 0, words };
  if (since < t.heard + t.thinking) return { phase: "thinking", said: 0, words };
  const speaking = since - t.heard - t.thinking;
  if (speaking < words * t.perWord) return { phase: "speaking", said: Math.min(words, 1 + Math.floor(speaking / t.perWord)), words };
  if (speaking < words * t.perWord + t.after) return { phase: "idle", said: words, words };
  return { phase: "idle", said: -1, words };
}

/** How long a talk is on screen, from the first word heard to the bubble going. */
export function talkSeconds(talk: ShowTalk): number {
  const words = talk.reply.split(/\s+/).filter(Boolean).length;
  return TALK_TIMES.heard + TALK_TIMES.thinking + words * TALK_TIMES.perWord + TALK_TIMES.after;
}

/** A style with one cue's choices put on: its look, body, hair and things to wear. Anything the cue doesn't name stays. */
export function dressed<S extends { who: BuddyWho; hair: string; material: string; palette: string; eyes: string; wear: Record<string, string> }>(
  style: S,
  cue: ShowCue,
  looks: (id: string) => { material: string; palette: string; eyes?: string } | null,
  slotOf: (id: string) => string | null,
): S {
  let next: S = { ...style, wear: { ...style.wear } };
  const look = cue.look ? looks(cue.look) : null;
  if (look) next = { ...next, material: look.material, palette: look.palette, eyes: look.eyes ?? next.eyes };
  if (cue.who) next = { ...next, who: cue.who };
  if (cue.hair) next = { ...next, hair: cue.hair };
  for (const id of cue.on ?? []) {
    if (id.startsWith("-")) next.wear[id.slice(1)] = "none";
    else if (id === "auto") next.wear.hand = "auto";
    else {
      const slot = slotOf(id);
      if (slot) next.wear[slot] = id;
    }
  }
  return next;
}

// Lens Buddy: a talk, as a state machine. Four phases: nobody talking, the Buddy listening, thinking
// of an answer, and saying it. Pure: every change is one event in, one state out, so the whole talk
// can be tested without a microphone, a model or a window.
import type { TogetherKind } from "../together";
import type { TalkPhase } from "../types";
import type { ShowPlace } from "./guide";

export interface TalkTurn {
  from: "you" | "buddy";
  text: string;
}

/** Something Lens can do about an answer, for "Do it for me". */
export interface Offer {
  /** The command, as the person would say it. It is read again like anything else that is said. */
  say: string;
  /** What that does, in Lens's words. */
  line: string;
  /** What its key says, where "Do it for me" would be wrong. */
  label?: string;
  /** What Lens has read in an app, for the brain that is asked about it. Nobody takes it for words of the person's. */
  about?: string;
}

/** The lesson someone is being taken through (walk.ts), as far as the bubble shows it. */
export interface WalkShown {
  /** The step, from 0, and how many there are. */
  at: number;
  of: number;
  /** What the way out is called. */
  out: string;
  /** The bubble has the step in it. Otherwise something else was asked in between. */
  here: boolean;
}

/** What it is doing together with the person (session.ts), as far as the bubble shows it. */
export interface TogetherShown {
  kind: TogetherKind;
  /** The step, from 0, and how many there are. −1 before the first. */
  at: number;
  of: number;
  /** What to do now, and how. */
  say: string;
  how: string;
  /** The person asked it to wait. */
  paused: boolean;
  /** Something else is in the bubble. It goes on by itself after that. */
  aside: boolean;
  /** Each part is said aloud as it begins. */
  aloud: boolean;
}

/** The ring that is up round something in one of their apps (showing.ts), as far as the bubble shows it. */
export interface RingShown {
  id: number;
  /** What to do now, where an AI takes them through something step by step. Null: they asked for it, and the answer says it. */
  step: string | null;
  /** Another step was up a moment ago, with the same keys. */
  known: boolean;
  /** The step is said aloud as it comes. */
  aloud: boolean;
  /** It pays or signs in: nobody presses that for them. */
  never: boolean;
  /** There is another one of that name. */
  more: boolean;
  /** It goes from one thing to the next as they point, until they say that it is enough. */
  each?: boolean;
}

/** Something it learned by watching, which waits for them to keep it or not (watching.ts). */
export interface LearnedShown {
  id: number;
  /** What they did, a line for each. Empty where the words above say them. */
  steps: readonly string[];
}

export interface TalkState {
  phase: TalkPhase;
  /** What has been said, oldest first. Kept for this visit only, never stored. */
  turns: readonly TalkTurn[];
  /** What the microphone has heard so far, while listening. */
  heard: string;
  /** The answer so far, while it is being thought of or said. */
  reply: string;
  /** How many words of the answer have been said aloud. */
  said: number;
  /** One plain line when something went wrong, shown until the next thing is said. */
  trouble: string | null;
  /** The ticket of the ask being answered, so an answer to an earlier one is never taken for it. */
  ask: number;
  /** The step it is on now, in words. "" when it is only thinking. */
  doing: string;
  /** That step waits for the person on the approval card. */
  waits: boolean;
  /** What puts back the steps of the last answer, in the order they ran. */
  undo: readonly string[];
  /** The place the last answer is about, for "Show me". */
  show: ShowPlace | null;
  /** What it can do about the last answer, for "Do it for me". */
  offer: Offer | null;
  /** Things to say next, a key for each (games.ts). */
  choices: readonly string[];
  /** Those keys were there after the last answer too: a game has the same ones every turn. */
  known: boolean;
  /** The lesson under way, or null. */
  walk: WalkShown | null;
  /** What they are doing together, or null. */
  together: TogetherShown | null;
  /** This answer is up until the person puts it away. Any other leaves by itself where there is little room. */
  stays: boolean;
  /** The ring that what is in the bubble is about, or null. */
  ring: RingShown | null;
  /** That ring has served, so there is nothing left to read. */
  served: boolean;
  /** What is in the bubble asks about something it learned, or null. */
  learned: LearnedShown | null;
  /** The microphone is open for a word about a step, while the AI that shows it waits: what it has heard so far. Null: it isn't. */
  beside: string | null;
}

const NONE: readonly string[] = Object.freeze([]);
export const INITIAL_TALK: TalkState = Object.freeze({
  phase: "idle", turns: Object.freeze([]) as readonly TalkTurn[], heard: "", reply: "", said: 0, trouble: null, ask: 0,
  doing: "", waits: false, undo: NONE, show: null, offer: null, choices: NONE, known: false, walk: null, together: null, stays: false, ring: null, served: false, learned: null, beside: null,
});

/** The talk keeps this many turns; older ones fall away. */
export const MAX_TURNS = 24;
/** One thing said is no longer than this. */
export const MAX_SAY = 600;
/** A window read out may be this long. */
export const MAX_READ = 2600;

export type TalkEvent =
  /** The microphone opened. */
  | { kind: "listen"; follow?: boolean }
  /** What it has heard so far (a live guess that replaces the last). */
  | { kind: "heard"; text: string }
  /** The microphone closed with nothing to ask. */
  | { kind: "unheard"; trouble?: string }
  /** The person said something, by voice or by typing. `ask` is a fresh ticket. */
  | { kind: "say"; text: string; ask: number }
  /** The answer so far. */
  | { kind: "delta"; ask: number; text: string }
  /** A step started, or waits for the person. An empty line: the step has ended. */
  | { kind: "step"; ask: number; line: string; waits: boolean }
  /** A step that ran can be put back. */
  | { kind: "undoable"; ask: number; id: string }
  /** A line of its own that is no part of the talk: how an Undo went. */
  | { kind: "undone"; line: string }
  /**
   * The whole answer. `aloud` when it is about to be spoken. `noted` stays in the talk in its place,
   * for something that was only read out. `hush`: what the person said was private, and leaves the talk.
   * `walk`: the step of a lesson it is, or null when that is over. Left out, the lesson waits. `stays`:
   * it is up until the person puts it away.
   */
  | { kind: "answered"; ask: number; text: string; aloud: boolean; noted?: string; hush?: boolean; show?: ShowPlace | null; offer?: Offer | null; choices?: readonly string[]; known?: boolean; walk?: WalkShown | null; stays?: boolean; ring?: RingShown | null; learned?: LearnedShown | null }
  /** Something it says by itself, while nothing else is going on. */
  | { kind: "told"; ask: number; text: string; aloud: boolean; noted?: string; offer?: Offer | null; choices?: readonly string[]; ring?: RingShown | null; learned?: LearnedShown | null }
  /** A step that an AI shows them, or null when the ring is gone. `served`: there is nothing left to read. `used`: nor to do. */
  | { kind: "ring"; now: RingShown | null; served?: boolean; used?: boolean }
  /** An AI was cut short while it showed them something: what it had shown stays in the talk. */
  | { kind: "cut"; text: string }
  /** What the microphone has heard about a step, or null when it is closed again. */
  | { kind: "beside"; heard: string | null; trouble?: string }
  /** How far they are with what they do together, or null when that is over. */
  | { kind: "together"; now: TogetherShown | null }
  | { kind: "failed"; ask: number; line: string }
  /** A word of the answer has started: `index` counts from 0. */
  | { kind: "word"; index: number }
  /** It finished speaking, or was stopped. */
  | { kind: "spoken" }
  /** The person asked to hear the last answer again. */
  | { kind: "again" }
  /** The person stopped it, whatever it was doing. */
  | { kind: "stop" }
  /** Start over. */
  | { kind: "clear" };

/** Whitespace-separated words, the way Lens Voice counts them. */
export const wordsOf = (text: string): string[] => text.split(/\s+/).filter(Boolean);

const clip = (text: string): string => text.replace(/\s+/g, " ").trim().slice(0, MAX_SAY);
const keep = (turns: readonly TalkTurn[], turn: TalkTurn): readonly TalkTurn[] => [...turns, turn].slice(-MAX_TURNS);

const NOTHING_DONE = { doing: "", waits: false, undo: NONE, show: null, offer: null, choices: NONE, stays: false, ring: null, served: false, learned: null, beside: null };
/** Something else is in the bubble: a lesson under way waits. */
const aside = (walk: WalkShown | null): WalkShown | null => (walk?.here ? { ...walk, here: false } : walk);
/** What stands in the talk for something private. */
export const HUSHED = "Something private";

export function reduceTalk(s: TalkState, e: TalkEvent): TalkState {
  switch (e.kind) {
    case "listen":
      // A follow-up leaves the answer, and its Undo, on screen until the person says something.
      if (e.follow) return { ...s, phase: "listening", heard: "", trouble: null, ask: s.ask + 1 };
      return { ...s, phase: "listening", heard: "", reply: "", said: 0, trouble: null, ask: s.ask + 1, ...NOTHING_DONE };
    case "heard":
      return s.phase === "listening" ? { ...s, heard: clip(e.text) } : s;
    case "unheard":
      return s.phase === "listening" ? { ...s, phase: "idle", heard: "", trouble: e.trouble ?? null } : s;
    case "say": {
      const text = clip(e.text);
      if (!text) return s.phase === "listening" ? { ...s, phase: "idle", heard: "" } : s;
      return { ...s, phase: "thinking", turns: keep(s.turns, { from: "you", text }), heard: "", reply: "", said: 0, trouble: null, ask: e.ask, ...NOTHING_DONE, walk: aside(s.walk) };
    }
    case "delta":
      return e.ask === s.ask && s.phase === "thinking" ? { ...s, reply: e.text, doing: "", waits: false } : s;
    case "step":
      return e.ask === s.ask && s.phase === "thinking" ? { ...s, doing: clip(e.line), waits: e.waits } : s;
    case "undoable":
      return e.ask === s.ask && !s.undo.includes(e.id) ? { ...s, undo: [...s.undo, e.id] } : s;
    case "undone":
      return s.phase === "idle" ? { ...s, reply: e.line, said: wordsOf(e.line).length, trouble: null, ...NOTHING_DONE, walk: aside(s.walk) } : s;
    case "answered": {
      if (e.ask !== s.ask || s.phase !== "thinking") return s;
      const text = e.text.trim();
      if (!text) return { ...s, phase: "idle", reply: "", doing: "", waits: false, trouble: "It had nothing to say. Try asking another way." };
      const before = e.hush && s.turns.length ? [...s.turns.slice(0, -1), { from: "you" as const, text: HUSHED }] : s.turns;
      const turns = keep(before, { from: "buddy", text: e.noted ?? text });
      const all = wordsOf(text).length;
      const now = { ...s, turns, reply: text, doing: "", waits: false, show: e.show ?? null, offer: e.offer ?? null, choices: e.choices ?? NONE, known: e.known ?? false, walk: e.walk === undefined ? s.walk : e.walk, stays: e.stays ?? false, ring: e.ring ?? null, served: false, learned: e.learned ?? null };
      return e.aloud ? { ...now, phase: "speaking", said: 0 } : { ...now, phase: "idle", said: all };
    }
    case "told": {
      const text = clip(e.text);
      if (!text || (s.phase !== "idle" && s.phase !== "speaking")) return s;
      const line = { from: "buddy" as const, text: e.noted ?? text }, last = s.turns.at(-1);
      // Told about one thing after the other, the talk says once that they were, and the keys under it are the same ones.
      const goesOn = !!e.ring?.each && e.ring.id === s.ring?.id;
      const now = { ...s, turns: goesOn && last?.from === "buddy" && last.text === line.text ? s.turns : keep(s.turns, line), reply: text, trouble: null, ask: e.ask, offer: e.offer ?? null, choices: e.choices ?? NONE, known: goesOn, stays: false, ring: e.ring ?? null, served: false, learned: e.learned ?? null };
      return e.aloud ? { ...now, phase: "speaking", said: 0 } : { ...now, phase: "idle", said: wordsOf(text).length };
    }
    case "ring":
      // A step takes the place of whatever was said before, which is no news again once it is done.
      if (e.now?.step && s.phase === "idle") return { ...s, ...NOTHING_DONE, reply: "", said: 0, trouble: null, walk: aside(s.walk), ring: e.now };
      if (e.now) return { ...s, ring: e.now, served: false, doing: "", waits: false, trouble: null };
      return s.ring ? { ...s, ring: null, served: e.served ?? false, trouble: s.ring.step ? null : s.trouble, ...(e.used ? { offer: null, choices: NONE } : {}) } : s;
    case "cut":
      return s.phase === "thinking" ? { ...s, turns: keep(s.turns, { from: "buddy", text: e.text }) } : s;
    case "beside":
      // The step stays in the bubble, and why nothing was heard goes under it.
      return { ...s, beside: e.heard === null ? null : clip(e.heard), trouble: s.ring?.step ? (e.trouble ?? null) : s.trouble };
    case "together":
      // Once it is over, what was said before that is not news again.
      return e.now || s.phase !== "idle" ? { ...s, together: e.now } : { ...s, together: null, reply: "", said: 0, trouble: null, show: null, offer: null, choices: NONE, stays: false, ring: null, served: false, learned: null };
    case "failed": {
      // Only an answer still being thought of can fail. One already on screen is never taken back.
      if (e.ask !== s.ask || s.phase !== "thinking") return s;
      // The question got no answer, so it leaves the talk: the person gets it back to ask again
      // (runner.ts), and the brain never sees it twice.
      const unanswered = s.turns.length > 0 && s.turns[s.turns.length - 1].from === "you";
      return { ...s, phase: "idle", turns: unanswered ? s.turns.slice(0, -1) : s.turns, reply: "", said: 0, doing: "", waits: false, trouble: e.line, ring: null, served: false };
    }
    case "word": {
      // A voice counts words its own way: a count past the end, or one that is no number, changes nothing it shouldn't.
      if (s.phase !== "speaking" || !Number.isFinite(e.index) || e.index < 0) return s;
      const said = Math.min(wordsOf(s.reply).length, Math.max(s.said, Math.floor(e.index) + 1));
      return said === s.said ? s : { ...s, said };
    }
    case "spoken":
      return s.phase === "speaking" ? { ...s, phase: "idle", said: wordsOf(s.reply).length } : s;
    case "again":
      return s.phase === "idle" && s.reply && !s.trouble ? { ...s, phase: "speaking", said: 0, ask: s.ask + 1 } : s;
    case "stop":
      if (s.phase === "idle") return s;
      // Stopped while thinking: the question stays, the half answer goes. Stopped while speaking:
      // the whole answer stays to read. Either way a late event for this ask is ignored.
      return { ...s, phase: "idle", heard: "", doing: "", waits: false, reply: s.phase === "speaking" ? s.reply : "", said: s.phase === "speaking" ? wordsOf(s.reply).length : 0, ask: s.ask + 1, ring: s.phase === "speaking" ? s.ring : null, beside: null };
    case "clear":
      return { ...INITIAL_TALK, ask: s.ask + 1 };
  }
}

export interface Bubble {
  /** Whose words these are, and what state they are in. "together": what to do now, together with it. "step": what to do now, in an app. */
  kind: "heard" | "thinking" | "reply" | "trouble" | "together" | "step";
  text: string;
  /** For a reply: how many of its words have been said so far. */
  said?: number;
}

/** What the speech bubble shows right now, or null for no bubble. */
export function bubbleOf(s: TalkState): Bubble | null {
  if (s.beside !== null) return { kind: "heard", text: s.beside };
  if (s.ring?.step && s.phase !== "listening") return { kind: "step", text: s.ring.step };
  if (s.phase === "listening") return s.heard || !s.reply ? { kind: "heard", text: s.heard } : { kind: "reply", text: s.reply, said: s.said };
  if (s.phase === "thinking") return { kind: "thinking", text: s.waits ? `Needs your OK: ${s.doing}` : s.doing || s.reply };
  if (s.phase === "idle" && s.together && s.together.at >= 0 && !s.together.aside) return { kind: "together", text: s.together.say };
  if (s.trouble) return { kind: "trouble", text: s.trouble };
  if (s.reply) return { kind: "reply", text: s.reply, said: s.said };
  return null;
}

/** What is in the bubble waits for the person. Any other answer leaves by itself once it has been read or heard. */
export const isKept = (s: TalkState): boolean => s.trouble !== null || !!s.walk?.here || s.together !== null || s.stays || s.ring !== null || s.learned !== null;

/** What its body does meanwhile. While a step waits for the person it is at ease, whatever the AI is in the middle of, and it listens to a word about that. */
export const poseOf = (s: TalkState): TalkPhase => (s.beside !== null ? "listening" : s.ring?.step && s.phase === "thinking" ? "idle" : s.phase);

/**
 * Whether what is in the bubble makes room for a line from outside the talk: a timer that rang, or a
 * reminder. `over` is the answer that was up when it came. Null: it came in the middle of a talk, and
 * waits until what is said there has been read, but not for something that goes on for minutes.
 */
export function makesRoom(s: TalkState, over: number | null): boolean {
  if (poseOf(s) !== "idle") return false;
  return over === null ? !!s.walk?.here || s.ring !== null || (s.together !== null && !s.together.aside) : over === s.ask;
}

/**
 * An answer made fit for a small bubble and a voice: no markdown marks, no list bullets, no code,
 * one paragraph, and not longer than a short reply should be. A brain that answers the way the talk
 * was written down ("Ray: Hello.") has that label taken off when `speaker` names the Buddy.
 * Tidying what is already tidy changes nothing.
 */
export function tidyReply(text: string, speaker?: string, max: number = MAX_SAY): string {
  let plain = text
    // Code is not for a bubble or a voice. One still being written goes too.
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/```[\s\S]*$/, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*`~]+/g, "")
    // An underscore that marks emphasis goes. One inside a word (a_name) is part of the word.
    .replace(/(^|[^\p{L}\p{N}_])_+|_+(?=[^\p{L}\p{N}_]|$)/gu, "$1")
    .trim();
  const label = speaker?.trim().toLowerCase();
  if (label && plain.toLowerCase().startsWith(`${label}:`)) plain = plain.slice(label.length + 1);
  // Bullets and headings go. Numbers go only from a real list: "2026. I think." keeps its number.
  const list = (plain.match(/^\s{0,3}\d+[.)]\s+/gm) ?? []).length >= 2;
  plain = plain
    .replace(list ? /^\s{0,3}(?:(?:[-•]|\d+[.)]|#{1,6})\s+)+/gm : /^\s{0,3}(?:(?:[-•]|#{1,6})\s+)+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= max) return plain;
  // Cut at the last full sentence that fits, so it never stops mid-word.
  const probe = plain.slice(0, max + 1);
  const end = Math.max(probe.lastIndexOf(". "), probe.lastIndexOf("? "), probe.lastIndexOf("! "));
  if (end > max * 0.5) return probe.slice(0, end + 1);
  // No sentence ends in time: the last whole word, and a mark that says there was more.
  const room = plain.slice(0, max - 1);
  const space = room.lastIndexOf(" ");
  return `${space > 0 ? room.slice(0, space) : room}…`;
}

/** An answer as a voice should have it. A path's marks are pauses, and the words still count the same. */
export const forVoice = (text: string): string => text.replace(/›/g, ",");

/** About how long a word takes to say, in ms: the same guess Lens Voice makes (src/voice/convoState.ts). */
export function wordMs(word: string): number {
  return 260 + Math.min(12, word.length) * 22 + (/[.!?]$/.test(word) ? 220 : /[,;:]$/.test(word) ? 120 : 0);
}

/** Which word is being said `ms` into a line, by that guess. Past the end it is the last word. */
export function wordAt(words: readonly string[], ms: number, rate = 1): number {
  let t = 0;
  for (let i = 0; i < words.length; i++) {
    t += wordMs(words[i]) / rate;
    if (ms < t) return i;
  }
  return Math.max(0, words.length - 1);
}

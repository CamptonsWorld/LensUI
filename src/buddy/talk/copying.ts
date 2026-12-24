// Lens Buddy: the words for copying the person, and for the moves they taught it
// (docs/plans/buddy-copies-you.md). "Copy me" opens a camera, so only a sentence that can mean nothing
// else does it. "Let me teach you the alphabet" might, so that one is asked back.
import { TAUGHT_MAX, tidyMoveName, type TaughtMove } from "../taught";
import { bare } from "./quick";

/** The studio's camera, to a talk. "studio" where the talk is somewhere else, and only the studio has one. `sees`: someone is in view. */
export type CopyPort = "studio" | { on: boolean; sees: boolean; copy: (on: boolean) => void; teach: (name: string) => void };
/** The moves the person taught it, and how to change them. */
export interface TaughtPort {
  now: readonly TaughtMove[];
  change: (to: readonly TaughtMove[]) => void;
}

export type CopyAsk = { ask: "copy" } | { ask: "stop" } | { ask: "sees" } | { ask: "teach"; name: string; sure: boolean };

const COPY = [
  /^(?:start )?(?:copy(?:ing)?|mirror(?:ing)?|mimic(?:king)?|imitat(?:e|ing)) (?:me|what i do|everything i do|my (?:moves|movements|head|face|arms|expressions?))$/,
  /^(?:do|act) (?:what|as|like) i(?:'m doing| am doing| do)?$/,
  /^be my (?:mirror|reflection)$/,
  /^(?:look at|watch) me$/,
  /^(?:turn|switch) (?:on your camera|your camera on)$/,
];
const STOP = [
  /^(?:stop|quit|no more) (?:copying|mirroring|mimicking|imitating|watching|looking at)(?: me| my \w+| what i do)?$/,
  /^(?:don't|dont|do not) (?:copy|mirror|mimic|imitate|watch|look at) me(?: any ?more)?$/,
  /^(?:(?:turn|switch) (?:off your camera|your camera off)|(?:close|stop) your camera)$/,
];
/** "Can you see me?", without its first two words. */
const SEES = /^(?:(?:do you )?see me|are you (?:watching|looking at|copying|mirroring) me|is (?:the|your) camera (?:on|off))$/;
const OFF = /^(?:(?:turn|switch) (?:off the camera|the camera off)|(?:close|stop) the camera)$/;

const LET_ME = "(?:let me|(?:can|may) i|i(?:'ll| will|'d like to| would like to| want to| wanna|'m going to| am going to))";
const MOVE = "(?:moves?|dances?|tricks?|gestures?|poses?|steps?|waves?)";
const TEACH = new RegExp(`^(?:${LET_ME} )?(?:teach|show) you (?:(?:a|an|another|my|one of my|some of my) )?(?:\\w+ )?${MOVE}(?: (?:called|named) (.+))?$`);
const LEARN = new RegExp(`^(?:learn|copy|watch) (?:a|another|my|this|one of my) (?:\\w+ )?${MOVE}(?: (?:called|named) (.+))?$`);
const MAYBE = new RegExp(`^${LET_ME} teach you (?:(?:how )?to (?:do |dance )?)?((?:the |my )?(?!(?:about|how|why|what|something|some|that|this|a)\\b).+)$`);

const titled = (name = ""): string => tidyMoveName(name.replace(/^["“']|["”']$/g, "").replace(/^./, (c) => c.toUpperCase()));

/** What was asked about copying the person, or teaching it a move. `on`: its camera is on, so "the camera" is that one. */
export function copyingAsked(say: string, on: boolean): CopyAsk | null {
  const s = bare(say);
  if (COPY.some((r) => r.test(s))) return { ask: "copy" };
  if (STOP.some((r) => r.test(s)) || (on && OFF.test(s))) return { ask: "stop" };
  if (SEES.test(s)) return { ask: "sees" };
  const sure = TEACH.exec(s) ?? LEARN.exec(s);
  if (sure) return { ask: "teach", name: titled(sure[1]), sure: true };
  const maybe = s === "watch this" ? [s] : MAYBE.exec(s);
  return maybe ? { ask: "teach", name: titled(maybe[1]), sure: false } : null;
}

const key = (name: string): string => name.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").replace(/^(?:the|my|your|a|an|that) /, "").replace(/\s+/g, " ").trim();
const KIND = / (?:move|dance|trick)$/;
const called = (name: string, moves: readonly TaughtMove[]): TaughtMove | null => moves.find((m) => key(m.name) === key(name)) ?? null;

/** The move of theirs that was asked for by its name: "do the floss", "the floss". */
export function taughtAsked(say: string, moves: readonly TaughtMove[]): TaughtMove | null {
  if (!moves.length) return null;
  const s = bare(say), what = s.replace(/^(?:do|play|perform|show me|give me|let's (?:do|see)|let me see) /, "");
  return called(s, moves) ?? called(what, moves) ?? called(what.replace(KIND, ""), moves);
}

/** The one it was told to forget. */
export function untaughtAsked(say: string, moves: readonly TaughtMove[]): TaughtMove | null {
  const m = /^(?:forget|unlearn|delete|remove|lose) (?:how to do )?(.+)$/.exec(bare(say));
  return m && moves.length ? called(m[1], moves) ?? called(m[1].replace(KIND, ""), moves) : null;
}

export const movesAsked = (say: string): boolean => /^(?:what|which) (?:moves|dances|tricks) (?:do you (?:know|have)|can you do|(?:have|did) i (?:taught|teach|taught you|teach you)(?: you)?)$/.test(bare(say));

const listed = (names: readonly string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]);

export const COPY_SAYS = {
  copy: "Show me what you've got. Say \"stop copying me\", or press Esc, and my camera is off again.",
  already: "I'm copying you already.",
  stop: "I've stopped. My camera is off.",
  off: "I'm not copying you. My camera is off.",
  sees: "Yes, I can see you. I keep no picture of it.",
  looks: "Not right now. My camera is on, but nobody is in view.",
  blind: "No, my camera is off. It stays off until you say \"copy me\".",
  elsewhere: "No, I can't. I only look in my studio, when you ask me to copy you.",
  teach: "Stand where I can see you. I count to three, and then you have four seconds.",
  maybe: "Show me, and I'll learn it. I watch with the camera for four seconds.",
  maybeKey: "Show it",
  maybeLine: "Open the camera and count you in",
  studio: "I do that in my studio, where you can see that the camera is on.",
  studioKey: "Open the studio",
  none: "There's no camera I can use here.",
  full: (one: string): string => `I know ${TAUGHT_MAX} moves of yours, and no more fit. Say "forget ${one.toLowerCase()}" to make room.`,
  yours: "I learned this one from you.",
  forgot: (name: string): string => `I've forgotten ${name}.`,
  back: (name: string): string => `I know ${name} again.`,
  list: (names: readonly string[]): string =>
    names.length ? `You taught me ${listed(names)}. I wave, dance, cheer, jump, bow and more too. They're all in Moves.` : "I wave, dance, cheer, jump, clap, bow and more. They're all in Moves. Say \"let me teach you a move\", and I'll learn one of yours.",
} as const;

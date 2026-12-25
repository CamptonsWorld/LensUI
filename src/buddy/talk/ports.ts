// Lens Buddy: what a talk needs from wherever it runs. Three things: a brain to ask, a voice to
// answer in, and a microphone that writes down what it hears. Inside Lens they are Lens Magic and
// Lens Voice (lensPorts.ts). In the browser preview they are stand-ins (tools/parity/buddy). The
// talk itself (machine.ts, useTalk.ts) is the same in both, so what is tested is what ships.
import type { AiTalkPart } from "../../ai/contract";
import type { ActPort, ActStep } from "./act";
import type { BuddyBrain } from "./brains";
import type { GuideFound, GuideNotes, HowAsked, ShowPlace } from "./guide";
import type { Offer } from "./machine";
import type { PlanPort } from "./plan";
import type { Tell } from "./tell";
import type { Walk, WalkFound, WalkStep } from "./walk";
import type { ShowAnswer, ShowNeed, ShowNews, ShowWord, WatchAnswer, WatchNews } from "../../types/generated";
import type { Loudness } from "../../voice/loudness";
import type { BuddySound } from "../sounds";
import type { OwnColours } from "../types";

/** The voice to use, where there is a choice ("" is the default), how quickly and how high. */
export interface SpeakOptions extends BuddySound {
  /** Called as each word starts, counting from 0. */
  onWord: (index: number) => void;
  /** Called with how loud the voice is from then on, where that is known. */
  onSound?: (sound: Loudness) => void;
  /** Aborting stops the voice at once. */
  signal: AbortSignal;
}

/** A voice to choose. */
export interface VoiceChoice {
  id: string;
  label: string;
  /** What sets it apart, in a word or two: its language, or where it comes from. */
  line?: string;
}

export interface ListenHandlers {
  /** A live guess at what has been said so far. It replaces the last guess. */
  partial: (text: string) => void;
  /** The person closed the microphone here, and this is what was said: it is sent. */
  final: (text: string) => void;
  /** Something else closed the microphone. What had been heard is handed back, and nothing is sent. */
  kept: (text: string) => void;
  /** The microphone could not be used. One plain line says why. Anything heard before it failed is handed back, and nothing is sent. */
  trouble: (line: string, heard?: string) => void;
}

export interface ListenMore {
  /**
   * A follow-up with nothing held down: it sends when the person stops talking, and closes by itself,
   * with nothing sent, when nobody says anything.
   */
  follow?: boolean;
}

export interface AskRequest {
  /** Everything the brain needs: who the Buddy is, the talk so far and what was just said. */
  prompt: string;
  /** Only what the person just said. */
  say: string;
  /** What Lens has read in an app, if they ask about that (`Offer.about`). It goes along as something read, not said. */
  about?: string;
  /** What the Buddy is called. */
  name: string;
  brain: BuddyBrain;
  /** For a brain that remembers the talk by itself (brains.ts): which talk it is, and what is new in it. */
  talk?: AiTalkPart;
  /** The brain may use Lens's tools for this ask. Left out, it only talks. */
  acts?: boolean;
  /** Called as each step starts, waits or ends. Sending to an AI can be one that waits. */
  onStep?: (step: ActStep) => void;
}

/** Lens's own Guide (guide.ts). */
export interface GuidePort {
  /** What it has on a question: an answer to say, and the entries a brain can answer from. */
  look: (asked: HowAsked, acts: boolean) => Promise<{ found: GuideFound | null; notes: GuideNotes | null }>;
  /** The place of one of its entries, by its id. */
  place: (id: string) => Promise<ShowPlace | null>;
  /** Opens the place and marks it. */
  show: (place: ShowPlace) => Promise<void>;
}

/** The Guide's lessons and tours, for taking someone through one (walk.ts). */
export interface WalkPort {
  /** The one about this, from where the person left it, or null. "" is the tour of the desktop. */
  find: (about: string) => Promise<WalkFound | null>;
  /** All there are, by name. */
  names: () => Promise<readonly string[]>;
  /** Opens a step's place and keeps a ring round it. `keyed` is called with the keys beside the ring. Returns how to take it away. */
  mark: (walk: Walk, at: number, keyed: (key: "next" | "back" | "end") => void) => () => void;
  /** Opens a step's place, asked for by the person. */
  show: (step: WalkStep) => Promise<void>;
  /** Calls `done` once, when the person has done what a step asks. Returns how to stop waiting. */
  until: (check: string, done: () => void) => () => void;
  /** Tells the Guide how far they are. `did`: the step is done, not skipped. */
  record: (walk: Walk, at: number, did: boolean) => void;
}

/** Showing the person something in one of their apps (showing.ts). Lens looks and puts a ring round it, and presses nothing. */
export interface ShowPort {
  /**
   * "What's this button?" or "where's Save?", as it was said. `typed`: their pointer may be where they typed, and not on
   * what they mean. `need`: how sure Lens has to be. Null: it is about something else.
   */
  show: (say: string, typed: boolean, need: ShowNeed) => Promise<ShowAnswer | null>;
  /** Says something to the ring that is up, if it is still this one. */
  word: (id: number, word: ShowWord) => void;
  /** Hears how it goes on with any ring. Returns the way to stop. */
  heard: (on: (news: ShowNews) => void) => () => void;
}

/** Learning something by watching the person do it once (watching.ts). Lens Core watches, notes the steps and keeps them. */
export interface WatchPort {
  /** Something they said: to begin, or, while Lens watches and once it has learned something, about that. Null: it is about something else. */
  watch: (say: string) => Promise<WatchAnswer | null>;
  /** Does the steps that wait to be kept, once. The promise resolves with a line for each of them (`triedOf`). */
  run: (onStep: (step: ActStep) => void, signal: AbortSignal) => Promise<string>;
  /** Hears how it goes, and first how it stands, if anything goes on. Returns the way to stop. */
  heard: (on: (news: WatchNews) => void) => () => void;
}

/** The answer to a small question about right now. */
export interface Told {
  line: string;
  /** Said in its place in the talk, for something that is the person's own and no brain's business. */
  noted?: string;
  /** What the Buddy can do about it. */
  offer?: Offer;
  /** Where it can be changed, for "Show me". */
  show?: ShowPlace;
}

export interface TalkPorts {
  /** The brains that can answer here, in the order to show them. */
  brains: readonly BuddyBrain[];
  /** One plain line about a brain in this place, shown under its name in place of the usual one. */
  brainLine?: (brain: BuddyBrain) => string | null;
  /**
   * The Claude plan brain's setup: whether the person's own Claude Code is here and signed in, and
   * the way to its sign-in (plan.ts). Left out or null where Claude Code can't be run at all.
   */
  plan?: PlanPort | null;
  /** Doing things on the PC (act.ts). Left out or null where there is no PC to do them on. */
  act?: ActPort | null;
  /** Answers about Lens itself, and showing where things are. Left out where there is no Lens. */
  guide?: GuidePort | null;
  /** Being shown around, and lessons. Left out where there is no Lens. */
  walk?: WalkPort | null;
  /** Showing what is under their pointer, or where a button is, in any app. Left out or null where there are none. */
  shows?: ShowPort | null;
  /** Learning something by watching. Left out or null where there are no apps to watch. */
  watches?: WatchPort | null;
  /** Small questions about right now: the time, what is playing, the timers (tell.ts). */
  tell?: ((what: Tell) => Promise<Told>) | null;
  /** Six colours from the picture on the desktop, or null when it can't be read. Left out where there is no desktop. */
  wallpaper?: (() => Promise<OwnColours | null>) | null;
  /** Where that picture can be opened, to stand in front of in a clip. Left out where there is no desktop. */
  wallpaperPicture?: (() => Promise<string | null>) | null;
  /** Puts a file made here on the clipboard, to paste where a copied file can be: a clip, a moving sticker. False when it couldn't. Left out where there is no PC. */
  copyFile?: ((name: string, file: Blob) => Promise<boolean>) | null;
  /** Puts text on the clipboard. False when it couldn't. Left out where there is none. */
  copy?: ((text: string) => Promise<boolean>) | null;
  /** The day and time in words, for a brain that can't know them. */
  now?: () => string;
  /** 0…1, for a coin or a die (games.ts). The computer's own where it is left out. */
  chance?: () => number;
  /**
   * Asks a brain. `onText` gets the whole answer so far; the promise resolves with the whole answer,
   * or rejects with an Error whose message is one plain line the person can read.
   */
  ask: (req: AskRequest, onText: (soFar: string) => void, signal: AbortSignal) => Promise<string>;
  /**
   * For a brain that takes a moment to start and remembers a talk by itself. `ready` starts it when
   * something is about to be said, and tells it nothing. `over` ends it, and what it knew is gone.
   */
  keep?: { ready: (talk: AiTalkPart, acts: boolean) => void; over: (id: string) => void };
  /** Says a line aloud. Resolves when it has been said or stopped. null where nothing can speak. */
  speak: ((text: string, opts: SpeakOptions) => Promise<void>) | null;
  /** The voices there are to choose from. Empty where the voice is chosen elsewhere. */
  voices: readonly VoiceChoice[];
  /** Where the voice is chosen, when it is not here. */
  voiceLine?: string;
  /**
   * Looks for more voices on this PC: the ones Windows has, and Voicebox's, when the person has it
   * running. Called when the Talk panel opens, and when a voice is asked for. `more` is called with a
   * longer list, should one turn up later. Left out where there is nowhere to look.
   */
  findVoices?: (more?: (voices: readonly VoiceChoice[]) => void) => Promise<readonly VoiceChoice[]>;
  /**
   * Opens the microphone. Must be called straight from the person's click or key press. `stop` closes
   * it and lets the last words arrive; `drop` closes it and throws them away. null where nothing can listen.
   */
  listen: ((on: ListenHandlers, more?: ListenMore) => { stop: () => void; drop: () => void }) | null;
  /** Follows the key Lens Voice is held with, while this window is in front. Returns the way to stop. */
  holdKey?: (on: { start: () => void; send: () => void; cancel: () => void }) => () => void;
  /** Hears what the person said to it by name somewhere else in Lens. Returns the way to stop. */
  called?: (on: (called: Called) => void) => () => void;
}

/** "Buddy, tell me a joke", typed in Lens search or said to Lens Voice (src-tauri/src/buddy/called.rs). */
export interface Called {
  say: string;
  /** "Make Buddy …": something to do ("dance"), or something to be ("blue"). */
  make: boolean;
  /** Said aloud, so it is answered aloud. */
  aloud: boolean;
}

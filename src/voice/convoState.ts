// Conversation mode: spoken Q&A in a large panel or full screen. Pure state and helpers, so
// the word-by-word reveal, timers and captions are unit-tested.
import type { VoiceResultEvent } from "./contract";

export type ConvStatus = "idle" | "listening" | "thinking" | "speaking";

export interface ConvState {
  open: boolean;
  status: ConvStatus;
  /** When the conversation opened (ms, from the caller's clock). */
  startedAt: number;
  /** Asked for with "let's talk", so it stays until the person ends it. */
  kept: boolean;
  /** Nothing of it is on screen: a question asked over a game. */
  unseen: boolean;
  /** Lens Voice is taking in what they say, or working out what it means. */
  hearing: boolean;
  /** The microphone is open: what they say next is heard without the key or the wake phrase. */
  mic: boolean;
  /** Words just heard, until something comes of them (`onScreen`). */
  heard: string | null;
  question: string;
  answer: string;
  /** Index of the word being spoken; -1 before speech; Infinity when the whole answer is out. */
  spokenWord: number;
  /** Speech progress comes from Windows (true) or is estimated (false). */
  synced: boolean;
  caption: string;
  muted: boolean;
  /** Why Lens isn't listening just now ("In a call"), or null. */
  paused: string | null;
  aiRequest: string | null;
}

export const INITIAL_CONV: ConvState = {
  open: false,
  status: "idle",
  startedAt: 0,
  kept: false,
  unseen: false,
  hearing: false,
  mic: false,
  heard: null,
  question: "",
  answer: "",
  spokenWord: -1,
  synced: false,
  caption: "",
  muted: false,
  paused: null,
  aiRequest: null,
};

export type ConvAction =
  | { kind: "open"; at: number; kept?: boolean }
  | { kind: "close" }
  | { kind: "unseen"; unseen: boolean }
  | { kind: "voice"; phase: string; mic: boolean; paused?: string | null }
  | { kind: "muted"; muted: boolean }
  | { kind: "heard"; text: string }
  | { kind: "question"; text: string }
  | { kind: "request"; id: string }
  | { kind: "delta"; id: string; text: string }
  | { kind: "caption"; text: string }
  | { kind: "answered"; id: string; error?: string }
  | { kind: "speaking" }
  | { kind: "word"; word: number; synced: boolean }
  | { kind: "spoken"; interrupted: boolean }
  | { kind: "say"; text: string };

/** What Lens Voice is doing while it takes something in (`VoicePhase`). */
const HEARING = ["listening", "thinking", "confirming"];

export function reduceConv(s: ConvState, a: ConvAction): ConvState {
  switch (a.kind) {
    case "open":
      if (s.open) return a.kept ? { ...s, kept: true } : s;
      return { ...INITIAL_CONV, open: true, startedAt: a.at, status: "listening", muted: s.muted, paused: s.paused, mic: s.mic, hearing: s.hearing, kept: !!a.kept };
    case "close":
      return { ...INITIAL_CONV, muted: s.muted, paused: s.paused };
    case "unseen":
      return s.unseen === a.unseen ? s : { ...s, unseen: a.unseen };
    case "voice": {
      const hearing = HEARING.includes(a.phase);
      const next: ConvState = {
        ...s,
        hearing,
        mic: a.mic,
        paused: a.paused ?? null,
        // Lens Voice is done with the words, and nothing came of them ("stop", or a noise).
        heard: hearing ? s.heard : null,
        status: a.phase === "listening" && s.status !== "thinking" ? "listening" : s.status,
      };
      const same = next.hearing === s.hearing && next.mic === s.mic && next.paused === s.paused && next.heard === s.heard && next.status === s.status;
      return same ? s : next;
    }
    case "muted":
      return { ...s, muted: a.muted };
    case "heard":
      return { ...s, heard: a.text };
    case "question":
      return { ...s, heard: null, question: a.text, answer: "", caption: "", spokenWord: -1, synced: false, status: "thinking", aiRequest: null };
    case "request":
      return { ...s, aiRequest: a.id, status: "thinking" };
    case "delta":
      return a.id === s.aiRequest ? { ...s, answer: s.answer + a.text } : s;
    case "caption":
      return { ...s, caption: a.text };
    case "answered":
      if (a.id !== s.aiRequest) return s;
      return a.error && !s.answer ? { ...s, answer: a.error, status: "speaking", spokenWord: -1 } : { ...s, status: s.answer ? "speaking" : "idle", spokenWord: -1 };
    case "say":
      // A spoken line that isn't an AI answer (a command result, "I'm listening"), under the words that asked for it.
      return { ...s, heard: null, question: s.heard ?? s.question, answer: a.text, caption: s.heard ? "" : s.caption, status: "speaking", spokenWord: -1, synced: false, aiRequest: null };
    case "speaking":
      return { ...s, status: "speaking" };
    case "word":
      return { ...s, spokenWord: Math.max(s.spokenWord, a.word), synced: s.synced || a.synced };
    case "spoken":
      // Finished: everything is "said". Interrupted (barge-in): keep what was heard, listen.
      return { ...s, spokenWord: a.interrupted ? s.spokenWord : Number.POSITIVE_INFINITY, status: a.interrupted ? "listening" : "idle" };
  }
}

/** What there is to see: the words just heard, until something comes of them. If nothing does, the talk is as it was. */
export const onScreen = (s: ConvState): ConvState => (s.heard === null ? s : { ...s, question: s.heard, answer: "", caption: "", status: "thinking" });

/** While a talk is on the microphone hears everything, so one that a question opened ends after this long without a word. */
export const QUIET_MS = 20_000;
/** An answer with more in it stays longer, for whoever is still reading. */
const READ_MS = 150;
const READ_WORDS = 200;

/** How long until the talk ends by itself if nothing more happens (ms). Null: it doesn't. */
export function endsAfter(s: ConvState): number | null {
  if (!s.open || s.hearing || s.heard !== null || s.status === "speaking" || s.status === "thinking") return null;
  // Nobody sees it, so it ends with its answer.
  if (s.unseen && s.question) return 0;
  return s.kept || s.muted ? null : QUIET_MS + READ_MS * Math.min(READ_WORDS, words(s.answer).length);
}

/** Lens listens to nobody: a call, a game, a full-screen app. Holding the key still works. */
export const isPaused = (s: ConvState): boolean => s.paused !== null && !s.hearing;

/** The microphone is open and somebody is listened to. */
export const isLive = (s: ConvState): boolean => !s.muted && !isPaused(s) && (s.status === "listening" || (s.status === "idle" && s.mic));

/** What a talk says out loud about a command that was spoken in it ("" for nothing). */
export function resultLine(r: Pick<VoiceResultEvent, "status" | "label" | "message">): string {
  switch (r.status) {
    case "hint":
      return ""; // about the key ("Hold it a little longer"), not about the talk
    case "confirm":
    case "suggest":
      return `${r.label || r.message} Say yes or no.`;
    default:
      return r.message || r.label;
  }
}

export interface Word {
  text: string;
  /** Trailing whitespace, kept so the paragraph wraps naturally. */
  space: string;
}

/** Whitespace-separated words, matching the backend's word index. */
export function words(text: string): Word[] {
  const out: Word[] = [];
  const re = /(\S+)(\s*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push({ text: m[1], space: m[2] });
  return out;
}

/** Which words are bright: those already spoken, including the one being spoken. */
export function isSpoken(i: number, spokenWord: number, reducedMotion: boolean): boolean {
  if (reducedMotion) return true; // no progressive reveal
  return i <= spokenWord;
}

/** Estimated ms per word when Windows speech doesn't report progress (≈170 wpm, longer words slower). */
export function estimateWordMs(word: string): number {
  return 260 + Math.min(12, word.length) * 22 + (/[.!?]$/.test(word) ? 220 : /[,;:]$/.test(word) ? 120 : 0);
}

/** "1:01" */
export function formatElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function statusLabel(s: ConvState): string {
  if (s.muted && s.status !== "speaking") return "Mic muted";
  if (isPaused(s) && (s.status === "listening" || s.status === "idle")) return `Voice paused: ${s.paused}`;
  switch (s.status) {
    case "speaking":
      return "Lens is speaking";
    case "thinking":
      return "Lens is thinking";
    case "listening":
      return "Listening";
    default:
      return isLive(s) ? "Listening" : "Ready";
  }
}

/** The monospace source line under the answer. */
export function captionFrom(info: { tool?: string; summary?: string; source?: string; provider?: string; model?: string }): string {
  if (info.source) return `Reading ${info.source}…`;
  if (info.summary) return `${info.summary.replace(/\.$/, "")}…`;
  if (info.provider === "claude") return `Answered by Claude${info.model ? ` · ${info.model}` : ""}`;
  if (info.provider === "local") return `Answered on this PC${info.model ? ` · ${info.model}` : ""}`;
  if (info.provider === "script") return "Answered on this PC";
  return "";
}

/** Bar heights (0..1) for the aurora: mic levels while listening, a speech-shaped envelope
 * while speaking (`voice`: how loud that is, where Lens knows), a calm low band otherwise. `t` is seconds. */
export function auroraBars(n: number, status: ConvStatus, levels: number[], t: number, reducedMotion: boolean, voice: number | null = null): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = i / Math.max(1, n - 1);
    const centre = Math.exp(-Math.pow((x - 0.5) / 0.32, 2)); // louder in the middle
    let v: number;
    if (reducedMotion) v = 0.18 + 0.22 * centre;
    else if (status === "listening") {
      const l = levels.length ? levels[Math.floor(x * (levels.length - 1))] : 0;
      v = 0.08 + centre * (0.15 + 0.85 * l) * (0.75 + 0.25 * Math.sin(i * 1.7 + t * 6));
    } else if (status === "speaking" && voice !== null) {
      v = 0.08 + centre * (0.15 + 0.85 * voice) * (0.75 + 0.25 * Math.sin(i * 1.7 + t * 6));
    } else if (status === "speaking") {
      const syll = 0.5 + 0.5 * Math.sin(t * 9 + i * 0.35) * Math.sin(t * 3.1 + i * 0.9);
      v = 0.1 + centre * (0.25 + 0.75 * syll);
    } else if (status === "thinking") v = 0.1 + 0.2 * centre * (0.6 + 0.4 * Math.sin(t * 2 + i * 0.25));
    else v = 0.08 + 0.12 * centre;
    out.push(Math.max(0, Math.min(1, v)));
  }
  return out;
}

/** The conversation clock ticks only while a conversation is open (B-120). */
export const shouldTick = (open: boolean) => open;

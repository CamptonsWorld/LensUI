// What the bar says while Lens watches what somebody does, and once that is over (docs/plans/buddy-watches-you.md, "What you
// see"), with the keys for it. Pure, so all of it is tested without a window. The page is WatchBar.tsx, and its window
// src-tauri/src/presence/watching.rs.
import { stepsIn } from "../ai/follow";
import type { WatchAnswer, WatchNews } from "../types/generated";

/** How it goes, for the bar and for every page with a talk (src-tauri/src/presence/watching.rs). */
export const EVT_WATCH = "lens://pc/watch";

export type WatchKeyId = "back" | "drop" | "done" | "forget" | "try" | "keep" | "replace" | "both" | "stop" | "see";

export interface WatchKey {
  id: WatchKeyId;
  label: string;
  /** What most people press next. */
  main?: true;
}

/** Lens has done the steps once: how many of them it did, of how many, and the first thing that didn't work. */
export interface Tried {
  did: number;
  of: number;
  missed: string;
}

export interface WatchBarState {
  news: WatchNews | null;
  /** There is a routine of this name already, so they choose. */
  taken: string | null;
  /** Lens does the steps, to see whether they work: what it did last. */
  doing: string | null;
  tried: Tried | null;
  /** Why a key didn't do what it says. It stands in the place of the line there would be. */
  told: string | null;
}

export type WatchBarEvent =
  | { type: "news"; news: WatchNews | null }
  /** What came of a key that Lens Core was asked about. */
  | { type: "answer"; answer: WatchAnswer | null }
  /** Lens does the steps: what it has said about them so far. */
  | { type: "does"; text: string }
  /** One of them waits for their OK. */
  | { type: "waits" }
  | { type: "did"; text: string }
  | { type: "failed"; why: string }
  /** They stopped it. */
  | { type: "stopped" };

export const NOTHING_YET: WatchBarState = { news: null, taken: null, doing: null, tried: null, told: null };

const GONE = "There's nothing to keep any more.";

/** Lens doesn't watch any more (`WatchHow::is_over`). */
export const isOver = (news: WatchNews): boolean => !["on", "noted", "not", "back"].includes(news.how);

/** `text`: what Lens Core has said about each of them. */
export function triedOf(text: string, steps: number): Tried {
  const all = stepsIn(text);
  // What counts on a step that didn't work is left out, and has no line of its own.
  return { did: all.filter((x) => x.worked).length, of: Math.max(all.length, steps), missed: all.find((x) => !x.worked)?.line ?? "" };
}

/** "That's 3 steps", or how doing them went. */
export function wentLine({ steps: { length: n } }: Pick<WatchNews, "steps">, tried: Tried | null): string {
  if (!tried) return `That's ${n === 1 ? "one step" : `${n} steps`}`;
  return tried.missed ? `Did ${tried.did} of ${tried.of} steps` : n === 1 ? "Did it" : `Did all ${n} steps`;
}
/** The question that comes after it. */
export const keepLine = ({ steps }: Pick<WatchNews, "steps">, name: string | null): string => `Keep ${steps.length === 1 ? "it" : "them"}${name ? ` as "${name}"` : ""}?`;
/** The steps in one sentence. */
export const stepsLine = ({ steps }: Pick<WatchNews, "steps">): string => `${capital(steps.join(", "))}.`;

export function watchBar(s: WatchBarState, e: WatchBarEvent): WatchBarState {
  switch (e.type) {
    case "news": {
      const news = e.news;
      // Dropped, or a Buddy on the desktop asks what to do with it: the window is gone by now, and a bar nobody sees says nothing.
      if (!news || news.how === "dropped" || (isOver(news) && news.said)) return NOTHING_YET;
      return { ...NOTHING_YET, news, doing: s.doing, tried: s.news?.id === news.id && s.news.steps.length === news.steps.length ? s.tried : null };
    }
    case "answer": {
      if (!e.answer) return { ...s, told: GONE };
      if (e.answer.came === "taken") return { ...s, told: null, taken: e.answer.learned?.name ?? "" };
      // Everything else is told as news. Only when there was nothing left to be told about, it isn't.
      return e.answer.came === "said" && !e.answer.learned && s.news ? { ...s, told: e.answer.text } : s;
    }
    case "does":
      return { ...s, taken: null, told: null, doing: stepsIn(e.text).at(-1)?.line ?? capital(s.news?.steps[0] ?? "") };
    case "waits":
      return { ...s, doing: "This step needs your OK." };
    case "did":
      return { ...s, doing: null, tried: triedOf(e.text, s.news?.steps.length ?? 0) };
    case "failed":
      return { ...s, doing: null, told: e.why };
    case "stopped":
      return { ...s, doing: null };
  }
}

export interface WatchBarWords {
  title: string;
  /** How many steps it has so far. */
  count?: string;
  line: string;
  /** Not to be missed: something was no step, and why, or how it went. */
  tells: boolean;
  keys: WatchKey[];
}

const NOT_THAT: WatchKey = { id: "back", label: "Not that one" };
const CANCEL: WatchKey = { id: "drop", label: "Cancel" };
const DONE: WatchKey = { id: "done", label: "Done", main: true };
const FORGET: WatchKey = { id: "forget", label: "Forget it" };
const KEEP: WatchKey = { id: "keep", label: "Keep it", main: true };
const REPLACE: WatchKey = { id: "replace", label: "Replace it" };
const BOTH: WatchKey = { id: "both", label: "Keep both", main: true };
const STOP: WatchKey = { id: "stop", label: "Stop" };
const SEE: WatchKey = { id: "see", label: "See the steps" };

export const BEGINS = "Do it once the way you always do, then press Done.";
const NOTHING = "There was nothing I could note, so there's nothing to keep.";

/** A long name leaves room for the rest of its sentence. */
const cut = (name: string): string => (name.length > 32 ? `${name.slice(0, 31).trimEnd()}…` : name);
export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Null: there is nothing to say, and no bar. */
export function barWords(s: WatchBarState): WatchBarWords | null {
  const { news } = s;
  if (!news) return null;
  const n = news.steps.length;
  if (s.doing !== null) return { title: "Doing it now", line: s.doing, tells: true, keys: [STOP] };
  if (!isOver(news)) {
    return {
      title: "Lens is watching",
      ...(n ? { count: n === 1 ? "1 step" : `${n} steps` } : {}),
      line: s.told ?? (news.line || BEGINS),
      tells: news.how === "not" || s.told !== null,
      keys: [...(n ? [NOT_THAT] : []), CANCEL, DONE],
    };
  }
  if (news.how === "kept") return { title: `Kept as "${cut(news.name ?? "")}"`, line: `Say "run ${news.name ?? ""}" and I'll do it again.`, tells: false, keys: [SEE] };
  if (!n) return { title: "Nothing to keep", line: s.told ?? (news.line || NOTHING), tells: true, keys: [] };
  if (s.taken !== null) return { title: `You have a routine called "${cut(s.taken)}"`, line: s.told ?? "Replace it with this one, or keep both?", tells: true, keys: [FORGET, REPLACE, BOTH] };
  const { tried } = s;
  const why = s.told ?? (tried?.missed || (tried ? "" : news.line));
  return {
    title: `${wentLine(news, tried)}. ${keepLine(news, news.name && cut(news.name))}`,
    line: why || stepsLine(news),
    tells: !!why && news.how !== "changed",
    keys: [FORGET, { id: "try", label: tried ? "Do it again" : "Do it now" }, KEEP],
  };
}

// Lens Buddy: learning something by watching it done once (docs/plans/buddy-watches-you.md). Lens Core
// watches, notes the steps and keeps them as a routine. This is what the Buddy says about that, and what
// it asks once it is over. Pure: news and answers in, words and keys out.
import { capital, keepLine, stepsLine, wentLine, type Tried } from "../../presence/watching";
import type { WatchAnswer, WatchNews } from "../../types/generated";
import type { LearnedShown, Offer } from "./machine";

/** Its keys are sentences that Lens Core reads, like the ones somebody types. */
export const WATCH_KEYS = { keep: "Keep it", both: "Keep both", replace: "Replace it", now: "Do it now", again: "Do it again", forget: "Forget it", move: "Let me teach you a move" } as const;

export const WATCH_SAYS = {
  keep: "Keep it as a routine",
  both: "Keep both, this one with a number behind its name",
  forgotten: "Forgotten.",
  nothing: "There's nothing to keep.",
  told: "I told you which steps those are.",
} as const;

/** What it says about something it learned, and what can be done about that. */
export interface WatchSaid {
  text: string;
  /** What stays in the talk instead. A brain is sent the talk, and what they did in their apps is theirs until they keep it. */
  noted?: string;
  offer: Offer | null;
  choices: readonly string[];
  learned: LearnedShown | null;
}

const only = (text: string): WatchSaid => ({ text, offer: null, choices: [], learned: null });
const full = (line: string): string => (/[.!?]$/.test(line) ? line : `${line}.`);
const keys = (tried: boolean): readonly string[] => [tried ? WATCH_KEYS.again : WATCH_KEYS.now, WATCH_KEYS.forget];
const KEEPS: Offer = { say: "keep it", line: WATCH_SAYS.keep, label: WATCH_KEYS.keep };

/** Asks whether to keep it. `tried`: it has done the steps once, to see whether they work. */
export function asksAbout(news: WatchNews, tried: Tried | null = null): WatchSaid {
  const { id, steps, how, line, name } = news;
  const went = `${wentLine(news, tried)}.`, keep = keepLine(news, name);
  const why = tried ? tried.missed : line && full(line);
  // Why it ended is a line of Lens's own. What was left out, or didn't work, is about their apps.
  const theirs = why !== "" && how !== "ended";
  return {
    text: (tried ? [went, why, keep] : [why, went, keep]).filter(Boolean).join(" "),
    ...(theirs || tried ? { noted: `${went} ${keep}` } : {}),
    offer: KEEPS,
    choices: keys(tried !== null),
    learned: { id, steps: steps.map(capital) },
  };
}

/** What it says to something they said to it about watching. `move`: they may have meant one of its own moves, for the camera. */
export function watchSays({ came, text, learned }: WatchAnswer, move = false): WatchSaid {
  if (came === "watches") return { ...only(text), choices: move ? [WATCH_KEYS.move] : [] };
  if (came === "kept" || !learned) return only(text);
  if (came === "listed") return { text: stepsLine(learned), noted: WATCH_SAYS.told, offer: KEEPS, choices: keys(false), learned: { id: learned.id, steps: [] } };
  const asks = asksAbout(learned);
  // It is about the name now, and they have seen the steps.
  if (came === "taken") return { text, offer: { say: "keep both", line: WATCH_SAYS.both, label: WATCH_KEYS.both }, choices: [WATCH_KEYS.replace, WATCH_KEYS.forget], learned: { id: learned.id, steps: [] } };
  // Nothing came of it, such as "there's no such step": the question stands.
  return came === "said" ? { ...asks, text: `${full(text)} ${keepLine(learned, learned.name)}` } : asks;
}

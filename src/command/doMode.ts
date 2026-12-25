// "Do" mode in Lens Command: run a desktop command. Pure orchestration so it can be unit-tested
// (src/__tests__/commandDo.test.ts).
//
// Order matters: the offline intent engine (ai_intent → ai_run_intent) runs first and needs no
// model and no "Lens Magic" switch, so "dark mode" works with AI off. Only text the
// engine doesn't understand goes to the AI (ai_ask with tools), which does need AI on.
import type { Intent } from "../ai/contract";
import { tellsOfWatching } from "../ai/intent";

export interface DoDeps {
  intent: (text: string) => Promise<Intent | null>;
  runIntent: (intent: Intent) => Promise<string>;
  ask: (text: string) => Promise<string>;
}

export type DoOutcome =
  | { kind: "none" }
  | { kind: "intent"; intent: Intent; reqId: string }
  | { kind: "ai"; reqId: string }
  | { kind: "error"; message: string; intent?: Intent };

/** Below this Lens is guessing: an AI reads it better, where there is one. */
const SURE = 0.7;
export const isGuess = (intent: Intent): boolean => intent.confidence < SURE;

/** `known`: the intent the preview already parsed for this text, if any (saves a round trip). */
export async function runDo(text: string, deps: DoDeps, known?: Intent | null): Promise<DoOutcome> {
  const t = text.trim();
  if (!t) return { kind: "none" };
  const intent = known ?? (await deps.intent(t).catch(() => null));
  const run = async (i: Intent): Promise<DoOutcome> => {
    try {
      return { kind: "intent", intent: i, reqId: await deps.runIntent(i) };
    } catch (e) {
      return { kind: "error", message: errorText(e, "Lens couldn't run that."), intent: i };
    }
  };
  if (intent && !isGuess(intent)) return run(intent);
  try {
    return { kind: "ai", reqId: await deps.ask(t) };
  } catch (e) {
    // With no AI the guess is still worth trying: Lens says what it couldn't find.
    if (intent) return run(intent);
    return { kind: "error", message: errorText(e, "Lens didn't recognise that, and AI is off. Turn it on in Settings › Lens Magic.") };
  }
}

function errorText(e: unknown, fallback: string): string {
  const s = typeof e === "string" ? e : e instanceof Error ? e.message : "";
  return s.trim() || fallback;
}

/** Sums, conversions, a window read out and what a step in another app or several steps came to arrive as text, so they need an answer card. */
const IN_TEXT = ["calculate", "convert", "read_app", "use_app", "show_app", "several", "run_routine"];
export const answersInText = (intent: Intent) => IN_TEXT.includes(intent.action) || tellsOfWatching(intent);
/** Shown with a ring round it, there is nothing to say as well. */
export const mayBeSilent = (intent: Intent) => intent.action === "show_app";

// Lens Buddy on the parity harness: a talk without Lens. The studio is the real one; only the three
// things a talk needs from its surroundings are stand-ins here (src/buddy/talk/ports.ts):
//
//   the brain       Claude, through the page's own "ask Claude" capability where the page has one.
//                   It runs on the viewer's own Claude account, and the page asks once before the
//                   first answer. "Lens" answers with a few stock lines, and says that is what they are.
//   the voice       the page's read-aloud capability, where it has one. There is no other voice:
//                   if the viewer turned reading aloud off, the browser's own voice must not
//                   override that choice, so answers are shown and not spoken.
//   the microphone  the page's dictation capability, where it has one. The platform holds the
//                   microphone and hands this page words, never sound.
//
// The Claude plan brain is the one thing a page can't stand in for: inside Lens it is the person's
// own Claude Code, run on their PC. Here it is listed so its setup can be seen, its line says it
// can't answer in a browser, and asking it gives that same plain line back.
//
// Opened as a plain file, or in the screenshot harness, none of the three exist: the talk still runs
// end to end on the stock lines, typed, which is what the pictures and the checks use.
import { copyText } from "../../../src/buddy/save";
import type { BuddyBrain } from "../../../src/buddy/talk/brains";
import { wordAt, wordsOf } from "../../../src/buddy/talk/machine";
import { stockReply } from "../../../src/buddy/talk/samples";
import type { PlanPort } from "../../../src/buddy/talk/plan";
import type { AskRequest, ListenHandlers, SpeakOptions, TalkPorts, VoiceChoice } from "../../../src/buddy/talk/ports";
import { voiceboxId } from "../../../src/buddy/talk/voicebox";
import { windowsId } from "../../../src/buddy/sounds";

// ── The capabilities, as much of each as this file uses ───────────────────────────────────────

export interface Sample {
  (
    input: string,
    opts?: { onText?: (e: { text: string }) => void; signal?: AbortSignal; modelTier?: "quick" | "default" | "complex"; cache?: boolean },
  ): Promise<{ text: string; truncated: boolean }>;
}
export interface Tts {
  speak(text: string, opts?: { voice?: string }): Promise<{ playedMs: number }>;
  stop(): Promise<void>;
  onPosition(handler: (e: { ms: number; line: number }) => void): () => void;
}
export interface Dictation {
  start(): Promise<void>;
  stop(): Promise<void>;
  onPartial(handler: (e: { text: string }) => void): () => void;
  onFinal(handler: (e: { text: string }) => void): () => void;
  onState(handler: (e: { state: string; reason?: string }) => void): () => void;
}
export interface Capabilities {
  sample: Sample | null;
  tts: Tts | null;
  dictation: Dictation | null;
}
export const NO_CAPABILITIES: Capabilities = { sample: null, tts: null, dictation: null };
export type Capability = keyof Capabilities;

/** What a capability says went wrong: a short code, and sometimes a reason with it. Never an Error. */
const codeOf = (e: unknown): string => (e && typeof e === "object" && "code" in e ? String((e as { code: unknown }).code) : "");
const reasonOf = (e: unknown): string => (e && typeof e === "object" && "reason" in e ? String((e as { reason: unknown }).reason) : "");

// ── The brain ──────────────────────────────────────────────────────────────────────────────────

/** The few lines the built-in brain has in a preview (src/buddy/talk/samples.ts). */
export { stockReply };

function askStock({ say, name }: AskRequest, onText: (soFar: string) => void, signal: AbortSignal): Promise<string> {
  const words = wordsOf(stockReply(say, name));
  return new Promise<string>((resolve, reject) => {
    let i = 0;
    let timer = 0;
    const next = () => {
      i = Math.min(words.length, i + 2);
      const soFar = words.slice(0, i).join(" ");
      onText(soFar);
      if (i >= words.length) resolve(soFar);
      else timer = window.setTimeout(next, 70);
    };
    signal.addEventListener("abort", () => {
      window.clearTimeout(timer);
      reject(new Error("Stopped."));
    }, { once: true });
    // A short pause first, so thinking can be seen.
    timer = window.setTimeout(next, 420);
  });
}

/** Codes that mean Claude is not to be had in this view at all. It is not offered again, and never asked again. */
export const CLAUDE_GONE: readonly string[] = ["not_granted", "sampling_disabled", "not_declared", "capability_disabled", "capability_removed"];

/** One plain line for an answer Claude did not give. */
export function claudeLine(e: unknown): string {
  const code = codeOf(e);
  if (code === "not_granted") return "Claude isn't allowed for this page, so Lens answers here. To change that, allow it in the page's permissions and open the page again.";
  if (CLAUDE_GONE.includes(code)) return "Claude can't be reached from this page, so Lens answers here.";
  if (code === "rate_limited") return reasonOf(e) === "usage_limit" ? "You've reached your Claude usage limit for now. Lens can still answer." : "Claude is busy just now. Wait a moment, then ask again.";
  if (code === "session_expired") return "Sign in to Claude again, then ask once more.";
  if (code === "refused") return "Claude won't answer that one. Ask it another way.";
  return "Claude couldn't answer just now. Try again in a moment.";
}

function askClaude(sample: Sample, { prompt }: AskRequest, onText: (soFar: string) => void, signal: AbortSignal, onGone: () => void): Promise<string> {
  // A quick model: a Buddy answers in a line or two, and should not keep anyone waiting. Never
  // a stored answer: the same words said twice deserve two answers.
  return sample(prompt, { onText: (e) => onText(e.text), signal, modelTier: "quick", cache: false }).then(
    (answer) => answer.text,
    (e: unknown) => {
      if (CLAUDE_GONE.includes(codeOf(e))) onGone();
      throw new Error(claudeLine(e));
    },
  );
}

// ── The voice ──────────────────────────────────────────────────────────────────────────────────

/** The voices the page's read-aloud capability offers. */
export const PREVIEW_VOICES: readonly { id: string; label: string }[] = [
  { id: "buttery", label: "Buttery" },
  { id: "airy", label: "Airy" },
  { id: "glassy", label: "Glassy" },
  { id: "rounded", label: "Rounded" },
];

/** Stand-ins for the voices of a PC, and the ones a person made in Voicebox, so the picker has something to show. */
export const PREVIEW_FOUND: readonly VoiceChoice[] = [
  ...(["Aria", "Guy", "Zira", "Mark"] as const).map((name) => ({ id: windowsId(`Microsoft ${name}`), label: name, line: "English (US)" })),
  { id: windowsId("Microsoft Sonia"), label: "Sonia", line: "English (UK)" },
  { id: windowsId("Microsoft Helena"), label: "Helena", line: "Spanish (Spain)" },
  { id: windowsId("Microsoft Hedda"), label: "Hedda", line: "German (Germany)" },
  ...["Aurora", "Old radio", "My own voice"].map((name) => ({ id: voiceboxId(name), label: name, line: "Voicebox" })),
];

function speakWith(tts: Tts, onGone: () => void) {
  return (text: string, { voice, onWord, signal }: SpeakOptions): Promise<void> => {
    const words = wordsOf(text);
    // The capability reports time heard, not a place in the text: the word is a close guess from it.
    const off = tts.onPosition((e) => onWord(wordAt(words, e.ms)));
    const stop = () => void tts.stop().catch(() => undefined);
    signal.addEventListener("abort", stop, { once: true });
    return tts
      .speak(text, PREVIEW_VOICES.some((v) => v.id === voice) ? { voice } : {})
      .then(
        () => undefined,
        (e: unknown) => {
          // Turned off by the viewer, or not offered any more: stop offering it, and never speak another way.
          if (codeOf(e) === "not_granted" || codeOf(e) === "unavailable") onGone();
        },
      )
      .finally(() => {
        off();
        signal.removeEventListener("abort", stop);
      });
  };
}

// ── The microphone ─────────────────────────────────────────────────────────────────────────────

/** One plain line for a microphone that could not be used. */
export function micLine(code: string): string {
  if (code === "not_granted") return "The microphone isn't allowed for this page, so type to it.";
  if (code === "dismissed") return "The microphone wasn't turned on. Press it again to be asked once more.";
  if (code === "rate_limited") return "The microphone is busy just now. Try again in a moment.";
  if (code === "unavailable") return "The microphone can't be used here, so type to it.";
  return "The microphone couldn't be used just now. Type to it.";
}

/** Why the platform closed the microphone, where it was somebody's choice and nothing went wrong. */
const MIC_CLOSED: readonly string[] = ["stopped", "viewer_stopped", "hidden", "time_limit"];

function listenWith(d: Dictation, onGone: () => void) {
  return (on: ListenHandlers): { stop: () => void; drop: () => void } => {
    let settled = "";
    let guess = "";
    let over = false;
    let mine = false;
    const heard = () => `${settled}${guess ? ` ${guess}` : ""}`.replace(/\s+/g, " ").trim();
    const offs: (() => void)[] = [];
    const end = (tell: () => void) => {
      if (over) return;
      over = true;
      for (const off of offs) off();
      tell();
    };
    // The platform reports a fault twice, as a state and as a refused start, in either order. Once is enough.
    const failed = (code: string) => {
      if (over) return;
      if (code === "not_granted" || code === "unavailable") onGone();
      end(() => on.trouble(micLine(code), heard()));
    };
    offs.push(
      d.onPartial((e) => {
        guess = e.text;
        if (!over) on.partial(heard());
      }),
      d.onFinal((e) => {
        settled += e.text;
        guess = "";
        if (!over) on.partial(heard());
      }),
      d.onState((e) => {
        if (e.state !== "idle" || mine) return;
        // Back to idle without this page asking. The viewer's own Stop, a hidden page or the hour's
        // limit: what was heard is handed back. Anything else is a fault, and says so.
        const why = e.reason ?? "";
        if (!why || MIC_CLOSED.includes(why)) end(() => on.kept(heard()));
        else failed(why);
      }),
    );
    // Straight away, with nothing awaited first: a microphone opens only inside the person's own press.
    d.start().catch((e: unknown) => {
      if (over || mine) return;
      const code = codeOf(e);
      // Stopped before it was listening, by the viewer or because the page was hidden: nothing went wrong.
      if (code === "stopped") end(() => on.kept(heard()));
      else failed(code);
    });
    return {
      stop: () => {
        mine = true;
        // The last words arrive before stop() settles.
        void d.stop().catch(() => undefined).then(() => end(() => on.final(heard())));
      },
      drop: () => {
        mine = true;
        end(() => undefined);
        void d.stop().catch(() => undefined);
      },
    };
  };
}

// ── All three ──────────────────────────────────────────────────────────────────────────────────

/** What each brain is in this preview, under its name. */
export const PREVIEW_BRAIN_LINES: Partial<Record<BuddyBrain, string>> = {
  claude: "Answers for real, right here in the preview.",
  lens: "A few stock lines in this preview. In Lens it gives quick answers with no setup.",
  "claude-plan": "Inside Lens, your own Claude Code answers on your Claude plan. A browser can't start it, so this shows its setup only.",
};

/** What asking the Claude plan brain says here. */
export const PLAN_NOT_HERE = "Claude plan answers inside Lens, through your own Claude Code. A browser can't start it, so pick another brain to talk here.";

/**
 * The talk ports for the preview. `onGone` is told when Claude, the voice or the microphone has to
 * go. `plan`: the Claude plan brain's setup, where the page shows it (it is listed last, after the
 * brains that can answer here).
 */
export function previewTalkPorts(caps: Capabilities, onGone: (what: Capability) => void, plan: PlanPort | null = null): TalkPorts {
  const brains: BuddyBrain[] = [...(caps.sample ? (["claude", "lens"] as const) : (["lens"] as const)), ...(plan ? (["claude-plan"] as const) : [])];
  return {
    brains,
    plan,
    brainLine: (b) => PREVIEW_BRAIN_LINES[b] ?? null,
    ask: (req, onText, signal) =>
      req.brain === "claude-plan"
        ? Promise.reject(new Error(PLAN_NOT_HERE))
        : req.brain === "claude" && caps.sample
          ? askClaude(caps.sample, req, onText, signal, () => onGone("sample"))
          : askStock(req, onText, signal),
    speak: caps.tts ? speakWith(caps.tts, () => onGone("tts")) : null,
    voices: caps.tts ? PREVIEW_VOICES : [],
    findVoices: async () => PREVIEW_FOUND,
    copy: copyText,
    listen: caps.dictation ? listenWith(caps.dictation, () => onGone("dictation")) : null,
  };
}

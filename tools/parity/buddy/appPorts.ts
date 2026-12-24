// Lens Buddy on its own (apps/buddy): the studio's talk with no Lens behind it. The studio is the
// real one; what a talk needs from Lens is either real here or a sample that says it is one.
//
//   the brain       sample lines (stockReply, previewPorts.ts), and the brain's line under its name
//                   says so. The Claude plan brain is listed with its setup, as in the preview, and
//                   says plainly that this app can't start it.
//   the voice       real. A Voicebox voice, when Voicebox runs on this PC (127.0.0.1 only), says
//                   the line itself; otherwise Windows says it, as Lens Voice does inside Lens.
//   the microphone  none: inside Lens it waits on Lens Voice's dictation (docs/plans/lens-buddy.md).
import { wordMs, wordsOf } from "../../../src/buddy/talk/machine";
import type { BuddyBrain } from "../../../src/buddy/talk/brains";
import type { PlanPort } from "../../../src/buddy/talk/plan";
import type { AskRequest, SpeakOptions, TalkPorts } from "../../../src/buddy/talk/ports";
import { mannerOf, windowsId } from "../../../src/buddy/sounds";
import { voiceboxName, voiceboxSay, voiceboxVoices } from "../../../src/buddy/talk/voicebox";
import { languageLabel, sortedVoices, voiceLabel } from "../../../src/voice/voices";
import { NO_CAPABILITIES, previewTalkPorts, stockReply } from "./previewPorts";

/** What each brain is in this app, under its name. */
export const APP_BRAIN_LINES: Partial<Record<BuddyBrain, string>> = {
  lens: "Sample answers: this app runs without Lens, so it knows a few lines. In Lens it gives quick answers with no setup.",
  "claude-plan": "Inside Lens, your own Claude Code answers on your Claude plan. This app can't start it, so this shows its setup only.",
};

/** What asking the Claude plan brain says here. */
export const APP_PLAN_NOT_HERE = "Claude plan answers inside Lens, through your own Claude Code. This app can't start it, so pick Lens to talk here.";

/** The preview's last line points at a brain this app doesn't have. */
export function appReply(say: string, name: string): string {
  const said = stockReply(say, name);
  return said.startsWith("In this preview") ? "This is a sample answer: without Lens I only know a few lines. Inside Lens I answer properly." : said;
}

function askSample({ say, name }: AskRequest, onText: (soFar: string) => void, signal: AbortSignal): Promise<string> {
  const words = wordsOf(appReply(say, name));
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
      reject(new DOMException("Stopped", "AbortError"));
    });
    timer = window.setTimeout(next, 380);
  });
}

/** Shows the words at a speaking pace while a voice that gives no word marks says them. */
function pace(text: string, { onWord, signal }: SpeakOptions, until?: Promise<unknown>): Promise<void> {
  return new Promise<void>((resolve) => {
    const all = wordsOf(text);
    let timer = 0;
    let done = !until;
    void until?.finally(() => {
      done = true;
    });
    const end = () => {
      window.clearTimeout(timer);
      resolve();
    };
    signal.addEventListener("abort", end);
    const next = (i: number) => {
      if (signal.aborted) return end();
      if (i >= all.length) {
        // The words are all up; the voice may still be finishing the last of them.
        if (done) return end();
        timer = window.setTimeout(() => next(i), 120);
        return;
      }
      onWord(i);
      timer = window.setTimeout(() => next(i + 1), wordMs(all[i]));
    };
    next(0);
  });
}

const synthesis = () => (typeof speechSynthesis === "undefined" ? null : speechSynthesis);

/** The voices Windows gives the page. */
const windowsVoices = () =>
  sortedVoices((synthesis()?.getVoices() ?? []).filter((v) => v.localService).map((v) => ({ name: v.name, language: v.lang })), navigator.languages)
    .map(({ name, language }) => ({ id: windowsId(name), label: voiceLabel(name), line: languageLabel(language) }));

/** Windows' own voice, through the page's speech: what Lens Voice is inside Lens. */
function sayWithWindows(text: string, opts: SpeakOptions): Promise<void> {
  const synth = synthesis();
  if (!synth) return Promise.resolve();
  const { signal } = opts;
  const { voice, speed = 1, pitch = 1 } = mannerOf(opts) ?? {};
  return new Promise<void>((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = synth.getVoices().find((v) => v.name === voice) ?? null;
    u.rate = speed;
    u.pitch = pitch;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    signal.addEventListener("abort", () => {
      synth.cancel();
      resolve();
    });
    synth.speak(u);
  });
}

/** Says a line: in a Voicebox voice when one is chosen and Voicebox takes it, otherwise in the system voice. */
export async function speak(text: string, opts: SpeakOptions): Promise<void> {
  const name = voiceboxName(opts.voice);
  // Voicebox plays the line itself and answers when it is done; the words keep pace meanwhile.
  if (name) {
    // If Voicebox doesn't take the line, these words stop and Windows says it from the start.
    const inner = new AbortController();
    opts.signal.addEventListener("abort", () => inner.abort());
    const played = voiceboxSay(text, name, opts.signal);
    const words = pace(text, { ...opts, signal: inner.signal }, played);
    if (await played) return words;
    inner.abort();
    await words;
    if (opts.signal.aborted) return;
  }
  return pace(text, opts, sayWithWindows(text, opts));
}

/** The talk ports for the Lens Buddy app. `plan`: the Claude plan brain's setup, shown and not run. */
export function appTalkPorts(plan: PlanPort | null): TalkPorts {
  const base = previewTalkPorts(NO_CAPABILITIES, () => undefined, plan);
  return {
    ...base,
    brainLine: (b) => APP_BRAIN_LINES[b] ?? base.brainLine?.(b) ?? null,
    ask: (req, onText, signal) => (req.brain === "claude-plan" ? Promise.reject(new Error(APP_PLAN_NOT_HERE)) : askSample(req, onText, signal)),
    speak,
    voices: [],
    voiceLine: "Here Lens Voice is Windows' own voice, as it is inside Lens.",
    findVoices: async () => [...windowsVoices(), ...(await voiceboxVoices())],
    listen: null,
  };
}

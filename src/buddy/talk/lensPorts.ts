// Lens Buddy: a talk inside Lens. The brain is Lens Magic's own way of asking (src/ai/client.ts),
// routed to the AI the person picked exactly as Lens Chat routes an agent's, with tools off. Claude
// on the person's Claude plan is one of them: Lens Core runs their own Claude Code headless for it
// (brains.ts, planPort.ts). The voice is Lens Voice's (src/voice/contract.ts): it speaks through
// Windows and reports each word.
//
// Listening by voice is not wired here yet. Lens Voice turns what it hears into commands, and it
// has no way to hand one sentence to a window instead: that is a small addition to Lens Core that
// needs a PC to build and test (docs/plans/lens-buddy.md, "Where the Buddy lives in Lens"). Until
// then the Buddy takes typed words in Lens, and the microphone key is not shown.
import { listen } from "@tauri-apps/api/event";
import { AI_EVENTS, aiAsk, aiCancel, type AiDeltaEvent, type AiDoneEvent } from "../../ai/client";
import { logFail, quiet } from "../../failsafe/calls";
import { VOICE_EVENTS, voiceSay, voiceStopSpeaking, type VoiceSpeechEvent } from "../../voice/contract";
import { voiceboxName, voiceboxSay, voiceboxVoices } from "./voicebox";
import { BRAIN_ROUTE, BUDDY_BRAINS } from "./brains";
import { wordMs, wordsOf } from "./machine";
import { lensPlanPort } from "./planPort";
import type { AskRequest, SpeakOptions, TalkPorts } from "./ports";

/** How long to wait for Windows speech to report a word before showing the words by a guess. */
export const SPEECH_WAIT_MS = 1500;

/** One streamed answer from the brain the person picked. Stopping it cancels the request in Lens Core. */
function ask({ prompt, brain }: AskRequest, onText: (soFar: string) => void, signal: AbortSignal): Promise<string> {
  let text = "";
  let id = "";
  // What arrives before Lens Core has said which request is this one. Other windows' requests are
  // in here too, so all of it is kept until this one's id is known.
  const early: { delta: AiDeltaEvent[]; done: AiDoneEvent[] } = { delta: [], done: [] };
  return new Promise<string>((resolve, reject) => {
    let offDelta = () => {};
    let offDone = () => {};
    let over = false;
    // Stopped by the person. Once the answer is whole there is nothing left to stop, so a later
    // stop (of the voice saying it, say) asks Lens Core for nothing.
    const stopped = () => {
      if (over) return;
      if (id) aiCancel(id).catch(logFail("Lens Buddy", "stop the answer"));
      end(() => reject(new Error("Stopped.")));
    };
    const end = (how: () => void) => {
      if (over) return;
      over = true;
      signal.removeEventListener("abort", stopped);
      offDelta();
      offDone();
      how();
    };
    const finish = (d: AiDoneEvent) => end(() => (d.error ? reject(new Error(d.error)) : resolve(text)));
    const onDelta = (d: AiDeltaEvent) => {
      if (over) return;
      text += d.text;
      onText(text);
    };
    if (signal.aborted) {
      end(() => reject(new Error("Stopped.")));
      return;
    }
    signal.addEventListener("abort", stopped, { once: true });
    Promise.all([
      listen<AiDeltaEvent>(AI_EVENTS.delta, (e) => (id ? e.payload.id === id && onDelta(e.payload) : early.delta.push(e.payload))).then((un) => {
        offDelta = un;
        if (over) un();
      }),
      listen<AiDoneEvent>(AI_EVENTS.done, (e) => (id ? e.payload.id === id && finish(e.payload) : early.done.push(e.payload))).then((un) => {
        offDone = un;
        if (over) un();
      }),
    ])
      // Tools off and no hand-off: the Buddy only talks, and the answer comes back here.
      .then(() => (over ? null : aiAsk({ prompt, context: {}, ...BRAIN_ROUTE[brain], allow_tools: false, handoff: false })))
      .then((rid) => {
        if (rid === null) return;
        id = rid;
        if (over) {
          aiCancel(id).catch(quiet);
          return;
        }
        early.delta.filter((d) => d.id === id).forEach(onDelta);
        const done = early.done.find((d) => d.id === id);
        if (done) finish(done);
      })
      .catch((err: unknown) => end(() => reject(err instanceof Error ? err : new Error(String(err)))));
  });
}

/**
 * Says a line through Lens Voice. Lens Voice names each line it says and reports that line's words;
 * only this line's are followed, so something else Lens says can't move the Buddy's mouth. Where
 * Windows speech reports no words, they are shown by a guess.
 */
function lensVoiceSpeak(text: string, { onWord, signal }: SpeakOptions): Promise<void> {
  return new Promise<void>((resolve) => {
    let off = () => {};
    let timer: number | undefined;
    /** The line's own number, once Lens Voice has given it one. */
    let line: number | null = null;
    const early: VoiceSpeechEvent[] = [];
    let reported = false;
    let over = false;
    // Stopped by the person. Lens Voice has one voice: once this line is over, a late stop must
    // not cut off whatever Lens is saying next, so it does nothing.
    const stopped = () => {
      if (over) return;
      voiceStopSpeaking().catch(logFail("Lens Buddy", "stop speaking"));
      end();
    };
    const end = () => {
      if (over) return;
      over = true;
      signal.removeEventListener("abort", stopped);
      window.clearTimeout(timer);
      off();
      resolve();
    };
    const all = wordsOf(text);
    const guess = (i: number) => {
      if (over || reported) return;
      if (i >= all.length) {
        end();
        return;
      }
      onWord(i);
      timer = window.setTimeout(() => guess(i + 1), wordMs(all[i]));
    };
    const heard = (e: VoiceSpeechEvent) => {
      if (over) return;
      // A stop names no line: it ends whichever one was being said, and by now that is this one.
      const stopped = e.done && e.interrupted;
      if (!stopped && e.id !== line) return;
      reported = true;
      window.clearTimeout(timer);
      if (e.done) end();
      else onWord(e.word);
    };
    // Stopped before it began: nothing is said, and nobody is left waiting.
    if (signal.aborted) {
      end();
      return;
    }
    signal.addEventListener("abort", stopped, { once: true });
    listen<VoiceSpeechEvent>(VOICE_EVENTS.speech, (e) => {
      // Until the line has its number, its first words wait. A stop heard this early belongs to
      // the line before it, so it is not kept.
      if (line === null) {
        if (!e.payload.interrupted) early.push(e.payload);
      } else heard(e.payload);
    })
      .then((un) => {
        off = un;
        if (over) un();
      })
      .catch(logFail("Lens Buddy", "follow the spoken words"));
    voiceSay(text).then(
      (id) => {
        line = id;
        early.splice(0).forEach(heard);
        if (!over && !reported) timer = window.setTimeout(() => guess(0), SPEECH_WAIT_MS);
      },
      (e: unknown) => {
        // No voice on this PC, or speech is off: the words still appear, at a reading pace.
        logFail("Lens Buddy", "speak the answer")(e);
        guess(0);
      },
    );
  });
}

/** Shows a line's words one by one at a reading pace, for a voice that does not say where it is. */
function paceWords(text: string, { onWord, signal }: SpeakOptions): Promise<void> {
  return new Promise<void>((resolve) => {
    const all = wordsOf(text);
    let timer: number | undefined;
    const end = () => {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", end);
      resolve();
    };
    const next = (i: number) => {
      if (signal.aborted || i >= all.length) return end();
      onWord(i);
      timer = window.setTimeout(() => next(i + 1), wordMs(all[i]));
    };
    signal.addEventListener("abort", end, { once: true });
    next(0);
  });
}

/**
 * Says a line. A Voicebox voice, when one is chosen and Voicebox is running on this PC, says it
 * itself; otherwise, and whenever Voicebox does not take the line, Lens Voice says it.
 */
async function speak(text: string, opts: SpeakOptions): Promise<void> {
  const name = voiceboxName(opts.voice);
  if (name && (await voiceboxSay(text, name, opts.signal))) return paceWords(text, opts);
  if (opts.signal.aborted) return;
  return lensVoiceSpeak(text, opts);
}

/** The talk ports for a Lens window. */
export function lensTalkPorts(): TalkPorts {
  return {
    brains: BUDDY_BRAINS,
    plan: lensPlanPort(),
    ask,
    speak,
    voices: [],
    voiceLine: "Lens Voice is the voice chosen in Settings › Hands-free › Voice.",
    findVoices: voiceboxVoices,
    listen: null,
  };
}

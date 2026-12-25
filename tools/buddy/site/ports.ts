// Lens Buddy on the website: the studio's talk with nothing behind it but the visitor's browser.
//
//   the brain       sample lines only (src/buddy/talk/samples.ts, the site's own set), and the line
//                   under the brain's name says so. Nothing typed is sent anywhere.
//   the voice       the browser's own voice, or a Voicebox voice when Voicebox runs on the visitor's
//                   own computer (127.0.0.1 only), the same way the Lens Buddy app speaks.
//   the microphone  none: a browser's speech-to-text may send the sound away to be written down.
import { copyText } from "../../../src/buddy/save";
import { wordsOf } from "../../../src/buddy/talk/machine";
import type { AskRequest, TalkPorts } from "../../../src/buddy/talk/ports";
import { stockReply } from "../../../src/buddy/talk/samples";
import { voiceboxVoices } from "../../../src/buddy/talk/voicebox";
import { speak } from "../../parity/buddy/appPorts";

/** Under the brain's name on the website. */
export const SITE_BRAIN_LINE = "Sample answers. On this page it knows a few lines, and nothing you type leaves your browser. In Lens it answers with the AI you choose.";

function askSample({ say, name }: AskRequest, onText: (soFar: string) => void, signal: AbortSignal): Promise<string> {
  const words = wordsOf(stockReply(say, name, "site"));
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

export function siteTalkPorts(): TalkPorts {
  return {
    brains: ["lens"],
    brainLine: () => SITE_BRAIN_LINE,
    plan: null,
    ask: askSample,
    speak,
    voices: [],
    voiceLine: "Here it speaks in your browser's own voice, or in a Voicebox voice if Voicebox runs on this computer.",
    findVoices: () => voiceboxVoices(),
    copy: copyText,
    listen: null,
  };
}

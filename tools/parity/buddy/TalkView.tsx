// Lens Voice's conversation with the Buddy in it (src/buddy/SpokenTalk.tsx), in each thing it can be doing:
//   &view=talk[&phase=open|listening|thinking|speaking|done|muted][&full=1][&long=1]
// With scene=live it goes on: the loudness of a voice while it listens, a word at a time while it speaks.
import React, { useEffect, useState } from "react";
import { SpokenTalk } from "../../../src/buddy/SpokenTalk";
import { estimateWordMs, INITIAL_CONV, words, type ConvState } from "../../../src/voice/convoState";
import { LEVEL_BARS } from "../../../src/voice/hudState";

const q = new URLSearchParams(location.search);
const QUESTION = "Which one's quieter on a plane for twelve hours?";
const SHORT = "The XM6. RTINGS measured it noticeably quieter in the low end, which is where engine drone sits.";
const LONG = `${SHORT} They also hold a call better, because the microphones sit closer to your mouth and the case is smaller than it was. The older pair still wins on battery by about two hours, so if the flight is longer than ten, bring the short cable and plug them into the seat. Both fold flat, both take two devices at once, and neither will drain while it is switched off in the case.`;
const answer = q.has("long") ? LONG : SHORT;
const STATES: Record<string, Partial<ConvState>> = {
  open: { status: "listening" },
  listening: { status: "listening", question: "", answer: "" },
  thinking: { status: "thinking", question: QUESTION, caption: "Searching your Shelf for “headphones”…" },
  speaking: { status: "speaking", question: QUESTION, answer, spokenWord: Number(q.get("word") ?? 11), synced: true, caption: "Reading the RTINGS review on this PC…" },
  done: { status: "idle", question: QUESTION, answer, spokenWord: Number.POSITIVE_INFINITY, caption: "Answered on this PC · llama3.2" },
  muted: { status: "listening", muted: true },
};

export const TalkView: React.FC<{ live: boolean }> = ({ live }) => {
  const phase = q.get("phase") ?? "speaking";
  const [state, setState] = useState<ConvState>({ ...INITIAL_CONV, open: true, ...STATES[phase] });
  const [levels, setLevels] = useState<number[]>(() => Array.from({ length: LEVEL_BARS }, (_, i) => 0.2 + 0.7 * Math.abs(Math.sin(i * 0.6))));
  useEffect(() => {
    if (!live) return;
    const all = words(answer);
    let timer = 0, at = -1;
    const next = () => {
      if (phase === "listening") {
        const t = performance.now() / 1000;
        setLevels((l) => [...l.slice(1), Math.max(0, 0.45 + 0.4 * Math.sin(t * 5) * Math.sin(t * 1.3))]);
        timer = window.setTimeout(next, 50);
      } else if (phase === "speaking") {
        at = (at + 1) % all.length;
        setState((s) => ({ ...s, spokenWord: at }));
        timer = window.setTimeout(next, estimateWordMs(all[at].text));
      }
    };
    next();
    return () => window.clearTimeout(timer);
  }, [live, phase]);
  const none = () => {};
  return (
    <SpokenTalk state={state} view={q.has("full") ? "fullscreen" : "panel"} levels={levels} elapsedMs={61_000} reducedMotion={document.documentElement.dataset.motion === "reduce"} frozenT={live ? undefined : 1.35} onMute={none} onStop={none} onClose={none} />
  );
};

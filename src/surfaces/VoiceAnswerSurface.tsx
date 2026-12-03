// The "voiceanswer" window: the instant-answer card above the Dock (docs/plans/lens-voice.md
// §5.5). Rust places and shows the window when an answer is ready (voice::show_answer_window);
// this page shows the card, lets it stay while the pointer is on it, and hides the window after.

import { useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useLensState } from "../hooks/useLensState";
import { AnswerCard } from "../voice/AnswerCard";
import { dwellMs } from "../voice/answerState";
import { VOICE_EVENTS, voiceRunText, type VoiceAnswerEvent } from "../voice/contract";
import { openExternal } from "../ai/open";
import { logFail, quiet } from "../failsafe/calls";

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function VoiceAnswerSurface() {
  useLensState(); // theme tokens
  const [ev, setEv] = useState<VoiceAnswerEvent | null>(null);
  const [closing, setClosing] = useState(false);
  const hover = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  const finish = () => {
    setEv(null);
    setClosing(false);
    getCurrentWindow().hide().catch(quiet);
  };
  // The soft close runs in CSS; the window hides when it ends (at once with reduced motion).
  const hide = () => {
    window.clearTimeout(timer.current);
    if (reduced()) finish();
    else setClosing(true);
  };

  const arm = (e: VoiceAnswerEvent) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => (hover.current ? arm(e) : hide()), dwellMs(e.answer));
  };

  useEffect(() => {
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    const un = listen<VoiceAnswerEvent>(VOICE_EVENTS.answer, (e) => {
      setClosing(false);
      setEv(e.payload);
      arm(e.payload);
    });
    const onKey = (k: KeyboardEvent) => {
      if (k.key === "Escape") hide();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      un.then((f) => f()).catch(quiet);
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer.current);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ev) return null;
  return (
    <div
      className={closing ? "lva-closing-wrap" : undefined}
      onAnimationEnd={(e) => {
        if (closing && e.animationName === "lva-out") finish();
      }}
      onPointerEnter={() => (hover.current = true)}
      onPointerLeave={() => {
        hover.current = false;
        arm(ev);
      }}
    >
      <AnswerCard
        answer={ev.answer}
        variant="dock"
        reducedMotion={reduced()}
        onClose={hide}
        onOpen={(url) => {
          openExternal(url);
          hide();
        }}
        onMore={(ask) => {
          voiceRunText(`ask ${ask}`).catch(logFail("Voice", "ask for more"));
          hide();
        }}
      />
    </div>
  );
}

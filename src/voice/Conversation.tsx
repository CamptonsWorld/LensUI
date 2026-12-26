// Conversation mode view: "Lens is speaking · 1:01", the question, the answer revealed word by
// word in sync with speech, a monospace source line, and an audio-reactive aurora with
// mute / stop / close. Presentational; state comes from useConversation.ts.

import React, { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Square, X } from "lucide-react";
import { auroraBars, formatElapsed, isLive, isPaused, isSpoken, statusLabel, words, type ConvState } from "./convoState";
import "./Conversation.css";
import { fillStyle } from "../ui/motion";

export interface ConversationProps {
  state: ConvState;
  view: "panel" | "fullscreen";
  /** Mic levels, oldest first (0..1). */
  levels: number[];
  /** How loud Lens's own voice is this moment (0..1), or null when that isn't known. */
  voiceNow?: () => number | null;
  /** ms since the conversation opened (passed in so tests and screenshots are stable). */
  elapsedMs: number;
  reducedMotion: boolean;
  onMute: () => void;
  onStop: () => void;
  onClose: () => void;
  /** Freeze the aurora at this time (seconds) for screenshots. */
  frozenT?: number;
  /** Someone who stands in the light of the aurora and talks with the person. */
  figure?: React.ReactNode;
  /** One more key, in the top corner. */
  corner?: React.ReactNode;
  /** Where its window is in coming and going (`useSurfaceGlide`). */
  glide?: string;
}

const BARS = 56;

export function Aurora({ status, levels, voiceNow, reducedMotion, frozenT }: { status: ConvState["status"]; levels: number[]; voiceNow?: () => number | null; reducedMotion: boolean; frozenT?: number }) {
  const [t, setT] = useState(frozenT ?? 0);
  const raf = useRef(0);
  useEffect(() => {
    if (reducedMotion || frozenT !== undefined) return;
    const start = performance.now();
    let last = 0;
    const tick = (now: number) => {
      if (now - last > 33) {
        last = now;
        setT((now - start) / 1000);
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [reducedMotion, frozenT]);
  const bars = auroraBars(BARS, status, levels, frozenT ?? t, reducedMotion, voiceNow?.() ?? null);
  return (
    <div className={`lc-aurora ${reducedMotion ? "still" : ""}`} aria-hidden="true">
      <div className="lc-aurora-glow" />
      <div className="lc-aurora-bars">
        {bars.map((v, i) => (
          <i key={i} style={{ ...fillStyle((6 + v * 94) / 100), ["--i" as string]: i / (BARS - 1) } as React.CSSProperties} />
        ))}
      </div>
    </div>
  );
}

/** An answer longer than the panel moves along with the voice: the word being said stays in view. */
function useWordInView(word: number, reducedMotion: boolean) {
  const box = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = box.current, said = el?.querySelectorAll<HTMLElement>(".lc-w")[word];
    if (!el || !said || el.scrollHeight <= el.clientHeight) return;
    const middle = said.offsetTop - (el.clientHeight - said.offsetHeight) / 2;
    el.scrollTo({ top: middle, behavior: reducedMotion ? "auto" : "smooth" });
  }, [word, reducedMotion]);
  return box;
}

export function Conversation({ state, view, levels, voiceNow, elapsedMs, reducedMotion, onMute, onStop, onClose, frozenT, figure, corner, glide }: ConversationProps) {
  const ws = words(state.answer);
  const answerRef = useWordInView(state.spokenWord, reducedMotion);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className={`lc lc-${view} ${figure ? "has-figure" : ""} ${glide ? `lens-glide-dock ${glide}` : ""}`} data-status={state.status} role="dialog" aria-label="Conversation with Lens" aria-modal={view === "fullscreen"}>
      {/* The panel is moved by its top edge. A whole display isn't. */}
      {view === "panel" && <div className="lc-grip" data-tauri-drag-region aria-hidden="true" />}
      {corner}
      <div className="lc-inner">
        <div className="lc-status" role="status">
          <span className={`lc-dot ${isLive(state) ? "is-live" : ""}`} aria-hidden="true" />
          <span>{statusLabel(state)}</span>
          <span className="lc-time">{formatElapsed(elapsedMs)}</span>
        </div>

        <div className="lc-main">
          {state.question && <p className="lc-question">{state.question}</p>}
          {state.answer ? (
            <p ref={answerRef} className={`lc-answer ${reducedMotion ? "still" : ""}`} aria-live="polite">
              {ws.map((w, i) => (
                <React.Fragment key={i}>
                  <span className={isSpoken(i, state.spokenWord, reducedMotion) ? "lc-w said" : "lc-w"}>{w.text}</span>
                  {w.space ? " " : ""}
                </React.Fragment>
              ))}
            </p>
          ) : state.status === "thinking" ? (
            <p className="lc-answer lc-placeholder">Thinking…</p>
          ) : state.status === "listening" && !state.question ? (
            <p className="lc-answer lc-placeholder">{state.muted ? "Your mic is muted." : isPaused(state) ? "I'm not listening right now. The voice key still works." : "Go ahead, I'm listening."}</p>
          ) : null}
          {state.caption && <p className="lc-caption">{state.caption}</p>}
        </div>
      </div>

      {figure}
      <Aurora status={state.status} levels={levels} voiceNow={voiceNow} reducedMotion={reducedMotion} frozenT={frozenT} />

      <div className="lc-controls">
        <button type="button" className={`lc-btn ${state.muted ? "on" : ""}`} aria-pressed={state.muted} aria-label={state.muted ? "Unmute mic" : "Mute mic"} onClick={onMute}>
          {state.muted ? <MicOff size={20} strokeWidth={2} /> : <Mic size={20} strokeWidth={2} />}
        </button>
        <button type="button" className="lc-btn" aria-label="Stop" onClick={onStop} disabled={state.status !== "speaking" && state.status !== "thinking"}>
          <Square size={16} strokeWidth={2.4} />
        </button>
        <button ref={closeRef} type="button" className="lc-btn lc-close" aria-label="Close conversation (Esc)" onClick={onClose}>
          <X size={22} strokeWidth={2.2} />
        </button>
      </div>
    </div>
  );
}

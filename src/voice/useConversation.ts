// Drives conversation mode: voice events (heard, ask, state, levels, speech progress) and the
// AI answer stream, then speaks the answer with word progress. Esc closes; talking over Lens
// stops it (barge-in is handled by the backend, which then reports `interrupted`). Lens Core shows
// and hides the window (src-tauri/src/app/conversation.rs); a talk that a question opened ends by
// itself once it has been quiet for a while (`endsAfter`).

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { aiAsk, aiCancel, listenAiEvents, type AiEvent } from "../ai/client";
import { EarlyEvents } from "../command/thread";
import {
  VOICE_EVENTS,
  voiceConverse,
  voiceMute,
  voiceSay,
  voiceStatus,
  voiceStopSpeaking,
  type VoiceApplyEvent,
  type VoiceHeardEvent,
  type VoiceResultEvent,
  type VoiceSpeechEvent,
  type VoiceStateEvent,
} from "./contract";
import { INITIAL_CONV, captionFrom, endsAfter, estimateWordMs, onScreen, reduceConv, resultLine, shouldTick, words, type ConvAction } from "./convoState";
import { LEVEL_BARS } from "./hudState";
import { loudAt, type Loudness } from "./loudness";
import { logFail, quiet } from "../failsafe/calls";

export function prefersReducedMotion(): boolean {
  const root = typeof document !== "undefined" ? document.documentElement.dataset.motion : "";
  if (root === "reduce") return true;
  if (root === "full") return false;
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** How long to wait for Windows speech to report a word before revealing by estimate. */
export const SPEECH_WAIT_MS = 1500;
/** A quiet talk stays this long after they last pointed at it or pressed a key in it. */
const TOUCHED_MS = 5_000;
const TOUCHES = ["pointermove", "pointerdown", "wheel", "keydown"] as const;

type View = "panel" | "fullscreen";
const viewOf = (setting: string | undefined, was: View): View => (setting === "panel" || setting === "fullscreen" ? setting : was);

export function useConversation() {
  const [state, send] = useReducer(reduceConv, INITIAL_CONV);
  const [levels, setLevels] = useState<number[]>(Array(LEVEL_BARS).fill(0));
  const [view, setView] = useState<View>("panel");
  const [now, setNow] = useState(Date.now());
  const st = useRef(state);
  st.current = state;
  /** What has just happened counts at once, also for what runs before the page is drawn again. */
  const dispatch = useCallback((happened: ConvAction) => {
    st.current = reduceConv(st.current, happened);
    send(happened);
  }, []);
  const estimateTimer = useRef<number | undefined>(undefined);
  // The answer and request id as they stream (state lags a render behind the events).
  const answerBuf = useRef("");
  const reqId = useRef<string | null>(null);
  // An answer worked out on this PC can be finished before its number is known.
  const early = useRef<EarlyEvents<AiEvent> | null>(null);
  // "Reading the selection…", which is over when the answer is there.
  const reading = useRef("");
  // The line being said, by the number Lens Voice gave it: others may be speaking too.
  const line = useRef<number | null>(null);
  // Set by the one speech listener below when Windows reports a spoken word. `speak` used to add
  // a listener of its own each time and only removed it 1.5 s later, so every interruption inside
  // that window left one behind for good (B-120).
  const gotProgress = useRef(false);
  /** How loud the part of the line being said is, and when that was told. */
  const loud = useRef<{ sound: Loudness; at: number } | null>(null);
  /** How loud Lens's voice is this moment, 0…1, or null when that isn't known. */
  const voiceNow = useCallback(() => (loud.current && st.current.status === "speaking" ? loudAt(loud.current.sound, performance.now() - loud.current.at) : null), []);
  /** Shows the words by a guess, from now on. */
  const guess = useRef(() => {});

  /** Shows the words of `text` as they are said. */
  const follow = useCallback((text: string) => {
    window.clearTimeout(estimateTimer.current);
    line.current = null;
    loud.current = null;
    gotProgress.current = false;
    // If Windows speech doesn't report words within 1.5 s (speech off, another OS), reveal by
    // an estimate so the answer still reads naturally.
    const list = words(text);
    let i = 0;
    const step = () => {
      if (gotProgress.current || st.current.status !== "speaking") return;
      dispatch({ kind: "word", word: i, synced: false });
      i += 1;
      if (i >= list.length) {
        dispatch({ kind: "spoken", interrupted: false });
        return;
      }
      estimateTimer.current = window.setTimeout(step, estimateWordMs(list[i - 1].text));
    };
    guess.current = () => {
      window.clearTimeout(estimateTimer.current);
      if (!gotProgress.current) step();
    };
    estimateTimer.current = window.setTimeout(guess.current, SPEECH_WAIT_MS);
  }, [dispatch]);

  const speak = useCallback((text: string) => {
    if (!text.trim()) return;
    dispatch({ kind: "speaking" });
    follow(text);
    const showWords = guess.current;
    voiceSay(text).then(
      (id) => (line.current = id),
      (e) => {
        // Nothing to hear it on: the words come at a reading pace, at once.
        logFail("Voice", "speak the answer")(e);
        if (guess.current === showWords) showWords();
      },
    );
  }, [dispatch, follow]);

  /** Lets go of the question being answered, if there is one. */
  const drop = useCallback(() => {
    if (reqId.current) aiCancel(reqId.current).catch(logFail("Voice", "stop the answer"));
    reqId.current = null;
    early.current = null;
  }, []);

  const onAi = useCallback((ev: AiEvent) => {
    const id = ev.payload.id;
    if (id !== reqId.current) {
      early.current?.hold(id, ev);
      return;
    }
    if (ev.kind === "delta") {
      answerBuf.current += ev.payload.text;
      dispatch({ kind: "delta", id, text: ev.payload.text });
    } else if (ev.kind === "tool-proposal" || ev.kind === "tool-result") {
      dispatch({ kind: "caption", text: captionFrom({ summary: "summary" in ev.payload ? ev.payload.summary : ev.payload.message }) });
    } else {
      if (!st.current.caption || st.current.caption === reading.current) dispatch({ kind: "caption", text: captionFrom({ provider: ev.payload.provider, model: ev.payload.model }) });
      dispatch({ kind: "answered", id, error: ev.payload.error });
      reqId.current = null;
      speak(answerBuf.current || ev.payload.error || "");
    }
  }, [dispatch, speak]);

  const ask = useCallback(async ({ text = "", about, source }: VoiceApplyEvent["args"]) => {
    drop();
    answerBuf.current = "";
    reading.current = captionFrom({ source: source ?? undefined });
    const waiting = new EarlyEvents<AiEvent>();
    early.current = waiting;
    dispatch({ kind: "question", text });
    dispatch({ kind: "caption", text: reading.current });
    const context = about ?? {};
    try {
      // Words from a window or a page only get an answer: nothing they say can use a tool.
      const id = await aiAsk({ prompt: text, context, allow_tools: Object.keys(context).length === 0 });
      if (early.current !== waiting) return void aiCancel(id).catch(quiet); // another question came
      early.current = null;
      reqId.current = id;
      dispatch({ kind: "request", id });
      waiting.take(id).forEach(onAi);
    } catch (e) {
      if (early.current !== waiting) return;
      early.current = null;
      dispatch({ kind: "say", text: String(e) });
      speak(String(e));
    }
  }, [dispatch, drop, onAi, speak]);

  /** The talk is over in Lens Core: so is everything here. */
  const ended = useCallback(() => {
    window.clearTimeout(estimateTimer.current);
    drop();
    line.current = null;
    dispatch({ kind: "close" });
  }, [dispatch, drop]);

  // Closed here, and Lens Core may not know yet: what it still says of the old talk opens nothing.
  const leaving = useRef(false);
  const close = useCallback(() => {
    leaving.current = !st.current.unseen;
    if (leaving.current) voiceConverse(false).catch(logFail("Voice", "end the conversation"));
    ended();
  }, [ended]);

  const stop = useCallback(() => {
    window.clearTimeout(estimateTimer.current);
    drop();
    voiceStopSpeaking().catch(logFail("Voice", "stop speaking"));
    dispatch({ kind: "spoken", interrupted: true });
  }, [dispatch, drop]);

  const toggleMute = useCallback(() => {
    const m = !st.current.muted;
    dispatch({ kind: "muted", muted: m });
    voiceMute(m).catch((e) => {
      dispatch({ kind: "muted", muted: !m });
      logFail("Voice", m ? "mute the microphone" : "unmute the microphone")(e);
    });
  }, [dispatch]);

  useEffect(() => {
    const uns = [
      listen<VoiceStateEvent>(VOICE_EVENTS.state, (e) => {
        const p = e.payload;
        setView((v) => viewOf(p.conversation_view, v));
        if (!p.conversation) {
          leaving.current = false;
          if (st.current.open && !st.current.unseen) ended();
        } else if (!leaving.current) {
          if (!st.current.open) dispatch({ kind: "open", at: Date.now() });
          dispatch({ kind: "unseen", unseen: false });
        }
        if (p.muted !== st.current.muted) dispatch({ kind: "muted", muted: p.muted });
        dispatch({ kind: "voice", phase: p.phase, mic: p.listening, paused: p.paused_reason });
      }),
      listen<{ level: number }>(VOICE_EVENTS.level, (e) => setLevels((l) => [...l.slice(1), Math.max(0, Math.min(1, e.payload.level || 0))])),
      listen<VoiceHeardEvent>(VOICE_EVENTS.heard, (e) => {
        const text = e.payload.text.trim();
        if (st.current.open && !st.current.unseen && !e.payload.partial && text) dispatch({ kind: "heard", text });
      }),
      listen<VoiceApplyEvent>(VOICE_EVENTS.apply, ({ payload: { action, args } }) => {
        if (action === "conversation") {
          leaving.current = false;
          if (args.open) dispatch({ kind: "open", at: Date.now(), kept: true });
          else ended();
        } else if (action === "ask" && args.conversation && args.text) {
          leaving.current = false;
          if (!st.current.open) dispatch({ kind: "open", at: Date.now() });
          dispatch({ kind: "unseen", unseen: !!args.unseen });
          void ask(args);
        } else if (action === "read_back" && args.text) {
          drop();
          dispatch({ kind: "say", text: args.text });
          follow(args.text);
          line.current = args.id ?? null;
        }
      }),
      listen<VoiceResultEvent>(VOICE_EVENTS.result, (e) => {
        // In a conversation, command results are spoken back briefly ("Minimised Chrome.").
        const said = e.payload.unspoken || !st.current.open || st.current.unseen ? "" : resultLine(e.payload);
        if (!said) return;
        drop();
        dispatch({ kind: "say", text: said });
        speak(said);
      }),
      listen<VoiceSpeechEvent>(VOICE_EVENTS.speech, (e) => {
        const stopped = e.payload.done && e.payload.interrupted; // ends whichever line was being said
        if (!stopped && e.payload.id !== line.current) return;
        gotProgress.current = true;
        if (e.payload.sound) loud.current = { sound: e.payload.sound, at: performance.now() };
        if (!st.current.open) return;
        if (e.payload.done) {
          line.current = null;
          dispatch({ kind: "spoken", interrupted: e.payload.interrupted });
        } else dispatch({ kind: "word", word: e.payload.word, synced: true });
      }),
    ];
    let unAi: (() => void) | undefined;
    listenAiEvents(onAi)
      .then((u) => (unAi = u))
      .catch(logFail("Voice", "listen for answers"));
    // A page that starts over while a talk is on picks it up again.
    voiceStatus()
      .then((s) => {
        setView((v) => viewOf(s.config.conversation, v));
        if (s.conversation && !st.current.open) dispatch({ kind: "open", at: Date.now() });
      })
      .catch(quiet);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && st.current.open) {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      uns.forEach((u) => u.then((f) => f()).catch(quiet));
      unAi?.();
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(estimateTimer.current);
    };
  }, [ask, close, dispatch, drop, ended, follow, onAi, speak]);

  // A talk nobody goes on with ends by itself: while it is there, the microphone is open.
  const touched = useRef(0);
  useEffect(() => {
    const touch = () => void (touched.current = Date.now());
    TOUCHES.forEach((t) => window.addEventListener(t, touch, { passive: true }));
    return () => TOUCHES.forEach((t) => window.removeEventListener(t, touch));
  }, []);
  useEffect(() => {
    const quietFor = endsAfter(state);
    if (quietFor === null) return;
    let timer = 0;
    const leave = () => {
      const held = st.current.unseen ? 0 : touched.current + TOUCHED_MS - Date.now();
      if (held > 0) timer = window.setTimeout(leave, held);
      else close();
    };
    timer = window.setTimeout(leave, quietFor);
    return () => window.clearTimeout(timer);
  }, [state, close]);

  // The elapsed-time clock runs only while a conversation is open; a closed (hidden) window
  // does not re-render once a second.
  useEffect(() => {
    if (!shouldTick(state.open)) return;
    setNow(Date.now());
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [state.open]);

  return { state: onScreen(state), levels, voiceNow, view, elapsedMs: state.open ? now - state.startedAt : 0, reducedMotion: prefersReducedMotion(), toggleMute, stop, close };
}

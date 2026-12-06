// Read aloud's player (docs/plans/tab-tools.md): a small group in the toolbar while Lens reads.
// Play or pause, stop, speed (0.75–2×) and the voice, from the Windows voices for the page's
// language. It sits in the toolbar, never over the page (the page is a native view drawn above).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Square } from "lucide-react";
import { IDLE_READ, nextSpeed, ReadAloud, speedLabel, voiceLabel, voicesFor, type ReadSource, type ReadState, type SynthLike, type UtteranceLike, type VoiceLike } from "./readAloud";

const PREFS = "lb.readAloud";

function loadPrefs(): { rate?: number; voice?: string | null } {
  try {
    return JSON.parse(localStorage.getItem(PREFS) || "{}");
  } catch {
    return {};
  }
}

/** The player's state and moves. `seed` (parity) draws a player that is already reading. */
export function useReadAloud(seed?: Partial<ReadState>, seedVoices?: VoiceLike[]) {
  const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  const [state, setState] = useState<ReadState>(() => ({ ...IDLE_READ, ...loadPrefs(), ...(seed ?? {}) }));
  const [voices, setVoices] = useState<VoiceLike[]>(seedVoices ?? []);
  const engine = useRef<ReadAloud | null>(null);

  useEffect(() => {
    if (!synth || seedVoices) return;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.addEventListener?.("voiceschanged", load);
    return () => synth.removeEventListener?.("voiceschanged", load);
  }, [synth, seedVoices]);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS, JSON.stringify({ rate: state.rate, voice: state.voice }));
    } catch {
      // Storage off (private profile): the speed and voice reset next time.
    }
  }, [state.rate, state.voice]);

  useEffect(() => () => engine.current?.stop(), []);

  const get = useCallback((): ReadAloud | null => {
    if (engine.current) return engine.current;
    if (!synth) return null;
    engine.current = new ReadAloud(synth as unknown as SynthLike, (text) => new SpeechSynthesisUtterance(text) as unknown as UtteranceLike, setState, { rate: state.rate, voice: state.voice });
    return engine.current;
  }, [synth, state.rate, state.voice]);

  return useMemo(
    () => ({
      state,
      voices,
      available: !!synth,
      start: (src: ReadSource) => get()?.start(src) ?? 0,
      toggle: () => get()?.toggle(),
      stop: () => (engine.current ? engine.current.stop() : setState((s) => ({ ...s, status: "idle" }))),
      setRate: (r: number) => (engine.current ? engine.current.setRate(r) : setState((s) => ({ ...s, rate: r }))),
      setVoice: (v: string) => (engine.current ? engine.current.setVoice(v) : setState((s) => ({ ...s, voice: v }))),
      skip: (d: 1 | -1) => get()?.skip(d),
    }),
    [state, voices, synth, get],
  );
}

export type ReadAloudControls = ReturnType<typeof useReadAloud>;

export function ReadAloudBar({ ra }: { ra: ReadAloudControls }) {
  const s = ra.state;
  const list = voicesFor(ra.voices, s.lang);
  if (s.status === "idle") return null;
  const playing = s.status === "playing";
  return (
    <div className="lb-ra" role="group" aria-label={`Read aloud: ${s.title || "this page"}`}>
      <button data-weight="medium" className="lb-icon-btn sm lb-ra-play" aria-label={playing ? "Pause reading" : "Keep reading"} aria-pressed={playing} onClick={ra.toggle}>
        {playing ? <Pause size={13} /> : <Play size={13} />}
      </button>
      <button data-weight="medium" className="lb-icon-btn sm" aria-label="Stop reading" onClick={ra.stop}>
        <Square size={11} />
      </button>
      <span className="lb-ra-where lb-mono" aria-label={`Sentence ${s.index + 1} of ${s.total}`}>{s.index + 1}/{s.total}</span>
      <button data-weight="light" className="lb-ra-speed lb-mono" aria-label={`Speed ${speedLabel(s.rate)}. Change speed`} onClick={() => ra.setRate(nextSpeed(s.rate))}>
        {speedLabel(s.rate)}
      </button>
      {list.length > 1 ? (
        <select className="lb-ra-voice" aria-label="Voice" value={s.voice ?? ""} onChange={(e) => ra.setVoice(e.target.value)}>
          {list.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{voiceLabel(v)}</option>)}
        </select>
      ) : null}
    </div>
  );
}

// What the voice panel shows, derived from backend events. Pure, so every state is unit-tested
// and the parity gallery can render each one from fixtures.
//
// The Dock is where Lens Voice shows itself (src/dock/voice). The panel is there for everything
// else: all of it while no Dock shows voice, and always what a Dock has no room for (a hint, the
// list of what to say, the key that stops a reading).

import type { VoiceHeardEvent, VoicePhase, VoiceResultEvent, VoiceStateEvent } from "./contract";

export const LEVEL_BARS = 24;

export interface HudState {
  phase: VoicePhase;
  enabled: boolean;
  muted: boolean;
  listening: boolean;
  /** The current utterance came from push-to-talk. */
  byPtt: boolean;
  /** Listening with no key held: the key sends when it is pressed again. */
  handsFree: boolean;
  /** Lens hears its wake phrase, so "Lens, stop" works with no key. */
  wake: boolean;
  pausedReason: string | null;
  position: "dock" | "top";
  sounds: boolean;
  /** Recent mic levels, oldest first (0..1). */
  levels: number[];
  heard: string;
  partial: boolean;
  result: VoiceResultEvent | null;
  /** The result says how a question ended ("Cancelled"). */
  answered: boolean;
  /** The help sheet is open. */
  help: boolean;
  /** The Dock is showing the voice UI. */
  dockUi: boolean;
  /** A window of its own shows the words: a talk out loud, or one that asked for them (Lens Buddy). */
  elsewhere: boolean;
  /** Lens reads out something the person asked to hear. */
  reading: boolean;
}

export const INITIAL_HUD: HudState = {
  phase: "off",
  enabled: false,
  muted: false,
  listening: false,
  byPtt: true,
  handsFree: false,
  wake: false,
  pausedReason: null,
  position: "dock",
  sounds: true,
  levels: Array(LEVEL_BARS).fill(0),
  heard: "",
  partial: false,
  result: null,
  answered: false,
  help: false,
  dockUi: false,
  elsewhere: false,
  reading: false,
};

export type HudAction =
  | { kind: "state"; payload: VoiceStateEvent }
  | { kind: "level"; level: number }
  | { kind: "heard"; payload: VoiceHeardEvent }
  | { kind: "result"; payload: VoiceResultEvent }
  | { kind: "help"; open: boolean }
  | { kind: "dismiss" };

const isQuestion = (r: VoiceResultEvent | null) => r?.status === "confirm" || r?.status === "suggest";

/**
 * With the wake phrase on, Lens hears every sentence in the room. Until one turns out to be for
 * Lens, nothing has changed for the person: no card, no tone.
 */
export function phaseShown(p: VoiceStateEvent): VoicePhase {
  return (p.phase === "listening" || p.phase === "thinking") && p.armed === false ? "idle" : p.phase;
}

export function reduceHud(s: HudState, a: HudAction): HudState {
  switch (a.kind) {
    case "state": {
      const p = a.payload;
      const phase = phaseShown(p);
      const next: HudState = {
        ...s,
        phase,
        enabled: p.enabled,
        muted: p.muted,
        listening: p.listening,
        byPtt: p.by_ptt,
        handsFree: !!p.hands_free,
        wake: p.activation !== "ptt",
        pausedReason: p.paused_reason,
        position: p.hud_position === "top" ? "top" : "dock",
        sounds: p.sounds,
        dockUi: !!p.dock_ui,
        elsewhere: !!p.conversation || !!p.for_window,
        reading: !!p.reading,
      };
      // A new utterance starts clean.
      if (phase === "listening" && s.phase !== "listening") {
        next.heard = "";
        next.partial = false;
        next.levels = Array(LEVEL_BARS).fill(0);
        if (!isQuestion(s.result)) next.result = null;
      }
      if (phase === "idle" && s.phase !== "idle") next.levels = Array(LEVEL_BARS).fill(0);
      // At rest again and still a question: nobody waits for its answer any more.
      if (isQuestion(next.result) && ["idle", "muted", "paused", "off"].includes(phase)) next.result = null;
      return next;
    }
    case "level": {
      const v = Number.isFinite(a.level) ? Math.min(1, Math.max(0, a.level)) : 0;
      return { ...s, levels: [...s.levels.slice(1), v] };
    }
    case "heard":
      // A late partial never overwrites the final text.
      if (a.payload.partial && !s.partial && s.heard && s.phase !== "listening") return s;
      return { ...s, heard: a.payload.text, partial: a.payload.partial };
    case "result":
      return {
        ...s,
        result: a.payload,
        answered: isQuestion(s.result) && a.payload.status === "info",
        heard: a.payload.heard || s.heard,
        partial: false,
      };
    case "help":
      return { ...s, help: a.open };
    case "dismiss":
      return { ...s, result: null };
  }
}

export type HudTone = "listening" | "thinking" | "ok" | "ask" | "warn" | "error" | "muted" | "reading" | "quiet";
export type HudButton = "yes" | "no" | "undo" | "cancel" | "help" | "unmute" | "stop";

export interface HudView {
  visible: boolean;
  tone: HudTone;
  title: string;
  detail: string;
  /** Recognised command chip, e.g. "Minimise the window". */
  chip: string | null;
  buttons: HudButton[];
  showWave: boolean;
  /** One-line hint under the card ("Say yes or no"). */
  hint: string | null;
}

const quote = (t: string) => (t ? `“${t}”` : "");

/** Pure: a message without what its title already says. "Voice is muted. Press F9…" under "Voice is muted". */
export function besides(title: string, message: string): string {
  const said = title.replace(/[.!?]$/, "");
  if (message === title || message === `${said}.`) return "";
  return message.startsWith(`${said}. `) ? message.slice(said.length + 2) : message;
}

const card = (v: Partial<HudView> & Pick<HudView, "tone" | "title">): HudView => ({ visible: true, detail: "", chip: null, buttons: [], showWave: false, hint: null, ...v });
const HIDDEN: HudView = { ...card({ tone: "quiet", title: "" }), visible: false };

/** The single source of truth for what the panel says in each state. */
export function hudView(s: HudState): HudView {
  const r = s.result;
  if (s.elsewhere) return HIDDEN;
  if (!s.dockUi) {
    if (s.phase === "listening") return listening(s);
    if (s.phase === "thinking") return card({ tone: "thinking", title: s.heard ? quote(s.heard) : "Working on it…", detail: s.heard ? "Working on it…" : "", buttons: ["cancel"] });
  }
  // What a Dock has no room for: why nothing happened, and what to press instead.
  if (r && (r.status === "hint" || r.status === "info") && !(s.dockUi && s.answered)) {
    return card({ tone: s.muted ? "muted" : "quiet", title: r.label, detail: besides(r.label, r.message), buttons: s.muted ? ["unmute"] : [] });
  }
  if (s.reading && !isQuestion(r)) {
    return card({ tone: "reading", title: "Reading to you", detail: s.wake ? "Say “Lens, stop” or press Esc to stop." : "Press Esc to stop.", buttons: ["stop"] });
  }
  if (!r || s.dockUi) return HIDDEN;
  switch (r.status) {
    case "confirm":
    case "suggest":
      return card({ tone: "ask", title: r.label, detail: r.heard ? `Heard ${quote(r.heard)}` : besides(r.label, r.message), buttons: ["yes", "no"], hint: "Say yes or no" });
    case "refused":
      return card({ tone: "warn", title: r.label || "Not allowed", detail: r.message });
    case "failed":
      return card({ tone: "error", title: r.label || "Didn't catch that", detail: r.message, buttons: ["help"] });
    default:
      // The list of what to say speaks for itself, and an answer has a notification with all of it. "Dark
      // mode, and what did I miss" changed something as well: here is the key that takes that back.
      if (r.command === "help" || (r.answer && !r.undo)) return HIDDEN;
      return card({
        tone: "ok",
        title: r.label || r.message,
        detail: r.label && !r.answer ? besides(r.label, r.message) : "",
        chip: r.label || r.message,
        buttons: r.undo ? ["undo"] : [],
        hint: r.undo && s.wake ? "Say “Lens, undo” to take it back" : null,
      });
  }
}

function listening(s: HudState): HudView {
  const asked = isQuestion(s.result) ? s.result : null;
  return card({
    tone: "listening",
    title: asked ? asked.label : "Listening…",
    detail: s.heard ? quote(s.heard) : asked ? "" : "Try “minimise this”",
    buttons: asked ? ["yes", "no"] : ["cancel"],
    showWave: true,
    hint: asked ? "Say yes or no" : !s.byPtt ? "Pause when you're done" : s.handsFree ? "Press the key again when you're done" : "Let go of the key when you're done",
  });
}

/** Pure: what a screen reader hears of a card. Not the words as they come in: they change too fast. */
export function readAloud(v: HudView): string {
  if (!v.visible) return "";
  return [v.title, v.showWave ? "" : v.detail, v.hint ?? ""].filter(Boolean).map((t) => (/[.!?…”]$/.test(t) ? t : `${t}.`)).join(" ");
}

/** Pure: how long a result stays (ms), or null for one that waits for the person. Longer words, longer. */
export function staysFor(s: HudState): number | null {
  const r = s.result;
  if (!r || isQuestion(r) || s.phase === "listening" || s.phase === "thinking") return null;
  const words = `${r.label} ${r.message}`.split(/\s+/).filter(Boolean).length;
  return Math.max(r.undo ? 6000 : r.status === "done" ? 2200 : 4000, 1200 + words * 300);
}

/** Bar heights (px) for the waveform, with a floor so silence still shows a resting line. */
export function waveHeights(levels: number[], max = 22, min = 3): number[] {
  return levels.map((l) => Math.round(min + Math.pow(Math.min(1, Math.max(0, l)), 0.7) * (max - min)));
}

/** Filters the command list for the settings search and the help sheet. */
export function filterCommands<T extends { title: string; examples: string[]; group: string }>(list: T[], q: string): T[] {
  const t = q.trim().toLowerCase();
  if (!t) return list;
  return list.filter((c) => c.title.toLowerCase().includes(t) || c.group.toLowerCase().includes(t) || c.examples.some((e) => e.toLowerCase().includes(t)));
}

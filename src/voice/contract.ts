// Lens voice control: commands, events and types (mirrors src-tauri/src/voice and
// src-tauri/src/commands/voice.rs; see docs/VOICE.md).

import { invoke } from "@tauri-apps/api/core";
import type * as Gen from "../types/generated";
import type { AiContext } from "../ai/contract";
import type { Loudness } from "./loudness";

export type VoiceConfig = Gen.VoiceConfig;
export type VoiceStatus = Gen.VoiceStatus;
export type VoiceMic = Gen.Mic;

export type VoicePhase = "off" | "idle" | "listening" | "thinking" | "confirming" | "done" | "error" | "muted" | "paused";

export interface VoiceStateEvent {
  phase: VoicePhase;
  enabled: boolean;
  muted: boolean;
  /** The microphone is open right now (Windows' mic indicator is on). */
  listening: boolean;
  by_ptt: boolean;
  activation: "ptt" | "wake" | "both" | string;
  paused_reason: string | null;
  hud_position: "dock" | "top" | string;
  sounds: boolean;
  /** Conversation mode is on (speech needs no key or wake phrase). */
  conversation?: boolean;
  /** "off" | "panel" | "fullscreen" */
  conversation_view?: string;
  /** Lens is speaking an answer. */
  speaking?: boolean;
  /** The utterance is for Lens (key held, wake word heard, conversation): the Dock morphs. */
  armed?: boolean;
  /** A Dock is showing the voice UI, so the floating HUD stays hidden. */
  dock_ui?: boolean;
  /** The words go to a window of Lens that asked for them and shows them itself. */
  for_window?: boolean;
  /** Listening with no key held: the key sends when it is pressed again. */
  hands_free?: boolean;
  /** Lens reads out something the person asked to hear, and Esc stops it. */
  reading?: boolean;
}

/** Word progress of a spoken answer. `word` indexes whitespace-separated words. */
export interface VoiceSpeechEvent {
  id: number;
  word: number;
  done: boolean;
  interrupted: boolean;
  /** How loud the voice is from now on (loudness.ts). Not with every word: with each part of the line. */
  sound?: Loudness;
}

/** A voice this PC has: "Microsoft Zira", "en-US". */
export type SpokenVoice = Gen.Voice;
/** How a line is said, where that isn't as in Settings. `speed` is times the one there. */
export interface VoiceManner {
  voice?: string;
  speed?: number;
  pitch?: number;
}

export type VoiceResultStatus = "done" | "failed" | "confirm" | "suggest" | "refused" | "info" | "hint";

export interface VoiceResultEvent {
  status: VoiceResultStatus;
  heard: string;
  command: string | null;
  label: string;
  message: string;
  confidence: number;
  undo: string | null;
  suggestion: string | null;
  /** End of speech → action done (ms), when measured. */
  latency_ms?: number | null;
  /** Ran from the partial transcript, before the final pass. */
  early?: boolean;
  /** What they asked for is shown and spoken by itself (an answer, a window read out): a talk leaves this line out. */
  unspoken?: boolean;
  /** `message` is what they asked to hear ("what did I miss"). A notification shows it in full. */
  answer?: boolean;
}

export interface VoiceHeardEvent {
  text: string;
  partial: boolean;
  ms?: number;
}

/** What `voice_dictate` heard, for the window that asked. */
export interface VoiceDictationEvent {
  turn: number;
  /** A live guess, the words the person sent, words nobody sent, or a microphone that failed. */
  kind: "partial" | "final" | "kept" | "trouble";
  text: string;
  /** Why, for "trouble". */
  line: string;
}

export type VoiceKeyAct = "start" | "send" | "cancel" | "latched";

/** What voice asks its own pages to do (`apply_ui` in src-tauri/src/voice/mod.rs). */
export type VoiceApplyAction = "help" | "ask" | "read_back" | "conversation";

export interface VoiceApplyEvent {
  action: VoiceApplyAction;
  args: {
    /** `conversation`: the talk begins or is over. `help`: the list of what to say opens or goes. */
    open?: boolean;
    /** `ask`: the question. `read_back`: the words being read out, by the line's number (`id`). */
    text?: string;
    id?: number;
    conversation?: boolean;
    /** Words the question is about, as the person asked for them, and what they are ("the selection"). */
    about?: AiContext;
    source?: string | null;
    /** Nothing of the talk is on screen (a game is), so it ends with the answer. */
    unseen?: boolean;
  };
}

export interface VoiceCommandInfo {
  id: string;
  group: string;
  title: string;
  examples: string[];
  risk: "low" | "confirm" | "guarded";
}

export const VOICE_EVENTS = {
  state: "lens://voice/state",
  level: "lens://voice/level",
  heard: "lens://voice/heard",
  result: "lens://voice/result",
  apply: "lens://voice/apply",
  speech: "lens://voice/speech",
  /** One sentence for the window that asked (`voice_dictate`). */
  dictation: "lens://voice/dictation",
  /** The voice key, while a window that talks for itself is in front. */
  key: "lens://voice/key",
} as const;

export const VOICE_GROUPS = ["Windows", "Apps", "Desktop", "Look", "System", "Shelf & clipboard", "Ask & Command", "Voice"] as const;

export const DEFAULT_VOICE_CONFIG: VoiceConfig = {
  enabled: false,
  activation: "ptt",
  ptt_hotkey: "RightCtrl",
  ptt_style: "hold",
  mute_hotkey: "Ctrl+Alt+Shift+V",
  wake_phrase: "Hey Lens",
  require_prefix: false,
  sensitivity: 0.5,
  mic_id: "",
  language: "en",
  whisper_server_path: "",
  whisper_model_path: "",
  threads: 4,
  cloud_speech: false,
  pause_in_meetings: true,
  pause_in_fullscreen: true,
  confirm_by_voice: true,
  allow_typing: true,
  tts_enabled: false,
  tts_voice: "",
  tts_speed: 1,
  sounds: true,
  hud_position: "dock",
  conversation: "panel",
  disabled_commands: [],
  aliases: [],
};

// --- commands --------------------------------------------------------------------------------

export const voiceStatus = () => invoke<VoiceStatus>("voice_status");
export const voiceSetConfig = (config: VoiceConfig) => invoke<VoiceStatus>("voice_set_config", { config });
/** Mic button: true on press, false on release. */
export const voicePtt = (down: boolean) => invoke<void>("voice_ptt", { down });
/** One sentence as plain words, for Lens Buddy's window. Rejects with one plain line when it can't listen. */
export const voiceDictate = (turn: number, step: "start" | "follow" | "send" | "drop") => invoke<void>("voice_dictate", { turn, step });
export const voiceMute = (muted: boolean) => invoke<void>("voice_mute", { muted });
export const voiceCancel = () => invoke<void>("voice_cancel");
export const voiceAnswer = (yes: boolean) => invoke<void>("voice_answer", { yes });
export const voiceUndo = () => invoke<string>("voice_undo");
/** A typed command through the same grammar and safety rules. */
export const voiceRunText = (text: string) => invoke<void>("voice_run_text", { text });
export const voiceCommands = () => invoke<VoiceCommandInfo[]>("voice_commands");
export const voiceTestMic = (on: boolean) => invoke<void>("voice_test_mic", { on });
export const voiceListMics = () => invoke<VoiceMic[]>("voice_list_mics");
/** The voices this PC has. With `older`, also those only Windows' older speech has: that takes a second or two. */
export const voiceListTtsVoices = (older = false) => invoke<SpokenVoice[]>("voice_list_tts_voices", { older });
/** Conversation mode on/off. */
export const voiceConverse = (on: boolean) => invoke<void>("voice_converse", { on });
/** Speaks an answer with word progress (lens://voice/speech); resolves with the line's number. Rejects when it can't be heard. */
export const voiceSay = (text: string, manner?: VoiceManner) => invoke<number>("voice_say", manner ? { text, manner } : { text });
/** A line as sound, for a clip. Nothing is played. */
export const voiceSound = (text: string, manner?: VoiceManner) => invoke<Gen.SpokenSound>("voice_sound", { text, manner });
/** Reads out what the person asked to hear. Esc stops it, whichever app they are in. */
export const voiceReadOut = (text: string) => invoke<number>("voice_say", { text, stopOnEsc: true });
export const voiceStopSpeaking = () => invoke<void>("voice_stop_speaking");
/** Tell Lens the Dock is (or isn't) showing the voice UI. */
export const voiceSetDockUi = (active: boolean) => invoke<void>("voice_set_dock_ui", { active });

/** Single keys you can hold to talk (a keyboard hook; global shortcuts need a key). */
export const SINGLE_HOLD_KEYS: Record<string, string> = { RightCtrl: "Right Ctrl", RightAlt: "Right Alt" };

/** "Ctrl+Alt+V" → "Ctrl + Alt + V" for display. */
export const prettyKeys = (k: string) =>
  SINGLE_HOLD_KEYS[k] ??
  k
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean)
    .join(" + ");

/** Accepts what the backend's shortcut parser accepts: modifiers plus one key. */
export function validHotkey(k: string): boolean {
  if (SINGLE_HOLD_KEYS[k.replace(/\s+/g, "")]) return true;
  const parts = k.split("+").map((p) => p.trim().toLowerCase()).filter(Boolean);
  if (parts.length < 2 || parts.length > 4) return false;
  const mods = new Set(["ctrl", "control", "alt", "shift", "super", "win", "cmd", "meta", "option"]);
  const key = parts[parts.length - 1];
  if (mods.has(key)) return false;
  if (!parts.slice(0, -1).every((p) => mods.has(p))) return false;
  return /^([a-z0-9]|f([1-9]|1[0-9]|2[0-4])|space|enter|tab|period|comma|slash|backquote|minus|equal|semicolon|quote|key[a-z]|digit[0-9])$/.test(key);
}

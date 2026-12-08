// Feature setups (docs/SETUP.md, "Feature setups"): the pages each one shows and what Finish
// writes. Pure, so it is unit-tested (src/__tests__/featureSetup.test.ts).
//
// The rules are Lens setup's: nothing is saved while you look around, Finish writes only what you
// picked, and Skip setup (or Esc) leaves everything as it was. The camera or microphone may be on
// while its own page is open, only to show that it works; nothing runs from it there.
import type { SlidePage } from "./SetupSlides";
import { DEFAULT_MAP, actionFor, action, sensitivityWord, type GestureSettings, type RemapId } from "../../gestures/catalog";
import type { VoiceConfig } from "../../voice/contract";

// ------------------------------------------------------------------------------- gestures

export const GESTURE_PAGES: readonly SlidePage[] = [
  { id: "welcome", label: "Camera gestures" },
  { id: "camera", label: "Your camera" },
  { id: "wake", label: "Wake Lens" },
  { id: "swipes", label: "Swipes" },
  { id: "pinch", label: "Pinch" },
  { id: "holds", label: "Point and fist" },
  { id: "choices", label: "Your choices" },
  { id: "done", label: "Done" },
];

/** Tutorial pages: trying the moves changes nothing, so "Skip this step" just moves on. */
export const GESTURE_TUTORIAL = new Set(["wake", "swipes", "pinch", "holds"]);

export type When = "media" | "games" | "always";

export interface GestureDraft {
  when: When;
  sensitivity: number;
  flip: boolean;
  hints: boolean;
  /** The camera's device id; "" for Windows' default. */
  camera: string;
}

export function gestureDraft(g: Partial<GestureSettings> | null | undefined): GestureDraft {
  const when = g?.when === "games" || g?.when === "always" ? g.when : "media";
  const s = Number(g?.sensitivity);
  return { when, sensitivity: Number.isFinite(s) && s >= 1 && s <= 5 ? Math.round(s) : 3, flip: !!g?.flip, hints: g?.hints !== false, camera: typeof g?.camera === "string" ? g.camera : "" };
}

export const WHEN_CHOICES: readonly { id: When; label: string; line: string }[] = [
  { id: "media", label: "While media plays", line: "The camera opens only while music or a video plays. Good for pausing and skipping from the sofa." },
  { id: "games", label: "Only in games", line: "The camera opens only in the Lens Arcade and Practice." },
  { id: "always", label: "Always", line: "The camera is on whenever you're signed in and the PC is unlocked. The camera chip shows the whole time." },
];

/** What Finish writes: gestures on, the setup marked done, and the choices made here. */
export function gesturePatch(base: Partial<GestureSettings> | null | undefined, d: GestureDraft): GestureSettings & { setupDone: boolean } {
  return {
    off: [],
    map: {},
    ...base,
    enabled: true,
    when: d.when,
    sensitivity: d.sensitivity,
    flip: d.flip,
    hints: d.hints,
    camera: d.camera,
    setupDone: true,
  } as GestureSettings & { setupDone: boolean };
}

export function gestureSummary(d: GestureDraft, cameraName = ""): string[] {
  return [
    `Camera gestures: on`,
    `Camera: ${cameraName || "Automatic"}`,
    `Camera may be on: ${WHEN_CHOICES.find((w) => w.id === d.when)?.label ?? "While media plays"}`,
    `Sensitivity: ${sensitivityWord(d.sensitivity)}`,
    `Swipe direction: ${d.flip ? "Hand points the way" : "Content follows"}`,
    `Hints in the Top Bar: ${d.hints ? "on" : "off"}`,
  ];
}

/** What a move does with the draft's swipe direction, for the tutorial cards. */
export function moveLine(g: Partial<GestureSettings> | null | undefined, d: GestureDraft, id: RemapId): string {
  const a = actionFor({ map: g?.map ?? null, off: g?.off ?? [], flip: d.flip }, id);
  return action(a).line;
}

export const SWIPES: readonly RemapId[] = ["swipe_up", "swipe_left", "swipe_right", "swipe_down"];
export { DEFAULT_MAP };

/** Volume shown while the tutorial's grab slides: 50 %, 2 % for each tenth of a hand-size. */
export function slideLevel(dy: number): number {
  return Math.max(0, Math.min(100, 50 + Math.trunc(dy / 0.1) * 2));
}

/** How long the camera may be open with no picture before the setup says so. */
export const NO_PICTURE_MS = 4000;

/** The camera page's line about how fast this PC checks the hand. */
export function rateLine(rate: number | null | undefined): string | null {
  if (!rate) return null;
  if (rate < 12) return `Lens checks your hand ${rate} times a second here, so make your moves a little slower. Brighter light speeds most webcams up.`;
  return `Lens checks your hand ${rate} times a second.`;
}

// ------------------------------------------------------------------------------- voice

export const VOICE_PAGES: readonly SlidePage[] = [
  { id: "welcome", label: "Voice" },
  { id: "engine", label: "Speech engine" },
  { id: "mic", label: "Microphone" },
  { id: "start", label: "How to start" },
  { id: "try", label: "Try it" },
  { id: "say", label: "What to say" },
  { id: "done", label: "Done" },
];

export const VOICE_TUTORIAL = new Set(["try", "say"]);

export type StartChoice = "ptt" | "both";

export interface VoiceDraft {
  start: StartChoice;
  micId: string;
}

export function voiceDraft(cfg: Pick<VoiceConfig, "activation" | "mic_id"> | null | undefined): VoiceDraft {
  return { start: cfg?.activation === "both" || cfg?.activation === "wake" ? "both" : "ptt", micId: cfg?.mic_id ?? "" };
}

/** What Finish (and the Try it page, for as long as it's open) writes: voice on, with the choices. */
export function voicePatch(d: VoiceDraft): Partial<VoiceConfig> {
  return { enabled: true, activation: d.start, mic_id: d.micId };
}

/** Skip setup after Try it turned voice on: put back exactly what was there. */
export function voiceRestore(before: Pick<VoiceConfig, "enabled" | "activation" | "mic_id">): Partial<VoiceConfig> {
  return { enabled: before.enabled, activation: before.activation, mic_id: before.mic_id };
}

export function voiceSummary(d: VoiceDraft, keys: string, wake: string, micName: string): string[] {
  return [
    "Voice: on",
    d.start === "ptt" ? `Start a command: Hold ${keys}` : `Start a command: Hold ${keys} or say “${wake || "Hey Lens"}”`,
    `Microphone: ${micName || "Windows default"}`,
  ];
}

/** The Try it page's commands: each one is in the voice grammar, visible and easy to undo. */
export const VOICE_TRIES: readonly { say: string; words: string[] }[] = [
  { say: "open Notepad", words: ["open", "notepad"] },
  { say: "close Notepad", words: ["close", "notepad"] },
  { say: "show all windows", words: ["show", "windows"] },
];

/** Which try (if any) a finished command was: every key word was heard. */
export function matchTry(heard: string): number {
  const h = heard.toLowerCase();
  return VOICE_TRIES.findIndex((t) => t.words.every((w) => h.includes(w)));
}

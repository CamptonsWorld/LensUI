// Feature setups (docs/SETUP.md, "Feature setups"): the pages each one shows and what Finish
// writes. Pure, so it is unit-tested (src/__tests__/featureSetup.test.ts).
//
// The rules are Lens setup's: nothing is saved while you look around, Finish writes only what you
// picked, and Skip setup (or Esc) leaves everything as it was. The camera or microphone may be on
// while its own page is open, only to show that it works; nothing runs from it there.
import type { SlidePage } from "./SetupSlides";
import { DEFAULT_MAP, actionFor, action, sensitivityWord, type GestureSettings, type RemapId } from "../../gestures/catalog";
import type { Calibration } from "../../gestures/classify";
import type { VoiceConfig } from "../../voice/contract";
import { ARCADE_ON } from "../../features";

// ------------------------------------------------------------------------------- gestures

export const GESTURE_PAGES: readonly SlidePage[] = [
  { id: "welcome", label: "Camera gestures" },
  { id: "camera", label: "Your camera" },
  { id: "sit", label: "Where you sit" },
  { id: "wake", label: "Wake Lens" },
  { id: "swipes", label: "Swipes" },
  { id: "pinch", label: "Pinch" },
  { id: "holds", label: "Point and fist" },
  { id: "choices", label: "Your choices" },
  { id: "done", label: "Done" },
];

/** Settings › Recalibrate: only the "where you sit" page, then Done. */
export const CALIBRATE_PAGES: readonly SlidePage[] = [
  { id: "sit", label: "Where you sit" },
  { id: "done", label: "Done" },
];

/** Tutorial pages: trying the moves changes nothing, so "Skip this step" just moves on. */
export const GESTURE_TUTORIAL = new Set(["sit", "wake", "swipes", "pinch", "holds"]);

/** One frame of the hand held up on the "where you sit" page (the camera's own picture, 0–1). */
export interface SitSample {
  t: number;
  size: number;
  x: number;
  y: number;
}

/** How long the palm is held still on the "where you sit" page. */
export const SIT_HOLD_MS = 1200;

/**
 * Where the person sits, from a still palm held up for SIT_HOLD_MS: the middle of the hand's
 * size and place, and a zone around it about two hand-sizes wide each way (at least a quarter of
 * the picture), so swipes from there stay inside. Null until the hand has been held still long
 * enough.
 */
export function calibrationFrom(samples: readonly SitSample[]): Calibration | null {
  if (samples.length < 6) return null;
  const last = samples[samples.length - 1];
  const held = samples.filter((s) => last.t - s.t <= SIT_HOLD_MS);
  if (last.t - held[0].t < SIT_HOLD_MS * 0.9) return null;
  const mid = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const size = mid(held.map((s) => s.size));
  const x = mid(held.map((s) => s.x));
  const y = mid(held.map((s) => s.y));
  // Still: every frame within a third of a hand of the middle.
  if (held.some((s) => Math.hypot(s.x - x, s.y - y) > Math.max(0.05, size * 0.33))) return null;
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return { size: r(size), x: r(x), y: r(y), spread: r(Math.min(0.45, Math.max(0.25, size * 2.2))) };
}

export type When = "media" | "games" | "always";

export interface GestureDraft {
  when: When;
  sensitivity: number;
  flip: boolean;
  hints: boolean;
  /** The camera's device id; "" for Windows' default. */
  camera: string;
  /** Where the person sits (the "where you sit" page); null: not set. */
  calibration: Calibration | null;
  /** No open-palm wake: a hand where you sit works at once. */
  alwaysLooking: boolean;
}

export function gestureDraft(g: Partial<GestureSettings> | null | undefined): GestureDraft {
  const when = g?.when === "games" || g?.when === "always" ? g.when : "media";
  const s = Number(g?.sensitivity);
  return { when, sensitivity: Number.isFinite(s) && s >= 1 && s <= 5 ? Math.round(s) : 3, flip: !!g?.flip, hints: g?.hints !== false, camera: typeof g?.camera === "string" ? g.camera : "", calibration: validCalibration(g?.calibration), alwaysLooking: !!g?.alwaysLooking };
}

function validCalibration(c: Calibration | null | undefined): Calibration | null {
  if (!c) return null;
  const ok = [c.size, c.x, c.y, c.spread].every((n) => typeof n === "number" && Number.isFinite(n)) && c.size > 0;
  return ok ? { size: c.size, x: c.x, y: c.y, spread: c.spread } : null;
}

export const WHEN_CHOICES: readonly { id: When; label: string; line: string }[] = [
  { id: "media", label: "While media plays", line: "The camera opens only while music or a video plays. Good for pausing and skipping from the sofa." },
  // While the Arcade is hidden (src/features.ts) "games" means Practice alone, and says so.
  ARCADE_ON
    ? { id: "games", label: "Only in games", line: "The camera opens only in the Lens Arcade and Practice." }
    : { id: "games", label: "Only in Practice", line: "The camera opens only in Practice." },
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
    calibration: d.calibration,
    alwaysLooking: d.alwaysLooking,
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
    `Where you sit: ${d.calibration ? "set" : "not set (any hand in view counts)"}`,
    `Start with: ${d.alwaysLooking ? "Always looking" : "An open palm"}`,
  ];
}

/** What a move does with the draft's swipe direction, for the tutorial cards. */
export function moveLine(g: Partial<GestureSettings> | null | undefined, d: GestureDraft, id: RemapId): string {
  const a = actionFor({ map: g?.map ?? null, off: g?.off ?? [], flip: d.flip }, id);
  return action(a).line;
}

export const SWIPES: readonly RemapId[] = ["swipe_up", "swipe_left", "swipe_right", "swipe_down"];
export { DEFAULT_MAP };

export const START_CHOICES: readonly { looking: boolean; label: string; line: string }[] = [
  { looking: false, label: "An open palm", line: "Hold up an open palm to wake Lens, then make your move. Nothing happens by accident." },
  { looking: true, label: "Always looking", line: "No wake step: a hand where you sit works at once. Lens still ignores a hand passing by." },
];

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

/** What Finish (and the Try it page, for as long as it's open) writes: voice on, with the choices.
 *  With no speech engine, voice stays off: on, it would only look ready. */
export function voicePatch(d: VoiceDraft, engineReady = true): Partial<VoiceConfig> {
  return { enabled: engineReady, activation: d.start, mic_id: d.micId };
}

/** Skip setup after Try it turned voice on: put back exactly what was there. */
export function voiceRestore(before: Pick<VoiceConfig, "enabled" | "activation" | "mic_id">): Partial<VoiceConfig> {
  return { enabled: before.enabled, activation: before.activation, mic_id: before.mic_id };
}

export function voiceSummary(d: VoiceDraft, keys: string, wake: string, micName: string, engineReady = true): string[] {
  return [
    engineReady ? "Voice: on" : "Voice: off until the speech engine is on this PC",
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

// ------------------------------------------------------------------------------- Lens Mobile

export const MOBILE_PAGES: readonly SlidePage[] = [
  { id: "welcome", label: "Lens Mobile" },
  { id: "level", label: "What phones can do" },
  { id: "pair", label: "Pair your phone" },
  { id: "tour", label: "On your phone" },
  { id: "done", label: "Done" },
];

/** A page you only look at: skipping it is free. */
export const MOBILE_TUTORIAL = new Set(["tour"]);

export type MobileLevel = "full" | "remote";

export const MOBILE_LEVELS: readonly { id: MobileLevel; label: string; line: string }[] = [
  { id: "full", label: "Everything", line: "Your desktop live, chat with Lens, your agents' requests, the trackpad and typing, music and apps." },
  { id: "remote", label: "Media and apps only", line: "Music, slides, volume, your pinned apps and Lens buttons. No desktop, chat, pointer or typing." },
];

export interface MobileDraft {
  level: MobileLevel;
}

export function mobileDraft(level: string | null | undefined): MobileDraft {
  return { level: level === "remote" ? "remote" : "full" };
}

/** Phones paired while the setup was open: Skip setup removes them again (rule 2). */
export function pairedDuring(before: readonly string[], now: readonly string[]): string[] {
  return now.filter((id) => !before.includes(id));
}

export function mobileSummary(d: MobileDraft, phones: readonly string[]): string[] {
  return [
    "Lens Mobile: on, for your home network only",
    `Phones can do: ${MOBILE_LEVELS.find((l) => l.id === d.level)?.label ?? "Everything"}`,
    phones.length ? `Paired: ${phones.join(", ")}` : "No phone paired yet (pair one later in Settings › Lens Mobile)",
  ];
}

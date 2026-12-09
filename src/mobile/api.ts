// Lens Mobile and camera gestures: the commands Settings and the Top Bar use (docs/MOBILE.md).
import type { Cue } from "../gestures/classify";
import { invoke } from "@tauri-apps/api/core";
import type { MobileInfo } from "../types/generated";

export type { MobileInfo };
export const EVENT_MOBILE = "lens://mobile";
export const EVENT_GESTURE_STATE = "lens://gestures/state";

export interface GestureState {
  watching: boolean;
  awake: boolean;
  label?: string | null;
  note?: string | null;
  /** 0 to 100: the volume while the person pinches and slides. */
  level?: number | null;
  /** True when the Top Bar should show what the hand can do now. */
  hint?: boolean | null;
  /** Checks a second the camera really gets, while it's on. */
  rate?: number | null;
  /** What one hand check costs on this PC, in milliseconds. */
  cost?: number | null;
  /** A move under way, or one that was made but didn't count (src/gestures/classify.ts). */
  cue?: Cue | null;
  /** The gesture that just ran (`ok`), or was seen but is switched off or failed. */
  fired?: { gesture: string; ok: boolean } | null;
}

export const mobile = {
  status: () => invoke<MobileInfo>("mobile_status"),
  setOn: (on: boolean) => invoke<MobileInfo>("mobile_set_on", { on }),
  pair: () => invoke<MobileInfo>("mobile_pair"),
  cancelPair: () => invoke<MobileInfo>("mobile_cancel_pair"),
  remove: (id: string) => invoke<MobileInfo>("mobile_remove_device", { id }),
  setLevel: (level: string) => invoke<MobileInfo>("mobile_set_level", { level }),
  openArcade: (game?: string) => invoke<void>("open_arcade_cmd", { game: game ?? null }),
};

export const gestures = {
  apply: () => invoke<void>("gestures_apply"),
  practice: (on: boolean) => invoke<void>("gestures_practice", { on }),
  /** Try a camera in Practice or the setup before it's saved; null goes back to the saved one. */
  tryCamera: (id: string | null) => invoke<void>("gestures_try_camera", { id }),
};

/** The cameras the gestures window can see, sent whenever it opens one. */
export const EVENT_GESTURE_CAMERAS = "lens://gestures/cameras";
export interface GestureCamera {
  id: string;
  label: string;
  /** The camera Lens has open now. */
  active: boolean;
}

/** Feature setups: full-screen slides that turn on one feature (src/setup/feature/). */
export type FeatureSetupFlow = "gestures" | "calibrate" | "voice" | "social" | "mobile";
export const openFeatureSetup = (flow: FeatureSetupFlow) => invoke<void>("open_feature_setup", { flow });

/** "Connected now", "Seen 5 minutes ago", ... */
export function seenLine(lastSeenMs: number, connected: boolean, now = Date.now()): string {
  if (connected) return "Connected now";
  if (!lastSeenMs) return "Not connected yet";
  const m = Math.round((now - lastSeenMs) / 60000);
  if (m < 1) return "Seen just now";
  if (m < 60) return `Seen ${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `Seen ${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return `Seen ${d} day${d === 1 ? "" : "s"} ago`;
}

// Camera gestures: the one list the front end reads (docs/plans/gestures.md, "The gestures").
// Settings › Lens Mobile › Camera gestures and the Top Bar chip both build from it. The low-risk
// action list is checked again in Rust, so this file only decides what people see.
import type { Calibration, Cue } from "./classify";

/** A gesture that can point at another action. Missing from `map` means its default. */
export type RemapId = "swipe_up" | "swipe_left" | "swipe_right" | "swipe_down" | "pinch" | "point";
export type GestureId = RemapId | "wake" | "grab" | "fist";

export type ActionId =
  | "overview"
  | "show_desktop"
  | "desktop_next"
  | "desktop_prev"
  | "play_pause"
  | "next_track"
  | "prev_track"
  | "mute"
  | "search"
  | "launcher"
  | "snip"
  | "voice"
  | "none";

/** config.gestures as the front end reads it, wave 1 fields optional until the types regenerate. */
export interface GestureSettings {
  enabled: boolean;
  when: string;
  sensitivity: number;
  off: string[];
  map?: Record<string, string> | null;
  flip?: boolean | null;
  hints?: boolean | null;
  /** The camera gestures setup was finished once (src/setup/feature/GesturesFlow.tsx). */
  setupDone?: boolean | null;
  /** The camera's device id; "" for Windows' default. */
  camera?: string | null;
  /** Where the person sits (the setup's "where you sit" page); null: not set. */
  calibration?: Calibration | null;
  /** No open-palm wake: a hand where you sit works at once. */
  alwaysLooking?: boolean | null;
}

export interface GestureRow {
  id: GestureId;
  /** The move, in full: what the hand does. */
  name: string;
  /** What a fixed gesture does. Remappable rows show their action's line instead. */
  does?: string;
  remap: boolean;
}

export const GESTURES: GestureRow[] = [
  { id: "wake", name: "Open palm, held still", does: "Wakes Lens. Sleeps again after 4 seconds without a move.", remap: false },
  { id: "swipe_up", name: "Swipe up", remap: true },
  { id: "swipe_left", name: "Swipe left", remap: true },
  { id: "swipe_right", name: "Swipe right", remap: true },
  { id: "swipe_down", name: "Swipe down", remap: true },
  { id: "pinch", name: "Pinch", remap: true },
  { id: "grab", name: "Pinch, hold and slide", does: "Turns the volume up or down. Let go to keep it.", remap: false },
  { id: "point", name: "Point up, held 1 second", remap: true },
  { id: "fist", name: "Fist, held 1 second", does: "Stops watching. The camera turns off for 10 minutes.", remap: false },
];

export interface GestureAction {
  id: ActionId;
  /** Picker label. */
  label: string;
  /** One line for the gesture row: what happens. */
  line: string;
  /** Few words for the Top Bar hint. */
  short: string;
}

export const ACTIONS: GestureAction[] = [
  { id: "overview", label: "Overview", line: "Every window lifts up so you can pick one.", short: "Overview" },
  { id: "show_desktop", label: "Show the desktop", line: "Windows move aside to show the desktop.", short: "desktop" },
  { id: "desktop_next", label: "Next desktop", line: "Slides to your next desktop.", short: "next desktop" },
  { id: "desktop_prev", label: "Previous desktop", line: "Slides back to your previous desktop.", short: "previous desktop" },
  { id: "play_pause", label: "Play or pause", line: "Plays or pauses music and video.", short: "play" },
  { id: "next_track", label: "Next track", line: "Skips to the next track.", short: "next track" },
  { id: "prev_track", label: "Previous track", line: "Goes back a track.", short: "previous track" },
  { id: "mute", label: "Mute", line: "Mutes or unmutes the sound.", short: "mute" },
  { id: "search", label: "Search", line: "Opens Search.", short: "Search" },
  { id: "launcher", label: "Launcher", line: "Opens the launcher with all your apps.", short: "apps" },
  { id: "snip", label: "Snip", line: "Starts a snip of the screen.", short: "snip" },
  { id: "voice", label: "Ask Lens by voice", line: "Lens listens. Ask anything out loud.", short: "ask Lens" },
  { id: "none", label: "Nothing", line: "Off. This move does nothing.", short: "" },
];

export const DEFAULT_MAP: Record<RemapId, ActionId> = {
  swipe_left: "desktop_next",
  swipe_right: "desktop_prev",
  swipe_up: "overview",
  swipe_down: "show_desktop",
  pinch: "play_pause",
  point: "voice",
};

const BY_ID = new Map(ACTIONS.map((a) => [a.id as string, a]));

export function action(id: string): GestureAction {
  return BY_ID.get(id) ?? BY_ID.get("none")!;
}

export function actionLabel(id: string): string {
  return action(id).label;
}

/**
 * The config key behind a row. "Swipe direction" flipped trades left and right, so the row the
 * person reads as "Swipe left" is the one the camera reports as a swipe right.
 */
export function keyFor(g: Pick<GestureSettings, "flip"> | null | undefined, id: RemapId): RemapId {
  if (!g?.flip) return id;
  return id === "swipe_left" ? "swipe_right" : id === "swipe_right" ? "swipe_left" : id;
}

/** What a gesture row does now (the person's choice or the default). Unknown ids read as Nothing. */
export function actionFor(g: Pick<GestureSettings, "map" | "flip" | "off"> | null | undefined, id: RemapId): ActionId {
  const key = keyFor(g, id);
  if (g?.off?.includes(key)) return "none";
  const v = g?.map?.[key];
  return v && BY_ID.has(v) ? (v as ActionId) : DEFAULT_MAP[key];
}

/** The map after a row is pointed at `to`. The default is stored as no key at all. */
export function remap(g: Pick<GestureSettings, "map" | "flip"> | null | undefined, id: RemapId, to: ActionId): Record<string, string> {
  const key = keyFor(g, id);
  const next = { ...(g?.map ?? {}) };
  if (to === DEFAULT_MAP[key]) delete next[key];
  else next[key] = to;
  return next;
}

/**
 * The Top Bar's hint while Lens is awake: "Up: Overview · Left, right: desktops · Pinch: play".
 * Built from the person's own map, three moves at most, skipping moves set to Nothing.
 */
export function hintLine(g: Pick<GestureSettings, "map" | "flip" | "off"> | null | undefined): string {
  const a = (id: RemapId) => actionFor(g, id);
  const parts: string[] = [];
  const add = (move: string, id: ActionId) => {
    const s = action(id).short;
    if (s) parts.push(`${move}: ${s}`);
  };
  add("Up", a("swipe_up"));
  const l = a("swipe_left");
  const r = a("swipe_right");
  const pair = (x: ActionId, y: ActionId) => (l === x && r === y) || (l === y && r === x);
  if (pair("desktop_next", "desktop_prev")) parts.push("Left, right: desktops");
  else if (pair("next_track", "prev_track")) parts.push("Left, right: tracks");
  else {
    add("Left", l);
    add("Right", r);
  }
  add("Pinch", a("pinch"));
  add("Down", a("swipe_down"));
  add("Point", a("point"));
  return parts.slice(0, 3).join(" · ");
}

/** Sensitivity 1 to 5 in words, for the fill bar's value. */
export function sensitivityWord(v: number): string {
  return v <= 1 ? "Big moves" : v === 2 ? "Clear moves" : v === 3 ? "Balanced" : v === 4 ? "Smaller moves" : "Smallest moves";
}

/** The cue's words, hand and progress, for the Top Bar chip and the gesture card (null: none). */
export function cueLine(
  cue: Cue | null | undefined,
  g: Pick<GestureSettings, "map" | "flip" | "off"> | null | undefined,
): { text: string; glyph: GestureId; progress: number | null; tone: "doing" | "missed" } | null {
  if (!cue) return null;
  if (cue.kind === "waking") return { text: "Hold still…", glyph: "wake", progress: cue.progress, tone: "doing" };
  if (cue.kind === "holding") {
    const what = cue.gesture === "fist" ? "pause gestures" : action(actionFor(g, "point")).short;
    return { text: what ? `Keep holding: ${what}` : "Keep holding", glyph: cue.gesture, progress: cue.progress, tone: "doing" };
  }
  if (cue.kind === "pinching") {
    const tap = action(actionFor(g, "pinch")).short;
    return { text: tap ? `Let go: ${tap} · Hold: volume` : "Hold and slide: volume", glyph: "pinch", progress: null, tone: "doing" };
  }
  if (cue.kind === "edge") return { text: "Raise your hand a little", glyph: "wake", progress: null, tone: "missed" };
  if (cue.kind === "outside") return { text: "Bring your hand back in front of you", glyph: "wake", progress: null, tone: "missed" };
  return cue.why === "asleep"
    ? { text: "Asleep. Raise an open palm first", glyph: "wake", progress: null, tone: "missed" }
    : { text: "Swipe further, straight across", glyph: "swipe_left", progress: null, tone: "missed" };
}

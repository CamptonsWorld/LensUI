// Lens Pets and Lens apps (docs/plans/pets.md §15): what the pet does when a Lens app is busy. Pure: the surface
// feeds in what Lens already knows (playing or paused, a timer's end, a download finishing) and gets back one cue.
// Nothing here reads a window title, a page or any sound. Off until "Pets join in with Lens apps" is switched on,
// then one switch per app. The quiet rules (games, full screen, Do Not Disturb) win before any of this runs.

import type { PetApps, PetPose, Rect } from "../types";

/** The Dock tells the pet windows where the music mini player sits on it (fractions of the Dock's width), or
 *  null when it isn't on the Dock. A page-to-page event; nothing but two numbers is in it. */
export const PERCH_EVENT = "pet://perch";

/** What the Lens apps are doing, as far as the pet may know. */
export interface AppSignals {
  music?: {
    playing: boolean;
    /** Changes with the song, so each new one gets a fresh groove. */
    track: string;
    /** When that song started (or playing resumed), ms. */
    since: number;
    /** Where the mini player sits on the Dock, as fractions of the Dock's width (centre, width). None: it is
     *  on the Top Bar, folded away or off, and the pet joins in where it stands. */
    spot?: { centre: number; width: number } | null;
  } | null;
  /** The soonest running timer's end, ms (never its label). */
  timerEndsAt?: number | null;
  /** A timer rang at this time, ms. */
  timerRangAt?: number | null;
  /** A Lens Browser download finished at this time, ms. */
  downloadAt?: number | null;
  /** Lens Voice is listening. */
  listening?: boolean;
}

export interface AppCue {
  /** Which app's switch this cue belongs to (for the "why is my pet doing this" line). */
  app: Exclude<keyof PetApps, "enabled">;
  /** Draw nothing for now (no app asks for this yet; kept so one can). */
  hide?: boolean;
  /** Go and stand at this x on this floor (logical px of the pet window). */
  x?: number;
  floor?: "dock";
  /** How it holds itself while the cue lasts. */
  pose?: "groove" | "sit" | "lookUp";
  /** A reaction that plays once (keyed by `at`, so it never repeats for the same event). */
  once?: { pose: PetPose; ms: number; at: number };
  /** A small note floats over the pet. */
  note?: boolean;
}

/** It grooves for this long when a song starts, then sits on the player and listens. */
export const GROOVE_MS = 20_000;
/** The last stretch of a timer, when it sits up and watches. */
export const TIMER_WATCH_MS = 60_000;
/** One-off reactions are dropped once they are this old (the pet was hidden, or Lens was busy). */
export const ONCE_FRESH_MS = 4_000;

/** The one cue for right now, or null. Order: a fresh one-off, Voice, a timer's last minute, music. */
export function appCue(apps: PetApps | undefined, sig: AppSignals, now: number, dock: Rect | null): AppCue | null {
  if (!apps?.enabled) return null;
  const fresh = (at: number | null | undefined): at is number => at != null && now - at >= 0 && now - at < ONCE_FRESH_MS;
  if (apps.timer && fresh(sig.timerRangAt)) return { app: "timer", once: { pose: "happy", ms: 1400, at: sig.timerRangAt } };
  if (apps.browser && fresh(sig.downloadAt)) return { app: "browser", once: { pose: "happy", ms: 900, at: sig.downloadAt } };
  if (apps.voice && sig.listening) return { app: "voice", pose: "lookUp" };
  if (apps.timer && sig.timerEndsAt != null && sig.timerEndsAt - now > 0 && sig.timerEndsAt - now <= TIMER_WATCH_MS) return { app: "timer", pose: "lookUp" };
  const m = apps.music ? sig.music : null;
  if (m && (m.playing || now - m.since < GROOVE_MS)) {
    const spot = m.spot && dock && dock.w > 0 ? { x: dock.x + dock.w * Math.min(1, Math.max(0, m.spot.centre)), floor: "dock" as const } : {};
    const grooving = m.playing && now - m.since < GROOVE_MS;
    // Paused: it stays sitting where it is for a little while, then goes back to its own business.
    return { app: "music", ...spot, pose: grooving ? "groove" : "sit", note: m.playing };
  }
  return null;
}

/** Folds a music update into the signal: `since` restarts on a new song or when playing resumes. */
export function musicSignal(prev: AppSignals["music"], next: { status: string; trackKey: string }, now: number, spot?: { centre: number; width: number } | null): AppSignals["music"] {
  const playing = next.status === "playing";
  if (!playing && !prev) return null;
  const restarted = !prev || prev.track !== next.trackKey || playing !== prev.playing;
  return { playing, track: next.trackKey, since: restarted ? now : prev.since, spot: spot === undefined ? prev?.spot ?? null : spot };
}

/** The soonest end among running timers, from Lens's timer list (labels are never read). */
export function timerSignal(items: { endsAtMs: number | null; paused: boolean; done: boolean }[]): number | null {
  let soonest: number | null = null;
  for (const t of items) if (!t.paused && !t.done && t.endsAtMs != null && (soonest === null || t.endsAtMs < soonest)) soonest = t.endsAtMs;
  return soonest;
}

/** The one line Settings and the pet's menu show for a cue ("why is my pet doing this"). */
export function cueLine(cue: AppCue | null): string | null {
  if (!cue) return null;
  switch (cue.app) {
    case "music": return cue.pose === "groove" ? "Dancing to the song in Lens Music." : "Listening to Lens Music.";
    case "timer": return cue.once ? "A timer finished." : "Watching the last minute of your timer.";
    case "browser": return "A download finished.";
    case "voice": return "Lens is listening.";
    default: return null;
  }
}

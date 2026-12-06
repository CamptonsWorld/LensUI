// Tours: a lesson marked `tour: <surface>` played as a spotlight. The screen dims, one area stays
// lit, a short card explains it, and Next, Back or Skip move on. Every window with a TourLayer
// hears the same event, and the one whose surface the tour names draws it. The whole tour travels
// in the event, so any window can move it on without loading the Guide index.
// Plan: docs/plans/guide-and-tutorial.md.
import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { updateProgress } from "./progress";
import { quiet } from "../failsafe/calls";
import type { GuideProgress, Lesson } from "./types";

export const TOUR_EVENT = "lens://guide/tour";

export interface TourStep {
  title: string;
  text: string;
  anchor: string;
}

export interface TourState {
  id: string;
  title: string;
  /** Surface (window) that plays it, e.g. "dashboard" or "settings". */
  surface: string;
  steps: TourStep[];
  /** Step on screen, from 0. -1 ends the tour in every window. */
  index: number;
  ts: number;
}

/** Window labels for surfaces whose label differs from the surface name. */
const WINDOW: Record<string, string> = { settings: "settings", dashboard: "dashboard" };

/** The tour for a lesson, or null when it isn't one. Pure (tested). */
export function tourFromLesson(lesson: Lesson): TourState | null {
  if (!lesson.tour) return null;
  const steps = lesson.steps.filter((s) => s.anchor).map((s) => ({ title: s.title, text: s.text, anchor: s.anchor! }));
  if (!steps.length) return null;
  return { id: lesson.id, title: lesson.title, surface: lesson.tour, steps, index: 0, ts: Date.now() };
}

/** The state after a move. Past the last step or before the first returns index -1 (ended). Pure. */
export function moveTour(state: TourState, to: number): TourState {
  const index = to >= 0 && to < state.steps.length ? to : -1;
  return { ...state, index, ts: Date.now() };
}

function broadcast(state: TourState): void {
  void emit(TOUR_EVENT, state).catch(quiet);
  window.dispatchEvent(new CustomEvent(TOUR_EVENT, { detail: state }));
}

/** Opens the tour's window, then starts at step 1. */
export async function startTour(lesson: Lesson): Promise<void> {
  const state = tourFromLesson(lesson);
  if (!state) return;
  const label = WINDOW[state.surface] ?? state.surface;
  try {
    await invoke("open_surface", { label });
  } catch {
    /* already open, or the parity harness */
  }
  broadcast(state);
}

export function goToStep(state: TourState, to: number): void {
  broadcast(moveTour(state, to));
}

/** The progress with this tour marked as seen (finished or skipped), and its first-time offer
 *  (the "hint:<id>" Hint) closed. Pure (tested). */
export function withTourSeen(p: GuideProgress, id: string): GuideProgress {
  const hint = `hint:${id}`;
  return {
    ...p,
    completed: p.completed.includes(id) ? p.completed : [...p.completed, id],
    dismissedTips: p.dismissedTips.includes(hint) ? p.dismissedTips : [...p.dismissedTips, hint],
  };
}

/** Ends the tour everywhere and remembers it, so its first-time offer doesn't come back. */
export function endTour(state: TourState): void {
  broadcast(moveTour(state, -1));
  void updateProgress((p) => withTourSeen(p, state.id)).catch(quiet);
}

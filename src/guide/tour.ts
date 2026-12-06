// Tours: a lesson marked `tour: <surface>` played as a spotlight. The screen dims, one area stays
// lit, a short card explains it, and Next, Back or Skip move on. Every window with a TourLayer
// hears the same event, and the one whose surface the tour names draws it. The whole tour travels
// in the event, so any window can move it on without loading the Guide index.
//
// A `desktop` tour plays in the full-screen tour window (surface "tour", built on first use by
// tour_show in src-tauri/src/commands/guide_tour.rs). It dims the whole display and asks every
// window where a step's anchor is (TOUR_LOCATE); the window that has it answers with its screen
// rectangle in physical pixels (TOUR_RECT), so the Top Bar orb and the Dock can be lit together.
// Plan: docs/plans/guide-and-tutorial.md.
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { updateProgress } from "./progress";
import { quiet } from "../failsafe/calls";
import type { GuideProgress, Lesson } from "./types";

export const TOUR_EVENT = "lens://guide/tour";
/** "Is the window for this surface listening yet?" Payload: { surface }. */
export const TOUR_PING = "lens://guide/tour-ping";
/** "Yes." Payload: { surface }. */
export const TOUR_READY = "lens://guide/tour-ready";
/** Desktop tours: "where is this anchor?" Payload: { anchor, ts }. */
export const TOUR_LOCATE = "lens://guide/tour-locate";
/** Desktop tours: the answer, in physical screen pixels. Payload: TourRect. */
export const TOUR_RECT = "lens://guide/tour-rect";
/** The surface that plays desktop tours. */
export const DESKTOP = "desktop";

export interface TourRect {
  anchor: string;
  ts: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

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

/** Whether a window showing `windowSurface` plays tours meant for `tourSurface`. Pure (tested). */
export function playsTour(windowSurface: string, tourSurface: string): boolean {
  return windowSurface === tourSurface || (windowSurface === "tour" && tourSurface === DESKTOP);
}

/** A rectangle in physical screen pixels, as CSS pixels inside a window whose page starts at
 *  `origin` (physical) with this device-pixel ratio. Pure (tested). */
export function toLocalBox(r: Pick<TourRect, "x" | "y" | "w" | "h">, origin: { x: number; y: number }, dpr: number): { top: number; left: number; width: number; height: number } {
  const d = dpr > 0 ? dpr : 1;
  return { left: (r.x - origin.x) / d, top: (r.y - origin.y) / d, width: r.w / d, height: r.h / d };
}

/** Waits until the window for `surface` says it's listening (it may be building), up to `ms`. */
function whenReady(surface: string, ms = 6000): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    let un: (() => void) | null = null;
    let timer = 0;
    const finish = () => {
      if (done) return;
      done = true;
      clearInterval(timer);
      un?.();
      resolve();
    };
    const onReady = (p: { surface?: string } | undefined) => p?.surface === surface && finish();
    const local = (e: Event) => onReady((e as CustomEvent<{ surface: string }>).detail);
    window.addEventListener(TOUR_READY, local);
    listen<{ surface: string }>(TOUR_READY, (e) => onReady(e.payload))
      .then((u) => (done ? u() : (un = u)))
      .catch(quiet);
    const ping = () => {
      void emit(TOUR_PING, { surface }).catch(quiet);
      window.dispatchEvent(new CustomEvent(TOUR_PING, { detail: { surface } }));
    };
    ping();
    timer = window.setInterval(ping, 150);
    window.setTimeout(() => {
      window.removeEventListener(TOUR_READY, local);
      finish();
    }, ms);
  });
}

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

/** Opens the tour's window, waits until it's listening, then starts at step 1. */
export async function startTour(lesson: Lesson): Promise<void> {
  const state = tourFromLesson(lesson);
  if (!state) return;
  try {
    if (state.surface === DESKTOP) await invoke("tour_show");
    else await invoke("open_surface", { label: state.surface });
  } catch {
    /* already open, or the parity harness */
  }
  await whenReady(state.surface);
  broadcast({ ...state, ts: Date.now() });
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

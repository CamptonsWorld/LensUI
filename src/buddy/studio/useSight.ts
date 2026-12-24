// Lens Buddy studio: copying the person, and being taught a move (docs/plans/buddy-copies-you.md).
// This is the whole of it from the press to the last frame: Lens Core's yes, the camera, what is said
// meanwhile, the count before a lesson and the lesson. The camera itself is sight.ts, and what makes a
// pose out of a person is mirror.ts. While the camera is on the Buddy always shows it: it copies, or
// it looks for someone to copy.
import { useCallback, useEffect, useRef, useState } from "react";
import type { BuddyEngine } from "../engine";
import { Mirror } from "../mirror";
import { NO_SIGHT, SenseError, type SensePort, SightError, WHY_OFF } from "../sense";
import type { Look, OpenSight } from "../sight";
import { Lesson, TAUGHT_SECONDS, type TaughtMove } from "../taught";
import { noDelta, type PoseDelta } from "../types";

/** It turns itself off after this long of nobody in view. */
export const ALONE_S = 120;
/** Someone who steps out for a moment is still being copied. */
const LOST_S = 1.5;
/** 3, 2, 1. */
export const COUNT_S = 3;
/** Why it is off is on show for this long. */
const WHY_MS = 20_000;
/** Until it sees someone it leans in and looks straight out. */
const LOOKING: PoseDelta = { ...noDelta(), lean: 0.09, wide: 0.05, look: { x: 0, y: 0.05 }, lookWeight: 0.7 };

export type SightPhase = "off" | "starting" | "looking" | "copying";
/** A move being taught: it waits for someone, counts them in, watches, and then it wants a name. */
export type LessonNow =
  | { at: "wait"; name: string }
  | { at: "count" | "show"; name: string; left: number }
  | { at: "name"; name: string; move: TaughtMove };

export interface Sight {
  phase: SightPhase;
  /** Why it is off, when it isn't because the person turned it off. */
  why: string;
  lesson: LessonNow | null;
  copy: (on: boolean) => void;
  /** Watches a move. `name` is what the person has called it already, or "". */
  teach: (name?: string) => void;
  /** The lesson is over: the move is kept, or it isn't. */
  over: () => void;
}

interface Run {
  stop: AbortController;
  mirror: Mirror;
  /** Nobody in view for this long. */
  alone: number;
  /** Only a lesson asked for it, so it goes when that is over. */
  forLesson: boolean;
}
interface Watching {
  at: "wait" | "count" | "show";
  t: number;
  name: string;
  lesson: Lesson;
}

const newRun = (forLesson: boolean): Run => ({ stop: new AbortController(), mirror: new Mirror(), alone: 0, forLesson });

const whyOf = (e: unknown): string =>
  e instanceof SightError ? NO_SIGHT[e.why] : e instanceof SenseError && e.why ? WHY_OFF[e.why] : NO_SIGHT.taken;

/** `open` is left out where there is no camera to be had: the website, the preview. */
export function useSight(engine: BuddyEngine, open?: OpenSight, sense?: SensePort): Sight | null {
  const [phase, setPhase] = useState<SightPhase>("off");
  const [why, setWhy] = useState("");
  const [lesson, setLesson] = useState<LessonNow | null>(null);
  const run = useRef<Run | null>(null);
  const watching = useRef<Watching | null>(null);

  const stop = useCallback(
    (because = "") => {
      const was = run.current;
      if (!was) return;
      run.current = null;
      watching.current = null;
      was.stop.abort();
      sense?.off("camera");
      engine.mirror(null);
      setPhase("off");
      setWhy(because);
      // A move it has seen the whole of can still be kept.
      setLesson((l) => (l?.at === "name" ? l : null));
    },
    [engine, sense],
  );

  const start = useCallback(
    (forLesson: boolean) => {
      if (!open) return;
      if (run.current) {
        run.current.forLesson &&= forLesson;
        return;
      }
      const mine = (run.current = newRun(forLesson));
      const live = () => run.current === mine;
      setWhy("");
      setPhase("starting");
      // Asked for something, a sleeping Buddy wakes.
      if (engine.asleep) engine.perform("hello");

      const watch = (d: PoseDelta | null, dt: number) => {
        const w = watching.current;
        if (!w) return;
        if (w.at === "wait") {
          if (!d) return;
          Object.assign(w, { at: "count", t: 0 });
          setLesson({ at: "count", name: w.name, left: COUNT_S });
          return;
        }
        const whole = w.at === "count" ? COUNT_S : TAUGHT_SECONDS;
        const before = Math.ceil(whole - w.t);
        w.t += dt;
        const left = Math.ceil(whole - w.t);
        if (w.at === "show" ? w.lesson.add(d, dt) : left <= 0) {
          if (w.at === "count") {
            Object.assign(w, { at: "show", t: 0 });
            setLesson({ at: "show", name: w.name, left: TAUGHT_SECONDS });
            return;
          }
          watching.current = null;
          const move = { id: Date.now().toString(36), name: w.name, frames: w.lesson.frames() };
          setLesson({ at: "name", name: w.name, move });
          engine.perform(move);
        } else if (left !== before && left > 0) setLesson({ at: w.at, name: w.name, left });
      };
      const see = (look: Look) => {
        if (!live()) return;
        if (engine.asleep) return stop(NO_SIGHT.asleep);
        const dt = Math.min(Math.max(0, look.dt), 0.5);
        const copy = mine.mirror.see(dt, look);
        mine.alone = copy ? 0 : mine.alone + dt;
        if (mine.alone > ALONE_S) return stop(NO_SIGHT.alone);
        setPhase(copy ? "copying" : mine.alone > LOST_S ? "looking" : (p) => (p === "starting" ? "looking" : p));
        watch(copy?.delta ?? null, dt);
        engine.mirror(copy?.delta ?? LOOKING, copy?.face ?? false);
      };
      void (sense?.on("camera") ?? Promise.resolve())
        .then(() => (live() ? open({ see, lost: (why) => live() && stop(NO_SIGHT[why]), signal: mine.stop.signal }) : undefined))
        .then(() => live() && setPhase((p) => (p === "starting" ? "looking" : p)))
        .catch((e: unknown) => live() && stop(whyOf(e)));
    },
    [engine, open, sense, stop],
  );

  const copy = useCallback((on: boolean) => (on ? start(false) : stop()), [start, stop]);
  const teach = useCallback(
    (name = "") => {
      watching.current = { at: "wait", t: 0, name, lesson: new Lesson() };
      setLesson({ at: "wait", name });
      start(true);
    },
    [start],
  );
  const over = useCallback(() => {
    watching.current = null;
    setLesson(null);
    if (run.current?.forLesson) stop();
  }, [stop]);

  useEffect(() => {
    if (!why) return;
    const t = window.setTimeout(() => setWhy(""), WHY_MS);
    return () => window.clearTimeout(t);
  }, [why]);
  // Out of sight, in a call or a game, Lens ends it, and it says why.
  useEffect(() => sense?.ended((because) => stop(WHY_OFF[because])), [sense, stop]);
  useEffect(() => () => stop(), [stop]);

  return open ? { phase, why, lesson, copy, teach, over } : null;
}

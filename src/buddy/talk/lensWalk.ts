// Lens Buddy: the Guide's lessons and tours, for a talk inside Lens (walk.ts). The steps, the ring and
// the record of what is done are all the Guide's own, so its page in Settings shows the same.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { logFail, quiet } from "../../failsafe/calls";
import { safeEvaluate } from "../../guide/conditions";
import { GUIDE_EVENTS, showMe, unmark, type WalkKeyed } from "../../guide/coach";
import { followLesson } from "../../guide/lessonEvents";
import { currentStep, loadProgress, markStep, skipStep, updateProgress } from "../../guide/progress";
import { withTourSeen } from "../../guide/tour";
import type { GuideState, Lesson } from "../../guide/types";
import type { LensConfig } from "../../types/lens";
import type { WalkPort } from "./ports";
import { inOrder, lessonAfter, lessonOn, outOf, walkOf } from "./walk";

const lessons = async (): Promise<readonly Lesson[]> => (await import("../../guide/indexData")).GUIDE_INDEX.lessons;
const config = () => invoke<LensConfig>("get_config");
const NOTHING: Pick<GuideState, "ui"> = { ui: {} };

/** Its words are over the head of the Buddy on the desktop, always in sight. The studio can be behind the window with the ring. */
const inSight = (): boolean => getCurrentWindow().label === "deskbuddy";

let marks = 0;

export const lensWalk: WalkPort = {
  find: async (about) => {
    const all = await lessons();
    const lesson = lessonOn(all, about);
    if (!lesson) return null;
    const done = await loadProgress();
    const at = lesson.tour || done.completed.includes(lesson.id) ? 0 : lesson.steps.findIndex((s) => s.n === currentStep(done, lesson));
    const missing = lesson.requires && !safeEvaluate(lesson.requires, { ...NOTHING, config: await config().catch(quiet), events: new Set() });
    return {
      walk: walkOf(lesson),
      at: Math.max(0, at),
      next: lessonAfter(all, lesson.id)?.title ?? null,
      blocked: missing ? lesson.requiresNote ?? "That lesson needs something this version of Lens doesn't have." : "",
    };
  },
  names: async () => inOrder(await lessons()).filter((l) => !l.tour).map((l) => l.title),
  mark: (walk, at, keyed) => {
    const id = `${getCurrentWindow().label}-${++marks}`;
    const { place, opens, text } = walk.steps[at];
    // The last step's ring goes whether or not this one has a place of its own.
    const failed = logFail("Lens Buddy", "mark the place");
    if (!place || !opens) unmark().catch(failed);
    else {
      const keys = inSight() ? {} : { out: outOf(walk) };
      showMe(place.target, inSight() ? "" : text.replace(/\s+/g, " "), place.title, { id, at, of: walk.steps.length, ...keys }).catch(failed);
    }
    const heard = listen<WalkKeyed>(GUIDE_EVENTS.walk, ({ payload: p }) => p.id === id && keyed(p.key));
    heard.catch(logFail("Lens Buddy", "follow the keys beside the ring"));
    return () => {
      heard.then((off) => off(), quiet);
      unmark().catch(failed);
    };
  },
  show: ({ place }) => (place ? showMe(place.target, "", place.title) : Promise.resolve()),
  until: (check, done) => {
    // It opens the place itself, so a step that only asks to be there has nothing to wait for.
    if (/\bui\./.test(check)) return () => undefined;
    const events = new Set<string>();
    let now: LensConfig | null = null;
    let offs: (() => void)[] = [];
    const end = () => {
      const stop = offs;
      offs = [];
      for (const off of stop) off();
    };
    const passes = () => safeEvaluate(check, { ...NOTHING, config: now, events });
    const look = () => {
      if (!offs.length || !now || !passes()) return;
      end();
      done();
    };
    const changes = listen<LensConfig>("lens://config-updated", ({ payload }) => {
      now = now && payload;
      look();
    });
    offs = [
      () => void changes.then((off) => off(), quiet),
      followLesson((name) => {
        events.add(name);
        look();
      }),
    ];
    config().then((c) => {
      now = c;
      // It was like that before they came to it: nothing to wait for.
      if (passes()) end();
    }, logFail("Lens Buddy", "see how Lens is set"));
    return end;
  },
  record: (walk, at, did) => {
    void lessons()
      .then((all) => {
        const lesson = all.find((l) => l.id === walk.id);
        const step = walk.steps[at];
        if (lesson && step) return updateProgress((p) => (lesson.tour ? withTourSeen(p, lesson.id) : did ? markStep(p, lesson, step.n) : skipStep(p, lesson, step.n)));
      })
      .catch(logFail("Lens Buddy", "remember how far you got"));
  },
};

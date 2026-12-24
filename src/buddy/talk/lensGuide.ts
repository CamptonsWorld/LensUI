// Lens Buddy: Lens's own Guide, for a talk inside Lens. Its index is large, so it is loaded the first
// time a question needs it. "Show me" is the Guide's own: it opens the place and puts a ring around it.
import { openGuide, showMe } from "../../guide/coach";
import { startTour } from "../../guide/tour";
import { lookUp, notesFor, placeNamed } from "./guide";
import type { GuidePort } from "./ports";

const index = async () => (await import("../../guide/indexData")).GUIDE_INDEX;

export const lensGuide: GuidePort = {
  look: async (asked, acts) => {
    const all = await index();
    return { found: lookUp(all, asked, acts), notes: notesFor(all, asked) };
  },
  place: async (id) => placeNamed(await index(), id),
  show: async ({ target, title, note }) => {
    if (target.surface !== "lesson") return showMe(target, note, title);
    // A tour plays where it is about. Any other lesson is read in the Guide, in Settings.
    const tour = (await index()).lessons.find((l) => l.id === target.lesson && l.tour);
    return tour ? startTour(tour) : openGuide({ lesson: target.lesson });
  },
};

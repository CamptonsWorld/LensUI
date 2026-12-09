// The Guide leaves out features that are built but not shipped yet (src/features.ts), so search,
// Lens Magic's offline answers and tips never point at something people can't open.
import { PETS_ON } from "../features";
import type { GuideEntry, GuideIndex } from "./types";

/** Lens Pets: its Settings page, its feature card and its two docs. */
const PET_SOURCES = new Set(["docs/PETS.md", "docs/pet.md"]);

export function isPetEntry(e: GuideEntry): boolean {
  return e.target?.tab === "pets" || e.id === "feature.pets" || PET_SOURCES.has(e.source);
}

/** The index as people may see it in this build. */
export function withoutHidden(index: GuideIndex, petsOn: boolean = PETS_ON): GuideIndex {
  if (petsOn) return index;
  return {
    ...index,
    tabs: index.tabs.filter((t) => t.id !== "pets"),
    entries: index.entries.filter((e) => !isPetEntry(e)),
    lessons: index.lessons.filter((l) => !JSON.stringify(l).includes('"tab":"pets"')),
  };
}

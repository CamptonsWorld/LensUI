// The Guide leaves out features that are built but not shipped yet (src/features.ts), so search,
// Lens Magic's offline answers and tips never point at something people can't open.
import { ARCADE_ON, BUDDY_ON, COMMUNITY_ON, PC_CONTROL_ON, PETS_ON } from "../features";
import type { GuideEntry, GuideIndex, Lesson } from "./types";

/** What tells whose an entry is. */
type Known = Pick<GuideEntry, "id" | "title" | "target"> & { source?: string };

/** Lens Pets: its Settings page, its feature card and its two docs. */
const PET_SOURCES = new Set(["docs/PETS.md", "docs/pet.md"]);

export function isPetEntry(e: Known): boolean {
  return e.target?.tab === "pets" || e.id === "feature.pets" || (!!e.source && PET_SOURCES.has(e.source));
}

/**
 * Lens Buddy (docs/plans/lens-buddy.md). Its Settings page never reaches the index while it is
 * hidden (guide/features.json, `internal.tabs`), so this only has to catch what a doc says about
 * it (today, its credit in the third-party notices) and the sentences only a Buddy understands.
 */
export function isBuddyEntry(e: Known): boolean {
  return e.target?.tab === "buddy" || e.id === "feature.buddy" || /^command\.[a-z]+_buddy$/.test(e.id) || /\bLens Buddy\b/.test(e.title);
}

/** Lens working in other apps (docs/plans/fast-pc-control.md): its feature card. */
export function isPcControlEntry(e: Known): boolean {
  return e.id === "feature.pc-control";
}

/** Lens Arcade: its feature card, its Settings section and its part of docs/MOBILE.md. */
export function isArcadeEntry(e: Known): boolean {
  return (
    e.id === "feature.arcade" ||
    e.target?.section === "arcade" ||
    e.target?.anchor === "mobile.arcade" ||
    (e.target?.heading ?? "").toLowerCase().includes("arcade")
  );
}

/** Lens Forum (docs/plans/lens-forum.md, "Release gate"): its feature card, its doc, and the docs of
 *  what waits for the same server: the Lens ID, the server itself and chat with people. */
const COMMUNITY_SOURCES = new Set(["docs/FORUM.md", "docs/LENS_ID.md", "docs/LENS_SERVER.md", "docs/CHAT_PEOPLE.md"]);

export function isCommunityEntry(e: Known): boolean {
  return e.id === "feature.forum" || (!!e.source && COMMUNITY_SOURCES.has(e.source));
}

/** About something this build has and doesn't show. */
export const isHiddenEntry = (e: Known): boolean =>
  (!PETS_ON && isPetEntry(e)) || (!BUDDY_ON && isBuddyEntry(e)) || (!PC_CONTROL_ON && isPcControlEntry(e)) || (!ARCADE_ON && isArcadeEntry(e)) || (!COMMUNITY_ON && isCommunityEntry(e));

/** Sentences about the Arcade inside text that is otherwise about something still shown, as
 *  they read without it. Exact phrases from the docs and lessons; guideHidden tests check each one
 *  still matches, so a reworded doc fails a test instead of leaking the Arcade. */
export const ARCADE_PHRASES: readonly (readonly [string, string])[] = [
  [", answer your agents, and play the Arcade.", ", and answer your agents."],
  [", Media is a remote for music and slides, and Play is a game controller.", ", and Media is a remote for music and slides."],
  [" and a game controller for the Lens Arcade", ""],
  [" Camera gestures, which work with the Arcade too, are in GESTURES.", " Camera gestures are in GESTURES."],
  ["In the Lens Arcade, and in Practice,", "In Practice,"],
  ["Only in games : only in the Lens Arcade and Practice.", "Only in Practice : only in Practice."],
];

export function withoutArcadeText(text: string): string {
  let out = text;
  for (const [from, to] of ARCADE_PHRASES) out = out.split(from).join(to);
  return out;
}

/** A lesson without its Arcade step (the step that opens or checks it), renumbered. */
function lessonWithoutArcade(l: Lesson): Lesson {
  const steps = l.steps
    .filter((s) => !/arcade/i.test(`${s.show ?? ""} ${s.check ?? ""} ${s.anchor ?? ""} ${s.target?.label ?? ""}`))
    .map((s, i) => ({ ...s, n: i + 1, text: withoutArcadeText(s.text) }));
  return { ...l, summary: withoutArcadeText(l.summary), steps };
}

/** The index as people may see it in this build. */
export function withoutHidden(index: GuideIndex, petsOn: boolean = PETS_ON, arcadeOn: boolean = ARCADE_ON, buddyOn: boolean = BUDDY_ON, pcOn: boolean = PC_CONTROL_ON, communityOn: boolean = COMMUNITY_ON): GuideIndex {
  let out = index;
  if (!pcOn) out = { ...out, entries: out.entries.filter((e) => !isPcControlEntry(e)) };
  if (!communityOn) out = { ...out, entries: out.entries.filter((e) => !isCommunityEntry(e)) };
  if (!buddyOn) {
    out = {
      ...out,
      tabs: out.tabs.filter((t) => t.id !== "buddy"),
      entries: out.entries.filter((e) => !isBuddyEntry(e)),
      lessons: out.lessons.filter((l) => !JSON.stringify(l).includes('"tab":"buddy"')),
    };
  }
  if (!petsOn) {
    out = {
      ...out,
      tabs: out.tabs.filter((t) => t.id !== "pets"),
      entries: out.entries.filter((e) => !isPetEntry(e)),
      lessons: out.lessons.filter((l) => !JSON.stringify(l).includes('"tab":"pets"')),
    };
  }
  if (!arcadeOn) {
    out = {
      ...out,
      entries: out.entries.filter((e) => !isArcadeEntry(e)).map((e) => ({ ...e, title: withoutArcadeText(e.title), text: withoutArcadeText(e.text) })),
      lessons: out.lessons.map(lessonWithoutArcade),
    };
  }
  return out;
}

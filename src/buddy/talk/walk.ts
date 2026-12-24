// Lens Buddy: taking someone through a lesson of Lens's own Guide, one step at a time. "Show me
// around" is the tour of the desktop, and "teach me voice control" is that lesson. It says the step,
// the Guide's ring goes round the thing, and it waits for Next. The steps are the Guide's own
// (guide/*.md), so there is one copy of what Lens teaches, and the Guide shows how far you got.
// Pure: what was said and the Guide's lessons in, a walk and its words out.
import { tokenize } from "../../guide/search";
import type { GuideTarget, Lesson, LessonStep } from "../../guide/types";
import type { ShowPlace } from "./guide";
import type { Offer } from "./machine";

export interface WalkStep {
  /** Its number in the lesson. */
  n: number;
  title: string;
  text: string;
  place: ShowPlace | null;
  /** Opened and marked when it is its turn. A box that takes the keyboard waits until it is asked for. */
  opens: boolean;
  /** How the Guide can tell that the person has done it, or "". */
  check: string;
  /** What is said then, or "". */
  done: string;
}

export interface Walk {
  id: string;
  title: string;
  /** What it is a tour of ("desktop", "settings"), or null for a lesson with things to do. */
  tour: string | null;
  steps: readonly WalkStep[];
}

/** One that was found, and where to begin. */
export interface WalkFound {
  walk: Walk;
  at: number;
  /** The lesson after it, by name. */
  next: string | null;
  /** Why it can't be done here, in one line. "" when it can. */
  blocked: string;
}

/** What someone asked to be taken through ("" is the desktop), or everything there is. */
export type WalkAsked = { about: string } | "all";

const tidy = (say: string): string =>
  say
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?]+$/, "")
    .replace(/^(?:(?:hey|hi|ok|okay|so|and|well|please|now)[, ]+|(?:can|could|would|will) you (?:please )?)+/, "")
    .replace(/,? (?:please|now|again)$/, "");

const THE = "(?:(?:the|my|your|this) )?";
const AROUND = new RegExp(`^(?:show|take|walk|guide) me (?:a)?round(?: ${THE}(.+))?$`);
const TOUR = new RegExp(
  `^(?:(?:give me|take me on|take|i(?:'d like| want)|can i (?:have|get)|start|play|begin|do|let'?s (?:have|do|take)) )?(?:(?:a|the|your|that|another) )?(?:(?:quick|short|little|guided|full) )?tour(?: (?:of|a?round|through) ${THE}(.+))?$`,
);
const NEW = /^(?:i(?:'m| am) new(?: here| to (?:lens|this))?|where (?:do|should) i (?:start|begin)|how do i (?:get started|start|begin)|(?:get|getting)(?: me)? started|show me the ropes|what(?:'s| is) all this)$/;
const TEACH = new RegExp(
  `^(?:teach me|(?:walk|take|talk|guide) me through|go through|coach me (?:on|in|through)|(?:i want to|i'd like to|help me) learn|(?:(?:give me|start|play|open|do) )?(?:(?:a|the|that) )?lesson (?:on|about|in|for)) (?:(?:about|how to use) )?${THE}(.+)$`,
);
const LESSON = new RegExp(`^(?:start|play|open|do|take|give me) ${THE}(.+?) lesson$`);
const ALL =
  /^(?:what (?:else )?can (?:you teach me|i learn)(?: about(?: lens)?| here)?|what (?:lessons|tours) (?:are there|do you have|have you got)|(?:(?:show|list|give|tell)(?: me)? )?(?:(?:the|your|all|all the|all your) )?(?:lessons|tours)|teach me(?: something(?: new| else)?| lens)?)$/;
/** All of these are the desktop. */
const HERE = /^(?:lens(?: ui| desktop)?|here|place|desktop|pc|computer|laptop|screen|everything|it|this|ropes)$/;

/** Someone wants to be shown around, or taught something. Whether there is a lesson on it comes later. */
export function walkAsked(say: string): WalkAsked | null {
  const s = tidy(say);
  if (ALL.test(s)) return "all";
  if (NEW.test(s)) return { about: "" };
  const m = AROUND.exec(s) ?? TOUR.exec(s) ?? TEACH.exec(s) ?? LESSON.exec(s);
  if (!m) return null;
  const about = (m[1] ?? "").trim();
  // "Teach me how to hide the Dock" is a question, and the Guide has the answer to that one.
  if (/^(?:how|where|what|why|when) /.test(about)) return null;
  return { about: HERE.test(about) ? "" : about };
}

/** A lesson's name without the list some of them end with: "Make it yours". */
export const shortName = (title: string): string => title.split(":")[0].trim();
const plain = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** At least this much of a lesson's name has to be in what was asked for. */
const NAMED = 0.3;

/** The lesson on something, or null when there isn't one. */
export function lessonOn(lessons: readonly Lesson[], about: string): Lesson | null {
  if (!about) return lessons.find((l) => l.tour === "desktop") ?? null;
  const exact = lessons.find((l) => [shortName(l.title), l.title, l.id].some((name) => plain(name) === plain(about)));
  if (exact) return exact;
  const want = [...new Set(tokenize(about))];
  if (!want.length) return null;
  let best: { lesson: Lesson; share: number } | null = null;
  const mentions: Lesson[] = [];
  for (const lesson of lessons) {
    const name = new Set(tokenize(shortName(lesson.title)));
    const all = new Set([...name, ...tokenize(`${lesson.title} ${lesson.summary}`)]);
    if (!want.every((w) => all.has(w))) continue;
    const share = want.filter((w) => name.has(w)).length / Math.max(1, name.size);
    if (share >= NAMED && share > (best?.share ?? 0)) best = { lesson, share };
    mentions.push(lesson);
  }
  // Named in none, it is still the one when no other lesson has it.
  return best?.lesson ?? (mentions.length === 1 ? mentions[0] : null);
}

const SURFACES: readonly GuideTarget["surface"][] = ["settings", "dock", "topbar", "dashboard", "command", "mini", "palette"];
/** These can be opened while someone is talking. The rest take the keyboard, so they wait to be asked for. */
const OPENS: readonly GuideTarget["surface"][] = ["settings", "dock", "topbar", "dashboard"];

/** Where a step is. A tour's steps have only an anchor, which begins with the window it is in. */
function targetOf({ target, anchor }: LessonStep): GuideTarget | null {
  const surface = target?.surface ?? SURFACES.find((s) => anchor?.split(".")[0] === s);
  if (!surface || !SURFACES.includes(surface)) return null;
  return { ...target, surface, ...(anchor ? { anchor } : {}) };
}

export function walkOf(lesson: Lesson): Walk {
  return {
    id: lesson.id,
    title: lesson.title,
    tour: lesson.tour ?? null,
    steps: lesson.steps.map((s) => {
      const target = targetOf(s);
      return {
        n: s.n, title: s.title, text: s.text,
        place: target && { target, title: s.title, note: "" },
        opens: !!target && OPENS.includes(target.surface),
        check: s.check ?? "", done: s.success ?? "",
      };
    }),
  };
}

/** What a walk's way out is called, in the bubble and beside the ring. */
export const outOf = (walk: Pick<Walk, "tour">): string => (walk.tour ? "Skip tour" : "Skip lesson");

/** The lessons in the order the Guide has them, after the tours. */
export const inOrder = (lessons: readonly Lesson[]): Lesson[] => [...lessons].sort((a, b) => Number(!a.tour) - Number(!b.tour) || a.order - b.order);

/** The lesson after this one. A tour has none: what comes after it is for the person to choose. */
export function lessonAfter(lessons: readonly Lesson[], id: string): Lesson | null {
  const all = inOrder(lessons).filter((l) => !l.tour);
  const at = all.findIndex((l) => l.id === id);
  return at < 0 ? null : all[at + 1] ?? null;
}

const ended = (s: string): string => (/[.!?]$/.test(s) ? s : `${s}.`);

/** What it says at a step. `first`: they have only just begun, so it says what this is. */
export function stepLine(walk: Walk, at: number, first = false): string {
  const { title, text } = walk.steps[at];
  const all = walk.steps.length;
  const name = shortName(walk.title);
  const intro = !first ? "" : at ? `${name}, from step ${at + 1} of ${all}. ` : `${name}, in ${all} ${walk.tour ? "stops" : "steps"}. `;
  return `${intro}${ended(title)} ${text}`;
}

/** The person has done what the step asks. They may still be at it, so it never goes on by itself. */
export const didLine = (step: WalkStep): string => `${ended(step.done || "That's it")} Say "next" when you're ready.`;

/** Said after the last step, with what could come next. */
export function endLine({ walk, next }: WalkFound): { text: string; offer: Offer | null } {
  if (walk.tour === "desktop") {
    return { text: "That's your desktop. There's a tour of Settings too.", offer: { say: "show me around Settings", line: "Take the tour of Settings", label: "Tour Settings" } };
  }
  if (walk.tour) return { text: "That's Settings. I can teach you more.", offer: { say: "what can you teach me", line: "Hear what there is", label: "What else?" } };
  if (!next) return { text: "That's all of it.", offer: null };
  const name = shortName(next);
  return { text: `That's all of it. Next there's "${name}".`, offer: { say: `teach me ${name}`, line: `Go on to ${name}`, label: "Next lesson" } };
}

/** Said when it is left half way. */
export const LEFT_LINE = 'We can leave it there. Say "go on" and I\'ll pick it up again.';

/** All it can teach, in one breath. */
export function allLine(names: readonly string[]): string {
  if (!names.length) return "The Guide has no lessons in it yet.";
  return `Say "show me around" for your desktop, or "teach me" and one of these: ${names.map(shortName).join(", ")}.`;
}

const NEXT =
  /^(?:next|(?:the )?next (?:one|step|stop)|what(?:'s| is) next|and (?:then|next|now)|then(?: what)?|go (?:on|ahead)|carry on|continue|keep going|move on|on we go|ok|okay|right|got it|i (?:see|got (?:it|that)|get it|did(?: it| that)?|have|have done(?: it| that)?)|i've (?:done|got)(?: it| that)?|done|all done|did it|that's done|ready|i'm ready|yes|yep|yeah|sure|skip(?: (?:this|that|it))?(?: (?:one|step|stop))?)$/;
const BACK = /^(?:back|go back|previous|(?:the )?(?:previous|last) (?:one|step|stop)|the one before|(?:back )?one (?:step )?back|step back)$/;
const END =
  /^(?:(?:stop|end|skip|quit|leave|finish|cancel|close|exit) (?:the |this |that )?(?:tour|lesson)|(?:that's )?enough(?: for (?:now|today))?|that's (?:all|it)(?: for (?:now|today))?|no more|not(?: now)?|(?:maybe )?later|skip (?:the rest|(?:all )?of it)|let's (?:stop|leave it)(?: there| here)?|stop (?:there|here))$/;
const RESUME =
  /^(?:go on|carry on|continue|keep going|resume|where were we|pick (?:it|that) up(?: again)?|(?:go on|carry on|continue|resume)(?: with)? (?:the|that|our|this) (?:tour|lesson))$/;

/** A word about the walk itself, while one is under way (`on`), or put down for now. */
export function walkWord(say: string, on: boolean): "next" | "back" | "end" | "resume" | null {
  const s = tidy(say);
  if (!on) return RESUME.test(s) ? "resume" : null;
  return NEXT.test(s) ? "next" : BACK.test(s) ? "back" : END.test(s) ? "end" : null;
}

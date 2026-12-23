// Lens Buddy: "how do I…", "where is…" and "what is…" about Lens, answered from Lens's own Guide
// (src/guide) with no AI, and "show me", which opens the place and marks it. It answers by itself
// only when it is sure: every word that matters in the question is in the entry, and at least one is
// in its name. Anything less goes to the brain, along with what the Guide has on it. Pure: a
// question and the Guide's index in, words and a place out.
import { searchFor, tokenize } from "../../guide/search";
import type { GuideEntry, GuideIndex, GuideKind, GuideTarget } from "../../guide/types";

export interface HowAsked {
  kind: "how" | "where" | "what";
  /** What it is about, with the question words gone: "hide the Dock". */
  about: string;
  /** They asked to be shown, not told. */
  show: boolean;
}

/** Where "Show me" goes, and the words beside the ring it draws there. */
export interface ShowPlace {
  target: GuideTarget;
  title: string;
  note: string;
}

export interface GuideFound {
  text: string;
  show: ShowPlace | null;
  /** Good enough to say with no AI. Not sure, it is only the closest thing there is. */
  sure: boolean;
  /** Something Lens does when it is told to, with no place to show. */
  command: boolean;
}

/** What the Guide has on a question, numbered, for a brain to answer from. */
export interface GuideNotes {
  text: string;
  places: readonly (ShowPlace | null)[];
}

const LEAD = /^(?:(?:hey|hi|ok|okay|so|and|well|please|lens|buddy)[, ]+|(?:can|could|would|will) you (?:please )?(?=show|tell|teach|explain|point|walk)|do you know |i(?:'d like| want) to know )+/i;
const SHOW = /^(?:show me|teach me|walk me through|take me on|give me(?= a tour)|point (?:to|at)|point me (?:to|at))\s+/i;
const TELL = /^(?:tell me|explain)\s+(?=how|where|what)/i;

const FORMS: readonly [RegExp, HowAsked["kind"]][] = [
  [/^how (?:does|do) (?:the |my )?(.+?) work$/i, "what"],
  [/^how (?:do|can|could|would|should|might) (?:i|you|we) (.+)$/i, "how"],
  [/^how (?:to|i can|you) (.+)$/i, "how"],
  [/^where(?:'s| is| are| do i find| can i find| would i find| to find| do i get| do i| can i) (.+)$/i, "where"],
  [/^where (.+?) (?:is|are|lives?|goes)$/i, "where"],
  [/^what(?:'s| is| are| does| do) (.+?)(?: do| for| mean)?$/i, "what"],
  [/^(?:tell me about|explain|describe) (.+)$/i, "what"],
  [/^(?:is there (?:a|any) way to|is it possible to|can i|could i|am i able to) (.+)$/i, "how"],
  [/^(?:a |the )?(tour(?: of .+)?)$/i, "what"],
];

/** Whether someone asked how something works, where it is or what it is. Which thing it is comes later. */
export function asksHow(say: string): HowAsked | null {
  let s = say.replace(/’/g, "'").replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "").replace(/ (?:please|again|in lens|on lens|with lens)$/i, "").replace(LEAD, "");
  const pointed = /^point\b/i.test(s);
  const show = SHOW.test(s);
  s = s.replace(SHOW, "").replace(TELL, "");
  for (const [form, kind] of FORMS) {
    const about = form.exec(s)?.[1]?.trim();
    if (about) return { kind, about, show };
  }
  // "Point at the Dock." A bare "show me the theme settings" is a command Lens already has.
  return pointed && s ? { kind: "where", about: s, show } : null;
}

/** What can be an answer. Docs and bare key names only ground a brain. */
const KINDS: readonly GuideKind[] = ["feature", "setting", "card", "tab", "lesson", "command", "pack", "dock-style"];
/** Surfaces "Show me" can open and mark. */
const SHOWN: readonly GuideTarget["surface"][] = ["settings", "command", "palette", "guide", "topbar", "dock", "lesson"];
const LINE_MAX = 230;

/** Words that carry a question along without saying what it is about: "take a screenshot". */
const LIGHT = new Set(["take", "find", "work", "old", "new", "own", "add", "something", "anything", "thing", "stuff"]);

/** Every word an entry answers to. One with no line of its own ("Icon size") goes by the page it is on. */
const wordsIn = (e: GuideEntry): Set<string> => new Set(tokenize(`${e.title} ${e.text || e.path.join(" ")} ${(e.examples ?? []).join(" ")}`));

/** The words of a question that have to be answered. */
function askedFor(about: string): string[] {
  const all = [...new Set(tokenize(about))];
  const heavy = all.filter((w) => !LIGHT.has(w));
  return heavy.length ? heavy : all;
}

/** What a sentence of an entry is for finding it by, not for reading: old names, and which list it is in. */
const TAIL = /^(?:Called .+ before Lens|A dock style\.|Theme pack \()/;

/** The first sentence or two of an entry, without the lists of labels some of them end with. */
export function leadOf(e: Pick<GuideEntry, "text" | "kind" | "title">, max = LINE_MAX): string {
  const out: string[] = [];
  for (const part of e.text.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+(?=[A-Z“"])/)) {
    // A card's line runs on into its labels: "Keyboard shortcuts. Shortcuts."
    const label = e.kind === "card" && (part.split(" ").length < 3 || part.replace(/\.$/, "") === e.title);
    if (part.includes(" · ") || label || TAIL.test(part) || out.length === (e.kind === "lesson" ? 1 : 3)) break;
    if (out.length && out.join(" ").length + part.length + 1 > max) break;
    out.push(part);
  }
  return out.join(" ").trim();
}

/** The place without the thing itself at its end: "Settings › Appearance". */
function placeOf(e: GuideEntry): string {
  const path = e.path.length > 1 && e.path[e.path.length - 1].toLowerCase() === e.title.toLowerCase() ? e.path.slice(0, -1) : e.path;
  return path.join(" › ");
}

/** A Settings page named in an entry's own words, for one that points at a document instead. */
function namedPlace(index: GuideIndex, text: string): GuideTarget | null {
  const at = /Settings › ([^›.:,;(]+?)(?: › ([^›.:,;(]+?))?(?=[.:,;(]|$| or | next )/.exec(text);
  const tab = at && index.tabs.find((t) => t.label.toLowerCase() === at[1].trim().toLowerCase());
  return tab ? { surface: "settings", tab: tab.id, ...(at[2] ? { label: at[2].trim() } : {}) } : null;
}

/** What to say for a plain command: an example from the Guide, one that says more than "volume" where there is one. */
function sayFor(e: GuideEntry): string {
  const all = e.examples ?? [];
  return (all.find((x) => x.includes(" ")) ?? all[0] ?? e.title.toLowerCase()).replace(/[.!?]+$/, "");
}

/** What the Buddy says for one entry of the Guide. `acts`: it can do the plain commands itself. */
function tell(e: GuideEntry, acts: boolean): string {
  const lead = leadOf(e);
  switch (e.kind) {
    case "command":
      return acts ? `Say "${sayFor(e)}" and I'll do it.` : `Type "${sayFor(e)}" in Lens Command and Lens does it.`;
    case "feature":
      return `${e.title}. ${lead}`;
    case "lesson":
      return `There's a short lesson on that: ${e.title}. ${lead}`;
    case "pack":
      return `${e.title} is a theme, in ${placeOf(e)}. ${lead}`;
    case "tab":
      return `${e.title} is a page in Settings.`;
    default:
      return `"${e.title}" is in ${placeOf(e)}. ${lead}`.trim();
  }
}

/** Asked where one of these is, the thing itself is marked, not its page in Settings. */
const ITSELF: Record<string, GuideTarget> = { "feature.dock": { surface: "dock", anchor: "dock" } };

function showFor(index: GuideIndex, e: GuideEntry, kind: HowAsked["kind"]): ShowPlace | null {
  const target = (kind === "where" && ITSELF[e.id]) || (e.target && SHOWN.includes(e.target.surface) ? e.target : namedPlace(index, e.text));
  // A plain command is said, not shown.
  return target && e.kind !== "command" ? { target, title: e.title, note: leadOf(e, 140) } : null;
}

/** What the Guide says about a question, or null when it has nothing close. */
export function lookUp(index: GuideIndex, asked: HowAsked, acts: boolean): GuideFound | null {
  const words = askedFor(asked.about);
  // "How do I look" says nothing about what: one word is only enough with a verb beside it.
  if (!words.length || (asked.kind === "how" && !asked.about.includes(" "))) return null;
  // "What is a mouse" is about mice. "What is the Dock" is about Lens.
  const general = /^(?:an?|that|this|these|those|my|your|its?)\b/i.test(asked.about);
  const hits = searchFor(index).search(asked.about, { limit: 14, kinds: [...KINDS] });
  let best: GuideEntry | null = null;
  let close: { entry: GuideEntry; share: number } | null = null;
  for (const { entry } of hits) {
    const name = new Set(tokenize(entry.title));
    const all = wordsIn(entry);
    const named = words.filter((w) => name.has(w)).length;
    const share = words.filter((w) => all.has(w)).length / words.length;
    const exact = named === words.length && name.size === words.length;
    const feature = entry.kind === "feature";
    const byName = named === words.length && (words.length > 1 || (!general && (feature || (exact && entry.kind !== "setting"))));
    // Three words that all fit are as good as one in the name; a feature's line is short enough for two.
    const byWords = share === 1 && (named > 0 || words.length > (feature ? 1 : 2));
    if (asked.kind === "how" ? byWords : byName) {
      // The thing itself, by name, before anything that only mentions it.
      if (exact && feature) {
        best = entry;
        break;
      }
      best ??= entry;
    } else if (named > 0 && share > 0.5 && !general && !close) close = { entry, share };
  }
  if (best) return { text: tell(best, acts), show: showFor(index, best, asked.kind), sure: true, command: best.kind === "command" };
  if (!close) return null;
  const { entry } = close;
  return { text: `The closest thing I know of is "${entry.title}", in ${placeOf(entry)}.`, show: showFor(index, entry, asked.kind), sure: false, command: false };
}

/** How many entries go with a question, and how much of each. */
const NOTES = 4;
const NOTE_TEXT = 420;

/** What the Guide has on a question, for a brain to answer from. null when it is not about Lens. */
export function notesFor(index: GuideIndex, asked: HowAsked): GuideNotes | null {
  const words = askedFor(asked.about);
  if (!words.length) return null;
  const good = searchFor(index)
    .search(asked.about, { limit: 12 })
    .filter(({ entry }) => {
      if (entry.kind === "hotkey") return false;
      const name = new Set(tokenize(entry.title));
      const all = wordsIn(entry);
      return words.some((w) => name.has(w)) && words.filter((w) => all.has(w)).length * 2 >= words.length;
    })
    .slice(0, NOTES);
  if (!good.length) return null;
  return {
    text: good.map(({ entry: e }, i) => `[${i + 1}] ${e.title}, in ${placeOf(e)}: ${e.text.replace(/\s+/g, " ").slice(0, NOTE_TEXT)}`).join("\n"),
    places: good.map(({ entry }) => showFor(index, entry, asked.kind)),
  };
}

/** A brain's answer without its [2] marks, and the place the first one stands for. */
export function cited(answer: string, notes: GuideNotes): { text: string; show: ShowPlace | null } {
  const at = /\[(\d)\]/.exec(answer);
  return { text: withoutMarks(answer), show: at ? notes.places[Number(at[1]) - 1] ?? null : null };
}

/** The same while it is still being written: a mark that is only half there goes too. */
export const withoutMarks = (answer: string): string => answer.replace(/\s*\[\d(?:, ?\d)*\]/g, "").replace(/\s*\[\d?$/, "");

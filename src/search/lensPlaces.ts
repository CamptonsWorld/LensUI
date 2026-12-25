// Every setting Lens has, in its search boxes: "icon size", "click ripples" or "accent color" leads to
// the control itself, with the Guide's ring round it. The list is made from the Guide's
// (tools/guide/places.mjs) and loaded when somebody first types.
import { useEffect, useReducer } from "react";
import { logFail } from "../failsafe/calls";
import { showMe } from "../guide/coach";
import { isHiddenEntry } from "../guide/hidden";
import { leadOf } from "../guide/lead";
import type { GuideTarget } from "../guide/types";
import type { SearchItem } from "./engine";

export interface LensPlace {
  /** The Guide's entry it is. */
  id: string;
  title: string;
  /** The page of Lens Settings, and the part of it. */
  where: string[];
  /** The other headings it is under. */
  more?: string[];
  text?: string;
  /** Always in Settings. Without a label, the title is the control's name. */
  target: Omit<GuideTarget, "surface">;
}

/** A word, and what it is made of: "auto-hide" is "autohide", and "auto" and "hide". */
interface Word {
  whole: string;
  parts: string[];
}

/** A place with its words ready to compare. */
export interface ReadyPlace extends LensPlace {
  joined: string;
  titleWords: Word[];
  whereWords: Word[];
}

// Lens writes colour, grey and customise. Half the people who look for them don't.
const SPELLED: [RegExp, string][] = [
  [/\bcolor/g, "colour"],
  [/\bgray/g, "grey"],
  [/\bcenter/g, "centre"],
  [/\b(customi|organi|minimi|maximi)z/g, "$1s"],
];

/** What people say for what a setting is called. */
const ALSO: Record<string, string> = {
  transparency: "opacity",
  transparent: "opacity",
  bigger: "size",
  larger: "size",
  smaller: "size",
  mouse: "pointer",
  cursor: "pointer",
  background: "wallpaper",
  screenshot: "snip",
  hotkey: "shortcut",
  taskbar: "dock",
  position: "screen",
  labels: "names",
  subtitles: "captions",
};

/** Words that say nothing about which setting. */
const FILLER = new Set(
  "a all an and can change disable do enable for how i in is lens make my of off on option options please reduce set setting settings the to turn where with".split(" "),
);
const telling = (list: Word[]) => list.filter((w) => !FILLER.has(w.whole));

function wordsOf(text: string): Word[] {
  const plain = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f“”"'’]/g, "")
    .toLowerCase();
  return SPELLED.reduce((t, [from, to]) => t.replace(from, to), plain)
    .split(/[^\p{L}\p{N}-]+/u)
    .map((w) => ({ whole: w.replace(/-/g, ""), parts: w.split("-").filter(Boolean) }))
    .filter((w) => w.whole);
}

const joinedOf = (list: Word[]) => list.map((w) => w.whole).join("");

export function readyPlaces(places: readonly LensPlace[]): ReadyPlace[] {
  return places
    .filter((p) => !isHiddenEntry({ ...p, target: { surface: "settings", ...p.target } }))
    .map((p) => {
      const title = wordsOf(p.title);
      return { ...p, joined: joinedOf(title), titleWords: telling(title), whereWords: wordsOf([...p.where, ...(p.more ?? [])].join(" ")) };
    });
}

const has = (list: Word[], word: string) => list.some(({ whole, parts }) => whole === word || parts.includes(word));

/** The words of a list that start with one, all of a word or the part of it that does. */
function starting(list: Word[], word: string): string[] {
  for (const { whole, parts } of list) {
    if (whole.startsWith(word)) return parts;
    const part = parts.find((p) => p.startsWith(word));
    if (part) return [part];
  }
  return [];
}

interface Typed {
  joined: string;
  /** How many words it is in all: "auto-hide" is two. */
  count: number;
  /** Those that say which setting. */
  words: string[];
}

/**
 * How well a place fits what was typed, in fuzzy.ts's bands. A single word is never a strong match
 * (engine.ts, STRONG_MATCH): "report" is likelier to be a file, so files called that stay above.
 */
function fit(typed: Typed, p: ReadyPlace): number {
  if (p.joined === typed.joined) return typed.count > 1 ? 860 : 590;
  const several = typed.words.length > 1;
  if (p.joined.startsWith(typed.joined)) return several ? 640 : 570;
  const name = p.titleWords.flatMap((w) => w.parts);
  const used: string[] = [];
  let elsewhere = 0;
  let begun = 0;
  let meant = 0;
  for (const word of typed.words) {
    const also = ALSO[word];
    let hit = starting(p.titleWords, word);
    if (!hit.length && also) {
      hit = starting(p.titleWords, also);
      if (hit.length) meant++;
    }
    if (hit.length) {
      used.push(...hit.filter((part) => !used.includes(part)));
      continue;
    }
    if (!starting(p.whereWords, word).length) {
      if (!also || !starting(p.whereWords, also).length) return 0;
      meant++;
    }
    elsewhere++;
    if (!has(p.whereWords, word) && !(also && has(p.whereWords, also))) begun++;
  }
  if (!used.length) return 0;
  const left = name.length - used.length;
  // All of its name was typed, in its order, with the page or the card it is on: "dock icon size".
  const whole = !left && !begun && used.every((part, i) => part === name[i]);
  const base = !several ? 560 : whole ? 780 + Math.min(20, used.length * 10) : elsewhere ? 620 : 640;
  return base - Math.min(40, left * 6) - meant * 20;
}

/** The places that fit best, as search results. */
export function placeItems(query: string, places: readonly ReadyPlace[], limit = 4): SearchItem[] {
  const said = wordsOf(query);
  const typed: Typed = { joined: joinedOf(said), count: said.flatMap((w) => w.parts).length, words: telling(said).map((w) => w.whole) };
  if (typed.joined.length < 3 || !typed.words.length) return [];
  return places
    .map((p) => ({ p, match: fit(typed, p) }))
    .filter((x) => x.match > 0)
    .sort((a, b) => b.match - a.match || a.p.title.length - b.p.title.length)
    .slice(0, limit)
    .map(({ p, match }) => ({
      key: `lens-place:${p.id}`,
      kind: "setting" as const,
      title: p.title,
      subtitle: ["Lens Settings", ...p.where].join(" › "),
      match,
      run: () => {
        const note = leadOf({ kind: p.id.startsWith("card.") ? "card" : "setting", title: p.title, text: p.text ?? "" }, 140);
        return showMe({ surface: "settings", label: p.title, ...p.target }, note, p.title);
      },
    }));
}

let ready: ReadyPlace[] = [];
let loading: Promise<void> | null = null;

function load(): Promise<void> {
  loading ??= import("./lensPlacesData")
    .then((m) => void (ready = readyPlaces(m.LENS_PLACES)))
    .catch(logFail("search", "load the list of settings"))
    .finally(() => (loading = null));
  return loading;
}

/** Every setting, once `wanted`. Empty until the list is there. */
export function useLensPlaces(wanted: boolean): readonly ReadyPlace[] {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (wanted && !ready.length) void load().then(redraw);
  }, [wanted]);
  return ready;
}

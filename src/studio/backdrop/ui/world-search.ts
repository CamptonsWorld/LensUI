/**
 * Finds a world by what is in it, for the Worlds tab and the prompt box. What each world holds is in
 * `public/worlds/index.json`, which tools/worlds/build.ts writes from the scenes.
 */
import { WORLDS_ON } from "../../../features";
import { editDistance, words } from "../../../search/fuzzy";
import { WORLDS, type WorldKind } from "../engine";
import { sortWords } from "../engine/inspire";

export interface WorldCard {
  /** What is in it, in a sentence or two for people. */
  about: string;
  /** More words it is found by. */
  words: string;
  /** What each of its touches does. */
  touches: string[];
}
export type WorldCards = Readonly<Record<string, WorldCard>>;

export interface FoundWorld {
  id: string;
  name: string;
  kind: WorldKind;
  /** The touch that has the words, when the world's name doesn't. */
  touch?: string;
}

/** Words that say nothing about a scene. */
const SMALL = new Set(["a", "an", "and", "at", "by", "in", "of", "on", "the", "with"]);
/** What people wrap around the thing they ask for. */
const ASKING = new Set(["lens", "please", "make", "create", "give", "show", "want", "would", "like", "put", "set", "me", "i", "id", "my", "it", "is", "are", "some", "something", "new", "nice", "beautiful", "for", "to", "from", "backdrop", "background", "wallpaper", "desktop", "scene", "world", "picture", "small", "little", "tiny", "big", "large", "huge"]);

/** The words of a text, "wizard" for "wizard's". */
const wordsOf = (text: string): string[] => words(text.replace(/['’]s\b/g, ""));

/** How well a word fits a list: 2 when it is in there, also as a plural, 1 when a longer word begins with it. */
function fit(word: string, list: readonly string[], loose: boolean): number {
  const one = word.length > 3 ? word.replace(/s$/, "") : word;
  if (list.some((w) => w === word || w === one || w === `${word}s`)) return 2;
  if (list.some((w) => w.startsWith(one))) return 1;
  // A slip of the finger, or two in a long word. People rarely get the first letter wrong.
  return loose && word.length > 3 && list.some((w) => w[0] === word[0] && editDistance(word, w, 2) <= (word.length > 7 ? 2 : 1)) ? 1 : 0;
}

interface Search {
  /** Every one of these has to be there. */
  sought: string[];
  /** These only move a world up. */
  welcome?: string[];
  /** Forgives a slip of the finger. */
  loose?: boolean;
  /** Looks only at what a scene is about, and takes no beginnings of words. */
  strict?: boolean;
}

/** The worlds that have what is sought, the best first. */
function search({ sought, welcome = [], loose = false, strict = false }: Search, cards: WorldCards | null): FoundWorld[] {
  const fits = (word: string, list: readonly string[]) => {
    const n = fit(word, list, loose);
    return strict && n < 2 ? 0 : n;
  };
  return WORLDS.flatMap(({ id, name, kind }) => {
    const card = cards?.[id];
    const inName = wordsOf(name);
    const inAbout = wordsOf(card?.about ?? "");
    const others = wordsOf(`${kind} ${card?.words ?? ""}`);
    const touches = strict || !card ? [] : card.touches.map((touch) => ({ touch, list: wordsOf(touch) }));
    const worth = (word: string) => Math.max(10 * fits(word, inName), 3 * fits(word, inAbout), 2 * fits(word, others), ...touches.map((t) => 3 * fits(word, t.list)));
    const each = sought.map(worth);
    if (!each.length || !each.every(Boolean)) return [];
    // The touch that has most of the words says why a world is here, unless its name does.
    const inTouch = ({ list }: { list: string[] }) => sum(sought.map((word) => fits(word, list)));
    const best = sought.every((word) => fits(word, inName)) ? undefined : [...touches].sort((a, b) => inTouch(b) - inTouch(a))[0];
    return [{ found: { id, name, kind, ...(best && inTouch(best) > 0 && { touch: best.touch }) }, worth: sum(each) + sum(welcome.map(worth)) / 2 }];
  })
    .sort((a, b) => b.worth - a.worth)
    .map((w) => w.found);
}
const sum = (list: number[]) => list.reduce((all, n) => all + n, 0);

/** The worlds for what somebody typed into the search box. Without cards only names and kinds are known. */
export function findWorlds(typed: string, cards: WorldCards | null): FoundWorld[] {
  const all = wordsOf(typed);
  const big = all.filter((word) => !SMALL.has(word));
  const sought = big.length ? big : all;
  const found = search({ sought }, cards);
  return found.length ? found : search({ sought, loose: true }, cards);
}

/**
 * The world a description asks for, such as "a lighthouse at night": the one it names, or else the
 * best one that has everything in it. Null when a look can show all of it, or no world can.
 */
export function worldFor(text: string, cards: WorldCards | null): FoundWorld | null {
  const said = ` ${wordsOf(text).join(" ")} `;
  const named = WORLDS.filter((w) => said.includes(` ${wordsOf(w.name).join(" ")} `)).sort((a, b) => b.name.length - a.name.length);
  if (named.length) return named[0];
  const { looks, mood, things } = sortWords(text);
  const real = (list: string[]) => wordsOf(list.join(" ")).filter((word) => !SMALL.has(word) && !ASKING.has(word));
  const sought = real(things);
  return (sought.length && search({ sought: [...sought, ...real(looks)], welcome: real(mood), strict: true }, cards)[0]) || null;
}

let asked: Promise<WorldCards | null> | null = null;

/** Loads what is known about the worlds once. Null when it can't be had; the next call then tries again. */
export function loadWorldCards(): Promise<WorldCards | null> {
  if (!WORLDS_ON) return Promise.resolve(null);
  asked ??= (async () => {
    try {
      const res = await fetch("/worlds/index.json", { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`index.json isn't there (${res.status}).`);
      return (await res.json()) as WorldCards;
    } catch (e) {
      console.warn("[backdrop] worlds:", e);
      asked = null;
      return null;
    }
  })();
  return asked;
}

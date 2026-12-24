/**
 * Finds a world by what is in it, for the Worlds tab and the prompt box. What each world holds is in
 * `public/worlds/index.json`, which tools/worlds/build.ts writes from the scenes.
 */
import { WORLDS_ON } from "../../../features";
import { editDistance, words } from "../../../search/fuzzy";
import { WORLDS, openToSky, sortWords, type Daylight, type Weather, type WorldAs, type WorldKind } from "../engine";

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
  /** The light and the weather the words ask for, when it has others of its own. */
  as?: WorldAs;
}

/** Words that say nothing about a scene. */
const SMALL = new Set(["a", "an", "and", "at", "by", "in", "of", "on", "the", "with"]);
/** What people wrap around the thing they ask for. */
const ASKING = new Set(["lens", "please", "make", "create", "give", "show", "want", "would", "should", "like", "let", "add", "put", "set", "can", "you", "be", "there", "now", "me", "i", "id", "my", "it", "is", "are", "some", "something", "new", "nice", "beautiful", "for", "to", "from", "backdrop", "background", "wallpaper", "desktop", "scene", "world", "picture", "small", "little", "tiny", "big", "large", "huge"]);

/** Times of day and weathers in a request, with what a world shown that way is called. */
const LIGHTS_ASKED: [Daylight, string, RegExp][] = [
  ["night", "at night", /\b(night|night ?time|midnight|moonlight|moonlit)\b/g],
  ["dusk", "at dusk", /\b(dusk|dawn|sunset|sunrise|evening|twilight|golden hour)\b/g],
  ["day", "by day", /\b(day|day ?light|day ?time|noon|midday|morning|afternoon|sunny|sunshine|sunlight)\b/g],
];
const WEATHERS_ASKED: [Weather, string, RegExp][] = [
  ["rain", "in the rain", /\b(rain|rains|rainy|raining|drizzle|downpour)\b/g],
  ["snow", "in the snow", /\b(snow|snows|snowy|snowing|snowed[ -]in|winter|wintry|blizzard)\b/g],
  ["mist", "in the mist", /\b(mist|misty|fog|foggy|haze|hazy)\b/g],
  ["blossom", "in blossom", /\b(blossoms?|blossoming|spring|springtime|petals)\b/g],
  ["autumn", "in autumn", /\b(autumn|autumnal|falling leaves)\b/g],
  ["fireflies", "with fireflies", /\b(firefly|fireflies)\b/g],
];

/** The light and the weather a text asks for, and the text without them. */
export function askedOf(text: string): { as: WorldAs; rest: string } {
  let rest = text.toLowerCase();
  const take = <T extends string>(list: [T, string, RegExp][]): T | undefined => {
    const found = list.filter(([, , words]) => rest.match(words));
    for (const [, , words] of found) rest = rest.replace(words, " ");
    return found[0]?.[0];
  };
  const light = take(LIGHTS_ASKED);
  const weather = take(WEATHERS_ASKED);
  return { as: { ...(light && { light }), ...(weather && { weather }) }, rest };
}

/** "In the snow, at night". Empty when nothing was asked for. */
export function sayAs({ light, weather }: WorldAs = {}): string {
  const said = [WEATHERS_ASKED.find(([id]) => id === weather)?.[1], LIGHTS_ASKED.find(([id]) => id === light)?.[1]].filter(Boolean).join(", ");
  return said && said[0].toUpperCase() + said.slice(1);
}

/** The light and the weather a request wants for the world on show, when it asks for nothing else: "make it snow". */
export function changeOf(text: string): WorldAs | null {
  const { as, rest } = askedOf(text);
  const more = wordsOf(rest).filter((word) => !SMALL.has(word) && !ASKING.has(word));
  return (as.light || as.weather) && !more.length ? as : null;
}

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
    // A name counts most, and a short one a little more: "cat" is Cat café first, then Chess with the cat.
    const named = 10 + 1 / inName.length;
    const worth = (word: string) => Math.max(named * fits(word, inName), 3 * fits(word, inAbout), 2 * fits(word, others), ...touches.map((t) => 3 * fits(word, t.list)));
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

/** `found` in the light and the weather that were asked for. Weather can't reach the ones without a sky. */
const shownAs = (found: FoundWorld[], as: WorldAs): FoundWorld[] => (as.light || as.weather ? found.filter((w) => !as.weather || openToSky(w.id)).map((w) => ({ ...w, as })) : []);

/** The worlds for what somebody typed into the search box. Without cards only names and kinds are known. */
export function findWorlds(typed: string, cards: WorldCards | null): FoundWorld[] {
  const all = wordsOf(typed);
  const big = all.filter((word) => !SMALL.has(word));
  const sought = big.length ? big : all;
  const { as, rest } = askedOf(typed);
  const things = wordsOf(rest).filter((word) => !SMALL.has(word));
  const tries = [() => search({ sought }, cards), () => (things.length ? shownAs(search({ sought: things }, cards), as) : []), () => search({ sought, loose: true }, cards)];
  for (const look of tries) {
    const found = look();
    if (found.length) return found;
  }
  return [];
}

/** The worlds that have every thing in a text, the best first. */
function worldsWith(text: string, cards: WorldCards | null): FoundWorld[] {
  const { looks, mood, things } = sortWords(text);
  const real = (list: string[]) => wordsOf(list.join(" ")).filter((word) => !SMALL.has(word) && !ASKING.has(word));
  const sought = real(things);
  return sought.length ? search({ sought: [...sought, ...real(looks)], welcome: real(mood), strict: true }, cards) : [];
}

/**
 * The world a description asks for, such as "a lighthouse in the snow": the one it names, or else the
 * best one that has everything in it, in the light and the weather it asks for. Null when a look can
 * show all of it, or no world can.
 */
export function worldFor(text: string, cards: WorldCards | null): FoundWorld | null {
  const said = ` ${wordsOf(text).join(" ")} `;
  const nameOf = (w: { name: string }) => ` ${wordsOf(w.name).join(" ")} `;
  const [named] = WORLDS.filter((w) => said.includes(nameOf(w))).sort((a, b) => b.name.length - a.name.length);
  // A word in its name asks for nothing more: "the night train".
  const { as: { light, weather }, rest } = askedOf(named ? said.replace(nameOf(named), " ") : said);
  const others = named ? [] : worldsWith(rest, cards);
  const found = named ?? worldsWith(text, cards)[0] ?? others.find((w) => !weather || openToSky(w.id)) ?? others[0];
  if (!found) return null;
  // One that was made in this weather has it already.
  const its = askedOf(`${found.name} ${cards?.[found.id]?.about}`).as.weather === weather;
  const as = { ...(light && { light }), ...(weather && !its && openToSky(found.id) && { weather }) };
  const { id, name, kind } = found;
  return { id, name, kind, ...(Object.keys(as).length && { as }) };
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

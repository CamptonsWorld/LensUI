// Lens Buddy: how long something is, the way people say it: "ten minutes", "an hour and a half",
// "2 and a half hours", "1h 30m". In seconds, and no longer than a day.
import { numberSaid } from "./games";

const UNITS: readonly (readonly [RegExp, number])[] = [
  [/^h(?:(?:ou)?rs?)?$/, 3600],
  [/^m(?:in(?:ute)?s?)?$/, 60],
  [/^s(?:ec(?:ond)?s?)?$/, 1],
];
const unitOf = (word: string): number | null => UNITS.find(([said]) => said.test(word))?.[1] ?? null;
/** "An", "half an", "a quarter of an", "a couple of", "2.5", "forty five". */
const manyOf = (words: string): number | null =>
  /^(?:an?|one)$/.test(words) ? 1
  : /^half(?: an?)?$/.test(words) ? 0.5
  : /^(?:a )?quarter of an?$/.test(words) ? 0.25
  : /^(?:a )?couple(?: of)?$/.test(words) ? 2
  : /^\d{1,4}\.\d{1,2}$/.test(words) ? Number(words)
  : numberSaid(words);

/** How long that is, in seconds. Null for anything that is no length of time, or a longer one than a day. */
export function lengthSaid(words: string): number | null {
  let all = 0, last = 0;
  // "Two and a half hours" is one number, and the half in "an hour and a half" goes by what was said before it.
  const said = words.toLowerCase().replace(/[-–]/g, " ").replace(/\s+/g, " ").trim().replace(/^(.+?) and a half (?=[a-z])/, "$1½ ");
  for (const part of said.split(/ ?, ?(?:and )?| and |(?<=[a-z]) ?(?=\d)/)) {
    if (/^a? ?half$/.test(part) && last) {
      all += last / 2;
      continue;
    }
    const [, many = "", half = "", unit = ""] = /^(.*?)(½?) ?([a-z]+)$/.exec(part) ?? [];
    const n = manyOf(many.trim()), of = unitOf(unit);
    if (n === null || !of) return null;
    all += (n + (half ? 0.5 : 0)) * of;
    last = of;
  }
  return all >= 1 && all <= 86_400 ? Math.round(all) : null;
}

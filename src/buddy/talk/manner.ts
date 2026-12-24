// Lens Buddy: how it is, by saying so. "Be more playful", "calm down" and "what's your personality"
// are about its temper (temper.ts); "liven up" and "keep still" are about how lively it is
// (engine.ts). Read here, with no AI, and only when the whole sentence is about the Buddy.
import { BUDDY_LEVELS, BUDDY_TEMPERS, type BuddyLevel, type BuddyTemper } from "../types";
import type { Dressing } from "./dress";

/** What people call each temper. */
const WORDS: Record<BuddyTemper, RegExp> = {
  calm: /^(?:calm|calmer|relaxed|serious|gentle|mellow|chilled?)$/,
  curious: /^(?:curious|nosy|nosier|inquisitive|interested)$/,
  sleepy: /^(?:sleepy|sleepier|tired|drowsy|dozy|lazy|lazier)$/,
  playful: /^(?:playful|silly|sillier|cheeky|cheekier|funny|funnier|fun|goofy|jolly)$/,
};
/** What it says as it changes, and what it says when it is that way already. */
const LINE: Record<BuddyTemper, string> = {
  calm: "Calm it is.",
  curious: "Good. What's that over there?",
  sleepy: "Mm. Slower, then.",
  playful: "Now we're talking.",
};
const LEVEL_LINE: Record<BuddyLevel, string> = {
  resting: "I'll keep still until you call me.",
  passive: "Only breathing, and watching your pointer.",
  lively: "I'll stretch and look about a little.",
  showtime: "Showtime.",
};

const NATURE = "(?:personality|temper|temperament|character|nature|mood)";
const BE = /^(?:be|act|become|get|feel|try being|try to be) (?:a (?:bit|little|lot) |much |very |more |a little more |a bit more |a lot more |much more |even more )?([a-z]+)(?: (?:again|today|instead))?$/;
const LESS = /^(?:be|act|get) (?:a (?:bit|little|lot) |much )?less ([a-z]+)$/;
const HAVE = new RegExp(`^(?:have|use|try|pick|give yourself|take on|switch to|change to) (?:a|an|the|your) (?:more )?([a-z]+) ${NATURE}$`);
const TO = new RegExp(`^(?:change|switch|set|make) your ${NATURE} (?:to )?(?:a )?(?:more )?([a-z]+)$`);
const ANOTHER = new RegExp(`^(?:change|switch) your ${NATURE}$|^(?:have|try|pick) (?:a|an) (?:other|another|new|different) ${NATURE}$|^(?:have|try|pick) another ${NATURE}$`);
const WHAT = new RegExp(`^what(?:'s| is|s) your ${NATURE}(?: like)?$|^what (?:kind|sort) of ${NATURE} do you have$|^what are you like$`);
const CALM_DOWN = /^(?:calm down|settle(?: down)?|relax|chill(?: out)?|take it easy)$/;

const LIVELIER = /^(?:liven up|perk up|be livelier|be more (?:lively|active|alive)|move (?:about |around )?more|have more energy)$/;
const LESS_LIVELY = /^(?:be less (?:lively|active)|move (?:about |around )?less|have less energy)$/;
const STILL = /^(?:(?:keep|hold|stay|stand|sit|be) (?:very )?still|stop (?:moving|fidgeting|wriggling|dancing about)(?: about| around| so much)?|don't move(?: so much)?)$/;
const LIVELY = /^be (?:very )?(?:lively|active)$/;
const SHOWTIME = /^(?:showtime|it's showtime|its showtime|put on a show|be the star of the show)$/;

const temperNamed = (word: string | undefined): BuddyTemper | null => (word ? BUDDY_TEMPERS.find((t) => WORDS[t].test(word)) ?? null : null);

/** What a sentence asks of its manner, and what it says; null when it is about something else. `s` is in lower case, with nothing polite around it. */
export function mannerAsked(s: string, now: { temper: BuddyTemper; level: BuddyLevel }): { to: Dressing; line: string } | null {
  const be = (temper: BuddyTemper) => (temper === now.temper ? { to: {}, line: `I'm ${temper} as it is.` } : { to: { temper }, line: LINE[temper] });
  const at = BUDDY_LEVELS.indexOf(now.level);
  const lively = (to: number) => {
    const level = BUDDY_LEVELS[Math.min(BUDDY_LEVELS.length - 1, Math.max(0, to))];
    if (level === now.level) return { to: {}, line: to > at ? "This is as lively as I get." : to < at ? "This is as still as I get." : LEVEL_LINE[level] };
    return { to: { level }, line: LEVEL_LINE[level] };
  };
  if (LIVELIER.test(s)) return lively(at + 1);
  if (LESS_LIVELY.test(s)) return lively(at - 1);
  if (STILL.test(s)) return lively(0);
  if (LIVELY.test(s)) return lively(BUDDY_LEVELS.indexOf("lively"));
  if (SHOWTIME.test(s)) return lively(BUDDY_LEVELS.indexOf("showtime"));

  // Calm already: it is its moving about that is too much.
  if (CALM_DOWN.test(s)) return now.temper === "calm" ? lively(at - 1) : be("calm");
  if (WHAT.test(s)) {
    const other = BUDDY_TEMPERS.filter((t) => t !== now.temper);
    return { to: {}, line: `I'm ${now.temper}. I can be ${other[0]}, ${other[1]} or ${other[2]} too: say "be ${other[2]}".` };
  }
  if (ANOTHER.test(s)) return be(BUDDY_TEMPERS[(BUDDY_TEMPERS.indexOf(now.temper) + 1) % BUDDY_TEMPERS.length]);
  const less = temperNamed(LESS.exec(s)?.[1]);
  if (less) return less === now.temper ? be("calm") : { to: {}, line: `I'm ${now.temper} as it is.` };
  const asked = temperNamed((BE.exec(s) ?? HAVE.exec(s) ?? TO.exec(s))?.[1]);
  return asked ? be(asked) : null;
}

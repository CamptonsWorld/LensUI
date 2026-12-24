// Lens Buddy: days of the year. The person's birthday, which is a line they told it to remember
// (talk/remember.ts): the day and the month, never the year. The turn of the year. And how long it is
// until a day, answered with no AI. Pure.
import type { Around } from "./types";

/** A day of the year: both from 1. */
export interface YearDay {
  month: number;
  day: number;
}

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
/** The 29th of February is somebody's. */
const LONGEST = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const ORDINALS = [
  "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth",
  "seventeenth", "eighteenth", "nineteenth", "twentieth", "twenty first", "twenty second", "twenty third", "twenty fourth", "twenty fifth", "twenty sixth", "twenty seventh",
  "twenty eighth", "twenty ninth", "thirtieth", "thirty first",
];
const WEEK = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const monthOf = (word: string): number => {
  const w = word.toLowerCase();
  return w.length < 3 ? 0 : MONTHS.findIndex((m) => m.toLowerCase().startsWith(w === "sept" ? "sep" : w)) + 1;
};
const numberOf = (word: string): number => {
  const w = word.toLowerCase().replace(/-/g, " ").trim();
  const n = /^(\d{1,2})(?:st|nd|rd|th)?$/.exec(w);
  return n ? Number(n[1]) : ORDINALS.indexOf(w) + 1;
};
const real = (month: number, day: number): YearDay | null => (month >= 1 && month <= 12 && day >= 1 && day <= LONGEST[month - 1] ? { month, day } : null);

const DAY = "((?:\\d{1,2}(?:st|nd|rd|th)?)|(?:(?:twenty|thirty)[ -])?[a-z]+)";
const YEAR = "(?:,? (?:in )?(?:19|20)\\d{2})?";
const DAY_FIRST = new RegExp(`^(?:the )?${DAY}(?: of)? ([a-z]{3,9})\\.?${YEAR}$`, "i");
const MONTH_FIRST = new RegExp(`^([a-z]{3,9})\\.? (?:the )?${DAY}${YEAR}$`, "i");
const FROM_YEAR = /^(?:19|20)\d{2}-(\d{1,2})-(\d{1,2})$/;
const NUMBERS = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](?:\d{2}|\d{4}))?\.?$/;

/**
 * "5 March", "March 5th", "the fifth of March 1990": the day, and the words for it in the order the
 * person said them, without the year. "either" for one that is two days, the way "3/5" is. Null for
 * anything else.
 */
export function yearDay(words: string): { at: YearDay; said: string } | "either" | null {
  const w = words.replace(/\s+/g, " ").trim().replace(/^on /i, "");
  const got = (at: YearDay | null, dayFirst = true) => at && { at, said: dayWords(at, dayFirst) };
  const iso = FROM_YEAR.exec(w);
  if (iso) return got(real(Number(iso[1]), Number(iso[2])));
  const two = NUMBERS.exec(w);
  if (two) {
    const [a, b] = [Number(two[1]), Number(two[2])];
    const dayFirst = real(b, a), monthFirst = real(a, b);
    return a !== b && dayFirst && monthFirst ? "either" : got(dayFirst ?? monthFirst, !!dayFirst);
  }
  const d = DAY_FIRST.exec(w), m = MONTH_FIRST.exec(w);
  return (d && got(real(monthOf(d[2]), numberOf(d[1])))) || (m && got(real(monthOf(m[1]), numberOf(m[2])), false)) || null;
}

/** "5 March", or "March 5". */
export const dayWords = (at: YearDay, dayFirst = true): string => (dayFirst ? `${at.day} ${MONTHS[at.month - 1]}` : `${MONTHS[at.month - 1]} ${at.day}`);

const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
/** The date a day of the year has in a year. In most years the 29th of February is the 1st of March. */
const dateIn = (year: number, { month, day }: YearDay): Date => (month === 2 && day === 29 && !isLeap(year) ? new Date(year, 2, 1) : new Date(year, month - 1, day));
const midnight = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** How many days there are until a day of the year comes round. 0 on the day. */
export function daysUntil(at: YearDay, now: Date): number {
  const today = midnight(now);
  const next = [0, 1].map((n) => dateIn(today.getFullYear() + n, at)).find((d) => d >= today)!;
  // Summer time makes some days an hour longer or shorter.
  return Math.round((next.getTime() - today.getTime()) / 86_400_000);
}

/** "today", "tomorrow", "in 12 days". */
export const awayWords = (days: number): string => (days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`);

/** The day this many days from now. */
export function dayFrom(now: Date, days: number): YearDay {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return { month: d.getMonth() + 1, day: d.getDate() };
}

/** "2027-03-05": a date by which a wish is remembered as made. */
export const dateKey = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// ── What it wears, and its one line ────────────────────────────────────────────────────────────

/** From this hour New Year's Eve is a party. */
const EVE_FROM = 18;

/** What day it is, for what it wears: the person's birthday, or the turn of the year. */
export function dayNow(birthday: YearDay | null, now: Date): Around["day"] {
  if (birthday && daysUntil(birthday, now) === 0) return "birthday";
  const { month, day } = dayFrom(now, 0);
  return (month === 12 && day === 31 && now.getHours() >= EVE_FROM) || (month === 1 && day === 1) ? "newyear" : null;
}

/** What it says by itself, once, the first time it is seen that day. New Year's Eve has nothing to say yet. */
export function wishFor(day: Around["day"], called: string, now: Date): string | null {
  const who = called ? `, ${called}` : "";
  if (day === "birthday") return `Happy birthday${who}.`;
  return day === "newyear" && now.getMonth() === 0 ? `Happy New Year${who}.` : null;
}

// ── How long until ─────────────────────────────────────────────────────────────────────────────

/** Days people count down to, by the names they have. Only ones with the same date every year. */
const NAMED: readonly [RegExp, string, YearDay][] = [
  [/^(?:christmas|xmas)(?: day)?$/, "Christmas", { month: 12, day: 25 }],
  [/^(?:christmas|xmas) eve$/, "Christmas Eve", { month: 12, day: 24 }],
  [/^boxing day$/, "Boxing Day", { month: 12, day: 26 }],
  [/^new year'?s eve$/, "New Year's Eve", { month: 12, day: 31 }],
  [/^(?:the )?new year(?:'?s)?(?: day)?$/, "New Year", { month: 1, day: 1 }],
  [/^valentine'?s?(?: day)?$/, "Valentine's Day", { month: 2, day: 14 }],
  [/^hallowe'?en$/, "Halloween", { month: 10, day: 31 }],
];
const first = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const UNTIL = /^how (?:long|many (?:more )?(?:days|sleeps))(?: is it| are there| is there| do i have| have i got)?(?: left| to go)? (?:(?:un)?till?|to|before) (.+)$/;
const WHEN = /^(?:when(?:'s| is)|what (?:day|date) is) (.+)$/;
const MINE = /^(?:my birthday)$/;
const KNOWN = /^(?:what(?:'s| is) my birthday|do you (?:know|remember) (?:my birthday|when my birthday is))$/;

/** An answer about how far off a day is, or null when that isn't what was asked. */
export function daysAsked(say: string, birthday: { at: YearDay; said: string } | null, now: Date): string | null {
  const s = say.toLowerCase().replace(/’/g, "'").replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "").replace(/^(?:(?:hey|ok|okay|so|and|please)[, ]+|(?:can|could) you |tell me )+/, "");
  const until = UNTIL.exec(s)?.[1], when = WHEN.exec(s)?.[1];
  const of = until ?? when ?? "";
  if (MINE.test(of) || KNOWN.test(s)) {
    if (!birthday) return 'You haven\'t told me. Say "my birthday is" and the day, and I\'ll remember.';
    return `Your birthday is ${birthday.said}, ${awayWords(daysUntil(birthday.at, now))}.`;
  }
  const named = NAMED.find(([form]) => form.test(of));
  if (named) return `${named[1]} is ${awayWords(daysUntil(named[2], now))}.`;
  if (!until) return null;
  const weekend = /^(?:the )?weekend$/.test(of);
  if (weekend && [0, 6].includes(now.getDay())) return "It's the weekend now.";
  const weekday = weekend ? 6 : WEEK.indexOf(of.replace(/^next /, ""));
  // On a Friday, "until Friday" is the next one.
  if (weekday >= 0) return `${weekend ? "The weekend" : first(WEEK[weekday])} is ${awayWords((weekday - now.getDay() + 7) % 7 || 7)}.`;
  const day = yearDay(of);
  if (day === "either") return 'That could be two days. Say the month by its name, like "5 March".';
  return day && `${day.said} is ${awayWords(daysUntil(day.at, now))}.`;
}

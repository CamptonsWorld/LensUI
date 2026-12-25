// Lens Buddy: the sign it holds up. A card in both its hands with the person's own words on it, the
// time, or how long their next timer has left. What is on it is worked out here as it is drawn, and
// painted in render/writing.ts. Pure, and none of it leaves the PC: a Buddy that is shared takes its
// sign along without the words (share.ts).
import { remainingOf } from "../coreapps/models/timer";
import type { Around, BuddySign, BuddyStyle, SignShows } from "./types";
import { AUTO_WEAR, SIGN, putOn, wearable } from "./wear";

/** As many letters as go on one: as on a clip (clip.ts WORDS_MAX). */
export const SIGN_MAX = 60;
/** On a card nobody has written on. */
export const SIGN_HELLO = "Hello";
const SHOWS: readonly SignShows[] = ["words", "time", "timer"];

export const newSign = (): BuddySign => ({ shows: "words", words: "", was: AUTO_WEAR });

/** Words as they go on a card: one line, no longer than fits. */
export const tidyWords = (value: unknown): string => (typeof value === "string" ? [...value.replace(/\s+/g, " ").trim()].slice(0, SIGN_MAX).join("").trim() : "");

/** A sign from anything (a stored value). Whatever is missing or unknown is as it comes. */
export function readSign(value: unknown): BuddySign {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const was = typeof v.was === "string" && v.was !== SIGN && wearable("hand", v.was) ? v.was : AUTO_WEAR;
  return { shows: SHOWS.find((s) => s === v.shows) ?? "words", words: tidyWords(v.words), was };
}

/** Whether it holds a sign up, whatever is on it. */
export const holdsSign = (style: Pick<BuddyStyle, "wear">): boolean => style.wear.hand === SIGN;

/** How long is left, as a timer has it: "4:05", "1:02:09". The last second is still a second. */
export function leftText(ms: number): string {
  const all = Math.ceil(Math.max(0, ms) / 1000), s = all % 60, m = Math.floor(all / 60) % 60, h = Math.floor(all / 3600);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

/** What is on the card at this moment. */
export function signText({ shows, words }: BuddySign, around: Pick<Around, "timer">, now: Date = new Date()): string {
  if (shows === "time") return now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (shows === "timer" && around.timer) return around.timer.done ? "Time's up" : leftText(remainingOf(around.timer, now.getTime()));
  return words || SIGN_HELLO;
}

/** What is on the sign in its hands right now, of a style as it is on the stage (wear.ts `wearNow`). Null while it holds none. */
export const signNow = (style: Pick<BuddyStyle, "wear" | "sign">, around: Pick<Around, "timer">, now?: Date): string | null => (holdsSign(style) ? signText(style.sign, around, now) : null);

/** What is on a sign, for a sentence about it: "the time", "your timer", or the words. */
export const signSays = ({ shows, words }: BuddySign): string => (shows === "time" ? "the time" : shows === "timer" ? "your timer" : `"${words || SIGN_HELLO}"`);

/** The sign in its hands, for words about what it has on: `a sign that says "Back in five"`, "a sign with the time". */
export const aSign = ({ sign }: Pick<BuddyStyle, "sign">): string => `a sign ${sign.shows === "words" ? "that says" : "with"} ${signSays(sign)}`;

/** A style with a sign in its hands, with what was on it last or something new. What they held before is kept, for when it is put down. */
export function takeUpSign(style: BuddyStyle, to: Partial<Pick<BuddySign, "shows" | "words">> = {}): BuddyStyle {
  const up = holdsSign(style), was = up ? style.sign.was : style.wear.hand;
  return { ...(up ? style : putOn(style, "hand", SIGN)), sign: { ...style.sign, ...(to.words === undefined ? {} : { shows: "words" as const }), ...to, was } };
}

/** The same without it: what the hand held before is back in it. The words stay on the card, for another time. */
export function putDownSign(style: BuddyStyle): BuddyStyle {
  return holdsSign(style) ? { ...putOn(style, "hand", style.sign.was), sign: { ...style.sign, was: AUTO_WEAR } } : style;
}

/** A whole new look for it. Its sign goes along: still up if it was, and with what is on it in any case. */
export function signAlong(look: BuddyStyle, from: Pick<BuddyStyle, "wear" | "sign">): BuddyStyle {
  const next = { ...look, sign: { ...from.sign, was: AUTO_WEAR } };
  return holdsSign(from) ? takeUpSign(next) : next;
}

/** Words that say someone is not at their PC: "Back in five", "At lunch", "BRB". In a call they may well be, so that is none of these. */
const AWAY: readonly RegExp[] = [
  /\b(?:right back|brb|afk)\b/i,
  /\bback (?:in|at|by|after|before|around|on|soon|later|shortly|tomorrow)\b/i,
  /^(?:(?:i[’']?m|i am|we[’']?re|we are|just|currently) )*(?:gone|away|out(?: of (?:the )?office)?|off (?:to|for|sick|today)|(?:popped|nipped) out|stepped (?:out|away)|not (?:here|in|at my desk))\b(?! of\b)/i,
  /\b(?:at|on|having|getting|grabbing|taking|making) (?:a |an |my |some )?(?:quick |short )?(?:lunch|dinner|breakfast|break|coffee|tea|walk|run|smoke|nap|food|shower)\b/i,
  /^(?:back|lunch|dinner|breakfast|(?:lunch|coffee|tea|smoke) (?:break|time))$/i,
];
/** Whether what is on it is over once the person is at the PC again. */
export const saysAway = ({ shows, words }: BuddySign): boolean => shows === "words" && AWAY.some((says) => says.test(words));

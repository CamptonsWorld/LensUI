// Lens Buddy: what it remembers about the person, which is only what they told it to, in their own
// words. "Remember that I like tea", "call me Sam", "my birthday is 5 March", "what do you remember",
// "forget that". The lines are kept with its other settings (store.ts), go along when an AI brain is
// asked something, and are listed in its Voice panel, where each can be taken out. Nothing is ever
// remembered by itself, and a shared Buddy never carries them (share.ts). Pure.
import { awayWords, dayFrom, dayWords, daysUntil, yearDay, type YearDay } from "../days";

/** How many lines it keeps, and how long one may be. */
export const MEMORY_MAX = 20;
export const MEMORY_LINE = 120;
const FULL = `I'm keeping ${MEMORY_MAX} things, which is all I can hold. Tell me one to forget first.`;

export interface Remembered {
  /** The lines as they should be now. The same array when nothing changed. */
  memory: readonly string[];
  /** What the Buddy says about it. */
  line: string;
  /** What was said is a secret, or is to be forgotten: it leaves the talk too. */
  hush?: boolean;
  /** Good news: it cheers as it says so. */
  glad?: boolean;
}

const tidy = (s: string): string => s.replace(/\s+/g, " ").trim().slice(0, MEMORY_LINE).trim();
const first = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const SWAP: Record<string, string> = {
  i: "you", "i'm": "you're", "i've": "you've", "i'll": "you'll", "i'd": "you'd", am: "are", me: "you", my: "your", mine: "yours", myself: "yourself",
  you: "me", your: "my", yours: "mine", "you're": "I'm", "you are": "I am",
};
/** Openers that are only written with a capital because they came first. */
const OPENERS = /^(?:The|A|An|We|Our|It|There|This|That|He|She|They|His|Her|Their|On|In|At|When|If)\b/;

/** The person's words as the Buddy says them back: "I like tea" is "you like tea". */
export function saidBack(line: string): string {
  return line
    .replace(OPENERS, (w) => w.toLowerCase())
    .replace(/\byou are\b|[A-Za-z']+/gi, (w, at: number) => (at === 0 && w.toLowerCase() === "you" ? "I" : SWAP[w.toLowerCase()] ?? w));
}

/** Things that belong in a password manager, not here. */
const SECRET = /\b(?:pass ?(?:word|code|phrase)|pin(?: code| number)? is|(?:credit|debit|bank) card|card number|cvv|security code|api key|secret key|private key|recovery (?:key|code|phrase)|seed phrase|social security)\b|(?:\d[ -]?){12,}|\bsk-[\w-]{8,}/i;

const CALL = /^(?:call me|my name is|my name's|i am called|i'm called) (.+)$/i;
const ADD = /^(?:remember|don'?t forget|keep in mind|bear in mind)(?: that)?[,:]? (.+)$/i;
const ME = /^(?:what(?:'s| is) my name|do you (?:know|remember) my name|who am i)$/i;
const BORN = /^(?:my birthday(?:'s| is)|i was born)(?: on)? (.+)$/i;
const BORN_NEAR = /^(?:(?:it(?:'s| is)|(today|tomorrow)(?:'s| is)) my birthday(?: (today|tomorrow))?|my birthday(?:'s| is|(?= was yesterday)) (today|tomorrow|was yesterday))$/i;
const LIST = /^(?:what do you (?:remember|know)(?: about me)?|what have i told you|(?:show me |list )?what you (?:remember|know)(?: about me)?|do you (?:remember|know) (?:me|anything about me))$/i;
const CLEAR = /^(?:forget (?:everything|it all|all of (?:it|that)|all about me|everything about me)|clear your memory|wipe your memory)$/i;
const DROP_LAST = /^(?:forget (?:that|it|what i (?:just )?said|the last (?:one|thing))|don'?t remember that)$/i;
const DROP = /^(?:forget|stop remembering|don'?t remember)(?: that| about)? (.+)$/i;

const bare = (s: string): string => s.toLowerCase().replace(/[^a-z0-9 ]+/g, "").replace(/\s+/g, " ").trim();
const isName = (line: string): boolean => /^Call me /.test(line);
const BIRTHDAY = "My birthday is ";
const isBirthday = (line: string): boolean => /^my birthday is /i.test(line);

/** What the person wants to be called, when they have said. */
export function calledFrom(memory: readonly string[]): string {
  return memory.find(isName)?.slice("Call me ".length) ?? "";
}

/** The person's birthday, when they have said, and the words they said it in. */
export function birthdayFrom(memory: readonly string[]): { at: YearDay; said: string } | null {
  const line = memory.find(isBirthday);
  const day = line ? yearDay(line.slice(BIRTHDAY.length).replace(/\.$/, "")) : null;
  return day === "either" ? null : day;
}

/** Keeps the day they were born, in place of one told before. The year is left out. */
function bornOn(day: { at: YearDay; said: string }, memory: readonly string[], now: Date): Remembered {
  const line = BIRTHDAY + day.said, called = calledFrom(memory), away = daysUntil(day.at, now);
  const rest = memory.filter((m) => !isBirthday(m));
  const kept = memory.includes(line);
  if (!kept && rest.length >= MEMORY_MAX) return { memory, line: FULL };
  // What it calls them stays the first thing it knows.
  const at = rest.length && isName(rest[0]) ? 1 : 0;
  return {
    memory: kept ? memory : [...rest.slice(0, at), line, ...rest.slice(at)],
    line: away === 0 ? `Happy birthday${called ? `, ${called}` : ""}.` : `${kept ? "I have that already" : "I'll remember"}: your birthday is ${day.said}, ${awayWords(away)}.`,
    ...(away === 0 ? { glad: true } : {}),
  };
}

/** The line in memory a few words are about, or -1. */
function about(memory: readonly string[], words: string): number {
  const want = bare(words);
  if (!want) return -1;
  if (/^my name$/.test(want)) return memory.findIndex(isName);
  const whole = memory.findIndex((m) => bare(m).includes(want));
  if (whole >= 0) return whole;
  // "Forget about the tea" finds "I like tea".
  const keys = want.split(" ").filter((w) => w.length > 3 || /\d/.test(w) || want.split(" ").length === 1);
  const last = want.split(" ").pop() ?? "";
  const need = keys.length ? keys : [last];
  return memory.findIndex((m) => need.every((k) => bare(m).split(" ").includes(k)));
}

const dropped = (memory: readonly string[], at: number): Remembered => ({
  memory: memory.filter((_, i) => i !== at), line: `Forgotten: ${isName(memory[at]) ? "what to call you" : saidBack(memory[at])}.`, hush: true,
});

/**
 * What to do about something said that is about remembering, or null when it isn't. `latest` is the
 * line remembered last in this talk, which is what "forget that" means.
 */
export function rememberAsked(say: string, memory: readonly string[], latest = "", now: Date = new Date()): Remembered | null {
  const s = say.replace(/’/g, "'").replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "").replace(/^(?:please|can you|could you|and|ok|okay)[, ]+/i, "").replace(/ please$/i, "");
  const same = (line: string): Remembered => ({ memory, line });

  const name = CALL.exec(s);
  if (name) {
    const typed = tidy(name[1]).slice(0, 40).trim();
    const called = typed === typed.toLowerCase() ? typed.split(" ").map(first).join(" ") : first(typed);
    // "Call me a taxi" and "call me later" are not names.
    if (!called || called.split(" ").length > 3 || /^(?:an?|the|later|back|when|if|at|in|on|tomorrow|tonight|now|maybe|crazy|please)\b/i.test(called)) return null;
    return { memory: [`Call me ${called}`, ...memory.filter((m) => !isName(m))].slice(0, MEMORY_MAX), line: `${called} it is. I'll remember.` };
  }
  const near = BORN_NEAR.exec(s);
  if (near) {
    const when = (near[1] ?? near[2] ?? near[3] ?? "today").toLowerCase();
    const at = dayFrom(now, when === "tomorrow" ? 1 : when === "today" ? 0 : -1);
    const known = birthdayFrom(memory);
    return bornOn(known && known.at.month === at.month && known.at.day === at.day ? known : { at, said: dayWords(at) }, memory, now);
  }
  const born = BORN.exec(s);
  const birthday = born ? yearDay(born[1]) : null;
  if (birthday === "either") return same("That could be two days. Say the month by its name, like \"my birthday is 5 March\".");
  if (birthday) return bornOn(birthday, memory, now);
  if (ME.test(s)) {
    const called = calledFrom(memory);
    return same(called ? `You're ${called}.` : "You haven't told me. Say \"call me\" and your name, and I'll remember.");
  }
  if (LIST.test(s)) {
    if (!memory.length) return same("Nothing yet. Say \"remember that\" and what to remember, and I will.");
    const called = calledFrom(memory);
    const rest = memory.filter((m) => !isName(m)).map(saidBack);
    return same([called ? `I call you ${called}.` : "", rest.length ? `You asked me to remember: ${rest.join("; ")}.` : ""].filter(Boolean).join(" "));
  }
  if (CLEAR.test(s)) return memory.length ? { memory: [], line: "All forgotten.", hush: true } : same("There was nothing to forget.");
  if (DROP_LAST.test(s)) {
    const at = memory.indexOf(latest);
    return at < 0 ? null : dropped(memory, at);
  }
  const add = ADD.exec(s);
  if (add) {
    const text = tidy(add[1]);
    // "Remember that as morning" keeps a routine, and "remember to buy milk" is a note.
    if (!text || /^(?:as|to|this|that|it|these|those|me|when|how|the time)\b/i.test(text) || !text.includes(" ")) return null;
    // "Don't forget my birthday" has no day in it.
    if (/^my birthday$/i.test(text)) {
      const day = birthdayFrom(memory);
      return same(day ? `I won't. It's ${day.said}, ${awayWords(daysUntil(day.at, now))}.` : "When is it? Say \"my birthday is\" and the day.");
    }
    if (SECRET.test(text)) return { memory, line: "I won't keep passwords or card numbers. A password manager is the place for those.", hush: true };
    if (CALL.test(text) || BORN_NEAR.test(text) || (BORN.test(text) && yearDay(BORN.exec(text)![1]))) return rememberAsked(text, memory, latest, now);
    if (memory.some((m) => bare(m) === bare(text))) return same("I have that already.");
    if (memory.length >= MEMORY_MAX) return same(FULL);
    return { memory: [...memory, first(text)], line: `I'll remember: ${saidBack(text)}.` };
  }
  const drop = DROP.exec(s);
  if (drop) {
    const at = about(memory, drop[1]);
    if (at < 0) return null;
    return dropped(memory, at);
  }
  return null;
}

/** Reads kept lines back, whatever a file or an older Lens left there. */
export function readMemory(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const one of v) {
    const line = typeof one === "string" ? tidy(one) : "";
    if (line && !out.includes(line)) out.push(line);
    if (out.length === MEMORY_MAX) break;
  }
  return out;
}

/** The lines as a brain is given them. "" when there are none. */
export function memoryFor(memory: readonly string[]): string {
  return memory.length ? `What the person asked you to remember, in their own words. Use it when it helps, and don't recite it:\n${memory.map((m) => `- ${m}`).join("\n")}` : "";
}

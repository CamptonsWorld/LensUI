// Lens Buddy: the words for its sign (sign.ts). "Hold a sign that says back in five", "make it say
// thanks", "hold up my timer", "what does your sign say", "put the sign down". And "I'll be back in ten
// minutes", said on the way out: it holds up when that is, for whoever comes by.
//
// Read with no AI, before its moves and its clothes: what goes on a sign is the person's own words, and
// no order to it. Everything after "that says" is on the sign as it was said.
import { SIGN_MAX, holdsSign, putDownSign, signSays, signText, takeUpSign } from "../sign";
import type { Around, BuddyStyle } from "../types";
import { asWritten, inQuotes } from "./bare";
import { colourOf } from "./dress";
import { numberSaid } from "./games";
import { lengthSaid } from "./lengths";

export interface SignAnswer {
  line: string;
  /** How it looks from now on. Left out where nothing changes. */
  style?: BuddyStyle;
  /** A timer to start first, in seconds. */
  timer?: number;
  /** It tells others that nobody is there. */
  away?: boolean;
}

/** What a sentence about its sign goes by. `person` is what it calls them, or "". */
export interface SignAsk {
  now: BuddyStyle;
  around: Pick<Around, "timer">;
  name: string;
  person: string;
  at?: Date;
}

const SIGN = "(?:sign|placard)";
/** Where words go. A card is one where something is said to be on it. */
const CARD = "(?:(?:cardboard |paper |big |little |small )?(?:sign|placard|card|banner))";
const A = "(?:(?:an?|the|your|that|this|another|one) )";
const HOLD = "(?:hold(?: up| out)?|carry|show(?: me| us)?|put up|put on|try(?: on)?|take(?: up)?|pick up|get|grab|bring(?: back)?|make(?: me| us| yourself)?|give (?:me|us|yourself)|have|raise|lift(?: up)?|wave|wear|stand(?: there)? with)";
const POLITE = /^(?:(?:please|now|ok(?:ay)?|then|can you|could you|will you|would you|you can|i want you to|i'd like you to),? )+/i;
const made = (pattern: string): RegExp => new RegExp(`^(?:${pattern})$`, "i");

const SAYS = made(`${HOLD} ${A}?(?:([a-z]+) )?${CARD}(?: up| out)?,?(?:(?: (?:that|which)| and (?:have|make|let) it)? (?:says?|reads?)| saying| reading| to say| with(?: the)? (?:words?|text)|:)[:,]? (.+)`);
const WITH = made(`${HOLD} ${A}?(?:([a-z]+) )?${CARD}(?: up| out)? with (.+?)( (?:(?:written|drawn|printed) )?on(?: it)?)?`);
const ON = made(`(?:write|put|print|paint|draw|scribble|say|display|show(?: me| us)?|hold up) (.+?) (?:on|onto|with) ${A}(?:([a-z]+) )?${CARD}`);
const CHANGE = made(
  `(?:(?:make|let|have|get) ${A}${CARD} (?:to )?(?:say|read|show)|(?:change|set|switch) (?:(?:the (?:words|text|writing)|what'?s|what is) on )?${A}${CARD} to( say| read| show)?|(?:change|set) what ${A}${CARD} says to|${A}${CARD} should (?:say|read|show)) (.+)`,
);
/** "It" is its sign only while it holds one. */
const CHANGE_IT = made("(?:make|let|have|get) it (?:to )?(?:say|read|show) (.+)");
const READ = made(`(?:what does ${A}${SIGN} (?:say|read|show)|what(?:'s| is) (?:written )?on ${A}${SIGN}|what(?:'s| is) ${A}${SIGN} say(?:ing)?|read(?: me| us)? ${A}${SIGN}(?: to (?:me|us)| out| aloud)?)`);
const HELD = made("what are you holding(?: up)?|what(?:'s| is) that (?:sign|card)|what does (?:it|that) say");
const DOWN = made(
  `(?:put|take|lay|set|bring|get) (?:(?:down|away) ${A}${SIGN}|${A}${SIGN} (?:down|away|back|off))|(?:drop|lose|lower|hide|remove|ditch|bin|wipe|clear|let go of|put away|take off|take down|(?:stop|quit) (?:holding|showing)(?: up)?|(?:don'?t|do not) hold(?: up)?) ${A}${SIGN}|no (?:more )?signs?`,
);
const DOWN_IT = made("(?:put|take|lay|set) (?:it|that) (?:down|away)|(?:put|take) (?:down|away) (?:it|that)");
const AGAIN = made(`${HOLD} ${A}(?:([a-z]+) )?${SIGN}(?: (?:up|again|back|out|for me|in the air))*`);
const CLOCK = made("hold up (?:the time|the clock|a clock)|be (?:a|my|the) clock");
const IN_QUOTES = made("(?:hold|put) up ([\"“].+[\"”])");
/** "Hold the timer" is Lens's own way to pause it, so this one is held up. */
const MY_TIMER = made("(?:hold|put) up (?:the|my) (?:timer|count ?down)(?: on a sign)?");
const COUNT = made(`(?:count ?down(?: from| for)?|count) (.+?)(?: (?:on|with) ${A}${CARD})?`);
const TIMER_ON = made(`(?:(?:set|start|hold up|show|give me) )?(?:an? )?(?:(.+?)(?: long)? (?:timer|count ?down)|(?:timer|count ?down) (?:for|of|from) (.+?))( (?:on|with) ${A}${CARD})?`);

/** What a sign can show besides words, however it is asked for. */
const THE_TIME = made("(?:the |what )(?:current |right )?time(?: it is| now)?|(?:a|the) clock");
const THE_TIMER = made("(?:my|the|your|a) (?:timer|count ?down)|(?:how (?:long|much time)(?: is| i have)?|what'?s|the time) left(?: on (?:my|the) timer)?");
const A_TIMER = made("(?:an? |my |the )?(?:(.+?)(?: long)? (?:timer|count ?down)|(?:timer|count ?down) (?:for|of|from) (.+))");

/** Pictures people ask for on one. */
const DRAWN: Record<string, string> = {
  heart: "❤️", "big heart": "❤️", smile: "🙂", smiley: "🙂", "smiley face": "🙂", "happy face": "😀", "sad face": "🙁", wink: "😉", star: "⭐", "thumbs up": "👍", "thumbs down": "👎",
  "question mark": "?", "exclamation mark": "!", sun: "☀️", moon: "🌙", rainbow: "🌈", rocket: "🚀", fire: "🔥", flame: "🔥", coffee: "☕", "cup of coffee": "☕", "cup of tea": "🍵",
  pizza: "🍕", cake: "🎂", "birthday cake": "🎂", "christmas tree": "🎄", snowflake: "❄️", snowman: "⛄", ghost: "👻", pumpkin: "🎃", cat: "🐱", dog: "🐶", unicorn: "🦄", crown: "👑", trophy: "🏆",
  tick: "✅", "check mark": "✅", cross: "❌", "music note": "🎵", "lightning bolt": "⚡", clover: "🍀", flower: "🌸", "peace sign": "✌️", skull: "💀", poop: "💩", eyes: "👀", "party popper": "🎉",
};
const drawn = (words: string): string | null => {
  const what = words.toLowerCase().replace(/^(?:an?|the|some) /, "");
  return Object.hasOwn(DRAWN, what) ? DRAWN[what] : null;
};

const clock = (at: Date): string => at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** A place the person has gone to, and how a sign puts it. Whatever is nobody else's business is "Back soon". */
const GONE: readonly (readonly [RegExp, string])[] = [
  [/^(lunch|dinner|breakfast)(?: break)?$/, "At $1"],
  [/^(?:(?:coffee|tea|lunch) )?break$/, "On a break"],
  [/^(coffee|tea|food|groceries|a drink)$/, "Getting $1"],
  [/^(walk|run|ride|bike ride|swim|smoke|drive|hike)$/, "Out for a $1"],
  [/^(meeting)$/, "Out at a $1"],
  [/^(gym|shops|shop|store|office)$/, "At the $1"],
  [/^nap$/, "Having a nap"],
  [/^(?:toilet|bathroom|loo|restroom|shower|doctors?|doctor'?s|dentist|bit|minute|moment|second|sec|while)$/, "Back soon"],
];
const PLACES = "(?:an? |my |some |the )?(?:quick |short |little )?";
const I = "(?:(?:i['’]?m|i am|we['’]?re|we are) )?";
const LEAVING = "(?:(?:going|heading|off|out|popping|nipping|stepping|running|gone|leaving)(?: (?:out|off|away))?)";
const BACK = "(?:,? (?:and )?(?:(?:i['’]?ll|i will|we['’]?ll) be |be )?back (in|at|by) (.+))?";
const GOING = made(`${I}${LEAVING} (?:to(?: (?:get|have|grab|make|take))?|for|on) ${PLACES}([a-z' ]+?)${BACK}`);
const TAKING = made(`${I}(?:taking|having|going to take|going to have|on) (?:an? |my )(?:quick |short |little )?((?:lunch |coffee |tea )?break|nap)${BACK}`);
const HOME = made(`${I}(?:going|heading|off) home(?: now)?`);
const BACK_IN = made("(?:(?:i['’]?ll|i will|i['’]?m going to|i['’]?m gonna|we['’]?ll) )?(?:be )?(?:right )?back (in|within|at|by|after) (?:about |around )?(.+)");
const BACK_SOON = made(`(?:(?:i['’]?ll|i will|i['’]?m going to|i['’]?m gonna) )?be (?:right back|back soon)|(?:right )?back soon|brb|afk|${I}(?:stepping|popping|nipping|heading) (?:out|away)`);
const SOON = /^(?:an?|no|just a) (?:bit|sec|second|moment|minute|min|while|few(?: minutes)?|jiffy|time|couple(?: of minutes)?)$/;
const A_TIME = /^(?:noon|midnight|lunch|dinner|\d{1,2}(?:[:.]\d{2})?(?: ?(?:[ap]\.?m\.?|o'?clock))?|(?:half|a? ?quarter) (?:past|to) [a-z\d]+|[a-z]+(?:[ -](?:thirty|fifteen|forty[ -]five|o'?clock))?)$/i;

/** "In ten minutes" as the time that will be, "at four" as it was said, and anything vague as "soon". Null for what is no time. */
function backWords(how: string, when: string, at: Date): string | null {
  const said = when.toLowerCase().trim();
  if (/^(?:in|within)$/i.test(how)) {
    if (SOON.test(said)) return "Back soon";
    const minutes = numberSaid(said), seconds = lengthSaid(said) ?? (minutes ? minutes * 60 : null);
    return !seconds ? null : seconds < 60 ? "Back soon" : `Back at ${clock(new Date(at.getTime() + seconds * 1000))}`;
  }
  const time = A_TIME.exec(said);
  if (!time || (/^[a-z]+$/.test(said) && !/^(?:noon|midnight|lunch|dinner)$/.test(said) && !numberSaid(said))) return null;
  return `Back ${how.toLowerCase()} ${when.trim().replace(/\b([ap])\.?m\.?$/i, (m) => m.toUpperCase().replace(/\./g, ""))}`;
}

/** Said on the way out: what the sign says to whoever comes by, or null. */
function leaving(say: string, at: Date): string | null {
  if (BACK_SOON.test(say)) return "Back soon";
  const back = BACK_IN.exec(say);
  if (back) return backWords(back[1], back[2], at);
  if (HOME.test(say)) return "Gone home";
  const [, to, how, when] = GOING.exec(say) ?? TAKING.exec(say) ?? [];
  const place = to && GONE.find(([says]) => says.test(to.toLowerCase()));
  if (!place) return null;
  const words = to.toLowerCase().replace(place[0], place[1]);
  const till = how && when ? backWords(how, when, at) : "";
  if (till === null) return null;
  return !till ? words : words === "Back soon" ? till : `${words}. ${till}`;
}

/** What the person wants with its sign and what it says to that, or null where the sentence is about something else. */
export function signAsked(say: string, { now, around, name, person, at = new Date() }: SignAsk): SignAnswer | null {
  const whole = say.replace(/\s+/g, " ").trim(), asks = POLITE.test(whole) && whole.endsWith("?");
  const said = whole.replace(POLITE, ""), plain = said.replace(/[.!?]+$/, "").replace(/,? (?:please|for me|now)$/i, "");
  const up = holdsSign(now);

  const hold = (to: Parameters<typeof takeUpSign>[1], colour?: string): BuddyStyle => {
    const style = takeUpSign(now, to), tint = colour ? colourOf(colour.toLowerCase()) : null;
    return tint ? { ...style, wearColour: { ...style.wearColour, hand: tint } } : style;
  };
  const words = (text: string, colour?: string): SignAnswer => {
    const long = [...text].length;
    if (long > SIGN_MAX) return { line: `That's ${long} letters, and ${SIGN_MAX} fit on my sign. Make it a little shorter.` };
    return { style: hold({ words: text }, colour), line: `My sign says "${text}"${text.endsWith(".") ? "" : "."}` };
  };
  const theTimer = (colour?: string): SignAnswer => ({
    style: hold({ shows: "timer" }, colour),
    line: around.timer ? "I'll hold up what's left on your timer." : "No timer is running now. I'll hold up the next one, for as long as it runs.",
  });
  const newTimer = (long: string | undefined, colour?: string): SignAnswer | null => {
    const timer = long ? lengthSaid(long) : null;
    return timer ? { style: hold({ shows: "timer" }, colour), timer, line: "Starting now. I'll hold up what's left." } : null;
  };
  /** What was asked to be on it: something it knows, or the words themselves. With `sure`, whatever it is goes on it. */
  const put = (what: string, sure: boolean, colour?: string): SignAnswer | null => {
    const thing = what.replace(/[.!?]+$/, "");
    if (THE_TIME.test(thing)) return { style: hold({ shows: "time" }, colour), line: `I'm a clock now: ${clock(at)}.` };
    if (THE_TIMER.test(thing)) return theTimer(colour);
    const long = A_TIMER.exec(thing), timer = long && newTimer(long[1] ?? long[2], colour);
    if (timer) return timer;
    if (/^my name$/i.test(thing)) return person ? words(person, colour) : { line: "I don't know your name yet. Say \"call me\" and your name first." };
    if (/^your name$/i.test(thing)) return words(name, colour);
    const picture = drawn(thing);
    if (picture) return words(picture, colour);
    // "Write it on your sign": what "it" is, nobody has said.
    if (/^(?:it|that|this|something)$/i.test(thing)) return { line: "Tell me the words, like \"hold a sign that says back in five\"." };
    return sure || inQuotes(what) !== null ? words(asWritten(what, asks), colour) : null;
  };
  /** A word before "sign" is its colour. Before anything else, that is another kind of sign: a road sign, a neon sign. */
  const fits = (word: string | undefined): boolean => !word || colourOf(word.toLowerCase()) !== null;

  const says = SAYS.exec(said);
  if (says && fits(says[1])) return put(says[2], true, says[1]);
  const change = CHANGE.exec(said);
  // "Change the sign to red" is about its colour (dress.ts).
  if (change && !(!change[1] && / to [a-z]+$/i.test(plain) && colourOf(change[2].toLowerCase()))) return put(change[2], true);
  const it = up ? CHANGE_IT.exec(said) : null;
  if (it) return put(it[1], true);
  const on = ON.exec(plain);
  if (on && fits(on[2])) return put(on[1], true, on[2]);
  const has = WITH.exec(plain);
  if (has && fits(has[1])) return put(has[2], !!has[3], has[1]);

  if (READ.test(plain) || (up && HELD.test(plain))) {
    if (!up) return { line: "I'm not holding one. Say \"hold a sign that says back in five\" and I will." };
    const { shows } = now.sign, text = signText(now.sign, around, at);
    if (shows === "words") return { line: `It says ${signSays(now.sign)}.` };
    if (shows === "time") return { line: `It shows the time: ${text}.` };
    return { line: around.timer ? `It shows your timer: ${text}${around.timer.done ? "" : " left"}.` : "It's for your timer, and none is running now." };
  }
  if (DOWN.test(plain) || (up && DOWN_IT.test(plain))) return up ? { style: putDownSign(now), line: "The sign is down." } : { line: "I'm not holding one." };
  const again = AGAIN.exec(plain);
  if (again && fits(again[1])) {
    const { sign } = now, fresh = sign.shows === "words" && !sign.words;
    return { style: hold({}, again[1]), line: fresh ? "Here it is. Say \"make the sign say\" and your words." : `My sign ${sign.shows === "words" ? "says" : "shows"} ${signSays(sign)}.` };
  }
  const quoted = IN_QUOTES.exec(said);
  if (quoted) return put(quoted[1], true);
  if (CLOCK.test(plain)) return put("the time", true);
  if (MY_TIMER.test(plain)) return theTimer();
  const count = COUNT.exec(plain), timer = count && newTimer(count[1]);
  if (timer) return timer;
  const shown = TIMER_ON.exec(plain);
  // "Set a ten minute timer" is Lens's own. On a sign, or held up, it is this.
  if (shown && (shown[3] || /^hold up /i.test(plain))) return newTimer(shown[1] ?? shown[2]);

  const gone = leaving(plain, at);
  return gone ? { ...words(gone), line: `See you ${/Back (?:at|by|after)/.test(gone) ? "then" : "soon"}. My sign says "${gone}".`, away: true } : null;
}

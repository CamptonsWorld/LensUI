// Lens Buddy: the words for its moves. Its own and the ones the person taught it, one of them or a row:
// "wave", "do ten jumping jacks", "dab, then do a backflip and take a bow". A sentence is only taken
// for moves when every part of it is one, so "play some music and dance" is left to the rest of the talk.
import type { Playable } from "../engine";
import { lasting, moveById, shorter, times, type LongMove, type MoveId } from "../moves";
import { TAUGHT_SECONDS, type TaughtMove } from "../taught";
import { bare } from "./bare";
import { COPY_SAYS, taughtAsked } from "./copying";
import { FIVE_SAYS } from "./fives";

interface Way {
  move: MoveId | "stand" | readonly MoveId[];
  said: RegExp;
  line: string;
  /** For the screen, not said aloud. */
  quiet?: boolean;
}

/** "Do a backflip", "show me the backflip", "a backflip", "backflips": a thing that is done. */
const does = (names: string, more = ""): RegExp =>
  new RegExp(`^(?:(?:do|perform|try|show(?: (?:me|us))?|give(?: (?:me|us))?|let's see|let me see) )?(?:(?:a|an|the|some|your|your best|one more|another|one) )?(?:${names})(?:e?s)?(?: (?:move|dance|trick|pose)s?)?$${more ? `|^(?:${more})$` : ""}`);

const TRICKS: readonly MoveId[] = ["backflip", "twirl", "moonwalk", "kick", "airGuitar", "robot", "chicken", "floss"];
const DANCES: readonly MoveId[] = ["dance", "disco", "twist", "floss", "robot", "chicken", "moonwalk"];

/** What each is called, and what it says as it does it. A word that means more than a move needs the words that make it one. */
const WAYS: readonly Way[] = [
  { move: "hello", said: does("wave", "(?:wave|say (?:hi|hello))(?: (?:to|at) (?:me|us))?|wave hello"), line: "Hello." },
  { move: DANCES, said: does("dance", "(?:let's |go on and )?dance(?: with me)?|bust a move"), line: "This is my favourite one." },
  { move: "jump", said: does("jump", "jump(?: up(?: and down)?)?|hop"), line: "Up." },
  { move: "bow", said: does("bow", "(?:take|make) (?:a|your|another) bow|bow(?: down)?|curtsy"), line: "Thank you." },
  { move: "cheer", said: does("cheer", "hooray|hurray|hurrah|cheer(?: for me)?"), line: "Well done." },
  { move: "clap", said: /^(?:clap|clap your hands|applaud|give (?:me |us )?a round of applause)$/, line: "Bravo." },
  { move: "salute", said: does("salute", "stand to attention"), line: "At your service." },
  { move: "laugh", said: /^(?:laugh|have a laugh|giggle)$/, line: "That's a good one." },
  { move: "yawn", said: does("yawn"), line: "Excuse me." },
  { move: "peek", said: /^(?:peek|have a peek|take a peek)$/, line: "I see you." },
  { move: "doze", said: /^(?:doze(?: off)?|nod off|have a nap|take a nap)$/, line: "I was only resting my eyes." },
  { move: "sleep", said: /^(?:sleep|(?:go to|get some) (?:sleep|bed|rest)|fall asleep|time for bed|(?:you can|you may) (?:go to )?sleep)(?: now)?$/, line: "Good night. Talk to me when you want me." },
  { move: "stretch", said: /^(?:wake up|rise and shine|are you awake|get up)$/, line: "I'm up." },
  { move: "pat", said: /^(?:(?:good|who'?s a good) (?:boy|girl|buddy)|(?:here'?s |have )?(?:a )?(?:head )?pat(?: pat)?(?: on the head)?|head pats|(?:can i |let me )?(?:pat|pet|stroke|rub) (?:you|your head)(?: on the head)?)$/, line: "That's nice." },
  { move: "smile", said: /^(?:(?:good|great|nice) (?:job|work|one)|(?:very )?well done|nicely done)$/, line: "Thank you." },
  { move: "nod", said: does("nod", "nod(?: your head)?"), line: "Yes." },
  { move: "shake", said: /^shake your head$/, line: "No." },
  { move: "shrug", said: does("shrug", "shrug(?: your shoulders)?"), line: "Who knows." },
  { move: "stretch", said: does("stretch", "have a stretch|stretch(?: out| yourself)?"), line: "That feels better." },
  { move: "smile", said: does("smile"), line: "Like this." },
  { move: "winkRight", said: does("wink", "wink(?: at (?:me|us))?"), line: "Between us." },
  { move: "blink", said: does("blink"), line: "Did you see that?" },
  { move: "lookAround", said: /^(?:look|have a look) (?:a)?round$/, line: "All clear." },
  // Hands.
  { move: "highFive", said: does("hi(?:gh)? ?-?(?:five|5)", "(?:let's |can (?:i|we) )?(?:(?:have|get|do) )?(?:a |another )?hi(?:gh)? ?-?(?:five|5)|(?:give me|gimme|slap me) (?:(?:a |another )?(?:hi(?:gh)? ?-?)?(?:five|5))|up (?:top|high)"), line: FIVE_SAYS.highFive.up },
  { move: "fistBump", said: does("(?:fist|knuckle) ?-?bump", "(?:let's |can we )?(?:bump fists|fist ?-?bump)|pound it|(?:give me |gimme )(?:some |your )?knuckles"), line: FIVE_SAYS.fistBump.up },
  { move: "downLow", said: /^down low$/, line: FIVE_SAYS.downLow.up },
  { move: "thumbsUp", said: does("thumbs? ?-?up", "put your thumbs? up"), line: "You've got this." },
  { move: "heart", said: does("big heart|heart", "make (?:me |us )?a (?:big )?heart(?: with your (?:arms|hands))?|(?:i|we) (?:really )?love (?:you|u)(?: so much| too| loads)?"), line: "Right back at you." },
  { move: "kiss", said: /^(?:(?:blow|send|give) (?:me|us) )?(?:a |some )?kiss(?:es)?$|^blow (?:a )?kiss(?:es)?$|^mwah$/, line: "Did you catch it?" },
  { move: "hug", said: /^(?:hug(?: me| us)?|(?:(?:give|send) (?:me|us) |i need |i could (?:use|do with) |can i (?:have|get) |i want )?(?:a |some )?(?:big |little |group )?hugs?)$/, line: "Come here." },
  { move: "flex", said: does("flex", "flex(?: your (?:muscles?|arms?|biceps?))?|show (?:me|us) your (?:muscles|biceps|guns)"), line: "Look at these." },
  { move: "shush", said: /^(?:sh{2,}|do (?:a )?(?:shush|shh+))$/, line: "Not a word.", quiet: true },
  { move: "facepalm", said: does("face ?-?palm"), line: "Oh dear." },
  { move: "point", said: /^(?:point|do a point|point at (?:something|me))$/, line: "Over there." },
  { move: "sulk", said: /^(?:sulk|pout|have a sulk|be (?:grumpy|moody|cross|sulky))$/, line: "I'm not talking to you." },
  // The whole body.
  { move: "sit", said: /^(?:sit(?: (?:yourself )?down)?(?: (?:here|there|with me|on the (?:floor|ground)|cross-?legged))?|(?:take|have|grab) a seat|have a sit(?:-| )?down|take the weight off your feet)$/, line: "That's better." },
  { move: "stand", said: /^(?:stand(?: back)? up|stand|(?:get |be )?(?:back )?on your feet|up you get|stop sitting(?: down| there)?)$/, line: "Up I get." },
  { move: "backflip", said: does("(?:back ?-?)?flip|(?:back(?:wards)? )?somersault"), line: "Stand back." },
  { move: "twirl", said: does("spin|twirl|pirouette|twizzle|360", "(?:spin|twirl|turn|whirl) (?:a)?round"), line: "Round I go." },
  { move: "kick", said: does("(?:karate |kung fu |ninja |side |high |roundhouse )?kick", "do (?:some )?(?:karate|kung fu)"), line: "Mind the furniture." },
  { move: "jacks", said: does("jumping ?jack|star jump"), line: "Count with me." },
  { move: "squats", said: does("(?:deep )?squat", "squat(?: down)?"), line: "Count with me." },
  { move: "balance", said: /^(?:(?:do|try) (?:a |the |your )?(?:tree pose|balance)|tree pose|(?:keep your )?balance|(?:stand|balance|hop) on (?:one|1) (?:leg|foot))$/, line: "Nobody breathe." },
  { move: "float", said: does("float", "(?:float|hover|levitate|meditate)(?: up)?(?: in (?:the |mid ?-?)air)?|defy gravity"), line: "I feel lighter already." },
  { move: ["float", "balance"], said: /^(?:(?:do|try|show (?:me|us)) )?(?:some |a bit of |your |a )?yoga(?: poses?)?$/, line: "I've been practising." },
  { move: "run", said: /^(?:(?:run|jog)(?: on the spot| in place)?|(?:go for|have) a (?:run|jog)|go (?:running|jogging))$/, line: "Off I go." },
  { move: "superhero", said: does("super ?hero pose|hero pose|power pose", "strike a pose|be (?:a |my )?super ?hero"), line: "To the rescue." },
  // Dances.
  { move: "moonwalk", said: does("moon ?-?walk"), line: "Smooth." },
  { move: "robot", said: /^(?:(?:do|dance) (?:the |a |your )?|dance like a |move like a )robot(?: dance)?$|^(?:a |the )?robot dance$/, line: "Beep. Boop." },
  { move: "floss", said: does("floss"), line: "Left, right, left." },
  { move: "dab", said: does("dab"), line: "Too easy." },
  { move: "airGuitar", said: does("air ?-?guitar", "play (?:the |some |your )?(?:air ?-?)?guitar|rock out|shred"), line: "Turn it up." },
  { move: "disco", said: /^(?:(?:do|dance) (?:the |some |a )?)disco(?: dances?| dancing)?$|^(?:a |the |some )?disco (?:dance|dancing)$/, line: "Someone find a mirror ball." },
  { move: "chicken", said: /^(?:do|dance) (?:the |a |your )?(?:funky )?chicken(?: dance)?$|^(?:a |the )?chicken dance$|^dance like a chicken$/, line: "Don't tell anyone." },
  { move: "twist", said: /^(?:(?:do|dance) (?:the |a )|let's |the |a )?twist(?: and shout)?$/, line: "Down we go." },
  { move: TRICKS, said: /^(?:(?:do|show (?:me|us)|perform) )?(?:(?:a|another|your best|your|some) )?(?:party )?tricks?$|^show off(?: a bit)?$|^(?:entertain|impress|amuse) (?:me|us)$|^do something (?:fun|funny|cool|silly|crazy|amazing|impressive)$/, line: "Watch this." },
];

/** Something it was asked to do with its body, and what it says as it does. */
export interface Moving {
  moves: readonly Playable[];
  line: string;
  quiet?: boolean;
}

const wayFor = (s: string): Way | null => WAYS.find((w) => w.said.test(s)) ?? null;

/** "Waving", "doing a backflip", "taking a bow" as an order: the first word without its ending, whichever way it was put on. */
function ordered(doing: string): readonly string[] {
  const [, stem = "", rest = ""] = /^([a-z]{2,})ing\b(.*)$/.exec(doing) ?? [];
  return stem ? [`${stem}${rest}`, `${stem}e${rest}`, `${stem.replace(/(.)\1$/, "$1")}${rest}`] : [];
}
/** Which of its moves that is, as an order or as something being done: "wave", "waving", "doing the robot". The first where it could be any of several. */
export function moveNamed(words: string): MoveId | null {
  const s = bare(words), way = [s, ...ordered(s), `do ${s}`].reduce<Way | null>((got, one) => got ?? wayFor(one), null);
  if (!way || way.move === "stand") return null;
  return typeof way.move === "string" ? way.move : way.move[0];
}

const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const NUMBER = `\\d{1,4}|${NUMBERS.slice(1).join("|")}|thirty|fifty|(?:a |one )?hundred|a couple(?: of)?|a few|a dozen`;
const numbered = (word: string): number =>
  /^\d+$/.test(word) ? Number(word) : /couple/.test(word) ? 2 : /few/.test(word) ? 3 : /dozen/.test(word) ? 12 : /hundred/.test(word) ? 100 : ({ thirty: 30, fifty: 50 }[word] ?? NUMBERS.indexOf(word));
const FIRST = new RegExp(`^(do |perform |give (?:me|us) |show (?:me|us) |take )?(${NUMBER}) (?:more |different )?(.+)$`);
const AFTER = new RegExp(`^(.+?),? (?:(${NUMBER}) times|(once)|(twice))$`);
const FOR = new RegExp(`^(?:keep |hold )?(.+?) for (?:(half a|a|an|${NUMBER}) (second|minute)s?|(a bit|a while|a moment))$`);
const ON = /^(?:keep (?:on )?(.+)|(.+?) (?:until|till) i (?:say stop|tell you to stop))$/;

/** It does no more than this many of one thing, or this long of all of it, in one go. */
export const MOST_TIMES = 20;
export const MOST_SECONDS = 60;
const ON_S = 30, BIT_S = 10;
/** Dancing for a while is a few different dances, each for about this long. */
const DANCE_S = 9;

/** How long each takes. Getting up counts as none of it. */
const secondsOf = (m: Playable): number => (m === "stand" ? 0 : typeof m === "string" ? moveById(m).seconds : "seconds" in m ? m.seconds : TAUGHT_SECONDS);
const longOf = (moves: Moving["moves"]): number => moves.reduce((all, m) => all + secondsOf(m), 0);

/** Any of several, by chance, and each of them once before one comes again. */
function* anyOf(several: readonly MoveId[], pick: () => number): Generator<MoveId, never> {
  for (;;) {
    const left = [...several];
    while (left.length) yield left.splice(Math.min(left.length - 1, Math.floor(pick() * left.length)), 1)[0];
  }
}

/** As much of a row as it does in one go: whatever goes on the longest gives way first, a little at a time, and what still doesn't fit is left out. */
function inOneGo(row: Moving["moves"]): Moving["moves"] {
  const some = [...row];
  for (;;) {
    // Coming to rest takes a moment more than what was asked for.
    const over = longOf(some) - MOST_SECONDS - 0.5;
    if (over <= 0) return some;
    let at = -1, seconds = BIT_S;
    for (const [i, m] of some.entries()) if (typeof m !== "string" && "move" in m && m.seconds > seconds) [at, seconds] = [i, m.seconds];
    if (at < 0) some.pop();
    else some[at] = shorter(some[at] as LongMove, Math.max(BIT_S, seconds - Math.min(over, 5)));
  }
}

/** One thing it is to do, as often or as long as was said. */
function part(s: string, taught: readonly TaughtMove[], pick: () => number): Moving | null {
  /** What that is: one the person taught it, or one of its own or any of several. */
  const thing = (say: string): { own: TaughtMove } | Way | null =>
    ((own) => (own ? { own } : null))(taughtAsked(say, taught)) ?? wayFor(say) ?? wayFor(`do ${say}`) ?? ordered(say).reduce<Way | null>((got, one) => got ?? wayFor(one), null);
  const once = (say: string): Moving | null => {
    const it = thing(say);
    if (!it) return null;
    return "own" in it ? { moves: [it.own], line: COPY_SAYS.yours } : { moves: [typeof it.move === "string" ? it.move : anyOf(it.move, pick).next().value], line: it.line, quiet: it.quiet };
  };
  const often = (say: string, n: number): Moving | null => {
    const it = thing(say);
    if (!it || n < 1 || ("move" in it && (it.move === "sleep" || it.move === "stand"))) return null;
    const most = Math.min(n, MOST_TIMES), any = "move" in it && typeof it.move !== "string" ? anyOf(it.move, pick) : null;
    const one = "own" in it ? it.own : (it.move as MoveId);
    const all = any ? Array.from({ length: most }, () => any.next().value) : typeof one === "string" ? times(one, most) : Array.from({ length: most }, () => one);
    const moves = inOneGo(all), did = moves.length < all.length ? moves.length : most;
    if (did < n) return { moves, line: `I'll do ${NUMBERS[did]}. That's my limit.` };
    return { moves, line: "own" in it ? COPY_SAYS.yours : any && n > 1 ? "I know a few." : n > 2 ? "Count with me." : it.line };
  };
  const long = (say: string, wanted: number): Moving | null => {
    const it = thing(say), seconds = Math.min(wanted, MOST_SECONDS);
    if (!it) return null;
    if ("own" in it) return { moves: Array.from({ length: Math.max(1, Math.round(seconds / TAUGHT_SECONDS)) }, () => it.own), line: COPY_SAYS.yours };
    if (it.move === "sleep" || it.move === "stand") return null;
    if (typeof it.move === "string") return { moves: inOneGo(lasting(it.move, seconds)), line: it.line };
    const moves: Moving["moves"][number][] = [];
    for (const move of anyOf(it.move, pick)) {
      const left = seconds - longOf(moves);
      if (moves.length && left < DANCE_S / 3) break;
      moves.push(...lasting(move, Math.min(left, DANCE_S)));
    }
    return { moves: inOneGo(moves), line: seconds > DANCE_S ? "I know a few." : it.line };
  };
  const whole = once(s);
  if (whole) return whole;
  const after = AFTER.exec(s);
  if (after) return often(after[1], after[3] ? 1 : after[4] ? 2 : numbered(after[2]));
  const during = FOR.exec(s);
  if (during) return long(during[1], during[4] ? BIT_S : (during[2] === "half a" ? 0.5 : /^an?$/.test(during[2]) ? 1 : numbered(during[2])) * (during[3] === "minute" ? 60 : 1));
  const on = ON.exec(s);
  if (on) return long(on[1] ?? on[2], ON_S);
  const first = FIRST.exec(s);
  return first ? often(first[3], numbered(first[2])) : null;
}

const NEXT = /,? (?:and )?then,? |,? followed by |,? (?:and )?after that,? |; |, (?:and )?| and (?:then )?/g;
/** No sentence that is a row of moves is longer than this, or has more parts. */
const ROW_LONG = 220, ROW_PARTS = 10;

/** Its moves asked for in a sentence, in order, or null where any of it is something else. While it `sits`, "get up" is out of its seat. */
export function movingAsked(say: string, taught: readonly TaughtMove[] = [], pick: () => number = Math.random, sits = false): Moving | null {
  const all = bare(say).replace(/^first,? /, ""), s = sits ? all.replace(/\bget up\b/g, "stand up") : all;
  if (!s || s.length > ROW_LONG) return null;
  const whole = part(s, taught, pick);
  if (whole) return whole;
  const gaps = [...s.matchAll(NEXT)];
  if (!gaps.length || gaps.length >= ROW_PARTS) return null;
  // A name can have an "and" in it, so the longest piece that is a move is taken each time.
  const moves: Moving["moves"][number][] = [];
  let from = 0, i = 0;
  while (from < s.length) {
    let found = false;
    for (let j = gaps.length; j >= i && !found; j--) {
      const piece = s.slice(from, j < gaps.length ? gaps[j].index : undefined).replace(/^(?:finish|end) (?:with|on) /, "").trim();
      const got = piece ? part(piece, taught, pick) : null;
      if (!got) continue;
      moves.push(...got.moves);
      from = j < gaps.length ? gaps[j].index + gaps[j][0].length : s.length;
      i = j + 1;
      found = true;
    }
    if (!found) return null;
  }
  // Nothing comes after it has gone to sleep, and however long the row is, it does get there.
  const bed = moves.indexOf("sleep");
  return { moves: bed < 0 ? inOneGo(moves) : [...inOneGo(moves.slice(0, bed)), "sleep"], line: "Here goes." };
}

/** Told to stop moving: "stand still", "stop dancing". */
export function stillAsked(say: string): boolean {
  const s = bare(say), [, what = ""] = /^(?:stop|quit|no more|enough|that's enough) (.+)$/.exec(s) ?? [], move = what && moveNamed(what);
  return /^(?:(?:stand|hold|stay|keep|be) still|freeze|(?:stop|quit) moving(?: (?:a)?round| about)?)$/.test(s) || (!!move && move !== "sleep");
}

/** One of its own moves the person asked it for by name, and what it says as it does it. */
export function moveAsked(say: string): { move: MoveId | "stand"; line: string } | null {
  const got = movingAsked(say, [], () => 0), only = got?.moves.length === 1 ? got.moves[0] : null;
  return got && typeof only === "string" ? { move: only, line: got.line } : null;
}

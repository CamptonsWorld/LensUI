// Lens Buddy: the words for what it does together with the person: "breathe with me", "stretch my neck",
// "rest my eyes with me for a minute". Read with no AI, like its moves. Each becomes a plan: what to do,
// for how long, and what is said as it begins. The poses are in src/buddy/together.ts, and the clock is
// in session.ts. Pure.
//
// It says what to do and when to stop, and never what that is good for (docs/plans/buddy-breathe-and-stretch.md).
import { STRETCHES, lengthOf, type Plan, type Step, type TogetherKind } from "../together";
import { bare } from "./bare";
import { numberSaid } from "./games";
import { lengthSaid } from "./lengths";
import type { Offer } from "./machine";

/** Seconds in, held, out, and held again. */
export type Pace = readonly [number, number, number, number];
export const PACES = { even: [5, 0, 5, 0], box: [4, 4, 4, 4], long: [4, 7, 8, 0] } as const satisfies Record<string, Pace>;
export type PaceId = keyof typeof PACES;
export type StretchPart = "neck" | "shoulders" | "wrists" | "back";

/** What was asked for. Without `seconds` it goes on for as long as it usually does. */
export type TogetherAsk =
  | { kind: "breathe"; pace: PaceId; seconds: number | null; breaths?: number }
  | { kind: "stretch"; part: StretchPart | null; seconds: number | null }
  | { kind: "eyes"; seconds: number | null };

/** As long as it goes on for, at the most, and how long that is when nobody says. */
export const LONGEST_S = 600;
const USUAL_S = { breathe: 120, stretch: 120, part: 60, eyes: 20 } as const;
/** The 4-7-8 way is meant for four breaths. */
const LONG_BREATHS = 4;
/** "A deep breath", "a few breaths". */
const FEW_BREATHS = 3;

// ── What was asked for ───────────────────────────────────────────────────────────────────────────

const LEAD = /^(?:let'?s|let us|shall we|can we|could we|we should|i (?:want|need|have|would like) to|i'd like to|i wanna|i need|help me(?: to)?|time (?:to|for))\s+/;
const TAIL = /\s+(?:together(?: with (?:me|you))?|along(?: with me)?|with (?:me|you))$/;
const DO = "(?:(?:do|start|begin|try|take|have|play|give me|show me|lead|guide me through|take me through) )?";
const SOME = "(?:(?:an?|the|some|a few|another|my|your|one more) )?";
const KIND_OF = "(?:(?:short|quick|little|guided|good|proper|simple|gentle|slow|deep) )*";
const SESSION = "(?: (?:exercises?|session|break|routine|practice|techniques?))?";

const BREATHING = new RegExp(`^(?:breathe(?: (?:slowly|deeply|in and out))?|${DO}${SOME}${KIND_OF}breath(?:ing| ?work)${SESSION}|${DO}${SOME}${KIND_OF}meditation${SESSION}|calm me down|(?:guide|slow(?: down)?) my breathing(?: down)?|breathe for me)$`);
/** Said alone, these are to the Buddy itself. */
const BREATHING_TOO = /^(?:calm down|relax|unwind|meditate|slow down|settle down|de-?stress|wind down|chill(?: out)?)$/;
const BREATHS = /^(?:(?:take|do|have) )?(?:(an?|one|a few|a couple(?: of)?|some|\d+|[a-z]+) )?(?:(?:more|deep|slow|long|big|good) )*breaths?$/;
const BOX = new RegExp(`^${DO}${SOME}${KIND_OF}(?:box|square|four square) breath(?:ing|e)?${SESSION}$|^breathe in a (?:box|square)$`);
const LONG = new RegExp(`^${DO}${SOME}(?:breathe )?(?:4[- ,]*7[- ,]*8|four[- ,]+seven[- ,]+eight)(?: breath(?:ing|s|e)?)?${SESSION}$`);
const STRETCHING = new RegExp(`^${DO}${SOME}${KIND_OF}(?:stretch(?:es|ing)?(?: out)?|desk (?:stretch(?:es)?|exercises?|yoga))${SESSION}$`);
/** "Do a stretch" alone is its own move. These are for someone who joins in. */
const FOR_TWO = /\b(?:stretches|stretching|session|break|routine|exercises?|yoga)\b/;
const PLACE = "(neck|head|shoulders?|chest|back|spine|sides?|wrists?|hands?|fingers|arms?|legs?)";
const STRETCH_ONE = new RegExp(`^${DO}${SOME}(?:stretch(?: out)?|loosen(?: up)?) (?:my|our|the) ${PLACE}$|^${DO}${SOME}${KIND_OF}${PLACE} stretch(?:es|ing)?${SESSION}$`);
const EYES = new RegExp(`^(?:(?:rest|relax) (?:my|our|your) eyes|give (?:my|our) eyes a (?:rest|break)|${DO}${SOME}${KIND_OF}eye (?:break|rest|exercises?)|${DO}${SOME}(?:20[- ]20[- ]20|twenty[- ]twenty[- ]twenty)(?: rule| break)?|look away from (?:the|my|this) screen)$`);

const PARTS: Record<string, StretchPart | "legs"> = {
  neck: "neck", head: "neck", shoulder: "shoulders", chest: "shoulders", back: "back", spine: "back", side: "back", wrist: "wrists", hand: "wrists", finger: "wrists", arm: "shoulders", leg: "legs",
};

/** A sentence without how long, and how long that is in seconds. */
function timed(s: string): [string, number | null] {
  const after = /^(.+?) for (?:(?:about|around|just) )?(.+?)( with (?:me|you)| together)?$/.exec(s);
  if (after) {
    const seconds = /^(?:a (?:bit|while|moment|little(?: while)?))$/.test(after[2]) ? null : lengthSaid(after[2]);
    return seconds === null && !/^a /.test(after[2]) ? [s, null] : [after[1] + (after[3] ?? ""), seconds];
  }
  const inside = /\b(half an?|\d+|[a-z]+)[ -](minutes?|mins?|hours?|seconds?|secs?)(?: long)?(?: of)? /.exec(s), seconds = inside && lengthSaid(`${inside[1]} ${inside[2]}`);
  return inside && seconds ? [`${s.slice(0, inside.index)}${s.slice(inside.index + inside[0].length)}`.replace(/\s+/g, " ").trim(), seconds] : [s, null];
}

/** What the person wants to do together with it, or null. "legs" is one that nobody can do for them. */
export function togetherAsked(say: string): TogetherAsk | "legs" | null {
  const [whole, seconds] = timed(bare(say).replace(/’/g, "'"));
  const led = LEAD.test(whole), core = whole.replace(LEAD, "").replace(TAIL, "").trim(), joint = led || TAIL.test(whole);
  if (BOX.test(core)) return { kind: "breathe", pace: "box", seconds };
  if (LONG.test(core)) return { kind: "breathe", pace: "long", seconds };
  if (BREATHING.test(core) || (joint && BREATHING_TOO.test(core))) return { kind: "breathe", pace: "even", seconds };
  const [breaths, many] = BREATHS.exec(core) ?? [];
  if (breaths) {
    const n = !many || /^(?:an?|one|a few|some)$/.test(many) ? FEW_BREATHS : /^a couple/.test(many) ? 2 : numberSaid(many);
    return n ? { kind: "breathe", pace: "even", seconds, breaths: Math.min(n, LONGEST_S / 10) } : null;
  }
  const one = STRETCH_ONE.exec(core), part = PARTS[(one?.[1] ?? one?.[2] ?? "").replace(/s$/, "")];
  if (part === "legs") return "legs";
  if (part) return { kind: "stretch", part, seconds };
  if (STRETCHING.test(core) && (joint || FOR_TWO.test(core))) return { kind: "stretch", part: null, seconds };
  return EYES.test(core) || (joint && core === "look away") ? { kind: "eyes", seconds } : null;
}

// ── How long that is, in words ───────────────────────────────────────────────────────────────────

const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const inWords = (n: number): string => NUMBERS[n] ?? String(n);
const first = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** "Two and a half minutes", "a minute", "40 seconds": to the nearest half minute, or five seconds. */
export function longSaid(seconds: number): string {
  if (seconds < 57) return `${Math.max(5, Math.round(seconds / 5) * 5)} seconds`;
  const halves = Math.round(seconds / 30), whole = Math.floor(halves / 2), half = halves % 2 === 1;
  if (whole === 1) return half ? "a minute and a half" : "a minute";
  return `${inWords(whole)}${half ? " and a half" : ""} minutes`;
}

// ── The plans ────────────────────────────────────────────────────────────────────────────────────

const LIMIT = `${first(longSaid(LONGEST_S))} is my limit.`;

/** `n` breaths at a pace. What is said aloud gets shorter once it has been said twice. `counted`: it is another pace than before, so it says how long each takes. */
export function breathsOf([inFor, full, outFor, empty]: Pace, n: number, counted = false): Step[] {
  const hold = (seconds: number, air: number): Step[] => (seconds ? [{ say: "Hold", how: `For ${inWords(seconds)} seconds`, aloud: "Hold.", seconds, air }] : []);
  const said = (what: string, seconds: number, i: number): string => (i > 1 ? `${first(what)}.` : `Breathe ${what}${counted ? `, for ${inWords(seconds)}` : ""}.`);
  return Array.from({ length: n }, (_, i): Step[] => {
    const last = i === n - 1 && n > 1;
    return [
      { say: "Breathe in", how: counted ? `For ${inWords(inFor)} seconds` : "Through your nose", aloud: last ? "One last breath in." : said("in", inFor, i), seconds: inFor, air: 1 },
      ...hold(full, 1),
      { say: "Breathe out", how: counted ? `For ${inWords(outFor)} seconds` : "Through your mouth", aloud: last ? "And all the way out." : said("out", outFor, i), seconds: outFor, air: 0 },
      ...hold(empty, 0),
    ];
  }).flat();
}

const SEATED = "Sit comfortably";
const OPENING: Record<PaceId, (aloud: boolean) => string> = {
  even: (aloud) => `${SEATED}, and ${aloud ? "close your eyes if you like" : "breathe along with me"}. In through your nose, out through your mouth.`,
  box: () => `${SEATED}. In for four, hold for four, out for four, hold for four. Breathe normally if you feel dizzy.`,
  long: () => `${SEATED}. In for four, hold for seven, out for eight. Breathe normally if you feel dizzy.`,
};

/** Each stretch: how long it is held when they take about two minutes together, and what is said. */
const WORDS: Record<keyof typeof STRETCHES, { seconds: number; say: string; how: string }> = {
  reach: { seconds: 11, say: "Reach for the ceiling", how: "Both arms, as tall as you can." },
  leanL: { seconds: 11, say: "Lean to your left", how: "Right arm over your head." },
  leanR: { seconds: 11, say: "And to your right", how: "Left arm over your head." },
  earL: { seconds: 11, say: "Left ear to left shoulder", how: "Let your head hang, shoulders down." },
  earR: { seconds: 11, say: "Right ear to right shoulder", how: "Let your head hang, shoulders down." },
  lookL: { seconds: 11, say: "Look over your left shoulder", how: "Only your head turns." },
  lookR: { seconds: 11, say: "And over your right shoulder", how: "Only your head turns." },
  rolls: { seconds: 12, say: "Roll your shoulders", how: "Up, back and down, slowly." },
  chest: { seconds: 11, say: "Hands behind your head", how: "Elbows wide, and open your chest." },
  wristsUp: { seconds: 10, say: "Arms out, fingers up", how: "As if to say stop." },
  wristsDown: { seconds: 10, say: "Now fingers down", how: "Keep your arms straight." },
  heels: { seconds: 12, say: "Up on your toes, and down", how: "Sitting? Lift your heels." },
  shake: { seconds: 7, say: "Shake it all out", how: "Arms, hands and shoulders." },
  away: { seconds: 20, say: "Look far away", how: "Out of a window, if you can." },
};
type StretchId = keyof typeof WORDS;
const ALL: readonly StretchId[] = ["reach", "leanL", "leanR", "earL", "earR", "rolls", "chest", "wristsUp", "wristsDown", "heels", "shake"];
/** For someone with a minute. */
const FEW: readonly StretchId[] = ["reach", "leanL", "leanR", "rolls", "chest", "shake"];
const FOR_PART: Record<StretchPart, readonly StretchId[]> = {
  neck: ["earL", "earR", "lookL", "lookR", "rolls"],
  shoulders: ["rolls", "chest", "reach", "leanL", "leanR"],
  wrists: ["wristsUp", "wristsDown", "wristsUp", "wristsDown", "shake"],
  back: ["reach", "leanL", "leanR", "chest", "rolls"],
};
const PART_SAID: Record<StretchPart, string> = { neck: "your neck", shoulders: "your shoulders", wrists: "your wrists", back: "your back" };
/** Shaking it out is for the end, so it is left out of every round but the last. */
const LAST: StretchId = "shake";

function stretchesOf(part: StretchPart | null, seconds: number): Step[] {
  const list = part ? FOR_PART[part] : seconds <= 75 ? FEW : ALL;
  const once = list.reduce((all, id) => all + WORDS[id].seconds, 0), rounds = Math.max(1, Math.round(seconds / (once * 1.25)));
  const ids = Array.from({ length: rounds }, (_, i) => (i < rounds - 1 ? list.filter((id) => id !== LAST) : list)).flat();
  const by = seconds / ids.reduce((all, id) => all + WORDS[id].seconds, 0);
  return ids.map((id) => {
    const { say, how, seconds: usual } = WORDS[id];
    return { say, how, aloud: `${say}. ${how}`, seconds: Math.max(5, Math.round(usual * by)), ...STRETCHES[id] };
  });
}

function eyesOf(seconds: number): Step[] {
  const away = WORDS.away, blink = { say: "Blink a few times", how: "Slowly.", seconds: 5, ...STRETCHES.away };
  const looks = Math.max(1, Math.round(seconds / 25));
  const each = Math.max(5, Math.round(seconds / looks) - (looks > 1 ? blink.seconds : 0));
  // The opening has said where to look already.
  return Array.from({ length: looks }, (_, i): Step[] => [
    { ...away, aloud: i ? "Far away again." : "", seconds: each, ...STRETCHES.away },
    { ...blink, aloud: "Now blink a few times, slowly." },
  ]).flat();
}

/** What they do together. `aloud`: it says each part, so nobody has to look. */
export function planFor(ask: TogetherAsk, aloud: boolean): Plan {
  const { kind } = ask, wanted = ask.seconds, limited = wanted !== null && wanted > LONGEST_S;
  const open = (line: string): string => (limited ? `${LIMIT} ${line}` : line);
  if (kind === "breathe") {
    const pace = PACES[ask.pace], cycle = pace[0] + pace[1] + pace[2] + pace[3];
    const n = ask.breaths && wanted === null ? ask.breaths : wanted === null && ask.pace === "long" ? LONG_BREATHS : Math.max(1, Math.round(Math.min(wanted ?? USUAL_S.breathe, LONGEST_S) / cycle));
    const steps = breathsOf(pace, n), few = ask.breaths !== undefined && wanted === null;
    return {
      kind, steps,
      open: open(few ? `${first(inWords(n))} slow breath${n > 1 ? "s" : ""}. In through your nose, out through your mouth.` : OPENING[ask.pace](aloud)),
      close: few ? "There. Take one more if you like." : `That was ${longSaid(lengthOf(steps))}.${aloud ? " Open your eyes when you're ready." : ""}`,
    };
  }
  if (kind === "stretch") {
    const steps = stretchesOf(ask.part, Math.max(30, Math.min(wanted ?? (ask.part ? USUAL_S.part : USUAL_S.stretch), LONGEST_S)));
    return {
      kind, steps,
      open: open("Stand up, or stay in your chair. Go gently, and stop if anything hurts."),
      close: ask.part ? `That's all for ${PART_SAID[ask.part]}.` : "That's all of them. Now have a sip of water.",
    };
  }
  return { kind, steps: eyesOf(Math.min(wanted ?? USUAL_S.eyes, LONGEST_S)), open: open("Find something far away to look at, out of a window if you can."), close: "There. Your screen is still here." };
}

/** Breathing slower or quicker from the next breath on: a second more or less each way, within reason. */
export const pacedBy = ([a, b, c, d]: Pace, by: 1 | -1): Pace => {
  const to = (s: number): number => (s ? Math.min(8, Math.max(3, s + by)) : 0);
  return [to(a), to(b), to(c), to(d)];
};

// ── What is said while they do it ────────────────────────────────────────────────────────────────

export type CompanyWord = "stop" | "pause" | "go" | "next" | "back" | "anew" | "left" | "slower" | "faster" | "aloud" | "quiet";

const THIS = "(?:it|this|that|there|here|now|one|this one|that one|the next one)";
const DURING: readonly (readonly [CompanyWord, RegExp, (TogetherKind | "all")?])[] = [
  ["stop", new RegExp(`^(?:(?:let'?s )?(?:stop|end|finish|quit|cancel)(?: ${THIS}| (?:breathing|stretching|the (?:breathing|stretch(?:es|ing)|session|exercise)))*|(?:that'?s |that is )?enough(?: for (?:now|today))?|that(?:'s| is) (?:all|it)|(?:i'?m|we'?re) (?:done|finished)|leave it(?: there)?|never ?mind)$`)],
  ["pause", new RegExp(`^(?:pause|wait|hold on|hang on)(?: ${THIS}| a (?:moment|second|sec|minute))?$|^(?:just )?(?:an?|one) (?:moment|second|sec|minute)$|^give me a (?:moment|second|sec|minute)$`)],
  ["next", new RegExp(`^(?:next|skip|move on|on to the next)(?: ${THIS}| stretch)*$|^(?:the )?next one$|^another(?: one)?$`), "stretch"],
  ["back", /^(?:(?:go )?back(?: one)?|one back|(?:the )?(?:last|previous)(?: one)?(?: again)?)$/, "stretch"],
  ["anew", new RegExp(`^(?:again|once more|one more time|(?:do|say) (?:it|that) again|repeat(?: ${THIS})?|what was that)$`), "stretch"],
  ["go", /^(?:(?:go|carry|move) on|go|go ahead|continue|resume|keep going|unpause|start|begin|play|(?:i'?m |we'?re )?(?:ready|back)|ok(?:ay)?|let'?s (?:go|start|begin)|yes|yep|yeah|sure)$/],
  ["left", /^(?:how (?:long|much|many|far)(?: (?:is|are|more|much|time|longer|left|to go|to do|there|have|do|we|still|till|until|the|end))+|are we (?:nearly |almost )?(?:there|done)(?: yet)?|is it (?:nearly |almost )?over(?: yet)?)$/],
  ["slower", /^(?:(?:a (?:bit|little) )?slower|slow down(?: a (?:bit|little))?|(?:(?:that|this|it)(?:'s| is) |you(?:'re| are) )?(?:a (?:bit|little) )?too (?:fast|quick)|longer breaths?)$/, "breathe"],
  ["faster", /^(?:(?:a (?:bit|little) )?(?:faster|quicker)|speed up(?: a (?:bit|little))?|(?:(?:that|this|it)(?:'s| is) |you(?:'re| are) )?(?:a (?:bit|little) )?too (?:slow|long)|shorter breaths?)$/, "breathe"],
  ["aloud", /^(?:(?:say|count) (?:it|them) (?:aloud|out loud)|(?:out loud|aloud)|speak up|tell me)$/],
  ["quiet", /^(?:(?:be )?quiet|silence|silently|in silence|hush|shush|shh+|shut up|stop talking|(?:don'?t|do not) (?:say|speak|talk)(?: (?:it|anything|to me))?|no talking|without (?:talking|words))$/],
];

/** A word about what they are doing now, or null for anything else. */
export function companyWord(say: string, kind: TogetherKind): CompanyWord | null {
  // "Do that again" is more than "do that".
  const whole = say.toLowerCase().replace(/’/g, "'").replace(/[.!?]+$/, "").trim(), s = bare(whole);
  return DURING.find(([, said, only]) => (!only || only === kind) && (said.test(whole) || said.test(s)))?.[0] ?? null;
}

/** How much is left, for someone who asks. */
export function leftLine(kind: TogetherKind, seconds: number, at: number, of: number): string {
  const more = of - Math.max(0, at) - 1;
  if (kind === "stretch") return more ? `This one and ${inWords(more)} more. About ${longSaid(seconds)}.` : "This is the last one.";
  return seconds < 8 ? "Nearly there." : `About ${longSaid(seconds)}.`;
}

export const TOGETHER_SAYS = {
  left: "We'll leave it there.",
  legs: "Take them for a walk. I'll mind the desk.",
  /** In the bubble while the person has it wait. */
  paused: { say: "Paused", how: 'Say "go on" when you\'re ready.' },
  /** The key under its last line. */
  again: "Again",
} as const;

// ── Where it is only offered ─────────────────────────────────────────────────────────────────────

export const TOGETHER_OFFERS: Record<TogetherKind, Offer> = {
  breathe: { say: "breathe with me", line: "Breathe together for two minutes", label: "Breathe with me" },
  stretch: { say: "stretch with me", line: "Eleven stretches, in about two minutes", label: "Stretch with me" },
  eyes: { say: "rest my eyes with me", line: "Look away from the screen together, for 20 seconds", label: "Rest my eyes" },
};

const FEELS = /^(?:i'?m|i am|i feel|i'?m feeling|feeling)(?: (?:so|very|really|a bit|a little|too|pretty|quite|all))* (?:stressed(?: out)?|anxious|nervous|tense|overwhelmed|worked up|on edge|worried|frazzled|restless)$|^(?:what a|it'?s been a)(?: (?:long|hard|rough|bad|stressful|tough))? day$|^i can'?t (?:relax|calm down|focus|concentrate|switch off|take (?:it|this)(?: any ?more)?)$/;
const STIFF = /^my (neck|back|shoulders?|wrists?|hands?) (?:is|are|feels?)(?: (?:so|very|really|a bit|a little|all))* (?:stiff|tight|tense)$/;
const TIRED_EYES = /^my eyes (?:are|feel)(?: (?:so|very|really|a bit|a little|all))* (?:tired|dry|strained|heavy)$/;

/** Something they could do about how the person says they are, with no AI to talk about it. */
export function couldHelp(say: string): { text: string; offer: Offer } | null {
  const s = bare(say).replace(/’/g, "'"), stiff = STIFF.exec(s);
  if (stiff) return { text: "Shall we stretch a little?", offer: { say: `stretch my ${stiff[1]}`, line: `A few stretches for your ${stiff[1]}, in about a minute`, label: "Stretch with me" } };
  if (TIRED_EYES.test(s)) return { text: "Look up from the screen for a moment. I'll come along.", offer: TOGETHER_OFFERS.eyes };
  return FEELS.test(s) ? { text: "That sounds like a lot. We could breathe slowly for two minutes.", offer: TOGETHER_OFFERS.breathe } : null;
}

const REMINDED: readonly (readonly [TogetherKind, RegExp])[] = [
  ["eyes", /\blook (?:away\b|(?:up|out)(?= from\b| of\b|[.]?$))|\brest (?:my|your) eyes\b|\beye (?:break|rest|exercises?)\b|\bblink\b|\b20[- ]20[- ]20\b/i],
  ["breathe", /\bbreath(?:e|s|ing)?\b|\b(?:calm down|relax|meditat\w+)\b/i],
  ["stretch", /\bstretch\w*\b|\b(?:stand|get|sit) up\b(?! (?:the|to|for|on)\b)|\bmove(?: about| around| a (?:bit|little))?[.]?$|\b(?:posture|exercises?|yoga)\b/i],
];
/** What can be done together about a reminder that has just come up ("Time to stretch.") or a timer by such a name ("Stretch: time's up."), or null. */
export function offerFor(line: string): Offer | null {
  const about = /^time (?:to|for) (.+)$/i.exec(line)?.[1] ?? /^(.+): time's up\.?$/i.exec(line)?.[1];
  const kind = about && REMINDED.find(([, said]) => said.test(about))?.[0];
  return kind ? TOGETHER_OFFERS[kind] : null;
}

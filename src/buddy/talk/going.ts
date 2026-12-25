// Lens Buddy: the words that send it somewhere on the desktop ("come here", "walk to the left", "sit on
// the Dock", "follow me"), and what it says to them. Lens Core finds the way there and takes it along
// (src-tauri/src/buddy/goal.rs). A sentence can go on with moves for when it is there: "come here and wave".
import type { Goal, Went } from "../../types/generated";
import type { DeskSwitch } from "../useDesk";
import { bare } from "./bare";
import type { Offer } from "./machine";

/** Left, the middle or right, and the top, the middle or the foot. */
type Way = -1 | 0 | 1;
export interface GoAsk {
  to: Goal;
  x?: Way;
  y?: Way;
  /** The rest of the sentence, for when it is there. */
  then?: string;
}
/** The desktop as this talk has it. `here`: the Buddy that talks is the one standing there. */
export type GoesOn = Pick<DeskSwitch, "on"> & { here?: boolean };

const any = (...words: string[]): string => `(?:${words.join("|")})`;
const SCREEN = "(?:screen|monitor|display)", OF_SCREEN = `(?: of (?:the|my|this) (?:${SCREEN}|desktop))`;
const POINTER = "(?:mouse|pointer|cursor)", ME = `(?:me|(?:my|the) ${POINTER})`;
/** All the way there, however fast. */
const GO = `${any("go", "walk", "run", "jog", "head", "get", "come", "move", "jump", "hop", "step", "stroll", "wander", "march", "trot", "skip", "dash", "race", "sprint", "hurry", "stand", "wait", "climb", "fly", "leap")}(?: ${any("on", "back", "over", "across", "along", "round", "up", "down", "all the way", "straight", "right", "quickly", "slowly")})*`;
/** Only a little of it, unless a part of the screen is named. */
const SHIFT = any("move", "step", "shift", "scoot", "budge", "shuffle", "slide", "nudge");
const BIT = `(?:just )?${any("a (?:little |tiny |wee |small )?(?:bit|little|tad|touch|smidge|nudge|step|few steps|couple of steps)", "(?:one|two|three|some|another|a few) steps?", "slightly", "more", "further")}`;
const SIDEWAYS = "(?:to(?:wards)? )?(?:(?:the|my|your) )?(left|right)";

const HERE = new RegExp(
  `^(?:${any("come", "get", "run", "walk", "hop", "jump", "hurry", "go", "stand")}(?: ${any("on", "right", "back", "straight", "quickly", "down", "up")})* ${any("(?:over |right |out |back )?here", "over", `(?:over )?(?:to|by|towards|beside|next to|near) ${ME}`)}|(?:come|get) (?:closer|nearer)(?: to ${ME})?|(?:over )?here(?: boy| girl)?|come)(?: now| then| quick| quickly)?$`,
);
/** Beside them, and down on the floor there. */
const SIT_BY = new RegExp(`^(?:come (?:and |over and |here and )?)?sit (?:down )?(?:over here|(?:with|by|beside|near|next to) ${ME})$`);
const FOLLOW = new RegExp(`^(?:${any("come", "walk", "run", "go", "tag", "stay", "stick", "keep")} (?:along )?with me|(?:come|tag) along|follow (?:me|my ${POINTER})(?: ${any("around", "about", "everywhere")})?|keep up(?: with me)?|stay (?:close|near)(?: (?:to )?me)?|stay by my side|heel)$`);
const STAY = new RegExp(
  `^(?:${any("stay", "stop", "wait", "remain", "halt")}(?: right)? ${any("here", "there", "put", "where you are")}|stay|wait|halt|whoa|${any("stop", "quit", "don'?t", "do not", "no more")} follow(?:ing)?(?: me| my ${POINTER})?(?: around| about)?|(?:that's|that is|thats) (?:far|close|near) enough|(?:stop|quit) (?:walking|running|wandering|going))$`,
);
const PART = new RegExp(
  `^${GO} (?:(?:to|towards?|into|in|on|at) )?(?:(?:the|my|your) )?(?:(?:far|very) )?(?:(top|upper|bottom|lower)(?:[- ](?:(left|right)(?:[- ]hand)?|(?:middle|centre|center)))?|(left|right)(?:[- ]hand)?|(middle|centre|center))(?: ${any("side", "edge", "corner", "half", "end", "part")})?${OF_SCREEN}?$`,
);
const A_BIT = [
  new RegExp(`^(?:(?:${GO}|${SHIFT}|take) )?${BIT}(?: ${any("more", "further", "back", "over")})* ${SIDEWAYS}$`),
  new RegExp(`^(?:(?:${GO}|${SHIFT}) )?${SIDEWAYS} ${BIT}$`),
  new RegExp(`^(?:${SHIFT}|jump|hop|skip)(?: back| over)* ${SIDEWAYS}$`),
];
const HIGHER = "(up|down|higher|lower)", MOVES = `(?:(?:${GO}|${SHIFT}) )`;
const A_BIT_UP = [new RegExp(`^${MOVES}?${BIT} ${HIGHER}$`), new RegExp(`^${MOVES}?${HIGHER} ${BIT}$`), new RegExp(`^${SHIFT} ${HIGHER}$`), new RegExp(`^${MOVES}?(higher|lower)$`)];
const UP = /^(?:go|climb|fly) (?:right |all the way |back )?up(?: (?:there|high|top|to the top))?$/;
const DOWN = /^(?:(?:go|come|climb|get|fly|step|hop|jump) (?:right |all the way |back )?down(?: (?:from|off) there| (?:to|on|onto) the (?:floor|ground))?|(?:get|come|climb) off (?:there|that)|(?:(?:go|get|jump|hop|stand) )?(?:back )?(?:to|on|onto) the (?:floor|ground)|down you come)$/;
const NEXT_SCREEN = new RegExp(`^(?:(?:${GO}|switch|change|swap) (?:(?:to|onto|on) )?(?:(?:my|the|your) )?(?:(?:other|next|second|2nd|external)|(left|right)(?:[- ]hand)?|(main|first|1st|primary)) ${SCREEN}|(?:${GO}) (?:to|onto|on) (?:my|the) ${SCREEN} (?:on|to) (?:the|my) (left|right)|(?:switch|change|swap) ${SCREEN}s|(?:${GO}) (?:to|onto) ${SCREEN} (?:two|2))$`);
const CORNER = new RegExp(`^(?:(?:${GO} (?:to|into|in)|(?:get )?back (?:to|in|into)|return to) (?:your|the|my) (?:own |usual |old |favou?rite )?${any("corner", "spot", "place", "post", "room")}|(?:(?:go|get) )?back (?:to )?where you ${any("were", "came from", "belong", "started", "live")})$`);
const FOR_A = "(?:go |come |let's go |off )?(?:for|on) (?:a|your)|(?:have|take|do) (?:a|your)", LONG = "(?:(?:little|short|quick|long|nice|brisk|evening|morning) )?", ABOUT = any("around", "round", "about", "up and down", "back and forth", "to and fro", "for a (?:bit|while)", "a (?:bit|little)", "off");
const WALK = new RegExp(`^(?:(?:${FOR_A}) ${LONG}(?:walk|stroll|wander|walkabout)|(?:go |start )?(?:walk|stroll|wander|pace|walking|wandering|walkabout)(?: ${ABOUT})*|stretch your legs|walkies|show me (?:how you|your) walk)$`);
const RUN = new RegExp(`^(?:(?:${FOR_A}) ${LONG}(?:run|jog|sprint|lap)|run,? forr?est,? run|go (?:running|jogging)|(?:run|jog|sprint)(?: ${ABOUT})*|(?:do|run) (?:a |some )?laps?)$`);
const ASIDE = new RegExp(
  `^(?:(?:you(?:'re| are) )?in (?:the|my) way|(?:${any("get", "move", "go", "step", "stand", "stay")} )?out of (?:the|my) (?:way|view|light)|${any("move", "step", "stand", "scoot", "budge", "shift", "shove", "get")} (?:over|aside|to (?:the|one) side)|${any("move", "step", "stand")} back|budge up|make (?:some |a bit of )?(?:room|way|space)|give me (?:some |a bit of )?(?:room|space)|move(?: it)?|scoot|shoo|budge|mind out|back off|${any("get", "move", "go")} away from (?:there|here|that|${ME})|i can'?t see .*(?:behind|through|past|under) you|you(?:'re| are) (?:blocking|covering|in front of) .+)$`,
);
const THE_DOCK = "(?:the (?:edge|top|rim) of )?(?:my|the|your) (?:dock|task ?bar)(?:'s edge)?", ON_IT = "(?:on|onto|on to|on top of)";
const DOCK = new RegExp(`^(?:(?:come|go) (?:and )?)?${any("sit", "perch", "hop", "jump", "climb", "get", "go", "leap", "settle")}(?: ${any("down", "up", "back", "over")})* (?:${ON_IT}|to) ${THE_DOCK}$|^dangle your legs(?: (?:from|over|off) ${THE_DOCK})?$`);
const ON_DOCK = new RegExp(`^(?:(?:come|go) (?:and )?)?stand(?: up)? ${ON_IT} ${THE_DOCK}$`);
const OFF_DOCK = new RegExp(`^(?:(?:come|get|hop|jump|climb|step|go) )?(?:back )?(?:down )?(?:off|from|off of) ${THE_DOCK}$`);

const side = (word: string | undefined): Way | undefined => (word === "left" ? -1 : word === "right" ? 1 : undefined);
const matched = (any: readonly RegExp[], s: string): RegExpExecArray | null => any.reduce<RegExpExecArray | null>((got, one) => got ?? one.exec(s), null);

function whole(s: string, { on, here }: GoesOn): GoAsk | null {
  if (DOCK.test(s)) return { to: "dock" };
  if (ON_DOCK.test(s)) return { to: "dock", then: "stand up" };
  if (on && SIT_BY.test(s)) return { to: "pointer", then: "sit down" };
  if (FOLLOW.test(s)) return { to: "follow" };
  if (HERE.test(s) || (on && s === "come back")) return { to: "pointer" };
  const screen = NEXT_SCREEN.exec(s);
  if (screen) return { to: "screen", x: screen[2] ? 0 : side(screen[1] ?? screen[3]) };
  // Not out, it is in nobody's way and nowhere to go a little further from.
  const [, sideways] = matched(A_BIT, s) ?? [], [, higher] = matched(A_BIT_UP, s) ?? [];
  if (sideways) return on ? { to: "bit", x: side(sideways) } : null;
  if (on) {
    if (STAY.test(s)) return { to: "stay" };
    if (ASIDE.test(s)) return { to: "aside" };
    if (higher) return { to: "bit", y: /^(?:up|higher)$/.test(higher) ? -1 : 1 };
    if (OFF_DOCK.test(s)) return { to: "corner" };
    if (UP.test(s)) return { to: "part", y: -1 };
    if (DOWN.test(s)) return { to: "part", y: 1 };
  }
  if (CORNER.test(s)) return { to: "corner" };
  const part = PART.exec(s);
  if (part) {
    const [, height, across, beside, middle] = part;
    return { to: "part", x: side(across ?? beside) ?? (middle || (height && /(?:middle|cent)/.test(s)) ? 0 : undefined), ...(height ? { y: /^(?:top|upper)$/.test(height) ? (-1 as const) : (1 as const) } : {}) };
  }
  if (WALK.test(s)) return { to: "walk" };
  // Anywhere else it runs on the spot (moving.ts).
  return here && RUN.test(s) ? { to: "run" } : null;
}

const JOINT = /,? (?:and )?then,? |,? and |, /g;

/** Asked to go somewhere: where, or null when it was asked for something else. */
export function goAsked(say: string, desk: GoesOn): GoAsk | null {
  const s = bare(say.replace(/^\s*(?:hey|oi|psst|yo|ok(?:ay)?)(?: you)?,?\s+/i, ""));
  const all = whole(s, desk);
  if (all) return all;
  for (const joint of s.matchAll(JOINT)) {
    const go = whole(s.slice(0, joint.index), desk), then = s.slice(joint.index + joint[0].length);
    if (go && then) return { ...go, then: go.then ? `${go.then}, then ${then}` : then };
  }
  return null;
}

const NOWHERE = "I can't get there from here.";
const GOES: Readonly<Record<Goal, string>> = {
  pointer: "On my way.", follow: "After you.", stay: "I'll stay here.", part: "On my way.", bit: "Better?", screen: "See you over there.", corner: "Back to my corner.",
  walk: "I won't be long.", run: "Off I go.", aside: "I'll get out of your way.", dock: "Best seat in the house.", off: "Up I get.",
};
const IS: Readonly<Partial<Record<Goal, string>>> = {
  pointer: "I'm right here.", follow: GOES.follow, stay: GOES.stay, screen: "I'm on that one already.", corner: "I'm in my corner already.", aside: "This is as far out of the way as I get.", dock: "I'm sitting there already.",
  // There and back is nothing to see without them.
  walk: "Windows has its animations off, so I'll stay put.", run: "Windows has its animations off, so I'll stay put.",
};
const ISNT: Readonly<Partial<Record<Goal, string>>> = { bit: "There's no room for me that way.", screen: "There's no screen on that side.", walk: "There's no room for a walk here.", run: "There's no room for a run here." };

/** What it says to what came of it. Null is Lens Core not answering. */
export function goLine(to: Goal, went: Went | null): string {
  switch (went) {
    case "goes": return GOES[to];
    case "here": return IS[to] ?? "I'm there already.";
    case "waits": return to === "follow" ? GOES.follow : "Rest your pointer where you want me.";
    case "one": return "There's only one screen here.";
    case "side": return "I can only sit on the Dock when it's at the bottom of the screen.";
    case "small": return "There's no room for me on your Dock.";
    case "nodock": return "There's no Dock to sit on.";
    default: return ISNT[to] ?? NOWHERE;
  }
}

/** While it comes along with the pointer: how to have it stop that. */
export const STAY_HERE: Offer = { say: "stay here", line: "Stop coming along", label: "Stay here" };

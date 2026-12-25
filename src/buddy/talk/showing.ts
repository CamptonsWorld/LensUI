// Lens Buddy: showing things in the person's apps (docs/plans/buddy-shows-you.md). Lens Core looks, says
// what a thing is and keeps a ring round it. This is what can be done about that in the bubble, and what
// the person means when they say something while the ring is up. Pure: news in, words and keys out.
import type { ShowAsked, ShowHow, ShowNews, ShowWord } from "../../types/generated";
import { type BuddyBrain, brainAi } from "./brains";
import { MAX_SAY, type Offer, type RingShown } from "./machine";

/** The keys for something that is shown. "The next one" and "Tell me as I point" are sentences that Lens Core reads. */
export const SHOW_KEYS = { press: "Press it for me", more: "Tell me more", next: "The next one", enough: "That's enough", point: "Tell me as I point" } as const;

export const SHOW_SAYS = {
  buddy: "That's me.",
  round: "The ring is round it.",
  yours: "That one pays or signs in, so it's yours to press.",
  many: "There is more than one of those, so press the one you mean.",
  talks: 'I can only point for now. Turn on "Do things on this PC" in the Voice panel, and I can press it too.',
  cant: "I can't press that one for you. The ring is round it.",
} as const;

const UP: readonly ShowHow[] = ["waits", "on", "next"];
/** Nothing comes after it: that ring is gone. */
export const isOver = (how: ShowHow): boolean => !UP.includes(how);

/** What stays in the talk instead of the names and words of an app, because a brain is sent the talk. */
const NOTED: Partial<Record<ShowAsked, string>> = {
  this: "I told you what was under your pointer.",
  each: "I told you what things were as you pointed at them.",
  whose: "I told you whose window that was.",
  place: "I told you where it is.",
  keys: "I told you the keys for it.",
};

/** Parts of an app, which a brain may know more about. The rest is what the person has in it: a mail, a file, a name. */
const PARTS: readonly string[] = ["button", "split button", "menu", "menu item", "tick box", "choice", "slider", "number", "field", "list box", "tool bar"];
/** A name of more words than this is a sentence, and about something of theirs. */
const NAME_WORDS = 6;

/** What a brain can be asked about it. It gets what Lens has just said (`Offer.about`), and nothing else of the app. */
function moreAbout({ asked, kind, name, app }: ShowNews): string {
  if (asked === "whose") return app && !/^(?:the|your|lens's) /i.test(app) ? "What is this app for?" : "";
  return (asked === "this" || asked === "each") && name && PARTS.includes(kind) && name.split(/\s+/).length <= NAME_WORDS ? `Tell me more about this ${kind}.` : "";
}

/** What Lens said about something, and what can be done about it. */
export interface RingAnswer {
  text: string;
  noted?: string;
  offer: Offer | null;
  choices: readonly string[];
}

/** `acts`: it may press things here. */
export function ringAnswer(news: ShowNews, acts: boolean, brain: BuddyBrain): RingAnswer {
  const { asked, how, kind, name, press, words } = news;
  if (kind === "buddy") return { text: SHOW_SAYS.buddy, offer: null, choices: [] };
  const more = brain === "lens" ? "" : moreAbout(news);
  const ai = brain === "local" ? "the model on this PC" : brainAi(brain);
  return {
    text: words,
    ...(how === "waits" || !NOTED[asked] ? {} : { noted: NOTED[asked] }),
    offer:
      acts && press ? { say: press, line: name ? `Press "${name}" for you` : SHOW_KEYS.press, label: SHOW_KEYS.press }
      : more ? { say: more, line: `Ask ${ai} about it`, label: SHOW_KEYS.more, about: words }
      : null,
    choices: news.more ? [SHOW_KEYS.next] : asked === "each" ? [SHOW_KEYS.enough] : [],
  };
}

/** The ring that goes with it, for the bubble. Null when there is none, only words. */
export const ringOf = ({ id, asked, how, more, never }: ShowNews): RingShown | null =>
  id && !isOver(how) ? { id, step: null, known: false, aloud: false, never, more, ...(asked === "each" ? { each: true } : {}) } : null;

/** Why it won't press what it points at. */
export const cantPress = (ring: RingShown, acts: boolean): string =>
  ring.never ? SHOW_SAYS.yours : !acts ? SHOW_SAYS.talks : ring.more ? SHOW_SAYS.many : SHOW_SAYS.cant;

const bare = (say: string): string => say.toLowerCase().replace(/’/g, "'").replace(/[.!?,…]+/g, " ").replace(/\s+/g, " ").trim();
const IT = "(?:it|that|this|(?:this|that|the) (?:one|step|bit|part))";
const PRESS = "(?:do|press|click|click on|tap|hit|open|pick|choose|select|tick|push)";
const WORDS: readonly [ShowWord | "ok" | "thanks", RegExp][] = [
  ["stop", new RegExp(`^(?:stop(?: ${IT})?(?: now)?|stop (?:showing|pointing)(?: me)?(?: ${IT})?|cancel(?: ${IT})?|never ?mind|forget (?:it|this)|leave it|enough|that(?:'s| is) (?:enough|all)|(?:i'm|im|i am) good|no(?: thanks?| thank you)?|quit|exit|end(?: ${IT})?|i(?:'ll| will) (?:do|find) it myself)$`)],
  ["doIt", new RegExp(`^(?:(?:you )?${PRESS} ${IT}(?: for me)?|(?:can|could|would|will) you ${PRESS} ${IT}(?: for me)?|you do it|do it yourself|go ahead(?: and ${PRESS} ${IT})?)$`)],
  ["done", new RegExp(`^(?:next(?: (?:one|step))?|(?:what(?:'s| is)|whats)(?: the)? next(?: (?:one|step))?|(?:and )?(?:now|then)(?: what)?|(?:and )?what now|done(?: ${IT})?|all done|finished|ready|(?:i'm|im|i am) (?:done|ready|finished|there|in)|(?:i(?:'ve| have)? )?(?:just )?(?:did|done|got|pressed|clicked|opened|picked|chose|chosen|selected|ticked|typed|tapped|hit) (?:on )?${IT}|(?:that|it|this)(?:'s| is)? (?:done|open|opened)|go on|carry on|keep going|continue|skip(?: ${IT})?|what do i (?:do|press|click) (?:next|now))$`)],
  ["thanks", /^(?:thanks|thank you|cheers|ta|perfect|great|brilliant|lovely|nice(?: one)?|cool|awesome)(?: (?:a lot|so much|very much))?$/],
  ["ok", /^(?:ok|okay|k|right|alright|all right|sure|yes|yeah|yep|yup|i see|uh ?huh|mm+(?: ?hm+)?|hm+|wait(?: (?:a|one) (?:second|sec|minute|moment|bit|tick))?|hold on|hang on|(?:just )?(?:a|one) (?:second|sec|minute|moment)|(?:just )?give me (?:a|one) (?:second|sec|minute|moment)|not yet|almost|nearly|on it|let me see|looking|(?:i )?(?:see|found) (?:it|that)|there it is)$/],
];

/**
 * What the person says to a ring that is up: that they have done it, that Lens is to do it, or that it is
 * enough. "ok" and "thanks" ask for nothing. Null: it is about something else.
 */
export function ringWord(say: string): ShowWord | "ok" | "thanks" | null {
  const s = bare(say);
  // "OK, next" and "do it now" are the same as without that word. "What now" isn't.
  const begun = s.replace(/^(?:(?:ok|okay|right|alright|yes|yeah|yep|so|well|please|and|now|good|great) )+/, "");
  for (const one of [s, begun, begun.replace(/ (?:please|now|then|thanks|thank you)$/, "")]) {
    const word = WORDS.find(([, form]) => form.test(one));
    if (word) return word[0];
  }
  return null;
}

/** "Next", where there is more than one of that name. */
export const nextAsked = (say: string): boolean => /^(?:(?:ok|okay|and|no) )?(?:the )?(?:next|other|another)(?: one)?(?: please)?$/.test(bare(say));

/** "Tell me more", in the words it is asked in when there is a key for that. */
export const moreAsked = (say: string): boolean =>
  /^(?:and )?(?:(?:can|could|would) you )?(?:(?:tell me |say )?(?:a bit |a little )?more(?: about (?:it|that|this))?|what does (?:it|that|this) do|what(?:'s| is) (?:it|that|this) (?:used |good )?for|what for|explain(?: (?:it|that|this))?)(?: please)?$/.test(bare(say));

/** What stays in the talk of the steps it has shown them, for whatever they ask next. The last ones, if there were many. */
export function showedLine(steps: readonly string[]): string {
  const first = "I showed you:";
  let line = "";
  for (const step of [...steps].reverse()) {
    const next = ` ${/[.!?]$/.test(step) ? step : `${step}.`}${line}`;
    if (first.length + next.length > MAX_SAY) break;
    line = next;
  }
  return line && first + line;
}

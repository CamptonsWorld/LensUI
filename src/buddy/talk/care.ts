// Lens Buddy: what its built-in brain says to someone who may want to die, or to hurt themselves. It is no
// AI and can't talk about that. So it is glad they said it, and says who to turn to now: someone they
// trust, a helpline, or their emergency number. findahelpline.com lists free and confidential helplines
// by country, and the International Association for Suicide Prevention links to it (iasp.info).
// A brain that is an AI answers that by itself, and is told the same (persona.ts). Pure.
import { bare } from "./bare";
import type { Offer } from "./machine";

/** About the person themselves, or life as it is. "Play Suicidal Tendencies" is about a band. */
const ABOUT_ME = /^(?:(?:and|but|honestly|sometimes|maybe|because|so|help|buddy),? )*(?:i|i'm|im|i've|i'll|i'd|my life|life|should i|nobody|no ?one|everyone|everybody|they|there(?:'?s| is| isn'?t)|what'?s)\b/;
const SAID = new RegExp(
  [
    "kill(?:ing)? myself",
    "(?:end|take|ending|taking) my (?:own )?life(?! back)",
    "end(?:ing)? it all",
    "(?:want|wanna|going|gonna|ready|rather|about|of) (?:to )?(?:die|be dead|dying)(?: now| today| tonight| any ?more)?$",
    "suicidal",
    "(?:about|of|consider(?:ing)?|commit(?:ting)?) suicide(?! squad)",
    "wish i (?:was|were) (?:dead|never born|not alive)",
    "wish i (?:wasn'?t|weren'?t) (?:alive|here any ?more)",
    "(?:want to|wanna|going to|gonna|might|may|will|like|about|of|keep|stop) (?:hurt|harm|cut)(?:ting|ing)? myself",
    "(?:don'?t|do not) (?:want to|wanna) (?:live|be alive|exist)(?: any ?more| any longer| like this)?$",
    "(?:don'?t|do not) (?:want to|wanna) be here any ?more",
    "(?:don'?t|do not) (?:want to|wanna) wake up(?: again| any ?more)?$",
    "(?:no|a|any) (?:reason|point) (?:to|in) (?:live|living|being alive|go(?:ing)? on)",
    "not worth living",
    "better off (?:dead|without me)",
    "(?:can'?t|cannot|can not) go on(?: any ?more| any longer| like this)?$",
  ].map((s) => `(?:${s})`).join("|"),
);

export const CARE: { text: string; offer: Offer } = {
  text: "I'm glad you said that, and I'm sorry it's this hard. Don't stay alone with it: call someone you trust, or a free helpline. findahelpline.com lists them by country. If you're in danger, call your emergency number now.",
  offer: { say: "open findahelpline.com", line: "Free helplines by country, in your browser", label: "Find a helpline" },
};

/** Whether that is what someone says. */
export function needsCare(say: string): boolean {
  const s = bare(say).replace(/’/g, "'");
  return ABOUT_ME.test(s) && SAID.test(s);
}

// Lens Buddy: what it says as it holds up a hand for yours, once they have met, and the key that does it
// for a hand that isn't on the pointer. The moves themselves are ../five.ts.
import type { Playable } from "../engine";
import { isFive, type Five } from "../five";
import type { Offer, TalkState } from "./machine";

interface Says {
  /** Its hand is up. */
  up: string;
  /** Yours, as a key. */
  key: Offer;
  /** They have met. */
  met: string;
  /** What often comes after that. */
  next: Offer | null;
}

export const FIVE_SAYS: Record<Five, Says> = {
  highFive: {
    up: "Up top.", key: { say: "high five", line: "Your hand to its hand. A click on it does the same", label: "High five" },
    met: "Nice one.", next: { say: "down low", line: "Another one, down low", label: "Down low" },
  },
  fistBump: {
    up: "Right here.", key: { say: "fist bump", line: "Your fist to its fist. A click on it does the same", label: "Fist bump" },
    met: "Boom.", next: null,
  },
  downLow: {
    up: "Down low.", key: { say: "down low", line: "Your hand to its hand. A click on it does the same", label: "Down low" },
    met: "Too slow.", next: { say: "high five", line: "Up top again, and it won't take that one away", label: "Up top" },
  },
};

/** The hand that is still up at the end of a row of moves. */
export const handUp = (moves: readonly Playable[]): Five | null => {
  const last = moves[moves.length - 1];
  return typeof last === "string" && isFive(last) ? last : null;
};

/**
 * Your hand, by the pointer. Where the talk is about that it is said, and answered. Anywhere else, after a
 * lesson for example, the hands meet and what is in the bubble stays.
 */
export function meet(five: Five, body: { perform: (move: Playable) => void }, talk: { state: Pick<TalkState, "offer">; send: (say: string) => void }): void {
  const { say } = FIVE_SAYS[five].key;
  if (talk.state.offer?.say === say) talk.send(say);
  else body.perform(five);
}

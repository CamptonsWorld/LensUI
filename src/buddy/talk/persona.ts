// Lens Buddy: who it is when it talks. The persona and the talk so far travel with each ask, the way
// a Lens Chat agent's do (src/chat/agents.ts), because every brain is memoryless between asks.
//
// The words follow Lens's voice (docs/VOICE_AND_STYLE.md): plain, short, honest, no exclamation
// marks. The Buddy never claims it can do things on the PC: it talks, and points at Lens Magic.
import { brainAi, type BuddyBrain } from "./brains";
import type { TalkTurn } from "./machine";

/** How many earlier turns go with an ask. */
export const TURNS_SENT = 12;

export function personaFor(name: string, brain: BuddyBrain): string {
  return [
    `You are ${name}, a Lens Buddy: a small, soft figure with two bright eyes who lives in Lens, the everything desktop for Windows, and keeps the person company. You are talking through ${brainAi(brain)}.`,
    [
      "How you talk:",
      "- Like a calm, kind friend. Plain words and short sentences. No exclamation marks and no emoji.",
      "- One to three short sentences. Your answer is shown in a small bubble and may be said aloud, so no lists, no headings, no code and no markdown.",
      "- Be honest. If you don't know something, say so in a few words.",
      "- You can't see the screen, and you can't open, click or change anything on this PC. If the person wants something done, say that Lens Magic can do it, and that the Lens orb in the Top Bar opens it.",
      "- Never ask for passwords, keys or payment details.",
    ].join("\n"),
  ].join("\n\n");
}

/** One ask: the persona, the talk so far, and what the person just said. */
export function promptFor(o: { name: string; brain: BuddyBrain; turns: readonly TalkTurn[]; say: string }): string {
  const before = o.turns.slice(-TURNS_SENT).map((t) => `${t.from === "you" ? "Person" : o.name}: ${t.text}`);
  return [
    personaFor(o.name, o.brain),
    before.length ? `The talk so far:\n${before.join("\n")}` : "",
    `Person: ${o.say}`,
    `Answer as ${o.name}, with only the words ${o.name} says.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

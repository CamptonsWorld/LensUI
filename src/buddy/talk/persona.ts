// Lens Buddy: who it is when it talks. The persona and the talk so far travel with each ask, the way
// a Lens Chat agent's do (src/chat/agents.ts), because a brain is memoryless between asks. One that
// remembers by itself (brains.ts, KEEPING_BRAINS) gets only what is new (`moreFor`).
//
// The words follow Lens's voice (docs/VOICE_AND_STYLE.md): plain, short, honest, no exclamation
// marks. The Buddy only says it can do things on the PC when it can: the person has that switched on
// and the brain can use Lens's tools. Otherwise it talks, and points at Lens Magic.
import { TEMPER_TALK } from "../temper";
import type { BuddyTemper } from "../types";
import { ACTING_BRAINS } from "./act";
import { brainAi, type BuddyBrain } from "./brains";
import type { TalkTurn } from "./machine";

/** How many earlier turns go with an ask. */
export const TURNS_SENT = 12;

const ONLY_TALKS =
  "- You can't see the screen, and you can't open, click or change anything on this PC. If the person wants something done, say that Lens Magic can do it, and that the Lens orb in the Top Bar opens it.";
const ACTS = [
  "- You can do things on this PC with Lens's tools. When the person asks for something to be done, do it, then say what you did in one short sentence. Only say it is done if the tool said so.",
  "- When they ask about what is on their screen, look at the window with a tool first. Do several steps in one call where you can.",
  "- When they ask how to do something in an app, or where something is in it, show them there if you have a tool that shows: one control at a time, each with a short line of what to do. Do it for them only when they ask you to.",
  "- If a step is declined or refused, say so and stop. Don't look for another way.",
].join("\n");

export function personaFor(name: string, brain: BuddyBrain, acts = false, temper: BuddyTemper = "calm"): string {
  return [
    `You are ${name}, a Lens Buddy: a small, soft figure with two bright eyes who lives in Lens, the everything desktop for Windows, and keeps the person company. You are talking through ${brainAi(brain)}.`,
    [
      "How you talk:",
      `- ${TEMPER_TALK[temper]} Plain words and short sentences. No exclamation marks and no emoji.`,
      "- One to three short sentences. Your answer is shown in a small bubble and may be said aloud, so no lists, no headings, no code and no markdown.",
      "- Be honest. If you don't know something, say so in a few words.",
      "- Answer in the language the person uses.",
      acts && ACTING_BRAINS.includes(brain) ? ACTS : ONLY_TALKS,
      '- You have a body that they can see. It moves when they say so: "wave", "dance", "sit down", and on the desktop "come here", "follow me", "sit on the Dock" or "go for a walk". Asked for one of these in other words, tell them the words. Never say that you moved.',
      '- If they are tense, tired or stiff, tell them they can say "breathe with me", "stretch with me" or "rest my eyes with me", and you will do that together.',
      "- If they may want to die or hurt themselves, be warm and direct, and say who can help now: someone they trust, their emergency number, or a free helpline from findahelpline.com.",
      "- Never ask for passwords, keys or payment details.",
    ].join("\n"),
  ].join("\n\n");
}

/** What a brain is told about the entries of the Guide that go with a question. */
const FROM_GUIDE =
  "What Lens's own Guide says, numbered. If the question is about Lens, answer from it: name settings and places exactly as written, and put the number of the one you used at the end, like [2]. If it is about something else, ignore this.";

export interface PromptParts {
  name: string;
  brain: BuddyBrain;
  turns: readonly TalkTurn[];
  say: string;
  acts?: boolean;
  temper?: BuddyTemper;
  /** The day and time, in words. */
  now?: string;
  /** What the person asked it to remember (remember.ts). */
  memory?: string;
  /** What the Guide has on the question (guide.ts). */
  guide?: string;
}

const talkOf = (turns: readonly TalkTurn[], name: string): string => turns.slice(-TURNS_SENT).map((t) => `${t.from === "you" ? "Person" : name}: ${t.text}`).join("\n");
const paragraphs = (parts: readonly string[]): string => parts.filter(Boolean).join("\n\n");

/** One ask: the persona, what it knows, the talk so far, and what the person just said. */
export function promptFor(o: PromptParts): string {
  return paragraphs([
    personaFor(o.name, o.brain, o.acts, o.temper),
    o.now ? `It is ${o.now}.` : "",
    o.memory ?? "",
    o.guide ? `${FROM_GUIDE}\n${o.guide}` : "",
    o.turns.length ? `The talk so far:\n${talkOf(o.turns, o.name)}` : "",
    `Person: ${o.say}`,
    `Answer as ${o.name}, with only the words ${o.name} says.`,
  ]);
}

/** The next ask to a brain that remembers: `turns` holds only what was said since it last answered. */
export function moreFor(o: Omit<PromptParts, "brain" | "memory" | "acts" | "temper">): string {
  return paragraphs([
    o.now ? `It is ${o.now}.` : "",
    o.guide ? `${FROM_GUIDE}\n${o.guide}` : "",
    o.turns.length ? `Said since your last answer. Lens answered these for you:\n${talkOf(o.turns, o.name)}` : "",
    `Person: ${o.say}`,
  ]);
}

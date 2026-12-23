// Lens Buddy: what it can answer with no AI at all. Two things: its own moves ("wave", "dance"), and
// a few plain words when the built-in brain is the one chosen, which knows commands and sums and
// can't hold a talk.
import type { MoveId } from "../moves";

const MOVES: readonly { said: RegExp; move: MoveId; line: string }[] = [
  { said: /^(wave|say (hi|hello))( (to|at) me)?$/, move: "hello", line: "Hello." },
  { said: /^(dance|do a dance)$/, move: "dance", line: "This is my favourite one." },
  { said: /^(jump|do a jump)$/, move: "jump", line: "Up." },
  { said: /^(take a bow|bow)$/, move: "bow", line: "Thank you." },
  { said: /^cheer$/, move: "cheer", line: "Well done." },
  { said: /^nod$/, move: "nod", line: "Yes." },
  { said: /^shake your head$/, move: "shake", line: "No." },
  { said: /^shrug$/, move: "shrug", line: "Who knows." },
  { said: /^stretch$/, move: "stretch", line: "That feels better." },
  { said: /^smile$/, move: "smile", line: "Like this." },
  { said: /^wink$/, move: "winkRight", line: "Between us." },
  { said: /^look around$/, move: "lookAround", line: "All clear." },
];

const bare = (say: string): string =>
  say
    .toLowerCase()
    .replace(/[.!?]+$/, "")
    .replace(/^(please|can you|could you|now)\s+/, "")
    .replace(/\s+(for me|again|please)$/, "")
    .trim();

/** A move the person asked it for by name, and what it says as it does it. */
export function moveAsked(say: string): { move: MoveId; line: string } | null {
  const s = bare(say);
  const hit = MOVES.find((m) => m.said.test(s));
  return hit ? { move: hit.move, line: hit.line } : null;
}

/** What the built-in brain says to anything that isn't a command. */
export function quickReply(say: string, name: string, acts: boolean): string {
  const s = bare(say);
  if (/^(hi|hello|hey|good (morning|afternoon|evening))\b/.test(s)) return `Hello. I'm ${name}. ${acts ? "Tell me what to do." : "It's good to see you."}`;
  if (/^(thanks|thank you|cheers)\b/.test(s)) return "Any time.";
  if (/your name|who are you|what are you/.test(s)) return `I'm ${name}, your Lens Buddy.`;
  if (/what can you do|^help\b/.test(s))
    return acts
      ? "I open apps, press buttons, type, set the volume and change how Lens looks. Try \"open Notepad\", then \"type hello\"."
      : "I can wave, dance and do sums. Turn on \"Do things on this PC\" in the Voice panel and I can use your apps too.";
  return acts
    ? "I didn't catch a command in that. Try \"open Notepad\" or \"click Save\". To talk about anything, pick another brain in the Voice panel."
    : "The built-in brain only knows a few words. Pick another one in the Voice panel and we can talk about anything.";
}

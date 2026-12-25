// Lens Buddy: how it sounds, by saying so. "Talk faster", "use a deeper voice", "talk normally",
// "change your voice", "use Zira's voice", "answer out loud". Read here, with no AI, and only when the
// whole sentence is about its voice: "turn it up" is the PC's sound, and Lens's to do.
import { BUDDY_PITCHES, BUDDY_SPEEDS, type BuddySound } from "../sounds";
import type { Dressing } from "./dress";

/** What a sentence asks of its voice, and what it says in that voice. */
export interface Sounding {
  to: Dressing;
  line: string;
}
/** A voice asked for by name, the next one along, or which there are. "Talk like a pirate" names no voice for sure. */
export type VoiceAsk = { name: string; sure: boolean } | "next" | "which";

const SAY = "(?:talk|speak|say (?:it|things|that)|read|answer)";
const BIT = "(?:a (?:bit|little|lot|tad) |much |even |way )?";
const QUICKER = new RegExp(`^${SAY} ${BIT}(?:faster|quicker|more quickly)$|^you(?:'re| are)? (?:talk|speak|talking|speaking) too slow(?:ly)?$|^(?:that's |that is |you're |you are )?too slow$|^${BIT}(?:faster|quicker)$`);
const SLOWER = new RegExp(`^${SAY} ${BIT}(?:slower|slowly|more slowly)$|^you(?:'re| are)? (?:talk|speak|talking|speaking) too (?:fast|quick(?:ly)?)$|^(?:that's |that is |you're |you are )?too fast$|^not so (?:fast|quick(?:ly)?)$|^${BIT}slower$|^slow down(?: a (?:bit|little|lot|tad))?$`);
const VOICE = "(?:voice|pitch)";
const LOWER = new RegExp(`^(?:use|have|try|talk (?:in|with)|speak (?:in|with)) (?:a |your )?${BIT}(?:deep|deeper|low|lower) ${VOICE}$|^${SAY} ${BIT}(?:deep|deeper|low|lower)$|^${BIT}(?:deeper|lower) ${VOICE}$`);
const HIGHER = new RegExp(`^(?:use|have|try|talk (?:in|with)|speak (?:in|with)) (?:a |your )?${BIT}(?:high|higher|squeaky|squeakier) ${VOICE}$|^${SAY} ${BIT}(?:high|higher)$|^${BIT}(?:higher|squeakier) ${VOICE}$`);
const USUAL = new RegExp(`^${SAY} (?:normally|as usual|like (?:before|yourself|normal|usual))(?: again)?$|^(?:use|talk (?:in|with|at)|speak (?:in|with|at)|go back to|back to) your (?:normal|usual|own|old) (?:voice|speed|pitch)(?: again)?$|^(?:be|sound) like yourself(?: again)?$`);
/** Voices everyone can imagine: how quick, how high, and what it says. */
const FUN: readonly { say: RegExp; speed: BuddySound["speed"]; pitch: BuddySound["pitch"]; line: string }[] = [
  { say: /^(?:talk|speak|sound) like (?:a |an )?(?:chipmunk|squirrel|mouse|fairy|elf)$/, speed: "quicker", pitch: "higher", line: "Small and quick, like this." },
  { say: /^(?:talk|speak|sound) like (?:a |an )?(?:giant|monster|bear|ogre|troll|dragon)$/, speed: "slower", pitch: "lower", line: "Big and slow, like this." },
];

const ALOUD = /^(?:(?:talk|speak|answer|reply|read (?:it |them |your answers )?)(?: to me)? (?:out loud|aloud)|(?:use|turn on|switch on) your voice|(?:say|read) (?:your answers|it|them) (?:out loud|aloud)|unmute yourself|(?:start|keep) talking out loud)$/;
const SILENT = /^(?:mute yourself|(?:don't|do not|stop) (?:talk|talking|speak|speaking|answer|answering|reply|replying)(?: to me)? (?:out loud|aloud)|(?:turn|switch) (?:off your voice|your voice off)|just (?:write|type)(?: it| them| your answers)?|(?:only|just) show (?:me )?(?:your answers|the words)|no voice)$/;

const step = <T extends string>(all: readonly T[], now: T, by: number): T => all[Math.min(all.length - 1, Math.max(0, all.indexOf(now) + by))];

/** What a sentence asks of how it sounds, or null. `s` is in lower case, with nothing polite around it. */
export function soundAsked(s: string, now: BuddySound & { speak: boolean }): Sounding | null {
  if (ALOUD.test(s)) return now.speak ? { to: {}, line: "I do, as it is." } : { to: { speak: true }, line: "You can hear me now." };
  if (SILENT.test(s)) return now.speak ? { to: { speak: false }, line: "I'll only write from now on." } : { to: {}, line: "I'm not. You only read me." };

  // A change nobody can hear is worth a word.
  const heard = (to: Dressing, line: string): Sounding => ({ to, line: now.speak ? line : `${line} Say "talk out loud" to hear it.` });
  const by = QUICKER.test(s) ? 1 : SLOWER.test(s) ? -1 : 0;
  if (by) {
    const speed = step(BUDDY_SPEEDS, now.speed, by);
    if (speed === now.speed) return { to: {}, line: by > 0 ? "This is as quick as I get." : "This is as slow as I get." };
    return heard({ speed }, speed === "usual" ? "Back to my usual speed." : by > 0 ? "Quicker, like this." : "Slower, like this.");
  }
  const up = HIGHER.test(s) ? 1 : LOWER.test(s) ? -1 : 0;
  if (up) {
    const pitch = step(BUDDY_PITCHES, now.pitch, up);
    if (pitch === now.pitch) return { to: {}, line: up > 0 ? "This is as high as I get." : "This is as low as I get." };
    return heard({ pitch }, pitch === "usual" ? "Back to my usual voice." : up > 0 ? "Higher, like this." : "Deeper, like this.");
  }
  if (USUAL.test(s)) {
    if (now.speed === "usual" && now.pitch === "usual") return { to: {}, line: "This is my usual voice." };
    return heard({ speed: "usual", pitch: "usual" }, "Back to my usual voice.");
  }
  const fun = FUN.find((f) => f.say.test(s));
  return fun ? heard({ speed: fun.speed, pitch: fun.pitch }, fun.line) : null;
}

const NAMED = [
  /^(?:use|try|take|have|talk (?:in|with)|speak (?:in|with)) the voice (?:of |called |named )?(.+)$/,
  /^(?:use|try|take|have|talk (?:in|with)|speak (?:in|with)) (?:the )?(.+?)(?:'s|s')? voice$/,
];
const LIKE = /^(?:talk|speak|sound) (?:like|as) (.+)$/;
const NEXT = /^(?:change|swap|switch) (?:your )?voices?$|^(?:use|try|have|get|pick) (?:a |an )?(?:other|another|different|new|next) voice$|^(?:the )?next voice$|^try (?:another|the next)(?: voice)?$/;
const WHICH = /^(?:what|which) voices (?:do you have|have you got|are there|can you (?:use|do|speak in|talk in))$|^what other voices (?:do you have|are there)$/;

/** Another voice asked for, by its name or not, or null. Whether there is one by that name is for the caller to see. */
export function voiceAsked(s: string): VoiceAsk | null {
  if (NEXT.test(s)) return "next";
  if (WHICH.test(s)) return "which";
  for (const one of NAMED) {
    const name = one.exec(s)?.[1].trim();
    if (name) return { name, sure: true };
  }
  const name = LIKE.exec(s)?.[1].trim();
  return name ? { name, sure: false } : null;
}

export interface VoiceKnown {
  id: string;
  label: string;
}

/** The voice people mean: "aria" is Aria (Natural) where there is no other Aria. */
function voiceCalled(name: string, voices: readonly VoiceKnown[]): VoiceKnown | undefined {
  const plain = (label: string) => label.toLowerCase();
  return voices.find((v) => plain(v.label) === name) ?? voices.find((v) => plain(v.label).split(/[ (]/)[0] === name);
}

/** Out of the voices there are, the one asked for, and what it says in it. null when it wasn't about a voice after all. */
export function voiceFor(ask: VoiceAsk, voices: readonly VoiceKnown[], now: { voice: string; speak: boolean }): Sounding | null {
  const some = voices.slice(0, 8).map((v) => v.label);
  const list = some.length > 1 ? `${some.slice(0, -1).join(", ")} or ${some[some.length - 1]}` : some[0];
  if (ask === "which") {
    if (voices.length < 2) return { to: {}, line: "Only this one." };
    const other = voices.find((v) => v.id !== now.voice) ?? voices[0];
    return { to: {}, line: `${voices.length > some.length ? `${voices.length} of them. ` : ""}I can use ${list}. Say "use the voice ${other.label}".` };
  }
  let next: VoiceKnown | undefined;
  if (ask === "next") next = voices.length > 1 ? voices[(voices.findIndex((v) => v.id === now.voice) + 1) % voices.length] : undefined;
  else next = voiceCalled(ask.name, voices);
  if (!next) {
    if (ask === "next") return { to: {}, line: "This is the only voice I have." };
    return ask.sure ? { to: {}, line: `I have no voice by that name.${some.length > 1 ? ` I can use ${list}.` : ""}` } : null;
  }
  if (next.id === now.voice) return { to: {}, line: "This is that voice." };
  return { to: { voice: next.id }, line: now.speak ? `This is ${next.label}.` : `${next.label} it is. Say "talk out loud" to hear it.` };
}

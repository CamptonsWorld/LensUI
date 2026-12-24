// Lens Buddy: dressing it by saying so. "Wear a red scarf", "take off the hat", "look like chrome",
// "call yourself Pip", and "be Pip" for one the person kept. Read here, with no AI, and only when the
// whole sentence is about the Buddy: "change to Obsidian" could be Lens's theme, so that one is left
// to Lens.
import { LOOKS } from "../looks";
import { rollStyle } from "../share";
import { withLook } from "../style";
import { NAME_MAX, defaultSettings, withSaved, type SavedBuddy } from "../store";
import { WEAR_COLOURS, type BuddyStyle, type WearColour, type WearSlot } from "../types";
import { NO_WEAR, WEAR, noWear, wearById, type WearItem } from "../wear";

export interface Dressing {
  style?: BuddyStyle;
  name?: string;
  voice?: string;
  /** The Buddies the person keeps. */
  saved?: SavedBuddy[];
}

/** What it is besides its look: its name and voice, and the Buddies the person keeps. */
export interface Itself {
  name: string;
  voice: string;
  saved: SavedBuddy[];
}

const ALSO: Record<string, string> = {
  hat: "tophat", "party hat": "party", sunglasses: "shades", specs: "glasses", spectacles: "glasses", bowtie: "bowtie", necklace: "pendant", "magnifying glass": "magnifier",
  coffee: "mug", cup: "mug", tea: "mug", "magic wand": "wand", light: "lantern", rucksack: "backpack", cloak: "cape", headset: "headphones", "wooly hat": "beanie",
};
const COLOUR_ALSO: Record<string, WearColour> = { black: "ink", white: "snow", yellow: "gold", golden: "gold", purple: "violet" };

const colourOf = (word: string): WearColour | null => COLOUR_ALSO[word] ?? WEAR_COLOURS.find((c) => c === word && c !== "look") ?? null;
const thing = (words: string): WearItem | null => WEAR.find((w) => w.label.toLowerCase() === words || w.id === words) ?? (Object.hasOwn(ALSO, words) ? wearById(ALSO[words]) : null);
const named = (item: WearItem): string => item.label.toLowerCase();

const SLOT_WORDS: Record<string, WearSlot> = { hat: "head" };

const listed = (names: string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}` : names[0]);

/** Being another Buddy the person kept, keeping this one, or saying who there is. */
function whoAsked(plain: string, now: BuddyStyle, me: Itself): { to: Dressing; line: string } | null {
  const s = plain.toLowerCase();
  const be = /^(?:be|become|bring out|bring back|switch to|change to|change into|turn into|let me talk to|i want to talk to) (.+)$/.exec(s);
  const one = be ? me.saved.find((b) => b.name.toLowerCase() === be[1]) : null;
  if (one) return { to: { name: one.name, style: one.style, ...(one.voice === undefined ? {} : { voice: one.voice }) }, line: `Hello, I'm ${one.name}.` };
  if (/^(who else (is there|can you be)|who can you be|(which|what) buddies (do i have|are there)|who are my buddies)$/.test(s)) {
    const others = me.saved.map((b) => b.name).filter((n) => n.toLowerCase() !== me.name.toLowerCase());
    if (!others.length) return { to: {}, line: 'Only me so far. Say "keep yourself" and I wait here, whatever you try next.' };
    return { to: {}, line: `I can also be ${listed(others)}. Say "be ${others[0]}".` };
  }
  const keep = /^(?:keep|save) (?:yourself|this look|this buddy|your look|how you look)(?: as (.+))?$/i.exec(plain);
  if (keep) {
    const name = (keep[1] ?? me.name).trim().slice(0, NAME_MAX).trim();
    const { saved } = withSaved({ ...defaultSettings(), ...me, name, style: now }, Date.now().toString(36));
    return { to: { saved, ...(name === me.name ? {} : { name }) }, line: `${name} is kept. Say "be ${name}" to have me back like this.` };
  }
  return null;
}

/** What the person asked it to wear, look like or be, and what it says as it changes. */
export function dressAsked(say: string, now: BuddyStyle, me?: Itself): { to: Dressing; line: string } | null {
  const plain = say.replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "").replace(/^(?:please|can you|could you|now) /i, "").replace(/ (?:please|for me)$/i, "");
  const s = plain.toLowerCase();

  const who = me ? whoAsked(plain, now, me) : null;
  if (who) return who;

  const called = /^(?:call yourself|your (?:new )?name is|i(?:'ll| will) call you) (.+)$/i.exec(plain);
  if (called) {
    const name = called[1].trim().slice(0, NAME_MAX).trim();
    return name ? { to: { name }, line: `${name} it is.` } : null;
  }
  if (/^(surprise me|dress yourself|pick (a|your own) (new )?look)$/.test(s)) return { to: { style: rollStyle() }, line: "How is this?" };
  if (/^(take (everything|it all) off|take off everything|wear nothing)$/.test(s)) return { to: { style: { ...now, wear: noWear() } }, line: "Back to plain me." };

  const off = /^(?:take off|put away|drop|lose) (?:the|your|that) (.+)$/.exec(s) ?? /^take (?:the|your|that) (.+) off$/.exec(s);
  if (off) {
    const item = thing(off[1]);
    // "The hat" is whichever one is on.
    const slot = SLOT_WORDS[off[1]] ?? item?.slot;
    const on = slot ? wearById(now.wear[slot]) : null;
    if (!slot || (item && on && on.id !== item.id && !SLOT_WORDS[off[1]])) return null;
    if (!on) return { to: {}, line: "I'm not wearing one." };
    return { to: { style: { ...now, wear: { ...now.wear, [slot]: NO_WEAR } } }, line: `The ${named(on)} ${on.many ? "are" : "is"} off.` };
  }

  const on = /^(?:wear|put on|try on|try|hold|carry) (?:(?:a|an|the|your|some|a pair of) )?(.+)$/.exec(s);
  if (on) {
    let words = on[1];
    const first = words.split(" ")[0];
    let colour = colourOf(first);
    // "Bow tie" is a thing, and so is "party hat": a colour is only taken off the front.
    if (colour && !thing(words)) words = words.slice(first.length + 1);
    else colour = null;
    const item = thing(words);
    if (item) {
      const wearColour = colour ? { ...now.wearColour, [item.slot]: colour } : now.wearColour;
      const verb = item.many ? "suit" : "suits";
      return { to: { style: { ...now, wear: { ...now.wear, [item.slot]: item.id }, wearColour } }, line: `The ${named(item)} ${verb} me, I think.` };
    }
  }

  const look = /^(?:be|look like|wear|try|put on|change your look to|change yourself to|turn yourself|make yourself|turn into) (?:the )?(.+?)(?: look)?$/.exec(s) ?? /^(?:change|switch) to (?:the )?(.+) look$/.exec(s);
  const preset = look ? LOOKS.find((l) => l.label.toLowerCase() === look[1]) : null;
  if (preset) return { to: { style: withLook(now, preset) }, line: `${preset.label}. ${preset.line}` };
  return null;
}

// Lens Buddy: dressing it by saying so. "Wear a red scarf", "take off the hat", "dress up as a
// wizard", "look like chrome", "call yourself Pip", and "be Pip" for one the person kept. Its colours,
// hair and build are read in restyle.ts, and how it is ("be more playful") in manner.ts. Read here,
// with no AI, and only when the whole sentence is about the Buddy: "change to Obsidian" could be
// Lens's theme, so that one is left to Lens.
import { LOOKS } from "../looks";
import { OUTFITS, dressIn, outfitNamed, outfitOn, outfitsFor, type Outfit } from "../outfits";
import { rollStyle } from "../share";
import { aSign, signAlong } from "../sign";
import { withLook } from "../style";
import type { BuddySound } from "../sounds";
import { NAME_MAX, defaultSettings, soundOf, withSaved, type SavedBuddy } from "../store";
import { WEAR_COLOURS, type BuddyLevel, type BuddyStyle, type BuddyTemper, type WearColour } from "../types";
import { AUTO_WEAR, FOLLOWING_THINGS, FOLLOW_SLOTS, NO_WEAR, WEAR, followEmpty, noWearColour, putOn, startWear, wearById, wearingWords, type WearItem } from "../wear";
import { brainAnswers, type BuddyBrain } from "./brains";
import { mannerAsked } from "./manner";
import { restyleAsked } from "./restyle";
import { soundAsked } from "./sounding";

export interface Dressing extends Partial<BuddySound> {
  style?: BuddyStyle;
  name?: string;
  /** Says its answers aloud as well. */
  speak?: boolean;
  brain?: BuddyBrain;
  temper?: BuddyTemper;
  level?: BuddyLevel;
  /** Whether it dresses for the weather. */
  weather?: boolean;
  /** The Buddies the person keeps. */
  saved?: SavedBuddy[];
}

/** What it is besides its look: its name and voice, who answers for it, how it is, and the Buddies the person keeps. */
export interface Itself extends BuddySound {
  name: string;
  speak: boolean;
  brain: BuddyBrain;
  temper: BuddyTemper;
  level: BuddyLevel;
  weather: boolean;
  saved: SavedBuddy[];
}

/** What else people call each thing it can wear, besides its label. */
const ALSO: Record<string, string> = {
  // On the head.
  hat: "tophat", "wooly hat": "beanie", "woolly hat": "beanie", "winter hat": "beanie", "bobble hat": "beanie", "baseball cap": "cap", tiara: "crown", "birthday hat": "party", headset: "headphones",
  "witch hat": "wizard", "witch's hat": "wizard", "magic hat": "wizard", "pointed hat": "wizard", "sun hat": "straw", sunhat: "straw", "chef hat": "chef", "cook's hat": "chef",
  "builder's hat": "hardhat", "construction hat": "hardhat", "safety helmet": "hardhat", "graduation cap": "graduate", "graduation hat": "graduate", "propeller hat": "propeller",
  "night cap": "nightcap", "sleeping cap": "nightcap", "christmas hat": "santa", "reindeer antlers": "antlers", "ear muffs": "earmuffs", sweatband: "headband", "crown of flowers": "blossoms",
  "rabbit ears": "bunny", "kitten ears": "cat", "devil horns": "horns", "space helmet": "helmet", "astronaut helmet": "helmet",
  // On the face.
  sunglasses: "shades", specs: "glasses", spectacles: "glasses", "reading glasses": "glasses", "heart shaped glasses": "hearts", "star shaped glasses": "stars", "ski goggles": "goggles",
  eyepatch: "patch", "pirate patch": "patch", "clown nose": "nose", mustache: "moustache", "cat whiskers": "whiskers", "band aid": "plaster", "band-aid": "plaster",
  // At the neck.
  necktie: "tie", necklace: "pendant", "pearl necklace": "pearls", lei: "garland", "flower garland": "garland", collar: "bell", neckerchief: "bandana",
  "sheriff's badge": "badge", "sheriff badge": "badge", "name tag": "lanyard", "name badge": "lanyard",
  // On the back.
  cloak: "cape", rucksack: "backpack", "school bag": "backpack", bag: "satchel", "messenger bag": "satchel", briefcase: "satchel", "angel wings": "wings", "fairy wings": "butterfly",
  "electric guitar": "guitar", "jet pack": "jetpack", "fox tail": "tail", "fox's tail": "tail", "turtle shell": "shell", "tortoise shell": "shell", "surf board": "surfboard",
  // In the hand.
  "magnifying glass": "magnifier", coffee: "mug", cup: "mug", tea: "mug", "cup of tea": "mug", "cup of coffee": "mug", "hot chocolate": "mug", "magic wand": "wand", light: "lantern", torch: "lantern",
  mobile: "phone", "mobile phone": "phone", mic: "microphone", "paint brush": "brush", pen: "pencil", gamepad: "controller", "game controller": "controller",
  bouquet: "flowers", "bunch of flowers": "flowers", roses: "flowers", bear: "teddy", "teddy bear": "teddy", "ice cream cone": "icecream", "coconut drink": "coconut", cocktail: "coconut",
  brolly: "umbrella", parasol: "umbrella", "christmas present": "gift", snowglobe: "globe", firework: "sparkler",
};
const COLOUR_ALSO: Record<string, WearColour> = { black: "ink", white: "snow", yellow: "gold", golden: "gold", purple: "violet", grey: "silver", gray: "silver" };

/** The colour a word is for something it wears. */
export const colourOf = (word: string): WearColour | null => COLOUR_ALSO[word] ?? WEAR_COLOURS.find((c) => c === word && c !== "look") ?? null;
const thing = (words: string): WearItem | null => WEAR.find((w) => w.label.toLowerCase() === words || w.id === words) ?? (Object.hasOwn(ALSO, words) ? wearById(ALSO[words]) : null);
const named = (item: WearItem): string => item.label.toLowerCase();

/** Words that fit several things: "take off your glasses" is about whichever of these is on. */
const KINDS: Record<string, readonly string[]> = {
  hat: WEAR.filter((w) => w.slot === "head").map((w) => w.id),
  glasses: ["glasses", "shades", "square", "hearts", "stars", "goggles", "visor", "monocle"],
  necklace: ["pendant", "pearls", "medal", "garland"],
  wings: ["wings", "butterfly"],
  ears: ["cat", "bunny"],
  bag: ["backpack", "satchel"],
};
/** The thing it has on that some words name. */
function onNow(words: string, now: BuddyStyle): WearItem | null {
  const item = thing(words);
  if (item && now.wear[item.slot] === item.id) return item;
  const all = Object.hasOwn(KINDS, words) ? KINDS[words] : [];
  return wearById(all.find((id) => Object.values(now.wear).includes(id)) ?? NO_WEAR);
}

const listed = (names: string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}` : names[0]);

/** Being another Buddy the person kept, keeping this one, or saying who there is. */
function whoAsked(plain: string, now: BuddyStyle, me: Itself): { to: Dressing; line: string } | null {
  const s = plain.toLowerCase();
  const be = /^(?:be|become|bring out|bring back|switch to|change to|change into|turn into|let me talk to|i want to talk to) (.+)$/.exec(s);
  const one = be ? me.saved.find((b) => b.name.toLowerCase() === be[1]) : null;
  if (one) {
    const { name, style, brain, temper } = one;
    const sound = one.voice === undefined ? {} : soundOf(one, me);
    // Another AI hears what is said from here on, so it says which.
    const other = brain && brain !== me.brain ? ` ${brainAnswers(brain)}` : "";
    return { to: { name, style, ...sound, ...(brain ? { brain } : {}), ...(temper ? { temper } : {}) }, line: `Hello, I'm ${name}.${other}` };
  }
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

const OUTFIT_WORD = "(?:outfit|costume|clothes|clothing|get-up)";
/** "Wear the winter outfit", "change into your party clothes", "put on the cook's costume". */
const IN_OUTFIT = new RegExp(`^(?:wear|put on|try on|try|change into|get into) (?:(?:a|an|the|your|some) )?(.+?)(?:'s)? ${OUTFIT_WORD}$`);
/** "Dress up as a wizard", "dress for the beach", "get dressed for winter". */
const DRESS_AS = /^(?:dress|dress up|get dressed|get dressed up|dress yourself(?: up)?) (?:as|like|for) (?:(?:a|an|the|your|my|some) )?(.+?)$/;
/** Any outfit will do: the one for this time of year first. */
const ANY_OUTFIT = new RegExp(
  `^(?:dress up|get dressed|get dressed up|wear something (?:else|nice|new|different|fun)|(?:change|swap) (?:your )?${OUTFIT_WORD}|(?:wear|put on|try|try on|pick) (?:an|another|a different|a new) ${OUTFIT_WORD}|(?:wear|put on) an ${OUTFIT_WORD})$`,
);
const THE_SEASON = /^(?:season|today|time of year|weather|day)$/;

/** A whole outfit by its name, or any that suits the time of year. */
function outfitAsked(s: string, now: BuddyStyle, today: Date, shown: BuddyStyle): { to: Dressing; line: string } | null {
  const wearIt = (o: Outfit) => ({ to: { style: dressIn(now, o) }, line: `${o.label}. ${o.line}` });
  const suits = (): Outfit => {
    const on = outfitOn(now);
    const { now: season, rest } = outfitsFor(today);
    const fresh = season.find((o) => o !== on);
    // Asked again, it goes on to the ones for any day.
    return on && season.includes(on) ? rest[Math.floor(Math.random() * rest.length)] : (fresh ?? rest[0]);
  };
  if (ANY_OUTFIT.test(s)) return wearIt(suits());
  if (/^(?:what (?:can|could) you wear|what (?:do|have) you (?:have|got) to wear|(?:what|which) (?:outfits|costumes|clothes|hats) (?:do you have|have you got|are there|can you wear)|what can you dress up as)$/.test(s)) {
    const { now: season, rest } = outfitsFor(today);
    const [one, two] = [...season, ...rest];
    return { to: {}, line: `${OUTFITS.length} outfits and ${WEAR.length} things. Say "dress up", "wear the ${one.label} outfit" or "wear the ${two.label} outfit".` };
  }
  if (/^what are you (?:wearing|dressed as)$/.test(s)) {
    const worn = wearingWords(shown, aSign(shown)), on = outfitOn(now);
    return { to: {}, line: worn ? `${on ? `The ${on.label} outfit: ` : "I'm wearing "}${worn}.` : 'Nothing at all. Say "dress up" and I will.' };
  }
  // "Be a pirate" is only an outfit where there is one: a look and a size are asked for in the same words.
  const become = /^(?:be|become|look like|(?:turn|change) into|(?:turn|make|change) yourself(?: into)?) ((?:a|an|the) .+)$/.exec(s);
  const one = become && outfitNamed(become[1]);
  if (one) return wearIt(one);
  const asked = IN_OUTFIT.exec(s) ?? DRESS_AS.exec(s) ?? /^wear something (.+)$/.exec(s);
  if (!asked) return null;
  // "Dress for cold weather" and "for Christmas day" name the same things with a word more.
  const named = THE_SEASON.test(asked[1]) ? suits() : (outfitNamed(asked[1]) ?? outfitNamed(asked[1].replace(/ (?:day|time|weather|season)$/, "")));
  if (named) return wearIt(named);
  // One thing, or only a colour: "dress up as a cloud" is a cloud on its head, "something red" a red scarf.
  const item = thing(asked[1]);
  if (item) return dressAsked(`wear ${item.label}`, now);
  if (colourOf(asked[1])) return dressAsked(`wear a ${asked[1]} ${wearById(now.wear.neck) ? "cap" : "scarf"}`, now);
  return { to: {}, line: 'I have no outfit for that. Try "dress up as a wizard" or "dress up as an astronaut".' };
}

/** A new colour for something it has on: "make your hat red". */
function tinted(s: string, now: BuddyStyle, shown: BuddyStyle): { to: Dressing; line: string } | null {
  const said = /^(?:make|turn|paint|change|colou?r) (?:the|your) (.+?) (?:to )?([a-z]+)$/.exec(s);
  const colour = said && colourOf(said[2]);
  if (!said || !colour) return null;
  // Only what it is wearing: "make the light red" may be about the room.
  const on = onNow(said[1], shown);
  if (!on) return null;
  return { to: { style: { ...now, wearColour: { ...now.wearColour, [on.slot]: colour } } }, line: `${on.many ? "They are" : "It is"} ${said[2]} now.` };
}

/** What was asked, without its full stop and what is only polite. */
export const plainAsk = (say: string): string =>
  say.replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "").replace(/^(?:please|can you|could you|now) /i, "").replace(/,? (?:please|for me)$/i, "");

/**
 * What the person asked it to wear, look like or be, and what it says as it changes. `shown` is what is
 * on it this moment: a place that follows Lens may have something in it that nobody chose.
 */
export function dressAsked(say: string, now: BuddyStyle, me?: Itself, today: Date = new Date(), shown: BuddyStyle = now): { to: Dressing; line: string } | null {
  const plain = plainAsk(say);
  const s = plain.toLowerCase();

  const who = me ? (whoAsked(plain, now, me) ?? soundAsked(s, me) ?? mannerAsked(s, me)) : null;
  if (who) return who;

  const called = /^(?:call yourself|your (?:new )?name is|i(?:'ll| will) call you) (.+)$/i.exec(plain);
  if (called) {
    const name = called[1].trim().slice(0, NAME_MAX).trim();
    return name ? { to: { name }, line: `${name} it is.` } : null;
  }
  if (/^(surprise me|dress yourself|pick (a|your own) (new )?look)$/.test(s)) return { to: { style: signAlong(rollStyle(), now) }, line: "How is this?" };
  if (/^(?:take (?:everything|it all) off|take off everything|wear nothing|take (?:the|your) (?:outfit|costume|clothes) off|take off (?:the|your) (?:outfit|costume|clothes))$/.test(s)) {
    return { to: { style: { ...now, wear: startWear(), wearColour: noWearColour() } }, line: "Back to plain me." };
  }
  // Every place but its back can go by what Lens is doing, or not.
  if (/^(?:stop following|don't follow|do not follow) lens$/.test(s)) {
    const plain = FOLLOW_SLOTS.reduce((style, slot) => (style.wear[slot] === AUTO_WEAR ? putOn(style, slot, NO_WEAR) : style), now);
    return plain === now ? { to: {}, line: "I don't, as it is." } : { to: { style: plain }, line: "I won't. I only wear what you give me." };
  }
  if (/^(?:follow (?:along with )?lens|follow what lens (?:is doing|does)|dress for what lens is doing)$/.test(s)) {
    const line = "Headphones with music, a wand while Lens works.";
    if (FOLLOW_SLOTS.every((slot) => now.wear[slot] === AUTO_WEAR)) return { to: {}, line: `I do. ${line}` };
    return { to: { style: FOLLOW_SLOTS.reduce((style, slot) => putOn(style, slot, AUTO_WEAR), now) }, line: `I will. ${line}` };
  }
  if (me && /^(?:dress|dress up|get dressed|wear something) for the weather$|^(?:go by|follow) the weather$/.test(s)) {
    const style = followEmpty(now);
    const line = "An umbrella in the rain, a scarf in the cold, shades in the heat.";
    if (me.weather && FOLLOW_SLOTS.every((slot) => now.wear[slot] !== NO_WEAR)) return { to: {}, line: `I do. ${line}` };
    return { to: { style, weather: true }, line: `I will. ${line} I look at your Dashboard's Weather widget every half hour.` };
  }
  if (me && /^(?:(?:stop dressing|don't dress|do not dress) for|stop (?:following|going by)|don't (?:follow|go by)|ignore|forget) the weather$/.test(s)) {
    return me.weather ? { to: { weather: false }, line: "I won't look at the weather any more." } : { to: {}, line: "I don't, as it is." };
  }
  const outfit = outfitAsked(s, now, today, shown) ?? tinted(s, now, shown);
  if (outfit) return outfit;

  const off = /^(?:take off|put away|drop|lose) (?:the|your|that) (.+)$/.exec(s) ?? /^take (?:the|your|that) (.+) off$/.exec(s);
  if (off) {
    const item = thing(off[1]);
    // A place that follows Lens has things in it that come and go. Told to take one off, it stops following.
    const on = onNow(off[1], shown) ?? (item && now.wear[item.slot] === AUTO_WEAR && FOLLOWING_THINGS.includes(item.id) ? item : null);
    if (on) {
      const gone = `The ${named(on)} ${on.many ? "are" : "is"} ${on.slot === "hand" ? "away" : "off"}`;
      const line = now.wear[on.slot] === AUTO_WEAR ? `${gone} for good. Say "follow Lens" and ${on.many ? "they" : "it"} can come back.` : `${gone}.`;
      return { to: { style: putOn(now, on.slot, NO_WEAR) }, line };
    }
    if (item) return { to: {}, line: `I'm not ${item.slot === "hand" ? "holding" : "wearing"} ${item.many ? "any" : "one"}.` };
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
      const dressed = putOn(now, item.slot, item.id);
      const style = colour ? { ...dressed, wearColour: { ...dressed.wearColour, [item.slot]: colour } } : dressed;
      return { to: { style }, line: `The ${named(item)} ${item.many ? "suit" : "suits"} me, I think.` };
    }
  }

  const look = /^(?:be|look like|wear|try|put on|change your look to|change yourself to|turn yourself|make yourself|turn into) (?:the )?(.+?)(?: look)?$/.exec(s) ?? /^(?:change|switch) to (?:the )?(.+) look$/.exec(s);
  const preset = look ? LOOKS.find((l) => l.label.toLowerCase() === look[1]) : null;
  if (preset) return { to: { style: withLook(now, preset) }, line: `${preset.label}. ${preset.line}` };

  // Its colours, hair, face and build.
  const other = restyleAsked(s, now);
  return other ? { to: other.style === now ? {} : { style: other.style }, line: other.line } : null;
}

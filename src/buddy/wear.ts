// Lens Buddy: what it can wear. One thing in each of five places: on the head, on the face, at the
// neck, on the back and in a hand. Things take their colours from the look, so nothing ever clashes
// with a theme, and a thing never changes how the Buddy moves or what it does (IDENTITY §3.1).
//
// Everything is a small mesh (render/wearMeshes.ts): what is on the head and the face turns with the
// head, the rest turns with the body.
import { handAt, solidArm } from "./arms";
import { AHEAD, type ArmPose, type WristPose } from "./render/body";
import type { Around, BuddyStyle, MagicState, WearColour, WearSlot } from "./types";

/** How the arm is held while the hand has something in it. */
export interface Hold extends ArmPose, Partial<WristPose> {
  /** 0…1: how far the hand closes round it. A handle or a string is held in a fist; a mug sits on an open hand. */
  grip: number;
  /** What hangs from the hand would go through the floor while it sits: it is held up like this then. */
  sitting?: ArmPose;
  /** Held in both: the other arm does the same, and the thing is between the two hands. This is as high and as low as a move takes it. */
  both?: { up: ArmPose & WristPose; down: ArmPose & WristPose };
}
/** The arm by its two angles as they look from the front, with the hand in front of the body (1) or beside it (0). */
const held = (arm: number, fore: number, front: 0 | 1, grip: number): Hold => ({ ...solidArm(arm, fore, front), grip });

export interface WearItem {
  id: string;
  slot: WearSlot;
  label: string;
  /** One plain line: what it is, and what in Lens it goes with. */
  line: string;
  /** Its name is already more than one ("glasses", "wings"), so it is never "a glasses". */
  many?: true;
  /** The colour it comes in, where the thing itself has one (a Santa hat). Otherwise it takes the look's. */
  own?: WearColour;
  hold?: Hold;
}

/** Up beside the face, in a fist. */
const RAISED: Hold = held(0.14, 2.5, 1, 1);
/** On an open hand, in front of the chest. */
const ON_HAND: Hold = held(0.34, -1.9, 1, 0);
/** From a handle, low beside it, and with its arm bent while it sits. */
const FROM_HAND: Hold = { ...held(0.34, 0.5, 0, 1), sitting: solidArm(0.5, 1.45, 0) };
/** By its lower corners, in front of the chest, elbows at its sides: whatever is on it can be read. `y` is how high its hands are. */
const byCorners = (y: number): ArmPose & WristPose => handAt(0.44, y, AHEAD, [1, 0.9, -0.3], [-1, 0.35, 0.1], [0, 0, -1]);
const BY_CORNERS: Hold = { ...byCorners(0.74), grip: 1, both: { up: byCorners(0.56), down: byCorners(0.84) } };

/** What its sign is called among the things in a hand (sign.ts). */
export const SIGN = "sign";

export const NO_WEAR = "none";
/** "Follows Lens": whatever fits what is going on (`wearNow`). How every place but the back starts out. */
export const AUTO_WEAR = "auto";

export const WEAR: readonly WearItem[] = [
  { id: "cap", slot: "head", label: "Cap", line: "A plain cap." },
  { id: "beanie", slot: "head", label: "Beanie", line: "For cold mornings." },
  { id: "tophat", slot: "head", label: "Top hat", line: "For Showtime." },
  { id: "crown", slot: "head", label: "Crown", line: "For a very good day." },
  { id: "party", slot: "head", label: "Party hat", line: "For when something is done." },
  { id: "halo", slot: "head", label: "Halo", line: "A ring of light." },
  { id: "headphones", slot: "head", label: "Headphones", line: "For Lens Music.", many: true },
  { id: "bow", slot: "head", label: "Bow", line: "A bow, a little to one side." },
  { id: "antenna", slot: "head", label: "Antenna", line: "For listening." },
  { id: "flower", slot: "head", label: "Flower", line: "One flower, by the ear." },
  { id: "wizard", slot: "head", label: "Wizard hat", line: "For Lens Magic." },
  { id: "cowboy", slot: "head", label: "Cowboy hat", line: "A wide brim, turned up at the sides.", own: "brown" },
  { id: "straw", slot: "head", label: "Straw hat", line: "For the sun.", own: "gold" },
  { id: "beret", slot: "head", label: "Beret", line: "For painting a backdrop." },
  { id: "chef", slot: "head", label: "Chef's hat", line: "For when something is cooking.", own: "snow" },
  { id: "hardhat", slot: "head", label: "Hard hat", line: "For building things. The lamp works.", own: "gold" },
  { id: "graduate", slot: "head", label: "Mortarboard", line: "For passing something.", own: "gold" },
  { id: "propeller", slot: "head", label: "Propeller cap", line: "It doesn't fly." },
  { id: "nightcap", slot: "head", label: "Nightcap", line: "For late nights." },
  { id: "santa", slot: "head", label: "Santa hat", line: "For December.", own: "red" },
  { id: "antlers", slot: "head", label: "Antlers", line: "For a walk in the snow.", many: true },
  { id: "earmuffs", slot: "head", label: "Earmuffs", line: "Soft, and warm.", many: true },
  { id: "headband", slot: "head", label: "Headband", line: "For a good run." },
  { id: "blossoms", slot: "head", label: "Flower crown", line: "Fresh every morning." },
  { id: "sprout", slot: "head", label: "Sprout", line: "Something is growing.", own: "green" },
  { id: "cat", slot: "head", label: "Cat ears", line: "They hear a tin from two rooms away.", many: true },
  { id: "bunny", slot: "head", label: "Bunny ears", line: "One of them never stays up.", many: true, own: "snow" },
  { id: "horns", slot: "head", label: "Horns", line: "Small ones. It stays polite.", many: true, own: "red" },
  { id: "helmet", slot: "head", label: "Helmet", line: "For a long way up, where there is no air.", own: "snow" },
  { id: "cloud", slot: "head", label: "Cloud", line: "A small one of its own.", own: "snow" },

  { id: "glasses", slot: "face", label: "Glasses", line: "Round frames.", many: true },
  { id: "shades", slot: "face", label: "Shades", line: "For light themes.", many: true },
  { id: "monocle", slot: "face", label: "Monocle", line: "One lens. Fitting." },
  { id: "square", slot: "face", label: "Square glasses", line: "For the small print.", many: true },
  { id: "hearts", slot: "face", label: "Heart glasses", line: "Everything looks kinder.", many: true, own: "pink" },
  { id: "stars", slot: "face", label: "Star glasses", line: "For Showtime, front row.", many: true, own: "gold" },
  { id: "visor", slot: "face", label: "Visor", line: "Dark glass, and one line of light." },
  { id: "goggles", slot: "face", label: "Goggles", line: "For snow, and for going fast.", many: true },
  { id: "mask", slot: "face", label: "Party mask", line: "Nobody will know." },
  { id: "patch", slot: "face", label: "Eye patch", line: "For life at sea.", own: "ink" },
  { id: "nose", slot: "face", label: "Red nose", line: "It lights the way.", own: "red" },
  { id: "moustache", slot: "face", label: "Moustache", line: "Curled at both ends.", own: "ink" },
  { id: "whiskers", slot: "face", label: "Whiskers", line: "They go with the ears.", many: true },
  { id: "plaster", slot: "face", label: "Plaster", line: "A small scrape. It's fine.", own: "snow" },

  { id: "scarf", slot: "neck", label: "Scarf", line: "Once round, one end hanging." },
  { id: "bowtie", slot: "neck", label: "Bow tie", line: "For dressing up." },
  { id: "tie", slot: "neck", label: "Tie", line: "For work." },
  { id: "pendant", slot: "neck", label: "Pendant", line: "A small lens with the cloud in it." },
  { id: "medal", slot: "neck", label: "Medal", line: "For getting to the end." },
  { id: "pearls", slot: "neck", label: "Pearls", line: "One row, all the same size.", many: true },
  { id: "garland", slot: "neck", label: "Garland", line: "A ring of flowers, for warm places." },
  { id: "bell", slot: "neck", label: "Bell", line: "You always know where it is.", own: "red" },
  { id: "bandana", slot: "neck", label: "Bandana", line: "Folded, and tied at the back.", own: "red" },
  { id: "badge", slot: "neck", label: "Badge", line: "A star, pinned to the chest.", own: "gold" },
  { id: "lanyard", slot: "neck", label: "Lanyard", line: "For a day of talks." },
  { id: "camera", slot: "neck", label: "Camera", line: "For Snip.", own: "ink" },

  { id: "cape", slot: "back", label: "Cape", line: "It hangs to the shins." },
  { id: "backpack", slot: "back", label: "Backpack", line: "For Lens on the move." },
  { id: "wings", slot: "back", label: "Wings", line: "Small ones. They open and close.", many: true },
  { id: "butterfly", slot: "back", label: "Butterfly wings", line: "Large ones, in the look's colours.", many: true },
  { id: "guitar", slot: "back", label: "Guitar", line: "For Lens Music.", own: "orange" },
  { id: "jetpack", slot: "back", label: "Jetpack", line: "For quick errands." },
  { id: "satchel", slot: "back", label: "Satchel", line: "For carrying files about.", own: "brown" },
  { id: "tail", slot: "back", label: "Tail", line: "A fox's. It sways.", own: "orange" },
  { id: "shell", slot: "back", label: "Shell", line: "Home, wherever it is.", own: "green" },
  { id: "surfboard", slot: "back", label: "Surfboard", line: "For the first warm day." },
  { id: "skis", slot: "back", label: "Skis", line: "For the first snow.", many: true },

  { id: SIGN, slot: "hand", label: "Sign", line: "Your words on a card, in both hands.", hold: BY_CORNERS },
  { id: "magnifier", slot: "hand", label: "Magnifier", line: "A lens of its own, for searching.", hold: held(0.14, 2.5, 1, 1) },
  { id: "mug", slot: "hand", label: "Mug", line: "For long work.", hold: held(0.34, -1.9, 1, 0) },
  { id: "balloon", slot: "hand", label: "Balloon", line: "It drifts a little.", hold: held(0.3, 0.34, 0, 1) },
  { id: "wand", slot: "hand", label: "Wand", line: "For Lens Magic.", hold: held(0.15, 2.3, 1, 1) },
  { id: "lantern", slot: "hand", label: "Lantern", line: "A little light for dark themes.", hold: FROM_HAND },
  { id: "book", slot: "hand", label: "Book", line: "For the Guide.", hold: held(0.22, -0.86, 1, 0) },
  { id: "phone", slot: "hand", label: "Phone", line: "For Lens Mobile.", hold: held(0.5, 2.5, 1, 1) },
  { id: "microphone", slot: "hand", label: "Microphone", line: "For Voice.", hold: held(0.95, 2.68, 1, 1) },
  { id: "brush", slot: "hand", label: "Paintbrush", line: "For Backdrop Lab.", hold: RAISED },
  { id: "pencil", slot: "hand", label: "Pencil", line: "For notes.", own: "gold", hold: RAISED },
  { id: "controller", slot: "hand", label: "Controller", line: "For games.", hold: ON_HAND },
  { id: "popcorn", slot: "hand", label: "Popcorn", line: "For a film.", own: "red", hold: ON_HAND },
  { id: "trophy", slot: "hand", label: "Trophy", line: "First place.", own: "gold", hold: RAISED },
  { id: "flag", slot: "hand", label: "Flag", line: "It waves.", hold: held(0.6, 2.2, 0, 1) },
  { id: "flowers", slot: "hand", label: "Flowers", line: "Picked for you.", many: true, hold: held(0.3, -2.14, 1, 1) },
  { id: "teddy", slot: "hand", label: "Teddy", line: "A small bear with a bow.", own: "brown", hold: ON_HAND },
  { id: "icecream", slot: "hand", label: "Ice cream", line: "Two scoops.", own: "pink", hold: RAISED },
  { id: "coconut", slot: "hand", label: "Coconut", line: "With a straw and an umbrella.", hold: ON_HAND },
  { id: "umbrella", slot: "hand", label: "Umbrella", line: "For rain on the Top Bar.", hold: held(0.2, 2.65, 1, 1) },
  { id: "pumpkin", slot: "hand", label: "Pumpkin", line: "A bucket for sweets, lit inside.", own: "orange", hold: FROM_HAND },
  { id: "gift", slot: "hand", label: "Present", line: "For whoever is nearest.", own: "red", hold: ON_HAND },
  { id: "cane", slot: "hand", label: "Candy cane", line: "Peppermint.", own: "red", hold: RAISED },
  { id: "globe", slot: "hand", label: "Snow globe", line: "One tree, always snowing.", own: "red", hold: ON_HAND },
  { id: "sparkler", slot: "hand", label: "Sparkler", line: "For the last night of the year.", hold: RAISED },
];

export const SLOT_COPY: Record<WearSlot, { label: string; none: string }> = {
  head: { label: "On the head", none: "Nothing" },
  face: { label: "On the face", none: "Nothing" },
  neck: { label: "At the neck", none: "Nothing" },
  back: { label: "On the back", none: "Nothing" },
  hand: { label: "In the hand", none: "Nothing" },
};

/** The places that can follow Lens, and the line under that choice in each. */
export const AUTO_COPY = {
  head: { label: "Follows Lens", line: "Headphones with music, a nightcap asleep, a party hat for good news. For the weather, a beanie or a straw hat." },
  face: { label: "Follows Lens", line: "Glasses while you show it how you do something, shades on a hot, clear day." },
  neck: { label: "Follows Lens", line: "For the weather: a scarf when it's cold out." },
  hand: { label: "Follows Lens", line: "A magnifier, wand or pencil as Lens thinks, works or learns, a book with the Guide, a mug in Focus sessions, an umbrella in rain." },
} as const satisfies Partial<Record<WearSlot, { label: string; line: string }>>;
/** What "Follows Lens" says for a place, or null where a place can't follow it. */
export const autoCopy = (slot: WearSlot): { label: string; line: string } | null => (slot in AUTO_COPY ? AUTO_COPY[slot as keyof typeof AUTO_COPY] : null);

/** Something it holds up to show how a game went (talk/games.ts), for a few seconds. */
export interface Prop extends WearItem {
  /** It is thrown in the air first, and lands as this. */
  toss?: true;
}
const prop = (id: string, label: string, more: Partial<Prop> = {}): Prop => ({ id, slot: "hand", label, line: "", hold: RAISED, ...more });
const DICE = [1, 2, 3, 4, 5, 6];
/** Nothing here can be worn: the Outfit panel never lists it, and nobody asks for it by name. */
export const PROPS: readonly Prop[] = [
  prop("heads", "Coin", { own: "gold", toss: true }),
  prop("tails", "Coin", { own: "gold", toss: true }),
  ...DICE.flatMap((n) => [prop(`dice${n}`, "Die", { toss: true }), ...DICE.filter((m) => m >= n).map((m) => prop(`dice${n}${m}`, "Dice", { many: true, toss: true }))]),
  prop("rock", "Rock", { own: "silver" }),
  prop("paper", "Paper"),
  prop("scissors", "Scissors", { many: true }),
];

const BY_ID = new Map(WEAR.map((w) => [w.id, w]));
const PROP_BY_ID = new Map(PROPS.map((p) => [p.id, p]));

export function wearById(id: string): WearItem | null {
  return BY_ID.get(id) ?? null;
}

export function propById(id: string): Prop | null {
  return PROP_BY_ID.get(id) ?? null;
}

/** Whether there is something to draw by this name: a thing it wears, or one it holds up. */
export const isThing = (id: string): boolean => BY_ID.has(id) || PROP_BY_ID.has(id);

export function wearFor(slot: WearSlot): readonly WearItem[] {
  return WEAR.filter((w) => w.slot === slot);
}

/** Whether an id is something that place can wear (or nothing, or "follows Lens" where it can). */
export function wearable(slot: WearSlot, id: string): boolean {
  if (id === NO_WEAR) return true;
  if (id === AUTO_WEAR) return autoCopy(slot) !== null;
  return BY_ID.get(id)?.slot === slot;
}

/** Every thing starts in the colour of the look. */
export function noWearColour(): Record<WearSlot, WearColour> {
  return { head: "look", face: "look", neck: "look", back: "look", hand: "look" };
}

/** The colours a thing can be, each 0…1 red, green, blue. "look" has none: it is whatever the look gives. */
export const WEAR_COLOUR: Record<Exclude<WearColour, "look">, readonly [number, number, number]> = {
  ink: [0.1, 0.11, 0.14],
  silver: [0.6, 0.62, 0.67],
  snow: [0.93, 0.94, 0.96],
  brown: [0.55, 0.36, 0.23],
  red: [0.86, 0.2, 0.22],
  orange: [0.95, 0.5, 0.16],
  gold: [0.93, 0.74, 0.22],
  green: [0.22, 0.68, 0.42],
  blue: [0.2, 0.46, 0.92],
  violet: [0.52, 0.36, 0.9],
  pink: [0.94, 0.42, 0.68],
};

export const WEAR_COLOUR_COPY: Record<WearColour, string> = {
  look: "The look's colour", ink: "Ink", silver: "Silver", snow: "Snow", brown: "Brown", red: "Red", orange: "Orange", gold: "Gold", green: "Green", blue: "Blue", violet: "Violet", pink: "Pink",
};

/** The main colour of the thing in a place: the person's pick, or the look's own. */
export function wearMain(style: Pick<BuddyStyle, "wearColour">, slot: WearSlot, look: readonly [number, number, number]): readonly [number, number, number] {
  const c = style.wearColour[slot];
  return c === "look" ? look : WEAR_COLOUR[c];
}

/**
 * Puts one thing on, in the colour it comes in. A colour the person picked for that place stays: only
 * a colour that came with the last thing worn there makes way.
 */
export function putOn<S extends Pick<BuddyStyle, "wear" | "wearColour">>(style: S, slot: WearSlot, id: string): S {
  const had = style.wearColour[slot];
  const came = BY_ID.get(style.wear[slot])?.own ?? "look";
  const colour = had === "look" || had === came ? BY_ID.get(id)?.own ?? "look" : had;
  return { ...style, wear: { ...style.wear, [slot]: id }, wearColour: { ...style.wearColour, [slot]: colour } };
}

/** Nothing on at all, whatever happens. */
export function noWear(): Record<WearSlot, string> {
  return { head: NO_WEAR, face: NO_WEAR, neck: NO_WEAR, back: NO_WEAR, hand: NO_WEAR };
}

/** What a Buddy has on before anyone dresses it: nothing of its own, and what fits what is going on. */
export function startWear(): Record<WearSlot, string> {
  return { ...noWear(), head: AUTO_WEAR, face: AUTO_WEAR, neck: AUTO_WEAR, hand: AUTO_WEAR };
}

/** One thing in a sentence: "a cap", "an antenna", "glasses". */
export function aThing(w: WearItem): string {
  const word = w.label.toLowerCase();
  return w.many ? word : `${/^[aeiou]/.test(word) ? "an" : "a"} ${word}`;
}

/** What it has on, in reading order: "a cap, glasses and a scarf". Empty with nothing on. `sign` says what is on its sign (sign.ts, `aSign`). */
export function wearingWords(style: Pick<BuddyStyle, "wear">, sign?: string): string {
  const worn = WEAR.filter((w) => style.wear[w.slot] === w.id).map((w) => (w.id === SIGN && sign) || aThing(w));
  if (!worn.length) return "";
  return worn.length === 1 ? worn[0] : `${worn.slice(0, -1).join(", ")} and ${worn[worn.length - 1]}`;
}

/** What "Follows Lens" goes by. The engine is one of these (engine.ts). */
export interface Doing {
  readonly magic: MagicState;
  readonly asleep: boolean;
  readonly around: Around;
  /** What it holds up for a moment (`PROPS`), over whatever else its hand has in it. "" for nothing. */
  readonly prop?: string;
  /** It is doing something together with the person, with empty hands. */
  readonly joined?: boolean;
  /** One of its hands is up for the person's. */
  readonly fives?: boolean;
}

/** What each place that follows Lens has on now. The first that fits wins; nothing does, most of the time. */
const FOLLOWS: Record<keyof typeof AUTO_COPY, (now: Doing) => string> = {
  head: ({ asleep, around: a }) =>
    asleep ? "nightcap" : a.party ? "party" : a.music ? "headphones" : a.day ? "party" : a.falling === "snow" || a.air === "cold" ? "beanie" : a.air === "hot" ? "straw" : NO_WEAR,
  face: ({ asleep, around: a }) => (asleep ? NO_WEAR : a.learns ? "glasses" : a.air === "hot" ? "shades" : NO_WEAR),
  neck: ({ around: a }) => (a.falling === "snow" || a.air === "cold" ? "scarf" : NO_WEAR),
  hand: ({ magic, asleep, around: a }) =>
    asleep ? NO_WEAR
    : magic === "thinking" ? "magnifier"
    : magic === "acting" ? "wand"
    : a.learns ? "pencil"
    : a.guide ? "book"
    : a.focus ? "mug"
    : a.day ? { birthday: "balloon", newyear: "sparkler" }[a.day]
    : a.falling === "rain" ? "umbrella"
    : NO_WEAR,
};
/** The places that can follow Lens. */
export const FOLLOW_SLOTS = Object.keys(FOLLOWS) as readonly (keyof typeof FOLLOWS)[];
/** Every empty place that can follow Lens does. What the person put on stays. */
export function followEmpty<S extends Pick<BuddyStyle, "wear">>(style: S): S {
  const wear = { ...style.wear };
  for (const slot of FOLLOW_SLOTS) if (wear[slot] === NO_WEAR) wear[slot] = AUTO_WEAR;
  return { ...style, wear };
}

/** Everything a place that follows Lens may have in it at some time. */
export const FOLLOWING_THINGS: readonly string[] = ["nightcap", "party", "headphones", "beanie", "straw", "glasses", "shades", "scarf", "magnifier", "wand", "pencil", "book", "mug", "balloon", "sparkler", "umbrella"];

/**
 * A style as it is on the stage right now: every place that follows Lens has in it what fits, or
 * nothing. A sign that counts down their timer is only up while one runs. In between, the hand has
 * what it had before.
 */
export function wearNow<S extends Pick<BuddyStyle, "wear" | "wearColour" | "sign">>(style: S, now: Doing): S {
  const on = style.wear.hand === SIGN && style.sign.shows === "timer" && !now.around.timer ? putOn(style, "hand", style.sign.was) : style;
  const wear = { ...on.wear };
  for (const slot of FOLLOW_SLOTS) if (wear[slot] === AUTO_WEAR) wear[slot] = FOLLOWS[slot](now);
  // What takes both its hands goes for a high five too.
  if (now.joined || (now.fives && BY_ID.get(wear.hand)?.hold?.both)) wear.hand = NO_WEAR;
  const up = now.prop && !now.joined ? propById(now.prop) : null;
  if (!up) return { ...on, wear };
  // It has a colour of its own. The one picked for the hand is for what is worn there.
  return { ...on, wear: { ...wear, hand: up.id }, wearColour: { ...on.wearColour, hand: up.own ?? "look" } };
}

/** What is in its hand, of a style as it is on the stage (`wearNow`). */
export function inHand(style: Pick<BuddyStyle, "wear">): WearItem | null {
  const item = BY_ID.get(style.wear.hand) ?? propById(style.wear.hand);
  return item && item.slot === "hand" ? item : null;
}

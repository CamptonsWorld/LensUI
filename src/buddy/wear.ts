// Lens Buddy: what it can wear. One thing in each of five places: on the head, on the face, at the
// neck, on the back and in a hand. Things take their colours from the look, so nothing ever clashes
// with a theme, and a thing never changes how the Buddy moves or what it does (IDENTITY §3.1).
//
// Head and face things are small meshes that turn with the head (render/wearMeshes.ts). Neck, back
// and hand things are drawn with the body (render/shaders.ts), which knows them by `code`.
import type { BuddyStyle, MagicState, WearColour, WearSlot } from "./types";

/** How the arm is held while the hand has something in it. Angles as BuddyPose has them. */
export interface Hold {
  arm: number;
  fore: number;
  /** 0…1: the hand is in front of the body. */
  front: number;
  /** 0…1: how far the hand closes round it. A handle or a string is held in a fist; a mug sits on an open hand. */
  grip: number;
}

export interface WearItem {
  id: string;
  slot: WearSlot;
  label: string;
  /** One plain line: what it is, and what in Lens it goes with. */
  line: string;
  /** Its name is already more than one ("glasses", "wings"), so it is never "a glasses". */
  many?: true;
  /** The number the body shader knows it by. Head and face things have none. */
  code?: number;
  hold?: Hold;
}

export const NO_WEAR = "none";
/** In the hand: whatever fits what Lens is doing. */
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

  { id: "glasses", slot: "face", label: "Glasses", line: "Round frames.", many: true },
  { id: "shades", slot: "face", label: "Shades", line: "For light themes.", many: true },
  { id: "monocle", slot: "face", label: "Monocle", line: "One lens. Fitting." },

  { id: "scarf", slot: "neck", label: "Scarf", line: "Once round, one end hanging.", code: 1 },
  { id: "bowtie", slot: "neck", label: "Bow tie", line: "For dressing up.", code: 2 },
  { id: "tie", slot: "neck", label: "Tie", line: "For work.", code: 3 },
  { id: "pendant", slot: "neck", label: "Pendant", line: "A small lens with the cloud in it.", code: 4 },

  { id: "cape", slot: "back", label: "Cape", line: "It hangs to the shins.", code: 1 },
  { id: "backpack", slot: "back", label: "Backpack", line: "For Lens on the move.", code: 2 },
  { id: "wings", slot: "back", label: "Wings", line: "Small ones. They open and close.", code: 3, many: true },

  { id: "magnifier", slot: "hand", label: "Magnifier", line: "A lens of its own, for searching.", code: 1, hold: { arm: 0.14, fore: 2.5, front: 1, grip: 1 } },
  { id: "mug", slot: "hand", label: "Mug", line: "For long work.", code: 2, hold: { arm: 0.34, fore: -1.9, front: 1, grip: 0 } },
  { id: "balloon", slot: "hand", label: "Balloon", line: "It drifts a little.", code: 3, hold: { arm: 0.3, fore: 0.34, front: 0, grip: 1 } },
  { id: "wand", slot: "hand", label: "Wand", line: "For Lens Magic.", code: 4, hold: { arm: 0.15, fore: 2.3, front: 1, grip: 1 } },
  { id: "lantern", slot: "hand", label: "Lantern", line: "A little light for dark themes.", code: 5, hold: { arm: 0.34, fore: 0.5, front: 0, grip: 1 } },
  { id: "book", slot: "hand", label: "Book", line: "For the Guide.", code: 6, hold: { arm: 0.22, fore: -0.86, front: 1, grip: 0 } },
];

export const SLOT_COPY: Record<WearSlot, { label: string; none: string }> = {
  head: { label: "On the head", none: "Nothing" },
  face: { label: "On the face", none: "Nothing" },
  neck: { label: "At the neck", none: "Nothing" },
  back: { label: "On the back", none: "Nothing" },
  hand: { label: "In the hand", none: "Nothing" },
};

/** The line under "Follows Lens" in the hand's choices. */
export const AUTO_COPY = { label: "Follows Lens", line: "A magnifier while Lens thinks, a wand while it works." };

const BY_ID = new Map(WEAR.map((w) => [w.id, w]));

export function wearById(id: string): WearItem | null {
  return BY_ID.get(id) ?? null;
}

export function wearFor(slot: WearSlot): readonly WearItem[] {
  return WEAR.filter((w) => w.slot === slot);
}

/** Whether an id is something that place can wear (or nothing, or "follows Lens" for the hand). */
export function wearable(slot: WearSlot, id: string): boolean {
  if (id === NO_WEAR) return true;
  if (id === AUTO_WEAR) return slot === "hand";
  return BY_ID.get(id)?.slot === slot;
}

/** Every thing starts in the colour of the look. */
export function noWearColour(): Record<WearSlot, WearColour> {
  return { head: "look", face: "look", neck: "look", back: "look", hand: "look" };
}

/** The colours a thing can be, each 0…1 red, green, blue. "look" has none: it is whatever the look gives. */
export const WEAR_COLOUR: Record<Exclude<WearColour, "look">, readonly [number, number, number]> = {
  ink: [0.1, 0.11, 0.14],
  snow: [0.93, 0.94, 0.96],
  red: [0.86, 0.2, 0.22],
  orange: [0.95, 0.5, 0.16],
  gold: [0.93, 0.74, 0.22],
  green: [0.22, 0.68, 0.42],
  blue: [0.2, 0.46, 0.92],
  violet: [0.52, 0.36, 0.9],
  pink: [0.94, 0.42, 0.68],
};

export const WEAR_COLOUR_COPY: Record<WearColour, string> = {
  look: "The look's colour", ink: "Ink", snow: "Snow", red: "Red", orange: "Orange", gold: "Gold", green: "Green", blue: "Blue", violet: "Violet", pink: "Pink",
};

/** The main colour of the thing in a place: the person's pick, or the look's own. */
export function wearMain(style: Pick<BuddyStyle, "wearColour">, slot: WearSlot, look: readonly [number, number, number]): readonly [number, number, number] {
  const c = style.wearColour[slot];
  return c === "look" ? look : WEAR_COLOUR[c];
}

export function noWear(): Record<WearSlot, string> {
  return { head: NO_WEAR, face: NO_WEAR, neck: NO_WEAR, back: NO_WEAR, hand: NO_WEAR };
}

/**
 * What is in the hand right now. "Follows Lens" picks by what Lens is doing: a magnifier while it
 * thinks, a wand while it works, nothing otherwise.
 */
export function inHand(style: Pick<BuddyStyle, "wear">, magic: MagicState): WearItem | null {
  const id = style.wear.hand;
  if (id === AUTO_WEAR) return magic === "thinking" ? BY_ID.get("magnifier")! : magic === "acting" ? BY_ID.get("wand")! : null;
  const item = BY_ID.get(id);
  return item && item.slot === "hand" ? item : null;
}

/** The body shader's number for what is worn in a place, or 0. */
export function wearCode(style: Pick<BuddyStyle, "wear">, slot: "neck" | "back"): number {
  const item = BY_ID.get(style.wear[slot]);
  return item && item.slot === slot ? item.code ?? 0 : 0;
}

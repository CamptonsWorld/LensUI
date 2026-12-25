// Lens Buddy: ready-made outfits. An outfit is one thing for each place it uses, in colours that go
// together, put on with one press. The rest of the Buddy (its look, its hair, its shape) stays as it
// is, and nothing is ever put on by itself: the ones for this time of year are only shown first.
import type { MoveId } from "./moves";
import type { BuddyStyle, WearColour, WearSlot } from "./types";
import { WEAR_SLOTS } from "./types";
import { NO_WEAR, noWearColour, putOn, startWear, wearById } from "./wear";

/** A season, or two dates it runs between: month and day, both counted from 1, and both days in it. */
export type OutfitTime = "winter" | "spring" | "summer" | "autumn" | readonly [from: readonly [number, number], to: readonly [number, number]];

export interface Outfit {
  id: string;
  label: string;
  /** How it makes its entrance in it. */
  move: MoveId;
  /** One plain line: what is in it, or when to wear it. */
  line: string;
  wear: Partial<Record<WearSlot, string>>;
  /** A colour for a place, where the one the thing comes in would not do. */
  colour?: Partial<Record<WearSlot, WearColour>>;
  /** When it is shown first. Left out, it is for any day. */
  when?: OutfitTime;
  /** What else people call it ("wear the Halloween outfit"). */
  also?: readonly string[];
}

export const OUTFITS: readonly Outfit[] = [
  // For a time of year.
  { id: "holidays", label: "Holidays", move: "cheer", line: "A Santa hat, a bell and a present.", when: [[12, 1], [12, 26]], also: ["holiday", "christmas", "santa", "festive", "xmas"], wear: { head: "santa", neck: "bell", hand: "gift" } },
  { id: "newyear", label: "New Year", move: "disco", line: "A party hat, star glasses and a sparkler.", when: [[12, 27], [1, 3]], also: ["new year's", "new years", "new year's eve"], wear: { head: "party", face: "stars", neck: "bowtie", hand: "sparkler" }, colour: { head: "gold", neck: "ink" } },
  { id: "winter", label: "Winter", move: "hug", line: "Earmuffs, a scarf, skis and something hot.", when: "winter", also: ["snow", "ski", "skiing", "cold", "warm", "wintry"], wear: { head: "earmuffs", neck: "scarf", back: "skis", hand: "mug" } },
  { id: "sweetheart", label: "Sweetheart", move: "kiss", line: "Heart glasses and flowers.", when: [[2, 7], [2, 14]], also: ["valentine", "valentines", "valentine's", "romantic", "date"], wear: { face: "hearts", neck: "bowtie", hand: "flowers" }, colour: { neck: "red" } },
  { id: "spring", label: "Spring", move: "twirl", line: "A flower crown, butterfly wings and a bunch of flowers.", when: "spring", also: ["springtime", "flower", "flowers", "butterfly"], wear: { head: "blossoms", back: "butterfly", hand: "flowers" } },
  { id: "graduation", label: "Graduation", move: "jump", line: "A mortarboard, a medal and a trophy.", when: [[5, 10], [7, 10]], also: ["graduate", "graduating", "school"], wear: { head: "graduate", neck: "medal", hand: "trophy" } },
  { id: "summer", label: "Summer", move: "dance", line: "Everything for the beach.", when: "summer", also: ["beach", "surf", "surfing", "seaside", "sunny", "sun", "hot", "summery"], wear: { head: "straw", face: "shades", neck: "garland", back: "surfboard", hand: "coconut" } },
  { id: "autumn", label: "Autumn", move: "twirl", line: "Warm colours, and an umbrella in case.", when: "autumn", also: ["fall", "rain", "rainy", "rainy day"], wear: { head: "beret", neck: "scarf", back: "satchel", hand: "umbrella" }, colour: { head: "brown", neck: "orange", hand: "red" } },
  { id: "spooky", label: "Spooky", move: "shush", line: "A pointed hat, a dark cape and a pumpkin.", when: [[10, 1], [10, 31]], also: ["halloween", "scary", "witch"], wear: { head: "wizard", back: "cape", hand: "pumpkin" }, colour: { head: "ink", back: "ink" } },
  // For any day.
  { id: "showtime", label: "Showtime", move: "bow", line: "A top hat, a cape and a microphone.", also: ["show", "stage", "show time", "magician", "fancy", "smart"], wear: { head: "tophat", neck: "bowtie", back: "cape", hand: "microphone" }, colour: { neck: "red" } },
  { id: "office", label: "Office", move: "thumbsUp", line: "For a day of meetings.", also: ["work", "business", "meeting", "working"], wear: { face: "square", neck: "tie", back: "satchel", hand: "mug" } },
  { id: "party", label: "Party", move: "dance", line: "A party hat, a garland and a balloon.", also: ["birthday", "silly", "funny"], wear: { head: "party", neck: "garland", hand: "balloon" } },
  { id: "bedtime", label: "Bedtime", move: "yawn", line: "A nightcap and a teddy.", also: ["night", "bed", "sleep", "sleeping", "pyjamas", "night time", "cosy", "cozy", "comfy"], wear: { head: "nightcap", hand: "teddy" } },
  { id: "explorer", label: "Explorer", move: "lookAround", line: "For finding things.", also: ["adventure", "adventurer", "hiking", "cowboy", "western"], wear: { head: "cowboy", neck: "bandana", back: "backpack", hand: "magnifier" }, colour: { back: "brown" } },
  { id: "band", label: "Band", move: "airGuitar", line: "Headphones, a guitar and a microphone.", also: ["music", "musician", "rock star", "rockstar", "concert", "singer"], wear: { head: "headphones", face: "shades", back: "guitar", hand: "microphone" } },
  { id: "painter", label: "Painter", move: "tilt", line: "A beret, a brush and a moustache.", also: ["artist", "painting", "art"], wear: { head: "beret", face: "moustache", hand: "brush" } },
  { id: "astronaut", label: "Astronaut", move: "moonwalk", line: "A helmet, a jetpack and a flag to leave there.", also: ["space", "spaceman", "rocket", "moon"], wear: { head: "helmet", back: "jetpack", hand: "flag" } },
  { id: "hero", label: "Hero", move: "superhero", line: "A mask, a cape and a star.", also: ["superhero", "super hero"], wear: { face: "mask", neck: "badge", back: "cape" }, colour: { face: "ink", back: "red" } },
  { id: "wizard", label: "Wizard", move: "twirl", line: "A pointed hat, a pendant, a cape and a wand.", also: ["magic", "sorcerer"], wear: { head: "wizard", neck: "pendant", back: "cape", hand: "wand" } },
  { id: "builder", label: "Builder", move: "thumbsUp", line: "A hard hat, a pass and a pencil.", also: ["building", "construction", "engineer"], wear: { head: "hardhat", neck: "lanyard", hand: "pencil" } },
  { id: "cat", label: "Cat", move: "stretch", line: "Ears, whiskers, a bell and a tail.", also: ["kitty", "kitten"], wear: { head: "cat", face: "whiskers", neck: "bell", back: "tail" }, colour: { head: "orange" } },
  { id: "player", label: "Player", move: "jump", line: "A headset, a visor and a controller.", also: ["gamer", "gaming", "game", "games"], wear: { head: "headphones", face: "visor", hand: "controller" } },
  { id: "cook", label: "Cook", move: "kiss", line: "A chef's hat, a red bandana and two scoops.", also: ["chef", "cooking", "kitchen", "baker"], wear: { head: "chef", neck: "bandana", hand: "icecream" } },
  { id: "champion", label: "Champion", move: "flex", line: "A headband, a medal and first place.", also: ["winner", "sport", "sports", "athlete", "running"], wear: { head: "headband", neck: "medal", hand: "trophy" } },
  { id: "tourist", label: "Tourist", move: "lookAround", line: "A cap, shades, a camera and a phone.", also: ["holidaymaker", "sightseeing", "travel", "traveller", "vacation"], wear: { head: "cap", face: "shades", neck: "camera", back: "backpack", hand: "phone" } },
  { id: "royal", label: "Royal", move: "hello", line: "A crown, pearls and a red cape.", also: ["king", "queen", "prince", "princess", "royalty"], wear: { head: "crown", neck: "pearls", back: "cape" }, colour: { head: "gold", back: "red" } },
];

const BY_ID = new Map(OUTFITS.map((o) => [o.id, o]));
export const outfitById = (id: string): Outfit | null => BY_ID.get(id) ?? null;

/**
 * The Buddy in an outfit. It takes the place of everything that was on. Where it has nothing for the
 * head or the hand they follow Lens, for what comes and goes there. Its face and neck stay as the
 * outfit has them: a scarf all winter would make it another one.
 */
export function dressIn<S extends Pick<BuddyStyle, "wear" | "wearColour">>(style: S, outfit: Outfit): S {
  let next: S = { ...style, wear: { ...startWear(), face: NO_WEAR, neck: NO_WEAR }, wearColour: noWearColour() };
  for (const slot of WEAR_SLOTS) {
    const id = outfit.wear[slot];
    if (id) next = putOn(next, slot, id);
  }
  return { ...next, wearColour: { ...next.wearColour, ...outfit.colour } };
}

/** The outfit it has on, thing for thing, whatever colours it is in now. Null when it is a mix of the person's own. */
export function outfitOn(style: Pick<BuddyStyle, "wear">): Outfit | null {
  return OUTFITS.find((o) => WEAR_SLOTS.every((slot) => (o.wear[slot] ? style.wear[slot] === o.wear[slot] : wearById(style.wear[slot]) === null))) ?? null;
}

/** What it does as it is dressed: a new outfit makes an entrance, and anything else gets a smile. */
export function entrance(was: Pick<BuddyStyle, "wear">, now: Pick<BuddyStyle, "wear">): MoveId {
  const on = outfitOn(now);
  return on && on !== outfitOn(was) ? on.move : "smile";
}

// ── The time of year ───────────────────────────────────────────────────────────────────────────

/** The month each season starts in, north of the equator. Each lasts three. */
const SEASON_FROM = { spring: 3, summer: 6, autumn: 9, winter: 12 } as const;

/** Time zones where the seasons are the other way round. */
const SOUTH =
  /^(Australia|Antarctica)\/|^Pacific\/(Auckland|Chatham|Fiji|Tongatapu|Apia|Noumea|Efate|Port_Moresby|Guadalcanal)$|^Africa\/(Johannesburg|Maseru|Mbabane|Harare|Maputo|Lusaka|Gaborone|Windhoek|Luanda|Blantyre)$|^Indian\/(Antananarivo|Mauritius|Reunion)$|^America\/(Sao_Paulo|Santiago|Montevideo|Asuncion|La_Paz|Lima|Buenos_Aires|Campo_Grande|Cuiaba|Bahia|Punta_Arenas)$|^America\/Argentina\//;
export const isSouth = (zone: string): boolean => SOUTH.test(zone);

const zoneHere = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    // No time zone to read: the northern seasons stand in.
    return "";
  }
};

/** Whether an outfit is for the time of year a day is in. One for any day is not. */
export function inSeason(outfit: Outfit, day: Date, south = false): boolean {
  if (!outfit.when) return false;
  const month = day.getMonth() + 1;
  if (typeof outfit.when === "string") {
    const from = SEASON_FROM[outfit.when] + (south ? 6 : 0);
    return (month - from + 24) % 12 < 3;
  }
  const at = month * 100 + day.getDate();
  const [from, to] = outfit.when.map(([m, d]) => m * 100 + d);
  // Dates that run over New Year are the two ends of the year, not the middle.
  return from <= to ? at >= from && at <= to : at >= from || at <= to;
}

/** How long an outfit is in season, in days: a week in February comes before a whole winter. */
const lasts = (outfit: Outfit): number => {
  if (!outfit.when) return 366;
  if (typeof outfit.when === "string") return 90;
  const [from, to] = outfit.when.map(([m, d]) => Date.UTC(2023, m - 1, d) / 86_400_000);
  return (to - from + 365) % 365;
};

/** Every outfit, in two rows: the ones for this time of year, the shortest-lived first, then the rest in their own order. */
export function outfitsFor(day: Date = new Date(), zone: string = zoneHere()): { now: readonly Outfit[]; rest: readonly Outfit[] } {
  const south = isSouth(zone);
  const now = OUTFITS.filter((o) => inSeason(o, day, south)).sort((a, b) => lasts(a) - lasts(b));
  const others = OUTFITS.filter((o) => !now.includes(o));
  // Out of their season they are still there, after the ones for any day.
  return { now, rest: [...others.filter((o) => !o.when), ...others.filter((o) => o.when)] };
}

/** The outfit some words name: "winter", "the Halloween one", "astronaut". */
export function outfitNamed(words: string): Outfit | null {
  const w = words.toLowerCase().replace(/^(?:a|an|the|your|some) /, "");
  return OUTFITS.find((o) => o.id === w || o.label.toLowerCase() === w || o.also?.includes(w)) ?? null;
}

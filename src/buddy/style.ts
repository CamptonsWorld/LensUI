// Lens Buddy: one Buddy's style. A style is everything about how a Buddy looks (its body, what it is
// made of, its colours, eyes, hair, and what it wears). It never changes how the Buddy moves or what
// it does (IDENTITY §3.1).
//
// There is one Buddy, and the person names it. It comes with one of two bodies, broad or slender
// (`who`, kept under the names the two first Buddies had, so every note and shared file made before
// still reads); hair, lashes and the rest are choices anyone can make.
import { lookById, type LookPreset } from "./looks";
import {
  BUDDY_EYES, BUDDY_HAIR, BUDDY_MATERIALS, BUDDY_PALETTES, BUDDY_WHO, WEAR_COLOURS, WEAR_SLOTS,
  type BuddyStyle, type BuddyWho,
} from "./types";
import { noShape, readShape } from "./render/shape";
import { newSign, readSign } from "./sign";
import { readOwn } from "./own";
import { noWearColour, startWear, wearable } from "./wear";

/** What the Buddy is called until the person gives it a name of their own. */
export const BUDDY_NAME = "Buddy";

/** The two bodies, as the Shape panel offers them. */
export const BODY_COPY: Record<BuddyWho, { name: string; line: string }> = {
  ray: { name: "Broad", line: "Square shoulders, a steady stance." },
  iris: { name: "Slender", line: "Narrower shoulders, more of a waist, finer arms and legs." },
};

/** How each body starts out. Both begin in Nebula, the Lens look; the Buddy starts on the broad one. */
export const DEFAULT_STYLE: Record<BuddyWho, BuddyStyle> = {
  ray: { who: "ray", material: "glass", palette: "lens", own: null, eyes: "pill", lashes: false, mouth: true, hair: "none", hairColour: "look", wear: startWear(), wearColour: noWearColour(), sign: newSign(), shape: noShape() },
  iris: { who: "iris", material: "glass", palette: "lens", own: null, eyes: "pill", lashes: true, mouth: true, hair: "waves", hairColour: "look", wear: startWear(), wearColour: noWearColour(), sign: newSign(), shape: noShape() },
};

export function styleFor(who: BuddyWho): BuddyStyle {
  const d = DEFAULT_STYLE[who];
  return { ...d, wear: { ...d.wear }, wearColour: { ...d.wearColour }, sign: { ...d.sign }, shape: { ...d.shape } };
}

/** A style with a ready-made look put on: its material, its colours, and its eyes when it has a say. */
export function withLook(style: BuddyStyle, look: LookPreset): BuddyStyle {
  return { ...style, material: look.material, palette: look.palette, eyes: look.eyes ?? style.eyes };
}

/** A style from anything (a stored value, an address). Whatever is missing or unknown falls back to that body's default. */
export function readStyle(value: unknown, fallback: BuddyWho = "ray"): BuddyStyle {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const pick = <T extends string>(all: readonly T[], got: unknown, or: T): T => (all.includes(got as T) ? (got as T) : or);
  const who = pick(BUDDY_WHO, v.who, fallback);
  const base = DEFAULT_STYLE[who];
  const worn = (v.wear && typeof v.wear === "object" ? v.wear : {}) as Record<string, unknown>;
  const wear = startWear();
  for (const slot of WEAR_SLOTS) {
    const id = worn[slot];
    if (typeof id === "string" && wearable(slot, id)) wear[slot] = id;
  }
  const tints = (v.wearColour && typeof v.wearColour === "object" ? v.wearColour : {}) as Record<string, unknown>;
  const wearColour = noWearColour();
  for (const slot of WEAR_SLOTS) wearColour[slot] = pick(WEAR_COLOURS, tints[slot], "look");
  // An older note of only a look's name (wave 1 stored "nebula", "obsidian" or "accent").
  const named = typeof v.look === "string" ? lookById(v.look) : null;
  const own = readOwn(v.own);
  return {
    who,
    material: pick(BUDDY_MATERIALS, v.material, named?.material ?? base.material),
    // Its own colours only where there are some: the word alone is no colour.
    palette: v.palette === "own" && own ? "own" : pick(BUDDY_PALETTES, v.palette, named?.palette ?? base.palette),
    own,
    eyes: pick(BUDDY_EYES, v.eyes, named?.eyes ?? base.eyes),
    lashes: typeof v.lashes === "boolean" ? v.lashes : base.lashes,
    // Kept before there was a mouth: it has one now, like every Buddy.
    mouth: typeof v.mouth === "boolean" ? v.mouth : base.mouth,
    hair: pick(BUDDY_HAIR, v.hair, base.hair),
    hairColour: pick(WEAR_COLOURS, v.hairColour, "look"),
    wear,
    wearColour,
    sign: readSign(v.sign),
    shape: readShape(v.shape),
  };
}

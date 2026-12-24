// Lens Buddy: sharing one. A Buddy goes to someone else as a small file (.lensbuddy) or as a line
// of text to paste. Both hold the same two things and nothing else: its name and how it looks.
// Nothing about the person, the talk, the voice or which AI answers ever goes in, and whatever comes
// back in is read as a look only: every field is checked against what Lens can draw, and anything
// else in the file is dropped. A shared Buddy can change how yours looks. It cannot tell it what to do.
import { LOOKS } from "./looks";
import { OUTFITS, dressIn } from "./outfits";
import { mixSix } from "./own";
import { SHAPE_PRESETS } from "./render/shape";
import { newSign } from "./sign";
import { readStyle, styleFor, withLook } from "./style";
import { tidyName } from "./store";
import { BUDDY_EYES, BUDDY_HAIR, BUDDY_WHO, WEAR_COLOURS, WEAR_SLOTS, type BuddyStyle } from "./types";
import { wearFor } from "./wear";

export const BUDDY_FILE_EXT = ".lensbuddy";
/** What the pasted line starts with. */
export const BUDDY_CODE_START = "lensbuddy:";
/** A file or a line longer than this is not a Buddy. */
export const BUDDY_FILE_MAX = 4000;

export interface SharedBuddy {
  name: string;
  style: BuddyStyle;
}

/** The file's text. */
export function writeBuddyFile(name: string, style: BuddyStyle): string {
  const { who, material, palette, own, eyes, lashes, mouth, hair, hairColour, wear, wearColour, shape } = style;
  // Colours of its own go along only while they are on: a set put aside stays with the person.
  const colours = palette === "own" ? { palette, own } : { palette };
  return JSON.stringify({ lensBuddy: 1, name: tidyName(name), style: { who, material, ...colours, eyes, lashes, mouth, hair, hairColour, wear, wearColour, shape } }, null, 2);
}

/** A file's text back to a Buddy, or null when it is not one. */
export function readBuddyFile(text: string): SharedBuddy | null {
  if (typeof text !== "string" || text.length > BUDDY_FILE_MAX) return null;
  let got: unknown;
  try {
    got = JSON.parse(text);
  } catch {
    // Not a Buddy file: the caller says so.
    return null;
  }
  if (!got || typeof got !== "object" || Array.isArray(got)) return null;
  const v = got as Record<string, unknown>;
  if (v.lensBuddy !== 1 || !v.style || typeof v.style !== "object") return null;
  // What was on its sign is not for whoever gets it, and a stranger's words never go up on their screen.
  return { name: tidyName(v.name), style: { ...readStyle(v.style), sign: newSign() } };
}

const toB64 = (text: string): string => {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromB64 = (code: string): string | null => {
  try {
    const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    // Not base64: not a Buddy.
    return null;
  }
};

/** One line of text that holds a Buddy, for pasting into a message. */
export function buddyCode(name: string, style: BuddyStyle): string {
  return BUDDY_CODE_START + toB64(JSON.stringify(JSON.parse(writeBuddyFile(name, style))));
}

/** Pasted text back to a Buddy: a line made by `buddyCode`, or the text of a file. Null when it is neither. */
export function readBuddyCode(text: string): SharedBuddy | null {
  const t = typeof text === "string" ? text.trim() : "";
  if (!t || t.length > BUDDY_FILE_MAX * 2) return null;
  if (!t.startsWith(BUDDY_CODE_START)) return readBuddyFile(t);
  const json = fromB64(t.slice(BUDDY_CODE_START.length));
  return json ? readBuddyFile(json) : null;
}

/** A safe file name for a Buddy. */
export function buddyFileName(name: string): string {
  const clean = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);
  return `${clean || "buddy"}${BUDDY_FILE_EXT}`;
}

/**
 * A new Buddy by chance: a body, a ready look or six new colours, eyes, hair, a shape, and an outfit
 * or a thing or two to wear. `rand` gives 0…1, so a test can replay one.
 */
export function rollStyle(rand: () => number = Math.random): BuddyStyle {
  const pick = <T>(all: readonly T[]): T => all[Math.min(all.length - 1, Math.floor(rand() * all.length))];
  const who = pick(BUDDY_WHO);
  const style = withLook(styleFor(who), pick(LOOKS));
  if (rand() < 0.3) Object.assign(style, { palette: "own", own: mixSix(rand) });
  style.eyes = pick(BUDDY_EYES);
  style.hair = pick(BUDDY_HAIR);
  style.hairColour = rand() < 0.5 ? "look" : pick(WEAR_COLOURS);
  style.lashes = rand() < 0.4;
  style.shape = { ...pick(SHAPE_PRESETS).shape };
  if (rand() < 0.5) return dressIn(style, pick(OUTFITS));
  for (const slot of WEAR_SLOTS) {
    // About half the places stay bare, so a rolled Buddy is dressed, not buried.
    if (rand() < 0.5) continue;
    style.wear[slot] = pick(wearFor(slot)).id;
    style.wearColour[slot] = rand() < 0.5 ? "look" : pick(WEAR_COLOURS);
  }
  return style;
}

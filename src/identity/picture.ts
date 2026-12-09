// A Lens ID's picture: either a colour behind the person's initials, or a small photo. It lives
// in the signed profile (`picture`), so it travels with the ID card to the forum, to chats and to
// a new PC. Small on purpose: a card with a photo still fits in one request and one chat envelope.
// The server checks the same rules (tools/lens-server/src/lensid.mjs cardPicture). Docs: docs/LENS_ID.md.

export type Picture = { kind: "color"; color: string } | { kind: "photo"; data: string };

export const PICTURE_PX = 96;
/** Longest data URL kept (about 24 KB of picture). */
export const PICTURE_MAX = 32_000;
export const PICTURE_COLORS = ["#52525b", "#2563eb", "#7c3aed", "#db2777", "#dc2626", "#c2410c", "#a16207", "#15803d", "#0f766e", "#0e7490"] as const;

const HEX = /^#[0-9a-f]{6}$/i;
// Bitmap kinds only: an SVG can carry script, so it is never accepted as a picture.
const DATA = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

/** A picture from anywhere that isn't trusted (a card, a server answer), or null when it isn't one. */
export function cleanPicture(raw: unknown): Picture | null {
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!raw || typeof raw !== "object") return null;
  const p = raw as { kind?: unknown; color?: unknown; data?: unknown };
  if (p.kind === "color" && typeof p.color === "string" && HEX.test(p.color)) return { kind: "color", color: p.color.toLowerCase() };
  if (p.kind === "photo" && typeof p.data === "string" && p.data.length <= PICTURE_MAX && DATA.test(p.data)) return { kind: "photo", data: p.data };
  return null;
}

/** Up to two letters for a face with no photo. */
export const initialsOf = (name: string): string => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0]?.toUpperCase() ?? "").join("") || "?";

/** The colour a name gets when the person hasn't picked one: the same every time. */
export function colorFor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PICTURE_COLORS[h % PICTURE_COLORS.length];
}

/** The centre square of an image, as (sx, sy, side). */
export function centreSquare(width: number, height: number): [number, number, number] {
  const side = Math.min(width, height);
  return [Math.round((width - side) / 2), Math.round((height - side) / 2), side];
}

/**
 * Turns a chosen image file into a profile photo: the centre square, 96 px, re-drawn on a canvas
 * (which also drops any location or camera details the file carried). Quality steps down until it
 * fits. Browser only.
 */
export async function photoFrom(file: Blob): Promise<Picture> {
  if (!/^image\/(png|jpeg|webp|gif|bmp)$/.test(file.type)) throw new Error("Pick a picture file (PNG, JPEG or WebP).");
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PICTURE_PX;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Lens couldn't read that picture.");
  const [sx, sy, side] = centreSquare(bitmap.width, bitmap.height);
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, PICTURE_PX, PICTURE_PX);
  bitmap.close?.();
  for (const quality of [0.86, 0.72, 0.58, 0.44, 0.3]) {
    const picture = cleanPicture({ kind: "photo", data: canvas.toDataURL("image/jpeg", quality) });
    if (picture) return picture;
  }
  throw new Error("Lens couldn't make that picture small enough.");
}

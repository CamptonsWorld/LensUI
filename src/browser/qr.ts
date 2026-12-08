// "QR code for this page" (docs/plans/find-and-share.md): the pure part. Encodes with the vendored
// Nayuki encoder (src/browser/vendor/qrcodegen.ts, MIT) and draws the code as one SVG path, black
// on white with the standard 4-module quiet zone, so any phone camera reads it in light or dark.
// Tested in src/__tests__/qr.test.ts.
import { qrcodegen } from "./vendor/qrcodegen";

export interface Qr {
  /** Modules per side (21 for version 1, +4 per version). */
  size: number;
  version: number;
  /** "M" unless the data left room for more (the encoder boosts it when the version allows). */
  ecc: "L" | "M" | "Q" | "H";
  dark(x: number, y: number): boolean;
}

/** Addresses longer than this don't fit a code a phone reads comfortably. */
export const QR_MAX_CHARS = 2000;

const ECC_NAME = ["L", "M", "Q", "H"] as const;

/** Encodes `text` (medium error correction, smallest version that fits). Null when it's empty or too long. */
export function qrEncode(text: string): Qr | null {
  if (!text || text.length > QR_MAX_CHARS) return null;
  try {
    const c = qrcodegen.QrCode.encodeText(text, qrcodegen.QrCode.Ecc.MEDIUM);
    return { size: c.size, version: c.version, ecc: ECC_NAME[c.errorCorrectionLevel.ordinal] ?? "M", dark: (x, y) => c.getModule(x, y) };
  } catch {
    return null;
  }
}

/** The dark modules as one path, a unit square each, offset by the quiet zone. */
export function qrPath(qr: Qr, border = 4): string {
  const parts: string[] = [];
  for (let y = 0; y < qr.size; y++) {
    // Runs of dark modules on a row as one rectangle each: a much shorter path than one per module.
    let x = 0;
    while (x < qr.size) {
      if (!qr.dark(x, y)) { x++; continue; }
      let run = 1;
      while (x + run < qr.size && qr.dark(x + run, y)) run++;
      parts.push(`M${x + border} ${y + border}h${run}v1h-${run}z`);
      x += run;
    }
  }
  return parts.join("");
}

/** A self-contained SVG of the code (what Save writes and Copy image draws). */
export function qrSvg(qr: Qr, opts: { border?: number; px?: number } = {}): string {
  const border = opts.border ?? 4;
  const n = qr.size + border * 2;
  const px = opts.px ?? n * 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" width="${px}" height="${px}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#ffffff"/><path d="${qrPath(qr, border)}" fill="#000000"/></svg>`;
}

/** A file name for the saved code: "QR code example.com". */
export function qrFileStem(url: string): string {
  let host = "";
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    /* not an address */
  }
  return host ? `QR code ${host}` : "QR code";
}

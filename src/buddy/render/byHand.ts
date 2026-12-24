// Lens Buddy: what the looks that are drawn by hand (cartoon, pencil and pixel, looks.ts) are made with,
// the same whether the graphics card draws them or the processor.
//
// The pixel look is drawn small, one pixel for each square, and laid out large with nothing smoothed.
// On the way every square becomes all there or not at all, and the empty ones beside the figure make
// its line: that is `inSquares` for the processor and SQUARES_FRAGMENT (shaders.ts) for the graphics card.
import type { LookPaint } from "../looks";

/**
 * The line round hair and what is worn is the thing itself, drawn this many times in the line's colour,
 * each a little to one side, and then in its own colours over those. Eight go all the way out and the
 * rest halfway, or a string thinner than the line would have a gap between it and its line.
 */
export const INK_COPIES = 12;

/** How wide a line is before a look makes it bolder: in block units, and never thinner than so many canvas pixels. */
export const LINE = [0.007, 1.25] as const;
/** How much thinner and thicker a pencil's gets on its way. */
export const UNEVEN = 0.4;

/** How wide the line round a look is, in canvas pixels (shaders.ts lineWide). */
export const lineWide = (paint: Pick<LookPaint, "line">, unit: number): number => (paint.line > 0 ? Math.max(LINE[0] * unit, LINE[1]) * Math.max(paint.line, 1) : 0);
/** Over how much its inner edge is soft, in block units (shaders.ts lineSoft). */
export const lineSoft = (unit: number): number => Math.max(0.004, 1.3 / unit);

/** How much of that line is outside the figure's outline: half of it round a solid one, or a finger would be all line (shaders.ts lineOut). */
export const lineOut = (paint: Pick<LookPaint, "line">): number => (paint.line > 1 ? 0.5 : 0);

/** How far apart a pencil's strokes are: in block units, and never nearer than so many canvas pixels. */
export const STROKE = [0.013, 2.8] as const;

/** Which time it is being drawn: a pencil goes over it again this many times a second. */
const BEATS = 5;
export const beatOf = (cloud: number): number => Math.floor(cloud * BEATS);

/** How far the Buddy has arrived, as the shaders have it: solid well before it is in its place. */
export const arrived = (presence: number): number => {
  const t = Math.min(1, Math.max(0, presence / 0.75));
  return t * t * (3 - 2 * t);
};

/**
 * How many canvas pixels wide a square is, for a figure with a block unit this many pixels wide: never
 * so small that it is not seen to be one. 1 where a look is not drawn in squares.
 */
export const squareOf = (paint: Pick<LookPaint, "squares">, unit: number): number => (paint.squares > 0 ? Math.max(2, Math.round(unit / paint.squares)) : 1);
/** Half as wide as a string is drawn at least where that matters, in pixels: enough that one with five sides leaves no gap. */
export const WIRE = 0.58;

/** How many steps light and shadow round the figure come in: the pool under its feet, a halo. */
export const SOFT_STEPS = 8;

/** A number for each square that never clumps, so a figure on its way in fills up evenly (shaders.ts). */
const turnOf = (x: number, y: number): number => {
  const v = x * 0.7548777 + y * 0.5698403;
  return v - Math.floor(v);
};

/**
 * A small picture (straight colour, a pixel for each square) as squares: solid ones, a line of the
 * look's own round them, and what is soft in steps. `here` is how far the Buddy has arrived, 0 to 1.
 */
export function inSquares(pixels: Uint8ClampedArray, w: number, h: number, paint: Pick<LookPaint, "rim">, here: number, out: Uint8ClampedArray<ArrayBuffer> = new Uint8ClampedArray(pixels.length)): Uint8ClampedArray<ArrayBuffer> {
  const solid = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < w && y < h && pixels[(y * w + x) * 4 + 3] / 255 > 0.5 * here + turnOf(x, y) * (1 - here);
  const line = paint.rim.map((v) => Math.round(v * 255));
  for (let y = 0, k = 0; y < h; y++) {
    for (let x = 0; x < w; x++, k += 4) {
      const a = pixels[k + 3], there = solid(x, y);
      if (!there && (solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1))) {
        for (let n = 0; n < 3; n++) out[k + n] = line[n];
        out[k + 3] = 255;
        continue;
      }
      for (let n = 0; n < 3; n++) out[k + n] = pixels[k + n];
      out[k + 3] = there ? 255 : (Math.floor((a / 255) * SOFT_STEPS + 0.5) / SOFT_STEPS) * 255;
    }
  }
  return out;
}

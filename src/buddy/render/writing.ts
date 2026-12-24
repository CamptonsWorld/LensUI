// Lens Buddy: the words on the card it holds up. They are painted on a small canvas of their own, as
// large as they fit, and laid over the picture once the rest of it is drawn. So they are as fine as
// the screen shows, also in a look that is drawn in big squares, and the graphics card and the
// processor show the very same letters (renderer.ts, drawn.ts).
import { inkOver, against, lightness } from "../inks";
import type { LookPaint, RGB } from "../looks";
import { CARD_WORDS } from "./bodyWear";
import type { Mat4 } from "./mat4";

/** Words on a card in the picture: how the card is seen, and how much of them shows. */
export interface Written {
  words: string;
  ink: RGB;
  /** The colour of the card, in a look that is drawn with a pencil: the letters are kept clear of its strokes, and look written by hand. */
  paper: RGB | null;
  /** From the card's own space to the picture. */
  see: Mat4;
  shown: number;
}

/** Where the words go on a canvas, in px: their upper left corner, and the way to the upper right and the lower left one. */
export interface Place {
  x: number;
  y: number;
  across: readonly [number, number];
  down: readonly [number, number];
}

const { x0, x1, y0, y1, z } = CARD_WORDS;
/** How wide the room for words is against how high. */
const SHAPE = (x1 - x0) / (y1 - y0);

/** Where they go on a picture `w` × `h` px. The body is seen straight on, so a card that is turned is only narrower. */
export function placeOf(see: Mat4, w: number, h: number): Place {
  const at = (x: number, y: number): [number, number] => {
    const by = see[3] * x + see[7] * y + see[11] * z + see[15];
    return [((see[0] * x + see[4] * y + see[8] * z + see[12]) / by * 0.5 + 0.5) * w, (0.5 - ((see[1] * x + see[5] * y + see[9] * z + see[13]) / by) * 0.5) * h];
  };
  const a = at(x0, y1), b = at(x1, y1), c = at(x0, y0);
  return { x: a[0], y: a[1], across: [b[0] - a[0], b[1] - a[1]], down: [c[0] - a[0], c[1] - a[1]] };
}

const inks = new WeakMap<LookPaint, RGB>();
/** What words on its card are written in: the look's own hue, or in a contrast theme whichever of the theme's colours stands out on the card. */
export function inkFor(paint: LookPaint): RGB {
  let ink = inks.get(paint);
  if (!ink) {
    const { plain, natural: [card], tint, rim, hues } = paint, on = (c: RGB): number => against(lightness(c), lightness(card));
    inks.set(paint, (ink = !plain ? inkOver(card, hues) : on(tint[0]) > on(rim) ? tint[0] : rim));
  }
  return ink;
}

// ── Laying them out ────────────────────────────────────────────────────────────────────────────

/** No more lines than this. */
const LINES = 4;
/** From one line to the next, in sizes of the letters. */
const LEADING = 1.12;
/** A word longer than this may end a line anywhere. */
const LONG = 16;
/** Scripts that leave no space between words. */
const UNSPACED = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/;

/** A piece no line ends inside, and whether there is a space before it. */
interface Piece {
  text: string;
  spaced: boolean;
}

function piecesOf(words: string): Piece[] {
  // "7:57 PM" stays in one line: the space in it is one that never breaks.
  return words.trim().split(/[^\S\u00a0\u202f]+/).filter(Boolean).flatMap((word): Piece[] => {
    const letters = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(word)].map((s) => s.segment);
    const parts = UNSPACED.test(word) ? [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(word)].map((s) => s.segment) : letters.length > LONG ? letters : [word];
    return parts.map((text, i) => ({ text, spaced: i === 0 }));
  });
}

/** These pieces in `lines` lines, none of them longer than it has to be. */
function broken(pieces: readonly Piece[], widths: readonly number[], space: number, lines: number): string[] {
  const n = pieces.length;
  // How wide the longest of `k` lines is that hold everything from piece `i` on, and where the first of them ends.
  const best = Array.from({ length: lines + 1 }, () => new Float64Array(n + 1).fill(Infinity)), ends = best.map(() => new Uint16Array(n + 1));
  best[0][n] = 0;
  for (let k = 1; k <= lines; k++) {
    for (let i = n - 1; i >= 0; i--) {
      let wide = 0;
      for (let end = i + 1; end <= n; end++) {
        wide += widths[end - 1] + (end - 1 > i && pieces[end - 1].spaced ? space : 0);
        const worst = Math.max(wide, best[k - 1][end]);
        if (worst < best[k][i]) {
          best[k][i] = worst;
          ends[k][i] = end;
        }
      }
    }
  }
  const out: string[] = [];
  for (let i = 0, k = lines; k > 0 && i < n; i = ends[k][i], k--) out.push(pieces.slice(i, ends[k][i]).map((p, j) => (j && p.spaced ? ` ${p.text}` : p.text)).join(""));
  return out;
}

/** A clock's digits are all as wide, so it doesn't shift as it counts. */
const steady = (text: string): string => text.replace(/\d/g, "0");

/**
 * Words in the lines, and the size of letters, that fill a place this wide and high best. `widthOf` is
 * how wide a text is in letters of size 1.
 */
export function fitted(words: string, wide: number, high: number, widthOf: (text: string) => number): { lines: string[]; size: number } {
  const pieces = piecesOf(words), widths = pieces.map((p) => widthOf(steady(p.text))), space = widthOf(" ");
  let best: { lines: string[]; size: number } = { lines: [], size: 0 };
  for (let n = 1; n <= Math.min(LINES, pieces.length); n++) {
    const lines = broken(pieces, widths, space, n), size = Math.min(wide / Math.max(...lines.map((t) => widthOf(steady(t)))), high / (n * LEADING));
    // Fewer lines, unless more of them make it larger by enough to see.
    if (size > best.size * 1.04) best = { lines, size };
  }
  return best;
}

// ── Painting them ──────────────────────────────────────────────────────────────────────────────

/** How wide its canvas is, in px: the first that is no narrower than the words are shown. */
const STEPS = [96, 128, 176, 240, 320, 432, 576, 768, 1024, 1360] as const;
/** What Windows has that looks written by hand. */
const BY_HAND = '"Segoe Print", "Ink Free"';
/** How wide a line round the letters keeps a pencil's strokes off them, in sizes of the letters. */
const CLEAR = 0.4;
const RIGHT_TO_LEFT = /^[^\p{L}]*[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/u;

export class Writer {
  /** Goes up every time something else is on the canvas. */
  painted = 0;
  private canvas: HTMLCanvasElement | null = null;
  private key = "";

  /** The words on a canvas, for a place that is `wide` px across. They are painted again only when something about them changed. */
  write({ words, ink, paper }: Pick<Written, "words" | "ink" | "paper">, wide: number): HTMLCanvasElement {
    const w = STEPS.find((s) => s >= wide) ?? STEPS[STEPS.length - 1], canvas = (this.canvas ??= document.createElement("canvas"));
    const inks = [css(ink), paper ? css(paper) : ""] as const;
    // A font that is still on its way: they are painted again once it is there.
    const key = `${w}|${inks.join()}|${document.fonts?.status ?? ""}|${words}`;
    if (key === this.key) return canvas;
    this.key = key;
    this.painted++;
    canvas.width = w;
    canvas.height = Math.round(w / SHAPE);
    const g = canvas.getContext("2d");
    if (g) paintOn(g, words, ...inks);
    return canvas;
  }
}

const css = (c: RGB): string => `rgb(${c.map((v) => Math.round(v * 255)).join(" ")})`;

function paintOn(g: CanvasRenderingContext2D, words: string, ink: string, paper: string): void {
  const { width: w, height: h } = g.canvas, family = getComputedStyle(document.body).fontFamily || "sans-serif";
  const font = (size: number): string => (paper ? `700 ${size}px ${BY_HAND}, ${family}` : `800 ${size}px ${family}`);
  g.font = font(100);
  const { lines, size } = fitted(words, w, h, (text) => g.measureText(text).width / 100);
  if (!lines.length) return;
  g.textAlign = "center";
  g.direction = RIGHT_TO_LEFT.test(words) ? "rtl" : "ltr";
  g.fillStyle = ink;
  // In the middle by its capitals. Where something is taller than those, an emoji or a script with marks over it, by all of it.
  const room = (s: number): { cap: number; over: number; under: number } => {
    g.font = font(s);
    return { cap: g.measureText("H").actualBoundingBoxAscent, over: g.measureText(lines[0]).actualBoundingBoxAscent, under: g.measureText(lines[lines.length - 1]).actualBoundingBoxDescent };
  };
  const between = (lines.length - 1) * LEADING;
  let s = size, { cap, over, under } = room(s);
  const tall = over + under + between * s;
  if (tall > h) ({ cap, over, under } = room((s *= h / tall)));
  const middle = (h + cap - between * s) / 2, first = Math.min(Math.max(middle, over), h - under - between * s);
  const at = (i: number): number => first + i * LEADING * s;
  if (paper) {
    g.strokeStyle = paper;
    g.lineWidth = CLEAR * s;
    g.lineJoin = "round";
    lines.forEach((text, i) => g.strokeText(text, w / 2, at(i)));
  }
  lines.forEach((text, i) => g.fillText(text, w / 2, at(i)));
}

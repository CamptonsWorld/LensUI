// Lens Buddy without the graphics card: the picture the processor makes (paper.ts), shown on a plain
// canvas. It stands in for the renderer wherever there is no WebGL 2, with the same face to the rest of
// the Buddy, so the studio, the desktop, the small pictures and a clip ask neither which it is.
//
// The processor has other things to do, so it is asked for no more than it can spare. How finely the
// figure is drawn follows how long the last pictures took: twice as fine as the canvas where that is
// quick, which is what keeps its edges smooth, and coarser where it is not. The rest is time between
// pictures (`mostFps`): a Buddy that moves in fewer steps, on a PC that stays quick.
import type { Scene } from "./arrange";
import { arrived, inSquares, squareOf } from "./byHand";
import type { Drawer } from "./drawer";
import { layoutFor, type Layout } from "./layout";
import { Paper } from "./paper";
import { BuddyRenderError } from "./renderer";
import { Writer, placeOf, type Written } from "./writing";

/** How much finer than its canvas the figure can be drawn, from the least to the most. */
export const FINENESS = [0.5, 0.625, 0.75, 0.875, 1, 1.25, 1.5, 2] as const;
/** What one picture may take, in milliseconds. */
export const PICTURE_MS = 14;
/** The share of its time a processor gives the Buddy at most. */
export const PROCESSOR_SHARE = 0.22;
/** Never fewer pictures a second than it takes to see that it moves, never more than anyone would notice here. */
export const DRAWN_FPS = [6, 24] as const;
/** How many pictures are timed before the next one is drawn finer or coarser. The quickest of them counts: the rest were held up. */
const TIMED = 8;

/**
 * How finely to draw next, from how long the last pictures took. It takes a coarser step as soon as
 * they are over, and a finer one only when that is sure to fit: it must not go back and forth.
 */
export function nextFineness(now: number, tookMs: number): number {
  if (tookMs > PICTURE_MS * 1.35) return Math.max(0, now - 1);
  const up = now + 1;
  if (up >= FINENESS.length) return now;
  const more = (FINENESS[up] / FINENESS[now]) ** 2;
  return tookMs * more < PICTURE_MS * 0.8 ? up : now;
}

/** How many pictures a second a processor can spare that takes this long over one. */
export function fpsFor(tookMs: number): number {
  return Math.min(DRAWN_FPS[1], Math.max(DRAWN_FPS[0], (PROCESSOR_SHARE * 1000) / Math.max(tookMs, 0.5)));
}

export class DrawnBuddy implements Drawer {
  readonly ready = true;
  readonly turnsRound = true;
  readonly byProcessor = true;
  readonly card = "";
  /** It has its own way of drawing less finely (`FINENESS`), and lays the picture out over the whole canvas. */
  readonly sharp = 1;
  everyMs = 0;
  readonly readyMs = 0;
  readonly roundMs = 0;
  tookMs: number | null = null;
  private readonly page: CanvasRenderingContext2D;
  private readonly paper = new Paper();
  /** Holds the picture at the size it was drawn, on its way to the canvas. */
  private readonly sheet: CanvasRenderingContext2D;
  private image: ImageData | null = null;
  private readonly writer = new Writer();
  /** The pixel look, laid out in squares: one pixel for each. */
  private squares = new Uint8ClampedArray(0);
  private fine = FINENESS.indexOf(1);
  private readonly took: number[] = [];
  private spare: number = DRAWN_FPS[1];

  constructor(private readonly canvas: HTMLCanvasElement) {
    const page = canvas.getContext("2d"), sheet = document.createElement("canvas").getContext("2d");
    if (!page || !sheet) throw new BuddyRenderError("There is no canvas to draw on here.");
    this.page = page;
    this.sheet = sheet;
  }

  get mostFps(): number {
    return this.spare;
  }

  layout(scene: Pick<Scene, "frame" | "pose">): Layout {
    return layoutFor(this.canvas.width, this.canvas.height, scene.frame, scene.pose.presence, scene.pose.grow, scene.pose.glide);
  }

  draw(scene: Scene, fine?: number): void {
    const { width, height } = this.canvas;
    if (width < 2 || height < 2) return;
    const by = fine ?? FINENESS[this.fine], square = squareOf(scene.paint, this.layout(scene).unit), large = square > 1;
    const size = (px: number): number => Math.max(2, large ? Math.ceil(px / square) : Math.round(px * by));
    const w = size(width), h = size(height), since = performance.now(), { paper, page, sheet } = this;
    paper.draw(scene, w, h);
    if (large && this.squares.length !== paper.pixels.length) this.squares = new Uint8ClampedArray(paper.pixels.length);
    const pixels = large ? inSquares(paper.pixels, w, h, scene.paint, arrived(scene.pose.presence), this.squares) : paper.pixels;
    if (!this.image || this.image.data !== pixels || this.image.width !== w) {
      this.image = new ImageData(pixels, w, h);
      sheet.canvas.width = w;
      sheet.canvas.height = h;
    }
    sheet.putImageData(this.image, 0, 0);
    page.clearRect(0, 0, width, height);
    page.imageSmoothingEnabled = !large;
    page.imageSmoothingQuality = by > 1 ? "high" : "medium";
    const wide = large ? w * square : width, high = large ? h * square : height;
    page.drawImage(sheet.canvas, 0, 0, w, h, 0, 0, wide, high);
    if (paper.written) this.write(paper.written, wide, high);
    if (fine === undefined) this.time(performance.now() - since);
  }

  /** The words on its card, over the picture, which covers this much of the canvas. */
  private write(written: Written, wide: number, high: number): void {
    const { page } = this, { x, y, across, down } = placeOf(written.see, wide, high), words = this.writer.write(written, Math.hypot(...across));
    page.save();
    page.imageSmoothingEnabled = true;
    page.imageSmoothingQuality = "high";
    page.globalAlpha = written.shown;
    page.setTransform(across[0] / words.width, across[1] / words.width, down[0] / words.height, down[1] / words.height, x, y);
    page.drawImage(words, 0, 0);
    page.restore();
  }

  private time(ms: number): void {
    const { took } = this;
    if (took.push(ms) < TIMED) return;
    const quickest = Math.min(...took);
    took.length = 0;
    this.tookMs = quickest;
    this.spare = fpsFor(quickest);
    this.fine = nextFineness(this.fine, quickest);
  }

  dispose(): void {
    this.took.length = 0;
    this.image = null;
    this.sheet.canvas.width = this.sheet.canvas.height = 0;
  }
}

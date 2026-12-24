// Lens Buddy: what puts it on a canvas. The graphics card does (renderer.ts), and where it can't, the
// processor (drawn.ts). Everything that shows a Buddy asks here, so none of it needs to know which.
import type { Scene } from "./arrange";
import { DrawnBuddy } from "./drawn";
import type { Layout } from "./layout";
import { BuddyRenderer, BuddyRenderError } from "./renderer";

export interface Drawer {
  /** False while the graphics driver is still getting ready, or has taken the canvas away. */
  readonly ready: boolean;
  /** Whether the figure can be turned all the way round yet. */
  readonly turnsRound: boolean;
  /** The most pictures a second worth asking for. */
  readonly mostFps: number;
  /** Whether the processor draws it, for want of a graphics card that can. */
  readonly byProcessor: boolean;
  /** What the graphics card is called, or "". */
  readonly card: string;
  /** How long a picture takes, in ms. Null while, and where, that isn't known. */
  readonly tookMs: number | null;
  /** How finely the canvas is worth making, against the screen's own pixels: 1 is as fine as those. */
  readonly sharp: number;
  /** How long there is for each picture, in ms: whoever asks for them says so. */
  everyMs: number;
  /** How long the graphics driver took over the shaders, and then over the round body, in ms. */
  readonly readyMs: number;
  readonly roundMs: number;
  /** Where the Buddy is on the canvas for a scene, in canvas pixels. */
  layout(scene: Pick<Scene, "frame" | "pose">): Layout;
  /** `fine` is for a picture that is kept: how many times finer than its canvas the processor draws it, however long that takes. */
  draw(scene: Scene, fine?: number): void;
  dispose(): void;
}

export interface DrawerOptions {
  /** Each picture is copied out of the canvas after it is drawn: a small picture, a file. */
  keep?: boolean;
  /** The figure can be turned all the way round by hand, or turns only as it moves. */
  round?: boolean | "turning";
}

/** Once the graphics card has let one view down, the others don't wait to find out for themselves. */
let cardFailed = false;
export function graphicsCardFailed(): void {
  cardFailed = true;
}
/** For pictures of what a graphics card draws, made where there is none: a program that stands in for one will do. */
let standIns = false;
export function drawWithStandIns(): void {
  standIns = true;
}

/**
 * Something to draw a Buddy on this canvas with. `onTrouble` hears, some time later, when a graphics
 * card that took the job turns out not to manage it (its shaders would not build). That canvas is then
 * spent: it can never be drawn on in another way, and a new one gets the processor. A card that lets go
 * straight away leaves a spent canvas too, and so does finding out that there is no real one: for those
 * a BuddyRenderError is thrown. Try once more with a fresh one. Thrown again, nothing can be drawn here
 * at all.
 */
export function drawerFor(canvas: HTMLCanvasElement, onTrouble: () => void, { keep = false, round = true }: DrawerOptions = {}): Drawer {
  if (!cardFailed) {
    let handedOver = false;
    try {
      const card = new BuddyRenderer(canvas, () => {
        cardFailed = true;
        if (handedOver) onTrouble();
      }, { keep, round, real: !standIns });
      handedOver = true;
      if (!cardFailed) return card;
      card.dispose();
    } catch (e) {
      // Anything that is not a drawing problem is a real bug.
      if (!(e instanceof BuddyRenderError)) throw e;
      cardFailed = true;
    }
  }
  return new DrawnBuddy(canvas);
}

/** The same with a canvas of its own, for pictures that are kept: the small ones, a clip. */
export function benchFor(width: number, height: number, onTrouble: () => void, options: DrawerOptions = {}): { canvas: HTMLCanvasElement; drawer: Drawer } {
  for (let again = false; ; again = true) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    try {
      return { canvas, drawer: drawerFor(canvas, onTrouble, options) };
    } catch (e) {
      if (again || !(e instanceof BuddyRenderError)) throw e;
    }
  }
}

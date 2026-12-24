/**
 * Live thumbnails without a GPU context per tile: one shared renderer draws each visible tile in
 * turn and copies the frame into the tile's 2D canvas. Hover a tile to animate it at ~12 fps;
 * the rest refresh slowly (or never, with reduced motion).
 */
import { BackdropRenderer } from "./renderer";
import type { BackdropState } from "./state";

interface Tile {
  canvas: HTMLCanvasElement;
  state: BackdropState;
  visible: boolean;
  hot: boolean;
  drawnAt: number;
  phase: number;
}

export class ThumbnailService {
  private renderer: BackdropRenderer | null = null;
  private gl: HTMLCanvasElement | null = null;
  private tiles = new Map<HTMLCanvasElement, Tile>();
  private io: IntersectionObserver | null = null;
  private timer = 0;
  private start = performance.now();
  reduced = false;
  /** False in embeds: tiles stay still unless hovered (no slow background refresh). */
  idleRefresh = true;
  /** The look whose compile was started last and may still be running. */
  private waiting: BackdropState | null = null;
  private compiledAt = 0;

  /** Without a graphics context: a picture for a tile's look, or null for its colours as a gradient. */
  private still: ((state: BackdropState) => string | null) | null = null;
  private pictures = new Map<string, HTMLImageElement>();

  /**
   * `gl: false` makes no graphics context at all: tiles then show `still`'s picture for their look
   * where it has one (the website's Lab), or else their look's own colours as a gradient.
   */
  constructor(private w = 160, private h = 96, opts: { gl?: boolean; still?: (state: BackdropState) => string | null } = {}) {
    if (opts.gl === false) {
      this.still = opts.still ?? null;
      return;
    }
    try {
      this.gl = document.createElement("canvas");
      this.gl.width = w;
      this.gl.height = h;
      this.renderer = new BackdropRenderer(this.gl, { preserve: true });
    } catch {
      this.renderer = null;
    }
    if (typeof IntersectionObserver !== "undefined") {
      this.io = new IntersectionObserver((entries) => {
        for (const e of entries) {
          const t = this.tiles.get(e.target as HTMLCanvasElement);
          if (t) t.visible = e.isIntersecting;
        }
      });
    }
    this.timer = window.setInterval(() => this.pump(), 83);
  }

  get available(): boolean {
    return !!this.renderer;
  }

  add(canvas: HTMLCanvasElement, state: BackdropState): void {
    canvas.width = this.w;
    canvas.height = this.h;
    const tile: Tile = { canvas, state, visible: !this.io, hot: false, drawnAt: 0, phase: Math.random() * 10 };
    this.tiles.set(canvas, tile);
    this.io?.observe(canvas);
    this.picture(tile);
  }

  update(canvas: HTMLCanvasElement, state: BackdropState): void {
    const t = this.tiles.get(canvas);
    if (t) {
      t.state = state;
      t.drawnAt = 0;
      this.picture(t);
    }
  }

  /** No graphics context: put the look's picture in the tile (cover-fit), or leave it clear for the gradient. */
  private picture(t: Tile): void {
    if (this.renderer || !this.still) return;
    const url = this.still(t.state);
    const ctx = t.canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, t.canvas.width, t.canvas.height);
    if (!url) return;
    let img = this.pictures.get(url);
    if (!img) {
      img = new Image();
      img.decoding = "async";
      img.src = url;
      this.pictures.set(url, img);
    }
    const draw = () => {
      // The tile may have moved on to another look, or gone, while the picture loaded.
      if (this.tiles.get(t.canvas) !== t || this.still?.(t.state) !== url || !img!.naturalWidth) return;
      const { width: W, height: H } = t.canvas;
      const k = Math.max(W / img!.naturalWidth, H / img!.naturalHeight);
      const w = img!.naturalWidth * k, h = img!.naturalHeight * k;
      ctx.drawImage(img!, (W - w) / 2, (H - h) / 2, w, h);
    };
    if (img.complete) draw();
    else img.addEventListener("load", draw, { once: true });
  }

  remove(canvas: HTMLCanvasElement): void {
    this.tiles.delete(canvas);
    this.io?.unobserve(canvas);
  }

  setHot(canvas: HTMLCanvasElement, hot: boolean): void {
    const t = this.tiles.get(canvas);
    if (t) t.hot = hot;
  }

  /** Draw a tile now (also used for the history strip). */
  drawInto(target: HTMLCanvasElement, state: BackdropState, time = 4): boolean {
    if (!this.renderer || !this.gl) return false;
    try {
      this.renderer.replace(state);
    } catch {
      return false;
    }
    const ctx = target.getContext("2d");
    if (!this.renderer.render(time) || !ctx) return false;
    ctx.drawImage(this.gl, 0, 0, target.width, target.height);
    return true;
  }

  private pump(): void {
    if (!this.renderer || document.hidden) return;
    const now = performance.now();
    const secs = (now - this.start) / 1000;
    // Budget: at most 3 tiles per tick (≈ 36 tiles/s at 160×96). A tile whose look is still compiling
    // waits for a later tick instead of stalling the page on it; where looks can't compile in the
    // background, only one new look compiles per tick.
    let budget = 3;
    let compiles = this.renderer.compilesInBackground ? Infinity : 1;
    // Even in the background, start one new look per tick. Starting every tile's look at once (about
    // thirty shader programs) kept the graphics process busy for seconds on first open and the page
    // stopped answering (ORION 2026-12-12: "backdrop lab ... froze").
    let starts = 1;
    // And only one look compiles at a time: the next starts once the last has finished. In an embed
    // (the website) with no background compiling, they are also spaced out, so the page stays usable.
    if (this.waiting && !this.renderer.readyFor(this.waiting)) starts = 0;
    else this.waiting = null;
    if (!this.idleRefresh && !this.renderer.compilesInBackground && now - this.compiledAt < 400) starts = 0;
    const list = [...this.tiles.values()].filter((t) => t.visible).sort((a, b) => Number(b.hot) - Number(a.hot) || a.drawnAt - b.drawnAt);
    for (const t of list) {
      if (budget <= 0) break;
      const age = now - t.drawnAt;
      const due = t.drawnAt === 0 || (t.hot && !this.reduced) || (!this.reduced && this.idleRefresh && age > 2500);
      if (!due) continue;
      if (!this.renderer.startedFor(t.state)) {
        if (starts-- <= 0) continue;
        this.waiting = t.state;
        this.compiledAt = now;
      }
      if (!this.renderer.readyFor(t.state)) {
        if (this.renderer.compilesInBackground || compiles-- <= 0) continue;
      }
      const drawn = this.drawInto(t.canvas, t.state, t.hot ? secs : 3 + t.phase + (this.reduced ? 0 : secs * 0.15));
      // A tile whose world is still on its way is drawn on a later tick.
      if (drawn || this.renderer.readyFor(t.state)) t.drawnAt = now;
      budget--;
    }
  }

  dispose(): void {
    clearInterval(this.timer);
    this.io?.disconnect();
    this.renderer?.dispose();
    this.tiles.clear();
  }
}

/**
 * "Space" wallpaper scene: a spiral galaxy, a ringed black hole, an eclipsed planet and its moon,
 * asteroid belts, nebula smoke and meteors, all drawn from particles (docs/plans/particle-galaxy.md).
 *
 * Plugs into the Playground runner like the Zen scenes, so it pauses with every other wallpaper
 * (covered desktop, full screen and games, battery and saver) and draws one still frame under
 * reduced motion or Calm. Its frame budget: capped at 24 fps, drawn below screen size, and the
 * drawing size steps down by itself when frames run late. The renderer loads only when shown.
 */
import type { SceneInstance, SceneModule, SceneOptions } from "../../../playground/types";
import { normaliseOptions } from "../../../playground/types";
import type { SpaceOptions, SpaceQuality, SpaceRenderer } from "./renderer";

export const SPACE_SCENE_ID = "space";

/** Renderer options from the scene's settings (pure; exported for tests). */
export function spaceOptionsOf(o: SceneOptions): Partial<SpaceOptions> {
  return {
    motion: Math.max(0, Math.min(2, Number(o.motion ?? 1))),
    stars: o.stars === false ? 0 : 1,
    meteors: Math.max(0, Math.min(2, Number(o.meteors ?? 1))),
    bloom: 0.3 * Math.max(0, Math.min(2, Number(o.glow ?? 1))),
  };
}

/** Old Space settings (the layered picture) carry over: its "pixel" look has no meaning now. */
export function spaceQualityOf(o: SceneOptions): SpaceQuality {
  return o.quality === "low" || o.quality === "high" ? o.quality : "balanced";
}

/** Frame budget: the gap between frames the runner reaches decides the drawing size. */
export class FrameBudget {
  scale = 1;
  private last = 0;
  private slow = 0;
  private fast = 0;
  /** Feed one frame time (ms since page start). Returns a new scale when it should change. */
  tick(now: number, targetMs: number): number | null {
    const gap = this.last ? now - this.last : 0;
    this.last = now;
    // A long gap means we were paused or hidden: don't count it.
    if (!gap || gap > 500) return null;
    if (gap > targetMs * 1.35) this.slow++;
    else if (gap < targetMs * 1.08) this.fast++;
    if (this.slow > 36) {
      this.slow = this.fast = 0;
      if (this.scale <= 0.5) return null;
      this.scale = Math.max(0.5, this.scale - 0.1);
      return this.scale;
    }
    if (this.fast > 480) {
      this.slow = this.fast = 0;
      if (this.scale >= 1) return null;
      this.scale = Math.min(1, this.scale + 0.05);
      return this.scale;
    }
    return null;
  }
}

const MAX_FPS = 24;

export const spaceScene: SceneModule = {
  id: SPACE_SCENE_ID,
  name: "Space",
  blurb: "A spiral galaxy, a black hole, an eclipsed planet, asteroid belts and nebula smoke, all made of light.",
  interactive: false,
  calm: true,
  // Everything drifts slowly: 24 fps looks the same as 30 and draws a fifth less.
  maxFps: MAX_FPS,
  warmup: 1,
  settings: [
    { key: "motion", label: "Motion", type: "range", min: 0, max: 2, step: 0.1, default: 1 },
    { key: "meteors", label: "Meteors", type: "range", min: 0, max: 2, step: 0.5, default: 1 },
    { key: "glow", label: "Glow", type: "range", min: 0, max: 2, step: 0.1, default: 1 },
    { key: "stars", label: "Twinkle", type: "toggle", default: true },
    {
      key: "quality",
      label: "Quality",
      type: "choice",
      options: [
        { id: "low", label: "Light on your PC" },
        { id: "balanced", label: "Balanced" },
        { id: "high", label: "Sharpest" },
      ],
      default: "balanced",
    },
  ],
  create(ctx): SceneInstance {
    let opts = normaliseOptions(spaceScene, ctx.options);
    let width = ctx.width;
    let height = ctx.height;
    let dpr = ctx.dpr;
    let time = ctx.preview ? 40 : 30;
    let renderer: SpaceRenderer | null = null;
    let disposed = false;
    const budget = new FrameBudget();

    // Until the renderer has loaded (or if WebGL2 is missing), the canvas shows the night sky's colours.
    ctx.canvas.style.background = "radial-gradient(ellipse at 50% 45%, #1c0a2c, #070616 55%, #030310)";

    const build = (quality: SpaceQuality) =>
      import("./renderer")
        .then(({ SpaceRenderer }) => {
          if (disposed) return;
          renderer?.dispose();
          renderer = new SpaceRenderer(ctx.canvas, { quality: ctx.preview ? "low" : quality });
          renderer.setOptions(spaceOptionsOf(opts));
          renderer.setBudgetScale(budget.scale);
          renderer.resize(width, height, dpr);
          renderer.render(time);
        })
        .catch(() => {
          renderer = null;
        });
    void build(spaceQualityOf(opts));

    return {
      step(dt) {
        time += dt;
        if (ctx.preview || !renderer) return;
        const next = budget.tick(performance.now(), 1000 / MAX_FPS);
        if (next !== null) renderer.setBudgetScale(next);
      },
      render() {
        renderer?.render(time);
      },
      resize(w, h, d) {
        width = w;
        height = h;
        dpr = d;
        renderer?.resize(w, h, d);
      },
      setOptions(o) {
        const next = normaliseOptions(spaceScene, o);
        const qualityChanged = spaceQualityOf(next) !== spaceQualityOf(opts);
        opts = next;
        if (qualityChanged) void build(spaceQualityOf(opts));
        else renderer?.setOptions(spaceOptionsOf(opts));
      },
      dispose() {
        disposed = true;
        renderer?.dispose();
        renderer = null;
      },
    };
  },
};

/**
 * "Zen" wallpaper scene: a Zen scene (floating islands in 3D) as the live Lens wallpaper.
 *
 * Plugs into the Playground runner, so it pauses with every other wallpaper (covered desktop, full
 * screen and games, battery and saver), draws one still frame under reduced motion or Calm, and is
 * capped at 30 fps. Three.js loads only when this scene is shown. See docs/plans/zen-creator.md.
 */
import type { SceneInstance, SceneModule, SceneOptions } from "../../playground/types";
import { normaliseOptions } from "../../playground/types";
import { decodeScene, MAX_SCENE_BYTES, type ZenScene } from "./engine/spec";
import { DEFAULT_ZEN_PRESET, ZEN_PRESETS, zenPresetById } from "./engine/presets";
import type { ZenQuality, ZenRenderer } from "./engine/renderer";

export const ZEN_SCENE_ID = "zen";

/** The scene a set of options asks for (pure; exported for tests). */
export function resolveZen(o: SceneOptions): ZenScene {
  if (o.preset === "custom" && typeof o.code === "string" && o.code) {
    const s = decodeScene(o.code);
    if (s) return s;
  }
  return (zenPresetById(String(o.preset)) ?? zenPresetById(DEFAULT_ZEN_PRESET)!).scene;
}

/** Resolution scale bounds for the adaptive step (a weak GPU or software GL goes lower). */
const MIN_QUALITY = 0.5;
const MAX_QUALITY = 1;

export const zenScene: SceneModule = {
  id: ZEN_SCENE_ID,
  name: "Zen scenes",
  blurb: "Small floating islands in 3D: trees, waterfalls and clouds, with a slow camera drifting round.",
  interactive: false,
  calm: true,
  maxFps: 30,
  warmup: 1,
  settings: [
    {
      key: "preset",
      label: "Scene",
      type: "choice",
      options: [{ id: "custom", label: "From Lens Studio" }, ...ZEN_PRESETS.map((p) => ({ id: p.id, label: p.name }))],
      default: DEFAULT_ZEN_PRESET,
    },
    { key: "code", label: "Scene file", type: "text", default: "", maxLength: MAX_SCENE_BYTES },
    {
      key: "quality",
      label: "Quality",
      type: "choice",
      options: [
        { id: "low", label: "Light on the GPU" },
        { id: "balanced", label: "Balanced" },
        { id: "high", label: "Soft shadows" },
      ],
      default: "balanced",
    },
  ],
  create(ctx): SceneInstance {
    let opts = normaliseOptions(zenScene, ctx.options);
    let spec = resolveZen(opts);
    let width = ctx.width;
    let height = ctx.height;
    let dpr = ctx.dpr;
    let scale = ctx.preview ? 1 : 0.75;
    let time = ctx.preview ? 6 : 0;
    let renderer: ZenRenderer | null = null;
    let disposed = false;
    let lastStep = 0;
    let slow = 0;
    let fast = 0;

    // Until Three.js has loaded (or if WebGL is missing), the canvas shows the sky as a gradient.
    ctx.canvas.style.background = `linear-gradient(${spec.sky.top}, ${spec.sky.horizon} 62%, ${spec.sky.bottom})`;

    const size = () => renderer?.setSize(width, height, Math.max(0.25, dpr * scale));
    const build = (quality: ZenQuality) =>
      import("./engine/renderer")
        .then(({ ZenRenderer }) => {
          if (disposed) return;
          renderer?.dispose();
          renderer = new ZenRenderer(ctx.canvas, { quality });
          renderer.setScene(spec);
          size();
          renderer.render(time);
        })
        .catch(() => {
          renderer = null;
        });
    void build(opts.quality as ZenQuality);

    return {
      step(dt) {
        time += dt;
        if (ctx.preview || !renderer) return;
        // Adaptive resolution from the cadence the runner actually reaches (frame cap 30 fps).
        const now = performance.now();
        const gap = lastStep ? now - lastStep : 0;
        lastStep = now;
        // A long gap means we were paused or hidden: don't count it.
        if (!gap || gap > 500) return;
        if (gap > 50) slow++;
        else if (gap < 38) fast++;
        if (slow > 45) {
          scale = Math.max(MIN_QUALITY, scale - 0.1);
          slow = fast = 0;
          size();
        } else if (fast > 300) {
          scale = Math.min(MAX_QUALITY, scale + 0.05);
          slow = fast = 0;
          size();
        }
      },
      render() {
        renderer?.render(time);
      },
      resize(w, h, d) {
        width = w;
        height = h;
        dpr = d;
        size();
      },
      setOptions(o) {
        const next = normaliseOptions(zenScene, o);
        const qualityChanged = next.quality !== opts.quality;
        opts = next;
        spec = resolveZen(opts);
        ctx.canvas.style.background = `linear-gradient(${spec.sky.top}, ${spec.sky.horizon} 62%, ${spec.sky.bottom})`;
        if (qualityChanged) void build(opts.quality as ZenQuality);
        else renderer?.setScene(spec);
      },
      dispose() {
        disposed = true;
        renderer?.dispose();
        renderer = null;
      },
    };
  },
};
